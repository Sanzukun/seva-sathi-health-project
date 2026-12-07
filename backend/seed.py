from core import db, new_id, now_iso

SPECIALTIES = ["General Physician", "Pediatrician", "Gynecologist", "Orthopedic", "ENT", "Dermatologist",
               "Cardiologist", "Dentist", "Eye Specialist"]

ALL = [0, 1, 2, 3, 4, 5, 6]
MON_SAT = [0, 1, 2, 3, 4, 5]

# Fictional preview records only: names, addresses and numbers are placeholders, not real clinics.
DEMO_CLINICS = [
    {"key": "c1", "name": "DEMO Sunrise Family Clinic", "area": "Asansol", "token_prefix": "A",
     "address": "DEMO address – 12 Sample Lane, near Station Road, Asansol 713301 (placeholder)"},
    {"key": "c2", "name": "DEMO Riverside Health Centre", "area": "Asansol", "token_prefix": "R",
     "address": "DEMO address – 45 Example Road, Burnpur More, Asansol 713325 (placeholder)"},
    {"key": "c3", "name": "DEMO Kulti Care Point", "area": "Kulti", "token_prefix": "K",
     "address": "DEMO address – 7 Placeholder Street, Kulti Bazar, Kulti 713343 (placeholder)"},
    {"key": "c4", "name": "DEMO Barakar Town Clinic", "area": "Barakar", "token_prefix": "B",
     "address": "DEMO address – 3 Test Para, GT Road, Barakar 713324 (placeholder)"},
]

DEMO_DOCTORS = [
    ("c1", "Dr. Ananya Sen (DEMO)", "General Physician", "MBBS", 300, [{"days": ALL, "start": "07:00", "end": "23:45"}], 15, 2, 10),
    ("c1", "Dr. Rahul Banerjee (DEMO)", "Pediatrician", "MBBS, DCH", 400,
     [{"days": MON_SAT, "start": "10:00", "end": "13:00"}, {"days": MON_SAT, "start": "17:00", "end": "20:00"}], 15, 1, 12),
    ("c2", "Dr. Priya Ghosh (DEMO)", "Gynecologist", "MBBS, MS (OBG)", 500, [{"days": MON_SAT, "start": "11:00", "end": "14:00"}], 20, 1, None),
    ("c2", "Dr. Amit Mondal (DEMO)", "Orthopedic", "MBBS, MS (Ortho)", 500, [{"days": [1, 2, 3, 4, 5, 6], "start": "17:00", "end": "21:00"}], 15, 1, 15),
    ("c3", "Dr. Sutapa Roy (DEMO)", "General Physician", "MBBS", 250, [{"days": ALL, "start": "07:00", "end": "23:45"}], 15, 2, 8),
    ("c3", "Dr. Arjun Das (DEMO)", "ENT", "MBBS, MS (ENT)", 400, [{"days": [0, 1, 2, 3, 4], "start": "10:00", "end": "13:00"}], 15, 1, None),
    ("c4", "Dr. Farhan Ali (DEMO)", "General Physician", "MBBS", 250, [{"days": ALL, "start": "07:00", "end": "23:45"}], 15, 2, 12),
    ("c4", "Dr. Meera Chatterjee (DEMO)", "Dermatologist", "MBBS, MD (Derm)", 450, [{"days": [0, 2, 4], "start": "16:00", "end": "19:00"}], 20, 1, None),
]


async def seed_demo():
    ids = {}
    for i, c in enumerate(DEMO_CLINICS):
        cid = new_id()
        ids[c["key"]] = cid
        await db.clinics.insert_one({
            "id": cid, "name": c["name"], "area": c["area"], "address": c["address"],
            "phone": f"+91 00000 0000{i + 1}", "token_prefix": c["token_prefix"], "active": True,
            "queue_paused": False, "is_demo": True, "created_at": now_iso()})
    for key, name, spec, qual, fee, hours, slot, cap, avg in DEMO_DOCTORS:
        await db.doctors.insert_one({
            "id": new_id(), "clinic_id": ids[key], "name": name, "specialty": spec, "qualification": qual, "fee": fee,
            "hours": hours, "slot_minutes": slot, "slot_capacity": cap, "avg_consult_minutes": avg, "active": True,
            "is_demo": True, "created_at": now_iso()})


async def remove_demo() -> dict:
    """Delete only records flagged is_demo; a demo clinic that holds real doctors or appointments is kept."""
    res = {
        "appointments": (await db.appointments.delete_many({"is_demo": True})).deleted_count,
        "doctors": (await db.doctors.delete_many({"is_demo": True})).deleted_count,
    }
    clinic_ids = []
    async for c in db.clinics.find({"is_demo": True}, {"_id": 0, "id": 1}):
        in_use = (await db.doctors.count_documents({"clinic_id": c["id"]})
                  or await db.appointments.count_documents({"clinic_id": c["id"]}))
        if not in_use:
            clinic_ids.append(c["id"])
    res["audit_events"] = (await db.audit_events.delete_many({"clinic_id": {"$in": clinic_ids}})).deleted_count
    res["clinics"] = (await db.clinics.delete_many({"id": {"$in": clinic_ids}})).deleted_count
    await db.staff_invites.delete_many({"clinic_id": {"$in": clinic_ids}})
    await db.users.update_many({"clinic_id": {"$in": clinic_ids}, "role": "staff"},
                               {"$set": {"role": "pending", "clinic_id": None}})
    return res


async def ensure_seed():
    if not await db.specialties.count_documents({}):
        await db.specialties.insert_many([{"name": s, "active": True} for s in SPECIALTIES])
    if not await db.meta.find_one({"_id": "demo_seeded"}):
        await seed_demo()
        await db.meta.insert_one({"_id": "demo_seeded", "at": now_iso()})
