import type { DeviceStatusItem, SmartDevice, SmartScene } from "./types";

interface MockState {
  devices: SmartDevice[];
  scenes: SmartScene[];
}

declare global {
  var __mockSmartLifeState: MockState | undefined;
}

function createInitialMockState(): MockState {
  const now = Date.now();
  return {
    devices: [
      {
        id: "demo-plug-1",
        name: "ปลั๊กทีวีและเครื่องเสียง",
        room: "ห้องนั่งเล่น",
        homeName: "บ้านสุขใจ (Demo)",
        category: "cz",
        smartType: "plug",
        productName: "Smart Wi-Fi Plug 16A + Power Monitor",
        online: true,
        status: [
          { code: "switch_1", value: true },
          { code: "cur_power", value: 1850 }, // Tuya scale 1 => 185.0 W
          { code: "cur_voltage", value: 2214 }, // scale 1 => 221.4 V
          { code: "cur_current", value: 835 }, // mA
          { code: "add_ele", value: 1420 }, // scale 2 => 14.20 kWh
        ],
        functions: [{ code: "switch_1", type: "Boolean" }],
        updatedAt: now,
      },
      {
        id: "demo-switch-1",
        name: "สวิตช์ไฟ 2 ช่อง ห้องนั่งเล่น",
        room: "ห้องนั่งเล่น",
        homeName: "บ้านสุขใจ (Demo)",
        category: "kg",
        smartType: "switch",
        productName: "Tuya Touch Wall Switch 2-Gang",
        online: true,
        status: [
          { code: "switch_1", value: true },
          { code: "switch_2", value: false },
        ],
        functions: [
          { code: "switch_1", type: "Boolean" },
          { code: "switch_2", type: "Boolean" },
        ],
        updatedAt: now,
      },
      {
        id: "demo-light-1",
        name: "ไฟเพดาน RGB ห้องนั่งเล่น",
        room: "ห้องนั่งเล่น",
        homeName: "บ้านสุขใจ (Demo)",
        category: "dj",
        smartType: "light",
        productName: "Smart RGBCW LED Ceiling Light",
        online: true,
        status: [
          { code: "switch_led", value: true },
          { code: "work_mode", value: "white" },
          { code: "bright_value_v2", value: 820 }, // 10..1000
          { code: "temp_value_v2", value: 450 }, // 0..1000
          { code: "colour_data_v2", value: JSON.stringify({ h: 205, s: 850, v: 900 }) },
        ],
        functions: [
          { code: "switch_led", type: "Boolean" },
          { code: "work_mode", type: "Enum", values: JSON.stringify({ range: ["white", "colour", "scene"] }) },
          { code: "bright_value_v2", type: "Integer", values: JSON.stringify({ min: 10, max: 1000, step: 1 }) },
          { code: "temp_value_v2", type: "Integer", values: JSON.stringify({ min: 0, max: 1000, step: 1 }) },
        ],
        updatedAt: now,
      },
      {
        id: "demo-ac-1",
        name: "แอร์ห้องนั่งเล่น (IR)",
        room: "ห้องนั่งเล่น",
        homeName: "บ้านสุขใจ (Demo)",
        category: "kt",
        smartType: "ac",
        productName: "Smart IR Air Conditioner Controller",
        online: true,
        status: [
          { code: "switch", value: true },
          { code: "temp_set", value: 24 },
          { code: "temp_current", value: 25 },
          { code: "mode", value: "cool" },
          { code: "fan_speed_enum", value: "auto" },
        ],
        functions: [
          { code: "switch", type: "Boolean" },
          { code: "temp_set", type: "Integer", values: JSON.stringify({ min: 16, max: 30, step: 1, unit: "°C" }) },
          { code: "mode", type: "Enum", values: JSON.stringify({ range: ["cool", "dry", "fan", "auto"] }) },
          { code: "fan_speed_enum", type: "Enum", values: JSON.stringify({ range: ["auto", "low", "mid", "high"] }) },
        ],
        updatedAt: now,
      },
      {
        id: "demo-sensor-th-1",
        name: "เซนเซอร์อุณหภูมิ ห้องนั่งเล่น",
        room: "ห้องนั่งเล่น",
        homeName: "บ้านสุขใจ (Demo)",
        category: "wsdcg",
        smartType: "sensor",
        productName: "Zigbee Temp & Humidity Sensor",
        online: true,
        status: [
          { code: "va_temperature", value: 252 }, // scale 1 => 25.2 °C
          { code: "va_humidity", value: 56 },
          { code: "battery_percentage", value: 92 },
        ],
        functions: [],
        updatedAt: now,
      },
      {
        id: "demo-curtain-1",
        name: "ม่านไฟฟ้าห้องนั่งเล่น",
        room: "ห้องนั่งเล่น",
        homeName: "บ้านสุขใจ (Demo)",
        category: "cl",
        smartType: "curtain",
        productName: "Smart Curtain Motor Wi-Fi",
        online: true,
        status: [
          { code: "control", value: "stop" },
          { code: "percent_control", value: 75 },
          { code: "percent_state", value: 75 },
        ],
        functions: [
          { code: "control", type: "Enum", values: JSON.stringify({ range: ["open", "stop", "close"] }) },
          { code: "percent_control", type: "Integer", values: JSON.stringify({ min: 0, max: 100, step: 5, unit: "%" }) },
        ],
        updatedAt: now,
      },
      {
        id: "demo-light-2",
        name: "ไฟหัวเตียง Smart Bulb",
        room: "ห้องนอนใหญ่",
        homeName: "บ้านสุขใจ (Demo)",
        category: "dj",
        smartType: "light",
        productName: "Tuya E27 RGBWW Bulb 9W",
        online: true,
        status: [
          { code: "switch_led", value: false },
          { code: "work_mode", value: "colour" },
          { code: "bright_value_v2", value: 400 },
          { code: "temp_value_v2", value: 220 },
          { code: "colour_data_v2", value: JSON.stringify({ h: 32, s: 900, v: 650 }) },
        ],
        functions: [
          { code: "switch_led", type: "Boolean" },
          { code: "bright_value_v2", type: "Integer", values: JSON.stringify({ min: 10, max: 1000, step: 1 }) },
        ],
        updatedAt: now,
      },
      {
        id: "demo-ac-2",
        name: "แอร์ห้องนอนใหญ่",
        room: "ห้องนอนใหญ่",
        homeName: "บ้านสุขใจ (Demo)",
        category: "kt",
        smartType: "ac",
        productName: "Inverter AC Smart Wi-Fi",
        online: true,
        status: [
          { code: "switch", value: false },
          { code: "temp_set", value: 25 },
          { code: "temp_current", value: 27 },
          { code: "mode", value: "cool" },
          { code: "fan_speed_enum", value: "low" },
        ],
        functions: [
          { code: "switch", type: "Boolean" },
          { code: "temp_set", type: "Integer", values: JSON.stringify({ min: 16, max: 30, step: 1, unit: "°C" }) },
        ],
        updatedAt: now,
      },
      {
        id: "demo-purifier-1",
        name: "เครื่องฟอกอากาศ ห้องนอน",
        room: "ห้องนอนใหญ่",
        homeName: "บ้านสุขใจ (Demo)",
        category: "kj",
        smartType: "other",
        productName: "Smart HEPA Air Purifier",
        online: true,
        status: [
          { code: "switch", value: true },
          { code: "mode", value: "auto" },
          { code: "pm25", value: 14 },
          { code: "child_lock", value: false },
        ],
        functions: [
          { code: "switch", type: "Boolean" },
          { code: "mode", type: "Enum", values: JSON.stringify({ range: ["auto", "sleep", "manual"] }) },
          { code: "child_lock", type: "Boolean" },
        ],
        updatedAt: now,
      },
      {
        id: "demo-plug-2",
        name: "ปลั๊กตู้เย็นและไมโครเวฟ",
        room: "ห้องครัว",
        homeName: "บ้านสุขใจ (Demo)",
        category: "cz",
        smartType: "plug",
        productName: "Smart Wi-Fi Plug 16A + Power Monitor",
        online: true,
        status: [
          { code: "switch_1", value: true },
          { code: "cur_power", value: 1420 }, // 142.0 W
          { code: "cur_voltage", value: 2208 }, // 220.8 V
          { code: "cur_current", value: 645 },
          { code: "add_ele", value: 2860 }, // 28.60 kWh
        ],
        functions: [{ code: "switch_1", type: "Boolean" }],
        updatedAt: now,
      },
      {
        id: "demo-sensor-door-1",
        name: "เซนเซอร์ประตูหน้าบ้าน",
        room: "หน้าบ้าน",
        homeName: "บ้านสุขใจ (Demo)",
        category: "mcs",
        smartType: "sensor",
        productName: "Wi-Fi Door/Window Contact Sensor",
        online: true,
        status: [
          { code: "doorcontact_state", value: false },
          { code: "battery_percentage", value: 88 },
        ],
        functions: [],
        updatedAt: now,
      },
      {
        id: "demo-cam-1",
        name: "กล้องวงจรปิดหน้าบ้าน 2K",
        room: "หน้าบ้าน",
        homeName: "บ้านสุขใจ (Demo)",
        category: "sp",
        smartType: "camera",
        productName: "Smart Outdoor PTZ Camera 2K",
        online: true,
        status: [
          { code: "motion_switch", value: true },
          { code: "basic_nightvision", value: "auto" },
          { code: "basic_indicator", value: true },
          { code: "sd_status", value: 1 },
        ],
        functions: [
          { code: "motion_switch", type: "Boolean" },
          { code: "basic_indicator", type: "Boolean" },
          { code: "basic_nightvision", type: "Enum", values: JSON.stringify({ range: ["auto", "on", "off"] }) },
        ],
        updatedAt: now,
      },
      {
        id: "demo-switch-outdoor",
        name: "สวิตช์ไฟสนามหลังบ้าน",
        room: "หน้าบ้าน",
        homeName: "บ้านสุขใจ (Demo)",
        category: "kg",
        smartType: "switch",
        productName: "Outdoor Smart Switch IP65",
        online: false,
        status: [{ code: "switch_1", value: false }],
        functions: [{ code: "switch_1", type: "Boolean" }],
        updatedAt: now - 3600 * 1000,
      },
    ],
    scenes: [
      {
        id: "scene-home",
        name: "กลับถึงบ้าน",
        nameEn: "Welcome Home",
        homeId: "demo-home-1",
        icon: "home",
        color: "#10b981",
        description: "เปิดไฟห้องนั่งเล่น, เปิดแอร์ 24°C, เปิดม่าน 80%",
        descriptionEn: "Living room lights ON, AC 24°C, Curtain 80%",
        enabled: true,
      },
      {
        id: "scene-sleep",
        name: "เข้านอน",
        nameEn: "Good Night",
        homeId: "demo-home-1",
        icon: "moon",
        color: "#6366f1",
        description: "ปิดไฟและแอร์ห้องนั่งเล่น, ปิดม่าน, เปิดแอร์ห้องนอน 25°C",
        descriptionEn: "Turn off living room, close curtain, Bedroom AC 25°C",
        enabled: true,
      },
      {
        id: "scene-away",
        name: "ออกจากบ้าน",
        nameEn: "Away Mode",
        homeId: "demo-home-1",
        icon: "shield",
        color: "#f59e0b",
        description: "ปิดไฟและแอร์ทั้งหมด, เปิดตรวจจับความเคลื่อนไหวกล้อง",
        descriptionEn: "Turn off all lights & AC, arm outdoor camera motion",
        enabled: true,
      },
      {
        id: "scene-movie",
        name: "โหมดดูหนัง",
        nameEn: "Movie Time",
        homeId: "demo-home-1",
        icon: "film",
        color: "#ec4899",
        description: "หรี่ไฟ RGB 25% สีน้ำเงินม่วง, ปิดม่าน, เปิดปลั๊กทีวี",
        descriptionEn: "Dim RGB light 25%, close curtain, TV plug ON",
        enabled: true,
      },
    ],
  };
}

