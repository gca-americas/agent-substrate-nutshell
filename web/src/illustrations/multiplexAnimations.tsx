import { useEffect, useState } from 'react';
import {
  Arrow,
  Box,
  accentFaint,
  faint,
  mono,
  strong,
} from './parts';

const LINE = 'var(--hairline-strong)';
const ACCENT = 'var(--accent)';
const GREEN = 'var(--green)';

function FlowTrack({
  d,
  active,
  color = ACCENT,
  markerId,
  idleMarkerId,
}: {
  d: string;
  active: boolean;
  color?: string;
  markerId: string;
  idleMarkerId: string;
}) {
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={active ? color : LINE}
        strokeWidth={active ? 2 : 1.15}
        strokeDasharray={active ? '6 4' : '4 3'}
        markerEnd={`url(#${active ? markerId : idleMarkerId})`}
      >
        {active && (
          <animate
            attributeName="stroke-dashoffset"
            from="20"
            to="0"
            dur="0.65s"
            repeatCount="indefinite"
          />
        )}
      </path>
      {active && (
        <>
          <circle r="3.6" fill={color}>
            <animateMotion dur="1.25s" repeatCount="indefinite" path={d} />
          </circle>
          <circle r="2.8" fill={color} opacity="0.6">
            <animateMotion dur="1.25s" begin="0.62s" repeatCount="indefinite" path={d} />
          </circle>
        </>
      )}
    </g>
  );
}

/* ── Act 1: Alice Wakes (Turns 1 & 2) -> Freezes to Cloud Storage ────────── */

export type Act1Phase = 'idle' | 'turn1' | 'turn2' | 'suspend';

