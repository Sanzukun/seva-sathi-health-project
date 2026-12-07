from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from core import (NO_ID, STATUS_LABEL, actor_of, audit, db, first_name, new_access_token, new_id, new_ref,
                  next_seq, normalize_mobile, now_iso, today_ist)
from roles import staff_ctx
from slots import validate_slot

router = APIRouter(prefix="/api/staff")

TRANSITIONS = {
    "confirm": (["awaiting"], "confirmed"),
    "decline": (["awaiting", "confirmed"], "declined"),
    "reschedule": (["awaiting", "confirmed"], None),
    "check_in": (["confirmed"], "checked_in"),
    "no_show": (["confirmed", "checked_in"], "no_show"),
    "start": (["checked_in"], "in_consultation"),
    "complete": (["in_consultation", "checked_in"], "completed"),
}
ACTION_LABEL = {"confirm": "confirm", "decline": "decline", "reschedule": "change the slot of", "check_in": "check in",
                "no_show": "mark as no-show", "start": "call in", "complete": "complete"}


def staff_view(a: dict) -> dict:
    """What shared staff screens show: first name + token only."""
    return {"id": a["id"], "ref_code": a["ref_code"], "token": a.get("token"), "first_name": first_name(a["patient_name"]),
            "status": a["status"], "kind": a.get("kind"), "date": a["date"], "slot_time": a.get("slot_time"),
            "doctor_id": a["doctor_id"], "queue_order": a.get("queue_order"), "checked_in_at": a.get("checked_in_at"),
            "updated_at": a.get("updated_at"), "updated_by": a.get("updated_by"), "is_demo": a.get("is_demo", False)}


async def _doctor(cid: str, doctor_id: str) -> dict:
    d = await db.doctors.find_one({"id": doctor_id, "clinic_id": cid}, NO_ID)
    if not d:
        raise HTTPException(404, "Doctor not found in your clinic.")
    return d


async def _appt(cid: str, appt_id: str) -> dict:
    a = await db.appointments.find_one({"id": appt_id, "clinic_id": cid}, NO_ID)
    if not a:
        raise HTTPException(404, "Appointment not found.")
    return a


async def _touch(doctor_id: str):
    await db.doctors.update_one({"id": doctor_id}, {"$set": {"queue_updated_at": now_iso()}})


async def _set_status(a: dict, sets: dict, action: str, actor: dict, note=None):
    sets = {**sets, "updated_at": now_iso(), "updated_by": actor["label"]}
    res = await db.appointments.update_one({"id": a["id"], "status": a["status"]}, {"$set": sets})
    if res.modified_count == 0:
        raise HTTPException(409, "This appointment was just changed by someone else. The list will refresh.")
    await audit(a["clinic_id"], action, actor, appt={**a, **sets}, from_status=a["status"],
                to_status=sets.get("status", a["status"]), note=note)
    await _touch(a["doctor_id"])
    return {**a, **sets}


@router.get("/board")
async def board(date: Optional[str] = None, ctx: dict = Depends(staff_ctx)):
    cid = ctx["clinic_id"]
    day = date or today_ist()
    doctors = await db.doctors.find({"clinic_id": cid}, NO_ID).sort("name", 1).to_list(100)
    appts = await db.appointments.find({"clinic_id": cid, "date": day, "status": {"$ne": "deleted"}},
                                       NO_ID).to_list(2000)
    pending = await db.appointments.find({"clinic_id": cid, "status": "awaiting", "date": {"$gte": today_ist()}},
                                         NO_ID).sort([("date", 1), ("slot_time", 1)]).to_list(500)
    c = ctx["clinic"]
    return {
        "clinic": {k: c.get(k) for k in ("id", "name", "area", "address", "phone", "active", "queue_paused",
                                         "queue_updated_at", "is_demo")},
        "doctors": [{k: d.get(k) for k in ("id", "name", "specialty", "active", "avg_consult_minutes", "slot_minutes",
                                           "slot_capacity", "is_demo")} for d in doctors],
        "date": day, "today": today_ist(), "server_time": now_iso(),
        "appointments": [staff_view(a) for a in appts],
        "pending_requests": [staff_view(a) for a in pending],
    }


@router.get("/appointments/{appt_id}")
async def appointment_details(appt_id: str, ctx: dict = Depends(staff_ctx)):
    a = await _appt(ctx["clinic_id"], appt_id)
    fields = ("action", "from_status", "to_status", "actor_label", "note", "at")
    events = await db.audit_events.find({"appointment_id": appt_id}, NO_ID).sort("at", 1).to_list(200)
    history = [{k: e.get(k) for k in fields} for e in events]
    return {**staff_view(a), "patient_name": a["patient_name"], "patient_mobile": a.get("patient_mobile"),
            "reason": a.get("reason"), "created_at": a.get("created_at"), "history": history}


class ActionIn(BaseModel):
    action: str
    date: Optional[str] = None
    slot_time: Optional[str] = None
    note: Optional[str] = Field(None, max_length=200)


