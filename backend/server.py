import asyncio
import logging
import os
import sys
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")
sys.path.insert(0, str(ROOT_DIR))  # local modules import the same whether launched as server or backend.server

from fastapi import FastAPI  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from clerk_auth import clerk_router  # noqa: E402
from core import client, db, ensure_indexes  # noqa: E402
from roles import RETIRED_ROLES  # noqa: E402
from routes_admin import router as admin_router  # noqa: E402
from routes_help import router as help_router  # noqa: E402
from routes_patient import router as patient_router  # noqa: E402
from routes_public import router as public_router  # noqa: E402
from routes_staff import router as staff_router  # noqa: E402
from seed import ensure_seed  # noqa: E402

app = FastAPI(title="CareQueue")


@app.get("/api/")
async def root():
    return {"message": "CareQueue API"}


app.include_router(clerk_router)
app.include_router(public_router)
app.include_router(staff_router)
app.include_router(admin_router)
app.include_router(help_router)
app.include_router(patient_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    for old, new in RETIRED_ROLES.items():
        await db.users.update_many({"role": old}, {"$set": {"role": new}})
    await ensure_seed()
    await db.help_messages.update_many({"expires_at": {"$exists": False}},
                                       {"$set": {"expires_at": datetime.now(timezone.utc)}})


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
