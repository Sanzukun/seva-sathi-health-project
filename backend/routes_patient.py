from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from core import NO_ID, db, normalize_mobile, now_iso
from roles import current_member
from routes_public import RequestIn, create_request, status_snapshot

router = APIRouter(prefix="/api/patient")


class ProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    mobile: str = Field(max_length=20)


async def _profile(user_id: str):
    return await db.patient_profiles.find_one({"user_id": user_id}, NO_ID)


async def _save_profile(user_id: str, name: str, mobile: str) -> dict:
    name = " ".join(name.split())
    m = normalize_mobile(mobile)
    if len(name) < 2:
        raise HTTPException(422, "Please enter your name.")
    if not m:
        raise HTTPException(422, "Please enter a valid 10-digit Indian mobile number.")
    await db.patient_profiles.update_one(
        {"user_id": user_id},
        {"$set": {"name": name, "mobile": m, "updated_at": now_iso()}, "$setOnInsert": {"created_at": now_iso()}},
        upsert=True)
    return {"name": name, "mobile": m}


@router.get("/profile")
async def get_profile(member: dict = Depends(current_member)):
    p = await _profile(member["user_id"])
    return {"profile": {"name": p["name"], "mobile": p["mobile"]} if p else None,
            "suggested_name": member.get("name") or "", "email": member.get("email")}


@router.put("/profile")
async def put_profile(body: ProfileIn, member: dict = Depends(current_member)):
    return {"profile": await _save_profile(member["user_id"], body.name, body.mobile)}


class PatientRequestIn(RequestIn):
    save_profile: bool = True


@router.post("/appointments")
async def request_appointment(body: PatientRequestIn, member: dict = Depends(current_member)):
    receipt = await create_request(body, member["user_id"])
    if body.save_profile:
        await _save_profile(member["user_id"], body.patient_name, body.mobile)
    return receipt


@router.get("/status/{access_token}")
async def my_status(access_token: str, member: dict = Depends(current_member)):
    a = await db.appointments.find_one({"access_token": access_token, "status": {"$ne": "deleted"}}, NO_ID)
    if not a or (a.get("user_id") and a["user_id"] != member["user_id"]):
        raise HTTPException(404, "This appointment isn't linked to the account you're signed in with.")
    return await status_snapshot(a)


@router.get("/appointments")
async def my_appointments(member: dict = Depends(current_member)):
    appts = await db.appointments.find({"user_id": member["user_id"], "status": {"$ne": "deleted"}}, NO_ID) \
        .sort([("date", -1), ("slot_time", -1)]).to_list(50)
    out = []
    for a in appts:
        snap = await status_snapshot(a)
        out.append({**snap, "access_token": a["access_token"]})
    return {"appointments": out}