function getMockState(): MockState {
  if (!globalThis.__mockSmartLifeState) {
    globalThis.__mockSmartLifeState = createInitialMockState();
  }
  return globalThis.__mockSmartLifeState;
}

function setDeviceStatus(device: SmartDevice, code: string, value: DeviceStatusItem["value"]) {
  const existing = device.status.find((s) => s.code === code);
  if (existing) {
    existing.value = value;
  } else {
    device.status.push({ code, value });
  }
  device.updatedAt = Date.now();
}

export function listMockDevices(): SmartDevice[] {
  const state = getMockState();
  // Add gentle realistic fluctuations to power & temp sensors when online
  for (const d of state.devices) {
    if (!d.online) continue;
    if (d.smartType === "plug") {
      const sw = d.status.find((s) => s.code === "switch_1");
      const pwr = d.status.find((s) => s.code === "cur_power");
      if (sw && pwr) {
        if (sw.value === false) {
          pwr.value = 0;
        } else if (Number(pwr.value) === 0) {
          pwr.value = d.id === "demo-plug-1" ? 1820 : 1410;
        } else {
          const jitter = Math.round((Math.random() - 0.5) * 40);
          pwr.value = Math.max(200, Number(pwr.value) + jitter);
        }
      }
    }
  }
  return state.devices.map((d) => ({ ...d, status: d.status.map((s) => ({ ...s })) }));
}

