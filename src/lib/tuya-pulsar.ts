import crypto from "crypto";
import tls from "tls";
import { getAppSettings } from "./db";
import {
  applyDevicePatch,
  broadcastStreamEvent,
  getCachedDevices,
} from "./device-stream";
import { TUYA_REGION_ENDPOINTS, type DeviceStatusItem, type PulsarRuntimeStatus } from "./types";

interface PulsarManager {
  socket: tls.TLSSocket | null;
  status: PulsarRuntimeStatus;
  configKey: string;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  pingTimer: ReturnType<typeof setInterval> | null;
  backoffMs: number;
  stoppedManually: boolean;
}

declare global {
  var __tuyaPulsarManager: PulsarManager | undefined;
}

function getManager(): PulsarManager {
  if (!globalThis.__tuyaPulsarManager) {
    globalThis.__tuyaPulsarManager = {
      socket: null,
      status: {
        connected: false,
        state: "disconnected",
        messagesReceived: 0,
      },
      configKey: "",
      reconnectTimer: null,
      pingTimer: null,
      backoffMs: 3000,
      stoppedManually: false,
    };
  }
  return globalThis.__tuyaPulsarManager;
}

function updateStatus(patch: Partial<PulsarRuntimeStatus>): void {
  const mgr = getManager();
  mgr.status = { ...mgr.status, ...patch };
  broadcastStreamEvent({ type: "pulsar_status", status: mgr.status });
}

export function getPulsarStatus(): PulsarRuntimeStatus {
  return getManager().status;
}

function md5Hex(input: string): string {
  return crypto.createHash("md5").update(input, "utf8").digest("hex");
}

function buildPulsarPassword(accessId: string, accessSecret: string): string {
  const secretMd5 = md5Hex(accessSecret);
  return md5Hex(`${accessId}${secretMd5}`).substring(8, 24);
}

