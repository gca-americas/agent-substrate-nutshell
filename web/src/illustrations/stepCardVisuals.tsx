import { Arrow, Box, accentFaint, faint, mono } from './parts';

const LINE = 'var(--hairline-strong)';
const ACCENT = 'var(--accent)';
const GREEN = 'var(--green)';

function CardFlow({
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
        <animateMotion dur="1.3s" repeatCount="indefinite" path={d} />
      </circle>
    </g>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEPS 5 & 6: DOCKER BUILD / RUN / QUERY / STOP ILLUSTRATIONS
   ═══════════════════════════════════════════════════════════════════════════ */

export function DockerBuildStepSvg({
  agent,
  busy,
  done,
}: {
  agent: 'bob' | 'alice';
  busy?: boolean;
  done?: boolean;
}) {
  const isBob = agent === 'bob';
  const col = done ? GREEN : ACCENT;
  const id = `db-${agent}`;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label={`Docker build diagram packaging ${isBob ? "Bob's antigravity-coder" : "Alice's adk-researcher"} directory into a local container image.`}
    >
      <defs>
        <Arrow id={`${id}-a`} color={ACCENT} />
        <Arrow id={`${id}-d`} color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        {isBob
          ? 'Packages debian:bookworm-slim + agy CLI + server.py into a local image'
          : 'Packages python:3.12-slim + google-adk + entrypoint.py + app.py into a local image'}
      </text>
      <Box
        x={12}
        y={32}
        w={190}
        h={78}
        title={isBob ? 'antigravity-coder/' : 'adk-researcher/'}
        note={isBob ? 'Dockerfile · server.py · ws_sshd' : 'Dockerfile · app.py · entrypoint'}
      />
      <CardFlow d="M 202 71 L 240 71" active={Boolean(busy || !done)} color={ACCENT} markerId={`${id}-a`} />
      <Box
        x={242}
        y={32}
        w={156}
        h={78}
        title="docker build"
        note={isBob ? 'installs agy + pytest' : 'pip install google-adk'}
        accent
      />
      <CardFlow d="M 398 71 L 436 71" active={Boolean(busy || done)} color={col} markerId={`${id}-d`} />
      <Box
        x={438}
        y={32}
        w={190}
        h={78}
        title={isBob ? 'antigravity-coder:local' : 'adk-researcher:local'}
        note={done ? 'local image ready ✓' : 'tagged on local daemon'}
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}

export function DockerRunStepSvg({
  agent,
  busy,
  done,
}: {
  agent: 'bob' | 'alice';
  busy?: boolean;
  done?: boolean;
}) {
  const isBob = agent === 'bob';
  const col = done ? GREEN : ACCENT;
  const id = `dr-${agent}`;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label={`Docker run diagram booting ${isBob ? 'bob-local on :18082' : 'alice-local on :18081'} connected to Cloud Shell metadata proxy.`}
    >
      <defs>
        <Arrow id={`${id}-a`} color={ACCENT} />
        <Arrow id={`${id}-d`} color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        Boots the container on host networking so it can reach Cloud Shell&apos;s session metadata proxy
      </text>
      <Box
        x={12}
        y={32}
        w={184}
        h={78}
        title={isBob ? 'antigravity-coder:local' : 'adk-researcher:local'}
        note={isBob ? 'CMD server.py' : 'python3 /app/app.py'}
      />
      <CardFlow d="M 196 71 L 232 71" active={Boolean(busy || !done)} color={ACCENT} markerId={`${id}-a`} />
      <Box
        x={234}
        y={32}
        w={182}
        h={78}
        title={isBob ? 'bob-local (:18082)' : 'alice-local (:18081)'}
        note={done ? 'GET /readyz -> ok ✓' : 'HTTP server listening'}
        tone={done ? 'green' : 'accent'}
      />
      <CardFlow d="M 416 71 L 452 71" active={Boolean(busy || done)} color={col} markerId={`${id}-d`} />
      <Box
        x={454}
        y={32}
        w={174}
        h={78}
        title="Host Metadata Proxy"
        note="GCE_METADATA_HOST (exposed!)"
        dashed
      />
    </svg>
  );
}

export function DockerBobQuerySvg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label="HTTP POST to :18082 invokes Antigravity CLI agy against Gemini Platform, fixes auth.py, passes pytest, and writes fix.patch."
    >
      <defs>
        <Arrow id="dbq-a" color={ACCENT} />
        <Arrow id="dbq-d" color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        POST / triggers agy inside /workspace/repo -&gt; fixes auth.py, runs pytest, saves fix.patch
      </text>
      <Box x={12} y={32} w={166} h={78} title="curl POST :18082" note="fix auth.py prompt" />
      <CardFlow d="M 178 71 L 214 71" active={Boolean(busy || !done)} color={ACCENT} markerId="dbq-a" />
      <Box
        x={216}
        y={32}
        w={208}
        h={78}
        title="bob-local · agy CLI"
        note={done ? '3 pytest passed · fix.patch ✓' : 'edits auth.py + runs pytest'}
        tone={done ? 'green' : 'accent'}
      />
      <CardFlow d="M 424 71 L 460 71" active={Boolean(busy || done)} color={col} markerId="dbq-d" />
      <Box
        x={462}
        y={32}
        w={166}
        h={78}
        title="Gemini Platform"
        note="holds host token: true"
      />
    </svg>
  );
}

