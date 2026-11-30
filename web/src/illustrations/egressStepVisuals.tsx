import { Arrow, Box, accentFaint, faint, strong } from './parts';

const LINE = 'var(--hairline-strong)';
const ACCENT = 'var(--accent)';
const GREEN = 'var(--green)';

function StepFlowArrow({
  d,
  active,
  color = ACCENT,
  markerId,
}: {
  d: string;
  active: boolean;
  color?: string;
  markerId: string;
}) {
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeDasharray={active ? '5 4' : undefined}
        markerEnd={`url(#${markerId})`}
      >
        {active && (
          <animate
            attributeName="stroke-dashoffset"
            from="18"
            to="0"
            dur="0.65s"
            repeatCount="indefinite"
          />
        )}
      </path>
      <circle r="3" fill={color}>
        <animateMotion dur="1.4s" repeatCount="indefinite" path={d} />
      </circle>
    </g>
  );
}

/* ── Card 1: 0-credential-provider.yaml (Workload Identity -> Secret) ────── */

export function EgressCredRefresherSvg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const toneColor = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 132"
      role="img"
      aria-label="0-credential-provider.yaml binds GCP service account demo-gemini-sa via Workload Identity to gemini-token-refresher outside gVisor, writing fresh OAuth tokens into Secret gemini-platform-creds."
    >
      <defs>
        <Arrow id="ec1-acc" color={ACCENT} />
        <Arrow id="ec1-done" color={toneColor} />
      </defs>

      <text x={14} y={18} style={faint}>
        Outside gVisor sandbox · Workload Identity mints fresh OAuth tokens into a K8s Secret
      </text>

      <Box
        x={12}
        y={34}
        w={176}
        h={78}
        title="demo-gemini-sa"
        note="GCP IAM Service Account"
      />

      <StepFlowArrow
        d="M 188 73 L 228 73"
        active={Boolean(busy || !done)}
        color={ACCENT}
        markerId="ec1-acc"
      />

      <Box
        x={230}
        y={34}
        w={182}
        h={78}
        title="gemini-token-refresher"
        note="refreshes token every 30m"
        accent
      />

      <StepFlowArrow
        d="M 412 73 L 450 73"
        active={Boolean(busy || done)}
        color={toneColor}
        markerId="ec1-done"
      />

      <Box
        x={452}
        y={34}
        w={176}
        h={78}
        title="gemini-platform-creds"
        note={done ? 'K8s Secret · fresh ya29 ✓' : 'K8s Secret (agent-demo)'}
        tone={done ? 'green' : 'accent'}
      />
    </svg>
  );
}

/* ── Card 2: Test entrypoint.py Stub & Validate 4-gemini-egress-policy.yaml ─ */

export function EgressVerifyStubSvg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const rightColor = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 148"
      role="img"
      aria-label="Inside gVisor, Google SDK queries entrypoint.py on 127.0.0.1:18321/token and receives a dummy placeholder token; outside gVisor, 4-gemini-egress-policy.yaml instructs atenet-egress to replace Authorization with the real token."
    >
      <defs>
        <Arrow id="ec2-acc" color={ACCENT} />
        <Arrow id="ec2-done" color={rightColor} />
      </defs>

      {/* Left: Inside gVisor Sandbox */}
      <rect
        x={12}
        y={12}
        width={300}
        height={124}
        rx="10"
        fill="var(--card)"
        stroke={LINE}
        strokeDasharray="4 3"
      />
      <text x={24} y={32} style={strong}>
        Inside gVisor (0 real GCP secrets)
      </text>
      <Box
        x={24}
        y={46}
        w={122}
        h={74}
        title="SDK / agy CLI"
        note="GET :18321/token"
      />
      <StepFlowArrow
        d="M 146 83 L 170 83"
        active={Boolean(busy || !done)}
        color={ACCENT}
        markerId="ec2-acc"
      />
      <Box
        x={172}
        y={46}
        w={126}
        h={74}
        title="entrypoint.py"
        note='"placeholder-..."'
        accent
      />

      {/* Boundary Arrow */}
      <StepFlowArrow
        d="M 312 83 L 348 83"
        active={Boolean(busy || done)}
        color={rightColor}
        markerId="ec2-done"
      />

      {/* Right: Outside Sandbox EgressPolicy */}
      <rect
        x={350}
        y={12}
        width={278}
        height={124}
        rx="10"
        fill="var(--card)"
        stroke={done ? GREEN : ACCENT}
      />
      <text x={364} y={32} style={accentFaint}>
        4-gemini-egress-policy.yaml
      </text>
      <Box
        x={364}
        y={46}
        w={250}
        h={74}
        title="atenet-egress header swap"
        note={
          done
            ? '3 Gemini hosts -> ate-secret ✓'
            : '*aiplatform.googleapis.com -> Secret'
        }
        tone={done ? 'green' : 'accent'}
      />
    </svg>
  );
}

/* ── Card 3: Tag & Push Built Images to Artifact Registry ────────────────── */

export function EgressPushImagesSvg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const outColor = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 148"
      role="img"
      aria-label="Tags antigravity-coder:local and adk-researcher:local built in Steps 5 and 6 and pushes both images to Google Artifact Registry demo-agents with pinned sha256 digests."
    >
      <defs>
        <Arrow id="ec3-acc" color={ACCENT} />
        <Arrow id="ec3-done" color={outColor} />
      </defs>

      <text x={14} y={18} style={faint}>
        Built in Steps 5 &amp; 6
      </text>

      <Box
        x={12}
        y={28}
        w={188}
        h={48}
        title="antigravity-coder:local"
        note="Bob · agy + server.py"
      />
      <Box
        x={12}
        y={86}
        w={188}
        h={48}
        title="adk-researcher:local"
        note="Alice · ADK + entrypoint.py"
      />

      <StepFlowArrow
        d="M 200 52 L 240 72"
        active={Boolean(busy || !done)}
        color={ACCENT}
        markerId="ec3-acc"
      />
      <StepFlowArrow
        d="M 200 110 L 240 90"
        active={Boolean(busy || !done)}
        color={ACCENT}
        markerId="ec3-acc"
      />

      <Box
        x={242}
        y={46}
        w={154}
        h={70}
        title="docker tag + push"
        note="pkg.dev Docker auth"
        accent
      />

      <StepFlowArrow
        d="M 396 81 L 436 81"
        active={Boolean(busy || done)}
        color={outColor}
        markerId="ec3-done"
      />

      <rect
        x={438}
        y={22}
        width={190}
        height={114}
        rx="10"
        fill="var(--card)"
        stroke={done ? GREEN : LINE}
      />
      <text x={452} y={42} style={strong}>
        Artifact Registry
      </text>
      <Box
        x={450}
        y={52}
        w={166}
        h={70}
        title="demo-agents"
        note={done ? 'both @sha256 digests ✓' : 'antigravity & adk :v1'}
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}
