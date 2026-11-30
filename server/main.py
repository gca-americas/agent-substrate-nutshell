"""FastAPI backend entrypoint for the Agent Substrate interactive workshop."""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from server.holes import get_engine
from server.lab_api import create_lab_router
from server.workbench import create_workbench_router

ROOT_DIR = Path(__file__).resolve().parent.parent

app = FastAPI(title="Agent Substrate in a nutshell")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = get_engine(ROOT_DIR)
app.include_router(create_workbench_router(engine))
app.include_router(create_lab_router(ROOT_DIR, engine))


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
