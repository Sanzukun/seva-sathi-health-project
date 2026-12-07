import time
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from core import (AREAS, BOOKING_DAYS, NO_ID, PATIENT_ACTOR, audit, db, first_name, new_access_token, new_id,
                  new_ref, normalize_mobile, now_iso, today_ist)
from slots import (booked_counts, booking_dates, next_available, parse_booking_date, slots_with_status,
                   validate_slot)

router = APIRouter(prefix="/api/public")

_lookup_hits: dict[str, list[float]] = {}


def public_clinic(c: dict) -> dict:
    return {k: c.get(k) for k in ("id", "name", "area", "branch", "address", "phone", "is_demo", "active")}


def public_doctor(d: dict) -> dict:
    return {k: d.get(k) for k in ("id", "clinic_id", "name", "specialty", "qualification", "fee", "hours",
                                  "slot_minutes", "avg_consult_minutes", "photo_url", "schedule_note", "is_demo")}


async def _active_clinics(area: Optional[str] = None) -> dict:
    q = {"active": True}
    if area:
        q["area"] = area
    return {c["id"]: c async for c in db.clinics.find(q, NO_ID)}


async def _active_doctor(doctor_id: str) -> tuple[dict, dict]:
    doctor = await db.doctors.find_one({"id": doctor_id}, NO_ID)
    clinic = doctor and await db.clinics.find_one({"id": doctor["clinic_id"]}, NO_ID)
    if not doctor or not clinic:
        raise HTTPException(404, "Doctor not found.")
    if not doctor.get("active") or not clinic.get("active"):
        raise HTTPException(409, "This doctor is not accepting appointment requests right now.")
    return doctor, clinic


@router.get("/meta")
async def meta():
    specs = await db.specialties.find({"active": True}, NO_ID).sort("name", 1).to_list(200)
    return {"areas": AREAS, "specialties": [s["name"] for s in specs], "booking_days": BOOKING_DAYS,
            "today": today_ist()}


@router.get("/doctors")
async def list_doctors(area: Optional[str] = None, specialty: Optional[str] = None, clinic_id: Optional[str] = None,
                       q: Optional[str] = None, available: Optional[str] = None):
    clinics = await _active_clinics(area if area in AREAS else None)
    dq = {"active": True, "clinic_id": {"$in": list(clinics)}}
    if clinic_id:
        dq["clinic_id"] = clinic_id if clinic_id in clinics else "__none__"
    if specialty:
        dq["specialty"] = specialty
    docs = await db.doctors.find(dq, NO_ID).to_list(500)
    if q and q.strip():
        ql = q.strip().lower()
        docs = [d for d in docs if ql in d["name"].lower() or ql in d["specialty"].lower()
                or ql in clinics[d["clinic_id"]]["name"].lower()]
    nxt = await next_available(docs, 7)
    today = today_ist()
    items = []
    for d in docs:
        n = nxt[d["id"]]
        if available == "today" and not (n and n["date"] == today):
            continue
        if available == "week" and not n:
            continue
        c = clinics[d["clinic_id"]]
        items.append({**public_doctor(d), "clinic": {"id": c["id"], "name": c["name"], "area": c["area"], "branch": c.get("branch")},
                      "next_slot": n})
    items.sort(key=lambda x: (x["next_slot"] is None, (x["next_slot"] or {}).get("date", ""),
                              (x["next_slot"] or {}).get("time", ""), x["name"]))
    return {"doctors": items,
            "clinics": sorted([{"id": c["id"], "name": c["name"], "area": c["area"]} for c in clinics.values()],
                              key=lambda c: c["name"])}


