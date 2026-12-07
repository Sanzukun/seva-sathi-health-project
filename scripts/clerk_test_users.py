"""Create/refresh Clerk dev test users for CareQueue and print short-lived session tokens.
Usage: python3 /app/scripts/clerk_test_users.py  -> writes /tmp/cq_tokens.json"""
import json
import os
import urllib.error
import urllib.request

from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def bapi(path, body=None, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json",
                                          "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def get_or_create(email):
    found = bapi(f"/users?email_address={urllib.parse.quote(email)}", method="GET")
    if found:
        return found[0]
    return bapi("/users", {"email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True})


import urllib.parse  # noqa: E402

clinics = {c["name"]: c["id"] for c in db.clinics.find({}, {"_id": 0, "id": 1, "name": 1})}
PEOPLE = [
    ("admin", "cq.admin+clerk_test@example.com", "admin", None),
    ("staff_a", "cq.staff.sunrise+clerk_test@example.com", "staff", "DEMO Sunrise Family Clinic"),
    ("staff_b", "cq.staff.kulti+clerk_test@example.com", "staff", "DEMO Kulti Care Point"),
    ("patient", "cq.patient.one+clerk_test@example.com", "pending", None),
    ("patient2", "cq.patient.two+clerk_test@example.com", "pending", None),
]
out = {}
for key, email, role, clinic in PEOPLE:
    u = get_or_create(email)
    db.users.update_one({"user_id": u["id"]}, {"$set": {"user_id": u["id"], "email": email, "name": key, "role": role,
                                                        "clinic_id": clinics.get(clinic), "env": "preview"}}, upsert=True)
    session = bapi("/sessions", {"user_id": u["id"]})
    token = bapi(f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 3600})["jwt"]
    ticket = bapi("/sign_in_tokens", {"user_id": u["id"], "expires_in_seconds": 3600})["token"]
    out[key] = {"user_id": u["id"], "email": email, "clinic_id": clinics.get(clinic), "token": token, "ticket": ticket}
json.dump(out, open("/tmp/cq_tokens.json", "w"), indent=1)
print("ok", {k: (v["email"], v["clinic_id"]) for k, v in out.items()})
