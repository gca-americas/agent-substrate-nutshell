import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Gamepad2,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { LabState } from '../lib/labApi';
import { useArcade } from './ArcadeContext';

interface Props {
  open: boolean;
  onClose: () => void;
  labState: LabState | null;
}

type GameStatus =
  | 'ready'
  | 'stage-intro'
  | 'playing'
  | 'paused'
  | 'stage-clear'
  | 'stage-failed'
  | 'victory';

type RoadTool = 'Z' | 'X' | 'C';
type BossTool = 'Z' | 'X' | 'C' | 'V';

interface StageDef {
  stage: number;
  mode: 'road' | 'boss';
  short: string;
  label: string;
  title: string;
  goalCount: number; // road: solved count (ignored when timedSec > 0); boss: Boss HP
  timedSec?: number; // S4: 90s endurance run
  speed: number;
  roadTools?: RoadTool[];
  bossTools?: BossTool[];
  bossFireInterval?: number;
  bossSpread?: number;
  brief: string;
  takeaway: string;
}

interface RoadProblem {
  label: string;
  answer: RoadTool;
  badgeColor: string;
  successTip: string;
  wrongHint: string;
}

interface BossProblem {
  title: string;
  desc: string;
  answer: BossTool;
  color: string;
  successTip: string;
  wrongHint: string;
}

interface TrackComputer {
  id: number;
  lane: number;
  z: number; // 1.0 (horizon) -> 0.0 (player)
  problem: RoadProblem;
  moneyPop: number;
  solved: boolean;
  moneyCollected: boolean;
  missed: boolean;
}

interface PlayerRock {
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number;
  tool: BossTool;
  color: string;
  label: string;
}

interface BossAttack {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  kind: 'bolt' | 'wave';
  label: string;
  hit: boolean;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

const CANVAS_W = 680;
const CANVAS_H = 390;
const HORIZON_Y = 126;
const PLAYER_Y = 336;
const HIGH_SCORE_KEY = 'agent_substrate_academy_best_v3';
const PROGRESS_KEY = 'agent_substrate_academy_progress_v1';

const STAGES: StageDef[] = [
  {
    stage: 1,
    mode: 'road',
    short: 'S1',
    label: 'S1: K8s',
    title: 'STAGE 1 · HOST ON KUBERNETES',
    goalCount: 5,
    speed: 0.34,
    roadTools: ['Z'],
    brief: 'Host steady apps & LLMs on Kubernetes. Press [Z] to jump over each PC & grab $!',
    takeaway: 'Kubernetes Pods & Deployments excel at steady web APIs and LLM serving.',
  },
  {
    stage: 2,
    mode: 'road',
    short: 'S2',
    label: 'S2: +Knative',
    title: 'STAGE 2 · LONG-RUNNING VS. IDEMPOTENT',
    goalCount: 6,
    speed: 0.37,
    roadTools: ['Z', 'X'],
    brief: '[Z] K8s Pod (long-running / LLM)  ·  [X] Knative (idempotent scale-to-zero)!',
    takeaway: 'Knative scales idempotent bursts to $0 while K8s Pods keep steady workloads running.',
  },
  {
    stage: 3,
    mode: 'road',
    short: 'S3',
    label: 'S3: +Substrate',
    title: 'STAGE 3 · HOSTING STATEFUL AI AGENTS',
    goalCount: 7,
    speed: 0.4,
    roadTools: ['Z', 'X', 'C'],
    brief: '[Z] LLM / App  ·  [X] Idempotent  ·  [C] Stateful AI Agent (Agent Substrate)!',
    takeaway: 'AI agents hold RAM + files yet sit 95% idle — Agent Substrate freezes them to GCS ($0) and thaws in <500ms.',
  },
  {
    stage: 4,
    mode: 'road',
    short: 'S4',
    label: 'S4: 90s Dash',
    title: 'STAGE 4 · 90s TURBO ARCHITECTURE DASH!',
    goalCount: 999,
    timedSec: 90,
    speed: 0.45,
    roadTools: ['Z', 'X', 'C'],
    brief: 'Optional 90s endurance dash! Classify LLMs [Z], Idempotent [X], and AI Agents [C]!',
    takeaway: 'You routed 90 seconds of mixed cloud traffic! Ready for Boss Battles!',
  },
  {
    stage: 5,
    mode: 'boss',
    short: 'S5',
    label: 'S5: gVisor',
    title: 'STAGE 5 · BOSS 1 — UNTRUSTED CODE',
    goalCount: 4,
    speed: 0,
    bossTools: ['Z'],
    bossFireInterval: 2.35,
    bossSpread: 1,
    brief: 'Dodge Boss attacks (←/→ arrows, Space jump) and throw [Z] gVisor rocks at security threats!',
    takeaway: 'gVisor traps untrusted Python & bash syscalls in user space, protecting the host kernel.',
  },
  {
    stage: 6,
    mode: 'boss',
    short: 'S6',
    label: 'S6: +Egress',
    title: 'STAGE 6 · BOSS 2 — ZERO-SECRETS EGRESS',
    goalCount: 5,
    speed: 0,
    bossTools: ['Z', 'X'],
    bossFireInterval: 2.05,
    bossSpread: 1,
    brief: 'Dodge Boss bolts! Throw [Z] gVisor (Security) or [X] atenet-egress (Secure Data / Secrets)!',
    takeaway: 'atenet-egress blocks the metadata server and injects fresh Workload Identity tokens outside gVisor.',
  },
  {
    stage: 7,
    mode: 'boss',
    short: 'S7',
    label: 'S7: +Pool',
    title: 'STAGE 7 · BOSS 3 — WORKERPOOL SCALE',
    goalCount: 6,
    speed: 0,
    bossTools: ['Z', 'X', 'C'],
    bossFireInterval: 1.85,
    bossSpread: 2,
    brief: 'Dodge Boss bolts! [Z] gVisor · [X] atenet-egress · [C] WorkerPool (Lots of Agents)!',
    takeaway: 'WorkerPool multiplexes thousands of agent Actors across warm Pods with zero etcd churn.',
  },
  {
    stage: 8,
    mode: 'boss',
    short: 'S8',
    label: 'S8: +GCS',
    title: 'STAGE 8 · BOSS 4 — FULL AGENT SUBSTRATE',
    goalCount: 8,
    speed: 0,
    bossTools: ['Z', 'X', 'C', 'V'],
    bossFireInterval: 1.6,
    bossSpread: 2,
    brief: 'Dodge bolts (←/→)! [Z] gVisor · [X] atenet-egress · [C] WorkerPool · [V] GCS Snapshot!',
    takeaway: 'gVisor + atenet-egress + WorkerPool + GCS Snapshots power stateful AI agents on GKE.',
  },
  {
    stage: 9,
    mode: 'boss',
    short: 'S9',
    label: 'S9: 90s Boss',
    title: 'STAGE 9 · 90s OVERDRIVE BOSS SURVIVAL!',
    goalCount: 999,
    timedSec: 90,
    speed: 0,
    bossTools: ['Z', 'X', 'C', 'V'],
    bossFireInterval: 1.25,
    bossSpread: 2,
    brief: 'Faster Boss for 90 seconds! Dodge bolts & waves while firing [Z][X][C][V]!',
    takeaway: 'Champion! You survived 90s of Overdrive Chaos Boss and mastered every Agent Substrate pillar!',
  },
];

const ROAD_PROBLEMS: Record<RoadTool, RoadProblem[]> = {
  Z: [
    {
      label: 'HOST LLM',
      answer: 'Z',
      badgeColor: '#38bdf8',
      successTip: '✓ K8s Pod + Inference Gateway serves LLMs reliably!',
      wrongHint: 'LLMs & long-running apps belong on [Z] K8s Pod!',
    },
    {
      label: 'LONG-RUNNING APP',
      answer: 'Z',
      badgeColor: '#38bdf8',
      successTip: '✓ K8s Deployment keeps long-running apps steady!',
      wrongHint: 'Long-running apps need [Z] K8s Pod!',
    },
    {
      label: 'ALWAYS-ON SERVICE',
      answer: 'Z',
      badgeColor: '#38bdf8',
      successTip: '✓ K8s Pod keeps always-on services warm 24/7!',
      wrongHint: 'Always-on services belong on [Z] K8s Pod!',
    },
  ],
  X: [
    {
      label: 'IDEMPOTENT APP',
      answer: 'X',
      badgeColor: '#fbbf24',
      successTip: '✓ Knative scales idempotent apps to $0 when idle!',
      wrongHint: 'Idempotent bursty jobs fit [X] Knative!',
    },
    {
      label: 'STATELESS API',
      answer: 'X',
      badgeColor: '#fbbf24',
      successTip: '✓ Knative scales stateless HTTP APIs to zero seamlessly!',
      wrongHint: 'Stateless scale-to-zero APIs fit [X] Knative!',
    },
    {
      label: 'EVENT WEBHOOK',
      answer: 'X',
      badgeColor: '#fbbf24',
      successTip: '✓ Knative handles stateless event bursts at $0 idle!',
      wrongHint: 'Stateless webhooks belong on [X] Knative!',
    },
  ],
  C: [
    {
      label: 'AI AGENT (95% IDLE)',
      answer: 'C',
      badgeColor: '#34d399',
      successTip: '✓ Agent Substrate snapshots RAM + disk to GCS ($0 idle)!',
      wrongHint: 'Stateful AI agents need [C] Agent Substrate!',
    },
    {
      label: 'ALICE · ADK AGENT',
      answer: 'C',
      badgeColor: '#34d399',
      successTip: '✓ Substrate preserves InMemorySessionService across thaw!',
      wrongHint: 'Knative wipes RAM & Pods waste it — use [C] Substrate!',
    },
    {
      label: 'BOB · CODE AGENT',
      answer: 'C',
      badgeColor: '#34d399',
      successTip: '✓ Substrate sandboxes Bob in gVisor on a shared warm Pod!',
      wrongHint: 'Untrusted coding agents need [C] Agent Substrate!',
    },
  ],
};

const ROAD_TOOL_META: Record<RoadTool, { name: string; desc: string; color: string }> = {
  Z: { name: 'K8s Pod', desc: 'LLM / Long-Running', color: '#38bdf8' },
  X: { name: 'Knative', desc: 'Stateless / Idempotent', color: '#fbbf24' },
  C: { name: 'Substrate', desc: 'AI Agent', color: '#34d399' },
};

const BOSS_PROBLEMS: Record<BossTool, BossProblem> = {
  Z: {
    title: 'UNTRUSTED CODE / SECURITY!',
    desc: 'Agent runs arbitrary Python & bash syscalls!',
    answer: 'Z',
    color: '#f87171',
    successTip: '✓ DIRECT HIT! gVisor traps untrusted syscalls in user space!',
    wrongHint: 'Shielded! Security / untrusted code needs [Z] gVisor!',
  },
  X: {
    title: 'STORE SECURE DATA / SECRETS!',
    desc: 'Keep GCP credentials completely out of sandboxes!',
    answer: 'X',
    color: '#c084fc',
    successTip: '✓ DIRECT HIT! atenet-egress injects OAuth outside gVisor!',
    wrongHint: 'Shielded! Securing credentials needs [X] atenet-egress!',
  },
  C: {
    title: 'LOTS OF AGENTS AT SCALE!',
    desc: '1,000s of users sharing warm Pods without etcd churn!',
    answer: 'C',
    color: '#38bdf8',
    successTip: '✓ DIRECT HIT! WorkerPool multiplexes many Actors on warm Pods!',
    wrongHint: 'Shielded! Scaling many agents needs [C] WorkerPool!',
  },
  V: {
    title: '95% IDLE RAM COST!',
    desc: 'Freeze agent RAM + /workspace at $0 compute!',
    answer: 'V',
    color: '#4ade80',
    successTip: '✓ DIRECT HIT! GCS Snapshots freeze RAM & disk at $0 idle!',
    wrongHint: 'Shielded! Freezing idle RAM + disk needs [V] GCS Snapshot!',
  },
};

const BOSS_TOOL_META: Record<BossTool, { name: string; tag: string; color: string }> = {
  Z: { name: 'gVisor', tag: 'Security', color: '#f87171' },
  X: { name: 'atenet-egress', tag: 'Secure Data', color: '#c084fc' },
  C: { name: 'WorkerPool', tag: 'Lots of Agents', color: '#38bdf8' },
  V: { name: 'GCS Snapshot', tag: '$0 Idle RAM', color: '#4ade80' },
};

// MIDI note number -> frequency (Hz)
const midiHz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// Song 1: Upbeat playful 8-bit arctic road march (C major / G major, 32 eighth-note steps)
// Original melody inspired by joyful 1980s Famicom arcade energy (not a copy).
const ROAD_MELODY = [
  72, 0, 76, 79, 76, 0, 72, 74,
  76, 79, 81, 79, 76, 0, 74, 0,
  74, 0, 77, 81, 79, 77, 74, 71,
  72, 76, 79, 76, 72, 0, 0, 0,
];
const ROAD_BASS = [
  48, 55, 52, 55, 48, 55, 52, 55,
  53, 60, 57, 60, 55, 62, 59, 55,
  50, 57, 53, 57, 55, 62, 59, 55,
  48, 55, 52, 55, 48, 0, 55, 0,
];

// Song 2: Driving retro Boss Battle chiptune (A minor / E minor, 32 eighth-note steps)
const BOSS_MELODY = [
  69, 72, 76, 0, 79, 76, 72, 74,
  76, 0, 72, 71, 69, 0, 64, 0,
  65, 69, 72, 0, 76, 74, 72, 71,
  76, 79, 76, 74, 71, 0, 68, 0,
];
const BOSS_BASS = [
  45, 45, 52, 45, 45, 45, 52, 48,
  45, 45, 52, 45, 43, 43, 50, 43,
  41, 41, 48, 41, 43, 43, 50, 43,
  40, 40, 47, 40, 44, 47, 52, 47,
];

class RetroSfx {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmTrack: 'road' | 'boss' | null = null;
  muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playMusicNote(freq: number, dur: number, type: OscillatorType, gainVal: number) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    // Gentle envelope so background music stays pleasant and never harsh or loud
    gain.gain.setValueAtTime(0.0005, t0);
    gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.015);
  }

  startBgm(track: 'road' | 'boss', fast = false) {
    if (this.muted) {
      this.stopBgm();
      return;
    }
    const stepMs = track === 'boss' ? (fast ? 155 : 178) : (fast ? 170 : 198);
    if (this.bgmTimer !== null && this.bgmTrack === track) return;
    this.stopBgm();
    this.bgmTrack = track;
    this.bgmStep = 0;

    const tick = () => {
      if (this.muted) return;
      const melody = track === 'boss' ? BOSS_MELODY : ROAD_MELODY;
      const bass = track === 'boss' ? BOSS_BASS : ROAD_BASS;
      const idx = this.bgmStep % melody.length;
      const mNote = melody[idx];
      const bNote = bass[idx];
      const noteSec = (stepMs / 1000) * 0.88;
      if (mNote > 0) {
        this.playMusicNote(midiHz(mNote), noteSec, 'square', 0.016);
      }
      if (bNote > 0) {
        this.playMusicNote(midiHz(bNote), noteSec * 0.95, 'triangle', 0.026);
      }
      this.bgmStep = (this.bgmStep + 1) % melody.length;
    };

    tick();
    this.bgmTimer = window.setInterval(tick, stepMs);
  }

  stopBgm() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmTrack = null;
  }

  private beep(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType = 'square',
    gainVal = 0.055,
    delay = 0
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    gain.gain.setValueAtTime(gainVal, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  jump() {
    this.beep(260, 580, 0.12, 'square', 0.05);
  }

  money() {
    this.beep(784, 784, 0.065, 'square', 0.055, 0);
    this.beep(1046, 1318, 0.11, 'square', 0.055, 0.06);
  }

  throwRock() {
    this.beep(320, 740, 0.13, 'triangle', 0.07);
  }

  bossShoot() {
    this.beep(480, 180, 0.14, 'sawtooth', 0.045);
  }

  bossHit() {
    this.beep(150, 55, 0.16, 'sawtooth', 0.08, 0);
    this.beep(880, 1175, 0.12, 'square', 0.055, 0.08);
  }

  playerHurt() {
    this.beep(220, 70, 0.25, 'sawtooth', 0.08);
  }

  wrong() {
    this.beep(185, 90, 0.2, 'sawtooth', 0.065);
  }

  stageClear() {
    [523, 659, 784, 1046].forEach((n, i) => this.beep(n, n, 0.1, 'square', 0.055, i * 0.09));
  }

  victory() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((n, i) =>
      this.beep(n, n, 0.11, 'square', 0.06, i * 0.085)
    );
  }
}

