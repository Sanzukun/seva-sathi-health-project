from datetime import date as Date, datetime, timedelta

from fastapi import HTTPException

from core import BOOKING_DAYS, HOLDING, IST, db, now_ist


def day_slots(doctor: dict, d: Date) -> list[str]:
    mins = int(doctor.get("slot_minutes") or 15)
    out = set()
    for h in doctor.get("hours", []):
        if d.weekday() not in h.get("days", []):
            continue
        sh, sm = map(int, h["start"].split(":"))
        eh, em = map(int, h["end"].split(":"))
        t, end = sh * 60 + sm, eh * 60 + em
        while t + mins <= end:
            out.add(f"{t // 60:02d}:{t % 60:02d}")
            t += mins
    return sorted(out)


def booking_dates() -> list[Date]:
    t = now_ist().date()
    return [t + timedelta(days=i) for i in range(BOOKING_DAYS)]


def is_past(d: Date, slot: str) -> bool:
    h, m = map(int, slot.split(":"))
    return datetime(d.year, d.month, d.day, h, m, tzinfo=IST) <= now_ist()


async def booked_counts(doctor_ids, dates, exclude_id=None) -> dict:
    q = {"doctor_id": {"$in": doctor_ids}, "date": {"$in": dates}, "status": {"$in": HOLDING},
         "slot_time": {"$ne": None}}
    if exclude_id:
        q["id"] = {"$ne": exclude_id}
    counts = {}
    async for a in db.appointments.find(q, {"_id": 0, "doctor_id": 1, "date": 1, "slot_time": 1}):
        k = (a["doctor_id"], a["date"], a["slot_time"])
        counts[k] = counts.get(k, 0) + 1
    return counts


def slots_with_status(doctor: dict, d: Date, counts: dict) -> list[dict]:
    cap = int(doctor.get("slot_capacity") or 1)
    res = []
    for s in day_slots(doctor, d):
        taken = counts.get((doctor["id"], d.isoformat(), s), 0)
        past = is_past(d, s)
        res.append({"time": s, "available": not past and taken < cap, "past": past,
                    "full": taken >= cap, "remaining": max(cap - taken, 0)})
    return res


async def next_available(doctors: list[dict], days: int = 7) -> dict:
    dates = booking_dates()[:days]
    counts = await booked_counts([d["id"] for d in doctors], [x.isoformat() for x in dates])
    out = {}
    for doc in doctors:
        out[doc["id"]] = None
        for d in dates:
            hit = next((s for s in slots_with_status(doc, d, counts) if s["available"]), None)
            if hit:
                out[doc["id"]] = {"date": d.isoformat(), "time": hit["time"]}
                break
    return out


def parse_booking_date(date_str: str) -> Date:
    try:
        d = Date.fromisoformat(date_str)
    except (ValueError, TypeError):
        raise HTTPException(422, "That date is not valid. Please pick a date from the list.")
    dates = booking_dates()
    if d < dates[0]:
        raise HTTPException(422, "That date has already passed. Please pick today or a later date.")
    if d > dates[-1]:
        raise HTTPException(422, f"Requests can only be made up to {BOOKING_DAYS} days ahead.")
    return d


async def validate_slot(doctor: dict, date_str: str, slot: str, exclude_id=None) -> None:
    d = parse_booking_date(date_str)
    if slot not in day_slots(doctor, d):
        raise HTTPException(422, f"{doctor['name']} does not see patients at that time on that day. "
                                 "Please choose one of the listed time slots.")
    if is_past(d, slot):
        raise HTTPException(422, "That time has already passed. Please choose a later time slot.")
    counts = await booked_counts([doctor["id"]], [date_str], exclude_id)
    if counts.get((doctor["id"], date_str, slot), 0) >= int(doctor.get("slot_capacity") or 1):
        raise HTTPException(409, "That time slot is now full. Please choose another time.")
