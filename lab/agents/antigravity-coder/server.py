import http.server
import json
import os
import subprocess
import threading

import ws_sshd

PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT", "my-gcp-project")
PROJECT_NUM = os.environ.get("GOOGLE_CLOUD_PROJECT_NUMBER", "123456789012")
LOCATION = os.environ.get("GOOGLE_CLOUD_LOCATION", "global")
AGY_MODEL = os.environ.get("AGY_MODEL", "gemini-3.8-flash-medium")
TRUST_BUNDLE = "/run/ate/egress-trust-bundle/trust-bundle.pem"
META_ADDR = ("127.0.0.1", 18321)

REPO_DIR = "/workspace/repo"
AGY_HOME = "/workspace/.agy-home"

AGY_VERSION = subprocess.run(
    ["/usr/local/bin/agy", "--version"],
    stdin=subprocess.DEVNULL,
    capture_output=True,
    text=True,
    check=False,
).stdout.strip()


# Zero-Secrets Local GCE Metadata Stub:
# Returns a dummy placeholder token to `agy` (AGY_ADC_AUTH=true) so the gVisor
# sandbox NEVER holds a GCP credential; atenet-egress injects a fresh
# GKE Workload Identity Bearer token outside the sandbox!
class PlaceholderMetadataHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_response(200)
        self.send_header("Metadata-Flavor", "Google")
        if "token" in self.path:
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({
                "access_token": "placeholder-injected-by-atenet-egress",
                "expires_in": 86400,
                "token_type": "Bearer",
            }).encode())
        elif "numeric-project-id" in self.path:
            self.end_headers()
            self.wfile.write(PROJECT_NUM.encode())
        elif "project-id" in self.path:
            self.end_headers()
            self.wfile.write(PROJECT_ID.encode())
        else:
            self.end_headers()
            self.wfile.write(f"zero-secrets@{PROJECT_ID}.iam.gserviceaccount.com".encode())