@router.get("/doctors/{doctor_id}")
async def doctor_detail(doctor_id: str):
    doctor, clinic = await _active_doctor(doctor_id)
    dates = booking_dates()
    counts = await booked_counts([doctor["id"]], [d.isoformat() for d in dates])
    days = []
    for d in dates:
        s = slots_with_status(doctor, d, counts)
        days.append({"date": d.isoformat(), "total": len(s), "available": sum(1 for x in s if x["available"])})
    nxt = (await next_available([doctor], BOOKING_DAYS))[doctor["id"]]
    return {"doctor": public_doctor(doctor), "clinic": public_clinic(clinic), "days": days, "next_slot": nxt}


@router.get("/doctors/{doctor_id}/slots")
async def doctor_slots(doctor_id: str, date: str):
    doctor, _ = await _active_doctor(doctor_id)
    d = parse_booking_date(date)
    counts = await booked_counts([doctor["id"]], [date])
    return {"date": date, "slots": slots_with_status(doctor, d, counts)}


@router.get("/clinics")
async def list_clinics(area: Optional[str] = None):
    clinics = await _active_clinics(area if area in AREAS else None)
    out = []
    for c in clinics.values():
        n = await db.doctors.count_documents({"clinic_id": c["id"], "active": True})
        out.append({**public_clinic(c), "doctor_count": n})
    return sorted(out, key=lambda c: (c["area"], c["name"]))


@router.get("/clinics/{clinic_id}")
async def clinic_detail(clinic_id: str):
    c = await db.clinics.find_one({"id": clinic_id, "active": True}, NO_ID)
    if not c:
        raise HTTPException(404, "Clinic not found or not active.")
    docs = await db.doctors.find({"clinic_id": clinic_id, "active": True}, NO_ID).to_list(100)
    nxt = await next_available(docs, 7)
    return {"clinic": public_clinic(c),
            "doctors": [{**public_doctor(d), "next_slot": nxt[d["id"]]} for d in docs]}


class RequestIn(BaseModel):
    doctor_id: str
    date: str
    slot_time: str
    patient_name: str = Field(min_length=2, max_length=60)
    mobile: str = Field(max_length=20)
    reason: Optional[str] = Field(None, max_length=200)
    client_key: str = Field(min_length=8, max_length=64)


def _receipt(a: dict, duplicate=False) -> dict:
    return {"ref_code": a["ref_code"], "access_token": a["access_token"], "status": a["status"],
            "duplicate": duplicate}


async def create_request(body: RequestIn, user_id: str) -> dict:
    """Called only from the signed-in patient route."""
    existing = await db.appointments.find_one({"client_key": body.client_key}, NO_ID)
    if existing:
        if existing.get("user_id") != user_id:
            raise HTTPException(409, "Please reload the page and try again.")
        return _receipt(existing, duplicate=True)
    name = " ".join(body.patient_name.split())
    if len(name) < 2:
        raise HTTPException(422, "Please enter the patient's name.")
    mobile = normalize_mobile(body.mobile)
    if not mobile:
        raise HTTPException(422, "Please enter a valid 10-digit Indian mobile number.")
    doctor, clinic = await _active_doctor(body.doctor_id)
    await validate_slot(doctor, body.date, body.slot_time)
    dup = await db.appointments.find_one({"patient_mobile": mobile, "doctor_id": doctor["id"], "date": body.date,
                                          "status": {"$in": ["awaiting", "confirmed", "checked_in"]}})
    if dup:
        raise HTTPException(409, f"This mobile number already has an open request with {doctor['name']} on that "
                                 "date. Please check that request's status instead of sending another.")
    ts = now_iso()
    a = {
        "id": new_id(), "ref_code": new_ref(), "access_token": new_access_token(), "client_key": body.client_key,
        "clinic_id": clinic["id"], "doctor_id": doctor["id"], "patient_name": name, "patient_mobile": mobile,
        "reason": (body.reason or "").strip()[:200] or None, "date": body.date, "slot_time": body.slot_time,
        "kind": "request", "status": "awaiting", "token": None, "queue_order": None, "user_id": user_id,
        "created_at": ts, "updated_at": ts, "updated_by": PATIENT_ACTOR["label"],
        "is_demo": bool(doctor.get("is_demo") or clinic.get("is_demo")),
    }
    try:
        await db.appointments.insert_one(a)
    except DuplicateKeyError:
        again = await db.appointments.find_one({"client_key": body.client_key}, NO_ID)
        if again and again.get("user_id") == user_id:
            return _receipt(again, duplicate=True)
        raise HTTPException(409, "Please try submitting again.")
    await audit(clinic["id"], "requested", PATIENT_ACTOR, appt=a, to_status="awaiting")
    return _receipt(a)