export function sendMockCommands(deviceId: string, commands: DeviceStatusItem[]): SmartDevice {
  const state = getMockState();
  const device = state.devices.find((d) => d.id === deviceId);
  if (!device) {
    throw new Error("ไม่พบอุปกรณ์ที่ต้องการสั่งงาน");
  }
  if (!device.online) {
    throw new Error("อุปกรณ์ออฟไลน์ ไม่สามารถสั่งงานได้");
  }

  for (const cmd of commands) {
    setDeviceStatus(device, cmd.code, cmd.value);

    // Sync related simulated states
    if (device.smartType === "plug" && cmd.code === "switch_1") {
      setDeviceStatus(
        device,
        "cur_power",
        cmd.value ? (device.id === "demo-plug-1" ? 1850 : 1420) : 0
      );
      setDeviceStatus(
        device,
        "cur_current",
        cmd.value ? (device.id === "demo-plug-1" ? 835 : 645) : 0
      );
    }
    if (device.smartType === "curtain") {
      if (cmd.code === "control") {
        if (cmd.value === "open") {
          setDeviceStatus(device, "percent_control", 100);
          setDeviceStatus(device, "percent_state", 100);
        } else if (cmd.value === "close") {
          setDeviceStatus(device, "percent_control", 0);
          setDeviceStatus(device, "percent_state", 0);
        }
      } else if (cmd.code === "percent_control") {
        setDeviceStatus(device, "percent_state", cmd.value);
      }
    }
  }

  return { ...device, status: device.status.map((s) => ({ ...s })) };
}

