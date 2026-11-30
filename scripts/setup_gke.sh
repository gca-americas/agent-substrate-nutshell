#!/usr/bin/env bash
# Idempotent GKE foundation setup (ai-on-gke/substrate-gke):
# Creates the GKE cluster + Cloud Storage snapshot bucket and writes lab/.kubeconfig.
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
export KUBECONFIG="${KUBECONFIG:-$ROOT_DIR/lab/.kubeconfig}"

echo "[STAGE:0] Preparing ai-on-gke/substrate-gke & enabling Cloud APIs (${PROJECT_ID})..."
gcloud services enable container.googleapis.com storage.googleapis.com --project="${PROJECT_ID}"

echo "[STAGE:1] Bootstrapping GKE cluster '${CLUSTER_NAME}' (${CLUSTER_LOCATION}, rapid, e2-standard-4)..."
if gcloud container clusters describe "${CLUSTER_NAME}" \
  --location="${CLUSTER_LOCATION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  echo "✓ GKE cluster '${CLUSTER_NAME}' already exists (reusing)"
else
  [ -d /tmp/substrate-gke ] || git clone --depth 1 https://github.com/ai-on-gke/substrate-gke.git /tmp/substrate-gke
  (
    cd /tmp/substrate-gke/tools/setup-gcp
    GOTOOLCHAIN=auto go run . bootstrap \
      --project-id="${PROJECT_ID}" \
      --region="${GCE_REGION}" \
      --cluster-name="${CLUSTER_NAME}" \
      --cluster-location="${CLUSTER_LOCATION}" \
      --release-channel=rapid \
      --machine-type=e2-standard-4 \
      --boot-disk-size=50 \
      --enable-nested-virtualization=false \
      --separate-system-nodes=false \
      --bucket-name="${BUCKET_NAME}"
  )
fi

echo "[STAGE:2] Verifying Cloud Storage snapshot bucket gs://${BUCKET_NAME}/..."
gcloud storage buckets describe "gs://${BUCKET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1 || \
  gcloud storage buckets create "gs://${BUCKET_NAME}" --location="${GCE_REGION}" --project="${PROJECT_ID}"
echo "✓ Snapshot bucket gs://${BUCKET_NAME}/ ready"

echo "[STAGE:3] Fetching cluster credentials into lab/.kubeconfig..."
mkdir -p "$ROOT_DIR/lab"
gcloud container clusters get-credentials "${CLUSTER_NAME}" \
  --location="${CLUSTER_LOCATION}" --project="${PROJECT_ID}"

kubectl get nodes -o custom-columns="NAME:.metadata.name,STATUS:.status.conditions[-1].type,ZONE:.metadata.labels.topology\\.kubernetes\\.io/zone"
echo "✅ GKE cluster '${CLUSTER_NAME}', snapshot bucket gs://${BUCKET_NAME}/, and KUBECONFIG are ready."
