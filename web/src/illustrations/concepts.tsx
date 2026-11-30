/* Step 1 conceptual figures, drawn in the discriminative-models-workshop house style:
   inline theme-aware SVGs, one core mental model per figure, --accent highlighting
   what Agent Substrate introduces, and interactive CodePopup inspection on ZeroSecretsEgress. */

import { useState } from 'react';
import {
  Arrow,
  Bar,
  Box,
  CodePopup,
  accentFaint,
  accentMono,
  faint,
  label,
  mono,
  strong,
} from './parts';

const LINE = 'var(--hairline-strong)';
const ACCENT = 'var(--accent)';

/* ── 1. Classic Kubernetes vs. Stateful 95%-Idle AI Agents ──────────────── */

export function ClassicK8sVsAgents() {
  const cols = [
    {
      x: 14,
      title: 'Deployment',
      sub: 'stateless web & APIs',
      pros: 'scales clones up & down',
      cons: 'holds no session RAM or files',
      tone: 'default' as const,
    },
    {
      x: 237,
      title: 'Knative / Serverless',
      sub: 'scale to zero',
      pros: '$0 compute while idle',
      cons: 'wipes RAM · pays cold-start boot',
      tone: 'amber' as const,
    },
    {
      x: 460,
      title: 'StatefulSet + PVC',
      sub: 'pinned databases',
      pros: 'keeps live memory & disk',
      cons: 'burns Node RAM 24/7 while idle',
      tone: 'red' as const,
    },
  ];

  const runBlock = (x1: number, x2: number, text: string) => (
    <g key={text}>
      <rect
        x={x1}
        y={192}
        width={x2 - x1}
        height={26}
        rx="5"
        fill="color-mix(in srgb, var(--accent) 18%, var(--card))"
        stroke={ACCENT}
      />
      <text x={(x1 + x2) / 2} y={209} textAnchor="middle" style={{ ...mono, fontSize: 10, fill: 'var(--fg)' }}>
        {text}
      </text>
    </g>
  );

  const waitSpan = (x1: number, x2: number, note: string) => (
    <g key={note + x1}>
      <line
        x1={x1 + 3}
        y1={205}
        x2={x2 - 5}
        y2={205}
        stroke={LINE}
        strokeDasharray="4 4"
        markerEnd="url(#ck-a)"
      />
      <text x={(x1 + x2) / 2} y={186} textAnchor="middle" style={faint}>
        {note}
      </text>
    </g>
  );

  return (
    <svg
      viewBox="0 0 680 286"
      role="img"
      aria-label="Three classic Kubernetes workload types compared against stateful AI agent sessions that hold live RAM and workspace files yet spend 95 percent of their lifetime waiting."
    >
      <defs>
        <Arrow id="ck-a" color={LINE} />
      </defs>

      {cols.map(c => (
        <g key={c.title}>
          <rect
            x={c.x}
            y={12}
            width={206}
            height={114}
            rx="10"
            fill="var(--card)"
            stroke={LINE}
          />
          <text x={c.x + 14} y={34} style={strong}>
            {c.title}
          </text>
          <text x={c.x + 14} y={50} style={faint}>
            {c.sub}
          </text>
          <text x={c.x + 14} y={78} style={label}>
            + {c.pros}
          </text>
          <text
            x={c.x + 14}
            y={100}
            style={{
              ...label,
              fill: c.tone === 'red' ? 'var(--red)' : c.tone === 'amber' ? 'var(--amber)' : 'var(--fg-muted)',
            }}
          >
            − {c.cons}
          </text>
        </g>
      ))}

      <line x1="14" y1="142" x2="666" y2="142" stroke="var(--hairline)" />

      <text x={14} y={164} style={{ ...strong, fill: ACCENT }}>
        Multi-turn AI agent session
      </text>
      <text x={222} y={164} style={faint}>
        holds Python RAM + cloned repo + local artifacts across turns, yet mostly waits
      </text>

      {runBlock(14, 76, 'Turn 1')}
      {waitSpan(76, 214, 'waiting on LLM / human')}
      {runBlock(214, 276, 'Turn 2')}
      {waitSpan(276, 418, 'human reads draft')}
      {runBlock(418, 480, 'Turn 3')}

      <text x={14} y={242} style={mono}>
        State across turns: InMemorySessionService · /workspace · .venv
      </text>

      <Bar x={488} y={190} width={104} value={0.05} name="Active CPU" win suffix="5%" />
      <Bar
        x={488}
        y={214}
        width={104}
        name="Idle RAM"
        value={0.95}
        suffix="95%"
        color="var(--red)"
      />
      <text x={14} y={268} style={accentFaint}>
        Agent Substrate snapshots the 95% idle gap flat to Cloud Storage ($0 compute) and thaws in &lt; 500 ms.
      </text>
    </svg>
  );
}

