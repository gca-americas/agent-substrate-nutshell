/* Interactive and architectural inline-SVG diagrams for Steps 2 through 7,
   matching the discriminative-models-workshop house style. */

import { Arrow, Box, accentFaint, accentMono, faint, label, mono, strong } from './parts';

const LINE = 'var(--hairline-strong)';
const ACCENT = 'var(--accent)';

/* ── Step 2: GKE Cluster Foundation (Control Plane + Worker Nodes + GCS) ── */

export function GkeClusterFoundationSvg() {
  return (
    <svg
      viewBox="0 0 680 268"
      role="img"
      aria-label="GKE cluster architecture showing the Google-managed Control Plane (kube-apiserver, etcd, kube-scheduler on Rapid channel), Worker Nodes (e2-standard-4 running kubelet, Dataplane V2 eBPF, and user-space gVisor without nested virtualization), KUBECONFIG credentials, and the Cloud Storage snapshot bucket."
    >
      <defs>
        <Arrow id="gkf-line" color={LINE} />
        <Arrow id="gkf-acc" color={ACCENT} />
      </defs>

      {/* Outer GKE Cluster Boundary */}
      <rect
        x={12}
        y={12}
        width={484}
        height={244}
        rx="12"
        fill="var(--card)"
        stroke={ACCENT}
      />
      <text x={26} y={33} style={{ ...strong, fill: ACCENT }}>
        GKE Cluster (substrate-demo · us-west1-c)
      </text>
      <text x={482} y={33} textAnchor="end" style={faint}>
        Workload Identity enabled
      </text>

      {/* 1. Google-Managed Control Plane */}
      <rect
        x={24}
        y={44}
        width={460}
        height={76}
        rx="9"
        fill="var(--overlay)"
        stroke={LINE}
      />
      <text x={36} y={61} style={strong}>
        GKE Control Plane
      </text>
      <text x={472} y={61} textAnchor="end" style={mono}>
        --release-channel=rapid
      </text>

      <Box x={36} y={70} w={140} h={40} title="kube-apiserver" note="K8s API + SPIFFE" accent />
      <Box x={184} y={70} w={140} h={40} title="etcd" note="cluster state" />
      <Box x={332} y={70} w={140} h={40} title="kube-scheduler" note="places Node Pods" />

      {/* 2. GKE Worker Node Pool */}
      <rect
        x={24}
        y={132}
        width={460}
        height={112}
        rx="9"
        fill="var(--overlay)"
        stroke={LINE}
      />
      <text x={36} y={150} style={strong}>
        Worker Node Pool (e2-standard-4)
      </text>
      <text x={472} y={150} textAnchor="end" style={mono}>
        nested-virt=false · dataplane-v2
      </text>

      {[0, 1].map(idx => {
        const nx = 36 + idx * 222;
        return (
          <g key={idx}>
            <rect
              x={nx}
              y={159}
              width={214}
              height={74}
              rx="8"
              fill="var(--card)"
              stroke={LINE}
            />
            <text x={nx + 12} y={176} style={strong}>
              Worker Node {idx + 1}
            </text>
            <text x={nx + 202} y={176} textAnchor="end" style={faint}>
              Ready
            </text>
            <text x={nx + 12} y={194} style={{ ...mono, fontSize: 9.8 }}>
              • kubelet (PodCertificate)
            </text>
            <text x={nx + 12} y={209} style={{ ...mono, fontSize: 9.8 }}>
              • Dataplane V2 (Cilium eBPF)
            </text>
            <text x={nx + 12} y={224} style={{ ...accentMono, fontSize: 9.8 }}>
              • gVisor runtime (user-space)
            </text>
          </g>
        );
      })}

      {/* Control plane -> Worker nodes */}
      <line x1="106" y1="110" x2="106" y2="131" stroke={LINE} markerEnd="url(#gkf-line)" />

      {/* Right side: KUBECONFIG + Cloud Storage Snapshot Bucket */}
      <line x1="522" y1="88" x2="486" y2="88" stroke={ACCENT} markerEnd="url(#gkf-acc)" />
      <Box
        x={524}
        y={56}
        w={144}
        h={64}
        title="lab/.kubeconfig"
        note="get-credentials"
      />

      <line x1="486" y1="188" x2="522" y2="188" stroke={ACCENT} markerEnd="url(#gkf-acc)" />
      <Box
        x={524}
        y={152}
        w={144}
        h={74}
        title="Cloud Storage"
        note="gs://snapshot-.../"
        accent
      />
    </svg>
  );
}

