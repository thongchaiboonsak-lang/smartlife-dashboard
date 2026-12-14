import crypto from "crypto";
import {
  TUYA_REGION_ENDPOINTS,
  type AppSettings,
  type DeviceFunctionSpec,
  type DeviceStatusItem,
  type SmartCategory,
  type SmartDevice,
  type SmartScene,
} from "./types";

interface CachedToken {
  accessToken: string;
  expireAt: number;
  uid?: string;
  key: string;
}

declare global {
  var __tuyaTokenCache: CachedToken | undefined;
  var __tuyaSpecCache: Map<string, DeviceFunctionSpec[]> | undefined;
}

export function mapTuyaCategory(category: string): SmartCategory {
  const c = (category || "").toLowerCase();
  if (["cz", "pc"].includes(c)) return "plug";
  if (["kg", "tdq", "cjkg", "wxkg"].includes(c)) return "switch";
  if (["dj", "dd", "fwd", "dc", "xdd", "fsd", "gyd", "tyndj", "ykq"].includes(c)) return "light";
  if (["kt", "ktkzq", "wk", "wnykq", "infrared_ac"].includes(c)) return "ac";
  if (
    ["wsdcg", "pir", "mcs", "sj", "ywbj", "rqbj", "hps", "ldcg", "pm25", "co2bj", "sos"].includes(
      c
    )
  ) {
    return "sensor";
  }
  if (["cl", "clkg", "jdcljqr", "mc"].includes(c)) return "curtain";
  if (["sp", "dgnzk", "wfcon"].includes(c)) return "camera";
  return "other";
}

