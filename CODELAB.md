author: Christina Lin
authors: Christina Lin
summary: A hands-on workshop on running stateful AI agents on GKE with Agent Substrate—covering gVisor isolation, Zero-Secrets Egress, Cloud Storage RAM and filesystem snapshots, Google ADK, and Antigravity CLI—guided by the interactive Agent Substrate Workbench.
id: agent-substrate-nutshell
categories: Cloud, Containers, AiAndMachineLearning
status: Published

# Agent Substrate in a nutshell

## Introduction

This hands-on workshop (about 60–90 minutes) uses a simple example to show how to set up **[Agent Substrate](https://github.com/agent-substrate/substrate)** on **Google Kubernetes Engine (GKE)** and see it in action. Guided by an interactive workbench in Cloud Shell, you will bootstrap a GKE cluster and snapshot bucket, deploy `ate-system`, configure Gemini Platform Memory Bank and Zero-Secrets Egress, inspect and test two stateful agent containers locally in Docker, and watch both agents take turns sharing a single warm gVisor Pod on GKE—freezing live memory and disk to Cloud Storage when idle (`$0` compute) and waking back up in under 500 ms.

![Two control planes and sub-500ms wake-up path in Agent Substrate](img/introduction.png)

### Overview

![Agent Substrate in a nutshell — Alice (ADK), Cloud Storage snapshots, 1 warm gVisor Pod, Gemini Memory Bank, and Bob (Antigravity CLI)](img/agent-substrate-nutshell-title.png)

Stateful AI agents hold live conversation state in RAM and working files on disk between turns, yet spend roughly 95% of their lifetime idle waiting on language models or humans. Standard Kubernetes primitives force an awkward trade-off:

- **Deployments** are ideal for stateless APIs and model serving, not long-lived per-user agent sessions.
- **Knative / serverless** scales to zero, but wipes in-memory state and pays a cold-start penalty on every wake-up.
- **StatefulSets + PVCs** keep memory and disk intact, but pin Node RAM 24/7 even when every session is idle.

**Agent Substrate** decouples agent sessions (**Actors**) from Kubernetes **Pods**. Kubernetes manages only a steady **WorkerPool** of warm **gVisor** Pods (zero per-turn etcd churn), while `ateapi` and Postgres track millions of isolated Actors. When an Actor goes idle, `atelet` snapshots both live memory (`pages.img`) and durable workspace files (`/workspace`) to Cloud Storage so the Pod is freed immediately. When the next HTTP request arrives, `atenet-router`, `ateapi`, and `atelet` stream the snapshot onto any open warm Pod in under 500 ms.

### Alice and Bob as the example

![Alice and Bob sharing one warm gVisor Pod on GKE](img/alice-and-bob.png)

To make every architectural piece concrete, the workshop follows two different stateful agents that share a single warm gVisor Pod (`replicas: 1`):

- **Alice (Research Lead)** runs a **Google ADK** research agent (`adk-researcher`). She recalls cross-session customer facts from **Gemini Platform Memory Bank**, holds multi-turn session history in Python RAM (`InMemorySessionService`), and writes markdown notes (`1-research-notes.md`), a CSV comparison (`2-comparison.csv`), and an SVG chart (`3-briefing-chart.svg`) to `/workspace/artifacts`.
- **Bob (Software Engineer)** runs a **Google Antigravity CLI (`agy`)** coding agent (`antigravity-coder`). Inside a separate gVisor sandbox, he executes `pytest` against a buggy Python repository, fixes `auth.py`, confirms all tests pass, and saves `fix.patch` in `/workspace/repo`.

Each part of the demo maps directly to a production agent infrastructure requirement:

- **One warm gVisor Pod (`replicas: 1`)** proves dense multi-tenant multiplexing with user-space syscall isolation (`gVisor` Sentry kernel).
- **Alice's multi-turn RAM + `/workspace/artifacts`** proves `SNAPSHOT_FIDELITY_MEMORY` and `durableDir` preserve both Python memory and local files across suspend/thaw cycles.
- **Bob's live `pytest` + `git diff` execution** proves untrusted code execution stays isolated from both the host Linux kernel and Alice's files—even on the exact same Pod.
- **Zero-Secrets Egress (`atenet-egress`)** proves neither container ever holds a Google Cloud credential inside the sandbox; fresh Workload Identity tokens are injected on the wire outside gVisor.

### What you will learn

- Bootstrap a GKE cluster (`rapid` channel, Dataplane V2, `e2-standard-4`) and Cloud Storage snapshot bucket for Agent Substrate.
- Explain why stateful AI agents hit a wall on traditional Kubernetes workloads and how Agent Substrate's two control planes solve it.
- Install `kubectl-ate` and deploy `ate-system` (`ate-api-server`, `postgres-0`, `atelet`, `atenet-router`, `atenet-egress`, and `k8s-credential-provider`).
- Configure Workload Identity, a Kubernetes Secret token refresher, and **Gemini Platform Memory Bank** with seeded cross-session facts.
- Inspect and test both Bob's Antigravity CLI container and Alice's Google ADK container locally in Cloud Shell Docker.
- Wire **Zero-Secrets Egress** (`4-gemini-egress-policy.yaml`, `0-credential-provider.yaml`, and a local metadata stub) and push pinned `@sha256` container images to Artifact Registry.
- Configure a 1-Pod gVisor `WorkerPool` and `ActorTemplates` (`durableDir` + `SNAPSHOT_FIDELITY_MEMORY`).
- Run a 3-Act multiplexing demo where Alice and Bob swap onto the exact same warm Pod, then SSH into each sandbox to verify gVisor and filesystem isolation.

### Architecture

The interactive workbench runs in Cloud Shell (or on your local machine) as a React + Vite frontend on port **3000** backed by a FastAPI server on port **8000**. From your browser, the workbench runs real `gcloud`, `docker`, `kubectl`, `kubectl-ate`, `curl`, and `ssh` commands against your GKE cluster, Cloud Storage bucket, Artifact Registry repository, and Gemini Platform Memory Bank.

![Agent Substrate ate-system architecture on GKE](img/architecture.png)

**Where each component runs:**

| Component | Where it runs | Role in this workshop |
|---|---|---|
| **Workbench UI (`:3000`) & API (`:8000`)** | Cloud Shell (or laptop) | File explorer, animated step-by-step runner, per-command terminals, and live SVG preview |
| **`ate-api-server` & `postgres-0`** | GKE (`ate-system`) | Fast Actor control plane—tracks sessions and assigns warm Pods without touching etcd |
| **`atelet`, `atenet-router`, `atenet-egress`** | GKE (`ate-system`) | Streams snapshots to/from Cloud Storage, wakes Actors on HTTP traffic, and proxies outbound HTTPS |
| **`k8s-credential-provider` & `gemini-token-refresher`** | GKE (`ate-system` / `agent-demo`) | Refreshes Workload Identity OAuth tokens into `Secret/gemini-platform-creds` outside gVisor |
| **`warm-gvisor-pool` (`replicas: 1`)** | GKE (`agent-demo`) | The single warm gVisor Pod shared by Alice (`alice-research-adk`) and Bob (`bob-antigravity`) |
| **Cloud Storage & Artifact Registry** | Google Cloud (`us-west1`) | Stores frozen RAM (`pages.img`) + `/workspace` snapshots and pinned `@sha256` agent images |
| **Gemini Platform (Models & Memory Bank)** | Google Cloud (`global` / `us-central1`) | Serves Gemini inference and stores Alice's long-term cross-session customer facts |


## Setup

### Claim your workshop credits

If you were given a Google Cloud credit for this session, claim it first. It takes about a minute and creates the billing account for you.

### Open Cloud Shell

Cloud Shell is a browser-based development environment with `gcloud`, `kubectl`, `docker`, `go`, Python, Node.js, and `git` preinstalled.

To launch Cloud Shell:

1. Navigate to the [Google Cloud Shell](https://shell.cloud.google.com/).

A terminal session opens at the bottom of the browser window.

### Launch the workbench

In Cloud Shell, or anywhere `gcloud` is signed in:

```bash
git clone https://github.com/gca-americas/agent-substrate-nutshell.git
cd agent-substrate-nutshell
./setup_project.sh     # creates a billing-linked project and saves it to ~/project_id.txt
./setup_codelab.sh     # installs dependencies and launches the workbench on port 3000
```

- `setup_project.sh` creates a fresh project (`agent-substrate-XXXX`), links your billing account (preferring an event credit account if present), writes the ID to `~/project_id.txt`, and waits for IAM/billing propagation. Re-running it reuses the project in `~/project_id.txt`. To use an existing project, write its ID into `~/project_id.txt` and skip `./setup_project.sh`.
- `setup_codelab.sh` sets up `.venv`, installs frontend dependencies, enables the core Google Cloud APIs (`container`, `storage`, `aiplatform`, `artifactregistry`, `cloudbuild`), checks required CLIs (`gcloud`, `kubectl`, `go`, `docker`), and starts the workbench via `./scripts/start.sh`.

To open the workbench UI in Cloud Shell:

1. Click the **Cloud Shell Web Preview** link printed at the end of `./setup_codelab.sh`, or click **Web Preview** in the top-right corner of the Cloud Shell toolbar.
2. Select **Change port**, enter **3000**, and click **Change and Preview**.

### Repository layout

```text
lab/
  0-credential-provider.yaml    Workload Identity token refresher + namespace Secret policy
  1-workerpool.yaml             1-Pod warm gVisor WorkerPool (replicas: 1, workload: agent-session)
  2-adk-research-template.yaml  Alice's ADK ActorTemplate (durableDir + SNAPSHOT_FIDELITY_MEMORY)
  3-antigravity-template.yaml   Bob's Antigravity CLI ActorTemplate (durableDir + SNAPSHOT_FIDELITY_MEMORY)
  4-gemini-egress-policy.yaml   EgressPolicy injecting ate-secret://.../gemini-platform-creds/token
  ssh_config                    WebSocket SSH proxy config for inspecting sandboxes in Step 10
  agents/
    adk-researcher/             Alice's Google ADK container (Dockerfile, app.py, entrypoint.py, ws_sshd.py)
    antigravity-coder/          Bob's Antigravity CLI container (Dockerfile, server.py, ws_sshd.py)
scripts/
  setup_gke.sh                  Step 1: GKE cluster + Cloud Storage snapshot bucket bootstrap
  setup_substrate.sh            Step 3: Clone substrate v1.0.0, install kubectl-ate, deploy ate-system
  setup_memory_bank.sh          Step 4: IAM, Artifact Registry, Secret refresher, Memory Bank seeding
  start.sh / stop.sh / restart.sh  Workbench server lifecycle scripts
  teardown.sh                   Full cloud and local resource cleanup script
server/                         FastAPI backend driving live/simulated workshop actions (:8000)
web/                            React + Vite + Tailwind workbench UI (:3000)
setup_project.sh                Creates and links a workshop Google Cloud project
setup_codelab.sh                Installs dependencies and starts the workbench
```

<aside class="special">
<p><strong>We recommend staying in the Agent Substrate Workbench for the rest of the hands-on workshop.</strong> The workbench walks you through Steps 1–10 with interactive architecture diagrams, an inline file explorer, background GKE provisioning, and per-step terminals in a single browser tab. Whenever you want a conceptual recap or are ready to tear down your resources at the end, return to the <strong>Summary</strong> step of this codelab.</p>
</aside>


## Summary

<aside class="special">
<p><strong>Complete the hands-on exercises in the Agent Substrate Workbench.</strong> The <strong>Agent Substrate Workbench</strong> tab you opened in the previous step guides you step by step through provisioning GKE, deploying <code>ate-system</code>, seeding Memory Bank, testing Bob and Alice's containers in Docker, wiring Zero-Secrets Egress, applying the 1-Pod gVisor WorkerPool and ActorTemplates, running the 3-Act multiplexing demo, and inspecting both sandboxes over SSH. Follow the <a href="#clean-up-your-environment"><strong>Clean up your environment</strong></a> section below when you finish, and use the step-by-step sections after it as a conceptual reference.</p>
</aside>

<a id="clean-up-your-environment"></a>
### Clean up your environment

When you finish the workshop, tear down the GKE cluster and cloud resources so no ongoing compute or storage charges continue:

1. **Delete the GKE cluster, snapshot bucket, Artifact Registry repo, service account, and Memory Bank**:
   Run the cleanup script in Cloud Shell—it stops the workbench servers and local Docker containers, then deletes `substrate-demo`, `gs://snapshot-substrate-demo-<PROJECT_ID>`, `demo-agents`, `demo-gemini-sa`, and `substrate-demo-memory-bank`:
   ```bash
   cd ~/agent-substrate-nutshell
   ./scripts/teardown.sh
   ```

2. **Delete the workshop folder from Cloud Shell**:
   ```bash
   cd ~
   rm -rf ~/agent-substrate-nutshell ~/project_id.txt /tmp/substrate /tmp/substrate-gke
   ```

3. **Delete your Google Cloud project (optional)**:
   If `./setup_project.sh` created a dedicated workshop project (for example, `agent-substrate-XXXX`), shutting down the project guarantees every resource inside it is removed while keeping your **Cloud Billing account** intact:
   - Open the [Manage resources page in the Google Cloud console](https://console.cloud.google.com/cloud-resource-manager).
   - Select your workshop project (`agent-substrate-...`).
   - Click **Delete**, type the project ID to confirm, and click **Shut down**.

You have completed this workshop.

### Lab summary

- **Sub-500 ms RAM & disk snapshots**: Suspended Alice's Google ADK agent to Cloud Storage (`$0` compute) and thawed live Python `InMemorySessionService` memory plus `/workspace/artifacts` onto the same warm Pod in under 0.5 s.
- **Dense multi-tenant multiplexing**: Ran both Alice (`adk-researcher`) and Bob (`antigravity-coder`) sequentially on a single warm gVisor Pod (`replicas: 1`).
- **gVisor user-space isolation**: Executed untrusted `pytest` and `git diff` commands in Bob's sandbox behind gVisor's Sentry kernel without exposing the host Linux kernel or Alice's workspace files.
- **Zero-Secrets Egress**: Kept Google Cloud credentials completely out of both containers; `atenet-egress` injected fresh Workload Identity tokens from `Secret/gemini-platform-creds` on outbound HTTPS calls to Gemini Platform.

---

### Workshop overview

![Workshop briefing in the Agent Substrate Workbench](img/step0.png)

The **Briefing** page frames the 10-step flow in three parts:

1. **GKE Foundation**: Kick off GKE cluster and snapshot bucket provisioning first (`~5–6 min` from scratch) so it runs in the background.
2. **Concepts**: Learn why stateful AI agents break standard Kubernetes assumptions and how Agent Substrate decouples sessions from Pods.
3. **Deploy Substrate & Demo**: Install `ate-system`, set up Memory Bank, inspect and test Bob and Alice's containers in Docker, configure Zero-Secrets Egress and templates, and run the 3-Act multiplexing demo on GKE.

### Step 1: Google Cloud Setup (GKE & Snapshot Bucket)

![Step 1: Google Cloud Setup in the Agent Substrate Workbench](img/step1.png)

Because creating a fresh GKE cluster takes about 5–6 minutes, Step 1 kicks off `scripts/setup_gke.sh` first so it runs asynchronously in the background. While GKE is provisioning, the workbench prompts you to **Continue to Step 2: Concepts** and displays a live status pill in the sticky top bar so you know as soon as the cluster is ready.

Key `substrate-gke bootstrap` flags:

- `--release-channel=rapid`: Enables PodCertificate SPIFFE credentials on kubelets required by Agent Substrate.
- `--machine-type=e2-standard-4` & `--enable-nested-virtualization=false`: Standard VMs are enough—gVisor isolates syscalls in user space, so nested KVM virtualization is not required.
- `--separate-system-nodes=false` & `--boot-disk-size=50`: Keeps the cluster compact (two nodes total) and stays well within default new-project SSD quota while `substrate-gke` enables Dataplane V2 automatically.
- `--bucket-name="${BUCKET_NAME}"`: Creates the Cloud Storage bucket (`gs://snapshot-substrate-demo-<PROJECT_ID>`) where worker nodes read and write memory and filesystem snapshots.

### Step 2: How Agent Substrate Works

![Step 2: How Agent Substrate Works in the Agent Substrate Workbench](img/step2.png)

While GKE builds in the background, Step 2 covers the three core architectural concepts behind Agent Substrate:

1. **Traditional Kubernetes vs. AI agents**: Why Deployments, Knative/serverless, and StatefulSets + PVCs each fall short for stateful agents that stay idle 95% of the time.
2. **gVisor user-space isolation**: How gVisor intercepts untrusted agent syscalls inside its user-space Sentry kernel rather than passing them straight to the shared Host Linux Kernel.
3. **Two control planes & the sub-500 ms wake-up path**: Kubernetes manages a steady `WorkerPool` of warm Pods (zero etcd churn), while `ateapi` + Postgres track Actors. On an incoming request, `atenet` holds the connection briefly, `ateapi` picks a free warm Pod (bypassing `kube-scheduler`), and `atelet` streams the snapshot from Cloud Storage.

Before moving on to Step 3, head back to **Step 1** (or check the GKE status badge in the top bar) to confirm that your `substrate-demo` GKE cluster has finished provisioning.

### Step 3: Deploy Agent Substrate (`ate-system`)

![Step 3: Deploy Agent Substrate (ate-system) in the Agent Substrate Workbench](img/step3.png)

Step 3 introduces the four components installed onto GKE before running `scripts/setup_substrate.sh`:

- **CLI Plugin (`kubectl-ate`)**: Built from `agent-substrate/substrate` (`v1.0.0`) so `kubectl ate` manages `atespaces`, `actor-templates`, `actors`, and `egress-policies`.
- **Control Plane (`ate-api-server`, `postgres-0`)**: Tracks Actor sessions and assigns warm Pods without churning Kubernetes etcd.
- **Data Plane (`atelet`, `atenet-router`, `atenet-egress`)**: Wired to `SNAPSHOT_LOCATION="gs://${BUCKET_NAME}/"` to stream snapshots, wake Actors on HTTP requests, and proxy outbound HTTPS.
- **Credential Provider (`k8s-credential-provider`)**: Reads Kubernetes Secrets outside gVisor so `atenet-egress` can inject fresh OAuth tokens on the wire.

### Step 4: Gemini IAM & Memory Bank Setup

![Step 4: Gemini IAM & Memory Bank Setup in the Agent Substrate Workbench](img/step4.png)

Step 4 prepares the cloud and Kubernetes prerequisites for both agents via `scripts/setup_memory_bank.sh`:

- **`demo-gemini-sa` & `demo-agents`**: Creates the IAM service account bound via Workload Identity for Gemini Platform access and the Artifact Registry Docker repository (`demo-agents`).
- **`agent-demo` & `0-credential-provider.yaml`**: Creates the `agent-demo` atespace and starts `gemini-token-refresher` outside gVisor to refresh OAuth tokens into `Secret/gemini-platform-creds`.
- **`substrate-demo-memory-bank`**: Creates (or reuses) a Gemini Platform `ReasoningEngine` in `us-central1` for cross-session memory outside any container.
- **`ALICE_FACTS`**: Seeds three Acme FinTech facts for `user_id="alice"` so Alice's ADK agent can recall them on Turn 1. You can inspect them directly via **Open Memory Bank in Cloud Console**.

### Step 5: Meet the Agents & Bob's Container

![Step 5: Meet the Agents and Bob's Container in the Agent Substrate Workbench](img/step5.png)

Step 5 introduces Alice and Bob and lets you inspect Bob's `antigravity-coder` container files (`Dockerfile`, `server.py`, `ws_sshd.py`, `authorized_keys`) in the built-in File Explorer.

You then test Bob's container step by step in Cloud Shell Docker—each command opens its own animated diagram and terminal:

1. **Build** `antigravity-coder:local` with `docker build`.
2. **Start** `bob-local` on port `18082` (`--network=host` using Cloud Shell's metadata proxy) and verify `/readyz`.
3. **Run `agy`** via `curl -X POST http://127.0.0.1:18082/` so Antigravity CLI runs `pytest -q`, fixes the empty bearer token bug in `auth.py`, confirms `3 passed`, and writes `fix.patch`. Notice `sandbox_holds_gcp_credentials: true` in standalone Docker.
4. **Stop** `bob-local` (`--rm` cleans up the container).

### Step 6: Alice's Google ADK Container

![Step 6: Alice's Google ADK Container in the Agent Substrate Workbench](img/step6.png)

Step 6 explores Alice's `adk-researcher` container (`Dockerfile`, `requirements.txt`, `app.py`, `entrypoint.py`, `ws_sshd.py`) and runs a 5-step Cloud Shell Docker test:

1. **Build** `adk-researcher:local`.
2. **Start** `alice-local` on port `18081` running `python3 -u /app/app.py` and verify `/readyz`.
3. **Run Turn 1**: Alice calls `recall_gemini_platform_memory("alice")` and writes `1-research-notes.md` (`turns_in_live_ram: 1`).
4. **Run Turn 2**: Using `InMemorySessionService()` in Python RAM, Alice references Turn 1's notes and writes `2-comparison.csv` (`turns_in_live_ram: 2`).
5. **Stop** `alice-local`: Plain Docker wipes both in-RAM session state and `/workspace`—highlighting why Steps 7 and 8 move both agents onto Agent Substrate.

### Step 7: Zero-Secrets Egress & Image Push

![Step 7: Zero-Secrets Egress and Image Push in the Agent Substrate Workbench](img/step7.png)

Because multiple users share one warm Pod, gVisor blocks GKE's metadata server. Step 7 walks through the three files that keep real credentials completely outside the sandbox:

- **`lab/4-gemini-egress-policy.yaml`**: Matches Gemini Platform API hostnames and replaces the `Authorization` header with `ate-secret://k8s.io/default/agent-demo/gemini-platform-creds/token`.
- **`lab/0-credential-provider.yaml`**: Runs `gemini-token-refresher` outside gVisor via Workload Identity.
- **`lab/agents/adk-researcher/entrypoint.py`**: Serves a local metadata stub on `127.0.0.1:18321` returning a dummy token (`placeholder-injected-by-atenet-egress`) so unmodified Google SDKs send HTTPS requests without ever holding a real token.

You then apply the refresher manifest, verify the local `/token` stub and egress policy, and tag + push both locally built images (`antigravity-coder:local` and `adk-researcher:local`) to Artifact Registry (`demo-agents`) with pinned `@sha256` digests.

### Step 8: WorkerPool & ActorTemplates

![Step 8: WorkerPool and ActorTemplates in the Agent Substrate Workbench](img/step8.png)

Step 8 inspects the three Kubernetes and Agent Substrate manifests in the File Explorer before applying them:

- **`lab/1-workerpool.yaml`**: Configures `replicas: 1` and `sandboxClasses: [{ name: gvisor }]` (labeled `workload: agent-session`) so GKE maintains one warm gVisor Pod shared by both agents.
- **`lab/2-adk-research-template.yaml`** & **`lab/3-antigravity-template.yaml`**: Match `workload: agent-session`, mount `durableDir: {}` at `/workspace`, and set `preferredFidelity: SNAPSHOT_FIDELITY_MEMORY` so both local files and live RAM snapshot to Cloud Storage.

Running the two action cards applies `1-workerpool.yaml`, creates both `ActorTemplates` and Actors (`alice-research-adk` and `bob-antigravity`, both starting `ACTOR_STATE_SUSPENDED` at `$0` compute), and attaches `4-gemini-egress-policy.yaml` to each Actor.

### Step 9: Running Alice and Bob on GKE

![Step 9: Running Alice and Bob on GKE in the Agent Substrate Workbench](img/step9.png)

Step 9 runs the 3-Act multiplexing demo across 6 interactive cards, each with an animated movement diagram and dedicated terminal:

- **Act 1 (Alice wakes, runs Turns 1 & 2, and suspends)**: Alice claims the warm Pod, recalls her 3 Acme FinTech facts from Memory Bank, saves `1-research-notes.md` and `2-comparison.csv`, and suspends—streaming her live Python RAM (`pages.img`) and `/workspace` to Cloud Storage and freeing the warm Pod.
- **Act 2 (Bob claims the exact same warm Pod and suspends)**: Bob wakes onto that same Pod (`sandbox_holds_gcp_credentials: false`, `can_see_alice_artifacts: false`), runs `pytest`, fixes `auth.py`, saves `fix.patch`, and suspends to Cloud Storage.
- **Act 3 (Alice thaws in under 500 ms for Turn 3)**: Alice restores onto the same warm Pod with `turns_in_live_ram: 3` intact, reads `2-comparison.csv` from her restored `/workspace/artifacts`, and generates `3-briefing-chart.svg`, which renders live right inside the workbench.

### Step 10: SSH Check & Recap

![Step 10: SSH Check and Recap in the Agent Substrate Workbench](img/step10.png)

Finally, Step 10 opens WebSocket-tunneled SSH sessions into both Actors (`ssh -F lab/ssh_config alice-pod` and `bob-pod`) to verify from inside each container:

- `uname -sr` reports the gVisor kernel (`Linux 4.19.0-gvisor`).
- Zero Google Cloud secret keys exist in container environment variables (`GCE_METADATA_HOST=127.0.0.1:18321`).
- Alice sees `/workspace/artifacts` (`1-research-notes.md`, `2-comparison.csv`, `3-briefing-chart.svg`), while Bob sees `/workspace/repo` (`auth.py`, `test_auth.py`, `fix.patch`) and cannot see any of Alice's files despite running on the exact same warm Pod.