async def status_snapshot(a: dict) -> dict:
    clinic = await db.clinics.find_one({"id": a["clinic_id"]}, NO_ID) or {}
    doctor = await db.doctors.find_one({"id": a["doctor_id"]}, NO_ID) or {}
    last = [a.get("updated_at"), clinic.get("queue_updated_at"), doctor.get("queue_updated_at")]
    data = {
        "ref_code": a["ref_code"], "status": a["status"], "kind": a.get("kind"), "first_name": first_name(a["patient_name"]),
        "date": a["date"], "slot_time": a.get("slot_time"), "token": a.get("token"),
        "doctor": {"id": doctor.get("id"), "name": doctor.get("name"), "specialty": doctor.get("specialty")},
        "clinic": public_clinic(clinic) if clinic else None, "queue_paused": bool(clinic.get("queue_paused")),
        "position": None, "people_ahead": None, "now_serving": None, "estimated_wait_minutes": None,
        "avg_consult_minutes": doctor.get("avg_consult_minutes"), "is_demo": a.get("is_demo", False),
        "server_time": now_iso(),
    }
    if a["status"] in ("checked_in", "in_consultation"):
        q = {"doctor_id": a["doctor_id"], "date": a["date"]}
        serving = await db.appointments.find_one({**q, "status": "in_consultation"}, NO_ID)
        data["now_serving"] = serving["token"] if serving else None
        if a["status"] == "checked_in":
            line = await db.appointments.find({**q, "status": "checked_in"}, {"_id": 0, "id": 1}).sort(
                "queue_order", 1).to_list(500)
            idx = next((i for i, x in enumerate(line) if x["id"] == a["id"]), 0)
            data["position"] = idx + 1
            data["people_ahead"] = idx + (1 if serving else 0)
            avg = doctor.get("avg_consult_minutes")
            if avg:
                data["estimated_wait_minutes"] = data["people_ahead"] * int(avg)
    data["last_updated"] = max(x for x in last if x)
    return data


@router.get("/status/{access_token}")
async def get_status(access_token: str):
    a = await db.appointments.find_one({"access_token": access_token, "status": {"$ne": "deleted"}}, NO_ID)
    if not a:
        raise HTTPException(404, "This status link is not valid. The request may have been removed by the clinic.")
    if a.get("user_id"):
        raise HTTPException(403, "sign_in_required")
    return await status_snapshot(a)


class LookupIn(BaseModel):
    ref_code: str = Field(max_length=20)
    mobile: str = Field(max_length=20)


@router.post("/status/lookup")
async def lookup_status(body: LookupIn, request: Request):
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "")).split(",")[0]
    now = time.time()
    hits = [t for t in _lookup_hits.get(ip, []) if now - t < 300]
    if len(hits) >= 15:
        raise HTTPException(429, "Too many attempts. Please wait a few minutes and try again.")
    _lookup_hits[ip] = hits + [now]
    ref = body.ref_code.strip().upper()
    if not ref.startswith("CQ-"):
        ref = "CQ-" + ref.removeprefix("CQ")
    a = await db.appointments.find_one({"ref_code": ref, "status": {"$ne": "deleted"}, "patient_mobile": normalize_mobile(body.mobile) or "-"},
                                       {"_id": 0, "access_token": 1})
    if not a:
        raise HTTPException(404, "No appointment matches that reference code and mobile number.")
    return {"access_token": a["access_token"]}