/* ── Step 3: Agent Substrate (ate-system) Control, Data & Cred Planes ───── */

export function AteSystemArchitectureSvg() {
  return (
    <svg
      viewBox="0 0 680 268"
      role="img"
      aria-label="Agent Substrate ate-system architecture installed onto GKE Worker Nodes: Control Plane (ate-api-server and postgres-0), Credential Plane (k8s-credential-provider), and Data Plane (atelet, atenet-router, atenet-egress) connected to kubectl-ate and Cloud Storage."
    >
      <defs>
        <Arrow id="ate-line" color={LINE} />
        <Arrow id="ate-acc" color={ACCENT} />
      </defs>

      {/* Left: kubectl-ate CLI */}
      <Box
        x={12}
        y={86}
        w={118}
        h={60}
        title="kubectl-ate"
        note="CLI plugin"
      />
      <line x1="130" y1="116" x2="152" y2="116" stroke={ACCENT} markerEnd="url(#ate-acc)" />

      {/* Center: GKE + ate-system box */}
      <rect
        x={154}
        y={12}
        width={376}
        height={244}
        rx="12"
        fill="var(--card)"
        stroke={ACCENT}
      />
      <text x={168} y={33} style={{ ...strong, fill: ACCENT }}>
        GKE Cluster · namespace: ate-system
      </text>
      <text x={516} y={33} textAnchor="end" style={mono}>
        v1.0.0
      </text>

      {/* Column 1: Substrate Control Plane */}
      <rect
        x={166}
        y={44}
        width={112}
        height={200}
        rx="9"
        fill="var(--overlay)"
        stroke={ACCENT}
      />
      <text x={222} y={62} textAnchor="middle" style={strong}>
        Control Plane
      </text>
      <text x={222} y={76} textAnchor="middle" style={faint}>
        0 etcd churn
      </text>
      <Box x={173} y={88} w={98} h={56} title="ate-api-server" note="Actor API" accent />
      <Box x={173} y={160} w={98} h={56} title="postgres-0" note="Actor state" />

      {/* Column 2: Credential Plane */}
      <rect
        x={286}
        y={44}
        width={112}
        height={200}
        rx="9"
        fill="var(--overlay)"
        stroke={LINE}
      />
      <text x={342} y={62} textAnchor="middle" style={strong}>
        Cred Plane
      </text>
      <text x={342} y={76} textAnchor="middle" style={faint}>
        outside sandbox
      </text>
      <Box
        x={293}
        y={184}
        w={98}
        h={50}
        title="k8s-cred"
        note="K8s Secrets"
      />

      {/* Column 3: Substrate Data Plane (adjacent to Cloud Storage) */}
      <rect
        x={406}
        y={44}
        width={112}
        height={200}
        rx="9"
        fill="var(--overlay)"
        stroke={ACCENT}
      />
      <text x={462} y={62} textAnchor="middle" style={strong}>
        Data Plane
      </text>
      <text x={462} y={76} textAnchor="middle" style={faint}>
        wake & proxy
      </text>
      <Box x={413} y={88} w={98} h={44} title="atelet" note="snapshots" accent />
      <Box x={413} y={138} w={98} h={44} title="atenet-router" note="HTTP / WS" />
      <Box x={413} y={188} w={98} h={44} title="atenet-egress" note="HTTPS proxy" />

      {/* Direct horizontal arrow: k8s-cred -> atenet-egress */}
      <line x1="391" y1="210" x2="411" y2="210" stroke={LINE} markerEnd="url(#ate-line)" />

      {/* Direct horizontal arrow: atelet <-> Cloud Storage */}
      <line x1="511" y1="110" x2="552" y2="110" stroke={ACCENT} markerEnd="url(#ate-acc)" />
      <Box
        x={554}
        y={76}
        w={114}
        h={68}
        title="Cloud Storage"
        note="gs://snapshot-..."
        accent
      />
    </svg>
  );
}