export function listMockScenes(): SmartScene[] {
  return getMockState().scenes;
}

export function triggerMockScene(sceneId: string): SmartScene {
  const state = getMockState();
  const scene = state.scenes.find((s) => s.id === sceneId);
  if (!scene) {
    throw new Error("ไม่พบซีนที่ต้องการเรียกใช้");
  }

  const update = (id: string, cmds: DeviceStatusItem[]) => {
    const dev = state.devices.find((d) => d.id === id);
    if (dev && dev.online) {
      sendMockCommands(id, cmds);
    }
  };

  if (sceneId === "scene-home") {
    update("demo-light-1", [
      { code: "switch_led", value: true },
      { code: "work_mode", value: "white" },
      { code: "bright_value_v2", value: 850 },
    ]);
    update("demo-ac-1", [
      { code: "switch", value: true },
      { code: "temp_set", value: 24 },
      { code: "mode", value: "cool" },
    ]);
    update("demo-curtain-1", [{ code: "percent_control", value: 80 }]);
  } else if (sceneId === "scene-sleep") {
    update("demo-light-1", [{ code: "switch_led", value: false }]);
    update("demo-switch-1", [
      { code: "switch_1", value: false },
      { code: "switch_2", value: false },
    ]);
    update("demo-ac-1", [{ code: "switch", value: false }]);
    update("demo-curtain-1", [{ code: "percent_control", value: 0 }]);
    update("demo-ac-2", [
      { code: "switch", value: true },
      { code: "temp_set", value: 25 },
      { code: "fan_speed_enum", value: "low" },
    ]);
    update("demo-light-2", [
      { code: "switch_led", value: true },
      { code: "bright_value_v2", value: 180 },
    ]);
  } else if (sceneId === "scene-away") {
    update("demo-light-1", [{ code: "switch_led", value: false }]);
    update("demo-light-2", [{ code: "switch_led", value: false }]);
    update("demo-switch-1", [
      { code: "switch_1", value: false },
      { code: "switch_2", value: false },
    ]);
    update("demo-ac-1", [{ code: "switch", value: false }]);
    update("demo-ac-2", [{ code: "switch", value: false }]);
    update("demo-plug-1", [{ code: "switch_1", value: false }]);
    update("demo-cam-1", [{ code: "motion_switch", value: true }]);
  } else if (sceneId === "scene-movie") {
    update("demo-light-1", [
      { code: "switch_led", value: true },
      { code: "work_mode", value: "colour" },
      { code: "bright_value_v2", value: 250 },
      { code: "colour_data_v2", value: JSON.stringify({ h: 265, s: 900, v: 450 }) },
    ]);
    update("demo-switch-1", [
      { code: "switch_1", value: false },
      { code: "switch_2", value: false },
    ]);
    update("demo-curtain-1", [{ code: "percent_control", value: 0 }]);
    update("demo-plug-1", [{ code: "switch_1", value: true }]);
  }

  return scene;
}
