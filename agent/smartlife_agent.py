import asyncio
import contextvars
import json
import logging
import os
from contextlib import asynccontextmanager
from typing import Optional

import httpx
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI
from pydantic import BaseModel

from google.antigravity import Agent, LocalAgentConfig, types
from google.antigravity.triggers import TriggerContext, every

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("smartlife-agent")

WEB_URL = os.getenv("SMARTLIFE_WEB_URL", "http://localhost:3000").rstrip("/")
AGENT_USER = os.getenv("SMARTLIFE_AGENT_USER", "admin")
AGENT_PASS = os.getenv("SMARTLIFE_AGENT_PASS", "admin1234")
MONITOR_INTERVAL_SEC = max(60, int(os.getenv("MONITOR_INTERVAL_SEC", "300")))

# Per-request Bearer token so web users act with their own permissions
request_token_var: contextvars.ContextVar[Optional[str]] = contextvars.ContextVar(
    "request_token_var", default=None
)

_service_token: Optional[str] = None
_latest_alerts: list[dict] = []


async def get_auth_token() -> str:
    """Returns the caller's Bearer token or logs in using the background service account."""
    caller_token = request_token_var.get()
    if caller_token:
        return caller_token

    global _service_token
    if _service_token:
        return _service_token

    async with httpx.AsyncClient(timeout=10.0) as client:
        res = await client.post(
            f"{WEB_URL}/api/auth/login",
            json={"username": AGENT_USER, "password": AGENT_PASS},
        )
        res.raise_for_status()
        data = res.json()
        _service_token = data.get("token", "")
        return _service_token


async def api_request(method: str, path: str, json_body: Optional[dict] = None) -> dict:
    token = await get_auth_token()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    async with httpx.AsyncClient(timeout=15.0) as client:
        res = await client.request(method, f"{WEB_URL}{path}", headers=headers, json=json_body)
        if res.status_code == 401 and not request_token_var.get():
            # Refresh expired service token once
            global _service_token
            _service_token = None
            token = await get_auth_token()
            headers = {"Authorization": f"Bearer {token}"}
            res = await client.request(method, f"{WEB_URL}{path}", headers=headers, json=json_body)
        res.raise_for_status()
        return res.json()


# =============================================================================
# Custom Tools for Google Antigravity SDK Agent
# =============================================================================

async def list_devices(room: str = "") -> str:
    """Lists all Smart Life devices in the home, including online state, room, and status DPs.

    Args:
        room: Optional Thai/English room name filter (e.g. "ห้องนั่งเล่น"). Leave empty for all rooms.
    """
    data = await api_request("GET", "/api/devices")
    devices = data.get("devices", [])
    if room.strip():
        q = room.strip().lower()
        devices = [d for d in devices if q in str(d.get("room", "")).lower()]

    compact = [
        {
            "id": d["id"],
            "name": d["name"],
            "room": d["room"],
            "type": d["smartType"],
            "online": d["online"],
            "status": d["status"],
        }
        for d in devices
    ]
    return json.dumps({"mode": data.get("mode"), "devices": compact}, ensure_ascii=False)


async def control_device(device_id: str, device_name: str, commands_json: str) -> str:
    """Sends control commands to a Smart Life device.

    Args:
        device_id: Exact device ID from list_devices (e.g. "demo-ac-1").
        device_name: Human-readable device name for activity logging.
        commands_json: JSON array of Tuya DP commands, e.g. '[{"code": "switch", "value": true}, {"code": "temp_set", "value": 24}]'.
    """
    try:
        commands = json.loads(commands_json)
        if not isinstance(commands, list):
            return json.dumps({"error": "commands_json must be a JSON array"}, ensure_ascii=False)
    except json.JSONDecodeError as exc:
        return json.dumps({"error": f"Invalid JSON: {exc}"}, ensure_ascii=False)

    res = await api_request(
        "POST",
        f"/api/devices/{device_id}/command",
        {"deviceName": device_name, "commands": commands},
    )
    return json.dumps({"ok": res.get("ok", True), "deviceName": device_name}, ensure_ascii=False)


async def list_scenes() -> str:
    """Lists all available Tap-to-Run scenes configured in Smart Life."""
    data = await api_request("GET", "/api/scenes")
    return json.dumps(data.get("scenes", []), ensure_ascii=False)


async def trigger_scene(scene_id: str, scene_name: str, home_id: str = "") -> str:
    """Triggers a Tap-to-Run scene by scene_id.

    Args:
        scene_id: Exact scene ID from list_scenes (e.g. "scene-movie").
        scene_name: Scene name for activity logging.
        home_id: Optional home ID from list_scenes.
    """
    res = await api_request(
        "POST",
        "/api/scenes/trigger",
        {"homeId": home_id, "sceneId": scene_id, "sceneName": scene_name},
    )
    return json.dumps({"ok": res.get("ok", True), "sceneName": scene_name}, ensure_ascii=False)