export function AgentAdventureGame({ open, onClose, labState }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sfxRef = useRef<RetroSfx>(new RetroSfx());
  const keysRef = useRef({ left: false, right: false });

  const [status, setStatus] = useState<GameStatus>('ready');
  const statusRef = useRef<GameStatus>('ready');
  const [muted, setMuted] = useState(false);
  const [stageNum, setStageNum] = useState(1);
  const [progress, setProgress] = useState<{ maxUnlocked: number; cleared: number[] }>(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.maxUnlocked === 'number' && Array.isArray(parsed?.cleared)) {
          const clearedList = parsed.cleared.filter((n: unknown) => typeof n === 'number') as number[];
          const bumped = clearedList.includes(3) ? Math.max(parsed.maxUnlocked, 5) : parsed.maxUnlocked;
          return {
            maxUnlocked: Math.max(1, Math.min(STAGES.length, bumped)),
            cleared: clearedList,
          };
        }
      }
    } catch {
      // ignore
    }
    return { maxUnlocked: 1, cleared: [] };
  });
  const maxUnlockedRef = useRef(progress.maxUnlocked);
  maxUnlockedRef.current = progress.maxUnlocked;

  const markStagePassed = useCallback((passedStage: number) => {
    setProgress(prev => {
      const cleared = prev.cleared.includes(passedStage)
        ? prev.cleared
        : [...prev.cleared, passedStage].sort((a, b) => a - b);
      // Passing S3 unlocks BOTH optional S4 (90s Dash) and S5 (Boss 1: gVisor)!
      const unlockTarget = passedStage === 3 ? 5 : passedStage + 1;
      const maxUnlocked = Math.min(STAGES.length, Math.max(prev.maxUnlocked, unlockTarget));
      const next = { maxUnlocked, cleared };
      maxUnlockedRef.current = maxUnlocked;
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const [tipText, setTipText] = useState(
    '9-stage campaign: Road S1–S4 (with 90s Dash), then Boss Battles S5–S9 (with 90s Overdrive Boss)!'
  );
  const [tipTone, setTipTone] = useState<'neutral' | 'good' | 'warn'>('neutral');
  const [hud, setHud] = useState({
    score: 0,
    savedDollars: 0,
    solved: 0,
    goal: 5,
    timeLeft: 0,
    playerHp: 3,
    playerMaxHp: 3,
    bossHp: 4,
    bossMaxHp: 4,
    highScore: (() => {
      try {
        return Number(localStorage.getItem(HIGH_SCORE_KEY) || '0') || 0;
      } catch {
        return 0;
      }
    })(),
  });

  const simRef = useRef({
    stage: 1,
    score: 0,
    savedDollars: 0,
    highScore: hud.highScore,
    solvedInStage: 0,
    stageGoal: 5,
    timedSec: 0,
    timeLeft: 0,
    speed: 0.25,
    playerX: 0,
    playerTargetX: null as number | null,
    playerHp: 3,
    playerMaxHp: 3,
    invulnTimer: 0,
    jumpZ: 0,
    jumpVz: 0,
    stumbleTimer: 0,
    stridePhase: 0,
    roadScroll: 0,
    curve: 0,
    curveTarget: 0,
    curveTimer: 3.0,
    spawnTimer: 0.45,
    nextObjId: 1,
    computers: [] as TrackComputer[],
    popups: [] as FloatingPopup[],
    particles: [] as Particle[],
    stageClearTimer: 0,
    // Boss battle state (Stages 5-8)
    bossX: CANVAS_W / 2,
    bossDir: 1,
    bossHp: 4,
    bossMaxHp: 4,
    bossFlash: 0,
    bossShieldFlash: 0,
    bossTelegraph: 0,
    bossAttackTimer: 1.8,
    bossProblem: BOSS_PROBLEMS.Z,
    bossQueue: [] as BossTool[],
    rocks: [] as PlayerRock[],
    attacks: [] as BossAttack[],
    hudSyncAccum: 0,
  });

  const syncStatus = useCallback((next: GameStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const syncHudNow = useCallback(() => {
    const s = simRef.current;
    if (s.score > s.highScore) {
      s.highScore = s.score;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(s.highScore));
      } catch {
        // ignore
      }
    }
    setStageNum(s.stage);
    setHud({
      score: Math.floor(s.score),
      savedDollars: s.savedDollars,
      solved: s.solvedInStage,
      goal: s.stageGoal,
      timeLeft: Math.max(0, Math.ceil(s.timeLeft)),
      playerHp: s.playerHp,
      playerMaxHp: s.playerMaxHp,
      bossHp: s.bossHp,
      bossMaxHp: s.bossMaxHp,
      highScore: Math.floor(s.highScore),
    });
  }, []);

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 12) => {
    const s = simRef.current;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const spd = 45 + Math.random() * 95;
      s.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        color,
        size: 3 + Math.random() * 3.5,
        life: 1,
      });
    }
  }, []);

  const addPopup = useCallback((x: number, y: number, text: string, color: string) => {
    simRef.current.popups.push({ x, y, text, color, life: 1.1 });
  }, []);

  const nextBossProblem = useCallback((tools: BossTool[]) => {
    const s = simRef.current;
    if (s.bossQueue.length === 0) {
      const bag = [...tools];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      s.bossQueue = bag;
    }
    const chosen = s.bossQueue.shift() ?? tools[0];
    s.bossProblem = BOSS_PROBLEMS[chosen];
  }, []);

  const startStage = useCallback(
    (targetStage: number, resetScore: boolean, showIntro = true) => {
      const cfg = STAGES[Math.max(0, Math.min(STAGES.length - 1, targetStage - 1))];
      const s = simRef.current;
      s.stage = cfg.stage;
      if (resetScore) {
        s.score = 0;
        s.savedDollars = 0;
      }
      s.solvedInStage = 0;
      s.stageGoal = cfg.goalCount;
      s.timedSec = cfg.timedSec ?? 0;
      s.timeLeft = cfg.timedSec ?? 0;
      s.speed = cfg.speed;
      s.playerX = 0;
      s.playerTargetX = null;
      const maxLives = cfg.timedSec ? 9 : 3;
      s.playerHp = maxLives;
      s.playerMaxHp = maxLives;
      s.invulnTimer = 0;
      s.jumpZ = 0;
      s.jumpVz = 0;
      s.stumbleTimer = 0;
      s.curve = 0;
      s.curveTarget = 0;
      s.curveTimer = 3.0;
      s.spawnTimer = 0.35;
      s.computers = [];
      s.popups = [];
      s.particles = [];
      s.rocks = [];
      s.attacks = [];
      s.bossX = CANVAS_W / 2;
      s.bossDir = 1;
      s.bossHp = cfg.goalCount;
      s.bossMaxHp = cfg.goalCount;
      s.bossFlash = 0;
      s.bossShieldFlash = 0;
      s.bossTelegraph = 0;
      s.bossAttackTimer = 1.6;
      s.bossQueue = [];
      if (cfg.mode === 'boss' && cfg.bossTools) {
        nextBossProblem(cfg.bossTools);
      }
      setTipText(cfg.brief);
      setTipTone('neutral');
      syncStatus(showIntro ? 'stage-intro' : 'playing');
      syncHudNow();
    },
    [nextBossProblem, syncHudNow, syncStatus]
  );

  const resetGame = useCallback(
    (autoPlay = true) => {
      startStage(1, true, !autoPlay);
    },
    [startStage]
  );

  const triggerRoadTool = useCallback(
    (tool: RoadTool) => {
      const s = simRef.current;
      if (statusRef.current === 'ready' || statusRef.current === 'stage-intro') {
        syncStatus('playing');
      }
      if (statusRef.current !== 'playing') return;
      const cfg = STAGES[s.stage - 1];
      if (cfg.mode !== 'road' || !cfg.roadTools?.includes(tool)) return;

      if (s.jumpZ <= 0.05) {
        s.jumpVz = 2.6;
        sfxRef.current.jump();
      }

      const candidates = s.computers
        .filter(c => !c.solved && !c.missed && c.z > -0.02 && c.z < 0.96)
        .sort((a, b) => a.z - b.z);
      const target = candidates[0];
      if (!target) return;

      s.playerTargetX = target.lane;
      const hitX = CANVAS_W / 2 + target.lane * 170;

      if (target.problem.answer === tool) {
        target.solved = true;
        target.moneyCollected = true;
        target.moneyPop = 1;
        s.solvedInStage += 1;
        const pts = tool === 'C' ? 250 : tool === 'X' ? 150 : 100;
        const dollars = tool === 'C' ? 200 : 100;
        s.score += pts;
        s.savedDollars += dollars;
        sfxRef.current.money();
        addPopup(hitX, PLAYER_Y - 92, `+$${dollars} · ${ROAD_TOOL_META[tool].name}!`, '#4ade80');
        spawnBurst(hitX, PLAYER_Y - 62, '#4ade80', 14);
        setTipText(target.problem.successTip);
        setTipTone('good');
        syncHudNow();

        if (!cfg.timedSec && s.solvedInStage >= s.stageGoal) {
          markStagePassed(s.stage);
          s.stageClearTimer = 2.5;
          sfxRef.current.stageClear();
          setTipText(`Stage ${s.stage} Clear! ${cfg.takeaway}`);
          setTipTone('good');
          syncStatus('stage-clear');
        }
      } else {
        target.missed = true;
        s.playerHp = Math.max(0, s.playerHp - 1);
        s.stumbleTimer = 0.48;
        sfxRef.current.wrong();
        addPopup(hitX, PLAYER_Y - 78, `MISS! -1 ♥`, '#f87171');
        spawnBurst(hitX, PLAYER_Y - 38, '#f87171', 8);
        setTipText(target.problem.wrongHint);
        setTipTone('warn');
        syncHudNow();
        if (s.playerHp <= 0) {
          sfxRef.current.playerHurt();
          setTipText(`GG! ${s.playerMaxHp} misses on Stage ${s.stage} — press SPACE or R to replay Stage ${s.stage}!`);
          syncStatus('stage-failed');
        }
      }
    },
    [addPopup, markStagePassed, spawnBurst, syncHudNow, syncStatus]
  );

  const throwBossTool = useCallback(
    (tool: BossTool) => {
      const s = simRef.current;
      if (statusRef.current === 'stage-intro') {
        syncStatus('playing');
      }
      if (statusRef.current !== 'playing') return;
      const cfg = STAGES[s.stage - 1];
      if (cfg.mode !== 'boss' || !cfg.bossTools?.includes(tool)) return;
      if (s.rocks.length >= 2) return;

      const meta = BOSS_TOOL_META[tool];
      const startX = CANVAS_W / 2 + s.playerX * 220;
      const startY = PLAYER_Y - 46;
      sfxRef.current.throwRock();

      s.rocks.push({
        x: startX,
        y: startY,
        startX,
        startY,
        targetX: s.bossX,
        targetY: 160,
        t: 0,
        tool,
        color: meta.color,
        label: meta.name,
      });
    },
    [syncStatus]
  );

  const togglePause = useCallback(() => {
    if (statusRef.current === 'playing') {
      syncStatus('paused');
    } else if (
      statusRef.current === 'paused' ||
      statusRef.current === 'stage-intro' ||
      statusRef.current === 'ready'
    ) {
      syncStatus('playing');
    } else if (statusRef.current === 'stage-failed') {
      startStage(simRef.current.stage, false, false);
    } else if (statusRef.current === 'victory') {
      resetGame(true);
    }
  }, [resetGame, startStage, syncStatus]);

  const toggleMute = useCallback(() => {
    setMuted(prev => {
      const next = !prev;
      sfxRef.current.muted = next;
      if (next) {
        sfxRef.current.stopBgm();
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!open && statusRef.current === 'playing') {
      syncStatus('paused');
    }
  }, [open, syncStatus]);

  // Manage 2 gentle MIDI-like chiptune tracks (Road Theme vs Boss Battle Theme)
  useEffect(() => {
    const sfx = sfxRef.current;
    if (open && status === 'playing' && !muted) {
      const cfg = STAGES[stageNum - 1];
      sfx.startBgm(cfg.mode, Boolean(cfg.timedSec));
    } else {
      sfx.stopBgm();
    }
    return () => {
      sfx.stopBgm();
    };
  }, [open, status, stageNum, muted]);

  // Keyboard bindings while overlay is open
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (statusRef.current === 'victory') {
          startStage(1, true, true);
        } else {
          startStage(simRef.current.stage, false, false);
        }
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        if (statusRef.current === 'ready') {
          startStage(1, true, true);
        } else if (statusRef.current === 'stage-intro') {
          syncStatus('playing');
        } else if (statusRef.current === 'stage-clear') {
          if (simRef.current.stage < STAGES.length) {
            const nextStage = simRef.current.stage === 3 ? 5 : simRef.current.stage + 1;
            startStage(nextStage, false, true);
          } else {
            syncStatus('victory');
          }
        } else if (statusRef.current === 'stage-failed') {
          startStage(simRef.current.stage, false, false);
        } else if (statusRef.current === 'victory') {
          resetGame(true);
        } else if (statusRef.current === 'playing') {
          if (simRef.current.jumpZ <= 0.05) {
            simRef.current.jumpVz = 2.75;
            sfxRef.current.jump();
          }
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        keysRef.current.left = true;
        simRef.current.playerTargetX = null;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        keysRef.current.right = true;
        simRef.current.playerTargetX = null;
      }

      const up = e.key.toUpperCase();
      const cfg = STAGES[simRef.current.stage - 1];
      if (cfg.mode === 'road') {
        if (up === 'Z' || up === 'X' || up === 'C') {
          e.preventDefault();
          triggerRoadTool(up as RoadTool);
        }
      } else {
        // Boss stages S5–S9: Z (gVisor), X (atenet-egress), C (WorkerPool), V (GCS Snapshot)
        if (up === 'Z' || up === 'X' || up === 'C' || up === 'V') {
          e.preventDefault();
          throwBossTool(up as BossTool);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [open, onClose, resetGame, startStage, syncStatus, throwBossTool, togglePause, triggerRoadTool]);

  // Main 60fps simulation + Canvas renderer
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTs = performance.now();

    const project = (roadX: number, z: number, curve: number) => {
      const clampedZ = Math.max(-0.18, Math.min(1.05, z));
      const depth = 1 - clampedZ;
      const persp = 0.16 + 0.84 * Math.pow(Math.max(0, depth), 1.55);
      const y = HORIZON_Y + (PLAYER_Y - HORIZON_Y) * Math.pow(Math.max(0, depth), 1.48);
      const roadHalfW = 40 + 270 * persp;
      const curveOffset = curve * Math.pow(clampedZ, 2) * 120;
      const centerX = CANVAS_W / 2 + curveOffset;
      const x = centerX + roadX * roadHalfW;
      return { x, y, scale: persp, roadHalfW, centerX };
    };

    const pickProblemForRoad = (tools: RoadTool[]): RoadProblem => {
      const pool: RoadProblem[] = [];
      for (const tool of tools) {
        const weight = tool === tools[tools.length - 1] ? 2 : 1;
        for (let w = 0; w < weight; w++) pool.push(...ROAD_PROBLEMS[tool]);
      }
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const update = (dt: number) => {
      const s = simRef.current;
      const curStatus = statusRef.current;
      const cfg = STAGES[s.stage - 1];

      for (const p of s.popups) {
        p.y -= 36 * dt;
        p.life -= dt * 0.95;
      }
      s.popups = s.popups.filter(p => p.life > 0);
      for (const pt of s.particles) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 210 * dt;
        pt.life -= dt * 1.45;
      }
      s.particles = s.particles.filter(pt => pt.life > 0);

      if (curStatus === 'stage-clear') {
        s.stageClearTimer -= dt;
        s.stridePhase += dt * 8;
        if (s.stageClearTimer <= 0) {
          if (s.stage < STAGES.length) {
            const nextStage = s.stage === 3 ? 5 : s.stage + 1;
            startStage(nextStage, false, true);
          } else {
            syncStatus('victory');
          }
        }
        return;
      }

      if (curStatus !== 'playing') return;

      // Shared jump & invulnerability physics
      if (s.jumpZ > 0 || s.jumpVz !== 0) {
        s.jumpZ += s.jumpVz * dt;
        s.jumpVz -= 7.4 * dt;
        if (s.jumpZ <= 0) {
          s.jumpZ = 0;
          s.jumpVz = 0;
        }
      }
      if (s.stumbleTimer > 0) s.stumbleTimer = Math.max(0, s.stumbleTimer - dt);
      if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);

      // Player steering
      let move = 0;
      if (keysRef.current.left) move -= 1;
      if (keysRef.current.right) move += 1;
      if (move !== 0) {
        const steerSpeed = cfg.mode === 'boss' ? 1.55 : 1.45;
        s.playerX = Math.max(-0.88, Math.min(0.88, s.playerX + move * steerSpeed * dt));
      } else if (s.playerTargetX !== null && cfg.mode === 'road') {
        const diff = s.playerTargetX - s.playerX;
        s.playerX += diff * Math.min(1, dt * 8);
        if (Math.abs(diff) < 0.02) s.playerTargetX = null;
      }

      // ── BOSS STAGES (S5 – S9) WITH LIVE BOSS ATTACKS TO DODGE! ──
      if (cfg.mode === 'boss') {
        s.stridePhase += dt * 7;

        // S9: 90s Overdrive Boss endurance countdown!
        let overdriveFrac = 0;
        if (cfg.timedSec) {
          s.timeLeft -= dt;
          overdriveFrac = Math.min(1, (cfg.timedSec - s.timeLeft) / cfg.timedSec);
          if (s.timeLeft <= 0) {
            s.timeLeft = 0;
            s.attacks = [];
            s.score += 1800;
            markStagePassed(s.stage);
            sfxRef.current.victory();
            setTipText('ALL 9 STAGES MASTERED! Pick any stage above to replay!');
            setTipTone('good');
            syncHudNow();
            syncStatus('victory');
            return;
          }
        }

        const bossSpeed = 75 + (s.stage - 5) * 24 + overdriveFrac * 45;
        s.bossX += s.bossDir * bossSpeed * dt;
        if (s.bossX > CANVAS_W - 120) s.bossDir = -1;
        if (s.bossX < 120) s.bossDir = 1;
        if (s.bossFlash > 0) s.bossFlash = Math.max(0, s.bossFlash - dt);
        if (s.bossShieldFlash > 0) s.bossShieldFlash = Math.max(0, s.bossShieldFlash - dt);

        // Boss attack cadence + telegraph!
        s.bossAttackTimer -= dt;
        if (s.bossAttackTimer <= 0.4 && s.bossAttackTimer > 0) {
          s.bossTelegraph = 1;
        } else {
          s.bossTelegraph = 0;
        }

        if (s.bossAttackTimer <= 0) {
          const baseInterval = cfg.bossFireInterval ?? 2.0;
          const interval = Math.max(0.88, baseInterval - overdriveFrac * 0.28);
          s.bossAttackTimer = interval + Math.random() * (cfg.timedSec ? 0.3 : 0.45);
          sfxRef.current.bossShoot();

          const px = CANVAS_W / 2 + s.playerX * 220;
          const spawnY = 192;
          const labels = ['SYSCALL', 'LEAK', 'OOM', 'BUG'];
          const atkLabel = labels[Math.floor(Math.random() * labels.length)];

          // Only S9 (90s Overdrive Boss) fires low ground shockwaves you JUMP over with Space!
          const waveChance = s.stage === 9 ? 0.42 : 0;
          if (waveChance > 0 && Math.random() < waveChance) {
            const dir = px >= s.bossX ? 1 : -1;
            const waveSpeed = s.stage === 9 ? 255 + overdriveFrac * 40 : 215;
            s.attacks.push({
              x: dir > 0 ? 40 : CANVAS_W - 40,
              y: PLAYER_Y - 12,
              vx: dir * waveSpeed,
              vy: 0,
              radius: 16,
              kind: 'wave',
              label: 'WAVE',
              hit: false,
            });
          } else {
            // Normal Boss attack: always spits a single aimed red glitch bolt
            const dx = px - s.bossX;
            const dy = PLAYER_Y - 22 - spawnY;
            const boltSpeed = 165 + (s.stage - 5) * 22 + overdriveFrac * 35;
            const baseAngle = Math.atan2(dy, dx);
            s.attacks.push({
              x: s.bossX,
              y: spawnY,
              vx: Math.cos(baseAngle) * boltSpeed,
              vy: Math.sin(baseAngle) * boltSpeed,
              radius: 11,
              kind: 'bolt',
              label: atkLabel,
              hit: false,
            });
          }
        }

        // Move Boss attacks & check dodge / hit against player!
        const playerScreenX = CANVAS_W / 2 + s.playerX * 220;
        const playerScreenY = PLAYER_Y - 24 - s.jumpZ * 92;
        for (const atk of s.attacks) {
          atk.x += atk.vx * dt;
          atk.y += atk.vy * dt;
          if (!atk.hit && s.invulnTimer <= 0) {
            // Waves can be jumped right over (jumpZ > 0.25 clears wave cleanly!)
            const dist = Math.hypot(atk.x - playerScreenX, atk.y - playerScreenY);
            const hitRadius = atk.kind === 'wave' ? 24 : 22;
            if (dist < hitRadius) {
              atk.hit = true;
              s.playerHp = Math.max(0, s.playerHp - 1);
              s.invulnTimer = 1.3;
              s.stumbleTimer = 0.45;
              sfxRef.current.playerHurt();
              addPopup(playerScreenX, playerScreenY - 36, 'OUCH! DODGE ←/→', '#f87171');
              spawnBurst(playerScreenX, playerScreenY, '#f87171', 12);
              syncHudNow();
              if (s.playerHp <= 0) {
                setTipText(`Hit ${s.playerMaxHp} times! Dodge Boss bolts with ←/→ (or A/D) and Space to jump — press SPACE to retry!`);
                setTipTone('warn');
                syncStatus('stage-failed');
                return;
              }
            }
          }
        }
        s.attacks = s.attacks.filter(
          a => !a.hit && a.y < CANVAS_H + 30 && a.x > -40 && a.x < CANVAS_W + 40
        );

        // Update player thrown tool rocks
        for (const rock of s.rocks) {
          rock.t += dt * 2.25;
          rock.targetX = s.bossX;
          const u = Math.min(1, rock.t);
          rock.x = rock.startX + (rock.targetX - rock.startX) * u;
          rock.y = rock.startY + (rock.targetY - rock.startY) * u - Math.sin(u * Math.PI) * 58;

          if (rock.t >= 1) {
            if (rock.tool === s.bossProblem.answer) {
              if (cfg.timedSec) {
                s.solvedInStage += 1;
              } else {
                s.bossHp = Math.max(0, s.bossHp - 1);
                s.solvedInStage = s.bossMaxHp - s.bossHp;
              }
              s.bossFlash = 0.42;
              const pts = cfg.timedSec ? 400 : 350;
              const dollars = cfg.timedSec ? 300 : 250;
              s.score += pts;
              s.savedDollars += dollars;
              sfxRef.current.bossHit();
              addPopup(s.bossX, 122, `HIT! +$${dollars} (${rock.label})`, '#4ade80');
              spawnBurst(s.bossX, 152, rock.color, 18);
              spawnBurst(s.bossX, 144, '#4ade80', 10);
              setTipText(s.bossProblem.successTip);
              setTipTone('good');
              syncHudNow();

              if (!cfg.timedSec && s.bossHp <= 0) {
                s.attacks = [];
                markStagePassed(s.stage);
                if (s.stage === STAGES.length) {
                  sfxRef.current.victory();
                  s.score += 1500;
                  syncHudNow();
                  setTipText('ALL 9 STAGES MASTERED! Pick any stage above to replay!');
                  syncStatus('victory');
                } else {
                  s.stageClearTimer = 2.5;
                  sfxRef.current.stageClear();
                  setTipText(`Stage ${s.stage} Clear! ${cfg.takeaway}`);
                  syncStatus('stage-clear');
                }
              } else if (cfg.bossTools) {
                nextBossProblem(cfg.bossTools);
              }
            } else {
              // Wrong tool: Boss blocks it and immediately counter-spits 2 bolts!
              s.bossShieldFlash = 0.45;
              sfxRef.current.wrong();
              sfxRef.current.bossShoot();
              addPopup(s.bossX, 130, `SHIELDED! 2x COUNTER!`, '#f87171');
              spawnBurst(s.bossX, 154, '#94a3b8', 8);

              const px = CANVAS_W / 2 + s.playerX * 220;
              const spawnY = 192;
              const dx = px - s.bossX;
              const dy = PLAYER_Y - 22 - spawnY;
              const boltSpeed = 175 + (s.stage - 5) * 20;
              const baseAngle = Math.atan2(dy, dx);
              for (const a of [baseAngle - 0.2, baseAngle + 0.2]) {
                s.attacks.push({
                  x: s.bossX,
                  y: spawnY,
                  vx: Math.cos(a) * boltSpeed,
                  vy: Math.sin(a) * boltSpeed,
                  radius: 11,
                  kind: 'bolt',
                  label: 'COUNTER',
                  hit: false,
                });
              }

              setTipText(s.bossProblem.wrongHint);
              setTipTone('warn');
            }
          }
        }
        s.rocks = s.rocks.filter(r => r.t < 1);
        return;
      }

      // ── ROAD STAGES (S1 – S4, including S4 90s Faster Dash!) ──
      if (cfg.timedSec) {
        s.timeLeft -= dt;
        // Gently ramp up speed slightly over the 90 seconds (staying readable!)
        const elapsedFrac = Math.min(1, (cfg.timedSec - s.timeLeft) / cfg.timedSec);
        s.speed = cfg.speed + elapsedFrac * 0.07;
        if (s.timeLeft <= 0) {
          s.timeLeft = 0;
          markStagePassed(s.stage);
          s.stageClearTimer = 2.6;
          s.score += 800;
          sfxRef.current.stageClear();
          setTipText(`90s Turbo Dash Complete! ${cfg.takeaway}`);
          setTipTone('good');
          syncHudNow();
          syncStatus('stage-clear');
          return;
        }
      }

      s.curveTimer -= dt;
      if (s.curveTimer <= 0) {
        s.curveTimer = cfg.timedSec ? 2.2 + Math.random() * 1.8 : 3.2 + Math.random() * 2.5;
        const dirs = cfg.timedSec ? [-0.55, -0.3, 0, 0.3, 0.55] : [-0.38, -0.18, 0, 0, 0.18, 0.38];
        s.curveTarget = dirs[Math.floor(Math.random() * dirs.length)];
      }
      s.curve += (s.curveTarget - s.curve) * Math.min(1, dt * 1.2);

      const activeSpeed = s.stumbleTimer > 0 ? s.speed * 0.48 : s.speed;
      s.roadScroll = (s.roadScroll + activeSpeed * 3.6 * dt) % 1;
      s.stridePhase += dt * (7 + activeSpeed * 19);

      s.spawnTimer -= dt;
      const maxActive = cfg.timedSec ? 3 : 2;
      const minZClear = cfg.timedSec ? 0.62 : 0.56;
      const activeUnsolved = s.computers.filter(c => !c.solved && !c.missed && c.z > 0.05);
      const needsImmediate = activeUnsolved.length === 0 && s.computers.every(c => c.z < 0.85);
      if ((needsImmediate || s.spawnTimer <= 0) && activeUnsolved.length < maxActive && cfg.roadTools) {
        if (needsImmediate || s.computers.every(c => c.z < minZClear)) {
          s.spawnTimer = cfg.timedSec ? 0.95 : Math.max(1.15, 1.45 - (s.stage - 1) * 0.12);
          const lanes = [-0.46, 0, 0.46];
          const lane = lanes[Math.floor(Math.random() * lanes.length)];
          s.computers.push({
            id: s.nextObjId++,
            lane,
            z: 1.0,
            problem: pickProblemForRoad(cfg.roadTools),
            moneyPop: 0,
            solved: false,
            moneyCollected: false,
            missed: false,
          });
        }
      }

      for (const comp of s.computers) {
        comp.z -= activeSpeed * dt * 0.85;
        if (comp.solved) {
          comp.moneyPop = Math.min(1.15, comp.moneyPop + dt * 2.3);
        } else if (comp.z < 0.72 && comp.z > 0.0) {
          const phase = Math.max(0, Math.min(1, (0.72 - comp.z) / 0.65));
          comp.moneyPop = 0.25 + Math.sin(phase * Math.PI * 0.85) * 0.65;
        }

        if (!comp.solved && !comp.missed && comp.z <= 0.03) {
          comp.missed = true;
          s.playerHp = Math.max(0, s.playerHp - 1);
          s.stumbleTimer = 0.48;
          sfxRef.current.wrong();
          const pr = project(comp.lane, 0.04, s.curve);
          addPopup(pr.x, PLAYER_Y - 72, `MISS! USE [${comp.problem.answer}]`, '#f87171');
          spawnBurst(pr.x, PLAYER_Y - 26, '#f87171', 8);
          setTipText(comp.problem.wrongHint);
          setTipTone('warn');
          syncHudNow();
          if (s.playerHp <= 0) {
            sfxRef.current.playerHurt();
            setTipText(`GG! ${s.playerMaxHp} misses on Stage ${s.stage} — press SPACE or R to replay Stage ${s.stage}!`);
            syncStatus('stage-failed');
            return;
          }
        }
      }
      s.computers = s.computers.filter(c => c.z > -0.15);

      s.hudSyncAccum += dt;
      if (s.hudSyncAccum >= 0.12) {
        s.hudSyncAccum = 0;
        syncHudNow();
      }
    };

    const drawDollarBill = (ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, tilt = 0) => {
      const bw = Math.max(12, 50 * scale);
      const bh = Math.max(7, 26 * scale);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = Math.max(1.2, 2 * scale);
      ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
      ctx.fillStyle = '#bbf7d0';
      ctx.fillRect(-bw * 0.36, -bh * 0.3, bw * 0.72, bh * 0.6);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-bw * 0.14, -bh / 2, bw * 0.28, bh);
      if (scale > 0.24) {
        ctx.fillStyle = '#14532d';
        ctx.font = `bold ${Math.max(10, Math.round(17 * scale))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
      }
      ctx.restore();
    };

    const drawRetroComputer = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      baseY: number,
      scale: number,
      comp: TrackComputer,
      isNextTarget: boolean
    ) => {
      const w = Math.max(14, 92 * scale);
      const h = Math.max(11, 70 * scale);
      const x = cx - w / 2;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 2 * scale, w * 0.56, Math.max(2, 7 * scale), 0, 0, Math.PI * 2);
      ctx.fill();

      if (isNextTarget && !comp.solved && !comp.missed) {
        ctx.strokeStyle = comp.problem.badgeColor;
        ctx.lineWidth = Math.max(1.5, 3 * scale);
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 2 * scale, w * 0.68, Math.max(4, 11 * scale), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const baseH = h * 0.28;
      ctx.fillStyle = '#d6d3c4';
      ctx.fillRect(x - w * 0.04, baseY - baseH, w * 1.08, baseH);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1, 2 * scale);
      ctx.strokeRect(x - w * 0.04, baseY - baseH, w * 1.08, baseH);
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + w * 0.55, baseY - baseH * 0.62, w * 0.34, Math.max(2, baseH * 0.24));
      ctx.fillStyle = comp.solved ? '#22c55e' : comp.problem.badgeColor;
      ctx.fillRect(x + w * 0.1, baseY - baseH * 0.6, Math.max(2, w * 0.1), Math.max(2, baseH * 0.25));

      const monW = w * 0.88;
      const monH = h * 0.72;
      const monX = cx - monW / 2;
      const monY = baseY - baseH - monH + 1;
      ctx.fillStyle = '#e7e5d8';
      ctx.fillRect(monX, monY, monW, monH);
      ctx.strokeRect(monX, monY, monW, monH);

      const pad = monW * 0.11;
      ctx.fillStyle = comp.solved ? '#052e16' : '#0f172a';
      ctx.fillRect(monX + pad, monY + pad * 0.85, monW - pad * 2, monH - pad * 1.75);

      if (comp.moneyPop > 0.05 && (!comp.moneyCollected || comp.solved)) {
        const lift = comp.moneyPop * (comp.solved ? 84 : 46) * scale;
        drawDollarBill(
          ctx,
          cx,
          monY - lift * 0.75 - 8 * scale,
          scale * (comp.solved ? 1.05 : 0.88),
          Math.sin(comp.moneyPop * Math.PI * 2) * 0.16
        );
      }

      if (scale > 0.16 && !comp.solved && !comp.missed) {
        const fontSize = Math.max(10, Math.min(13, Math.round(13.5 * Math.min(1, scale * 1.35))));
        ctx.font = `bold ${fontSize}px monospace`;
        const text = comp.problem.label;
        const tw = ctx.measureText(text).width;
        const pillW = tw + 18;
        const pillH = fontSize + 10;
        const pillY = monY - Math.max(38, 66 * scale) - pillH;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.beginPath();
        ctx.roundRect(cx - pillW / 2, pillY, pillW, pillH, 6);
        ctx.fill();
        ctx.strokeStyle = comp.problem.badgeColor;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, cx, pillY + pillH / 2 + 0.5);
      }
    };

    const drawAgentHero = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      groundY: number,
      jumpZ: number,
      stride: number,
      stumbling: boolean,
      invuln: number
    ) => {
      if (invuln > 0 && Math.floor(invuln * 14) % 2 === 0) return;

      const y = groundY - jumpZ * 92;
      const shScale = Math.max(0.45, 1 - jumpZ * 0.45);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 5, 24 * shScale, 7 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, y);
      if (stumbling) ctx.rotate(Math.sin(stride * 3.5) * 0.22);

      const leftStep = jumpZ > 0.05 ? -5 : Math.sin(stride) * 6;
      const rightStep = jumpZ > 0.05 ? -5 : -Math.sin(stride) * 6;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-13, -6 + leftStep * 0.45, 10, 9);
      ctx.fillRect(3, -6 + rightStep * 0.45, 10, 9);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-14, 0 + leftStep * 0.45, 11, 4);
      ctx.fillRect(3, 0 + rightStep * 0.45, 11, 4);

      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-16, -34, 32, 28);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-16, -34, 32, 28);

      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(-10, -29, 20, 17);
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-10, -29, 20, 17);
      ctx.fillStyle = '#0284c7';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AI', 0, -20);

      const armY = jumpZ > 0.08 ? -38 : -28;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-23, armY, 7, 14);
      ctx.fillRect(16, armY, 7, 14);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-23, armY, 7, 14);
      ctx.strokeRect(16, armY, 7, 14);

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(-14, -56, 28, 22, 8);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-17, -51, 4, 12);
      ctx.fillRect(13, -51, 4, 12);
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(0, -64);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -66, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    const drawBossArena = (ctx: CanvasRenderingContext2D) => {
      const s = simRef.current;

      const bg = ctx.createLinearGradient(0, 34, 0, CANVAS_H);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(0.55, '#1e1b4b');
      bg.addColorStop(1, '#1e293b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 34, CANVAS_W, CANVAS_H - 34);

      // Perspective cyber grid floor
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const y = 245 + i * 20;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_W, y);
        ctx.stroke();
      }
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 2 + i * 36, 245);
        ctx.lineTo(CANVAS_W / 2 + i * 115, CANVAS_H);
        ctx.stroke();
      }

      // Boss HP bar (or 90s Overdrive Countdown Bar on S9!)
      const bossCfg = STAGES[s.stage - 1];
      const hpBarW = 260;
      const hpX = (CANVAS_W - hpBarW) / 2;
      ctx.fillStyle = '#020617';
      ctx.fillRect(hpX, 46, hpBarW, 14);
      const barFrac = bossCfg.timedSec
        ? Math.max(0, s.timeLeft / bossCfg.timedSec)
        : s.bossHp / s.bossMaxHp;
      ctx.fillStyle = bossCfg.timedSec ? '#f97316' : '#ef4444';
      ctx.fillRect(hpX + 2, 48, (hpBarW - 4) * barFrac, 10);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hpX, 46, hpBarW, 14);
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        bossCfg.timedSec
          ? `OVERDRIVE BOSS · SURVIVE ${Math.max(0, Math.ceil(s.timeLeft))}s`
          : `CHAOS BOSS HP: ${s.bossHp} / ${s.bossMaxHp}`,
        CANVAS_W / 2,
        53
      );

      // Boss Problem Banner
      const prob = s.bossProblem;
      const boxW = 368;
      const boxH = 44;
      const boxX = Math.max(14, Math.min(CANVAS_W - boxW - 14, s.bossX - boxW / 2));
      const boxY = 67;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 9);
      ctx.fill();
      ctx.strokeStyle = prob.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = prob.color;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`PROBLEM: ${prob.title}`, boxX + boxW / 2, boxY + 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '11px monospace';
      ctx.fillText(prob.desc, boxX + boxW / 2, boxY + 33);

      // Boss Sprite
      const bx = s.bossX;
      const by = 166 + Math.sin(s.stridePhase * 0.8) * 5;
      ctx.save();
      ctx.translate(bx, by);

      if (s.bossShieldFlash > 0) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 62, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = s.bossFlash > 0 ? '#ffffff' : '#334155';
      ctx.fillRect(-52, -38, 104, 72);
      ctx.strokeStyle = prob.color;
      ctx.lineWidth = 3;
      ctx.strokeRect(-52, -38, 104, 72);

      // Visor + eyes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-40, -24, 80, 26);
      ctx.fillStyle = s.bossFlash > 0 ? '#fde047' : prob.color;
      ctx.fillRect(-28, -16, 18, 10);
      ctx.fillRect(10, -16, 18, 10);

      // Mouth / attack cannon (glows bright orange-red right before firing!)
      ctx.fillStyle = s.bossTelegraph > 0 ? '#ef4444' : '#0f172a';
      ctx.fillRect(-36, 10, 72, 16);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = s.bossTelegraph > 0 ? '#fde047' : i % 2 === 0 ? '#ef4444' : '#f59e0b';
        ctx.fillRect(-30 + i * 11, 14, 7, 8);
      }

      // Arms
      ctx.fillStyle = '#475569';
      ctx.fillRect(-68, -12, 16, 32);
      ctx.fillRect(52, -12, 16, 32);
      ctx.restore();

      // Dotted aiming line from agent to boss weak point
      const px = CANVAS_W / 2 + s.playerX * 220;
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, PLAYER_Y - 52);
      ctx.lineTo(s.bossX, by + 20);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.bossX, by + 4, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Incoming Boss Attacks to Dodge!
      for (const atk of s.attacks) {
        if (atk.kind === 'wave') {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.ellipse(atk.x, atk.y, 22, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.font = 'bold 9px monospace';
          ctx.fillStyle = '#0f172a';
          ctx.textAlign = 'center';
          ctx.fillText('JUMP!', atk.x, atk.y + 3);
        } else {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(atk.x, atk.y, atk.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.font = 'bold 9px monospace';
          ctx.fillStyle = '#fef08a';
          ctx.textAlign = 'center';
          ctx.fillText(atk.label, atk.x, atk.y - 14);
        }
      }

      // Thrown Tool Rocks
      for (const rock of s.rocks) {
        ctx.save();
        ctx.translate(rock.x, rock.y);
        ctx.rotate(rock.t * Math.PI * 4);
        ctx.fillStyle = rock.color;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        ctx.font = 'bold 10px monospace';
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(rock.label, rock.x, rock.y - 18);
      }

      drawAgentHero(ctx, px, PLAYER_Y, s.jumpZ, s.stridePhase, s.stumbleTimer > 0, s.invulnTimer);
    };

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = simRef.current;
      const cfg = STAGES[s.stage - 1];

      if (cfg.mode === 'boss') {
        drawBossArena(ctx);
      } else {
        const skyGrad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
        if (cfg.timedSec) {
          // Dramatic sunset sky for S4 90s Turbo Dash!
          skyGrad.addColorStop(0, '#312e81');
          skyGrad.addColorStop(0.55, '#0284c7');
          skyGrad.addColorStop(1, '#7dd3fc');
        } else {
          skyGrad.addColorStop(0, '#1d4ed8');
          skyGrad.addColorStop(0.55, '#38bdf8');
          skyGrad.addColorStop(1, '#bae6fd');
        }
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, CANVAS_W, HORIZON_Y);

        const cloudShift = -s.curve * 40;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        const drawCloud = (cx: number, cy: number, sc: number) => {
          ctx.fillRect(cx - 22 * sc, cy, 44 * sc, 10 * sc);
          ctx.fillRect(cx - 12 * sc, cy - 8 * sc, 26 * sc, 10 * sc);
        };
        drawCloud(115 + cloudShift, 52, 1.1);
        drawCloud(340 + cloudShift * 0.8, 38, 0.9);
        drawCloud(555 + cloudShift * 1.1, 56, 1.15);

        const mShift = -s.curve * 65;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(0, HORIZON_Y);
        for (const [px, ph] of [
          [50, 36],
          [170, 22],
          [295, 42],
          [440, 26],
          [580, 38],
          [700, 24],
        ]) {
          ctx.lineTo(px + mShift - 65, HORIZON_Y);
          ctx.lineTo(px + mShift, HORIZON_Y - ph);
          ctx.lineTo(px + mShift + 65, HORIZON_Y);
        }
        ctx.lineTo(CANVAS_W, HORIZON_Y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, HORIZON_Y, CANVAS_W, CANVAS_H - HORIZON_Y);

        const bands = 22;
        for (let i = 0; i < bands; i++) {
          const zFar = 1 - (i + s.roadScroll) / bands;
          const zNear = 1 - (i + 1 + s.roadScroll) / bands;
          if (zNear > 1 || zFar < -0.05) continue;
          const pFar = project(0, Math.min(1, zFar), s.curve);
          const pNear = project(0, Math.max(-0.05, zNear), s.curve);
          const alt = i % 2 === 0;

          ctx.fillStyle = alt ? '#e2e8f0' : '#f1f5f9';
          ctx.fillRect(0, pFar.y, CANVAS_W, Math.max(1, pNear.y - pFar.y + 1));

          ctx.fillStyle = alt ? '#f8fafc' : '#e0f2fe';
          ctx.beginPath();
          ctx.moveTo(pFar.centerX - pFar.roadHalfW, pFar.y);
          ctx.lineTo(pFar.centerX + pFar.roadHalfW, pFar.y);
          ctx.lineTo(pNear.centerX + pNear.roadHalfW, pNear.y + 1);
          ctx.lineTo(pNear.centerX - pNear.roadHalfW, pNear.y + 1);
          ctx.closePath();
          ctx.fill();

          const curbFar = Math.max(2, pFar.roadHalfW * 0.05);
          const curbNear = Math.max(3, pNear.roadHalfW * 0.05);
          ctx.fillStyle = alt ? (cfg.timedSec ? '#7c3aed' : '#0284c7') : '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(pFar.centerX - pFar.roadHalfW - curbFar, pFar.y);
          ctx.lineTo(pFar.centerX - pFar.roadHalfW, pFar.y);
          ctx.lineTo(pNear.centerX - pNear.roadHalfW, pNear.y + 1);
          ctx.lineTo(pNear.centerX - pNear.roadHalfW - curbNear, pNear.y + 1);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(pFar.centerX + pFar.roadHalfW, pFar.y);
          ctx.lineTo(pFar.centerX + pFar.roadHalfW + curbFar, pFar.y);
          ctx.lineTo(pNear.centerX + pNear.roadHalfW + curbNear, pNear.y + 1);
          ctx.lineTo(pNear.centerX + pNear.roadHalfW, pNear.y + 1);
          ctx.closePath();
          ctx.fill();
        }

        const upcomingUnsolved = s.computers
          .filter(c => !c.solved && !c.missed && c.z > 0.0)
          .sort((a, b) => a.z - b.z);
        const nextUnsolved = upcomingUnsolved[0];
        const secondUnsolved = upcomingUnsolved[1];

        // Always-visible "HOST NOW" banner in the sky so players clearly see what to host (especially on 90s Dash!)
        if (nextUnsolved) {
          const bannerW = secondUnsolved ? 510 : 300;
          const bannerH = 30;
          const bx = (CANVAS_W - bannerW) / 2;
          const by = 44;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
          ctx.beginPath();
          ctx.roundRect(bx, by, bannerW, bannerH, 8);
          ctx.fill();
          ctx.strokeStyle = nextUnsolved.problem.badgeColor;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.textBaseline = 'middle';
          ctx.textAlign = secondUnsolved ? 'left' : 'center';
          ctx.font = 'bold 12px monospace';
          ctx.fillStyle = nextUnsolved.problem.badgeColor;
          const hostText = `HOST NOW: ${nextUnsolved.problem.label}`;
          ctx.fillText(hostText, secondUnsolved ? bx + 14 : CANVAS_W / 2, by + bannerH / 2 + 0.5);

          if (secondUnsolved) {
            ctx.textAlign = 'right';
            ctx.font = '11px monospace';
            ctx.fillStyle = '#94a3b8';
            ctx.fillText(`NEXT: ${secondUnsolved.problem.label}`, bx + bannerW - 14, by + bannerH / 2 + 0.5);
          }
        }

        const sorted = [...s.computers].sort((a, b) => b.z - a.z);
        for (const comp of sorted) {
          if (comp.z < -0.06 || comp.z > 1.0) continue;
          const pr = project(comp.lane, comp.z, s.curve);
          drawRetroComputer(ctx, pr.x, pr.y, pr.scale, comp, nextUnsolved?.id === comp.id);
        }

        const heroProj = project(s.playerX, 0.02, s.curve);
        drawAgentHero(ctx, heroProj.x, PLAYER_Y, s.jumpZ, s.stridePhase, s.stumbleTimer > 0, 0);
      }

      // Particles & Floating Popups
      for (const pt of s.particles) {
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;
      for (const pop of s.popups) {
        ctx.globalAlpha = Math.max(0, Math.min(1, pop.life));
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;

      // Top Retro HUD Bar
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(0, 0, CANVAS_W, 34);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 33, CANVAS_W, 2);

      ctx.font = 'bold 12px monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde047';
      ctx.fillText(cfg.label.toUpperCase(), 12, 17);

      const hearts =
        s.playerMaxHp > 3
          ? `♥×${s.playerHp}`
          : '♥'.repeat(s.playerHp) + '♡'.repeat(Math.max(0, s.playerMaxHp - s.playerHp));
      ctx.fillStyle = '#f87171';
      ctx.fillText(hearts, 128, 17);

      if (cfg.mode === 'boss') {
        if (cfg.timedSec) {
          ctx.fillStyle = '#94a3b8';
          ctx.fillText('TIME', 180, 17);
          ctx.fillStyle = s.timeLeft <= 15 ? '#f87171' : '#fde047';
          ctx.fillText(`${Math.max(0, Math.ceil(s.timeLeft))}s`, 216, 17);
          ctx.fillStyle = '#94a3b8';
          ctx.fillText('HITS', 258, 17);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(`${s.solvedInStage}`, 294, 17);
        } else {
          ctx.fillStyle = '#94a3b8';
          ctx.fillText('HITS', 186, 17);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(`${s.solvedInStage}/${s.stageGoal}`, 224, 17);
        }
      } else if (cfg.timedSec) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('TIME', 180, 17);
        ctx.fillStyle = s.timeLeft <= 15 ? '#f87171' : '#fde047';
        ctx.fillText(`${Math.max(0, Math.ceil(s.timeLeft))}s`, 216, 17);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('OK', 258, 17);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`${s.solvedInStage}`, 280, 17);
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('SOLVED', 182, 17);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`${s.solvedInStage}/${s.stageGoal}`, 236, 17);
      }

      ctx.fillStyle = '#94a3b8';
      ctx.fillText('SAVED', 352, 17);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`$${s.savedDollars}`, 398, 17);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`SCORE ${Math.floor(s.score)}   BEST ${Math.floor(s.highScore)}`, CANVAS_W - 12, 17);

      // Modal Canvas Overlays
      const curStatus = statusRef.current;
      if (
        curStatus === 'ready' ||
        curStatus === 'stage-intro' ||
        curStatus === 'paused' ||
        curStatus === 'stage-clear' ||
        curStatus === 'stage-failed' ||
        curStatus === 'victory'
      ) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(0, 35, CANVAS_W, CANVAS_H - 35);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (curStatus === 'ready') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 26px monospace';
          ctx.fillText('AGENT SUBSTRATE ADVENTURE', CANVAS_W / 2, 114);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '13px monospace';
          ctx.fillText('9-Stage Retro Campaign while your GKE cluster spins up!', CANVAS_W / 2, 150);

          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 12px monospace';
          ctx.fillText('S1–S4: Road ([Z] K8s · [X] Knative · [C] Substrate · S4 90s Dash)', CANVAS_W / 2, 190);
          ctx.fillStyle = '#f87171';
          ctx.fillText('S5–S8: Boss Battles! Dodge attacks & throw [Z][X][C][V]!', CANVAS_W / 2, 214);
          ctx.fillStyle = '#fb923c';
          ctx.fillText('S9: 90s Overdrive Boss Survival (faster attacks + all 4 tools!)', CANVAS_W / 2, 238);

          ctx.fillStyle = '#4ade80';
          ctx.font = 'bold 15px monospace';
          ctx.fillText('Press SPACE or click Play to start', CANVAS_W / 2, 290);
        } else if (curStatus === 'stage-intro') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 22px monospace';
          ctx.fillText(cfg.title, CANVAS_W / 2, 134);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '12.5px monospace';
          ctx.fillText(cfg.brief, CANVAS_W / 2, 180);

          if (cfg.mode === 'boss' && cfg.timedSec) {
            ctx.fillStyle = '#fb923c';
            ctx.font = 'bold 13px monospace';
            ctx.fillText(
              'Survive 90 seconds of faster Boss bolts & waves while landing [Z][X][C][V] hits!',
              CANVAS_W / 2,
              218
            );
          } else if (cfg.mode === 'boss') {
            ctx.fillStyle = '#fca5a5';
            ctx.font = 'bold 13px monospace';
            ctx.fillText(
              'Watch out: Boss fires red bolts! Dodge left/right with ←/→ (or A/D)!',
              CANVAS_W / 2,
              218
            );
          } else if (cfg.timedSec) {
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 13px monospace';
            ctx.fillText('Survive & route workloads for 90 full seconds!', CANVAS_W / 2, 218);
          } else {
            ctx.fillStyle = '#86efac';
            ctx.font = 'bold 13px monospace';
            ctx.fillText(`Goal: Solve ${cfg.goalCount} workloads to unlock Stage ${cfg.stage + 1}`, CANVAS_W / 2, 218);
          }

          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 15px monospace';
          ctx.fillText('Press SPACE (or any tool key) to begin!', CANVAS_W / 2, 272);
        } else if (curStatus === 'paused') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 30px monospace';
          ctx.fillText('PAUSED', CANVAS_W / 2, 185);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '14px monospace';
          ctx.fillText('Press P or click Resume to continue  ·  R to Rerun', CANVAS_W / 2, 228);
        } else if (curStatus === 'stage-clear') {
          ctx.fillStyle = '#4ade80';
          ctx.font = 'bold 28px monospace';
          ctx.fillText(`STAGE ${s.stage} COMPLETE!`, CANVAS_W / 2, 148);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 12px monospace';
          ctx.fillText('TAKEAWAY UNLOCKED:', CANVAS_W / 2, 192);
          ctx.fillStyle = '#fde047';
          ctx.font = '12.5px monospace';
          ctx.fillText(cfg.takeaway, CANVAS_W / 2, 220);
          ctx.fillStyle = '#38bdf8';
          ctx.font = '12px monospace';
          const nextIdx = s.stage === 3 ? 4 : Math.min(STAGES.length - 1, s.stage);
          ctx.fillText(
            s.stage === 3
              ? 'Unlocked S4 (optional 90s Dash) & S5 (Boss 1)! Heading to S5...'
              : `Next up: ${STAGES[nextIdx].label}...`,
            CANVAS_W / 2,
            266
          );
        } else if (curStatus === 'stage-failed') {
          ctx.fillStyle = '#f87171';
          ctx.font = 'bold 28px monospace';
          ctx.fillText(cfg.mode === 'boss' ? 'GG! KNOCKED OUT BY BOSS!' : `GG! ${s.playerMaxHp} MISSES!`, CANVAS_W / 2, 158);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '13px monospace';
          ctx.fillText(
            cfg.mode === 'boss'
              ? cfg.stage === 9
                ? 'Dodge red bolts with ←/→ and jump over ground waves with SPACE!'
                : 'Dodge red bolts with ←/→ (or A/D) while throwing the right Substrate tool!'
              : `${s.playerMaxHp} misses or wrong tools ends the run — match each workload to its cloud tool!`,
            CANVAS_W / 2,
            200
          );
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 15px monospace';
          ctx.fillText(`Press SPACE or R to replay Stage ${s.stage}`, CANVAS_W / 2, 254);
        } else if (curStatus === 'victory') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 28px monospace';
          ctx.fillText('ALL 9 STAGES MASTERED!', CANVAS_W / 2, 114);
          ctx.fillStyle = '#4ade80';
          ctx.font = 'bold 15px monospace';
          ctx.fillText(`FINAL SCORE: ${Math.floor(s.score)}   ·   CLOUD SAVED: $${s.savedDollars}`, CANVAS_W / 2, 152);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '12px monospace';
          ctx.fillText('✓ [Z] K8s Pods -> LLMs & steady apps · [X] Knative -> Idempotent', CANVAS_W / 2, 192);
          ctx.fillText('✓ [C] Agent Substrate -> 95%-idle stateful AI agents', CANVAS_W / 2, 216);
          ctx.fillText('✓ [Z] gVisor · [X] atenet-egress · [C] WorkerPool · [V] GCS Snapshot', CANVAS_W / 2, 240);
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 14px monospace';
          ctx.fillText('Pick any unlocked stage above to replay, or press SPACE!', CANVAS_W / 2, 288);
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      update(dt);
      render();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, addPopup, markStagePassed, nextBossProblem, spawnBurst, startStage, syncHudNow, syncStatus]);

  const { isWaiting } = useArcade();
  if (!open) return null;

  const gkeRunning = labState?.jobs?.gke?.status === 'running';
  const gkeReady = Boolean(labState?.gke_ready);
  const currentCfg = STAGES[stageNum - 1];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-rise"
      role="dialog"
      aria-modal="true"
      aria-label="Agent Substrate Adventure Educational Game"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden bg-card text-fg"
        style={{ borderColor: 'var(--hairline-strong)' }}
      >
        {/* Top Overlay Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b"
          style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
        >
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span className="font-display font-bold text-sm tracking-tight">
              Agent Substrate Adventure
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {gkeRunning ? (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent) 40%, transparent)',
                  color: 'var(--accent)',
                  background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
                }}
              >
                <Loader2 className="w-3 h-3 animate-spin" />
                GKE spinning up...
              </span>
            ) : isWaiting ? (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent) 40%, transparent)',
                  color: 'var(--accent)',
                  background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
                }}
              >
                <Loader2 className="w-3 h-3 animate-spin" />
                Action running...
              </span>
            ) : gkeReady ? (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border"
                style={{
                  borderColor: 'color-mix(in srgb, var(--green) 45%, transparent)',
                  color: 'var(--green)',
                  background: 'color-mix(in srgb, var(--green) 12%, transparent)',
                }}
              >
                <CheckCircle2 className="w-3 h-3" />
                GKE ready!
              </span>
            ) : null}

            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-card transition-colors cursor-pointer"
              style={{ borderColor: 'var(--hairline)' }}
              title="Pause / Resume (P)"
            >
              {status === 'playing' ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>{status === 'paused' ? 'Resume' : 'Play'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                status === 'victory' ? startStage(1, true, true) : startStage(stageNum, false, false)
              }
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-card transition-colors cursor-pointer"
              style={{ borderColor: 'var(--hairline)' }}
              title="Replay current stage (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="p-1.5 rounded-lg border text-fg-muted hover:text-fg hover:bg-card transition-colors cursor-pointer"
              style={{ borderColor: 'var(--hairline)' }}
              title={muted ? 'Unmute SFX' : 'Mute SFX'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border text-fg-muted hover:text-fg hover:bg-card transition-colors cursor-pointer"
              style={{ borderColor: 'var(--hairline)' }}
              title="Close overlay (Esc)"
              aria-label="Close game overlay"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 9-Stage Unlock & Replay Switcher Bar (Road S1–S4 | Boss S5–S9) */}
        <div
          className="flex items-center justify-between gap-1.5 px-4 py-1.5 border-b overflow-x-auto scrollbar-none"
          style={{ borderColor: 'var(--hairline)', background: 'var(--card)' }}
        >
          <div className="flex items-center gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted mr-1">
              Road
            </span>
            {STAGES.slice(0, 4).map(cfg => {
              const active = stageNum === cfg.stage;
              const unlocked = cfg.stage <= progress.maxUnlocked;
              const cleared = progress.cleared.includes(cfg.stage);
              return (
                <button
                  key={cfg.stage}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && startStage(cfg.stage, false, true)}
                  title={
                    unlocked
                      ? cleared
                        ? `Replay ${cfg.title}`
                        : cfg.title
                      : `Pass Stage ${cfg.stage === 5 ? 3 : cfg.stage - 1} to unlock ${cfg.label}`
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition-colors ${
                    unlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'
                  }`}
                  style={{
                    borderColor: active
                      ? 'var(--accent)'
                      : cleared
                        ? 'color-mix(in srgb, var(--green) 50%, var(--hairline))'
                        : 'var(--hairline)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent) 16%, var(--card))'
                      : 'var(--overlay)',
                    color: active ? 'var(--accent)' : cleared ? 'var(--green)' : 'var(--fg-muted)',
                  }}
                >
                  {!unlocked ? (
                    <Lock className="w-2.5 h-2.5 shrink-0" />
                  ) : cleared ? (
                    <Check className="w-2.5 h-2.5 shrink-0" />
                  ) : null}
                  <span>{cfg.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted mr-1">
              Boss
            </span>
            {STAGES.slice(4).map(cfg => {
              const active = stageNum === cfg.stage;
              const unlocked = cfg.stage <= progress.maxUnlocked;
              const cleared = progress.cleared.includes(cfg.stage);
              return (
                <button
                  key={cfg.stage}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && startStage(cfg.stage, false, true)}
                  title={
                    unlocked
                      ? cleared
                        ? `Replay ${cfg.title}`
                        : cfg.title
                      : `Pass Stage ${cfg.stage === 5 ? 3 : cfg.stage - 1} to unlock ${cfg.label}`
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition-colors ${
                    unlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'
                  }`}
                  style={{
                    borderColor: active
                      ? '#f87171'
                      : cleared
                        ? 'color-mix(in srgb, var(--green) 50%, var(--hairline))'
                        : 'var(--hairline)',
                    background: active
                      ? 'color-mix(in srgb, #ef4444 15%, var(--card))'
                      : 'var(--overlay)',
                    color: active ? '#ef4444' : cleared ? 'var(--green)' : 'var(--fg-muted)',
                  }}
                >
                  {!unlocked ? (
                    <Lock className="w-2.5 h-2.5 shrink-0" />
                  ) : cleared ? (
                    <Check className="w-2.5 h-2.5 shrink-0" />
                  ) : null}
                  <span>{cfg.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Game Canvas */}
        <div className="bg-slate-950 flex justify-center">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onClick={() => {
              if (statusRef.current === 'ready') startStage(1, true, true);
              else if (statusRef.current === 'stage-intro') syncStatus('playing');
              else if (statusRef.current === 'stage-failed') startStage(simRef.current.stage, false, false);
              else if (statusRef.current === 'victory') resetGame(false);
            }}
            className="w-full h-auto max-h-[58vh] block cursor-pointer select-none"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        {/* Live Educational Takeaway Strip */}
        <div
          className="px-4 py-2 border-t text-xs font-medium flex items-center gap-2"
          style={{
            borderColor: 'var(--hairline)',
            background:
              tipTone === 'good'
                ? 'color-mix(in srgb, var(--green) 10%, var(--card))'
                : tipTone === 'warn'
                  ? 'color-mix(in srgb, #ef4444 10%, var(--card))'
                  : 'var(--card)',
            color:
              tipTone === 'good'
                ? 'var(--green)'
                : tipTone === 'warn'
                  ? '#ef4444'
                  : 'var(--fg-muted)',
          }}
        >
          <Shield className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{tipText}</span>
        </div>

        {/* Dynamic Tool Action Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t select-none"
          style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
        >
          {currentCfg.mode === 'road' && currentCfg.roadTools ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {currentCfg.roadTools.map(tk => {
                  const meta = ROAD_TOOL_META[tk];
                  return (
                    <button
                      key={tk}
                      type="button"
                      onClick={() => triggerRoadTool(tk)}
                      className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold bg-card hover:scale-[1.02] active:scale-95 transition-all cursor-pointer shadow-xs"
                      style={{ borderColor: meta.color }}
                    >
                      <kbd
                        className="inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[11px] font-bold text-slate-950"
                        style={{ background: meta.color }}
                      >
                        {tk}
                      </kbd>
                      <span className="text-fg">{meta.name}</span>
                      <span className="hidden sm:inline font-normal text-[11px] text-fg-muted">
                        ({meta.desc})
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="font-mono text-[11px] text-fg-muted">
                Keys: <strong className="text-fg">{currentCfg.roadTools.join(' / ')}</strong> · ←/→ Steer · P Pause
              </span>
            </>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(currentCfg.bossTools ?? []).map(tk => {
                  const meta = BOSS_TOOL_META[tk];
                  return (
                    <button
                      key={tk}
                      type="button"
                      onClick={() => throwBossTool(tk)}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold bg-card hover:scale-[1.02] active:scale-95 transition-all cursor-pointer shadow-xs"
                      style={{ borderColor: meta.color }}
                    >
                      <kbd
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold text-slate-950"
                        style={{ background: meta.color }}
                      >
                        {tk}
                      </kbd>
                      <span className="text-fg">{meta.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Dodge controls for Boss Stages */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onPointerDown={() => {
                    keysRef.current.left = true;
                  }}
                  onPointerUp={() => {
                    keysRef.current.left = false;
                  }}
                  onPointerLeave={() => {
                    keysRef.current.left = false;
                  }}
                  className="rounded-lg border px-2.5 py-1 font-mono text-xs font-bold text-fg bg-card hover:bg-hairline active:scale-95 cursor-pointer"
                  style={{ borderColor: 'var(--hairline-strong)' }}
                  title="Dodge Left (← / A)"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={() => {
                    if (simRef.current.jumpZ <= 0.05) {
                      simRef.current.jumpVz = 2.75;
                      sfxRef.current.jump();
                    }
                  }}
                  className="rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold text-fg bg-card hover:bg-hairline active:scale-95 cursor-pointer"
                  style={{ borderColor: 'var(--hairline-strong)' }}
                  title="Jump over waves (Space)"
                >
                  JUMP
                </button>
                <button
                  type="button"
                  onPointerDown={() => {
                    keysRef.current.right = true;
                  }}
                  onPointerUp={() => {
                    keysRef.current.right = false;
                  }}
                  onPointerLeave={() => {
                    keysRef.current.right = false;
                  }}
                  className="rounded-lg border px-2.5 py-1 font-mono text-xs font-bold text-fg bg-card hover:bg-hairline active:scale-95 cursor-pointer"
                  style={{ borderColor: 'var(--hairline-strong)' }}
                  title="Dodge Right (→ / D)"
                >
                  ▶
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
