import re
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from core import AREAS, NO_ID, actor_of, audit, clean, db, new_id, now_iso
from roles import IN_ENV, RANK, ROLES, current_member, effective_role, require_role
from seed import remove_demo, seed_demo

router = APIRouter(prefix="/api")
admin_only = require_role("admin")
_TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


@router.get("/me")
async def me(member: dict = Depends(current_member)):
    clinic = None
    if member.get("clinic_id"):
        c = await db.clinics.find_one({"id": member["clinic_id"]}, NO_ID)
        clinic = c and {"id": c["id"], "name": c["name"], "area": c["area"], "active": c.get("active")}
    return {"user_id": member["user_id"], "email": member.get("email"), "name": member.get("name"),
            "role": member["role"], "clinic_id": member.get("clinic_id"), "clinic": clinic}


def _check_phone(v):
    if v is None or not v.strip():
        return None
    digits = re.sub(r"\D", "", v)
    if not 8 <= len(digits) <= 13:
        raise ValueError("Phone number should have 8 to 13 digits")
    return v.strip()


class ClinicIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    area: str
    address: str = Field(min_length=5, max_length=300)
    branch: Optional[str] = Field(None, max_length=60)
    phone: Optional[str] = Field(None, max_length=20)
    token_prefix: str = Field("A", pattern=r"^[A-Z]$")
    active: bool = True

    @field_validator("area")
    @classmethod
    def _area(cls, v):
        if v not in AREAS:
            raise ValueError(f"Area must be one of {', '.join(AREAS)}")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return _check_phone(v)


class HoursIn(BaseModel):
    days: List[int]
    start: str
    end: str

    @field_validator("days")
    @classmethod
    def _days(cls, v):
        if not v or any(d not in range(7) for d in v):
            raise ValueError("Pick at least one day")
        return sorted(set(v))

    @field_validator("start", "end")
    @classmethod
    def _time(cls, v):
        if not _TIME.match(v):
            raise ValueError("Time must be HH:MM (24-hour)")
        return v


class DoctorIn(BaseModel):
    clinic_id: str
    name: str = Field(min_length=2, max_length=80)
    specialty: str = Field(min_length=2, max_length=60)
    qualification: Optional[str] = Field(None, max_length=80)
    fee: Optional[int] = Field(None, ge=0, le=100000)
    hours: List[HoursIn] = []
    slot_minutes: int = Field(15, ge=5, le=120)
    slot_capacity: int = Field(1, ge=1, le=50)
    avg_consult_minutes: Optional[int] = Field(None, ge=1, le=120)
    photo_url: Optional[str] = Field(None, max_length=500, pattern=r"^https://\S+$")
    schedule_note: Optional[str] = Field(None, max_length=200)
    active: bool = True

    @field_validator("hours")
    @classmethod
    def _hours(cls, v):
        for h in v:
            if h.start >= h.end:
                raise ValueError("Each session must end after it starts")
        return v


async def _clinic_or_404(cid):
    c = await db.clinics.find_one({"id": cid}, NO_ID)
    if not c:
        raise HTTPException(404, "Clinic not found")
    return clean(c)


@router.get("/admin/clinics")
async def admin_clinics(_: dict = Depends(admin_only)):
    out = []
    for c in await db.clinics.find({}, NO_ID).sort([("area", 1), ("name", 1)]).to_list(500):
        out.append({**c, "doctor_count": await db.doctors.count_documents({"clinic_id": c["id"]})})
    return out


@router.post("/admin/clinics")
async def create_clinic(body: ClinicIn, admin: dict = Depends(admin_only)):
    c = {**body.model_dump(), "id": new_id(), "queue_paused": False, "is_demo": False, "created_at": now_iso()}
    await db.clinics.insert_one(c)
    await audit(c["id"], "clinic_created", actor_of(admin), note=c["name"])
    return await _clinic_or_404(c["id"])


@router.put("/admin/clinics/{clinic_id}")
async def update_clinic(clinic_id: str, body: ClinicIn, admin: dict = Depends(admin_only)):
    await _clinic_or_404(clinic_id)
    await db.clinics.update_one({"id": clinic_id}, {"$set": {**body.model_dump(), "updated_at": now_iso()}})
    await audit(clinic_id, "clinic_updated", actor_of(admin), note=body.name + ("" if body.active else " (inactive)"))
    return await _clinic_or_404(clinic_id)


@router.get("/admin/doctors")
async def admin_doctors(clinic_id: Optional[str] = None, _: dict = Depends(admin_only)):
    q = {"clinic_id": clinic_id} if clinic_id else {}
    return [clean(d) for d in await db.doctors.find(q, NO_ID).sort("name", 1).to_list(1000)]


@router.post("/admin/doctors")
async def create_doctor(body: DoctorIn, admin: dict = Depends(admin_only)):
    await _clinic_or_404(body.clinic_id)
    d = {**body.model_dump(), "id": new_id(), "is_demo": False, "created_at": now_iso()}
    await db.doctors.insert_one(d)
    await audit(body.clinic_id, "doctor_created", actor_of(admin), note=body.name)
    return clean(await db.doctors.find_one({"id": d["id"]}, NO_ID))