export function DockerAliceTurn1Svg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label="Turn 1 sends HTTP POST to alice-local on :18081, recalling Acme FinTech facts from Memory Bank and saving 1-research-notes.md."
    >
      <defs>
        <Arrow id="dat1-a" color={ACCENT} />
        <Arrow id="dat1-d" color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        Turn 1 recalls 3 Acme FinTech facts from Memory Bank and writes 1-research-notes.md
      </text>
      <Box x={12} y={32} w={162} h={78} title="curl POST :18081" note="Turn 1 prompt" />
      <CardFlow d="M 174 71 L 210 71" active={Boolean(busy || !done)} color={ACCENT} markerId="dat1-a" />
      <Box
        x={212}
        y={32}
        w={212}
        h={78}
        title="alice-local (ADK Runner)"
        note={done ? 'RAM turns: 1 · notes.md ✓' : 'InMemorySessionService'}
        tone={done ? 'green' : 'accent'}
      />
      <CardFlow d="M 424 71 L 460 71" active={Boolean(busy || done)} color={col} markerId="dat1-d" />
      <Box
        x={462}
        y={32}
        w={166}
        h={78}
        title="Gemini Platform"
        note="Memory Bank + Models"
      />
    </svg>
  );
}

export function DockerAliceTurn2Svg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label="Turn 2 reuses Alice's in-RAM InMemorySessionService history from Turn 1 to generate 2-comparison.csv in /workspace/artifacts."
    >
      <defs>
        <Arrow id="dat2-a" color={ACCENT} />
        <Arrow id="dat2-d" color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        Turn 2 reuses Turn 1 context held in Python RAM and writes 2-comparison.csv
      </text>
      <Box x={12} y={32} w={162} h={78} title="curl POST :18081" note="Turn 2 prompt" />
      <CardFlow d="M 174 71 L 210 71" active={Boolean(busy || !done)} color={ACCENT} markerId="dat2-a" />
      <Box
        x={212}
        y={32}
        w={206}
        h={78}
        title="InMemorySessionService"
        note={done ? 'turns_in_live_ram: 2 ✓' : 'Turn 1 context in RAM'}
        tone={done ? 'green' : 'accent'}
      />
      <CardFlow d="M 418 71 L 454 71" active={Boolean(busy || done)} color={col} markerId="dat2-d" />
      <Box
        x={456}
        y={32}
        w={172}
        h={78}
        title="/workspace/artifacts"
        note={done ? 'notes.md + 2-comparison.csv ✓' : 'writes 2-comparison.csv'}
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}