/* ── Step 4: Demo IAM, Secret Refresher & Gemini Platform Memory Bank ────── */

export function MemoryBankSetupSvg() {
  return (
    <svg
      viewBox="0 0 680 236"
      role="img"
      aria-label="Demo setup showing Workload Identity service account demo-gemini-sa and Artifact Registry demo-agents on the left, atespace agent-demo and Secret gemini-platform-creds in the middle, and Gemini Platform Memory Bank in us-central1 with Alice's 3 seeded facts on the right."
    >
      <defs>
        <Arrow id="mbs-line" color={LINE} />
        <Arrow id="mbs-acc" color={ACCENT} />
      </defs>

      {/* Column 1: GCP IAM & Artifact Registry */}
      <rect x={12} y={12} width={186} height={212} rx="12" fill="var(--card)" stroke={LINE} />
      <text x={26} y={34} style={strong}>
        1. Cloud IAM & Registry
      </text>
      <Box x={24} y={50} w={162} h={68} title="demo-gemini-sa" note="Workload Identity SA" />
      <Box x={24} y={134} w={162} h={68} title="demo-agents" note="Artifact Registry repo" />

      <line x1="186" y1="84" x2="218" y2="84" stroke={ACCENT} markerEnd="url(#mbs-acc)" />

      {/* Column 2: GKE agent-demo Secret Refresher */}
      <rect x={220} y={12} width={200} height={212} rx="12" fill="var(--card)" stroke={ACCENT} />
      <text x={234} y={34} style={{ ...strong, fill: ACCENT }}>
        2. GKE (agent-demo)
      </text>
      <Box
        x={232}
        y={50}
        w={176}
        h={68}
        title="token-refresher"
        note="0-credential-provider"
      />
      <Box
        x={232}
        y={134}
        w={176}
        h={68}
        title="gemini-platform-creds"
        note="K8s Secret · OAuth token"
        accent
      />
      <line x1="320" y1="118" x2="320" y2="132" stroke={ACCENT} markerEnd="url(#mbs-acc)" />

      {/* Column 3: Gemini Platform Memory Bank */}
      <rect x={442} y={12} width={226} height={212} rx="12" fill="var(--card)" stroke={ACCENT} />
      <text x={456} y={34} style={{ ...strong, fill: ACCENT }}>
        3. Memory Bank (us-central1)
      </text>
      <text x={456} y={50} style={faint}>
        substrate-demo-memory-bank · alice
      </text>
      <Box x={454} y={62} w={202} h={44} title="Fact #1 · Briefing Format" note="Notes + CSV + SVG chart" accent />
      <Box x={454} y={114} w={202} h={44} title="Fact #2 · Security" note="Zero-trust gVisor sandboxes" accent />
      <Box x={454} y={166} w={202} h={44} title="Fact #3 · Prod Stack" note="GKE Standard + Cloud SQL" accent />
    </svg>
  );
}

/* ── Step 4 & 5: Full GKE + 1-Warm-Pod Demo Topology ─────────────────────── */