export function Act1AliceAnimSvg({
  phase,
  workerPodName,
}: {
  phase: Act1Phase;
  workerPodName: string;
}) {
  const [viewPhase, setViewPhase] = useState<Act1Phase>(phase);
  useEffect(() => {
    setViewPhase(phase);
  }, [phase]);

  const isTurn = viewPhase === 'turn1' || viewPhase === 'turn2';
  const isSuspend = viewPhase === 'suspend';

  const podTitle = isTurn
    ? viewPhase === 'turn2'
      ? 'ALICE RUNNING · Turn 2'
      : 'ALICE RUNNING · Turn 1'
    : 'WARM POD FREE (0 MB)';

  const podNote = isTurn
    ? viewPhase === 'turn2'
      ? 'RAM turns: 2 · notes.md + csv'
      : 'RAM turns: 1 · 1-research-notes.md'
    : isSuspend
      ? 'Alice frozen -> Pod freed!'
      : 'awaiting request';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-[11px] font-mono">
        <span className="text-fg-muted">Act 1 movement:</span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['turn1', '1. Wake + Memory Bank'],
              ['turn2', '2. In-RAM CSV'],
              ['suspend', '3. Freeze -> GCS'],
            ] as const
          ).map(([p, lbl]) => (
            <button
              key={p}
              type="button"
              onClick={() => setViewPhase(p)}
              className={`px-2 py-0.5 rounded-md border cursor-pointer transition-colors ${
                viewPhase === p ? 'text-fg font-semibold bg-card' : 'text-fg-muted hover:text-fg'
              }`}
              style={{ borderColor: viewPhase === p ? ACCENT : 'var(--hairline)' }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox="0 0 680 226"
        role="img"
        aria-label="Animated Act 1 diagram showing Alice waking on the single warm gVisor Pod for Turns 1 and 2, calling Gemini Platform and Memory Bank, and freezing her RAM and /workspace snapshot into Cloud Storage."
      >
        <defs>
          <Arrow id="a1-idle" color={LINE} />
          <Arrow id="a1-acc" color={ACCENT} />
        </defs>

        {/* Left: Alice Actor */}
        <Box
          x={14}
          y={76}
          w={164}
          h={72}
          title="alice-research-adk"
          note={isTurn ? 'HTTP :9001 -> ACTIVE' : isSuspend ? 'SUSPENDED · $0' : 'SUSPENDED · :9001'}
          tone={isTurn ? 'accent' : 'default'}
        />

        {/* Alice -> Warm Pod */}
        <FlowTrack
          d="M 178 112 L 218 112"
          active={isTurn}
          color={ACCENT}
          markerId="a1-acc"
          idleMarkerId="a1-idle"
        />

        {/* Center: 1 Warm gVisor Pod */}
        <rect
          x={220}
          y={36}
          width={228}
          height={154}
          rx="12"
          fill="var(--card)"
          stroke={isTurn ? ACCENT : LINE}
        />
        <text x={334} y={56} textAnchor="middle" style={accentFaint}>
          1 Warm gVisor Pod · replicas: 1
        </text>
        <Box
          x={234}
          y={68}
          w={200}
          h={60}
          title={podTitle}
          note={podNote}
          tone={isTurn ? 'accent' : 'default'}
        />
        <Box
          x={234}
          y={136}
          w={200}
          h={40}
          title={isTurn ? '/workspace/artifacts' : 'gVisor Sentry idle'}
          note={
            viewPhase === 'turn2'
              ? '1-research-notes.md · 2-comparison.csv'
              : viewPhase === 'turn1'
                ? '1-research-notes.md (168 B)'
                : '0 tenant files mounted'
          }
          dashed
        />
        <text x={334} y={206} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
          {workerPodName}
        </text>

        {/* Warm Pod -> Cloud Storage (Freeze) */}
        <FlowTrack
          d="M 448 84 L 490 58"
          active={isSuspend}
          color={ACCENT}
          markerId="a1-acc"
          idleMarkerId="a1-idle"
        />

        {/* Warm Pod -> Gemini Platform (Turns 1 & 2) */}
        <FlowTrack
          d="M 448 142 L 490 168"
          active={isTurn}
          color={ACCENT}
          markerId="a1-acc"
          idleMarkerId="a1-idle"
        />

        {/* Top-Right: Cloud Storage */}
        <Box
          x={492}
          y={24}
          w={174}
          h={68}
          title="Cloud Storage"
          note={isSuspend ? 'alice/pages.img.zstd + fs/ ✓' : 'snapshot bucket'}
          tone={isSuspend ? 'accent' : 'default'}
        />

        {/* Bottom-Right: Gemini Platform */}
        <Box
          x={492}
          y={134}
          w={174}
          h={68}
          title="Gemini Platform"
          note={isTurn ? 'Memory Bank + ADK tools' : 'via atenet-egress'}
          tone={isTurn ? 'accent' : 'default'}
        />
      </svg>
    </div>
  );
}

/* ── Act 2: Bob Claims That Same Warm Pod -> Freezes to Cloud Storage ────── */

export type Act2Phase = 'idle' | 'bob-run' | 'bob-suspend';

export function Act2BobAnimSvg({
  phase,
  workerPodName,
}: {
  phase: Act2Phase;
  workerPodName: string;
}) {
  const [viewPhase, setViewPhase] = useState<Act2Phase>(phase);
  useEffect(() => {
    setViewPhase(phase);
  }, [phase]);

  const isBobRun = viewPhase === 'bob-run';
  const isBobSuspend = viewPhase === 'bob-suspend';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-[11px] font-mono">
        <span className="text-fg-muted">Act 2 movement:</span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['bob-run', '4. Bob Claims Same Pod'],
              ['bob-suspend', '5. Freeze Bob -> GCS'],
            ] as const
          ).map(([p, lbl]) => (
            <button
              key={p}
              type="button"
              onClick={() => setViewPhase(p)}
              className={`px-2 py-0.5 rounded-md border cursor-pointer transition-colors ${
                viewPhase === p ? 'text-fg font-semibold bg-card' : 'text-fg-muted hover:text-fg'
              }`}
              style={{ borderColor: viewPhase === p ? GREEN : 'var(--hairline)' }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox="0 0 680 226"
        role="img"
        aria-label="Animated Act 2 diagram showing Bob's Antigravity CLI claiming the exact same warm gVisor Pod while Alice remains frozen in Cloud Storage, fixing auth.py, passing pytest, and freezing to Cloud Storage."
      >
        <defs>
          <Arrow id="a2-idle" color={LINE} />
          <Arrow id="a2-grn" color={GREEN} />
        </defs>

        {/* Left: Bob Actor */}
        <Box
          x={14}
          y={76}
          w={164}
          h={72}
          title="bob-antigravity"
          note={isBobRun ? 'HTTP :9002 -> ACTIVE' : isBobSuspend ? 'SUSPENDED · $0' : 'Antigravity CLI (:9002)'}
          tone={isBobRun ? 'green' : 'default'}
        />

        {/* Bob -> Same Warm Pod */}
        <FlowTrack
          d="M 178 112 L 218 112"
          active={isBobRun}
          color={GREEN}
          markerId="a2-grn"
          idleMarkerId="a2-idle"
        />

        {/* Center: SAME 1 Warm gVisor Pod */}
        <rect
          x={220}
          y={36}
          width={228}
          height={154}
          rx="12"
          fill="var(--card)"
          stroke={isBobRun ? GREEN : LINE}
        />
        <text x={334} y={56} textAnchor="middle" style={{ ...faint, fill: isBobRun ? GREEN : 'var(--fg-muted)' }}>
          SAME 1 Warm Pod · isolated gVisor
        </text>
        <Box
          x={234}
          y={68}
          w={200}
          h={60}
          title={isBobRun ? 'BOB RUNNING · agy CLI' : 'WARM POD FREE (0 MB)'}
          note={
            isBobRun
              ? '3 pytest passed · fix.patch'
              : isBobSuspend
                ? 'Bob frozen -> Pod freed!'
                : 'Alice evicted to GCS ($0)'
          }
          tone={isBobRun ? 'green' : 'default'}
        />
        <Box
          x={234}
          y={136}
          w={200}
          h={40}
          title={isBobRun ? '/workspace/repo (Bob only)' : 'gVisor Sentry idle'}
          note={isBobRun ? '0 Alice files visible!' : 'ready for next session'}
          dashed
        />
        <text x={334} y={206} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
          {workerPodName}
        </text>

        {/* Warm Pod -> Cloud Storage (Bob Freeze) */}
        <FlowTrack
          d="M 448 84 L 490 58"
          active={isBobSuspend}
          color={GREEN}
          markerId="a2-grn"
          idleMarkerId="a2-idle"
        />

        {/* Warm Pod -> Gemini Platform */}
        <FlowTrack
          d="M 448 142 L 490 168"
          active={isBobRun}
          color={GREEN}
          markerId="a2-grn"
          idleMarkerId="a2-idle"
        />

        {/* Top-Right: Cloud Storage holding BOTH snapshots */}
        <rect
          x={492}
          y={16}
          width={174}
          height={92}
          rx="10"
          fill="var(--card)"
          stroke={isBobSuspend ? GREEN : LINE}
        />
        <text x={504} y={34} style={strong}>
          Cloud Storage ($0)
        </text>
        <text x={504} y={54} style={accentFaint}>
          ✓ alice/pages.img.zstd + fs/
        </text>
        <text
          x={504}
          y={74}
          style={{ ...faint, fill: isBobSuspend ? GREEN : 'var(--fg-faint)' }}
        >
          {isBobSuspend ? '✓ bob/pages.img.zstd + fs/' : '· bob/ (not suspended yet)'}
        </text>

        {/* Bottom-Right: Gemini Platform */}
        <Box
          x={492}
          y={134}
          w={174}
          h={68}
          title="Gemini Platform"
          note={isBobRun ? 'agy coding turn' : 'via atenet-egress'}
          tone={isBobRun ? 'green' : 'default'}
        />
      </svg>
    </div>
  );
}

/* ── Act 3: Alice Thaws in < 0.5s from Cloud Storage -> Turn 3 SVG ──────── */

export function Act3AliceThawAnimSvg({
  active,
  workerPodName,
}: {
  active: boolean;
  workerPodName: string;
}) {
  const [animating, setAnimating] = useState<boolean>(true);
  useEffect(() => {
    if (active) setAnimating(true);
  }, [active]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-[11px] font-mono">
        <span className="text-fg-muted">Act 3 movement (&lt; 0.5s snapshot thaw):</span>
        <button
          type="button"
          onClick={() => setAnimating(v => !v)}
          className="px-2 py-0.5 rounded-md border text-fg cursor-pointer bg-card"
          style={{ borderColor: animating ? ACCENT : 'var(--hairline)' }}
        >
          {animating ? '● Live Thaw Stream Active' : '▶ Replay Thaw Stream'}
        </button>
      </div>

      <svg
        viewBox="0 0 680 226"
        role="img"
        aria-label="Animated Act 3 diagram showing Cloud Storage streaming Alice's frozen RAM and /workspace back onto the warm gVisor Pod in 380ms so Turn 3 renders 3-briefing-chart.svg with turns_in_live_ram: 3 intact."
      >
        <defs>
          <Arrow id="a3-idle" color={LINE} />
          <Arrow id="a3-acc" color={ACCENT} />
        </defs>

        {/* Left: Alice HTTP Request */}
        <Box
          x={14}
          y={76}
          w={164}
          h={72}
          title="alice-research-adk"
          note="POST :9001 (Turn 3)"
          tone="accent"
        />

        {/* Alice -> Warm Pod */}
        <FlowTrack
          d="M 178 112 L 218 112"
          active={animating}
          color={ACCENT}
          markerId="a3-acc"
          idleMarkerId="a3-idle"
        />

        {/* Center: Warm Pod Restored */}
        <rect x={220} y={36} width={228} height={154} rx="12" fill="var(--card)" stroke={ACCENT} />
        <text x={334} y={56} textAnchor="middle" style={accentFaint}>
          Thawed in 380ms (&lt; 0.5s)
        </text>
        <Box
          x={234}
          y={68}
          w={200}
          h={60}
          title="ALICE RESTORED · Turn 3"
          note={active ? 'turns_in_live_ram: 3 ✓' : 'restores RAM Turns 1 & 2'}
          tone="accent"
        />
        <Box
          x={234}
          y={136}
          w={200}
          h={40}
          title="/workspace/artifacts"
          note={active ? 'notes.md · csv · chart.svg ✓' : 'reads 2-comparison.csv'}
          dashed
        />
        <text x={334} y={206} textAnchor="middle" style={{ ...mono, fontSize: 9.5 }}>
          {workerPodName}
        </text>

        {/* REVERSE STREAM: Cloud Storage -> Warm Pod (< 0.5s Thaw!) */}
        <FlowTrack
          d="M 490 58 L 448 84"
          active={animating}
          color={ACCENT}
          markerId="a3-acc"
          idleMarkerId="a3-idle"
        />

        {/* Warm Pod -> Gemini Platform */}
        <FlowTrack
          d="M 448 142 L 490 168"
          active={animating}
          color={ACCENT}
          markerId="a3-acc"
          idleMarkerId="a3-idle"
        />

        {/* Top-Right: Cloud Storage */}
        <Box
          x={492}
          y={24}
          w={174}
          h={68}
          title="Cloud Storage"
          note="streams pages.img.zstd + fs/"
          tone="accent"
        />

        {/* Bottom-Right: Gemini Platform */}
        <Box
          x={492}
          y={134}
          w={174}
          h={68}
          title="Gemini Platform"
          note="renders 3-briefing-chart.svg"
          tone="accent"
        />
      </svg>
    </div>
  );
}