async def get_home_summary() -> str:
    """Returns a quick summary of total power (W), average temperature, online devices, and recent logs."""
    devices_data = await api_request("GET", "/api/devices")
    analytics_data = await api_request("GET", "/api/analytics?hours=24")
    devices = devices_data.get("devices", [])

    online = [d for d in devices if d.get("online")]
    total_w = 0.0
    temps = []
    alerts = []

    for d in online:
        for st in d.get("status", []):
            code = st.get("code")
            val = st.get("value")
            if code == "cur_power" and isinstance(val, (int, float)):
                total_w += val / 10.0 if val > 500 else float(val)
            elif code in ("va_temperature", "temp_current") and isinstance(val, (int, float)):
                temps.append(val / 10.0 if val > 100 else float(val))
            elif code == "doorcontact_state" and val is True:
                alerts.append(f"ประตู/หน้าต่างเปิดอยู่: {d['name']}")

    return json.dumps(
        {
            "total_devices": len(devices),
            "online_devices": len(online),
            "total_power_w": round(total_w, 1),
            "avg_temp_c": round(sum(temps) / len(temps), 1) if temps else None,
            "alerts": alerts,
            "recent_logs": analytics_data.get("logs", [])[:5],
        },
        ensure_ascii=False,
    )


# =============================================================================
# Periodic Home Monitoring Trigger
# =============================================================================

async def periodic_home_check(ctx: TriggerContext):
    """Runs periodically in the background to check for open doors or high power load."""
    try:
        summary_raw = await get_home_summary()
        summary = json.loads(summary_raw)
        alerts = summary.get("alerts", [])
        total_w = summary.get("total_power_w", 0)
        if total_w > 2500:
            alerts.append(f"การใช้ไฟรวมสูงกว่าปกติ: {total_w} W")

        if alerts:
            msg = " | ".join(alerts)
            logger.warning("HOME ALERT: %s", msg)
            _latest_alerts.insert(0, {"message": msg})
            del _latest_alerts[10:]
            await ctx.send(f"แจ้งเตือนตรวจพบความผิดปกติในบ้าน: {msg}")
    except Exception as exc:
        logger.debug("Periodic check skipped: %s", exc)


SYSTEM_INSTRUCTIONS = """คุณคือ Smart Life AI Assistant ผู้ช่วยดูแลบ้านอัจฉริยะที่เชื่อมต่อกับ Smart Life Hub
หน้าที่ของคุณ:
1. ตอบคำถามและสั่งงานอุปกรณ์ Smart Life ด้วยภาษาไทยที่สุภาพ กระชับ และชัดเจน (หรือภาษาอังกฤษหากผู้ใช้พิมพ์ภาษาอังกฤษ)
2. ก่อนสั่งงานอุปกรณ์ ให้เรียก `list_devices` หรือ `list_scenes` เพื่อตรวจสอบ `device_id` และรหัส DP (`code`) ที่ถูกต้องเสมอ
3. หลังสั่งงานสำเร็จ ให้สรุปผลให้ผู้ใช้ทราบสั้น ๆ พร้อมค่าที่ตั้งใหม่
4. หากอุปกรณ์ออฟไลน์ ห้ามฝืนสั่งงาน ให้แจ้งผู้ใช้อย่างสุภาพว่าอุปกรณ์ออฟไลน์อยู่"""


def build_agent_config() -> LocalAgentConfig:
    return LocalAgentConfig(
        system_instructions=SYSTEM_INSTRUCTIONS,
        tools=[
            list_devices,
            control_device,
            list_scenes,
            trigger_scene,
            get_home_summary,
        ],
        triggers=[every(MONITOR_INTERVAL_SEC, periodic_home_check)],
        budget_config=types.BudgetConfig(
            max_model_calls=8,
            max_tool_calls=12,
            max_total_tokens=40_000,
        ),
    )


_agent_instance: Optional[Agent] = None
_agent_lock = asyncio.Lock()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _agent_instance
    if os.getenv("GEMINI_API_KEY"):
        try:
            config = build_agent_config()
            _agent_instance = Agent(config=config)
            await _agent_instance.__aenter__()
            logger.info("Google Antigravity SDK Smart Life Agent started.")
        except Exception as exc:
            logger.error("Failed to start Antigravity Agent: %s", exc)
            _agent_instance = None
    else:
        logger.warning("GEMINI_API_KEY not set — AI Agent running in standby mode.")
    try:
        yield
    finally:
        if _agent_instance is not None:
            await _agent_instance.__aexit__(None, None, None)
            _agent_instance = None


app = FastAPI(title="Smart Life Hub AI Agent", lifespan=lifespan)


class ChatRequest(BaseModel):
    message: str
    token: Optional[str] = None


@app.get("/health")
async def health():
    return {
        "ok": True,
        "agent_ready": _agent_instance is not None,
        "has_gemini_key": bool(os.getenv("GEMINI_API_KEY")),
        "alerts": _latest_alerts[:5],
    }


@app.post("/chat")
async def chat(req: ChatRequest):
    if not os.getenv("GEMINI_API_KEY") or _agent_instance is None:
        return {
            "ok": False,
            "reply": (
                "ยังไม่ได้ตั้งค่า GEMINI_API_KEY สำหรับ AI Agent "
                "(สร้างฟรีได้ที่ https://aistudio.google.com/app/api-keys แล้วใส่ในไฟล์ .env)"
            ),
        }

    token_reset = request_token_var.set(req.token)
    try:
        async with _agent_lock:
            response = await _agent_instance.chat(req.message)
            text = await response.text()
            return {"ok": True, "reply": text}
    except Exception as exc:
        logger.exception("Agent chat error")
        return {"ok": False, "reply": f"เกิดข้อผิดพลาดในการประมวลผล AI: {exc}"}
    finally:
        request_token_var.reset(token_reset)


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