export function DemoTopologySvg() {
  return (
    <svg
      viewBox="0 0 680 250"
      role="img"
      aria-label="Alice's ADK Research Agent and Bob's Antigravity CLI Coding Agent route through atenet-router onto a single warm gVisor Pod in GKE, snapshotting RAM and /workspace to Cloud Storage and authenticating to Gemini Platform through atenet-egress."
    >
      <defs>
        <Arrow id="dt-line" color={LINE} />
        <Arrow id="dt-acc" color={ACCENT} />
      </defs>

      <Box x={14} y={42} w={142} h={52} title="Alice (Research)" note="Google ADK · :9001" />
      <Box x={14} y={136} w={142} h={52} title="Bob (Software)" note="Antigravity agy · :9002" />

      <line x1="156" y1="68" x2="188" y2="104" stroke={ACCENT} markerEnd="url(#dt-acc)" />
      <line x1="156" y1="162" x2="188" y2="124" stroke={ACCENT} markerEnd="url(#dt-acc)" />

      {/* GKE Cluster Box */}
      <rect x={182} y={14} width={316} height={222} rx="12" fill="none" stroke={LINE} strokeDasharray="4 3" />
      <text x={196} y={34} style={strong}>
        GKE Cluster (substrate-demo)
      </text>
      <text x={484} y={34} textAnchor="end" style={faint}>
        ate-system
      </text>

      <Box x={196} y={90} w={114} h={50} title="atenet-router" note="wake + SSH tunnel" />
      <line x1="310" y1="115" x2="332" y2="115" stroke={ACCENT} markerEnd="url(#dt-acc)" />

      <Box
        x={334}
        y={84}
        w={150}
        h={62}
        title="1 Warm gVisor Pod"
        note="replicas: 1 · shared pool"
        accent
      />

      <Box
        x={334}
        y={174}
        w={150}
        h={48}
        title="atenet-egress"
        note="injects Workload ID token"
      />
      <line x1="409" y1="146" x2="409" y2="172" stroke={LINE} markerEnd="url(#dt-line)" />

      {/* External Managed GCP Services */}
      <line x1="484" y1="102" x2="518" y2="68" stroke={ACCENT} markerEnd="url(#dt-acc)" />
      <line x1="518" y1="78" x2="486" y2="112" stroke={ACCENT} markerEnd="url(#dt-acc)" />
      <Box
        x={520}
        y={34}
        w={146}
        h={58}
        title="Cloud Storage"
        note="pages.img + /workspace"
        accent
      />

      <line x1="484" y1="198" x2="518" y2="198" stroke={ACCENT} markerEnd="url(#dt-acc)" />
      <Box
        x={520}
        y={168}
        w={146}
        h={60}
        title="Gemini Platform"
        note="Models + Memory Bank"
      />
    </svg>
  );
}

/* ── Step 4: Dual Agent Container Cutaway -> Cloud Build ────────────────── */

export function DualContainerCutawaySvg({ built }: { built?: boolean }) {
  return (
    <svg
      viewBox="0 0 680 228"
      role="img"
      aria-label="Left: Alice's adk-researcher container running entrypoint.py, app.py with InMemorySessionService and /workspace/artifacts. Middle: Bob's antigravity-coder container running server.py, agy CLI, pytest, and git. Right: Cloud Build pushing @sha256 images to Artifact Registry."
    >
      <defs>
        <Arrow id="dc-line" color={LINE} />
        <Arrow id="dc-acc" color={ACCENT} />
      </defs>

      {/* Alice Container */}
      <rect x={14} y={14} width={218} height={198} rx="12" fill="var(--card)" stroke={ACCENT} />
      <text x={28} y={36} style={{ ...strong, fill: ACCENT }}>
        adk-researcher (Alice)
      </text>
      <text x={28} y={51} style={faint}>
        python:3.12-slim · port :80
      </text>
      <Box x={28} y={64} w={190} h={38} title="entrypoint.py" note="GCE_METADATA_HOST stub" />
      <Box x={28} y={110} w={190} h={42} title="app.py (Google ADK)" note="Memory Bank + RAM session" accent />
      <Box x={28} y={160} w={190} h={38} title="/workspace/artifacts" note="notes.md · csv · chart.svg" dashed />

      {/* Bob Container */}
      <rect x={248} y={14} width={218} height={198} rx="12" fill="var(--card)" stroke={LINE} />
      <text x={262} y={36} style={strong}>
        antigravity-coder (Bob)
      </text>
      <text x={262} y={51} style={faint}>
        debian:bookworm-slim · port :80
      </text>
      <Box x={262} y={64} w={190} h={38} title="server.py + metadata stub" note="HTTP :80 + WebSocket SSH" />
      <Box x={262} y={110} w={190} h={42} title="Antigravity CLI (agy)" note="pytest + git diff harness" />
      <Box x={262} y={160} w={190} h={38} title="/workspace/repo" note="auth.py · test_auth.py · fix.patch" dashed />

      <line x1="466" y1="113" x2="496" y2="113" stroke={ACCENT} strokeWidth="1.6" markerEnd="url(#dc-acc)" />

      {/* Push Built Images + Artifact Registry */}
      <Box
        x={498}
        y={56}
        w={168}
        h={50}
        title="docker tag + push"
        note="local build -> registry"
        accent
      />
      <line x1="582" y1="106" x2="582" y2="126" stroke={ACCENT} markerEnd="url(#dc-acc)" />
      <Box
        x={498}
        y={128}
        w={168}
        h={56}
        title="Artifact Registry"
        note={built ? 'pinned @sha256 ready ✓' : 'demo-agents/@sha256'}
        tone={built ? 'green' : 'default'}
      />
    </svg>
  );
}

