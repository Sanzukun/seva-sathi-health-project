import os
from typing import Optional

import requests
from fastapi import Depends, HTTPException, Query
from pymongo import ReturnDocument
from starlette.concurrency import run_in_threadpool

from clerk_auth import require_user
from core import NO_ID, db, now_iso

# Role list is code (ships with every publish). Highest first; keep `admin`.
ROLES = ["admin", "staff", "pending"]
DEFAULT_ROLE = "pending"
RETIRED_ROLES = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def _admin_emails() -> set:
    return {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}


def _clerk_profile(user_id: str):
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    r.raise_for_status()
    j = r.json()
    verified = [e["email_address"].lower() for e in j.get("email_addresses", [])
                if (e.get("verification") or {}).get("status") == "verified"]
    name = " ".join(x for x in [j.get("first_name"), j.get("last_name")] if x)
    return verified, name


async def _claim_invite(user_id: str, emails: list) -> Optional[dict]:
    if not emails:
        return None
    inv = await db.staff_invites.find_one({"email": {"$in": emails}}, NO_ID)
    if inv:
        await db.users.update_one({"user_id": user_id}, {"$set": {"role": "staff", "clinic_id": inv["clinic_id"]}})
        await db.staff_invites.delete_one({"email": inv["email"]})
    return inv


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, NO_ID)
    if member is None or not member.get("role"):
        try:
            emails, name = await run_in_threadpool(_clerk_profile, uid)
        except requests.RequestException:
            raise HTTPException(503, "We couldn't finish setting up your account. Please try again in a minute.")
        role = "admin" if any(e in _admin_emails() for e in emails) else DEFAULT_ROLE
        fields = {"email": emails[0] if emails else None, "name": name, "clinic_id": None}
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": {"role": role, **fields}})
        member = await db.users.find_one_and_update(
            {"user_id": uid}, {"$setOnInsert": {"user_id": uid, "role": role, "created_at": now_iso(), **fields}},
            upsert=True, projection=NO_ID, return_document=ReturnDocument.AFTER)
        if role != "admin" and await _claim_invite(uid, emails):
            member = await db.users.find_one({"user_id": uid}, NO_ID)
    elif effective_role(member["role"]) == "pending" and member.get("email"):
        if await _claim_invite(uid, [member["email"]]):
            member = await db.users.find_one({"user_id": uid}, NO_ID)
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member["role"])}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return member
    return check


async def staff_ctx(clinic_id: Optional[str] = Query(None), member: dict = Depends(current_member)) -> dict:
    """Clinic scope for staff routes: staff are pinned to their clinic; admins pick one."""
    if member["role"] == "admin":
        if not clinic_id:
            raise HTTPException(400, "Choose a clinic first.")
        cid = clinic_id
    elif member["role"] == "staff" and member.get("clinic_id"):
        if clinic_id and clinic_id != member["clinic_id"]:
            raise HTTPException(403, "You can only access your own clinic.")
        cid = member["clinic_id"]
    else:
        raise HTTPException(403, "Your account does not have clinic access yet. Ask the Sehat Sathi admin to add you.")
    clinic = await db.clinics.find_one({"id": cid}, NO_ID)
    if not clinic:
        raise HTTPException(404, "Clinic not found")
    return {"member": member, "clinic": clinic, "clinic_id": cid}