export function DockerStopStepSvg({
  agent,
  busy,
  done,
}: {
  agent: 'bob' | 'alice';
  busy?: boolean;
  done?: boolean;
}) {
  const isBob = agent === 'bob';
  const col = done ? GREEN : ACCENT;
  const id = `ds-${agent}`;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label={`Docker stop removes ${isBob ? 'bob-local' : 'alice-local'} and wipes ephemeral container memory and files.`}
    >
      <defs>
        <Arrow id={`${id}-a`} color={ACCENT} />
        <Arrow id={`${id}-d`} color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        {isBob
          ? 'Stops and removes bob-local (plain Docker discards container RAM & repo changes)'
          : 'Stops alice-local — plain Docker wipes InMemorySessionService RAM & /workspace!'}
      </text>
      <Box
        x={12}
        y={32}
        w={176}
        h={78}
        title={isBob ? 'docker stop bob-local' : 'docker stop alice-local'}
        note="SIGTERM + --rm"
      />
      <CardFlow d="M 188 71 L 226 71" active={Boolean(busy || !done)} color={ACCENT} markerId={`${id}-a`} />
      <Box
        x={228}
        y={32}
        w={184}
        h={78}
        title={isBob ? 'bob-local removed' : 'alice-local removed'}
        note={done ? 'container cleaned up ✓' : 'releases host port'}
        tone={done ? 'green' : 'accent'}
      />
      <CardFlow d="M 412 71 L 450 71" active={Boolean(busy || done)} color={col} markerId={`${id}-d`} />
      <Box
        x={452}
        y={32}
        w={176}
        h={78}
        title="RAM & Disk Wiped"
        note="solved by GCS snapshots!"
        dashed
      />
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP 8: WORKERPOOL & ACTORTEMPLATES STEP-CARD ILLUSTRATIONS
   ═══════════════════════════════════════════════════════════════════════════ */

export function TemplateWorkerPoolStepSvg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label="kubectl apply 1-workerpool.yaml provisions a steady 1-Pod warm gVisor WorkerPool in namespace agent-demo."
    >
      <defs>
        <Arrow id="twp-a" color={ACCENT} />
        <Arrow id="twp-d" color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        Kubernetes starts 1 warm gVisor Pod (replicas: 1) ready to host any matching Actor session
      </text>
      <Box x={12} y={32} w={180} h={78} title="1-workerpool.yaml" note="replicas: 1 · gvisor" />
      <CardFlow d="M 192 71 L 230 71" active={Boolean(busy || !done)} color={ACCENT} markerId="twp-a" />
      <Box
        x={232}
        y={32}
        w={176}
        h={78}
        title="ate-controller"
        note="manages WorkerPool"
        accent
      />
      <CardFlow d="M 408 71 L 446 71" active={Boolean(busy || done)} color={col} markerId="twp-d" />
      <Box
        x={448}
        y={32}
        w={180}
        h={78}
        title="1 Warm gVisor Pod"
        note={done ? 'Running · warm & idle ✓' : 'workload: agent-session'}
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}

