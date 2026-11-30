"""Single source of truth for all inspectable files in `substrate_workshop`."""
from __future__ import annotations

from pathlib import Path

from server.workbench import HoleSpec, WorkbenchEngine

HOLES: list[HoleSpec] = []

READONLY_FILES: list[str] = [
    "scripts/setup_gke.sh",
    "scripts/setup_memory_bank.sh",
    "scripts/setup_substrate.sh",
    "lab/0-credential-provider.yaml",
    "lab/1-workerpool.yaml",
    "lab/2-adk-research-template.yaml",
    "lab/3-antigravity-template.yaml",
    "lab/4-gemini-egress-policy.yaml",
    "lab/ssh_config",
    "lab/ws_ssh_proxy.py",
    "lab/agents/adk-researcher/Dockerfile",
    "lab/agents/adk-researcher/requirements.txt",
    "lab/agents/adk-researcher/app.py",
    "lab/agents/adk-researcher/entrypoint.py",
    "lab/agents/adk-researcher/ws_sshd.py",
    "lab/agents/adk-researcher/authorized_keys",
    "lab/agents/antigravity-coder/Dockerfile",
    "lab/agents/antigravity-coder/server.py",
    "lab/agents/antigravity-coder/ws_sshd.py",
    "lab/agents/antigravity-coder/authorized_keys",
]


def get_engine(root: Path) -> WorkbenchEngine:
    return WorkbenchEngine(root_dir=root, holes=HOLES, allowed_files=READONLY_FILES)