/* ── Step 8: WorkerPool & ActorTemplates Architecture ───────────────────── */

export function WorkerPoolTemplatesSvg({ deployed }: { deployed?: boolean }) {
  return (
    <svg
      viewBox="0 0 680 232"
      role="img"
      aria-label="Left: 1-workerpool.yaml configures replicas: 1 warm gVisor Pod labeled workload: agent-session. Middle: ActorTemplates enable durableDir on /workspace and SNAPSHOT_FIDELITY_MEMORY for live RAM. Right: Alice and Bob Actors start SUSPENDED ($0 compute) in Cloud Storage with EgressPolicy attached."
    >
      <defs>
        <Arrow id="wpt-acc" color={ACCENT} />
      </defs>

      {/* Column 1: WorkerPool */}
      <rect x={12} y={14} width={190} height={204} rx="12" fill="var(--card)" stroke={LINE} />
      <text x={24} y={36} style={strong}>
        1. WorkerPool (K8s)
      </text>
      <text x={24} y={51} style={faint}>
        1-workerpool.yaml
      </text>
      <Box
        x={24}
        y={66}
        w={166}
        h={58}
        title="replicas: 1"
        note="1 shared warm Pod"
        accent
      />
      <Box
        x={24}
        y={138}
        w={166}
        h={62}
        title="sandboxClasses: gvisor"
        note="workload: agent-session"
      />

      {/* Arrow 1 -> 2 */}
      <line x1={202} y1={116} x2={222} y2={116} stroke={ACCENT} strokeWidth="1.6" markerEnd="url(#wpt-acc)" />

      {/* Column 2: ActorTemplates */}
      <rect x={226} y={14} width={232} height={204} rx="12" fill="var(--card)" stroke={ACCENT} />
      <text x={240} y={36} style={{ ...strong, fill: ACCENT }}>
        2. ActorTemplates
      </text>
      <text x={240} y={51} style={faint}>
        2-adk &amp; 3-antigravity YAML
      </text>
      <Box
        x={240}
        y={66}
        w={204}
        h={58}
        title="durableDir: {}"
        note="/workspace synced to GCS"
        accent
      />
      <Box
        x={240}
        y={138}
        w={204}
        h={62}
        title="SNAPSHOT_FIDELITY_MEMORY"
        note="live RAM -> pages.img.zstd"
        accent
      />

      {/* Arrow 2 -> 3 */}
      <line x1={458} y1={116} x2={478} y2={116} stroke={ACCENT} strokeWidth="1.6" markerEnd="url(#wpt-acc)" />

      {/* Column 3: Actors + EgressPolicy */}
      <rect x={482} y={14} width={186} height={204} rx="12" fill="var(--card)" stroke={LINE} />
      <text x={494} y={36} style={strong}>
        3. Actors (agent-demo)
      </text>
      <text x={494} y={51} style={faint}>
        + 4-gemini-egress-policy
      </text>
      <Box
        x={494}
        y={66}
        w={162}
        h={58}
        title="alice-research-adk"
        note={deployed ? 'SUSPENDED · $0 ✓' : 'SUSPENDED · $0 compute'}
        tone={deployed ? 'green' : 'default'}
      />
      <Box
        x={494}
        y={138}
        w={162}
        h={62}
        title="bob-antigravity"
        note={deployed ? 'SUSPENDED · $0 ✓' : 'SUSPENDED · $0 compute'}
        tone={deployed ? 'green' : 'default'}
      />
    </svg>
  );
}

