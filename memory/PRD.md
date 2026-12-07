# CareQueue – PRD

## Original problem statement
Build a working, mobile-friendly web app called “CareQueue” for finding doctors, requesting appointments, and tracking clinic queues in Asansol, Kulti, and Barakar, West Bengal, India. Patients find a clinic, request an appointment (name + mobile, no account), check queue status via private link/ref code. Clinic staff (signed in) manage only their clinic's requests, check-ins, walk-ins and queue (Check in / Next patient / Complete visit, pause/resume, avg duration, reorder, tokens like A014, first name + token only, audit of every change, periodic refresh stated). Admin manages clinics, doctors, specialties, hours, fees, slots, visit duration, staff access; DEMO sample data clearly labeled and removable. Privacy notice, emergency advice, Asia/Kolkata times, server-side access checks, no payments/medical records/AI/video/external messaging in v1. Acceptance checks 1–8 (see conversation).

User choices: Emergent-managed Google sign-in; admin = sanjaymahatosm16@gmail.com; fixed time slots with clinic-set patient limit; patient screens in English + Bengali + Hindi.

## Architecture
- FastAPI (`server.py`, `core.py`, `slots.py`, `roles.py`, `routes_public.py`, `routes_staff.py`, `routes_admin.py`, `seed.py`, `clerk_auth.py`) + MongoDB
- Collections: clinics, doctors, specialties, users, staff_invites, appointments, audit_events, counters, meta
- React (CRA) + Tailwind + shadcn; Clerk (`@clerk/react`) for staff/admin; 15 s polling (no websockets)
- Roles: admin / staff (pinned to clinic_id) / pending. Staff access via admin invite by email or role change.

## Implemented (2026-12-07)
- Patient: area chips, search, specialty shortcuts, filters (specialty/clinic/availability), doctor cards w/ next slot, doctor & clinic pages, 3-step request form, duplicate prevention (client key + mobile/doctor/date), private status page `/s/<token>`, ref+mobile lookup, queue token/position/now-serving/estimate, Call clinic, emergency banner, privacy page, EN/BN/HI.
- Staff: clinic board, requests/confirmed/waiting/walk-ins/done tabs, confirm (with slot change), decline, soft-delete, check-in tokens, walk-ins, no-show, call in, next patient (double-tap guarded), complete, pause/resume, reorder, avg duration, private details dialog with history.
- Admin: clinics, doctors & hours, specialties, staff access, demo data remove/restore (only is_demo records), activity log.
- Demo: 4 DEMO clinics, 8 DEMO doctors (placeholder addresses, 00000 phones).

## Backlog
- P1: atomic single in-consultation guard; slot-capacity race guard; trusted-proxy IP for lookup rate limit; CORS restricted to app origin; awaiting requests from past dates visible on board; no-show only on/after appointment day; recovering receipt after lost response; warn when doctor hours change affects existing appointments; doctor moved between clinics.
- P2: SMS/WhatsApp notifications (needs provider), TV queue display screen, patient cancel.