function decryptPulsarPayload(payloadB64: string, accessSecret: string): Record<string, unknown> | null {
  try {
    const keyStr = accessSecret.substring(8, 24);
    const key = Buffer.from(keyStr, "utf8");
    const encrypted = Buffer.from(payloadB64, "base64");
    const decipher = crypto.createDecipheriv("aes-128-ecb", key, null);
    decipher.setAutoPadding(true);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
    return JSON.parse(decrypted) as Record<string, unknown>;
  } catch {
    // Fallback if payload is already plain JSON or base64-encoded JSON
    try {
      const plain = Buffer.from(payloadB64, "base64").toString("utf8");
      return JSON.parse(plain) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

function encodeWsFrame(opcode: number, data: Buffer): Buffer {
  const len = data.length;
  const maskKey = crypto.randomBytes(4);
  let header: Buffer;

  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) {
    masked[i] = data[i] ^ maskKey[i % 4];
  }

  return Buffer.concat([header, maskKey, masked]);
}

function sendWsText(socket: tls.TLSSocket | null, text: string): void {
  if (!socket || socket.destroyed || !socket.writable) return;
  socket.write(encodeWsFrame(0x01, Buffer.from(text, "utf8")));
}

function sendWsPong(socket: tls.TLSSocket | null, payload: Buffer): void {
  if (!socket || socket.destroyed || !socket.writable) return;
  socket.write(encodeWsFrame(0x0a, payload));
}

function sendWsPing(socket: tls.TLSSocket | null): void {
  if (!socket || socket.destroyed || !socket.writable) return;
  socket.write(encodeWsFrame(0x09, Buffer.from("ping")));
}

function handlePulsarMessage(rawText: string, accessSecret: string): void {
  const mgr = getManager();
  let envelope: { messageId?: string; payload?: string };
  try {
    envelope = JSON.parse(rawText) as { messageId?: string; payload?: string };
  } catch {
    return;
  }

  if (envelope.messageId) {
    sendWsText(mgr.socket, JSON.stringify({ messageId: envelope.messageId }));
  }

  if (!envelope.payload) return;
  const decoded = decryptPulsarPayload(envelope.payload, accessSecret);
  if (!decoded) return;

  const bizCode = String(decoded.bizCode || "");
  const bizData = (decoded.bizData || decoded) as Record<string, unknown>;
  const devId = String(bizData.devId || decoded.devId || "");
  if (!devId) return;

  let summary = `${bizCode || "event"}: ${devId}`;

  if (bizCode === "statusReport" && Array.isArray(bizData.status)) {
    const statusUpdates: DeviceStatusItem[] = bizData.status
      .filter((s): s is { code: string; value: DeviceStatusItem["value"] } =>
        Boolean(s && typeof s === "object" && "code" in s && "value" in s)
      )
      .map((s) => ({ code: String(s.code), value: s.value }));
    if (statusUpdates.length > 0) {
      applyDevicePatch(devId, { statusUpdates, online: true }, "live", "pulsar");
      summary = `${devId}: ${statusUpdates.map((u) => `${u.code}=${String(u.value)}`).join(", ")}`;
    }
  } else if (bizCode === "online") {
    applyDevicePatch(devId, { online: true }, "live", "pulsar");
    summary = `${devId}: online`;
  } else if (bizCode === "offline") {
    applyDevicePatch(devId, { online: false }, "live", "pulsar");
    summary = `${devId}: offline`;
  } else if (bizCode === "nameUpdate" && typeof bizData.name === "string") {
    applyDevicePatch(devId, { name: bizData.name }, "live", "pulsar");
    summary = `${devId}: renamed to ${bizData.name}`;
  }

  updateStatus({
    lastMessageAt: Date.now(),
    lastEventSummary: summary,
    messagesReceived: mgr.status.messagesReceived + 1,
  });
}

function clearTimers(): void {
  const mgr = getManager();
  if (mgr.reconnectTimer) {
    clearTimeout(mgr.reconnectTimer);
    mgr.reconnectTimer = null;
  }
  if (mgr.pingTimer) {
    clearInterval(mgr.pingTimer);
    mgr.pingTimer = null;
  }
}

export function stopPulsar(): void {
  const mgr = getManager();
  mgr.stoppedManually = true;
  clearTimers();
  if (mgr.socket && !mgr.socket.destroyed) {
    try {
      mgr.socket.write(encodeWsFrame(0x08, Buffer.alloc(0)));
      mgr.socket.destroy();
    } catch {
      // ignore
    }
  }
  mgr.socket = null;
  mgr.configKey = "";
  updateStatus({ connected: false, state: "disconnected", error: undefined });
}

function scheduleReconnect(): void {
  const mgr = getManager();
  if (mgr.stoppedManually || mgr.reconnectTimer) return;
  const delay = mgr.backoffMs;
  mgr.backoffMs = Math.min(60_000, mgr.backoffMs * 2);
  mgr.reconnectTimer = setTimeout(() => {
    mgr.reconnectTimer = null;
    ensurePulsarRunning();
  }, delay);
}

export function ensurePulsarRunning(): void {
  const settings = getAppSettings();
  const mgr = getManager();

  if (
    settings.tuyaMode !== "live" ||
    settings.tuyaPulsarEnabled === false ||
    !settings.tuyaAccessId ||
    !settings.tuyaAccessSecret
  ) {
    if (mgr.socket || mgr.status.state !== "disconnected") {
      stopPulsar();
    }
    return;
  }

  const regionInfo = TUYA_REGION_ENDPOINTS[settings.tuyaRegion] || TUYA_REGION_ENDPOINTS.us;
  const endpoint = regionInfo.pulsarEndpoint;
  const nextKey = `${endpoint}:${settings.tuyaAccessId}:${settings.tuyaAccessSecret}`;

  if (mgr.configKey === nextKey && (mgr.status.state === "connected" || mgr.status.state === "connecting")) {
    return;
  }

  // Config changed -> restart cleanly
  if (mgr.socket) {
    stopPulsar();
  }

  mgr.stoppedManually = false;
  mgr.configKey = nextKey;

  const url = new URL(endpoint);
  const host = url.hostname;
  const port = Number(url.port || 8285);
  const wsPath = `/ws/v2/consumer/persistent/${encodeURIComponent(
    settings.tuyaAccessId
  )}/out/event?ackTimeoutMillis=3000&subscriptionType=Failover`;
  const wsKey = crypto.randomBytes(16).toString("base64");
  const password = buildPulsarPassword(settings.tuyaAccessId, settings.tuyaAccessSecret);

  updateStatus({
    connected: false,
    state: "connecting",
    endpoint,
    error: undefined,
  });

  const socket = tls.connect({ host, port, servername: host }, () => {
    const req = [
      `GET ${wsPath} HTTP/1.1`,
      `Host: ${host}:${port}`,
      `Upgrade: websocket`,
      `Connection: Upgrade`,
      `Sec-WebSocket-Key: ${wsKey}`,
      `Sec-WebSocket-Version: 13`,
      `username: ${settings.tuyaAccessId}`,
      `password: ${password}`,
      `\r\n`,
    ].join("\r\n");
    socket.write(req);
  });

  mgr.socket = socket;
  let upgraded = false;
  let buffer = Buffer.alloc(0);

  socket.on("data", (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);

    if (!upgraded) {
      const headerEnd = buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) return;

      const headerStr = buffer.subarray(0, headerEnd).toString("utf8");
      buffer = buffer.subarray(headerEnd + 4);

      if (!headerStr.startsWith("HTTP/1.1 101")) {
        const firstLine = headerStr.split("\r\n")[0] || "Handshake failed";
        updateStatus({ connected: false, state: "error", error: `Pulsar ${firstLine}` });
        socket.destroy();
        return;
      }

      upgraded = true;
      mgr.backoffMs = 3000;
      updateStatus({ connected: true, state: "connected", endpoint, error: undefined });

      mgr.pingTimer = setInterval(() => {
        sendWsPing(socket);
      }, 30_000);
    }

    // Parse RFC 6455 frames
    while (buffer.length >= 2) {
      const b0 = buffer[0];
      const b1 = buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) break;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) break;
        payloadLen = Number(buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskBytes = masked ? 4 : 0;
      if (buffer.length < offset + maskBytes + payloadLen) break;

      let payload = buffer.subarray(offset + maskBytes, offset + maskBytes + payloadLen);
      if (masked) {
        const mask = buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i % 4];
        }
        payload = unmasked;
      }

      buffer = buffer.subarray(offset + maskBytes + payloadLen);

      if (opcode === 0x01) {
        handlePulsarMessage(payload.toString("utf8"), settings.tuyaAccessSecret);
      } else if (opcode === 0x09) {
        sendWsPong(socket, payload);
      } else if (opcode === 0x08) {
        socket.end();
        return;
      }
    }
  });

  socket.on("error", (err) => {
    updateStatus({
      connected: false,
      state: "error",
      error: err.message || "Pulsar connection error",
    });
  });

  socket.on("close", () => {
    clearTimers();
    if (mgr.socket === socket) {
      mgr.socket = null;
    }
    if (!mgr.stoppedManually) {
      updateStatus({ connected: false, state: "disconnected" });
      scheduleReconnect();
    }
  });
}