/* ── Step 6: Live Reactive 1-Warm-Pod Multiplexer Visualizer ────────────── */

export interface MultiplexerVisualProps {
  podOwner: 'idle' | 'alice' | 'bob';
  workerPodName: string;
  aliceTurns: number;
  aliceSnapshotGcs: boolean;
  aliceArtifactCount: number;
  bobTurns: number;
  bobSnapshotGcs: boolean;
  bobTestsPassed: boolean;
}

export function LivePodMultiplexerSvg({
  podOwner,
  workerPodName,
  aliceTurns,
  aliceSnapshotGcs,
  aliceArtifactCount,
  bobTurns,
  bobSnapshotGcs,
  bobTestsPassed,
}: MultiplexerVisualProps) {
  const podTitle =
    podOwner === 'alice'
      ? `ALICE RUNNING (Turn ${aliceTurns})`
      : podOwner === 'bob'
        ? 'BOB RUNNING (agy + pytest)'
        : 'WARM POD FREE (0 MB tenant)';

  const podNote =
    podOwner === 'alice'
      ? `ADK RAM live · ${aliceArtifactCount} file(s) in /workspace`
      : podOwner === 'bob'
        ? bobTestsPassed
          ? '3 passed · fix.patch saved · 0 Alice files'
          : 'running pytest & patching auth.py'
        : 'ready for < 500ms snapshot thaw';

  const podTone = podOwner === 'idle' ? 'default' : podOwner === 'alice' ? 'accent' : 'green';

  return (
    <svg
      viewBox="0 0 680 236"
      role="img"
      aria-label={`Live state of single warm gVisor Pod ${workerPodName}. Current owner: ${podOwner}.`}
    >
      <defs>
        <Arrow id="mp-line" color={LINE} />
        <Arrow id="mp-acc" color={ACCENT} />
      </defs>

      {/* Left: Actors */}
      <Box
        x={14}
        y={34}
        w={186}
        h={64}
        title="alice-research-adk"
        note={
          podOwner === 'alice'
            ? `RUNNING · RAM turns = ${aliceTurns}`
            : `SUSPENDED · $0 compute`
        }
        tone={podOwner === 'alice' ? 'accent' : 'default'}
      />
      <Box
        x={14}
        y={136}
        w={186}
        h={64}
        title="bob-antigravity"
        note={
          podOwner === 'bob'
            ? `RUNNING · 3 pytest passed`
            : `SUSPENDED · $0 compute`
        }
        tone={podOwner === 'bob' ? 'green' : 'default'}
      />

      {/* Arrows to the single Warm Pod */}
      <line
        x1="200"
        y1="66"
        x2="236"
        y2="104"
        stroke={podOwner === 'alice' ? ACCENT : LINE}
        strokeWidth={podOwner === 'alice' ? 2 : 1}
        strokeDasharray={podOwner === 'alice' ? undefined : '4 3'}
        markerEnd={podOwner === 'alice' ? 'url(#mp-acc)' : 'url(#mp-line)'}
      />
      <line
        x1="200"
        y1="168"
        x2="236"
        y2="130"
        stroke={podOwner === 'bob' ? 'var(--green)' : LINE}
        strokeWidth={podOwner === 'bob' ? 2 : 1}
        strokeDasharray={podOwner === 'bob' ? undefined : '4 3'}
        markerEnd="url(#mp-line)"
      />

      {/* Center: The 1 Warm gVisor Pod */}
      <rect
        x={238}
        y={56}
        width={216}
        height={122}
        rx="12"
        fill="var(--overlay)"
        stroke={podOwner === 'idle' ? LINE : ACCENT}
      />
      <text x={346} y={76} textAnchor="middle" style={accentFaint}>
        WorkerPool · replicas: 1
      </text>
      <Box x={250} y={86} w={192} h={58} title={podTitle} note={podNote} tone={podTone} />
      <text x={346} y={164} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
        {workerPodName}
      </text>

      {/* Right: Cloud Storage Snapshot Rack */}
      <line x1="454" y1="98" x2="486" y2="74" stroke={ACCENT} markerEnd="url(#mp-acc)" />
      <line x1="486" y1="158" x2="454" y2="136" stroke={ACCENT} markerEnd="url(#mp-acc)" />

      <rect x={488} y={22} width={178} height={192} rx="12" fill="none" stroke={LINE} strokeDasharray="4 3" />
      <text x={502} y={44} style={strong}>
        Cloud Storage Bucket
      </text>
      <text x={502} y={58} style={faint}>
        pages.img + durableDir fs/
      </text>

      <Box
        x={502}
        y={72}
        w={150}
        h={56}
        title="Alice Snapshot"
        note={
          aliceSnapshotGcs
            ? `pages.img + ${aliceArtifactCount} file(s)`
            : 'golden template ready'
        }
        tone={aliceSnapshotGcs && podOwner !== 'alice' ? 'accent' : 'default'}
        dashed={!aliceSnapshotGcs}
      />
      <Box
        x={502}
        y={142}
        w={150}
        h={56}
        title="Bob Snapshot"
        note={
          bobSnapshotGcs
            ? 'pages.img + fix.patch'
            : bobTurns > 0
              ? 'live on Warm Pod'
              : 'golden template ready'
        }
        tone={bobSnapshotGcs && podOwner !== 'bob' ? 'green' : 'default'}
        dashed={!bobSnapshotGcs}
      />
    </svg>
  );
}