export function TemplateActorsStepSvg({
  busy,
  done,
}: {
  busy?: boolean;
  done?: boolean;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 136"
      role="img"
      aria-label="Registers golden snapshots for Alice and Bob ActorTemplates, creates both Actors in SUSPENDED state at $0 compute, and attaches 4-gemini-egress-policy.yaml."
    >
      <defs>
        <Arrow id="tas-a" color={ACCENT} />
        <Arrow id="tas-d" color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        Builds golden snapshots in GCS, creates both Actors (SUSPENDED · $0), &amp; attaches EgressPolicy
      </text>
      <Box
        x={12}
        y={32}
        w={186}
        h={86}
        title="2-adk &amp; 3-antigravity"
        note="durableDir + MEMORY"
      />
      <CardFlow d="M 198 75 L 234 75" active={Boolean(busy || !done)} color={ACCENT} markerId="tas-a" />
      <Box
        x={236}
        y={32}
        w={172}
        h={86}
        title="ate-api + GCS"
        note="+ 4-gemini-egress-policy"
        accent
      />
      <CardFlow d="M 408 56 L 446 56" active={Boolean(busy || done)} color={col} markerId="tas-d" />
      <CardFlow d="M 408 96 L 446 96" active={Boolean(busy || done)} color={col} markerId="tas-d" />
      <Box
        x={448}
        y={30}
        w={180}
        h={42}
        title="alice-research-adk"
        note={done ? 'SUSPENDED · $0 ✓' : 'SUSPENDED · $0'}
        tone={done ? 'green' : 'default'}
      />
      <Box
        x={448}
        y={80}
        w={180}
        h={42}
        title="bob-antigravity"
        note={done ? 'SUSPENDED · $0 ✓' : 'SUSPENDED · $0'}
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP 9: 6 PER-STEP MULTIPLEX MOVEMENT ILLUSTRATIONS (ACTS 1, 2, & 3)
   ═══════════════════════════════════════════════════════════════════════════ */

export function MultiplexCard1AliceWakeSvg({
  busy,
  done,
  pod,
}: {
  busy?: boolean;
  done?: boolean;
  pod: string;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 144"
      role="img"
      aria-label="Step 1 movement: HTTP POST to :9001 wakes Alice on the single warm gVisor Pod, recalls Memory Bank facts, and writes 1-research-notes.md."
    >
      <defs>
        <Arrow id="mc1-a" color={ACCENT} />
        <Arrow id="mc1-d" color={col} />
      </defs>
      <text x={14} y={18} style={accentFaint}>
        Movement: HTTP :9001 -&gt; atenet-router wakes Alice on the 1 Warm Pod -&gt; Memory Bank recall
      </text>
      <Box x={12} y={34} w={156} h={80} title="POST :9001 (Turn 1)" note="atenet-router wake" accent />
      <CardFlow d="M 168 74 L 206 74" active={Boolean(busy || !done)} color={ACCENT} markerId="mc1-a" />
      <rect x={208} y={28} width={224} height={94} rx="10" fill="var(--card)" stroke={col} />
      <Box
        x={220}
        y={38}
        w={200}
        h={58}
        title="ALICE ON WARM POD"
        note={done ? 'RAM turns: 1 · 1-research-notes.md ✓' : 'claims warm gVisor Pod'}
        tone={done ? 'green' : 'accent'}
      />
      <text x={320} y={113} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
        {pod}
      </text>
      <CardFlow d="M 432 74 L 470 74" active={Boolean(busy || done)} color={col} markerId="mc1-d" />
      <Box
        x={472}
        y={34}
        w={156}
        h={80}
        title="Memory Bank + LLM"
        note="3 Acme facts via egress"
        tone={done ? 'green' : 'accent'}
      />
    </svg>
  );
}

export function MultiplexCard2AliceTurn2Svg({
  busy,
  done,
  pod,
}: {
  busy?: boolean;
  done?: boolean;
  pod: string;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 144"
      role="img"
      aria-label="Step 2 movement: Turn 2 hits Alice already live in RAM on the warm Pod and writes 2-comparison.csv to /workspace/artifacts."
    >
      <defs>
        <Arrow id="mc2-a" color={ACCENT} />
        <Arrow id="mc2-d" color={col} />
      </defs>
      <text x={14} y={18} style={accentFaint}>
        Movement: Turn 2 hits Alice already warm in Python RAM -&gt; writes 2-comparison.csv
      </text>
      <Box x={12} y={34} w={156} h={80} title="POST :9001 (Turn 2)" note="0ms wake (already hot)" accent />
      <CardFlow d="M 168 74 L 206 74" active={Boolean(busy || !done)} color={ACCENT} markerId="mc2-a" />
      <rect x={208} y={28} width={224} height={94} rx="10" fill="var(--card)" stroke={col} />
      <Box
        x={220}
        y={38}
        w={200}
        h={58}
        title="InMemorySessionService"
        note={done ? 'turns_in_live_ram: 2 ✓' : 'Turn 1 context in RAM'}
        tone={done ? 'green' : 'accent'}
      />
      <text x={320} y={113} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
        {pod}
      </text>
      <CardFlow d="M 432 74 L 470 74" active={Boolean(busy || done)} color={col} markerId="mc2-d" />
      <Box
        x={472}
        y={34}
        w={156}
        h={80}
        title="/workspace/artifacts"
        note={done ? 'notes.md + comparison.csv ✓' : 'durableDir volume'}
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}

export function MultiplexCard3AliceSuspendSvg({
  busy,
  done,
  pod,
}: {
  busy?: boolean;
  done?: boolean;
  pod: string;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 144"
      role="img"
      aria-label="Step 3 movement: kubectl ate suspend streams Alice's live RAM pages and /workspace files to Cloud Storage, freeing the warm Pod."
    >
      <defs>
        <Arrow id="mc3-a" color={ACCENT} />
        <Arrow id="mc3-d" color={col} />
      </defs>
      <text x={14} y={18} style={accentFaint}>
        Movement: Freezes Alice&apos;s live RAM + /workspace into Cloud Storage -&gt; Warm Pod becomes FREE
      </text>
      <Box x={12} y={34} w={156} h={80} title="kubectl ate suspend" note="alice-research-adk" />
      <CardFlow d="M 168 74 L 206 74" active={Boolean(busy || !done)} color={ACCENT} markerId="mc3-a" />
      <rect x={208} y={28} width={212} height={94} rx="10" fill="var(--card)" stroke={LINE} />
      <Box
        x={220}
        y={38}
        w={188}
        h={58}
        title={done ? 'WARM POD FREE (0 MB)' : 'Checkpointing RAM...'}
        note={done ? 'ready for Bob ✓' : 'flushes memory + fs'}
      />
      <text x={314} y={113} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
        {pod}
      </text>
      <CardFlow d="M 420 74 L 460 74" active={true} color={col} markerId="mc3-d" />
      <Box
        x={462}
        y={34}
        w={166}
        h={80}
        title="Cloud Storage ($0)"
        note={done ? 'pages.img.zstd + fs/ ✓' : 'streams 72 MB RAM + fs'}
        tone={done ? 'green' : 'accent'}
      />
    </svg>
  );
}

export function MultiplexCard4BobWakeSvg({
  busy,
  done,
  pod,
}: {
  busy?: boolean;
  done?: boolean;
  pod: string;
}) {
  return (
    <svg
      viewBox="0 0 640 148"
      role="img"
      aria-label="Step 4 movement: While Alice stays frozen in Cloud Storage, Bob's Antigravity CLI claims the exact same warm Pod, fixes auth.py, and passes pytest."
    >
      <defs>
        <Arrow id="mc4-g" color={GREEN} />
      </defs>
      <text x={14} y={18} style={{ ...faint, fill: GREEN }}>
        Movement: Bob claims THE EXACT SAME Warm Pod in a fresh gVisor sandbox (Alice stays in GCS)
      </text>
      <Box x={12} y={36} w={156} h={82} title="POST :9002 (Bob)" note="Antigravity CLI (agy)" tone="green" />
      <CardFlow d="M 168 77 L 206 77" active={Boolean(busy || !done)} color={GREEN} markerId="mc4-g" />
      <rect x={208} y={30} width={224} height={96} rx="10" fill="var(--card)" stroke={GREEN} />
      <Box
        x={220}
        y={40}
        w={200}
        h={58}
        title="BOB ON SAME WARM POD"
        note={done ? '3 pytest passed · 0 Alice files ✓' : 'isolated gVisor · runs pytest'}
        tone="green"
      />
      <text x={320} y={116} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
        {pod}
      </text>
      <CardFlow d="M 432 94 L 470 94" active={Boolean(busy || done)} color={GREEN} markerId="mc4-g" />
      <Box
        x={472}
        y={26}
        w={156}
        h={40}
        title="Alice in GCS ($0)"
        note="untouched snapshot"
        dashed
      />
      <Box
        x={472}
        y={74}
        w={156}
        h={52}
        title="Gemini Platform"
        note="patches auth.py"
        tone="green"
      />
    </svg>
  );
}

export function MultiplexCard5BobSuspendSvg({
  busy,
  done,
  pod,
}: {
  busy?: boolean;
  done?: boolean;
  pod: string;
}) {
  return (
    <svg
      viewBox="0 0 640 144"
      role="img"
      aria-label="Step 5 movement: Bob suspends his RAM and fix.patch to Cloud Storage alongside Alice, freeing the warm Pod."
    >
      <defs>
        <Arrow id="mc5-g" color={GREEN} />
      </defs>
      <text x={14} y={18} style={{ ...faint, fill: GREEN }}>
        Movement: Freezes Bob&apos;s session to Cloud Storage -&gt; both Actors at $0, Warm Pod FREE again
      </text>
      <Box x={12} y={34} w={156} h={80} title="kubectl ate suspend" note="bob-antigravity" />
      <CardFlow d="M 168 74 L 206 74" active={Boolean(busy || !done)} color={GREEN} markerId="mc5-g" />
      <rect x={208} y={28} width={212} height={94} rx="10" fill="var(--card)" stroke={LINE} />
      <Box
        x={220}
        y={38}
        w={188}
        h={58}
        title={done ? 'WARM POD FREE (0 MB)' : 'Checkpointing Bob...'}
        note={done ? 'ready for < 0.5s thaw ✓' : 'flushes agy RAM + repo'}
      />
      <text x={314} y={113} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
        {pod}
      </text>
      <CardFlow d="M 420 74 L 460 74" active={true} color={GREEN} markerId="mc5-g" />
      <Box
        x={462}
        y={34}
        w={166}
        h={80}
        title="Cloud Storage ($0)"
        note={done ? 'alice/ + bob/ parked ✓' : 'saves bob/fix.patch'}
        tone="green"
      />
    </svg>
  );
}

export function MultiplexCard6AliceThawSvg({
  busy,
  done,
  pod,
}: {
  busy?: boolean;
  done?: boolean;
  pod: string;
}) {
  const col = done ? GREEN : ACCENT;
  return (
    <svg
      viewBox="0 0 640 148"
      role="img"
      aria-label="Step 6 movement: Cloud Storage streams Alice's frozen RAM and /workspace back onto the warm Pod in 380ms with turns_in_live_ram: 3 intact, rendering 3-briefing-chart.svg."
    >
      <defs>
        <Arrow id="mc6-a" color={ACCENT} />
        <Arrow id="mc6-d" color={col} />
      </defs>
      <text x={14} y={18} style={accentFaint}>
        Movement: Cloud Storage streams RAM + /workspace back onto Warm Pod in 380ms (&lt; 0.5s)!
      </text>
      <Box x={12} y={36} w={152} h={82} title="POST :9001 (Turn 3)" note="render SVG chart" accent />
      <CardFlow d="M 164 77 L 202 77" active={true} color={ACCENT} markerId="mc6-a" />
      <rect x={204} y={30} width={228} height={96} rx="10" fill="var(--card)" stroke={col} />
      <Box
        x={216}
        y={40}
        w={204}
        h={58}
        title="ALICE THAWED (380ms)"
        note={done ? 'turns_in_live_ram: 3 · SVG ✓' : 'Turns 1 & 2 intact in RAM!'}
        tone={done ? 'green' : 'accent'}
      />
      <text x={318} y={116} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
        {pod}
      </text>
      {/* Reverse Thaw Stream from Cloud Storage <- into Warm Pod */}
      <CardFlow d="M 472 50 L 432 64" active={true} color={ACCENT} markerId="mc6-a" />
      {/* Outbound SVG generation */}
      <CardFlow d="M 432 94 L 472 102" active={Boolean(busy || done)} color={col} markerId="mc6-d" />
      <Box
        x={474}
        y={26}
        w={154}
        h={44}
        title="Cloud Storage"
        note="streams pages.img + fs/"
        accent
      />
      <Box
        x={474}
        y={78}
        w={154}
        h={48}
        title="3-briefing-chart.svg"
        note={done ? 'rendered below ✓' : 'from 2-comparison.csv'}
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP 10: SSH SANDBOX VERIFICATION ILLUSTRATIONS
   ═══════════════════════════════════════════════════════════════════════════ */

export function SshSandboxStepSvg({
  target,
  busy,
  done,
}: {
  target: 'alice' | 'bob';
  busy?: boolean;
  done?: boolean;
}) {
  const isAlice = target === 'alice';
  const col = done ? GREEN : isAlice ? ACCENT : GREEN;
  const id = `ssh-${target}`;
  return (
    <svg
      viewBox="0 0 640 128"
      role="img"
      aria-label={`SSH over WebSocket into ${isAlice ? "Alice's" : "Bob's"} gVisor Actor sandbox to verify files and tenant isolation.`}
    >
      <defs>
        <Arrow id={`${id}-c`} color={col} />
      </defs>
      <text x={14} y={18} style={faint}>
        {isAlice
          ? 'Tunnels OpenSSH over WebSocket into Alice’s gVisor sandbox (3 artifacts, 0 GCP keys)'
          : 'Suspends Alice, wakes Bob on that same Pod, and verifies 0 Alice files are visible'}
      </text>
      <Box
        x={12}
        y={32}
        w={172}
        h={78}
        title={isAlice ? 'ssh alice-pod' : 'ssh bob-pod'}
        note="ws_ssh_proxy.py"
      />
      <CardFlow d="M 184 71 L 222 71" active={Boolean(busy || !done)} color={col} markerId={`${id}-c`} />
      <Box
        x={224}
        y={32}
        w={176}
        h={78}
        title="atenet-router /ssh"
        note="wakes Actor if needed"
        tone={isAlice ? 'accent' : 'green'}
      />
      <CardFlow d="M 400 71 L 438 71" active={Boolean(busy || done)} color={col} markerId={`${id}-c`} />
      <Box
        x={440}
        y={32}
        w={188}
        h={78}
        title="Linux 4.19.0-gvisor"
        note={
          isAlice
            ? done
              ? '3 files · 0 env secrets ✓'
              : '/workspace/artifacts'
            : done
              ? '3 pytest passed · 0 Alice files ✓'
              : '/workspace/repo isolated'
        }
        tone={done ? 'green' : 'default'}
      />
    </svg>
  );
}
