#!/usr/bin/env bash
# Idempotent Agent Substrate (ate-system) deployment on GKE:
# Clones substrate v1.0.0, installs kubectl-ate, and deploys ate-system.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

PROJECT_FILE="$HOME/project_id.txt"
FILE_PROJECT=""
[ -f "$PROJECT_FILE" ] && FILE_PROJECT="$(tr -d '[:space:]' < "$PROJECT_FILE" || true)"
export PROJECT_ID="${PROJECT_ID:-${GCP_PROJECT_ID:-${GOOGLE_CLOUD_PROJECT:-${FILE_PROJECT:-$(gcloud config get-value project 2>/dev/null)}}}}"
export GCE_REGION="${GCE_REGION:-us-west1}"
export CLUSTER_LOCATION="${CLUSTER_LOCATION:-us-west1-c}"
export CLUSTER_NAME="${CLUSTER_NAME:-substrate-demo}"
export BUCKET_NAME="${BUCKET_NAME:-snapshot-${CLUSTER_NAME}-${PROJECT_ID}}"
if [ -z "${KUBECONFIG:-}" ] && [ -f "$ROOT_DIR/lab/.kubeconfig" ]; then
  export KUBECONFIG="$ROOT_DIR/lab/.kubeconfig"
fi
export PATH="$(go env GOPATH 2>/dev/null || echo "$HOME/go")/bin:$PATH"

echo "[STAGE:0] Cloning agent-substrate/substrate (v1.0.0)..."
if ! command -v kubectl-ate >/dev/null 2>&1 || ! kubectl get deployment ate-api-server -n ate-system >/dev/null 2>&1; then
  [ -d /tmp/substrate ] || git clone --branch v1.0.0 --depth 1 https://github.com/agent-substrate/substrate.git /tmp/substrate
else
  echo "✓ Repository & deployment already present"
fi

echo "[STAGE:1] Installing kubectl-ate CLI plugin..."
if ! command -v kubectl-ate >/dev/null 2>&1; then
  (cd /tmp/substrate && GOTOOLCHAIN=auto go install ./cmd/kubectl-ate)
else
  echo "✓ kubectl-ate CLI ready"
fi

echo "[STAGE:2] Running ate-setup deploy ate-system (SNAPSHOT_LOCATION=gs://${BUCKET_NAME}/)..."
if ! kubectl get deployment ate-api-server -n ate-system >/dev/null 2>&1; then
  (
    cd /tmp/substrate
    SNAPSHOT_LOCATION="gs://${BUCKET_NAME}/" \
    SNAPSHOT_TRANSFER_GSA_NAME="${SNAPSHOT_TRANSFER_GSA_NAME:-ate-snapshot-transfer}" \
    ATE_CREDENTIAL_PROVIDER='{"name":"k8s.io"}' \
    GOTOOLCHAIN=auto go run ./cmd/ate-setup deploy ate-system \
      --image-repo=ghcr.io/agent-substrate/substrate \
      --image-tag=v1.0.0 \
      --ateapi-postgres-storage-class=standard \
      --ingress-allowed-spiffe-ids=spiffe://cluster.local/ns/ate-system/sa/atenet-client
  )
else
  echo "✓ ate-system already deployed (reusing)"
fi
kubectl wait --for=condition=Available deployment/ate-api-server -n ate-system --timeout=120s >/dev/null

echo "[STAGE:3] Verifying pods in namespace ate-system..."
kubectl get pods -n ate-system
echo "✅ Agent Substrate control plane, data plane, and credential provider are running."
