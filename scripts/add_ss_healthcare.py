"""One-off, idempotent: add SS Healthcare & Diagnostic Centre (Kulti Sec) and its 4 doctors.
Re-running never duplicates or overwrites existing records."""
import os
from datetime import datetime, timezone
import uuid

from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
now = datetime.now(timezone.utc).isoformat()
ASSETS = "https://customer-assets-gfyr7b9c.emergentagent.net/job_carequeue-asansol--97kb3wni/artifacts/"

CLINIC_NAME = "SS Healthcare & Diagnostic Centre"
clinic = db.clinics.find_one({"name": CLINIC_NAME, "area": "Kulti"})
if not clinic:
    clinic = {"id": str(uuid.uuid4()), "name": CLINIC_NAME, "area": "Kulti",
              "address": "Kulti Sec, Kulti, West Bengal, India", "branch": "Kulti Sec", "phone": None, "token_prefix": "S",
              "active": True, "queue_paused": False, "is_demo": False, "created_at": now}
    db.clinics.insert_one(dict(clinic))
    print("clinic created")
db.clinics.update_one({"id": clinic["id"], "branch": {"$in": [None, ""]}}, {"$set": {"branch": "Kulti Sec"}})

for spec in ["Neurosurgeon", "Diabetes Specialist"]:
    db.specialties.update_one({"name": spec}, {"$setOnInsert": {"name": spec, "active": True}}, upsert=True)

DOCTORS = [
    {"name": "Dr. Pushkar Saraff", "specialty": "General Physician", "qualification": "MBBS",
     "hours": [], "schedule_note": "Sunday & Monday · Half Day (exact hours to be confirmed by the clinic)",
     "photo_url": ASSETS + "27a807c689047019_Professional%20Doctor%20Headshot.png"},
    {"name": "Dr. Raman Raj", "specialty": "Cardiologist", "qualification": "MBBS (Hons), MD (Medicine), DNB (Cardiology)",
     "hours": [], "schedule_note": "Every Saturday · Evening 6:00 PM",
     "photo_url": ASSETS + "1626714ed2bda7de_Professional%20Doctor%20Portrait%20in%20Clinic%20%281%29.png"},
    {"name": "Dr. Sunil Kumar", "specialty": "Neurosurgeon", "qualification": "MBBS, MS, M.Ch. (Neurosurgery)",
     "hours": [], "schedule_note": "Alternate Sundays · 4:00 PM – 5:00 PM",
     "photo_url": ASSETS + "cbfef3df9445fa8c_Confident%20Doctor%20in%20a%20Blue%20Surgical%20Cap.png"},
    {"name": "Dr. K. Pushpal", "specialty": "Diabetes Specialist", "qualification": "MD, DNB Physician · Diabetes Consultant",
     "hours": [{"days": [1, 3, 5], "start": "11:00", "end": "12:00"}],
     "schedule_note": "Tuesday, Thursday & Saturday · 11:00 AM – 12:00 PM",
     "photo_url": ASSETS + "97d68c9b442f2bf0_Professional%20Doctor%20Portrait%20in%20Clinic%20%282%29.png"},
]
for d in DOCTORS:
    if db.doctors.find_one({"name": d["name"], "clinic_id": clinic["id"]}):
        print("exists", d["name"])
        continue
    db.doctors.insert_one({**d, "id": str(uuid.uuid4()), "clinic_id": clinic["id"], "fee": None, "slot_minutes": 15,
                           "slot_capacity": 1, "avg_consult_minutes": None, "active": True, "is_demo": False,
                           "created_at": now})
    print("added", d["name"])