function sha256Hex(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function hmacSha256Hex(content: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(content, "utf8").digest("hex").toUpperCase();
}

function buildCanonicalPath(rawPath: string): string {
  const [pathname, query] = rawPath.split("?");
  if (!query) return pathname;
  const params = new URLSearchParams(query);
  const sorted = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return sorted ? `${pathname}?${sorted}` : pathname;
}

export class TuyaCloudClient {
  private readonly accessId: string;
  private readonly accessSecret: string;
  private readonly baseUrl: string;
  private readonly uid: string;
  private readonly homeId: string;

  constructor(settings: AppSettings) {
    this.accessId = settings.tuyaAccessId.trim();
    this.accessSecret = settings.tuyaAccessSecret.trim();
    this.baseUrl =
      TUYA_REGION_ENDPOINTS[settings.tuyaRegion]?.endpoint || TUYA_REGION_ENDPOINTS.us.endpoint;
    this.uid = settings.tuyaUid.trim();
    this.homeId = settings.tuyaHomeId.trim();
  }

  private get cacheKey(): string {
    return `${this.baseUrl}:${this.accessId}`;
  }

  private async getAccessToken(forceRefresh = false): Promise<{ token: string; uid?: string }> {
    const cached = globalThis.__tuyaTokenCache;
    if (
      !forceRefresh &&
      cached &&
      cached.key === this.cacheKey &&
      cached.expireAt > Date.now() + 60_000
    ) {
      return { token: cached.accessToken, uid: cached.uid };
    }

    const rawPath = "/v1.0/token?grant_type=1";
    const canonicalPath = buildCanonicalPath(rawPath);
    const t = Date.now().toString();
    const nonce = crypto.randomUUID().replace(/-/g, "");
    const contentHash = sha256Hex("");
    const stringToSign = `GET\n${contentHash}\n\n${canonicalPath}`;
    const signStr = `${this.accessId}${t}${nonce}${stringToSign}`;
    const sign = hmacSha256Hex(signStr, this.accessSecret);

    const res = await fetch(`${this.baseUrl}${canonicalPath}`, {
      method: "GET",
      headers: {
        client_id: this.accessId,
        sign,
        t,
        sign_method: "HMAC-SHA256",
        nonce,
      },
      cache: "no-store",
    });

    const data = await res.json();
    if (!data.success || !data.result?.access_token) {
      throw new Error(
        `Tuya Auth Error (${data.code || res.status}): ${data.msg || "Failed to obtain access token"}`
      );
    }

    const expireSec = Number(data.result.expire_time || 7200);
    globalThis.__tuyaTokenCache = {
      accessToken: data.result.access_token,
      expireAt: Date.now() + expireSec * 1000,
      uid: data.result.uid,
      key: this.cacheKey,
    };

    return { token: data.result.access_token, uid: data.result.uid };
  }

  async request<T>(method: "GET" | "POST" | "PUT" | "DELETE", rawPath: string, body?: unknown): Promise<T> {
    const { token } = await this.getAccessToken();
    const canonicalPath = buildCanonicalPath(rawPath);
    const t = Date.now().toString();
    const nonce = crypto.randomUUID().replace(/-/g, "");
    const bodyStr = body !== undefined ? JSON.stringify(body) : "";
    const contentHash = sha256Hex(bodyStr);
    const stringToSign = `${method}\n${contentHash}\n\n${canonicalPath}`;
    const signStr = `${this.accessId}${token}${t}${nonce}${stringToSign}`;
    const sign = hmacSha256Hex(signStr, this.accessSecret);

    const headers: Record<string, string> = {
      client_id: this.accessId,
      access_token: token,
      sign,
      t,
      sign_method: "HMAC-SHA256",
      nonce,
    };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${this.baseUrl}${canonicalPath}`, {
      method,
      headers,
      body: body !== undefined ? bodyStr : undefined,
      cache: "no-store",
    });

    const data = await res.json();
    // Retry once if token expired (code 1010)
    if (!data.success && data.code === 1010) {
      await this.getAccessToken(true);
      return this.request<T>(method, rawPath, body);
    }

    if (!data.success) {
      throw new Error(`Tuya API Error (${data.code || res.status}): ${data.msg || "Request failed"}`);
    }

    return data.result as T;
  }

  async testConnection(): Promise<{ ok: boolean; message: string; deviceCount?: number }> {
    if (!this.accessId || !this.accessSecret) {
      return { ok: false, message: "กรุณากรอก Access ID และ Access Secret ให้ครบถ้วน" };
    }
    const { token } = await this.getAccessToken(true);
    if (!token) {
      return { ok: false, message: "ไม่สามารถขอ Access Token จาก Tuya Cloud ได้" };
    }
    try {
      const devices = await this.listDevices();
      return {
        ok: true,
        message: `เชื่อมต่อ Tuya Cloud สำเร็จ! พบอุปกรณ์ทั้งหมด ${devices.length} รายการ`,
        deviceCount: devices.length,
      };
    } catch (err) {
      return {
        ok: true,
        message: `ขอ Token สำเร็จ แต่ดึงรายการอุปกรณ์ไม่สำเร็จ: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  private async getDeviceSpecs(deviceId: string): Promise<DeviceFunctionSpec[]> {
    if (!globalThis.__tuyaSpecCache) {
      globalThis.__tuyaSpecCache = new Map();
    }
    const cached = globalThis.__tuyaSpecCache.get(deviceId);
    if (cached) return cached;

    try {
      const res = await this.request<{ functions?: DeviceFunctionSpec[] }>(
        "GET",
        `/v1.0/devices/${deviceId}/specifications`
      );
      const specs = res?.functions || [];
      globalThis.__tuyaSpecCache.set(deviceId, specs);
      return specs;
    } catch {
      return [];
    }
  }

  async listDevices(): Promise<SmartDevice[]> {
    interface RawTuyaDevice {
      id: string;
      name: string;
      category: string;
      product_name?: string;
      online?: boolean;
      icon?: string;
      status?: DeviceStatusItem[];
      update_time?: number;
    }

    const roomByDeviceId = new Map<string, { room: string; homeName: string }>();
    let rawDevices: RawTuyaDevice[] = [];

    if (this.uid) {
      // Try fetching homes and rooms to organize devices accurately
      try {
        const homes = await this.request<Array<{ home_id: number; name: string }>>(
          "GET",
          `/v1.0/users/${this.uid}/homes`
        );
        for (const home of homes || []) {
          try {
            const roomInfo = await this.request<{
              rooms?: Array<{ room_id: number; name: string }>;
            }>("GET", `/v1.0/homes/${home.home_id}/rooms`);
            for (const r of roomInfo?.rooms || []) {
              try {
                const roomDevices = await this.request<Array<{ id: string }>>(
                  "GET",
                  `/v1.0/homes/${home.home_id}/rooms/${r.room_id}/devices`
                );
                for (const rd of roomDevices || []) {
                  roomByDeviceId.set(rd.id, { room: r.name, homeName: home.name });
                }
              } catch {
                // skip room devices error
              }
            }
          } catch {
            // skip rooms error
          }
        }
      } catch {
        // Homes permission optional
      }

      rawDevices = await this.request<RawTuyaDevice[]>(
        "GET",
        `/v1.0/users/${this.uid}/devices`
      );
    } else {
      // Fallback: list devices associated with the cloud project
      const res = await this.request<{ devices?: RawTuyaDevice[]; list?: RawTuyaDevice[] }>(
        "GET",
        `/v1.0/iot-01/associated-users/devices?size=100`
      );
      rawDevices = res?.devices || res?.list || [];
    }

    const devices: SmartDevice[] = await Promise.all(
      (rawDevices || []).map(async (d) => {
        const mapped = roomByDeviceId.get(d.id);
        const specs = await this.getDeviceSpecs(d.id);
        return {
          id: d.id,
          name: d.name || "Unnamed Device",
          room: mapped?.room || "ทั่วไป",
          homeName: mapped?.homeName || "บ้านของฉัน",
          category: d.category || "other",
          smartType: mapTuyaCategory(d.category),
          productName: d.product_name || d.category || "Smart Life Device",
          online: Boolean(d.online),
          icon: d.icon,
          status: Array.isArray(d.status) ? d.status : [],
          functions: specs,
          updatedAt: d.update_time ? d.update_time * 1000 : Date.now(),
        };
      })
    );

    return devices;
  }

  async sendCommands(deviceId: string, commands: DeviceStatusItem[]): Promise<boolean> {
    const result = await this.request<boolean>(
      "POST",
      `/v1.0/devices/${deviceId}/commands`,
      { commands }
    );
    return Boolean(result);
  }

  async listScenes(): Promise<SmartScene[]> {
    let targetHomeId = this.homeId;
    if (!targetHomeId && this.uid) {
      try {
        const homes = await this.request<Array<{ home_id: number; name: string }>>(
          "GET",
          `/v1.0/users/${this.uid}/homes`
        );
        if (homes && homes.length > 0) {
          targetHomeId = String(homes[0].home_id);
        }
      } catch {
        return [];
      }
    }
    if (!targetHomeId) return [];

    try {
      const rawScenes = await this.request<
        Array<{ scene_id: string; name: string; enabled?: boolean }>
      >("GET", `/v1.0/homes/${targetHomeId}/scenes`);

      return (rawScenes || []).map((s) => ({
        id: s.scene_id,
        name: s.name,
        homeId: targetHomeId,
        icon: "sparkles",
        color: "#38bdf8",
        description: "Tap-to-Run Scene จากแอป Smart Life",
        enabled: s.enabled !== false,
      }));
    } catch {
      return [];
    }
  }

  async triggerScene(homeId: string, sceneId: string): Promise<boolean> {
    const targetHomeId = homeId || this.homeId;
    if (!targetHomeId) {
      throw new Error("กรุณาระบุ Home ID ในหน้าตั้งค่าเพื่อเรียกใช้ Scene");
    }
    const res = await this.request<boolean>(
      "POST",
      `/v1.0/homes/${targetHomeId}/scenes/${sceneId}/trigger`
    );
    return Boolean(res);
  }
}