def start_metadata_stub():
    srv = http.server.ThreadingHTTPServer(META_ADDR, PlaceholderMetadataHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()


def ensure_workspace_initialized():
    settings_dir = os.path.join(AGY_HOME, ".gemini", "antigravity-cli")
    os.makedirs(settings_dir, exist_ok=True)
    settings_path = os.path.join(settings_dir, "settings.json")
    if not os.path.exists(settings_path):
        with open(settings_path, "w") as f:
            json.dump({
                "agentMode": "accept-edits",
                "artifactReviewMode": "always-proceed",
                "fileAccessPolicy": "allow",
                "internetAccessPolicy": "allow",
                "nonWorkspaceFileAccess": "allow",
                "permissions": {
                    "allow": [
                        "command(*)",
                        "execute_url(*)",
                        "mcp(*)",
                        "read_file(*)",
                        "read_url(*)",
                        "write_file(*)",
                    ]
                },
                "toolExecutionPolicy": "always-proceed",
                "trustedWorkspaces": [REPO_DIR],
            }, f, indent=2)
        os.chmod(settings_path, 0o600)

    os.makedirs(REPO_DIR, exist_ok=True)
    if os.path.exists(os.path.join(REPO_DIR, "auth.py")):
        return
    with open(os.path.join(REPO_DIR, "auth.py"), "w") as f:
        f.write(
            "def verify_bearer_token(header: str) -> bool:\n"
            "    # BUG: accepts 'Bearer ' with an empty or whitespace-only token!\n"
            "    return bool(header and header.startswith('Bearer '))\n"
        )
    with open(os.path.join(REPO_DIR, "test_auth.py"), "w") as f:
        f.write(
            "from auth import verify_bearer_token\n\n"
            "def test_valid_bearer():\n"
            "    assert verify_bearer_token('Bearer secret123') is True\n\n"
            "def test_missing_prefix():\n"
            "    assert verify_bearer_token('Basic abc') is False\n\n"
            "def test_empty_bearer_rejected():\n"
            "    assert verify_bearer_token('Bearer ') is False\n"
            "    assert verify_bearer_token('Bearer    ') is False\n"
        )
    subprocess.run(["git", "init", "-q"], cwd=REPO_DIR, check=False)
    subprocess.run(["git", "config", "user.email", "bob@demo.local"], cwd=REPO_DIR, check=False)
    subprocess.run(["git", "config", "user.name", "Bob"], cwd=REPO_DIR, check=False)
    subprocess.run(["git", "add", "."], cwd=REPO_DIR, check=False)
    subprocess.run(["git", "commit", "-q", "-m", "Initial buggy auth module"], cwd=REPO_DIR, check=False)


USE_ZERO_SECRETS_STUB = os.path.exists(TRUST_BUNDLE)
if USE_ZERO_SECRETS_STUB:
    start_metadata_stub()
ws_sshd.ensure_sshd_running()
ensure_workspace_initialized()

ram_state = {
    "turns_in_live_ram": 0,
    "conversation_id": None,
}
AGY_LOCK = threading.Lock()


def invoke_agy(prompt: str) -> dict:
    cmd = [
        "/usr/local/bin/agy",
        "--dangerously-skip-permissions",
        "--mode=accept-edits",
        "--output-format", "json",
    ]
    if AGY_MODEL:
        cmd += ["--model", AGY_MODEL]
    if ram_state["conversation_id"]:
        cmd += ["--conversation", ram_state["conversation_id"]]
    cmd += ["-p", prompt]

    env = os.environ.copy()
    env.update({
        "HOME": AGY_HOME,
        "AGY_ADC_AUTH": "true",
        "GOOGLE_CLOUD_PROJECT": PROJECT_ID,
        "GOOGLE_CLOUD_QUOTA_PROJECT": PROJECT_ID,
        "GOOGLE_CLOUD_LOCATION": LOCATION,
    })
    if USE_ZERO_SECRETS_STUB:
        env["GCE_METADATA_HOST"] = f"{META_ADDR[0]}:{META_ADDR[1]}"
        env["SSL_CERT_FILE"] = TRUST_BUNDLE

    try:
        proc = subprocess.run(
            cmd,
            cwd=REPO_DIR,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            env=env,
            timeout=210,
        )
    except subprocess.TimeoutExpired:
        return {
            "status": "TIMEOUT",
            "error": "agy timed out after 210s waiting for model/tool response; please retry.",
        }
    stdout = proc.stdout.strip()
    for line in reversed(stdout.splitlines()):
        line = line.strip()
        if line.startswith("{") and line.endswith("}"):
            parsed = json.loads(line)
            if parsed.get("conversation_id"):
                ram_state["conversation_id"] = parsed["conversation_id"]
            return parsed
    return {
        "status": "ERROR" if proc.returncode != 0 else "OK",
        "exit_code": proc.returncode,
        "stdout": stdout,
        "stderr": proc.stderr.strip()[-1000:],
    }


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
        ensure_workspace_initialized()
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode() if length > 0 else "{}"
        payload = json.loads(raw) if raw.strip() else {}
        prompt = payload.get(
            "prompt",
            "Run pytest -q, fix the empty bearer token bug in auth.py, re-run pytest -q to confirm all tests pass, and save git diff auth.py to fix.patch.",
        )
        with AGY_LOCK:
            ram_state["turns_in_live_ram"] += 1
            result = invoke_agy(prompt)
        self._reply(result)

    def _reply(self, agy_result):
        ensure_workspace_initialized()
        repo_files = sorted(f for f in os.listdir(REPO_DIR) if not f.startswith("."))
        body = json.dumps({
            "actor": f"bob-antigravity (Google Antigravity CLI agy v{AGY_VERSION})",
            "agy_conversation_id": ram_state["conversation_id"],
            "turns_in_live_ram": ram_state["turns_in_live_ram"],
            "sandbox_holds_gcp_credentials": not USE_ZERO_SECRETS_STUB,
            "can_see_alice_artifacts": os.path.exists("/workspace/artifacts"),
            "repo_files": repo_files,
            "agy_result": agy_result,
        }, indent=2) + "\n"
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body.encode())


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "80"))
    http.server.ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