/* ── Step 7: 4-Pillar Recap Diagram ─────────────────────────────────────── */

export function FourPillarsRecapSvg() {
  const pillars: { num: string; title: string; lines: [string, string, string] }[] = [
    {
      num: '01 · ISOLATE',
      title: 'gVisor Sentry',
      lines: ['Traps untrusted Python,', 'bash & CLI syscalls', 'safely in user space.'],
    },
    {
      num: '02 · HIBERNATE',
      title: '< 500ms GCS Thaw',
      lines: ['Freezes live RAM and', '/workspace to GCS at', '$0 idle compute cost.'],
    },
    {
      num: '03 · ZERO-SECRETS',
      title: 'Egress Token Swap',
      lines: ['Blocks 169.254.169.254;', 'injects Workload ID', 'OAuth outside sandbox.'],
    },
    {
      num: '04 · ANY HARNESS',
      title: '1 Actor = 1 Session',
      lines: ['Multiplexes ADK, agy,', 'or any OCI container', 'onto 1 warm pool.'],
    },
  ];

  return (
    <svg
      viewBox="0 0 680 168"
      role="img"
      aria-label="Four takeaways of Agent Substrate: 1. Isolate with gVisor Sentry, 2. Hibernate with sub-500ms Cloud Storage snapshots, 3. Zero-Secrets Egress Token Swap, and 4. Any Agent Harness where 1 Actor equals 1 isolated session."
    >
      {pillars.map((p, idx) => {
        const x = 12 + idx * 166;
        return (
          <g key={p.num}>
            <rect
              x={x}
              y={12}
              width={158}
              height={144}
              rx="10"
              fill="color-mix(in srgb, var(--accent) 8%, var(--card))"
              stroke={idx === 1 || idx === 3 ? ACCENT : LINE}
            />
            <text x={x + 12} y={34} style={{ ...accentMono, fontSize: 9.5 }}>
              {p.num}
            </text>
            <text x={x + 12} y={58} style={strong}>
              {p.title}
            </text>
            <line x1={x + 12} y1={70} x2={x + 146} y2={70} stroke="var(--hairline)" />
            {p.lines.map((ln, li) => (
              <text key={ln} x={x + 12} y={92 + li * 18} style={label}>
                {ln}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