@router.post("/appointments/{appt_id}/action")
async def appointment_action(appt_id: str, body: ActionIn, ctx: dict = Depends(staff_ctx)):
    cid, actor = ctx["clinic_id"], actor_of(ctx["member"])
    if body.action not in TRANSITIONS:
        raise HTTPException(422, "Unknown action.")
    a = await _appt(cid, appt_id)
    allowed, to = TRANSITIONS[body.action]
    if a["status"] not in allowed:
        raise HTTPException(409, f"Can't {ACTION_LABEL[body.action]} an appointment that is "
                                 f"{STATUS_LABEL.get(a['status'], a['status'])}.")
    sets, note = {}, body.note
    if body.action in ("confirm", "reschedule"):
        nd, ns = body.date or a["date"], body.slot_time or a.get("slot_time")
        changed = (nd, ns) != (a["date"], a.get("slot_time"))
        if changed or body.action == "confirm":
            await validate_slot(await _doctor(cid, a["doctor_id"]), nd, ns, exclude_id=a["id"])
        if changed:
            sets.update(date=nd, slot_time=ns)
            note = f"Slot changed from {a['date']} {a.get('slot_time')} to {nd} {ns}" + (f". {body.note}" if body.note else "")
        elif body.action == "reschedule":
            raise HTTPException(422, "Pick a different date or time to change the slot.")
    if body.action == "check_in":
        if a["date"] != today_ist():
            raise HTTPException(409, f"Check-in is only possible on the appointment day ({a['date']}).")
        seq = await next_seq(f"token:{cid}:{a['date']}")
        sets["token"] = f"{ctx['clinic'].get('token_prefix') or 'A'}{seq:03d}"
        sets["queue_order"] = await next_seq(f"order:{a['doctor_id']}:{a['date']}")
        sets["checked_in_at"] = now_iso()
    if body.action == "start":
        if ctx["clinic"].get("queue_paused"):
            raise HTTPException(409, "The queue is paused. Resume it to call the next patient.")
        busy = await db.appointments.find_one({"doctor_id": a["doctor_id"], "date": a["date"],
                                               "status": "in_consultation"}, NO_ID)
        if busy:
            raise HTTPException(409, f"{busy.get('token')} is still with the doctor. Complete that visit first.")
        sets["called_at"] = now_iso()
    if to == "completed":
        sets["completed_at"] = now_iso()
    if to:
        sets["status"] = to
    return staff_view(await _set_status(a, sets, body.action, actor, note))


@router.delete("/appointments/{appt_id}")
async def delete_request(appt_id: str, ctx: dict = Depends(staff_ctx)):
    a = await _appt(ctx["clinic_id"], appt_id)
    if a["status"] not in ("awaiting", "confirmed", "declined"):
        raise HTTPException(409, "Only requests that have not been checked in can be deleted.")
    # Soft delete: keep the record for history, drop the patient's contact details
    await db.appointments.update_one({"id": a["id"]}, {"$set": {
        "status": "deleted", "patient_mobile": None, "reason": None, "client_key": None,
        "updated_at": now_iso(), "updated_by": actor_of(ctx["member"])["label"]}})
    await audit(a["clinic_id"], "deleted", actor_of(ctx["member"]), appt=a, from_status=a["status"],
                note="Mistaken request deleted")
    return {"deleted": True}


class WalkinIn(BaseModel):
    doctor_id: str
    patient_name: str = Field(min_length=1, max_length=60)
    mobile: Optional[str] = Field(None, max_length=20)


@router.post("/walkins")
async def add_walkin(body: WalkinIn, ctx: dict = Depends(staff_ctx)):
    cid, actor = ctx["clinic_id"], actor_of(ctx["member"])
    doctor = await _doctor(cid, body.doctor_id)
    if not doctor.get("active"):
        raise HTTPException(409, "This doctor is inactive.")
    mobile = None
    if body.mobile and body.mobile.strip():
        mobile = normalize_mobile(body.mobile)
        if not mobile:
            raise HTTPException(422, "Mobile number should be 10 digits (or leave it empty).")
    day, ts = today_ist(), now_iso()
    a = {
        "id": new_id(), "ref_code": new_ref(), "access_token": new_access_token(), "clinic_id": cid,
        "doctor_id": doctor["id"], "patient_name": " ".join(body.patient_name.split()), "patient_mobile": mobile,
        "reason": None, "date": day, "slot_time": None, "kind": "walkin", "status": "checked_in",
        "token": f"{ctx['clinic'].get('token_prefix') or 'A'}{await next_seq(f'token:{cid}:{day}'):03d}",
        "queue_order": await next_seq(f"order:{doctor['id']}:{day}"), "checked_in_at": ts,
        "created_at": ts, "updated_at": ts, "updated_by": actor["label"], "is_demo": bool(doctor.get("is_demo")),
    }
    await db.appointments.insert_one(a)
    await audit(cid, "walkin_added", actor, appt=a, to_status="checked_in")
    await _touch(doctor["id"])
    return {**staff_view(a), "access_token": a["access_token"]}


