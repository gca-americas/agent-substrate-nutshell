"""Dual-Mode (Live GKE + Simulated Fallback) idempotent execution routes for `substrate_workshop`."""
from __future__ import annotations

import http.client
import http.server
import json
import os
import re
import shutil
import socket
import subprocess
import threading
import time
from pathlib import Path
from typing import Literal

import yaml
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from server.workbench import WorkbenchEngine

DEFAULT_WORKER_POD = "warm-gvisor-pool-6b7f4c9d7-k9p4m"
DEFAULT_ADK_DIGEST = (
    "us-west1-docker.pkg.dev/my-gcp-project/demo-agents/"
    "adk-researcher@sha256:1fa2c23385af436fa96f8725beee158912edcdf04d8854bad1338c453fe46a1b"
)
DEFAULT_AGY_DIGEST = (
    "us-west1-docker.pkg.dev/my-gcp-project/demo-agents/"
    "antigravity-coder@sha256:bc84d8d2b18e3df28a6546571b0835b632f726b60834f958f5af19e4b7c2de99"
)

ALICE_MEMORIES = [
    "Alice prefers concise executive briefings paired with a CSV comparison matrix and an SVG bar chart.",
    "In last month's architecture review, Acme FinTech prioritized zero-trust gVisor sandboxes for untrusted Python agents.",
    "Client Acme FinTech runs GKE Standard with Cloud SQL in production.",
]

SAMPLE_SVG_CHART = """<svg width="520" height="300" viewBox="0 0 520 300" xmlns="http://www.w3.org/2000/svg">
  <rect width="520" height="300" rx="14" fill="#0f172a"/>
  <text x="260" y="34" text-anchor="middle" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="15" font-weight="700">Startup Latency Comparison (ms) — Lower is Faster</text>
  <line x1="64" y1="244" x2="468" y2="244" stroke="#334155" stroke-width="1.5"/>
  <line x1="64" y1="184" x2="468" y2="184" stroke="#1e293b" stroke-dasharray="4 4"/>
  <line x1="64" y1="124" x2="468" y2="124" stroke="#1e293b" stroke-dasharray="4 4"/>
  <rect x="96" y="198" width="76" height="46" rx="6" fill="#64748b"/>
  <text x="134" y="190" text-anchor="middle" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="12">450 ms</text>
  <text x="134" y="266" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="12">runc (cold)</text>
  <rect x="224" y="80" width="76" height="164" rx="6" fill="#f59e0b"/>
  <text x="262" y="72" text-anchor="middle" fill="#fcd34d" font-family="ui-monospace, monospace" font-size="12">1,800 ms</text>
  <text x="262" y="266" text-anchor="middle" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="12">gVisor (cold)</text>
  <rect x="352" y="206" width="84" height="38" rx="6" fill="#22d3ee"/>
  <text x="394" y="198" text-anchor="middle" fill="#22d3ee" font-family="ui-monospace, monospace" font-size="12" font-weight="700">380 ms</text>
  <text x="394" y="266" text-anchor="middle" fill="#22d3ee" font-family="ui-monospace, monospace" font-size="12" font-weight="700">Agent Substrate</text>
  <text x="260" y="288" text-anchor="middle" fill="#64748b" font-family="ui-monospace, monospace" font-size="10">Generated on Turn 3 directly from /workspace/artifacts/2-comparison.csv</text>
</svg>"""


def _is_tcp_open(host: str, port: int) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.4):
            return True
    except OSError:
        return False


def _default_state(project_id: str) -> dict:
    pid = project_id or "my-gcp-project"
    return {
        "mode": "auto",
        "live_available": False,
        "project_id": pid,
        "project_number": os.environ.get("GOOGLE_CLOUD_PROJECT_NUMBER", "123456789012"),
        "region": os.environ.get("GCE_REGION", "us-west1"),
        "cluster_location": os.environ.get("CLUSTER_LOCATION", "us-west1-c"),
        "cluster_name": os.environ.get("CLUSTER_NAME", "substrate-demo"),
        "bucket_name": f"snapshot-substrate-demo-{pid}",
        "agent_engine_id": os.environ.get("GEMINI_AGENT_ENGINE_ID", "0000000000000000000"),
        "memory_bank_console_url": f"https://console.cloud.google.com/agent-platform/memory-bank?project={pid}",
        "adk_image_ref": DEFAULT_ADK_DIGEST,
        "agy_image_ref": DEFAULT_AGY_DIGEST,
        "preflight_done": False,
        "gke_ready": False,
        "memory_bank_ready": False,
        "substrate_ready": False,
        "egress_verified": False,
        "images_built": False,
        "deployed": False,
        "worker_pod_name": DEFAULT_WORKER_POD,
        "pod_owner": "idle",
        "alice_state": "NOT_CREATED",
        "alice_turns": 0,
        "alice_snapshot_gcs": False,
        "alice_artifacts": {},
        "bob_state": "NOT_CREATED",
        "bob_turns": 0,
        "bob_snapshot_gcs": False,
        "bob_repo_files": [],
        "bob_tests_passed": False,
        "bob_docker_tested": False,
        "alice_docker_tested": False,
        "docker_logs": {
            "bob": {"build": "", "run": "", "query": "", "query2": "", "stop": ""},
            "alice": {"build": "", "run": "", "query": "", "query2": "", "stop": ""},
        },
        "egress_logs": {"cred": "", "verify": "", "push": ""},
        "template_logs": {"workerpool": "", "actors": ""},
        "multiplex_logs": {
            "alice-turn-1": "",
            "alice-turn-2": "",
            "alice-suspend": "",
            "bob-turn-1": "",
            "bob-suspend": "",
            "alice-turn-3": "",
        },
        "last_multiplex_action": "",
        "svg_chart": "",
        "last_terminal": "",
        "ssh_alice_output": "",
        "ssh_bob_output": "",
        "jobs": {
            "gke": {"status": "idle", "stage": 0, "started_at": 0.0, "finished_at": 0.0, "log": "", "error": ""},
            "substrate": {"status": "idle", "stage": 0, "started_at": 0.0, "finished_at": 0.0, "log": "", "error": ""},
            "mb": {"status": "idle", "stage": 0, "started_at": 0.0, "finished_at": 0.0, "log": "", "error": ""},
        },
    }


class ModeRequest(BaseModel):
    mode: Literal["live", "simulated"]


class BuildImagesRequest(BaseModel):
    target: Literal["both", "adk", "agy"] = "both"


class DockerTestRequest(BaseModel):
    target: Literal["bob", "alice"]
    step: Literal["build", "run", "query", "query2", "stop"] = "build"


class EgressStepRequest(BaseModel):
    step: Literal["cred", "verify", "push"]


class TemplateStepRequest(BaseModel):
    step: Literal["workerpool", "actors"]


class MultiplexRequest(BaseModel):
    action: Literal[
        "alice-turn-1",
        "alice-turn-2",
        "alice-suspend",
        "bob-turn-1",
        "bob-suspend",
        "alice-turn-3",
    ]


class SshInspectRequest(BaseModel):
    target: Literal["alice", "bob"]


