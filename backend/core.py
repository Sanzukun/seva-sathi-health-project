import logging
import os
import re
import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel, ReturnDocument

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

IST = ZoneInfo("Asia/Kolkata")
AREAS = ["Asansol", "Kulti", "Barakar"]
# Statuses that occupy a slot's capacity
HOLDING = ["awaiting", "confirmed", "checked_in", "in_consultation", "completed"]
STATUS_LABEL = {
    "awaiting": "awaiting clinic confirmation",
    "confirmed": "confirmed",
    "declined": "declined",
    "checked_in": "checked in",
    "in_consultation": "with the doctor",
    "completed": "completed",
    "no_show": "marked as no-show",
}
BOOKING_DAYS = 14
NO_ID = {"_id": 0}
PATIENT_ACTOR = {"user_id": None, "email": None, "label": "Patient (online request)"}

INDEXES: dict[str, list[IndexModel]] = {
    "clinics": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                IndexModel([("area", ASCENDING), ("active", ASCENDING)], name="area_active")],
    "doctors": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                IndexModel([("clinic_id", ASCENDING), ("active", ASCENDING)], name="clinic_active")],
    "appointments": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("access_token", ASCENDING)], name="access_token", unique=True),
        IndexModel([("ref_code", ASCENDING)], name="ref_code", unique=True),
        IndexModel([("client_key", ASCENDING)], name="client_key", unique=True,
                   partialFilterExpression={"client_key": {"$type": "string"}}),
        IndexModel([("clinic_id", ASCENDING), ("date", ASCENDING)], name="clinic_date"),
        IndexModel([("doctor_id", ASCENDING), ("date", ASCENDING), ("status", ASCENDING)], name="doctor_date_status"),
        IndexModel([("patient_mobile", ASCENDING), ("doctor_id", ASCENDING), ("date", ASCENDING)], name="dup_check"),
        IndexModel([("user_id", ASCENDING), ("date", DESCENDING)], name="user_date"),
    ],
    "audit_events": [IndexModel([("appointment_id", ASCENDING)], name="appointment"),
                     IndexModel([("clinic_id", ASCENDING), ("at", DESCENDING)], name="clinic_at"),
                     IndexModel([("at", DESCENDING)], name="at_desc")],
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
              IndexModel([("email", ASCENDING)], name="email")],
    "staff_invites": [IndexModel([("email", ASCENDING)], name="email", unique=True)],
    "specialties": [IndexModel([("name", ASCENDING)], name="name", unique=True)],
    "patient_profiles": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "help_messages": [IndexModel([("session_id", ASCENDING), ("at", ASCENDING)], name="session_at"),
                      IndexModel([("expires_at", ASCENDING)], name="ttl_24h", expireAfterSeconds=0)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logging.getLogger(__name__).error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


def clean(doc):
    return {k: v for k, v in doc.items() if k != "_id"} if doc else doc


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def now_ist() -> datetime:
    return datetime.now(IST)


def today_ist() -> str:
    return now_ist().date().isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


_REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def new_ref() -> str:
    return "CQ-" + "".join(secrets.choice(_REF_ALPHABET) for _ in range(6))


def new_access_token() -> str:
    return secrets.token_urlsafe(24)


def first_name(name: str) -> str:
    return (name or "").strip().split(" ")[0][:30]


def normalize_mobile(raw: str) -> Optional[str]:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits if re.fullmatch(r"[6-9]\d{9}", digits) else None


def actor_of(member: dict) -> dict:
    return {"user_id": member["user_id"], "email": member.get("email"),
            "label": member.get("name") or member.get("email") or "Staff"}


async def audit(clinic_id, action, actor, appt=None, from_status=None, to_status=None, note=None):
    await db.audit_events.insert_one({
        "id": new_id(),
        "clinic_id": clinic_id,
        "appointment_id": appt["id"] if appt else None,
        "ref_code": appt.get("ref_code") if appt else None,
        "token": appt.get("token") if appt else None,
        "action": action,
        "from_status": from_status,
        "to_status": to_status,
        "actor_user_id": actor.get("user_id"),
        "actor_email": actor.get("email"),
        "actor_label": actor.get("label"),
        "note": note,
        "at": now_iso(),
        "is_demo": bool(appt.get("is_demo")) if appt else False,
    })


async def next_seq(key: str) -> int:
    doc = await db.counters.find_one_and_update({"_id": key}, {"$inc": {"seq": 1}}, upsert=True,
                                                return_document=ReturnDocument.AFTER)
    return doc["seq"]