/* ── 2. Standard runc Container vs. gVisor User-Space Kernel Isolation ──── */

export function GvisorIsolation() {
  return (
    <svg
      viewBox="0 0 680 248"
      role="img"
      aria-label="Left: a standard runc container sends untrusted agent system calls directly to the shared Host Linux Kernel. Right: gVisor places its user-space Sentry kernel in between, trapping untrusted syscalls before they reach the host."
    >
      <defs>
        <Arrow id="gv-red" color="var(--red)" />
        <Arrow id="gv-acc" color={ACCENT} />
        <Arrow id="gv-line" color={LINE} />
      </defs>

      {/* Left: Standard runc */}
      <text x={20} y={24} style={strong}>
        Standard container (runc)
      </text>
      <text x={20} y={40} style={faint}>
        shares the Worker Node kernel directly
      </text>

      <Box x={20} y={56} w={156} h={52} title="Agent Pod" note="executes LLM python / bash" />
      <Box x={190} y={56} w={124} h={52} title="Neighbor Pod" note="co-tenant service" dashed />

      <line x1="98" y1="108" x2="98" y2="156" stroke="var(--red)" strokeWidth="1.6" markerEnd="url(#gv-red)" />
      <text x={106} y={136} style={{ ...mono, fill: 'var(--red)' }}>
        raw syscalls (300+)
      </text>
      <line x1="252" y1="108" x2="252" y2="156" stroke={LINE} markerEnd="url(#gv-line)" />

      <Box
        x={20}
        y={160}
        w={294}
        h={56}
        title="Shared Host Linux Kernel"
        note="one kernel bug or breakout compromises the node"
        tone="red"
      />

      <line x1="340" y1="16" x2="340" y2="232" stroke="var(--hairline)" />

      {/* Right: gVisor Sentry */}
      <text x={364} y={24} style={{ ...strong, fill: ACCENT }}>
        gVisor sandbox (Agent Sandbox)
      </text>
      <text x={364} y={40} style={faint}>
        intercepts syscalls in user-space Go
      </text>

      <Box x={364} y={54} w={296} h={46} title="Untrusted Agent Session" note="python · bash · git · pytest" />
      <line x1="512" y1="100" x2="512" y2="118" stroke={ACCENT} strokeWidth="1.6" markerEnd="url(#gv-acc)" />

      <Box
        x={364}
        y={120}
        w={296}
        h={50}
        title="gVisor Sentry (User-Space Kernel)"
        note="traps syscalls · self-contained memory image"
        accent
      />
      <line
        x1="512"
        y1="170"
        x2="512"
        y2="188"
        stroke={LINE}
        strokeDasharray="3 3"
        markerEnd="url(#gv-line)"
      />
      <text x={522} y={183} style={faint}>
        minimal host ABI
      </text>

      <Box x={364} y={190} w={296} h={42} title="Host Linux Kernel" note="isolated from untrusted agent code" />
    </svg>
  );
}

/* ── 3. Two Control Planes & Sub-500ms Wake-Up Fast Path ────────────────── */

