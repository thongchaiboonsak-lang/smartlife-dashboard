export type UserRole = "admin" | "member";

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  createdAt: number;
}

export type TuyaRegion = "us" | "eu" | "sg" | "in" | "cn" | "we";

export const TUYA_REGION_ENDPOINTS: Record<
  TuyaRegion,
  { name: string; nameTh: string; endpoint: string; pulsarEndpoint: string }
> = {
  us: {
    name: "Western America (US)",
    nameTh: "อเมริกาตะวันตก (Western America — แนะนำสำหรับไทย)",
    endpoint: "https://openapi.tuyaus.com",
    pulsarEndpoint: "wss://mqe.tuyaus.com:8285",
  },
  eu: {
    name: "Central Europe (EU)",
    nameTh: "ยุโรปกลาง (Central Europe)",
    endpoint: "https://openapi.tuyaeu.com",
    pulsarEndpoint: "wss://mqe.tuyaeu.com:8285",
  },
  sg: {
    name: "Singapore (SG)",
    nameTh: "สิงคโปร์ (Singapore)",
    endpoint: "https://openapi-sg.iotbing.com",
    pulsarEndpoint: "wss://mqe-sg.iotbing.com:8285",
  },
  in: {
    name: "India (IN)",
    nameTh: "อินเดีย (India)",
    endpoint: "https://openapi.tuyain.com",
    pulsarEndpoint: "wss://mqe.tuyain.com:8285",
  },
  cn: {
    name: "China (CN)",
    nameTh: "จีน (China)",
    endpoint: "https://openapi.tuyacn.com",
    pulsarEndpoint: "wss://mqe.tuyacn.com:8285",
  },
  we: {
    name: "Western Europe (WE)",
    nameTh: "ยุโรปตะวันตก (Western Europe)",
    endpoint: "https://openapi-weaz.tuyaeu.com",
    pulsarEndpoint: "wss://mqe-weaz.tuyaeu.com:8285",
  },
};

export interface AppSettings {
  tuyaMode: "demo" | "live";
  tuyaAccessId: string;
  tuyaAccessSecret: string;
  tuyaRegion: TuyaRegion;
  tuyaUid: string;
  tuyaHomeId: string;
  tuyaPulsarEnabled?: boolean;
  refreshIntervalSec: number;
}

export interface PulsarRuntimeStatus {
  connected: boolean;
  state: "disconnected" | "connecting" | "connected" | "error";
  endpoint?: string;
  lastMessageAt?: number;
  lastEventSummary?: string;
  messagesReceived: number;
  error?: string;
}

export type SmartCategory =
  | "switch"
  | "plug"
  | "light"
  | "ac"
  | "sensor"
  | "curtain"
  | "camera"
  | "other";

export interface DeviceStatusItem {
  code: string;
  value: boolean | number | string | Record<string, unknown>;
}

export interface DeviceFunctionSpec {
  code: string;
  type: "Boolean" | "Integer" | "Enum" | "String" | "Json";
  values?: string; // JSON string from Tuya spec, e.g. '{"min":16,"max":30,"step":1,"scale":0,"unit":"°C"}'
}

export interface SmartDevice {
  id: string;
  name: string;
  room: string;
  homeName: string;
  category: string; // raw Tuya category code (e.g. cz, kg, dj, kt, wsdcg, cl, sp)
  smartType: SmartCategory;
  productName: string;
  online: boolean;
  icon?: string;
  status: DeviceStatusItem[];
  functions?: DeviceFunctionSpec[];
  updatedAt: number;
}

export interface SmartScene {
  id: string;
  name: string;
  nameEn?: string;
  homeId: string;
  icon: string;
  color: string;
  description: string;
  descriptionEn?: string;
  enabled: boolean;
}

export interface TelemetryPoint {
  id: number;
  deviceId: string;
  deviceName: string;
  metric: "power_w" | "temperature_c" | "humidity_pct" | "energy_kwh";
  value: number;
  recordedAt: number;
}

export interface ActivityLog {
  id: number;
  userId: number | null;
  username: string;
  deviceId: string;
  deviceName: string;
  action: string;
  details: string;
  source: "web" | "scene" | "system";
  createdAt: number;
}
