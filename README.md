# Agent Substrate in a nutshell

Hands-on interactive workshop using a simple example to show how to set up **[Agent Substrate](https://github.com/agent-substrate/substrate)** on **GKE** and see it in action.

---

## Quick Start (Local or Google Cloud Shell)

```bash
# 1. Create a billing-linked workshop project (or reuse ~/project_id.txt)
./setup_project.sh

# 2. Install Python & Node dependencies and launch the workbench (:3000 / :8000)
./setup_codelab.sh

# Or manage the servers directly:
./scripts/start.sh      # Start backend (:8000) + frontend (:3000)
./scripts/stop.sh       # Stop servers without losing state
./scripts/restart.sh    # Wipe progress and start fresh
./scripts/teardown.sh   # Delete GKE cluster, GCS bucket, Artifact Registry repo, SA, and Memory Bank
```

Open **`http://localhost:3000`** in your browser.

---

## Execution Modes (`Live GKE` vs. `Simulated Lab`)

- **Auto-Detected Live GKE Mode**: When `kubectl` is connected to a GKE cluster with `ate-system` installed (via `~/.kube/config` or `lab/.kubeconfig`), the workshop runs real `docker`, `kubectl apply`, `kubectl ate`, `curl`, and `ssh` commands against your live cluster.
- **Simulated Fallback Mode**: When running offline or without a provisioned GKE cluster, you can explore every file in `<LabFileExplorer />`, locally verify `entrypoint.py` + `4-gemini-egress-policy.yaml`, and step through the full Docker build/push, 3-Act Pod multiplexing, live SVG artifact rendering, and SSH sandbox verification flow.
- Toggle between **Simulated** and **Live GKE** anytime in the top status bar.

---

## Provisioning a Live GKE Cluster (Idempotent Setup Scripts)

Steps 1, 3, and 4 of the workshop run these idempotent background scripts directly from the UI (or you can run them from a terminal):

```bash
# Step 1: Bootstrap GKE cluster + GCS snapshot bucket and write lab/.kubeconfig
./scripts/setup_gke.sh

# Step 3: Install kubectl-ate and deploy ate-system (control plane, data plane, cred provider)
./scripts/setup_substrate.sh

# Step 4: Configure Workload Identity (0-credential-provider.yaml) and seed Memory Bank
./scripts/setup_memory_bank.sh
```

---

## IAM, Workload Identity & Trust Map

The demo separates **cluster infrastructure identities** (`ate-system`) from **AI/Gemini credentials** (`agent-demo`) so that the gVisor Actor sandboxes themselves hold **zero Google Cloud credentials**.

```mermaid
flowchart LR
  subgraph K8s["GKE Cluster (Workload Identity: PROJECT_ID.svc.id.goog)"]
    direction TB

    subgraph NS_DEMO["Namespace: agent-demo"]
      KSA_REF["KSA: gemini-token-refresher"]
      SEC["Secret: gemini-platform-creds"]
      SANDBOX["gVisor Sandboxes\n(alice-research-adk & bob-antigravity)\nZERO GCP Credentials"]
    end

    subgraph NS_ATE["Namespace: ate-system"]
      KSA_API["KSA: ate-api-server"]
      KSA_ATELET["KSA: atelet"]
      KCP["k8s-credential-provider\n(ConfigMap namespace-policy:\nagent-demo -> agent-demo)"]
      EGRESS["atenet-egress\n(4-gemini-egress-policy.yaml)"]
      ROUTER["atenet-router :8444\n(--ingress-allowed-spiffe-ids)"]
    end

    CLI["kubectl ate proxy\n(SPIFFE: ns/ate-system/sa/atenet-client)"]
  end

  subgraph GCP_IAM["Google Cloud IAM Service Accounts"]
    GSA_GEM["GSA: demo-gemini-sa"]
    GSA_SNAP["GSA: ate-snapshot-transfer"]
    GSA_NODE["GSA: ate-gke-node\n(GKE Node Pool VM SA)"]
  end

  subgraph GCP_RES["Google Cloud Resources & APIs"]
    GEMINI["Gemini Platform & Code Assist APIs\naiplatform · cloudaicompanion\ncloudcode-pa · Memory Bank"]
    GCS["GCS Snapshot Bucket\ngs://snapshot-substrate-demo-PROJECT_ID"]
    AR["Artifact Registry Repo\nus-west1-docker.pkg.dev/.../demo-agents"]
  end

  %% Workload Identity & Token Refresh (Zero-Secrets Egress)
  KSA_REF -->|"roles/iam.workloadIdentityUser"| GSA_GEM
  GSA_GEM -->|"roles/aiplatform.user\nroles/cloudaicompanion.user\nroles/serviceusage.serviceUsageConsumer"| GEMINI
  KSA_REF -->|"RBAC Role: gemini-secret-writer\n(get/create/update/patch)"| SEC
  KCP -->|"reads Secret (allowed by\nnamespace-policy.yaml)"| SEC
  EGRESS -->|"fetches OAuth token"| KCP
  SANDBOX -->|"dummy Bearer token\nvia 127.0.0.1:18321 stub"| EGRESS
  EGRESS -->|"swaps Authorization: Bearer"| GEMINI

  %% Snapshot Storage
  KSA_API -->|"WIF: roles/storage.objectAdmin\nroles/storage.bucketViewer"| GCS
  KSA_API -->|"WIF: roles/iam.serviceAccountTokenCreator"| GSA_SNAP
  GSA_SNAP -->|"roles/storage.objectAdmin\nroles/storage.bucketViewer"| GCS

  %% Image Pulls
  KSA_ATELET -->|"WIF: roles/artifactregistry.reader"| AR
  GSA_NODE -->|"roles/artifactregistry.reader"| AR

  %% Ingress mTLS / SPIFFE
  CLI -->|"mTLS PodCertificate\nSPIFFE allowlist"| ROUTER
  ROUTER -->|"wakes & routes :9001 / :9002"| SANDBOX
```

### Grant Reference Table

| Identity / Principal | Target Resource | Role / Permission | Configured By | Purpose |
|---|---|---|---|---|
| `demo-gemini-sa@<PROJECT>.iam.gserviceaccount.com` | Project `<PROJECT>` | `roles/aiplatform.user`<br>`roles/cloudaicompanion.user`<br>`roles/serviceusage.serviceUsageConsumer` | `scripts/setup_memory_bank.sh` | Calls Gemini models, Gemini Platform Memory Bank, and Antigravity CLI (`agy`) APIs. |
| `serviceAccount:<PROJECT>.svc.id.goog[agent-demo/gemini-token-refresher]` | GSA `demo-gemini-sa` | `roles/iam.workloadIdentityUser` | `scripts/setup_memory_bank.sh` | Allows the `gemini-token-refresher` Pod to mint short-lived OAuth tokens via GKE Workload Identity. |
| KSA `agent-demo/gemini-token-refresher` | K8s `Secret` in `agent-demo` | RBAC `Role/gemini-secret-writer` (`get`, `create`, `update`, `patch`) | `lab/0-credential-provider.yaml` | Continuously writes refreshed OAuth tokens into `Secret/agent-demo/gemini-platform-creds`. |
| Atespace `agent-demo` (via `k8s-credential-provider`) | K8s Namespace `agent-demo` | `ConfigMap/k8s-credential-provider-namespace-policy` | `lab/0-credential-provider.yaml` | Permits `atenet-egress` to resolve `ate-secret://k8s.io/default/agent-demo/gemini-platform-creds/token` on outbound HTTPS calls. |
| `principal://.../subject/ns/ate-system/sa/atelet` | Artifact Registry `demo-agents` | `roles/artifactregistry.reader` | `scripts/setup_memory_bank.sh` | Allows `atelet` (`auth-provider-gcp` via GKE Workload Identity Federation) to pull pinned `@sha256` agent images. |
| `ate-gke-node@<PROJECT>.iam.gserviceaccount.com` | Artifact Registry `demo-agents` | `roles/artifactregistry.reader` | `scripts/setup_memory_bank.sh` | Allows GKE nodes (created by `substrate-gke`) to pull images from `demo-agents`. |
| `principal://.../subject/ns/ate-system/sa/ate-api-server` | GCS `gs://snapshot-...`<br>GSA `ate-snapshot-transfer` | `roles/storage.objectAdmin`, `roles/storage.bucketViewer`<br>`roles/iam.serviceAccountTokenCreator` | `scripts/setup_gke.sh` (`substrate-gke`) | Manages Actor memory/disk snapshots in Cloud Storage and signs snapshot transfer tokens. |
| `ate-snapshot-transfer@<PROJECT>.iam.gserviceaccount.com` | GCS `gs://snapshot-...` | `roles/storage.objectAdmin`, `roles/storage.bucketViewer` | `scripts/setup_gke.sh` (`substrate-gke`) | Uploads and streams `pages.img.zstd` and `/workspace` snapshots for `atelet`. |
| `spiffe://cluster.local/ns/ate-system/sa/atenet-client` | `atenet-router` (`:8444`) | `--ingress-allowed-spiffe-ids` allowlist | `scripts/setup_substrate.sh` | Authorizes `kubectl ate proxy` mTLS connections to wake and reach Actors. |
| `alice-research-adk` & `bob-antigravity` (gVisor) | **None** | **0 GCP IAM keys or tokens** | `lab/4-gemini-egress-policy.yaml` | Sandboxes hold no cloud secrets; `atenet-egress` injects Bearer tokens only for the 5 allowlisted Google API hostnames. |

---

## Estimated Cost

Running the full live workshop from scratch and tearing it down after **~2 hours** costs **under $1.00** (estimates based on standard `us-west1` / `us-central1` on-demand GCP pricing):

| Resource | Configuration | Est. Hourly Rate | Est. 2-Hour Workshop |
|---|---|---|---|
| **GKE Cluster Control Plane** | 1 zonal Standard cluster (`us-west1-c`) | $0.10 / hr *(free for 1st zonal cluster per billing account)* | $0.00 – $0.20 |
| **GKE Worker Nodes** | `2 × e2-standard-4` (4 vCPU, 16 GB RAM each) | ~$0.27 / hr | ~$0.54 |
| **Node Boot Disks** | `2 × 50 GB` `pd-balanced` | ~$0.014 / hr | ~$0.03 |
| **Postgres Persistent Disk** | `1 × 500 GiB` `pd-standard` (HDD) | ~$0.027 / hr | ~$0.06 |
| **Cloud Storage + Artifact Registry** | ~200 MB snapshots + ~800 MB container images | < $0.01 | < $0.01 |
| **Gemini Models + Memory Bank** | ~6–8 agent turns + 3 seeded Memory Bank facts | Usage-based | < $0.05 |
| **Cloud Shell** | Workbench UI (`:3000`) & API (`:8000`) | $0.00 | $0.00 |
| **Total (with teardown)** | | **~$0.31 – $0.41 / hr** | **~$0.68 – $0.89** |

> **Remember to clean up:** Leaving the cluster running 24/7 costs roughly **~$7.50 – $10 / day** (~$225 – $300 / month). Run `./scripts/teardown.sh` as soon as you finish the workshop to delete the GKE cluster, disks, snapshot bucket, Artifact Registry repo, service account, and Memory Bank.

---

## Author Verification Suite

```bash
# 1. Verify all inspectable lab files exist and are clean
.venv/bin/python scripts/verify_holes.py --root .

# 2. Verify 100% i18n parity across en, es-419, and pt-BR
.venv/bin/python scripts/verify_i18n.py --src web/src

# 3. Typecheck & build frontend bundle
cd web && npm run build
```
