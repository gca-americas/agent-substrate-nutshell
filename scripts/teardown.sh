#!/usr/bin/env bash
# Agent Substrate in a nutshell — tear down cloud resources created during the workshop.
#
# Deletes:
#   • GKE cluster 'substrate-demo' (us-west1-c)
#   • Cloud Storage snapshot bucket 'gs://snapshot-substrate-demo-<PROJECT_ID>'
#   • Artifact Registry Docker repo 'demo-agents' (us-west1)
#   • IAM service account 'demo-gemini-sa@<PROJECT_ID>.iam.gserviceaccount.com'
#   • Gemini Platform Memory Bank 'substrate-demo-memory-bank' (us-central1)
#   • Local background workbench servers and kubectl-ate proxies
#
# Safe to re-run: skips resources that have already been deleted.
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

PROJECT_FILE="$HOME/project_id.txt"
PROJECT_ID="${PROJECT_ID:-${GCP_PROJECT_ID:-${GOOGLE_CLOUD_PROJECT:-}}}"
if [ -z "$PROJECT_ID" ] && [ -f "$PROJECT_FILE" ]; then
    PROJECT_ID="$(tr -d '[:space:]' < "$PROJECT_FILE" || true)"
fi
if [ -z "$PROJECT_ID" ] && command -v gcloud >/dev/null 2>&1; then
    PROJECT_ID="$(gcloud config get-value project 2>/dev/null || true)"
    [ "$PROJECT_ID" = "(unset)" ] && PROJECT_ID=""
fi

GCE_REGION="${GCE_REGION:-us-west1}"
CLUSTER_LOCATION="${CLUSTER_LOCATION:-us-west1-c}"
CLUSTER_NAME="${CLUSTER_NAME:-substrate-demo}"
MB_LOCATION="${MB_LOCATION:-us-central1}"
DISPLAY_NAME="substrate-demo-memory-bank"

say()  { printf '\n\033[1m%s\033[0m\n' "$1"; }
tick() { printf '  ✓ %s\n' "$1"; }
info() { printf '  · %s\n' "$1"; }

say "Agent Substrate in a nutshell · cleanup"

# 1. Stop local workbench servers & local Docker containers / actor proxies
info "Stopping local workbench servers and demo containers..."
"$SCRIPT_DIR/stop.sh" >/dev/null 2>&1 || true
pkill -f "kubectl-ate proxy" >/dev/null 2>&1 || true
if command -v docker >/dev/null 2>&1; then
    docker rm -f bob-local alice-local >/dev/null 2>&1 || true
fi
tick "local processes stopped"

if [ -z "$PROJECT_ID" ] || ! command -v gcloud >/dev/null 2>&1; then
    info "No Google Cloud project configured — skipped cloud resource deletion."
    exit 0
fi

BUCKET_NAME="${BUCKET_NAME:-snapshot-${CLUSTER_NAME}-${PROJECT_ID}}"
SA_EMAIL="demo-gemini-sa@${PROJECT_ID}.iam.gserviceaccount.com"

info "Target project: $PROJECT_ID"

# 2. Delete GKE cluster
if gcloud container clusters describe "$CLUSTER_NAME" \
        --location="$CLUSTER_LOCATION" --project="$PROJECT_ID" >/dev/null 2>&1; then
    info "Deleting GKE cluster '$CLUSTER_NAME' ($CLUSTER_LOCATION)..."
    gcloud container clusters delete "$CLUSTER_NAME" \
        --location="$CLUSTER_LOCATION" --project="$PROJECT_ID" --quiet
    tick "deleted GKE cluster '$CLUSTER_NAME'"
else
    info "GKE cluster '$CLUSTER_NAME' not found (already deleted)"
fi

# 3. Delete GCS snapshot bucket
if gcloud storage buckets describe "gs://${BUCKET_NAME}" --project="$PROJECT_ID" >/dev/null 2>&1; then
    info "Deleting snapshot bucket gs://${BUCKET_NAME}..."
    gcloud storage rm -r "gs://${BUCKET_NAME}" --project="$PROJECT_ID" --quiet
    tick "deleted gs://${BUCKET_NAME}"
else
    info "Snapshot bucket gs://${BUCKET_NAME} not found (already deleted)"
fi

# 4. Delete Artifact Registry repo
if gcloud artifacts repositories describe demo-agents \
        --location="$GCE_REGION" --project="$PROJECT_ID" >/dev/null 2>&1; then
    info "Deleting Artifact Registry repo 'demo-agents' ($GCE_REGION)..."
    gcloud artifacts repositories delete demo-agents \
        --location="$GCE_REGION" --project="$PROJECT_ID" --quiet
    tick "deleted Artifact Registry repo 'demo-agents'"
else
    info "Artifact Registry repo 'demo-agents' not found (already deleted)"
fi

# 5. Delete IAM service account
if gcloud iam service-accounts describe "$SA_EMAIL" --project="$PROJECT_ID" >/dev/null 2>&1; then
    info "Deleting service account $SA_EMAIL..."
    gcloud iam service-accounts delete "$SA_EMAIL" --project="$PROJECT_ID" --quiet
    tick "deleted $SA_EMAIL"
else
    info "Service account $SA_EMAIL not found (already deleted)"
fi

# 6. Delete Gemini Platform Memory Bank ReasoningEngine (if present)
python3 - "$PROJECT_ID" "$MB_LOCATION" "$DISPLAY_NAME" <<'PY' || true
import json, subprocess, sys, urllib.request

project_id, location, display_name = sys.argv[1], sys.argv[2], sys.argv[3]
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
        stderr=subprocess.DEVNULL,
    ).strip()
headers = {"Authorization": f"Bearer {token}", "x-goog-user-project": project_id}
parent = f"{base_url}/projects/{project_id}/locations/{location}/reasoningEngines"
req = urllib.request.Request(parent, headers=headers)
with urllib.request.urlopen(req, timeout=20) as resp:
    engines = json.loads(resp.read().decode()).get("reasoningEngines", [])
for eng in engines:
    if eng.get("displayName") == display_name:
        del_req = urllib.request.Request(f"{base_url}/{eng['name']}?force=true", method="DELETE", headers=headers)
        with urllib.request.urlopen(del_req, timeout=20):
            print(f"  ✓ deleted Memory Bank {eng['name']}")
PY

# 7. Clean local kubeconfig & ephemeral SSH keys
rm -f "$ROOT_DIR/lab/.kubeconfig"
rm -rf "$ROOT_DIR/lab/.ssh"

say "Cleanup complete."
