# Seva Sathi — Health Project

Seva Sathi helps patients in **Asansol, Kulti and Barakar** find a doctor near
them and request an appointment online, instead of standing in a clinic queue
just to get a slot. Clinics confirm requests, manage their day's queue, and
patients can track their appointment status from their phone.

Built and maintained by [Sanjay Mahto](https://github.com/Sanzukun).

## Features

- **Find a doctor** by area (Asansol / Kulti / Barakar), clinic and specialty
- **Request an appointment** with real date and time slots per doctor
- **Patient sign-in** with Google (Clerk) — no password to remember
- **My appointments** — patients see their bookings and live status
  (awaiting confirmation, confirmed, checked in, with the doctor, completed)
- **Clinic / staff dashboard** — confirm or decline requests, manage the
  daily queue and slot capacity
- **Admin tools** for clinics, doctors and areas
- **Help chat** for patients who get stuck
- Mobile-first UI, designed for tier-3 city users on phones

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React (Create React App), React Router, TanStack Query, Tailwind CSS, Radix UI |
| Backend | FastAPI (Python), Uvicorn |
| Database | MongoDB (Motor async driver) |
| Auth | Clerk (Google sign-in for patients, role-based access for staff/admin) |

## Project structure

```
frontend/          React app
  src/pages/       Home, DoctorPage, ClinicPage, BookPage,
                   MyAppointments, SignInPage, StatusLookup, Privacy
backend/           FastAPI service
  server.py        App entry point
  routes_public.py   Doctor/clinic discovery
  routes_patient.py  Patient bookings
  routes_staff.py    Clinic queue management
  routes_admin.py    Admin management
  routes_help.py     Help chat
  slots.py           Slot capacity logic
  seed.py            Seed data for areas/clinics/doctors
tests/             Backend tests
```

## Running locally

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env   # fill in your own values
uvicorn server:app --reload --port 8000
```

### Frontend

```bash
cd frontend
yarn install
REACT_APP_BACKEND_URL=http://localhost:8000 yarn start
```

The app runs at http://localhost:3000 and talks to the API on port 8000.

## Environment variables

See [`.env.example`](.env.example). You need your own MongoDB connection
string and Clerk keys — never commit real secrets.

## Tests

```bash
cd backend && pytest
```

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
Small fixes (typos, area/clinic data, Hindi/Bangla copy) are especially useful.

## Licence

MIT — see [LICENSE](LICENSE).