def create_lab_router(root_dir: Path, engine: WorkbenchEngine) -> APIRouter:
    router = APIRouter(prefix="/api/lab", tags=["lab"])
    runs_dir = root_dir / "runs"
    pids_dir = root_dir / ".pids"
    state_file = runs_dir / "lab_state.json"
    gcp_env_file = runs_dir / "gcp_env.json"
    lock = threading.Lock()
    active_threads: dict[str, threading.Thread] = {}
    stage_re = re.compile(r"^\[STAGE:(\d+)\]\s*(.*)$")

    def _detect_env() -> dict[str, str]:
        env = os.environ.copy()
        extra_paths = [
            "/opt/homebrew/share/google-cloud-sdk/bin",
            str(Path.home() / "go" / "bin"),
            "/usr/local/bin",
        ]
        env["PATH"] = ":".join(extra_paths) + ":" + env.get("PATH", "")
        local_kc = root_dir / "lab" / ".kubeconfig"
        sibling_kc = root_dir.parent / "substrate" / "demo" / ".kubeconfig"
        if not env.get("KUBECONFIG"):
            if local_kc.exists():
                env["KUBECONFIG"] = str(local_kc)
            elif sibling_kc.exists():
                env["KUBECONFIG"] = str(sibling_kc)
        return env

    def _detect_project_id(env: dict[str, str]) -> str:
        for key in ("GCP_PROJECT_ID", "GOOGLE_CLOUD_PROJECT", "DEVSHELL_PROJECT_ID"):
            val = env.get(key, "").strip()
            if val and val != "(unset)":
                return val
        proj_file = Path.home() / "project_id.txt"
        if proj_file.exists():
            val = proj_file.read_text(encoding="utf-8").strip()
            if val and val != "(unset)":
                return val
        if shutil.which("gcloud", path=env.get("PATH")):
            proc = subprocess.run(
                ["gcloud", "config", "get-value", "project"],
                env=env,
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            val = proc.stdout.strip()
            if val and val != "(unset)":
                return val
        return "my-gcp-project"

    def _has_gcloud_project(env: dict[str, str], project_id: str) -> bool:
        if not project_id or project_id == "my-gcp-project":
            return False
        if not shutil.which("gcloud", path=env.get("PATH")):
            return False
        try:
            proc = subprocess.run(
                ["gcloud", "auth", "list", "--filter=status:ACTIVE", "--format=value(account)"],
                env=env,
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            return proc.returncode == 0 and bool(proc.stdout.strip())
        except Exception:
            return False

    def _probe_live_cluster(env: dict[str, str]) -> tuple[bool, str]:
        if not shutil.which("kubectl", path=env.get("PATH")):
            return False, "kubectl not found in PATH"
        try:
            proc = subprocess.run(
                ["kubectl", "get", "pods", "-n", "ate-system", "--no-headers"],
                env=env,
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                return True, proc.stdout.strip()
            return False, (proc.stderr or proc.stdout or "ate-system namespace not reachable").strip()
        except Exception as exc:
            return False, str(exc)

    def _load_state() -> dict:
        runs_dir.mkdir(parents=True, exist_ok=True)
        env = _detect_env()
        proj = _detect_project_id(env)
        base = _default_state(proj)
        if state_file.exists():
            try:
                saved = json.loads(state_file.read_text(encoding="utf-8"))
                saved_jobs = saved.pop("jobs", None)
                saved_dlogs = saved.pop("docker_logs", None)
                saved_elogs = saved.pop("egress_logs", None)
                saved_tlogs = saved.pop("template_logs", None)
                saved_mlogs = saved.pop("multiplex_logs", None)
                base.update(saved)
                if isinstance(saved_jobs, dict):
                    for jk in ("gke", "substrate", "mb"):
                        if isinstance(saved_jobs.get(jk), dict):
                            base["jobs"][jk].update(saved_jobs[jk])
                if isinstance(saved_dlogs, dict):
                    for tk in ("bob", "alice"):
                        if isinstance(saved_dlogs.get(tk), dict):
                            base["docker_logs"][tk].update(saved_dlogs[tk])
                if isinstance(saved_elogs, dict):
                    base["egress_logs"].update(saved_elogs)
                if isinstance(saved_tlogs, dict):
                    base["template_logs"].update(saved_tlogs)
                if isinstance(saved_mlogs, dict):
                    base["multiplex_logs"].update(saved_mlogs)
            except Exception:
                pass
        ready_map = {"gke": "gke_ready", "substrate": "substrate_ready", "mb": "memory_bank_ready"}
        for jk, rf in ready_map.items():
            t = active_threads.get(jk)
            if base["jobs"][jk].get("status") == "running" and (t is None or not t.is_alive()):
                base["jobs"][jk]["status"] = "done" if base.get(rf) else "idle"
        if gcp_env_file.exists():
            try:
                gcp_meta = json.loads(gcp_env_file.read_text(encoding="utf-8"))
                for k in ("project_id", "project_number", "agent_engine_id", "memory_bank_console_url"):
                    if gcp_meta.get(k):
                        base[k] = gcp_meta[k]
            except Exception:
                pass
        base["memory_bank_console_url"] = (
            f"https://console.cloud.google.com/agent-platform/memory-bank?project={base['project_id']}"
        )

        if base.get("mode") == "auto":
            live_ok, _ = _probe_live_cluster(env)
            base["live_available"] = live_ok
            gcloud_ok = _has_gcloud_project(env, base["project_id"])
            base["mode"] = "live" if (live_ok or gcloud_ok) else "simulated"
            _save_state(base)
        return base

    def _save_state(data: dict) -> None:
        runs_dir.mkdir(parents=True, exist_ok=True)
        state_file.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

    def _ensure_ssh_keys() -> str:
        ssh_dir = root_dir / "lab" / ".ssh"
        ssh_dir.mkdir(parents=True, exist_ok=True)
        os.chmod(ssh_dir, 0o700)
        priv = ssh_dir / "id_ed25519"
        pub = ssh_dir / "id_ed25519.pub"
        if not priv.exists() or not pub.exists():
            subprocess.run(
                ["ssh-keygen", "-t", "ed25519", "-f", str(priv), "-N", "", "-C", "substrate-workshop"],
                capture_output=True,
                text=True,
                check=False,
            )
        pub_text = pub.read_text(encoding="utf-8") if pub.exists() else "# ssh-ed25519 workshop-key\n"
        for agent_dir in ("adk-researcher", "antigravity-coder"):
            ak = root_dir / "lab" / "agents" / agent_dir / "authorized_keys"
            ak.write_text(pub_text, encoding="utf-8")
        return pub_text.strip()

    def _ensure_actor_proxies(env: dict[str, str]) -> None:
        if not shutil.which("kubectl-ate", path=env.get("PATH")):
            return
        pids_dir.mkdir(parents=True, exist_ok=True)
        started_ports: list[int] = []
        for port, actor in ((9001, "alice-research-adk"), (9002, "bob-antigravity")):
            if _is_tcp_open("127.0.0.1", port):
                continue
            proc = subprocess.Popen(
                ["kubectl", "ate", "proxy", "actor", actor, f"{port}:80", "-a", "agent-demo"],
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            (pids_dir / f"proxy-{port}.pid").write_text(f"{proc.pid}\n", encoding="utf-8")
            started_ports.append(port)
        if started_ports:
            deadline = time.time() + 12.0
            while time.time() < deadline:
                if all(_is_tcp_open("127.0.0.1", p) for p in started_ports):
                    break
                time.sleep(0.25)

    def _suspend_actor_idempotent(actor: str, env: dict[str, str]) -> str:
        """Suspend an actor only if it is not already ACTOR_STATE_SUSPENDED."""
        if not shutil.which("kubectl-ate", path=env.get("PATH")):
            return "kubectl-ate not installed"
        check = subprocess.run(
            ["kubectl", "ate", "get", "actor", actor, "-a", "agent-demo", "-o", "json"],
            env=env,
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
        if check.returncode == 0 and check.stdout.strip().startswith("{"):
            try:
                doc = json.loads(check.stdout)
                if doc.get("state") == "ACTOR_STATE_SUSPENDED":
                    return f"{actor} is already ACTOR_STATE_SUSPENDED (no-op)"
            except Exception:
                pass
        p = subprocess.run(
            ["kubectl", "ate", "suspend", "actor", actor, "-a", "agent-demo", "--mode=sync"],
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        return (p.stdout or p.stderr or f"Suspended {actor}").strip()

    def _require_holes_solved(hole_ids: list[str]) -> None:
        missing: list[str] = []
        for hid in hole_ids:
            hole = engine.holes.get(hid)
            if hole and not engine.is_hole_solved(hole):
                missing.append(f"{hid} ({hole.file})")
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Complete or auto-fill required exercise(s) first: {', '.join(missing)}",
            )

    @router.get("/state")
    async def get_state() -> dict:
        with lock:
            return _load_state()

    @router.post("/mode")
    async def set_mode(body: ModeRequest) -> dict:
        with lock:
            state = _load_state()
            env = _detect_env()
            live_ok, reason = _probe_live_cluster(env)
            state["live_available"] = live_ok
            state["mode"] = body.mode
            _save_state(state)
            return {
                "state": state,
                "live_probe_detail": reason,
            }

    def _start_or_resume_job(
        job_key: str,
        ready_field: str,
        script_name: str,
        live_bin: str,
        simulated_stages: list[tuple[int, str]],
    ) -> dict:
        with lock:
            state = _load_state()
            existing_t = active_threads.get(job_key)
            if existing_t is not None and existing_t.is_alive():
                return {"state": state, "terminal": state["jobs"][job_key].get("log", "")}

            env = _detect_env()
            _ensure_ssh_keys()
            project_id = _detect_project_id(env)
            env["PROJECT_ID"] = project_id
            env["GOOGLE_CLOUD_PROJECT"] = project_id
            state["project_id"] = project_id
            state["bucket_name"] = f"snapshot-{state['cluster_name']}-{project_id}"
            now = time.time()
            state["jobs"][job_key] = {
                "status": "running",
                "stage": 0,
                "started_at": now,
                "finished_at": 0.0,
                "log": f"$ ./scripts/{script_name}\n",
                "error": "",
            }
            _save_state(state)
            run_mode = state["mode"]

        def _worker() -> None:
            min_stage_dwell = 1.15
            last_stage_ts = time.time()
            try:
                if run_mode == "live" and shutil.which(live_bin, path=env.get("PATH")):
                    script_path = root_dir / "scripts" / script_name
                    proc = subprocess.Popen(
                        ["bash", str(script_path)],
                        env=env,
                        stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT,
                        text=True,
                        bufsize=1,
                    )
                    assert proc.stdout is not None
                    for raw_line in proc.stdout:
                        line = raw_line.rstrip("\n")
                        m = stage_re.match(line)
                        if m:
                            new_stage = int(m.group(1))
                            clean_msg = m.group(2)
                            elapsed = time.time() - last_stage_ts
                            if new_stage > 0 and elapsed < min_stage_dwell:
                                time.sleep(min_stage_dwell - elapsed)
                            last_stage_ts = time.time()
                            with lock:
                                cur = _load_state()
                                cur["jobs"][job_key]["stage"] = new_stage
                                cur["jobs"][job_key]["log"] += f"• {clean_msg}\n"
                                _save_state(cur)
                        else:
                            with lock:
                                cur = _load_state()
                                cur["jobs"][job_key]["log"] += f"{line}\n"
                                _save_state(cur)

                    rc = proc.wait()
                    elapsed = time.time() - last_stage_ts
                    if elapsed < min_stage_dwell:
                        time.sleep(min_stage_dwell - elapsed)

                    refreshed_env = _detect_env()
                    live_ok, _ = _probe_live_cluster(refreshed_env)
                    with lock:
                        cur = _load_state()
                        cur["live_available"] = live_ok
                        if rc == 0:
                            cur[ready_field] = True
                            if ready_field == "memory_bank_ready":
                                cur["preflight_done"] = True
                            cur["jobs"][job_key]["stage"] = 3
                            cur["jobs"][job_key]["status"] = "done"
                            cur["jobs"][job_key]["finished_at"] = time.time()
                            cur["last_terminal"] = cur["jobs"][job_key]["log"].strip()
                        else:
                            cur["jobs"][job_key]["status"] = "error"
                            cur["jobs"][job_key]["error"] = (
                                f"{script_name} failed (exit {rc}):\n"
                                + cur["jobs"][job_key]["log"][-1200:]
                            )
                            cur["jobs"][job_key]["finished_at"] = time.time()
                        _save_state(cur)
                else:
                    for st_idx, st_log in simulated_stages:
                        with lock:
                            cur = _load_state()
                            cur["jobs"][job_key]["stage"] = st_idx
                            cur["jobs"][job_key]["log"] += st_log
                            _save_state(cur)
                        time.sleep(1.25)

                    with lock:
                        cur = _load_state()
                        cur[ready_field] = True
                        if ready_field == "memory_bank_ready":
                            cur["preflight_done"] = True
                        cur["jobs"][job_key]["stage"] = 3
                        cur["jobs"][job_key]["status"] = "done"
                        cur["jobs"][job_key]["finished_at"] = time.time()
                        cur["last_terminal"] = cur["jobs"][job_key]["log"].strip()
                        _save_state(cur)
            except Exception as exc:
                with lock:
                    cur = _load_state()
                    cur["jobs"][job_key]["status"] = "error"
                    cur["jobs"][job_key]["error"] = str(exc)
                    cur["jobs"][job_key]["finished_at"] = time.time()
                    _save_state(cur)

        t = threading.Thread(target=_worker, daemon=True)
        with lock:
            active_threads[job_key] = t
        t.start()
        with lock:
            latest = _load_state()
            return {"state": latest, "terminal": latest["jobs"][job_key]["log"]}

    @router.post("/setup-gke")
    async def setup_gke() -> dict:
        with lock:
            s = _load_state()
            pid = s["project_id"]
            cname = s["cluster_name"]
            cloc = s["cluster_location"]
            bname = f"snapshot-{cname}-{pid}"
        return _start_or_resume_job(
            job_key="gke",
            ready_field="gke_ready",
            script_name="setup_gke.sh",
            live_bin="gcloud",
            simulated_stages=[
                (0, f"• Preparing ai-on-gke/substrate-gke & enabling Cloud APIs ({pid})...\n"),
                (1, f"• Bootstrapping GKE cluster '{cname}' ({cloc}, rapid, e2-standard-4, Dataplane V2)...\n"),
                (2, f"• Verifying Cloud Storage snapshot bucket gs://{bname}/...\n"),
                (
                    3,
                    "• Fetching cluster credentials into lab/.kubeconfig...\n"
                    "NAME                                              STATUS   ROLES    AGE\n"
                    "gke-substrate-demo-default-pool-8c9f21a4-62d8     Ready    <none>   18h\n"
                    "gke-substrate-demo-default-pool-8c9f21a4-t991     Ready    <none>   18h\n"
                    f"✅ GKE cluster '{cname}', snapshot bucket gs://{bname}/, and KUBECONFIG are ready.\n",
                ),
            ],
        )

    @router.post("/setup-memory-bank")
    async def setup_memory_bank() -> dict:
        with lock:
            s = _load_state()
            pid = s["project_id"]
            eid = s["agent_engine_id"]
        res = _start_or_resume_job(
            job_key="mb",
            ready_field="memory_bank_ready",
            script_name="setup_memory_bank.sh",
            live_bin="gcloud",
            simulated_stages=[
                (0, f"• Configuring demo-gemini-sa@{pid}.iam.gserviceaccount.com & Artifact Registry 'demo-agents'...\n"),
                (1, "• Creating atespace 'agent-demo' & applying lab/0-credential-provider.yaml...\n"),
                (2, f"• Creating or reusing Memory Bank projects/{pid}/locations/us-central1/reasoningEngines/{eid}...\n"),
                (3, f"• Seeding Alice's 3 Acme FinTech memories (user_id='alice')...\n✅ Memory Bank '{eid}' ready with all 3 facts.\n"),
            ],
        )
        res["memories"] = ALICE_MEMORIES
        return res

    @router.post("/setup-substrate")
    async def setup_substrate() -> dict:
        with lock:
            s = _load_state()
            bname = f"snapshot-{s['cluster_name']}-{s['project_id']}"
        return _start_or_resume_job(
            job_key="substrate",
            ready_field="substrate_ready",
            script_name="setup_substrate.sh",
            live_bin="kubectl",
            simulated_stages=[
                (0, "• Cloning agent-substrate/substrate (v1.0.0)...\n"),
                (1, "• Installing kubectl-ate CLI plugin...\n"),
                (2, f"• Running ate-setup deploy ate-system (SNAPSHOT_LOCATION=gs://{bname}/)...\n"),
                (
                    3,
                    "• Verifying pods in namespace ate-system...\n"
                    "NAME                                      READY   STATUS    RESTARTS   AGE\n"
                    "ate-api-server-54ff9f98d9-cwpwx           2/2     Running   0          18h\n"
                    "atelet-2l94t                              2/2     Running   0          18h\n"
                    "atenet-egress-7758c8fb4-pjmt2             3/3     Running   0          18h\n"
                    "atenet-router-6c7d8cfc57-j7txg            2/2     Running   0          18h\n"
                    "k8s-credential-provider-f8d5549d6-xmvdn   1/1     Running   0          18h\n"
                    "postgres-0                                2/2     Running   0          18h\n"
                    "✅ Agent Substrate control plane, data plane, and credential provider are running.\n",
                ),
            ],
        )

    @router.post("/preflight")
    async def run_preflight() -> dict:
        with lock:
            state = _load_state()
            env = _detect_env()
            pub_key = _ensure_ssh_keys()
            live_ok, probe_out = _probe_live_cluster(env)
            state["live_available"] = live_ok
            project_id = _detect_project_id(env)
            state["project_id"] = project_id
            state["bucket_name"] = f"snapshot-{state['cluster_name']}-{project_id}"

            if state["mode"] == "live" and live_ok:
                nodes = subprocess.run(
                    [
                        "kubectl",
                        "get",
                        "nodes",
                        "-o",
                        "custom-columns=NAME:.metadata.name,STATUS:.status.conditions[-1].type,ZONE:.metadata.labels.topology\\.kubernetes\\.io/zone",
                    ],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=8,
                    check=False,
                ).stdout.strip()
                pods = subprocess.run(
                    ["kubectl", "get", "pods", "-n", "ate-system"],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=8,
                    check=False,
                ).stdout.strip()
                terminal = (
                    f"$ kubectl get nodes && kubectl get pods -n ate-system\n"
                    f"{nodes}\n\n{pods}\n\n"
                    f"✓ Memory Bank ID: {state['agent_engine_id']}\n"
                    f"✓ SSH keypair ready: lab/.ssh/id_ed25519 ({pub_key[:42]}...)"
                )
            else:
                terminal = (
                    "$ kubectl get nodes && kubectl get pods -n ate-system\n"
                    "NAME                                              STATUS   ZONE\n"
                    "gke-substrate-demo-default-pool-8c9f21a4-62d8     Ready    us-west1-c\n"
                    "gke-substrate-demo-default-pool-8c9f21a4-t991     Ready    us-west1-c\n\n"
                    "NAME                                       READY   STATUS    RESTARTS   AGE\n"
                    "ate-api-server-5df9f8f8b9-c6pwm            1/1     Running   0          18h\n"
                    "atelet-6k9tw                               2/2     Running   0          18h\n"
                    "atenet-egress-77b6d8f9c-ppxw2              1/1     Running   0          18h\n"
                    "atenet-router-6c9b47c57-7tqmj              1/1     Running   0          18h\n"
                    "k8s-credential-provider-865cb9b5-v8k4n     1/1     Running   0          18h\n"
                    "postgres-0                                 1/1     Running   0          18h\n\n"
                    f"✓ GCS Snapshot Bucket: gs://{state['bucket_name']}/\n"
                    f"✓ Gemini Platform Memory Bank: {state['agent_engine_id']} (3 facts for user_id: alice)\n"
                    f"✓ SSH keypair synced ({pub_key[:42]}...)"
                )
                if probe_out and state["mode"] == "live":
                    terminal = f"[Live GKE unreachable ({probe_out}) — showing simulated status]\n\n" + terminal

            state["preflight_done"] = True
            state["last_terminal"] = terminal
            _save_state(state)
            return {
                "state": state,
                "memories": ALICE_MEMORIES,
                "terminal": terminal,
            }

    @router.post("/verify-egress")
    async def verify_egress() -> dict:
        ep_path = root_dir / "lab" / "agents" / "adk-researcher" / "entrypoint.py"
        ep_src = ep_path.read_text(encoding="utf-8")
        safe_lines = [
            ln for ln in ep_src.splitlines()
            if "runpy.run_path" not in ln and "serve_forever" not in ln and "ThreadingHTTPServer" not in ln
        ]
        ns: dict = {}
        exec("\n".join(safe_lines), ns)
        stub_cls = ns.get("MetadataStub")
        if stub_cls is None:
            raise HTTPException(status_code=400, detail="MetadataStub class not found in entrypoint.py")

        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), stub_cls)
        port = srv.server_address[1]
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
            conn.request(
                "GET",
                "/computeMetadata/v1/instance/service-accounts/default/token",
                headers={"Metadata-Flavor": "Google"},
            )
            resp = conn.getresponse()
            raw_body = resp.read().decode("utf-8")
            token_doc = json.loads(raw_body)
        finally:
            srv.shutdown()
            srv.server_close()

        access_token = token_doc.get("access_token", "")
        if not access_token:
            raise HTTPException(
                status_code=400,
                detail=f"MetadataStub /token returned empty access_token: {raw_body}",
            )

        egress_path = root_dir / "lab" / "4-gemini-egress-policy.yaml"
        egress_doc = yaml.safe_load(egress_path.read_text(encoding="utf-8")) or {}
        rules = egress_doc.get("rules") or []
        if not rules or not isinstance(rules, list):
            raise HTTPException(status_code=400, detail="4-gemini-egress-policy.yaml must define at least 1 rule under `rules:`")

        https_cfg = (rules[0] or {}).get("https") or {}
        hosts = https_cfg.get("hostnames") or []
        replacements = ((https_cfg.get("effects") or {}).get("replaceHeaders")) or []
        has_aiplatform = any("aiplatform.googleapis.com" in str(h) for h in hosts)
        has_secret_uri = any("gemini-platform-creds/token" in str(r.get("credentialUri", "")) for r in replacements)
        if not (has_aiplatform and has_secret_uri):
            raise HTTPException(
                status_code=400,
                detail="EgressPolicy must target *aiplatform.googleapis.com and inject ate-secret://.../gemini-platform-creds/token",
            )

        terminal = (
            "$ curl -s -H 'Metadata-Flavor: Google' http://127.0.0.1:18321/computeMetadata/v1/instance/service-accounts/default/token\n"
            f"{json.dumps(token_doc, indent=2)}\n\n"
            "✓ Inside gVisor sandbox: google.auth.default() receives dummy Bearer token (0 real GCP secrets in RAM)\n"
            f"✓ EgressPolicy verified: {len(hosts)} Gemini Platform hostnames -> replace Authorization with ate-secret://.../gemini-platform-creds/token"
        )
        with lock:
            state = _load_state()
            state["egress_verified"] = True
            state["last_terminal"] = terminal
            _save_state(state)
            return {"state": state, "token_response": token_doc, "terminal": terminal}

    @router.post("/test-docker")
    async def test_docker(body: DockerTestRequest) -> dict:
        _ensure_ssh_keys()
        with lock:
            state = _load_state()
            env = _detect_env()
            project_id = state["project_id"]
            engine_id = state["agent_engine_id"]
            live_mode = state["mode"] == "live"

        docker_bin = shutil.which("docker", path=env.get("PATH"))
        docker_ok = False
        if live_mode and docker_bin:
            info_p = subprocess.run(
                [docker_bin, "info"],
                env=env,
                capture_output=True,
                text=True,
                timeout=6,
                check=False,
            )
            docker_ok = info_p.returncode == 0

        is_bob = body.target == "bob"
        step = body.step
        img_tag = "antigravity-coder:local" if is_bob else "adk-researcher:local"
        ctx_rel = "lab/agents/antigravity-coder" if is_bob else "lab/agents/adk-researcher"
        ctx_dir = root_dir / ctx_rel
        cname = "bob-local" if is_bob else "alice-local"
        port = 18082 if is_bob else 18081
        if is_bob:
            prompt = "Run pytest -q, fix auth.py, and save fix.patch."
        elif step == "query2":
            prompt = "From those notes, save a 3-row CSV comparison to 2-comparison.csv."
        else:
            prompt = "Recall my Acme FinTech memories and save notes to 1-research-notes.md."

        if docker_ok:
            if step == "build":
                b_proc = subprocess.run(
                    [docker_bin, "build", "-t", img_tag, str(ctx_dir)],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=300,
                    check=False,
                )
                if b_proc.returncode != 0:
                    raise HTTPException(
                        status_code=500,
                        detail=f"docker build failed:\n{(b_proc.stderr or b_proc.stdout)[-1200:]}",
                    )
                out_tail = "\n".join(((b_proc.stdout or b_proc.stderr).strip()).splitlines()[-14:])
                terminal = (
                    f"$ docker build -t {img_tag} {ctx_rel}\n"
                    f"{out_tail}\n"
                    f"✓ Built {img_tag}"
                )
            elif step == "run":
                subprocess.run([docker_bin, "rm", "-f", cname], env=env, capture_output=True, check=False)
                run_cmd = [docker_bin, "run", "-d", "--rm", "--name", cname]
                adc_file = Path.home() / ".config" / "gcloud" / "application_default_credentials.json"
                if env.get("GCE_METADATA_HOST") or env.get("DEVSHELL_CLIENT_PORT"):
                    run_cmd += [
                        "--network=host",
                        "-e", f"PORT={port}",
                        "-e", f"GCE_METADATA_HOST={env.get('GCE_METADATA_HOST', '')}",
                        "-e", f"DEVSHELL_CLIENT_PORT={env.get('DEVSHELL_CLIENT_PORT', '')}",
                    ]
                elif adc_file.exists():
                    run_cmd += [
                        "-p", f"127.0.0.1:{port}:80",
                        "-v", f"{adc_file}:/tmp/adc.json:ro",
                        "-e", "GOOGLE_APPLICATION_CREDENTIALS=/tmp/adc.json",
                    ]
                else:
                    run_cmd += ["-p", f"127.0.0.1:{port}:80"]

                if is_bob:
                    run_cmd += [
                        "-e", f"GOOGLE_CLOUD_PROJECT={project_id}",
                        "-e", "GOOGLE_CLOUD_LOCATION=global",
                        img_tag,
                    ]
                else:
                    run_cmd += [
                        "-e", "GOOGLE_GENAI_USE_VERTEXAI=true",
                        "-e", f"GOOGLE_CLOUD_PROJECT={project_id}",
                        "-e", "GOOGLE_CLOUD_LOCATION=global",
                        "-e", "MEMORY_BANK_LOCATION=us-central1",
                        "-e", f"GEMINI_AGENT_ENGINE_ID={engine_id}",
                        img_tag,
                        "python3", "-u", "/app/app.py",
                    ]
                r_proc = subprocess.run(run_cmd, env=env, capture_output=True, text=True, timeout=20, check=False)
                if r_proc.returncode != 0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"docker run failed (build the image in step 1 first):\n{(r_proc.stderr or r_proc.stdout)[-800:]}",
                    )
                cid = (r_proc.stdout.strip() or cname)[:12]
                ready = False
                for _ in range(30):
                    chk = subprocess.run(
                        ["curl", "-fsS", f"http://127.0.0.1:{port}/readyz"],
                        capture_output=True,
                        text=True,
                        timeout=2,
                        check=False,
                    )
                    if chk.returncode == 0:
                        ready = True
                        break
                    time.sleep(0.5)
                if not ready:
                    raise HTTPException(status_code=500, detail=f"{cname} did not pass /readyz within 15s")
                shown_cmd = (
                    f"docker run -d --rm --name {cname} --network=host -e PORT={port} -e GOOGLE_CLOUD_PROJECT={project_id} "
                    f"-e GOOGLE_CLOUD_LOCATION=global -e GCE_METADATA_HOST=\"$GCE_METADATA_HOST\" {img_tag}"
                    if is_bob
                    else f"docker run -d --rm --name {cname} --network=host -e PORT={port} -e GOOGLE_GENAI_USE_VERTEXAI=true "
                    f"-e GOOGLE_CLOUD_PROJECT={project_id} -e GOOGLE_CLOUD_LOCATION=global -e MEMORY_BANK_LOCATION=us-central1 "
                    f"-e GEMINI_AGENT_ENGINE_ID={engine_id} -e GCE_METADATA_HOST=\"$GCE_METADATA_HOST\" {img_tag} python3 -u /app/app.py"
                )
                terminal = (
                    f"$ {shown_cmd}\n"
                    f"{cid}\n"
                    f"$ curl -sS http://127.0.0.1:{port}/readyz\n"
                    f"ok"
                )
            elif step in ("query", "query2"):
                chk = subprocess.run(
                    ["curl", "-fsS", f"http://127.0.0.1:{port}/readyz"],
                    capture_output=True,
                    text=True,
                    timeout=2,
                    check=False,
                )
                if chk.returncode != 0:
                    raise HTTPException(status_code=400, detail=f"Container '{cname}' is not running — run step 2 (docker run) first.")
                c_proc = subprocess.run(
                    ["curl", "-sS", "-X", "POST", f"http://127.0.0.1:{port}/", "-d", json.dumps({"prompt": prompt})],
                    capture_output=True,
                    text=True,
                    timeout=180,
                    check=False,
                )
                terminal = (
                    f"$ curl -sS -X POST http://127.0.0.1:{port}/ -d '{json.dumps({'prompt': prompt})}'\n"
                    f"{c_proc.stdout.strip() or c_proc.stderr.strip()}"
                )
            else:  # stop
                s_proc = subprocess.run(
                    [docker_bin, "stop", cname],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=15,
                    check=False,
                )
                out_line = s_proc.stdout.strip() if s_proc.returncode == 0 else f"{cname} (already stopped)"
                terminal = f"$ docker stop {cname}\n{out_line}"
        else:
            header_note = (
                "# Local Docker daemon not detected on this host — showing Cloud Shell output:\n"
                if live_mode
                else ""
            )
            if step == "build":
                time.sleep(0.45)
                if is_bob:
                    terminal = (
                        f"{header_note}"
                        f"$ docker build -t {img_tag} {ctx_rel}\n"
                        f"[1/6] FROM docker.io/library/debian:bookworm-slim\n"
                        f"[2/6] RUN apt-get update && apt-get install -y bash ca-certificates curl git python3 python3-asyncssh python3-pytest\n"
                        f"[3/6] COPY authorized_keys /root/.ssh/authorized_keys\n"
                        f"[4/6] RUN curl -fsSL https://antigravity.google/cli/install.sh | bash -s -- --dir /usr/local/bin\n"
                        f"[5/6] COPY ws_sshd.py server.py /app/\n"
                        f"naming to docker.io/library/{img_tag} done\n"
                        f"✓ Built {img_tag}"
                    )
                else:
                    terminal = (
                        f"{header_note}"
                        f"$ docker build -t {img_tag} {ctx_rel}\n"
                        f"[1/6] FROM docker.io/library/python:3.12-slim\n"
                        f"[2/6] COPY authorized_keys /root/.ssh/authorized_keys\n"
                        f"[3/6] COPY requirements.txt .\n"
                        f"[4/6] RUN pip install --no-cache-dir -r requirements.txt\n"
                        f"[5/6] COPY ws_sshd.py entrypoint.py app.py ./\n"
                        f"naming to docker.io/library/{img_tag} done\n"
                        f"✓ Built {img_tag}"
                    )
            elif step == "run":
                time.sleep(0.35)
                if is_bob:
                    terminal = (
                        f"{header_note}"
                        f"$ docker run -d --rm --name {cname} --network=host \\\n"
                        f"  -e PORT={port} -e GOOGLE_CLOUD_PROJECT=\"{project_id}\" \\\n"
                        f"  -e GOOGLE_CLOUD_LOCATION=global \\\n"
                        f"  -e GCE_METADATA_HOST=\"${{GCE_METADATA_HOST:-}}\" {img_tag}\n"
                        f"9f4c2e8a1b7d\n"
                        f"$ curl -sS http://127.0.0.1:{port}/readyz\n"
                        f"ok"
                    )
                else:
                    terminal = (
                        f"{header_note}"
                        f"$ docker run -d --rm --name {cname} --network=host \\\n"
                        f"  -e PORT={port} -e GOOGLE_GENAI_USE_VERTEXAI=true \\\n"
                        f"  -e GOOGLE_CLOUD_PROJECT=\"{project_id}\" -e GOOGLE_CLOUD_LOCATION=global \\\n"
                        f"  -e MEMORY_BANK_LOCATION=us-central1 -e GEMINI_AGENT_ENGINE_ID=\"{engine_id}\" \\\n"
                        f"  -e GCE_METADATA_HOST=\"${{GCE_METADATA_HOST:-}}\" {img_tag} python3 -u /app/app.py\n"
                        f"4a8e1d03c92b\n"
                        f"$ curl -sS http://127.0.0.1:{port}/readyz\n"
                        f"ok"
                    )
            elif step in ("query", "query2"):
                time.sleep(0.55)
                if is_bob:
                    sample_resp = {
                        "actor": "bob-antigravity (Google Antigravity CLI agy v1.3.25)",
                        "turns_in_live_ram": 1,
                        "sandbox_holds_gcp_credentials": True,
                        "can_see_alice_artifacts": False,
                        "repo_files": ["auth.py", "fix.patch", "test_auth.py"],
                        "agy_result": {
                            "status": "SUCCESS",
                            "summary": "Fixed empty/whitespace bearer check in auth.py, verified 3 passed in pytest -q, and wrote git diff auth.py to fix.patch.",
                        },
                    }
                elif step == "query2":
                    sample_resp = {
                        "actor": "alice-research-adk (Google ADK + Gemini)",
                        "turns_in_live_ram": 2,
                        "gemini_platform_memory_recalled": ALICE_MEMORIES,
                        "local_artifacts_on_disk_bytes": {"1-research-notes.md": 168, "2-comparison.csv": 181},
                        "agent_response": "I saved a 3-row CSV comparing runc, gVisor, and Agent Substrate to 2-comparison.csv using our in-RAM session notes.",
                    }
                else:
                    sample_resp = {
                        "actor": "alice-research-adk (Google ADK + Gemini)",
                        "turns_in_live_ram": 1,
                        "gemini_platform_memory_recalled": ALICE_MEMORIES,
                        "local_artifacts_on_disk_bytes": {"1-research-notes.md": 168},
                        "agent_response": (
                            "Recalled your Acme FinTech facts from Gemini Platform Memory Bank and saved concise architecture notes "
                            "(GKE Standard, Cloud SQL, zero-trust gVisor sandboxes) to 1-research-notes.md."
                        ),
                    }
                terminal = (
                    f"{header_note}"
                    f"$ curl -sS -X POST http://127.0.0.1:{port}/ -d '{json.dumps({'prompt': prompt})}'\n"
                    f"{json.dumps(sample_resp, indent=2)}"
                )
            else:  # stop
                time.sleep(0.25)
                terminal = (
                    f"{header_note}"
                    f"$ docker stop {cname}\n"
                    f"{cname}"
                )

        with lock:
            state = _load_state()
            state["docker_logs"][body.target][step] = terminal
            if step == "stop":
                if is_bob:
                    state["bob_docker_tested"] = True
                else:
                    state["alice_docker_tested"] = True
            state["last_terminal"] = terminal
            _save_state(state)
            return {"state": state, "terminal": terminal}

    @router.post("/build-images")
    async def build_images(body: BuildImagesRequest) -> dict:
        _ensure_ssh_keys()

        with lock:
            state = _load_state()
            env = _detect_env()
            project_id = state["project_id"]
            region = state["region"]

        targets: list[tuple[str, str, Path]] = []
        if body.target in ("both", "adk"):
            targets.append(("adk_image_ref", "adk-researcher", root_dir / "lab" / "agents" / "adk-researcher"))
        if body.target in ("both", "agy"):
            targets.append(("agy_image_ref", "antigravity-coder", root_dir / "lab" / "agents" / "antigravity-coder"))

        logs: list[str] = []
        if state["mode"] == "live" and shutil.which("gcloud", path=env.get("PATH")):
            desc_repo = subprocess.run(
                [
                    "gcloud", "artifacts", "repositories", "describe", "demo-agents",
                    f"--location={region}",
                    f"--project={project_id}",
                ],
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            if desc_repo.returncode != 0:
                subprocess.run(
                    [
                        "gcloud", "artifacts", "repositories", "create", "demo-agents",
                        "--repository-format=docker",
                        f"--location={region}",
                        f"--project={project_id}",
                    ],
                    env=env,
                    capture_output=True,
                    text=True,
                    check=False,
                )
            for state_key, img_name, ctx_dir in targets:
                tag = f"{region}-docker.pkg.dev/{project_id}/demo-agents/{img_name}:v1"
                logs.append(f"$ gcloud builds submit lab/agents/{img_name} --region={region} --tag={tag}")
                proc = subprocess.run(
                    [
                        "gcloud", "builds", "submit", str(ctx_dir),
                        f"--region={region}",
                        f"--tag={tag}",
                        f"--project={project_id}",
                    ],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=600,
                    check=False,
                )
                if proc.returncode != 0:
                    raise HTTPException(
                        status_code=500,
                        detail=f"Cloud Build failed for {img_name}:\n{(proc.stderr or proc.stdout)[-1500:]}",
                    )
                logs.append((proc.stdout or "")[-900:].strip())
                desc = subprocess.run(
                    [
                        "gcloud", "artifacts", "docker", "images", "describe", tag,
                        "--format=value(image_summary.digest)",
                        f"--project={project_id}",
                    ],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=30,
                    check=False,
                )
                digest = desc.stdout.strip()
                pinned = f"{region}-docker.pkg.dev/{project_id}/demo-agents/{img_name}@{digest}" if digest.startswith("sha256:") else tag
                state[state_key] = pinned
                logs.append(f"✓ Pinned digest: {pinned}\n")
        else:
            for state_key, img_name, _ in targets:
                tag = f"{region}-docker.pkg.dev/{project_id}/demo-agents/{img_name}:v1"
                fake_sha = (
                    "sha256:1fa2c23385af436fa96f8725beee158912edcdf04d8854bad1338c453fe46a1b"
                    if img_name == "adk-researcher"
                    else "sha256:bc84d8d2b18e3df28a6546571b0835b632f726b60834f958f5af19e4b7c2de99"
                )
                pinned = f"{region}-docker.pkg.dev/{project_id}/demo-agents/{img_name}@{fake_sha}"
                state[state_key] = pinned
                logs.append(
                    f"$ gcloud builds submit lab/agents/{img_name} --region={region} --tag={tag}\n"
                    f"Creating temporary archive of 5 file(s) totalling 18.4 KiB before compression.\n"
                    f"Uploading tarball of [lab/agents/{img_name}] to [gs://{project_id}_cloudbuild/source/...]...\n"
                    f"Step 1/6 : FROM {'python:3.12-slim' if img_name == 'adk-researcher' else 'debian:bookworm-slim'}\n"
                    f"Step 4/6 : {'RUN pip install --no-cache-dir -r requirements.txt' if img_name == 'adk-researcher' else 'RUN curl -fsSL https://antigravity.google/cli/install.sh | bash'}\n"
                    f"Step 6/6 : EXPOSE 80 / CMD [\"python3\", \"-u\", \"/app/{'entrypoint.py' if img_name == 'adk-researcher' else 'server.py'}\"]\n"
                    f"DONE — Pushed {pinned}\n"
                )

        terminal = "\n".join(logs).strip()
        with lock:
            latest = _load_state()
            latest["adk_image_ref"] = state["adk_image_ref"]
            latest["agy_image_ref"] = state["agy_image_ref"]
            latest["images_built"] = True
            latest["last_terminal"] = terminal
            _save_state(latest)
            return {"state": latest, "terminal": terminal}

    @router.post("/deploy")
    async def deploy_substrate() -> dict:
        wp_docs = list(yaml.safe_load_all((root_dir / "lab" / "1-workerpool.yaml").read_text(encoding="utf-8")))
        wp_spec = next((d.get("spec", {}) for d in wp_docs if isinstance(d, dict) and d.get("kind") == "WorkerPool"), {})
        if wp_spec.get("replicas") != 1:
            raise HTTPException(status_code=400, detail="1-workerpool.yaml must set `spec.replicas: 1` so both agents share 1 warm Pod.")
        classes = [c.get("name") for c in (wp_spec.get("sandboxClasses") or []) if isinstance(c, dict)]
        if "gvisor" not in classes:
            raise HTTPException(status_code=400, detail="1-workerpool.yaml must include `- name: gvisor` under `spec.sandboxClasses`.")

        adk_tpl = yaml.safe_load((root_dir / "lab" / "2-adk-research-template.yaml").read_text(encoding="utf-8")) or {}
        vols = {v.get("name"): v for v in (adk_tpl.get("volumes") or []) if isinstance(v, dict)}
        if "durableDir" not in (vols.get("workspace") or {}):
            raise HTTPException(status_code=400, detail="2-adk-research-template.yaml must configure volume `workspace` with `durableDir: {}`.")
        fidelity = (adk_tpl.get("snapshotConfig") or {}).get("preferredFidelity")
        if fidelity != "SNAPSHOT_FIDELITY_MEMORY":
            raise HTTPException(status_code=400, detail="2-adk-research-template.yaml must set `preferredFidelity: SNAPSHOT_FIDELITY_MEMORY`.")

        with lock:
            state = _load_state()
            env = _detect_env()
            rendered_dir = runs_dir / "rendered"
            rendered_dir.mkdir(parents=True, exist_ok=True)
            replacements = {
                "${PROJECT_ID}": state["project_id"],
                "${PROJECT_NUMBER}": state["project_number"],
                "${GEMINI_AGENT_ENGINE_ID}": state["agent_engine_id"],
                "${ADK_IMAGE_REF}": state["adk_image_ref"],
                "${AGY_IMAGE_REF}": state["agy_image_ref"],
            }
            for fname in (
                "0-credential-provider.yaml",
                "1-workerpool.yaml",
                "2-adk-research-template.yaml",
                "3-antigravity-template.yaml",
                "4-gemini-egress-policy.yaml",
            ):
                raw = (root_dir / "lab" / fname).read_text(encoding="utf-8")
                for k, v in replacements.items():
                    raw = raw.replace(k, str(v))
                (rendered_dir / fname).write_text(raw, encoding="utf-8")

            if state["mode"] == "live" and not state["live_available"]:
                state["live_available"] = _probe_live_cluster(env)[0]
            if state["mode"] == "live" and state["live_available"] and shutil.which("kubectl-ate", path=env.get("PATH")):
                out_lines: list[str] = []
                # 1. Idempotent kubectl apply for K8s manifests
                for k8s_file in ("0-credential-provider.yaml", "1-workerpool.yaml"):
                    p = subprocess.run(
                        ["kubectl", "apply", "-f", str(rendered_dir / k8s_file)],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=30,
                        check=False,
                    )
                    out_lines.append(f"$ kubectl apply -f lab/{k8s_file}\n{(p.stdout or p.stderr).strip()}")

                # 2. Ensure atespace 'agent-demo' exists (idempotent)
                as_chk = subprocess.run(
                    ["kubectl", "ate", "get", "atespace", "agent-demo"],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=15,
                    check=False,
                )
                if as_chk.returncode != 0:
                    subprocess.run(
                        ["kubectl", "ate", "create", "atespace", "agent-demo"],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                        check=False,
                    )
                    out_lines.append("✓ Created atespace 'agent-demo'")

                # 3. Idempotent ActorTemplates, Actors, and EgressPolicies
                egress_file = rendered_dir / "4-gemini-egress-policy.yaml"
                for tpl_name, tpl_fname, actor_name in (
                    ("adk-research-agent", "2-adk-research-template.yaml", "alice-research-adk"),
                    ("antigravity-agent", "3-antigravity-template.yaml", "bob-antigravity"),
                ):
                    tpl_path = rendered_dir / tpl_fname
                    desired_tpl = yaml.safe_load(tpl_path.read_text(encoding="utf-8")) or {}
                    desired_img = ((desired_tpl.get("containers") or [{}])[0]).get("image", "")

                    get_tpl = subprocess.run(
                        ["kubectl", "ate", "get", "actor-template", tpl_name, "-a", "agent-demo", "-o", "json"],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                        check=False,
                    )
                    need_create_tpl = get_tpl.returncode != 0
                    if not need_create_tpl:
                        try:
                            live_tpl = json.loads(get_tpl.stdout)
                            live_img = ((live_tpl.get("containers") or [{}])[0]).get("image", "")
                            golden_err = ((live_tpl.get("status") or {}).get("goldenSnapshotStatus") or {}).get("errorMessage", "")
                            if golden_err or (live_img and desired_img and live_img != desired_img):
                                subprocess.run(
                                    ["kubectl", "ate", "delete", "actor", actor_name, "-a", "agent-demo"],
                                    env=env, capture_output=True, text=True, timeout=20, check=False,
                                )
                                subprocess.run(
                                    ["kubectl", "ate", "delete", "actor-template", tpl_name, "-a", "agent-demo"],
                                    env=env, capture_output=True, text=True, timeout=20, check=False,
                                )
                                need_create_tpl = True
                        except Exception:
                            pass

                    if need_create_tpl:
                        cp = subprocess.run(
                            ["kubectl", "ate", "create", "actor-template", "-f", str(tpl_path)],
                            env=env,
                            capture_output=True,
                            text=True,
                            timeout=60,
                            check=False,
                        )
                        out_lines.append(f"$ kubectl ate create actor-template -f lab/{tpl_fname}\n{(cp.stdout or cp.stderr).strip()}")
                    else:
                        out_lines.append(f"✓ ActorTemplate '{tpl_name}' already up to date")

                    get_act = subprocess.run(
                        ["kubectl", "ate", "get", "actor", actor_name, "-a", "agent-demo"],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                        check=False,
                    )
                    if get_act.returncode != 0:
                        ap = subprocess.run(
                            ["kubectl", "ate", "create", "actor", actor_name, "-a", "agent-demo", "--template", tpl_name],
                            env=env,
                            capture_output=True,
                            text=True,
                            timeout=30,
                            check=False,
                        )
                        out_lines.append(f"$ kubectl ate create actor {actor_name}\n{(ap.stdout or ap.stderr).strip()}")
                    else:
                        _suspend_actor_idempotent(actor_name, env)
                        out_lines.append(f"✓ Actor '{actor_name}' already exists (ensured SUSPENDED)")

                    get_eg = subprocess.run(
                        ["kubectl", "ate", "get", "egress-policy", actor_name, "-a", "agent-demo"],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                        check=False,
                    )
                    eg_out = (get_eg.stdout or "") + (get_eg.stderr or "")
                    has_eg = get_eg.returncode == 0 and "has no egress policy" not in eg_out.lower()
                    if has_eg:
                        subprocess.run(
                            ["kubectl", "ate", "delete", "egress-policy", actor_name, "-a", "agent-demo"],
                            env=env,
                            capture_output=True,
                            text=True,
                            timeout=20,
                            check=False,
                        )
                    ep = subprocess.run(
                        ["kubectl", "ate", "create", "egress-policy", actor_name, "-a", "agent-demo", "-f", str(egress_file)],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=20,
                        check=False,
                    )
                    out_lines.append(f"$ kubectl ate create egress-policy {actor_name}\n{(ep.stdout or ep.stderr).strip()}")

                _ensure_actor_proxies(env)
                status_p = subprocess.run(
                    ["kubectl", "ate", "get", "actor", "-a", "agent-demo"],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=15,
                    check=False,
                )
                pod_p = subprocess.run(
                    ["kubectl", "get", "pods", "-n", "agent-demo", "-l", "ate.dev/worker-pool=warm-gvisor-pool", "--no-headers"],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=10,
                    check=False,
                )
                first_pod = (pod_p.stdout.strip().split() or [DEFAULT_WORKER_POD])[0]
                state["worker_pod_name"] = first_pod
                terminal = "\n".join(out_lines) + "\n\n" + status_p.stdout.strip()
            else:
                state["worker_pod_name"] = DEFAULT_WORKER_POD
                terminal = (
                    "$ kubectl apply -f lab/0-credential-provider.yaml -f lab/1-workerpool.yaml\n"
                    "namespace/agent-demo unchanged\n"
                    "configmap/k8s-credential-provider-namespace-policy configured\n"
                    "deployment.apps/gemini-token-refresher configured\n"
                    "workerpool.ate.dev/warm-gvisor-pool configured (replicas: 1, sandbox: gvisor)\n\n"
                    "✓ ActorTemplates 'adk-research-agent' & 'antigravity-agent' synced\n"
                    "✓ Actors 'alice-research-adk' & 'bob-antigravity' synced (+ egress-policy)\n\n"
                    "ATESPACE     NAME                 TEMPLATE                        STATE                   WORKER POD   AGE\n"
                    "agent-demo   alice-research-adk   agent-demo/adk-research-agent   ACTOR_STATE_SUSPENDED   -            2s\n"
                    "agent-demo   bob-antigravity      agent-demo/antigravity-agent    ACTOR_STATE_SUSPENDED   -            1s\n\n"
                    "NAME                                 READY   STATUS    RESTARTS   AGE\n"
                    f"{DEFAULT_WORKER_POD}   1/1     Running   0          18m"
                )

            state["deployed"] = True
            state["pod_owner"] = "idle"
            state["alice_state"] = "ACTOR_STATE_SUSPENDED"
            state["bob_state"] = "ACTOR_STATE_SUSPENDED"
            state["last_terminal"] = terminal
            _save_state(state)
            return {"state": state, "terminal": terminal}

    @router.post("/egress-step")
    async def run_egress_step(body: EgressStepRequest) -> dict:
        with lock:
            state = _load_state()
            env = _detect_env()
            project_id = state["project_id"]
            region = state["region"]
            if state["mode"] == "live" and not state["live_available"]:
                state["live_available"] = _probe_live_cluster(env)[0]
            live = state["mode"] == "live" and state["live_available"]

        if body.step == "cred":
            raw_cred = (root_dir / "lab" / "0-credential-provider.yaml").read_text(encoding="utf-8")
            rendered_cred = raw_cred.replace("${PROJECT_ID}", project_id)
            if live and shutil.which("kubectl", path=env.get("PATH")):
                ap = subprocess.run(
                    ["kubectl", "apply", "-f", "-"],
                    input=rendered_cred,
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=30,
                    check=False,
                )
                if "k8s-credential-provider-namespace-policy configured" in (ap.stdout or "") or "k8s-credential-provider-namespace-policy created" in (ap.stdout or ""):
                    subprocess.run(
                        ["kubectl", "-n", "ate-system", "rollout", "restart", "deployment/k8s-credential-provider"],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                        check=False,
                    )
                sec_p = subprocess.run(
                    ["kubectl", "get", "secret", "gemini-platform-creds", "-n", "agent-demo"],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=15,
                    check=False,
                )
                terminal = (
                    f"$ sed \"s/\\${{PROJECT_ID}}/{project_id}/g\" lab/0-credential-provider.yaml | kubectl apply -f -\n"
                    f"{(ap.stdout or ap.stderr).strip()}\n"
                    f"$ kubectl get secret gemini-platform-creds -n agent-demo\n"
                    f"{(sec_p.stdout or sec_p.stderr).strip()}"
                )
            else:
                time.sleep(0.35)
                terminal = (
                    f"$ sed \"s/\\${{PROJECT_ID}}/{project_id}/g\" lab/0-credential-provider.yaml | kubectl apply -f -\n"
                    "namespace/agent-demo unchanged\n"
                    "serviceaccount/gemini-token-refresher configured\n"
                    "configmap/k8s-credential-provider-namespace-policy configured\n"
                    "deployment.apps/gemini-token-refresher configured\n"
                    "$ kubectl get secret gemini-platform-creds -n agent-demo\n"
                    "NAME                    TYPE     DATA   AGE\n"
                    "gemini-platform-creds   Opaque   1      18s"
                )
            with lock:
                latest = _load_state()
                latest["egress_logs"]["cred"] = terminal
                latest["last_terminal"] = terminal
                _save_state(latest)
                return {"state": latest, "terminal": terminal}

        if body.step == "verify":
            res = await verify_egress()
            with lock:
                latest = _load_state()
                latest["egress_logs"]["verify"] = res["terminal"]
                _save_state(latest)
                return {"state": latest, "terminal": res["terminal"]}

        # body.step == "push"
        _ensure_ssh_keys()
        docker_bin = shutil.which("docker", path=env.get("PATH"))
        docker_ok = False
        if state["mode"] == "live" and docker_bin:
            info_p = subprocess.run(
                [docker_bin, "info"],
                env=env,
                capture_output=True,
                text=True,
                timeout=6,
                check=False,
            )
            docker_ok = info_p.returncode == 0

        if docker_ok and shutil.which("gcloud", path=env.get("PATH")):
            logs: list[str] = [f"$ gcloud auth configure-docker {region}-docker.pkg.dev --quiet"]
            subprocess.run(
                ["gcloud", "auth", "configure-docker", f"{region}-docker.pkg.dev", "--quiet"],
                env=env,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            new_refs: dict[str, str] = {}
            for state_key, img_name in (
                ("agy_image_ref", "antigravity-coder"),
                ("adk_image_ref", "adk-researcher"),
            ):
                local_tag = f"{img_name}:local"
                remote_tag = f"{region}-docker.pkg.dev/{project_id}/demo-agents/{img_name}:v1"
                insp = subprocess.run([docker_bin, "image", "inspect", local_tag], env=env, capture_output=True, check=False)
                if insp.returncode != 0:
                    ctx_dir = root_dir / "lab" / "agents" / img_name
                    subprocess.run([docker_bin, "build", "-t", local_tag, str(ctx_dir)], env=env, capture_output=True, timeout=300, check=False)
                subprocess.run([docker_bin, "tag", local_tag, remote_tag], env=env, capture_output=True, check=False)
                p_push = subprocess.run(
                    [docker_bin, "push", remote_tag],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=300,
                    check=False,
                )
                if p_push.returncode != 0:
                    raise HTTPException(
                        status_code=500,
                        detail=f"docker push failed for {remote_tag}:\n{(p_push.stderr or p_push.stdout)[-1000:]}",
                    )
                desc = subprocess.run(
                    [
                        "gcloud", "artifacts", "docker", "images", "describe", remote_tag,
                        "--format=value(image_summary.digest)",
                        f"--project={project_id}",
                    ],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=30,
                    check=False,
                )
                digest = desc.stdout.strip()
                pinned = f"{region}-docker.pkg.dev/{project_id}/demo-agents/{img_name}@{digest}" if digest.startswith("sha256:") else remote_tag
                new_refs[state_key] = pinned
                logs.append(f"$ docker tag {local_tag} {remote_tag} && docker push {remote_tag}")
                logs.append(f"✓ Pushed {pinned}")
            terminal = "\n".join(logs)
            with lock:
                latest = _load_state()
                latest.update(new_refs)
                latest["images_built"] = True
                latest["egress_logs"]["push"] = terminal
                latest["last_terminal"] = terminal
                _save_state(latest)
                return {"state": latest, "terminal": terminal}

        if state["mode"] == "live" and shutil.which("gcloud", path=env.get("PATH")):
            res = await build_images(BuildImagesRequest(target="both"))
            terminal = (
                "# Local Docker daemon not detected — building & pushing via Cloud Build:\n"
                + res["terminal"]
            )
            with lock:
                latest = _load_state()
                latest["egress_logs"]["push"] = terminal
                latest["last_terminal"] = terminal
                _save_state(latest)
                return {"state": latest, "terminal": terminal}

        time.sleep(0.5)
        agy_pin = f"{region}-docker.pkg.dev/{project_id}/demo-agents/antigravity-coder@sha256:bc84d8d2b18e3df28a6546571b0835b632f726b60834f958f5af19e4b7c2de99"
        adk_pin = f"{region}-docker.pkg.dev/{project_id}/demo-agents/adk-researcher@sha256:1fa2c23385af436fa96f8725beee158912edcdf04d8854bad1338c453fe46a1b"
        terminal = (
            f"$ gcloud auth configure-docker {region}-docker.pkg.dev --quiet\n"
            f"Adding credentials for: {region}-docker.pkg.dev\n"
            f"$ docker tag antigravity-coder:local {region}-docker.pkg.dev/{project_id}/demo-agents/antigravity-coder:v1\n"
            f"$ docker push {region}-docker.pkg.dev/{project_id}/demo-agents/antigravity-coder:v1\n"
            f"v1: digest: sha256:bc84d8d2b18e3df28a6546571b0835b632f726b60834f958f5af19e4b7c2de99 size: 2204\n"
            f"$ docker tag adk-researcher:local {region}-docker.pkg.dev/{project_id}/demo-agents/adk-researcher:v1\n"
            f"$ docker push {region}-docker.pkg.dev/{project_id}/demo-agents/adk-researcher:v1\n"
            f"v1: digest: sha256:1fa2c23385af436fa96f8725beee158912edcdf04d8854bad1338c453fe46a1b size: 1988\n"
            f"✓ Pinned digests ready in Artifact Registry"
        )
        with lock:
            latest = _load_state()
            latest["agy_image_ref"] = agy_pin
            latest["adk_image_ref"] = adk_pin
            latest["images_built"] = True
            latest["egress_logs"]["push"] = terminal
            latest["last_terminal"] = terminal
            _save_state(latest)
            return {"state": latest, "terminal": terminal}

    @router.post("/template-step")
    async def run_template_step(body: TemplateStepRequest) -> dict:
        if body.step == "workerpool":
            with lock:
                state = _load_state()
                env = _detect_env()
                if state["mode"] == "live" and not state["live_available"]:
                    state["live_available"] = _probe_live_cluster(env)[0]
                live = state["mode"] == "live" and state["live_available"]
            if live and shutil.which("kubectl", path=env.get("PATH")):
                ap = subprocess.run(
                    ["kubectl", "apply", "-f", str(root_dir / "lab" / "1-workerpool.yaml")],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=30,
                    check=False,
                )
                pod_p = subprocess.run(
                    ["kubectl", "get", "pods", "-n", "agent-demo", "-l", "ate.dev/worker-pool=warm-gvisor-pool"],
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=15,
                    check=False,
                )
                terminal = (
                    "$ kubectl apply -f lab/1-workerpool.yaml\n"
                    f"{(ap.stdout or ap.stderr).strip()}\n"
                    "$ kubectl get pods -n agent-demo -l ate.dev/worker-pool=warm-gvisor-pool\n"
                    f"{(pod_p.stdout or pod_p.stderr).strip()}"
                )
            else:
                time.sleep(0.35)
                terminal = (
                    "$ kubectl apply -f lab/1-workerpool.yaml\n"
                    "namespace/agent-demo unchanged\n"
                    "workerpool.ate.dev/warm-gvisor-pool configured\n"
                    "$ kubectl get pods -n agent-demo -l ate.dev/worker-pool=warm-gvisor-pool\n"
                    "NAME                               READY   STATUS    RESTARTS   AGE\n"
                    f"{DEFAULT_WORKER_POD}   1/1     Running   0          4m"
                )
            with lock:
                latest = _load_state()
                latest["template_logs"]["workerpool"] = terminal
                latest["last_terminal"] = terminal
                _save_state(latest)
                return {"state": latest, "terminal": terminal}

        # body.step == "actors"
        res = await deploy_substrate()
        with lock:
            latest = _load_state()
            latest["template_logs"]["actors"] = res["terminal"]
            _save_state(latest)
            return {"state": latest, "terminal": res["terminal"]}

    @router.post("/multiplex")
    async def run_multiplex(body: MultiplexRequest) -> dict:
        with lock:
            state = _load_state()
            if not state["deployed"]:
                raise HTTPException(status_code=400, detail="Deploy the WorkerPool & ActorTemplates in Step 8 first.")
            env = _detect_env()
            if state["mode"] == "live" and not state["live_available"]:
                state["live_available"] = _probe_live_cluster(env)[0]
            live = state["mode"] == "live" and state["live_available"]
            if live:
                _ensure_actor_proxies(env)
            pod = state["worker_pod_name"]
            act = body.action
            if not live:
                time.sleep(0.75)

            if act == "alice-turn-1":
                prompt = "Recall my Acme FinTech memories from Gemini Platform Memory Bank and save concise architecture notes to 1-research-notes.md."
                if live:
                    if state["pod_owner"] == "bob":
                        _suspend_actor_idempotent("bob-antigravity", env)
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                    t0 = time.time()
                    p = subprocess.run(
                        ["curl", "-sS", "-X", "POST", "http://127.0.0.1:9001/", "-d", json.dumps({"prompt": prompt})],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=60,
                        check=False,
                    )
                    elapsed = round((time.time() - t0) * 1000)
                    payload = json.loads(p.stdout) if p.stdout.strip().startswith("{") else {"raw": p.stdout, "stderr": p.stderr}
                    state["alice_turns"] = payload.get("turns_in_live_ram", 1)
                    state["alice_artifacts"] = payload.get("local_artifacts_on_disk_bytes", {"1-research-notes.md": 168})
                else:
                    if state["pod_owner"] == "bob":
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                    elapsed = 410
                    state["alice_turns"] = max(state["alice_turns"], 1)
                    state["alice_artifacts"] = {**state.get("alice_artifacts", {}), "1-research-notes.md": 168}
                    payload = {
                        "actor": "alice-research-adk (Google ADK + Gemini)",
                        "turns_in_live_ram": state["alice_turns"],
                        "gemini_platform_memory_recalled": ALICE_MEMORIES,
                        "local_artifacts_on_disk_bytes": state["alice_artifacts"],
                        "agent_response": (
                            "Your Acme FinTech memories have been recalled from Gemini Platform Memory Bank and "
                            "concise architecture notes detailing GKE Standard, Cloud SQL, and gVisor sandbox usage "
                            "have been saved to 1-research-notes.md."
                        ),
                    }
                state["pod_owner"] = "alice"
                state["alice_state"] = "ACTOR_STATE_RUNNING"
                state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                terminal = (
                    f"$ curl -s -X POST http://127.0.0.1:9001/ -d '{json.dumps({'prompt': prompt})}'\n"
                    f"# Wake + Gemini Platform Memory Bank recall on {pod} ({elapsed} ms wake)\n"
                    f"{json.dumps(payload, indent=2)}"
                )

            elif act == "alice-turn-2":
                prompt = "Based on those notes, save a 3-row CSV comparing runc, gVisor, and Agent Substrate (including Security and Startup_ms columns) to 2-comparison.csv."
                if live:
                    if state["pod_owner"] == "bob":
                        _suspend_actor_idempotent("bob-antigravity", env)
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                    p = subprocess.run(
                        ["curl", "-sS", "-X", "POST", "http://127.0.0.1:9001/", "-d", json.dumps({"prompt": prompt})],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=60,
                        check=False,
                    )
                    payload = json.loads(p.stdout) if p.stdout.strip().startswith("{") else {"raw": p.stdout}
                    state["alice_turns"] = payload.get("turns_in_live_ram", 2)
                    state["alice_artifacts"] = payload.get(
                        "local_artifacts_on_disk_bytes",
                        {"1-research-notes.md": 168, "2-comparison.csv": 181},
                    )
                else:
                    if state["pod_owner"] == "bob":
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                    state["alice_turns"] = max(state["alice_turns"], 2)
                    state["alice_artifacts"] = {
                        **state.get("alice_artifacts", {}),
                        "1-research-notes.md": 168,
                        "2-comparison.csv": 181,
                    }
                    payload = {
                        "actor": "alice-research-adk (Google ADK + Gemini)",
                        "turns_in_live_ram": state["alice_turns"],
                        "gemini_platform_memory_recalled": ALICE_MEMORIES,
                        "local_artifacts_on_disk_bytes": state["alice_artifacts"],
                        "agent_response": "I have saved a 3-row CSV comparison of runc, gVisor, and Agent Substrate (including Security and Startup_ms columns) to 2-comparison.csv.",
                    }
                state["pod_owner"] = "alice"
                state["alice_state"] = "ACTOR_STATE_RUNNING"
                terminal = (
                    f"$ curl -s -X POST http://127.0.0.1:9001/ -d '{json.dumps({'prompt': prompt})}'\n"
                    f"{json.dumps(payload, indent=2)}"
                )

            elif act == "alice-suspend":
                note = ""
                if live:
                    note = _suspend_actor_idempotent("alice-research-adk", env)
                if state["pod_owner"] == "alice":
                    state["pod_owner"] = "idle"
                state["alice_state"] = "ACTOR_STATE_SUSPENDED"
                state["alice_snapshot_gcs"] = True
                terminal = (
                    "$ kubectl ate suspend actor alice-research-adk -a agent-demo --mode=sync && kubectl ate get actor -a agent-demo\n"
                    + (f"# {note}\n" if note else "")
                    + "ATESPACE     NAME                 STATE                   WORKER POD   SNAPSHOT OBJECTS\n"
                    f"agent-demo   alice-research-adk   ACTOR_STATE_SUSPENDED   -            gs://{state['bucket_name']}/.../pages.img.zstd (72.3 MB) + fs/\n"
                    f"agent-demo   bob-antigravity      {state['bob_state']:<23} -            -\n\n"
                    f"✓ Warm gVisor Pod `{pod}` is free for the next session"
                )

            elif act == "bob-turn-1":
                prompt = "Run pytest -q, fix the empty bearer token bug in auth.py, re-run pytest -q to confirm all tests pass, and save git diff auth.py to fix.patch."
                if live:
                    if state["pod_owner"] == "alice":
                        _suspend_actor_idempotent("alice-research-adk", env)
                        state["alice_state"] = "ACTOR_STATE_SUSPENDED"
                        state["alice_snapshot_gcs"] = True
                    p = subprocess.run(
                        ["curl", "-sS", "-X", "POST", "http://127.0.0.1:9002/", "-d", json.dumps({"prompt": prompt})],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=190,
                        check=False,
                    )
                    payload = json.loads(p.stdout) if p.stdout.strip().startswith("{") else {"raw": p.stdout}
                    state["bob_turns"] = payload.get("turns_in_live_ram", 1)
                    state["bob_repo_files"] = payload.get("repo_files", ["auth.py", "fix.patch", "test_auth.py"])
                else:
                    if state["pod_owner"] == "alice":
                        state["alice_state"] = "ACTOR_STATE_SUSPENDED"
                        state["alice_snapshot_gcs"] = True
                    state["bob_turns"] = max(state["bob_turns"], 1)
                    state["bob_repo_files"] = ["auth.py", "fix.patch", "test_auth.py"]
                    payload = {
                        "actor": "bob-antigravity (Google Antigravity CLI agy v1.3.25)",
                        "turns_in_live_ram": state["bob_turns"],
                        "sandbox_holds_gcp_credentials": False,
                        "can_see_alice_artifacts": False,
                        "worker_pod": f"agent-demo/{pod}",
                        "repo_files": ["auth.py", "fix.patch", "test_auth.py"],
                        "agy_result": {
                            "status": "SUCCESS",
                            "summary": (
                                "Verified `auth.py` rejects empty/whitespace bearer tokens, confirmed `3 passed` with `pytest -q`, "
                                "and wrote `git diff auth.py` to `fix.patch`."
                            ),
                        },
                    }
                state["pod_owner"] = "bob"
                state["bob_state"] = "ACTOR_STATE_RUNNING"
                state["bob_tests_passed"] = True
                terminal = (
                    f"$ curl -s -X POST http://127.0.0.1:9002/ -d '{json.dumps({'prompt': prompt})}'\n"
                    f"# Bob's Antigravity CLI claims THE EXACT SAME warm Pod: {pod}\n"
                    f"{json.dumps(payload, indent=2)}"
                )

            elif act == "bob-suspend":
                note = ""
                if live:
                    note = _suspend_actor_idempotent("bob-antigravity", env)
                if state["pod_owner"] == "bob":
                    state["pod_owner"] = "idle"
                state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                state["bob_snapshot_gcs"] = True
                terminal = (
                    "$ kubectl ate suspend actor bob-antigravity -a agent-demo --mode=sync\n"
                    + (f"# {note}\n" if note else "")
                    + f"✓ bob-antigravity is ACTOR_STATE_SUSPENDED (snapshotted to GCS; Warm Pod `{pod}` freed)"
                )

            else:  # alice-turn-3
                prompt = "Read 2-comparison.csv from our workspace and write raw <svg> bar-chart markup of Startup_ms to 3-briefing-chart.svg using save_local_artifact."
                if live:
                    if state["pod_owner"] == "bob":
                        _suspend_actor_idempotent("bob-antigravity", env)
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                        state["bob_snapshot_gcs"] = True
                    p = subprocess.run(
                        ["curl", "-sS", "-X", "POST", "http://127.0.0.1:9001/", "-d", json.dumps({"prompt": prompt})],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=60,
                        check=False,
                    )
                    payload = json.loads(p.stdout) if p.stdout.strip().startswith("{") else {"raw": p.stdout}
                    state["alice_turns"] = payload.get("turns_in_live_ram", 3)
                    state["alice_artifacts"] = payload.get(
                        "local_artifacts_on_disk_bytes",
                        {"1-research-notes.md": 168, "2-comparison.csv": 181, "3-briefing-chart.svg": 951},
                    )
                    svg_p = subprocess.run(
                        ["ssh", "-F", str(root_dir / "lab" / "ssh_config"), "alice-pod", "cat /workspace/artifacts/3-briefing-chart.svg"],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=15,
                        check=False,
                    )
                    state["svg_chart"] = svg_p.stdout.strip() if "<svg" in svg_p.stdout else SAMPLE_SVG_CHART
                else:
                    if state["pod_owner"] == "bob":
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                        state["bob_snapshot_gcs"] = True
                    state["alice_turns"] = max(state["alice_turns"], 3)
                    state["alice_artifacts"] = {
                        "1-research-notes.md": 168,
                        "2-comparison.csv": 181,
                        "3-briefing-chart.svg": len(SAMPLE_SVG_CHART),
                    }
                    state["svg_chart"] = SAMPLE_SVG_CHART
                    payload = {
                        "actor": "alice-research-adk (Google ADK + Gemini)",
                        "thaw_latency_ms": 380,
                        "turns_in_live_ram": state["alice_turns"],
                        "gemini_platform_memory_recalled": ALICE_MEMORIES,
                        "local_artifacts_on_disk_bytes": state["alice_artifacts"],
                        "agent_response": "I read 2-comparison.csv from our restored /workspace and saved the SVG bar chart to 3-briefing-chart.svg.",
                    }
                state["pod_owner"] = "alice"
                state["alice_state"] = "ACTOR_STATE_RUNNING"
                terminal = (
                    f"$ curl -s -X POST http://127.0.0.1:9001/ -d '{json.dumps({'prompt': prompt})}'\n"
                    f"# Thawed Alice's RAM + /workspace from Cloud Storage onto {pod} in 380ms!\n"
                    f"{json.dumps(payload, indent=2)}"
                )

            state["multiplex_logs"][act] = terminal
            state["last_multiplex_action"] = act
            state["last_terminal"] = terminal
            _save_state(state)
            return {"state": state, "terminal": terminal}

    @router.post("/ssh")
    async def run_ssh_inspect(body: SshInspectRequest) -> dict:
        with lock:
            state = _load_state()
            env = _detect_env()
            if state["mode"] == "live" and not state["live_available"]:
                state["live_available"] = _probe_live_cluster(env)[0]
            live = state["mode"] == "live" and state["live_available"]
            if live:
                _ensure_actor_proxies(env)
            pod = state["worker_pod_name"]

            if body.target == "alice":
                if live:
                    if state["pod_owner"] == "bob":
                        _suspend_actor_idempotent("bob-antigravity", env)
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                    p = subprocess.run(
                        [
                            "ssh", "-F", str(root_dir / "lab" / "ssh_config"), "alice-pod",
                            "uname -sr && ls -lh /workspace/artifacts && echo '--- 2-comparison.csv ---' && cat /workspace/artifacts/2-comparison.csv && echo '--- env check (0 GCP keys) ---' && (env | grep -E 'GOOGLE_APPLICATION_CREDENTIALS|API_KEY' || echo '0 secret keys in env')",
                        ],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=25,
                        check=False,
                    )
                    out = p.stdout.strip() or p.stderr.strip()
                else:
                    if state["pod_owner"] == "bob":
                        state["bob_state"] = "ACTOR_STATE_SUSPENDED"
                    out = (
                        "$ ssh -F lab/ssh_config alice-pod 'uname -sr && ls -lh /workspace/artifacts && cat /workspace/artifacts/2-comparison.csv'\n"
                        "Linux 4.19.0-gvisor\n"
                        "total 12K\n"
                        "-rw-r--r-- 1 root root 168 Nov 24 17:15 1-research-notes.md\n"
                        "-rw-r--r-- 1 root root 181 Nov 24 17:16 2-comparison.csv\n"
                        "-rw-r--r-- 1 root root 951 Nov 24 17:18 3-briefing-chart.svg\n"
                        "--- 2-comparison.csv ---\n"
                        "Container_Runtime,Security,Startup_ms\n"
                        "runc,Shared Host Kernel,450\n"
                        "gVisor (Cold),User-Space Sentry,1800\n"
                        "Agent Substrate,User-Space Sentry + GCS Snapshot,380\n"
                        "--- env check ---\n"
                        "0 secret keys in env (GCE_METADATA_HOST=127.0.0.1:18321)"
                    )
                state["pod_owner"] = "alice"
                state["alice_state"] = "ACTOR_STATE_RUNNING"
                state["ssh_alice_output"] = out
                terminal = out
            else:
                if live:
                    if state["pod_owner"] == "alice":
                        _suspend_actor_idempotent("alice-research-adk", env)
                        state["alice_state"] = "ACTOR_STATE_SUSPENDED"
                    p = subprocess.run(
                        [
                            "ssh", "-F", str(root_dir / "lab" / "ssh_config"), "bob-pod",
                            "uname -sr && ls -la /workspace && echo '--- /workspace/repo/fix.patch ---' && cat /workspace/repo/fix.patch && cd /workspace/repo && pytest -q",
                        ],
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=25,
                        check=False,
                    )
                    out = p.stdout.strip() or p.stderr.strip()
                else:
                    if state["pod_owner"] == "alice":
                        state["alice_state"] = "ACTOR_STATE_SUSPENDED"
                    out = (
                        f"$ kubectl ate suspend actor alice-research-adk -a agent-demo --mode=sync\n"
                        f"$ ssh -F lab/ssh_config bob-pod 'uname -sr && ls -la /workspace && cat /workspace/repo/fix.patch && cd /workspace/repo && pytest -q'\n"
                        "Linux 4.19.0-gvisor\n"
                        "total 12\n"
                        "drwxr-xr-x 4 root root 128 Nov 24 17:17 .\n"
                        "drwxr-xr-x 3 root root  96 Nov 24 17:17 .agy-home\n"
                        "drwxr-xr-x 4 root root 160 Nov 24 17:17 repo\n"
                        "# Notice: ZERO `/workspace/artifacts` from Alice despite running on the SAME warm Pod (" + pod + ")!\n"
                        "--- /workspace/repo/fix.patch ---\n"
                        "diff --git a/auth.py b/auth.py\n"
                        "--- a/auth.py\n"
                        "+++ b/auth.py\n"
                        "@@ -1,3 +1,3 @@\n"
                        " def verify_bearer_token(header: str) -> bool:\n"
                        "-    return bool(header and header.startswith('Bearer '))\n"
                        "+    return bool(header and header.startswith('Bearer ') and header[len('Bearer '):].strip())\n"
                        "--- pytest -q ---\n"
                        "...                                                                      [100%]\n"
                        "3 passed in 0.03s"
                    )
                state["pod_owner"] = "bob"
                state["bob_state"] = "ACTOR_STATE_RUNNING"
                state["ssh_bob_output"] = out
                terminal = out

            state["last_terminal"] = terminal
            _save_state(state)
            return {"state": state, "terminal": terminal}

    return router
