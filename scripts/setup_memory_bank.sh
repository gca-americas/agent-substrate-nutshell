#!/usr/bin/env bash
# Idempotent Demo IAM & Gemini Platform Memory Bank setup:
# 1. Configures demo-gemini-sa Workload Identity, Artifact Registry, & SSH keys.
# 2. Creates atespace 'agent-demo' & applies lab/0-credential-provider.yaml.
# 3. Creates (or reuses) 'substrate-demo-memory-bank' in us-central1 and seeds Alice's 3 facts.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

PROJECT_FILE="$HOME/project_id.txt"
FILE_PROJECT=""
[ -f "$PROJECT_FILE" ] && FILE_PROJECT="$(tr -d '[:space:]' < "$PROJECT_FILE" || true)"
export PROJECT_ID="${PROJECT_ID:-${GCP_PROJECT_ID:-${GOOGLE_CLOUD_PROJECT:-${FILE_PROJECT:-$(gcloud config get-value project 2>/dev/null)}}}}"
export GCE_REGION="${GCE_REGION:-us-west1}"
export MB_LOCATION="${MB_LOCATION:-us-central1}"
export DISPLAY_NAME="substrate-demo-memory-bank"
if [ -z "${KUBECONFIG:-}" ] && [ -f "$ROOT_DIR/lab/.kubeconfig" ]; then
  export KUBECONFIG="$ROOT_DIR/lab/.kubeconfig"
fi
export PATH="$(go env GOPATH 2>/dev/null || echo "$HOME/go")/bin:$PATH"

echo "[STAGE:0] Configuring demo-gemini-sa Workload Identity & Artifact Registry..."
gcloud services enable \
  aiplatform.googleapis.com \
  cloudaicompanion.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  --project="${PROJECT_ID}"

SA_EMAIL="demo-gemini-sa@${PROJECT_ID}.iam.gserviceaccount.com"
if ! gcloud iam service-accounts describe "${SA_EMAIL}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud iam service-accounts create demo-gemini-sa --display-name="Gemini Platform Egress SA" --project="${PROJECT_ID}"
  # Wait briefly for IAM service account eventual consistency before binding roles
  sleep 5
fi

for ROLE in roles/aiplatform.user roles/cloudaicompanion.user roles/serviceusage.serviceUsageConsumer; do
  for ATTEMPT in 1 2 3 4 5; do
    if gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
      --member="serviceAccount:${SA_EMAIL}" --role="${ROLE}" --condition=None --quiet >/dev/null 2>&1; then
      break
    fi
    sleep 3
  done
done
gcloud iam service-accounts add-iam-policy-binding "${SA_EMAIL}" \
  --member="serviceAccount:${PROJECT_ID}.svc.id.goog[agent-demo/gemini-token-refresher]" \
  --role="roles/iam.workloadIdentityUser" --project="${PROJECT_ID}" --quiet >/dev/null

gcloud artifacts repositories describe demo-agents --location="${GCE_REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1 || \
  gcloud artifacts repositories create demo-agents --repository-format=docker --location="${GCE_REGION}" --project="${PROJECT_ID}"

NODE_GSA="ate-gke-node@${PROJECT_ID}.iam.gserviceaccount.com"
if gcloud iam service-accounts describe "${NODE_GSA}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud artifacts repositories add-iam-policy-binding demo-agents \
    --location="${GCE_REGION}" \
    --project="${PROJECT_ID}" \
    --member="serviceAccount:${NODE_GSA}" \
    --role="roles/artifactregistry.reader" --quiet >/dev/null
fi
PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)' 2>/dev/null || true)"
if [ -n "${PROJECT_NUMBER}" ]; then
  gcloud artifacts repositories add-iam-policy-binding demo-agents \
    --location="${GCE_REGION}" \
    --project="${PROJECT_ID}" \
    --member="principal://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${PROJECT_ID}.svc.id.goog/subject/ns/ate-system/sa/atelet" \
    --role="roles/artifactregistry.reader" --quiet >/dev/null
fi

mkdir -p "$ROOT_DIR/lab/.ssh" && chmod 700 "$ROOT_DIR/lab/.ssh"
[ -f "$ROOT_DIR/lab/.ssh/id_ed25519" ] || \
  ssh-keygen -t ed25519 -f "$ROOT_DIR/lab/.ssh/id_ed25519" -N "" -C "substrate-workshop" >/dev/null
cp "$ROOT_DIR/lab/.ssh/id_ed25519.pub" "$ROOT_DIR/lab/agents/adk-researcher/authorized_keys"
cp "$ROOT_DIR/lab/.ssh/id_ed25519.pub" "$ROOT_DIR/lab/agents/antigravity-coder/authorized_keys"