export function TwoPlanesAndFastPath() {
  const fastSteps: [string, string, boolean][] = [
    ['1. atenet', 'holds HTTP request', false],
    ['2. ateapi', 'picks warm Pod', true],
    ['3. atelet', 'streams GCS snapshot', true],
    ['Live Actor', '< 500 ms · RAM intact', true],
  ];

  return (
    <svg
      viewBox="0 0 680 292"
      role="img"
      aria-label="Top: Control is split into steady Kubernetes managing the warm WorkerPool and high-speed ateapi plus Postgres tracking millions of Actors without touching etcd. Bottom: the sub-500ms wake-up fast path through atenet, ateapi, and atelet."
    >
      <defs>
        <Arrow id="tp-line" color={LINE} />
        <Arrow id="tp-acc" color={ACCENT} />
      </defs>

      {/* Top Left: K8s Plane */}
      <rect x={14} y={12} width={310} height={120} rx="12" fill="none" stroke={LINE} strokeDasharray="4 3" />
      <text x={28} y={34} style={strong}>
        Slow, steady plane · Kubernetes + etcd
      </text>
      <text x={28} y={49} style={faint}>
        manages warm capacity · zero per-turn churn
      </text>
      <Box x={28} y={64} w={132} h={52} title="WorkerPool" note="replicas: 1..N" />
      <line x1="160" y1="90" x2="176" y2="90" stroke={LINE} markerEnd="url(#tp-line)" />
      <Box x={178} y={64} w={132} h={52} title="Warm gVisor Pods" note="ready sandboxes" />

      {/* Top Right: Substrate Plane */}
      <rect
        x={344}
        y={12}
        width={322}
        height={120}
        rx="12"
        fill="color-mix(in srgb, var(--accent) 6%, transparent)"
        stroke={ACCENT}
        strokeDasharray="4 3"
      />
      <text x={358} y={34} style={{ ...strong, fill: ACCENT }}>
        Fast session plane · ateapi + Postgres
      </text>
      <text x={358} y={49} style={faint}>
        tracks millions of sessions · never touches etcd
      </text>
      <Box x={358} y={64} w={136} h={52} title="ActorTemplate" note="any OCI container" accent />
      <line x1="494" y1="90" x2="510" y2="90" stroke={ACCENT} markerEnd="url(#tp-acc)" />
      <Box x={512} y={64} w={140} h={52} title="Actors (1 = 1 user)" note="Alice · Bob · ..." accent />

      <line x1="14" y1="150" x2="666" y2="150" stroke="var(--hairline)" />

      {/* Bottom: Wake-up fast path */}
      <text x={14} y={172} style={strong}>
        Sub-500ms wake-up fast path
      </text>
      <text x={212} y={172} style={faint}>
        bypasses kube-scheduler · restores memory + /workspace from Cloud Storage
      </text>

      <text x={14} y={219} style={mono}>
        POST :80
      </text>
      <line x1="72" y1="215" x2="88" y2="215" stroke={ACCENT} markerEnd="url(#tp-acc)" />

      {fastSteps.map(([title, note, isAcc], idx) => {
        const x = 90 + idx * 146;
        return (
          <g key={title}>
            <Box x={x} y={190} w={130} h={50} title={title} note={note} accent={isAcc} />
            {idx < fastSteps.length - 1 && (
              <line
                x1={x + 130}
                y1={215}
                x2={x + 144}
                y2={215}
                stroke={ACCENT}
                markerEnd="url(#tp-acc)"
              />
            )}
          </g>
        );
      })}

      <text x={14} y={266} style={faint}>
        When idle: atelet freezes pages.img (RAM) + durableDir (/workspace) to Cloud Storage, freeing the Warm Pod.
      </text>
    </svg>
  );
}

/* ── 4. Multi-Tenant Metadata Block & Zero-Secrets Egress Swap ──────────── */

const INSIDE_SANDBOX_HTTP = `# 1. Inside gVisor Actor: 169.254.169.254 is blocked (multi-tenant WorkerPod)
#    entrypoint.py answers google.auth.default() on GCE_METADATA_HOST=127.0.0.1:18321:
GET http://127.0.0.1:18321/computeMetadata/v1/instance/service-accounts/default/token
Metadata-Flavor: Google

HTTP/1.1 200 OK
{"access_token": "placeholder-injected-by-atenet-egress", "expires_in": 86400, "token_type": "Bearer"}

# 2. Unmodified Google ADK / Antigravity CLI sends outbound HTTPS with dummy header:
POST https://us-central1-aiplatform.googleapis.com/v1beta1/.../memories:retrieve
Authorization: Bearer placeholder-injected-by-atenet-egress`;

const EGRESS_SWAP_HTTP = `# 3. Outside the gVisor sandbox, atenet-egress matches EgressPolicy:
rules:
  - https:
      hostnames: [aiplatform.googleapis.com, us-central1-aiplatform.googleapis.com]
      effects:
        replaceHeaders:
          - header: Authorization
            prefix: "Bearer "
            credentialUri: ate-secret://k8s.io/default/agent-demo/gemini-platform-creds/token

# 4. Outbound request arriving at Gemini Platform carries a fresh Workload Identity token:
POST https://us-central1-aiplatform.googleapis.com/v1beta1/.../memories:retrieve
Authorization: Bearer ya29.c.c0ASRK0Gb_fresh_short_lived_workload_identity_token...`;