@router.put("/admin/doctors/{doctor_id}")
async def update_doctor(doctor_id: str, body: DoctorIn, admin: dict = Depends(admin_only)):
    if not await db.doctors.find_one({"id": doctor_id}, NO_ID):
        raise HTTPException(404, "Doctor not found")
    await _clinic_or_404(body.clinic_id)
    await db.doctors.update_one({"id": doctor_id}, {"$set": {**body.model_dump(), "updated_at": now_iso()}})
    await audit(body.clinic_id, "doctor_updated", actor_of(admin), note=body.name + ("" if body.active else " (inactive)"))
    return clean(await db.doctors.find_one({"id": doctor_id}, NO_ID))


class SpecialtyIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    active: bool = True


@router.get("/admin/specialties")
async def admin_specialties(_: dict = Depends(admin_only)):
    return [clean(s) for s in await db.specialties.find({}, NO_ID).sort("name", 1).to_list(500)]


@router.post("/admin/specialties")
async def add_specialty(body: SpecialtyIn, _: dict = Depends(admin_only)):
    name = " ".join(body.name.split())
    if await db.specialties.find_one({"name": name}):
        raise HTTPException(409, "That specialty already exists.")
    await db.specialties.insert_one({"name": name, "active": True})
    return {"name": name, "active": True}


@router.put("/admin/specialties/{name}")
async def toggle_specialty(name: str, body: SpecialtyIn, _: dict = Depends(admin_only)):
    res = await db.specialties.update_one({"name": name}, {"$set": {"active": body.active}})
    if res.matched_count == 0:
        raise HTTPException(404, "Specialty not found")
    return {"name": name, "active": body.active}


class InviteIn(BaseModel):
    email: str = Field(min_length=5, max_length=120, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    clinic_id: str


@router.get("/admin/staff-invites")
async def list_invites(_: dict = Depends(admin_only)):
    return [clean(i) for i in await db.staff_invites.find({}, NO_ID).sort("created_at", -1).to_list(500)]


@router.post("/admin/staff-invites")
async def add_invite(body: InviteIn, admin: dict = Depends(admin_only)):
    await _clinic_or_404(body.clinic_id)
    email = body.email.strip().lower()
    existing = await db.users.find_one({"email": email, **IN_ENV}, NO_ID)
    if existing:
        if effective_role(existing.get("role")) == "admin":
            raise HTTPException(409, "That person is an admin already.")
        await db.users.update_one({"user_id": existing["user_id"]},
                                  {"$set": {"role": "staff", "clinic_id": body.clinic_id}})
        await audit(body.clinic_id, "staff_access_granted", actor_of(admin), note=email)
        return {"email": email, "clinic_id": body.clinic_id, "applied": True}
    await db.staff_invites.update_one({"email": email}, {"$set": {"email": email, "clinic_id": body.clinic_id,
                                                                  "created_at": now_iso()}}, upsert=True)
    await audit(body.clinic_id, "staff_invite_added", actor_of(admin), note=email)
    return {"email": email, "clinic_id": body.clinic_id, "applied": False}


@router.delete("/admin/staff-invites/{email}")
async def remove_invite(email: str, _: dict = Depends(admin_only)):
    await db.staff_invites.delete_one({"email": email.lower()})
    return {"removed": True}


@router.get("/users")
async def list_users(admin: dict = Depends(admin_only)):
    people = await db.users.find(IN_ENV, NO_ID).to_list(1000)
    return {"roles": [r for r in ROLES if RANK[r] <= RANK[admin["role"]]],
            "users": [{k: p.get(k) for k in ("user_id", "email", "name", "clinic_id", "created_at")}
                      | {"role": effective_role(p.get("role"))} for p in people]}


class RoleIn(BaseModel):
    role: str
    clinic_id: Optional[str] = None


@router.patch("/users/{user_id}/role")
async def set_role(user_id: str, body: RoleIn, admin: dict = Depends(admin_only)):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(403, "Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, NO_ID)
    if target is None:
        raise HTTPException(404, "Not found")
    if (effective_role(target.get("role")) == "admin" and body.role != "admin"
            and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1):
        raise HTTPException(409, "Keep at least one admin")
    clinic_id = None
    if body.role == "staff":
        if not body.clinic_id:
            raise HTTPException(422, "Choose the clinic this staff member works at.")
        clinic_id = (await _clinic_or_404(body.clinic_id))["id"]
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role, "clinic_id": clinic_id}})
    await audit(clinic_id, "role_changed", actor_of(admin), note=f"{target.get('email')} -> {body.role}")
    return {"user_id": user_id, "role": body.role, "clinic_id": clinic_id}


@router.get("/admin/audit")
async def recent_audit(clinic_id: Optional[str] = None, _: dict = Depends(admin_only)):
    q = {"clinic_id": clinic_id} if clinic_id else {}
    return [clean(e) for e in await db.audit_events.find(q, NO_ID).sort("at", -1).to_list(150)]


@router.get("/admin/demo-data")
async def demo_counts(_: dict = Depends(admin_only)):
    return {"clinics": await db.clinics.count_documents({"is_demo": True}),
            "doctors": await db.doctors.count_documents({"is_demo": True}),
            "appointments": await db.appointments.count_documents({"is_demo": True})}


@router.delete("/admin/demo-data")
async def delete_demo(admin: dict = Depends(admin_only)):
    res = await remove_demo()
    await audit(None, "demo_removed", actor_of(admin), note=str(res))
    return res


@router.post("/admin/demo-data")
async def restore_demo(_: dict = Depends(admin_only)):
    if await db.clinics.count_documents({"is_demo": True}):
        raise HTTPException(409, "Demo data is already present.")
    await seed_demo()
    return {"restored": True}