echo "[STAGE:1] Creating atespace 'agent-demo' & applying 0-credential-provider.yaml..."
if command -v kubectl-ate >/dev/null 2>&1; then
  kubectl ate get atespace agent-demo >/dev/null 2>&1 || kubectl ate create atespace agent-demo
fi
if command -v kubectl >/dev/null 2>&1 && kubectl get ns ate-system >/dev/null 2>&1; then
  sed "s/\${PROJECT_ID}/${PROJECT_ID}/g" "$ROOT_DIR/lab/0-credential-provider.yaml" | kubectl apply -f - >/dev/null
  kubectl -n ate-system rollout restart deployment/k8s-credential-provider >/dev/null 2>&1 || true
fi

python3 -u - "$ROOT_DIR" "$PROJECT_ID" "$MB_LOCATION" "$DISPLAY_NAME" <<'PY'
import json, subprocess, sys, time, urllib.request
from pathlib import Path

root_dir = Path(sys.argv[1])
project_id, location, display_name = sys.argv[2], sys.argv[3], sys.argv[4]
base_url = f"https://{location}-aiplatform.googleapis.com/v1beta1"

try:
    token = subprocess.check_output(
        ["gcloud", "auth", "application-default", "print-access-token"],
        text=True,
        stderr=subprocess.DEVNULL,
    ).strip()
except Exception:
    token = ""
if not token:
    token = subprocess.check_output(
        ["gcloud", "auth", "print-access-token"],
        text=True,
    ).strip()
proj_num = subprocess.check_output(
    ["gcloud", "projects", "describe", project_id, "--format=value(projectNumber)"], text=True
).strip()

def api_call(method: str, url: str, body: dict | None = None) -> dict:
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "x-goog-user-project": project_id,
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read().decode()
        return json.loads(raw) if raw.strip() else {}

print(f"[STAGE:2] Creating or reusing Memory Bank '{display_name}' ({location})...", flush=True)
parent = f"{base_url}/projects/{project_id}/locations/{location}/reasoningEngines"
engines = api_call("GET", parent).get("reasoningEngines", [])
engine_name = next((e["name"] for e in engines if e.get("displayName") == display_name), None)

if engine_name:
    print(f"✓ Reusing existing Memory Bank: {engine_name}", flush=True)
else:
    op = api_call("POST", parent, {"displayName": display_name})
    op_url = f"{base_url}/{op['name']}"
    while not op.get("done"):
        time.sleep(5)
        op = api_call("GET", op_url)
    engine_name = op["response"]["name"]
    print(f"✓ Created Memory Bank: {engine_name}", flush=True)

engine_id = engine_name.rstrip("/").split("/")[-1]

print("[STAGE:3] Seeding Alice's 3 Acme FinTech memories (user_id='alice')...", flush=True)
desired_facts = [
    "Alice prefers concise executive briefings paired with a CSV comparison matrix and an SVG bar chart.",
    "In last month's architecture review, Acme FinTech prioritized zero-trust gVisor sandboxes for untrusted Python agents.",
    "Client Acme FinTech runs GKE Standard with Cloud SQL in production.",
]
existing = api_call(
    "POST", f"{base_url}/{engine_name}/memories:retrieve", {"scope": {"user_id": "alice"}}
).get("retrievedMemories", [])
existing_facts = {m.get("memory", {}).get("fact", "") for m in existing}

inserted = 0
for fact in desired_facts:
    if fact not in existing_facts:
        op = api_call("POST", f"{base_url}/{engine_name}/memories", {
            "fact": fact,
            "scope": {"user_id": "alice"},
        })
        if op.get("name") and not op.get("done"):
            op_url = f"{base_url}/{op['name']}"
            while not op.get("done"):
                time.sleep(2)
                op = api_call("GET", op_url)
        inserted += 1

console_url = f"https://console.cloud.google.com/agent-platform/memory-bank?project={project_id}"
print(f"✅ Memory Bank '{engine_id}' has all {len(desired_facts)} facts for user_id=alice ({inserted} newly added)", flush=True)
print(f"🔗 Cloud Console: {console_url}", flush=True)

runs_dir = root_dir / "runs"
runs_dir.mkdir(parents=True, exist_ok=True)
(runs_dir / "gcp_env.json").write_text(
    json.dumps(
        {
            "project_id": project_id,
            "project_number": proj_num,
            "agent_engine_id": engine_id,
            "memory_bank_console_url": console_url,
        },
        indent=2,
    )
    + "\n"
)
PY