export function ZeroSecretsEgress() {
  const [popup, setPopup] = useState<'' | 'inside' | 'egress'>('');

  return (
    <>
      <svg
        viewBox="0 0 680 264"
        role="img"
        aria-label="Inside the multi-tenant gVisor sandbox, GKE metadata 169.254.169.254 is blocked. entrypoint.py returns a dummy placeholder token so unmodified SDKs send the HTTPS call, and atenet-egress outside the sandbox swaps in a real GKE Workload Identity token from a Kubernetes Secret."
      >
        <defs>
          <Arrow id="zs-line" color={LINE} />
          <Arrow id="zs-acc" color={ACCENT} />
        </defs>

        {/* Left: Inside gVisor Sandbox */}
        <rect x={14} y={14} width={246} height={206} rx="12" fill="none" stroke={LINE} strokeDasharray="4 3" />
        <text x={28} y={36} style={strong}>
          Inside gVisor Actor
        </text>
        <text x={28} y={51} style={faint}>
          0 GCP keys in RAM or GCS snapshots
        </text>

        <Box x={28} y={64} w={218} h={40} title="169.254.169.254 blocked" note="prevents stealing WorkerPod IAM" tone="red" />
        <Box x={28} y={114} w={218} h={42} title="entrypoint.py (:18321)" note="GCE_METADATA_HOST stub" />
        <Box x={28} y={166} w={218} h={42} title="Unmodified ADK / agy CLI" note="sends dummy Bearer header" />

        {/* Outbound arrow + clickable Inside card */}
        <g
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => setPopup('inside')}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setPopup('inside')}
        >
          <rect x={274} y={36} width={178} height={58} rx="8" fill="var(--overlay)" stroke="var(--hairline)" />
          <text x={286} y={55} style={faint}>
            sandbox header
          </text>
          <text x={440} y={55} textAnchor="end" style={accentFaint}>
            show ⤢
          </text>
          <text x={286} y={77} style={mono}>
            Bearer: placeholder…
          </text>
        </g>

        <line x1="260" y1="186" x2="292" y2="144" stroke={LINE} markerEnd="url(#zs-line)" />

        {/* Center: atenet-egress + K8s Secret */}
        <Box x={294} y={116} w={172} h={52} title="atenet-egress" note="TLS header swap proxy" accent />
        <Box
          x={294}
          y={184}
          w={172}
          h={46}
          title="K8s Secret"
          note="Workload ID · gemini-creds"
          dashed
        />
        <line x1="380" y1="184" x2="380" y2="170" stroke={ACCENT} markerEnd="url(#zs-acc)" />

        {/* Clickable Swapped card */}
        <g
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => setPopup('egress')}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setPopup('egress')}
        >
          <rect x={468} y={36} width={198} height={58} rx="8" fill="var(--overlay)" stroke={ACCENT} />
          <text x={480} y={55} style={accentFaint}>
            swapped header
          </text>
          <text x={654} y={55} textAnchor="end" style={accentFaint}>
            show ⤢
          </text>
          <text x={480} y={77} style={accentMono}>
            Bearer: ya29.fresh_oauth…
          </text>
        </g>

        <line x1="466" y1="142" x2="498" y2="142" stroke={ACCENT} strokeWidth="1.6" markerEnd="url(#zs-acc)" />

        {/* Right: Gemini Platform */}
        <Box
          x={500}
          y={116}
          w={166}
          h={52}
          title="Gemini Platform"
          note="Models + Memory Bank"
          accent
        />
      </svg>

      {popup === 'inside' && (
        <CodePopup
          title="Inside gVisor Sandbox — Placeholder Metadata & Outbound Header"
          code={INSIDE_SANDBOX_HTTP}
          onClose={() => setPopup('')}
        />
      )}
      {popup === 'egress' && (
        <CodePopup
          title="Outside Sandbox — EgressPolicy & Workload Identity Token Swap"
          code={EGRESS_SWAP_HTTP}
          onClose={() => setPopup('')}
        />
      )}
    </>
  );
}