export function restartPulsar(): void {
  stopPulsar();
  ensurePulsarRunning();
}

export function simulatePulsarEvent(input?: {
  deviceId?: string;
  statusUpdates?: DeviceStatusItem[];
  online?: boolean;
}): { ok: boolean; summary: string; deviceId?: string } {
  const settings = getAppSettings();
  const mode = settings.tuyaMode;
  const cache = getCachedDevices(mode);

  if (!cache || cache.devices.length === 0) {
    return { ok: false, summary: "ยังไม่มีอุปกรณ์ใน Cache สำหรับจำลอง Event" };
  }

  const target =
    (input?.deviceId ? cache.devices.find((d) => d.id === input.deviceId) : undefined) ||
    cache.devices.find((d) => d.smartType === "plug" || d.smartType === "switch") ||
    cache.devices[0];

  let updates = input?.statusUpdates;
  if (!updates || updates.length === 0) {
    const sw = target.status.find(
      (s) => typeof s.value === "boolean" && (s.code === "switch" || s.code.startsWith("switch_"))
    );
    if (sw) {
      updates = [{ code: sw.code, value: !Boolean(sw.value) }];
    } else if (target.smartType === "sensor") {
      updates = [{ code: "va_temperature", value: 265 }];
    } else {
      updates = [{ code: "switch", value: true }];
    }
  }

  const updated = applyDevicePatch(
    target.id,
    { statusUpdates: updates, online: input?.online ?? true },
    mode,
    "simulator"
  );

  if (!updated) {
    return { ok: false, summary: "ไม่พบอุปกรณ์เป้าหมายใน Cache" };
  }

  const summary = `Simulator -> ${updated.name}: ${updates
    .map((u) => `${u.code}=${String(u.value)}`)
    .join(", ")}`;
  const mgr = getManager();
  updateStatus({
    lastMessageAt: Date.now(),
    lastEventSummary: summary,
    messagesReceived: mgr.status.messagesReceived + 1,
  });

  return { ok: true, summary, deviceId: updated.id };
}
