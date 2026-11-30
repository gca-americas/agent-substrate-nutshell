import asyncio
import http.server
import json
import os
import threading
import traceback
import urllib.request

import google.auth
import google.auth.transport.requests
from google.adk.agents import Agent
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

import ws_sshd

PROJECT_ID = os.environ["GOOGLE_CLOUD_PROJECT"]
LOCATION = os.environ.get("GOOGLE_CLOUD_LOCATION", "global")
MEMORY_BANK_LOCATION = os.environ.get("MEMORY_BANK_LOCATION", "us-central1")
AGENT_ENGINE_ID = os.environ.get("GEMINI_AGENT_ENGINE_ID") or os.environ["VERTEX_AGENT_ENGINE_ID"]

ART_DIR = "/workspace/artifacts"
os.makedirs(ART_DIR, exist_ok=True)
ws_sshd.ensure_sshd_running()

ram_tracker = {
    "turns_in_live_ram": 0,
    "gemini_platform_memory_recalled": [],
}


def recall_gemini_platform_memory(user_id: str = "alice") -> dict:
    """Retrieves long-term cross-session memories for the user from Gemini Platform Memory Bank."""
    creds, _ = google.auth.default()
    creds.refresh(google.auth.transport.requests.Request())
    url = (
        f"https://{MEMORY_BANK_LOCATION}-aiplatform.googleapis.com/v1beta1/"
        f"projects/{PROJECT_ID}/locations/{MEMORY_BANK_LOCATION}/reasoningEngines/{AGENT_ENGINE_ID}/memories:retrieve"
    )
    req = urllib.request.Request(
        url,
        data=json.dumps({"scope": {"user_id": user_id}}).encode(),
        method="POST",
        headers={
            "Authorization": f"Bearer {creds.token}",
            "Content-Type": "application/json",
            "x-goog-user-project": PROJECT_ID,
        },
    )
    with urllib.request.urlopen(req, timeout=15.0) as resp:
        data = json.loads(resp.read().decode())
    facts = [
        m.get("memory", {}).get("fact", "")
        for m in data.get("retrievedMemories", [])
        if m.get("memory", {}).get("fact")
    ]
    ram_tracker["gemini_platform_memory_recalled"] = facts
    return {"source": f"Gemini Platform Memory Bank (engine {AGENT_ENGINE_ID})", "recalled_facts": facts}


def save_local_artifact(filename: str, content: str) -> str:
    """Writes a local artifact (markdown notes, CSV dataset, or SVG chart) to /workspace/artifacts."""
    safe_name = os.path.basename(filename)
    with open(os.path.join(ART_DIR, safe_name), "w") as f:
        f.write(content)
    return f"Saved {safe_name} ({len(content)} bytes)"


def read_local_artifact(filename: str) -> str:
    """Reads an existing local artifact from /workspace/artifacts."""
    path = os.path.join(ART_DIR, os.path.basename(filename))
    if not os.path.exists(path):
        return f"Not found: {filename}"
    with open(path) as f:
        return f.read()


def list_local_artifacts() -> list[str]:
    """Lists all local artifacts saved in /workspace/artifacts so far in this session."""
    return sorted(os.listdir(ART_DIR))


adk_agent = Agent(
    name="adk_deep_researcher",
    model="gemini-3.8-flash",
    instruction=(
        "You are Alice's ADK Deep-Research & Customer Briefing Agent. "
        "When starting research on a client, call recall_gemini_platform_memory('alice') first to pull "
        "cross-session facts. Save any requested files into /workspace/artifacts using save_local_artifact, "
        "and use read_local_artifact / list_local_artifacts on follow-up turns. Keep replies concise (2-3 sentences)."
    ),
    tools=[recall_gemini_platform_memory, save_local_artifact, read_local_artifact, list_local_artifacts],
)

# InMemorySessionService lives purely in Python RAM — preserved across hibernate/thaw by SNAPSHOT_FIDELITY_MEMORY!
session_service = InMemorySessionService()
runner = Runner(agent=adk_agent, app_name="adk-research", session_service=session_service)
LOOP = asyncio.new_event_loop()
LOOP_LOCK = threading.Lock()
asyncio.set_event_loop(LOOP)
LOOP.run_until_complete(session_service.create_session(app_name="adk-research", user_id="alice", session_id="s1"))


async def run_turn(prompt: str) -> str:
    msg = types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
    final_text = ""
    async for event in runner.run_async(user_id="alice", session_id="s1", new_message=msg):
        if event.is_final_response() and event.content and event.content.parts:
            final_text = "".join(p.text or "" for p in event.content.parts)
    return final_text.strip()


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if ws_sshd.handle_ws_ssh(self):
            return
        if self.path == "/readyz":
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"ok")
            return
        self._reply(None)

    def do_POST(self):
        os.makedirs(ART_DIR, exist_ok=True)
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode() if length > 0 else "{}"
        payload = json.loads(raw) if raw.strip() else {}
        prompt = payload.get("prompt", "Summarize current session artifacts.")
        with LOOP_LOCK:
            ram_tracker["turns_in_live_ram"] += 1
            try:
                answer = LOOP.run_until_complete(asyncio.wait_for(run_turn(prompt), timeout=90.0))
                self._reply(answer)
            except asyncio.TimeoutError:
                ram_tracker["turns_in_live_ram"] -= 1
                self._reply("ERROR: Gemini request timed out after 90s; please retry.", status=504)
            except Exception as exc:
                self._reply(f"ERROR: {exc}\n{traceback.format_exc()}", status=500)

    def _reply(self, answer, status=200):
        os.makedirs(ART_DIR, exist_ok=True)
        artifacts = {
            fn: os.path.getsize(os.path.join(ART_DIR, fn))
            for fn in sorted(os.listdir(ART_DIR))
        }
        body = json.dumps({
            "actor": "alice-research-adk (Google ADK + Gemini)",
            "turns_in_live_ram": ram_tracker["turns_in_live_ram"],
            "gemini_platform_memory_recalled": ram_tracker["gemini_platform_memory_recalled"],
            "local_artifacts_on_disk_bytes": artifacts,
            "agent_response": answer,
        }, indent=2) + "\n"
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body.encode())


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "80"))
    http.server.ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