class DoctorIn(BaseModel):
    doctor_id: str
    current_id: Optional[str] = None


async def _current(cid, doctor_id):
    return await db.appointments.find_one({"clinic_id": cid, "doctor_id": doctor_id, "date": today_ist(),
                                           "status": "in_consultation"}, NO_ID)


@router.post("/queue/next")
async def next_patient(body: DoctorIn, ctx: dict = Depends(staff_ctx)):
    cid, actor = ctx["clinic_id"], actor_of(ctx["member"])
    await _doctor(cid, body.doctor_id)
    if ctx["clinic"].get("queue_paused"):
        raise HTTPException(409, "The queue is paused. Resume it to call the next patient.")
    cur = await _current(cid, body.doctor_id)
    if "current_id" in body.model_fields_set and (cur or {}).get("id") != body.current_id:
        raise HTTPException(409, "The queue just changed (maybe a double tap). The board has been refreshed; check before pressing again.")
    waiting = await db.appointments.find({"clinic_id": cid, "doctor_id": body.doctor_id, "date": today_ist(),
                                          "status": "checked_in"}, NO_ID).sort("queue_order", 1).to_list(1)
    if not cur and not waiting:
        raise HTTPException(409, "No checked-in patients are waiting for this doctor.")
    done = None
    if cur:
        await _set_status(cur, {"status": "completed", "completed_at": now_iso()}, "complete", actor)
        done = cur.get("token")
    called = None
    if waiting:
        n = await _set_status(waiting[0], {"status": "in_consultation", "called_at": now_iso()}, "start", actor)
        called = {"token": n.get("token"), "first_name": first_name(n["patient_name"])}
    return {"completed": done, "called": called}


@router.post("/queue/complete")
async def complete_current(body: DoctorIn, ctx: dict = Depends(staff_ctx)):
    cur = await _current(ctx["clinic_id"], body.doctor_id)
    if not cur:
        raise HTTPException(409, "No patient is with the doctor right now.")
    await _set_status(cur, {"status": "completed", "completed_at": now_iso()}, "complete", actor_of(ctx["member"]))
    return {"completed": cur.get("token")}


class PauseIn(BaseModel):
    paused: bool


@router.post("/queue/pause")
async def pause_queue(body: PauseIn, ctx: dict = Depends(staff_ctx)):
    cid = ctx["clinic_id"]
    await db.clinics.update_one({"id": cid}, {"$set": {"queue_paused": body.paused, "queue_updated_at": now_iso()}})
    await audit(cid, "queue_paused" if body.paused else "queue_resumed", actor_of(ctx["member"]))
    return {"queue_paused": body.paused}


class MoveIn(BaseModel):
    appointment_id: str
    direction: Literal["up", "down"]


@router.post("/queue/move")
async def move_in_queue(body: MoveIn, ctx: dict = Depends(staff_ctx)):
    cid = ctx["clinic_id"]
    a = await _appt(cid, body.appointment_id)
    if a["status"] != "checked_in":
        raise HTTPException(409, "Only waiting (checked-in) patients can be moved.")
    line = await db.appointments.find({"clinic_id": cid, "doctor_id": a["doctor_id"], "date": a["date"],
                                       "status": "checked_in"}, NO_ID).sort("queue_order", 1).to_list(500)
    i = next(i for i, x in enumerate(line) if x["id"] == a["id"])
    j = i - 1 if body.direction == "up" else i + 1
    if j < 0 or j >= len(line):
        raise HTTPException(409, "Already at the " + ("front" if body.direction == "up" else "end") + " of the queue.")
    other = line[j]
    await db.appointments.update_one({"id": a["id"]}, {"$set": {"queue_order": other["queue_order"], "updated_at": now_iso()}})
    await db.appointments.update_one({"id": other["id"]}, {"$set": {"queue_order": a["queue_order"], "updated_at": now_iso()}})
    await audit(cid, f"moved_{body.direction}", actor_of(ctx["member"]), appt=a, from_status="checked_in",
                to_status="checked_in", note=f"Swapped with {other.get('token')}")
    await _touch(a["doctor_id"])
    return {"moved": True}


class DurationIn(BaseModel):
    minutes: Optional[int] = Field(None, ge=1, le=120)


@router.patch("/doctors/{doctor_id}/duration")
async def set_duration(doctor_id: str, body: DurationIn, ctx: dict = Depends(staff_ctx)):
    await _doctor(ctx["clinic_id"], doctor_id)
    await db.doctors.update_one({"id": doctor_id}, {"$set": {"avg_consult_minutes": body.minutes,
                                                              "queue_updated_at": now_iso()}})
    await audit(ctx["clinic_id"], "duration_set", actor_of(ctx["member"]),
                note=f"Average consultation set to {body.minutes or 'not set'} min")
    return {"avg_consult_minutes": body.minutes}
