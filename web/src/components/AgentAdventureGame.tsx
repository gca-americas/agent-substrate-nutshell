import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { LabState } from '../lib/labApi';

interface Props {
  open: boolean;
  onClose: () => void;
  labState: LabState | null;
}

type GameStatus = 'ready' | 'stage-intro' | 'playing' | 'paused' | 'stage-clear' | 'victory' | 'gameover';
type RoadTool = 'K' | 'L' | 'J';
type BossTool = '1' | '2' | '3' | '4';

interface RoadProblem {
  label: string;
  sub: string;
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

interface BossProjectile {
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number; // 0..1
  tool: BossTool;
  color: string;
  label: string;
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
const HIGH_SCORE_KEY = 'agent_substrate_academy_best_v2';

const STAGE_CONFIG = [
  {
    stage: 1,
    short: 'S1: K8s',
    title: 'STAGE 1 · HOST ON KUBERNETES',
    goalCount: 4,
    speed: 0.25,
    tools: ['K'] as RoadTool[],
    brief: 'Host standard apps & LLMs on Kubernetes. Press [K] to jump over each PC & collect $!',
    takeaway: 'Kubernetes Deployments & Pods are ideal for stateless web apps and LLM serving.',
  },
  {
    stage: 2,
    short: 'S2: +Knative',
    title: 'STAGE 2 · LONG-RUNNING VS. IDEMPOTENT',
    goalCount: 6,
    speed: 0.27,
    tools: ['K', 'L'] as RoadTool[],
    brief: 'Press [K] for long-running Pods/LLMs · Press [L] for idempotent scale-to-zero jobs!',
    takeaway: 'Knative scales stateless idempotent jobs to zero ($0 idle), while Pods keep steady apps running.',
  },
  {
    stage: 3,
    short: 'S3: +Substrate',
    title: 'STAGE 3 · HOSTING STATEFUL AI AGENTS',
    goalCount: 7,
    speed: 0.28,
    tools: ['K', 'L', 'J'] as RoadTool[],
    brief: '[K] LLM / App  ·  [L] Idempotent App  ·  [J] Stateful AI Agent (Agent Substrate)!',
    takeaway: 'AI agents hold RAM + files yet sit 95% idle — Agent Substrate freezes them to GCS ($0) and thaws in <500ms.',
  },
  {
    stage: 4,
    short: 'S4: Boss',
    title: 'STAGE 4 · PRODUCTION BOSS BATTLE!',
    goalCount: 6,
    speed: 0,
    tools: [] as RoadTool[],
    brief: 'The Chaos Boss raises agent problems! Throw the right Substrate tool rock [1–4] to attack!',
    takeaway: 'gVisor isolates code, atenet-egress protects secrets, WorkerPool scales warm Pods, and GCS Snapshots save idle RAM!',
  },
];

const ROAD_PROBLEMS: Record<RoadTool, RoadProblem[]> = {
  K: [
    {
      label: 'HOST LLM',
      sub: 'GPU serving',
      answer: 'K',
      badgeColor: '#38bdf8',
      successTip: '✓ K8s Pod + Inference Gateway serves LLMs reliably!',
      wrongHint: 'LLMs & steady apps belong on [K] K8s Pod!',
    },
    {
      label: 'LONG-RUNNING APP',
      sub: 'steady web API',
      answer: 'K',
      badgeColor: '#38bdf8',
      successTip: '✓ K8s Deployment keeps steady web APIs always on!',
      wrongHint: 'Long-running apps need [K] K8s Pod!',
    },
    {
      label: 'STATELESS API',
      sub: 'always-on service',
      answer: 'K',
      badgeColor: '#38bdf8',
      successTip: '✓ K8s Deployment scales stateless APIs cleanly!',
      wrongHint: 'Use [K] K8s Pod for steady stateless APIs!',
    },
  ],
  L: [
    {
      label: 'IDEMPOTENT APP',
      sub: 'bursty webhook',
      answer: 'L',
      badgeColor: '#fbbf24',
      successTip: '✓ Knative scales stateless idempotent apps to $0!',
      wrongHint: 'Idempotent bursty jobs fit [L] Knative!',
    },
    {
      label: 'EVENT WORKER',
      sub: 'stateless batch',
      answer: 'L',
      badgeColor: '#fbbf24',
      successTip: '✓ Knative handles stateless event bursts with $0 idle!',
      wrongHint: 'Stateless event bursts belong on [L] Knative!',
    },
  ],
  J: [
    {
      label: 'AI AGENT (95% IDLE)',
      sub: 'RAM + /workspace',
      answer: 'J',
      badgeColor: '#34d399',
      successTip: '✓ Agent Substrate snapshots RAM + disk to GCS ($0 idle)!',
      wrongHint: 'Stateful AI agents need [J] Agent Substrate!',
    },
    {
      label: 'ALICE · ADK AGENT',
      sub: 'multi-turn memory',
      answer: 'J',
      badgeColor: '#34d399',
      successTip: '✓ Substrate preserves InMemorySessionService across thaw!',
      wrongHint: 'Knative wipes RAM & Pods waste it — use [J] Substrate!',
    },
    {
      label: 'BOB · CODE AGENT',
      sub: 'runs pytest & bash',
      answer: 'J',
      badgeColor: '#34d399',
      successTip: '✓ Substrate sandboxes Bob in gVisor on a shared warm Pod!',
      wrongHint: 'Untrusted coding agents need [J] Agent Substrate!',
    },
  ],
};

const BOSS_PROBLEMS: BossProblem[] = [
  {
    title: 'UNTRUSTED CODE / SECURITY!',
    desc: 'Agent runs arbitrary Python & bash syscalls!',
    answer: '1',
    color: '#f87171',
    successTip: '✓ DIRECT HIT! gVisor traps untrusted syscalls in user space!',
    wrongHint: 'Blocked! Untrusted code & security requires [1] gVisor!',
  },
  {
    title: 'SECRET LEAK / SECURE DATA!',
    desc: 'Stop sandboxes from holding GCP credentials!',
    answer: '2',
    color: '#c084fc',
    successTip: '✓ DIRECT HIT! atenet-egress injects OAuth outside the sandbox!',
    wrongHint: 'Blocked! Protecting credentials needs [2] atenet-egress!',
  },
  {
    title: 'LOTS OF AGENTS AT SCALE!',
    desc: '1,000s of users need warm Pods without etcd churn!',
    answer: '3',
    color: '#38bdf8',
    successTip: '✓ DIRECT HIT! WorkerPool shares warm Pods across many Actors!',
    wrongHint: 'Blocked! Scaling many agents requires [3] WorkerPool!',
  },
  {
    title: '95% IDLE RAM BURN!',
    desc: 'Agents wait on humans & LLMs — stop paying 24/7!',
    answer: '4',
    color: '#4ade80',
    successTip: '✓ DIRECT HIT! GCS Snapshots freeze RAM + files at $0 compute!',
    wrongHint: 'Blocked! Saving idle RAM + disk needs [4] GCS Snapshot!',
  },
];

const BOSS_TOOLS: { key: BossTool; name: string; tag: string; color: string }[] = [
  { key: '1', name: 'gVisor', tag: 'Security', color: '#f87171' },
  { key: '2', name: 'atenet-egress', tag: 'Secure Data', color: '#c084fc' },
  { key: '3', name: 'WorkerPool', tag: 'Lots of Agents', color: '#38bdf8' },
  { key: '4', name: 'GCS Snapshot', tag: '$0 Idle RAM', color: '#4ade80' },
];

const ROAD_TOOL_META: Record<RoadTool, { name: string; desc: string; color: string }> = {
  K: { name: 'K8s Pod', desc: 'LLM / Steady App', color: '#38bdf8' },
  L: { name: 'Knative', desc: 'Idempotent App', color: '#fbbf24' },
  J: { name: 'Substrate', desc: 'Stateful AI Agent', color: '#34d399' },
};

class RetroSfx {
  private ctx: AudioContext | null = null;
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
    this.beep(320, 740, 0.14, 'triangle', 0.07);
  }

  bossHit() {
    this.beep(150, 55, 0.16, 'sawtooth', 0.08, 0);
    this.beep(880, 1175, 0.12, 'square', 0.055, 0.08);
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
  const [tipText, setTipText] = useState(
    'Pick the right cloud tool for each incoming workload — jump over PCs & collect popping $!'
  );
  const [tipTone, setTipTone] = useState<'neutral' | 'good' | 'warn'>('neutral');
  const [hud, setHud] = useState({
    score: 0,
    savedDollars: 0,
    solved: 0,
    goal: 4,
    bossHp: 6,
    bossMaxHp: 6,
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
    stageGoal: 4,
    speed: 0.25,
    playerX: 0,
    playerTargetX: null as number | null,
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
    // Boss battle state (Stage 4)
    bossX: CANVAS_W / 2,
    bossDir: 1,
    bossHp: 6,
    bossMaxHp: 6,
    bossFlash: 0,
    bossShieldFlash: 0,
    bossProblemIdx: 0,
    bossProblem: BOSS_PROBLEMS[0],
    bossQueue: [] as number[],
    projectiles: [] as BossProjectile[],
    aimX: CANVAS_W / 2,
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

  const nextBossProblem = useCallback(() => {
    const s = simRef.current;
    if (s.bossQueue.length === 0) {
      // Ensure all 4 core problems appear cleanly before repeating
      s.bossQueue = [0, 1, 2, 3];
      for (let i = s.bossQueue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [s.bossQueue[i], s.bossQueue[j]] = [s.bossQueue[j], s.bossQueue[i]];
      }
    }
    const idx = s.bossQueue.shift() ?? 0;
    s.bossProblemIdx = idx;
    s.bossProblem = BOSS_PROBLEMS[idx];
  }, []);

  const startStage = useCallback(
    (targetStage: number, resetScore: boolean, showIntro = true) => {
      const cfg = STAGE_CONFIG[Math.max(0, Math.min(STAGE_CONFIG.length - 1, targetStage - 1))];
      const s = simRef.current;
      s.stage = cfg.stage;
      if (resetScore) {
        s.score = 0;
        s.savedDollars = 0;
      }
      s.solvedInStage = 0;
      s.stageGoal = cfg.goalCount;
      s.speed = cfg.speed;
      s.playerX = 0;
      s.playerTargetX = null;
      s.jumpZ = 0;
      s.jumpVz = 0;
      s.stumbleTimer = 0;
      s.curve = 0;
      s.curveTarget = 0;
      s.curveTimer = 3.2;
      s.spawnTimer = 0.35;
      s.computers = [];
      s.popups = [];
      s.particles = [];
      s.projectiles = [];
      s.bossX = CANVAS_W / 2;
      s.bossDir = 1;
      s.bossHp = cfg.goalCount;
      s.bossMaxHp = cfg.goalCount;
      s.bossFlash = 0;
      s.bossShieldFlash = 0;
      s.bossQueue = [0, 1, 2, 3];
      nextBossProblem();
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

  // Player uses a Road Tool key: K (K8s), L (Knative), or J (Agent Substrate)
  const triggerRoadTool = useCallback(
    (tool: RoadTool) => {
      const s = simRef.current;
      if (statusRef.current === 'ready' || statusRef.current === 'stage-intro') {
        syncStatus('playing');
      }
      if (statusRef.current !== 'playing' || s.stage >= 4) return;

      const cfg = STAGE_CONFIG[s.stage - 1];
      if (!cfg.tools.includes(tool)) return;

      // Always jump crisply when deploying a tool!
      if (s.jumpZ <= 0.05) {
        s.jumpVz = 2.6;
        sfxRef.current.jump();
      }

      // Find the nearest unsolved approaching computer in a generous decision window
      const candidates = s.computers
        .filter(c => !c.solved && !c.missed && c.z > -0.02 && c.z < 0.78)
        .sort((a, b) => a.z - b.z);
      const target = candidates[0];
      if (!target) return;

      // Gently glide agent into the computer's lane so keyboard & click players both land cleanly
      s.playerTargetX = target.lane;

      const hitX = CANVAS_W / 2 + target.lane * 170;
      if (target.problem.answer === tool) {
        target.solved = true;
        target.moneyCollected = true;
        target.moneyPop = 1;
        s.solvedInStage += 1;
        const pts = tool === 'J' ? 250 : tool === 'L' ? 150 : 100;
        s.score += pts;
        s.savedDollars += tool === 'J' ? 200 : 100;
        sfxRef.current.money();
        addPopup(hitX, PLAYER_Y - 92, `+$${tool === 'J' ? 200 : 100} · ${ROAD_TOOL_META[tool].name}!`, '#4ade80');
        spawnBurst(hitX, PLAYER_Y - 62, '#4ade80', 14);
        setTipText(target.problem.successTip);
        setTipTone('good');
        syncHudNow();

        if (s.solvedInStage >= s.stageGoal) {
          s.stageClearTimer = 2.6;
          sfxRef.current.stageClear();
          setTipText(`Stage ${s.stage} Clear! ${cfg.takeaway}`);
          setTipTone('good');
          syncStatus('stage-clear');
        }
      } else {
        s.stumbleTimer = 0.55;
        sfxRef.current.wrong();
        addPopup(hitX, PLAYER_Y - 78, `TRY AGAIN!`, '#f87171');
        spawnBurst(hitX, PLAYER_Y - 38, '#f87171', 8);
        setTipText(target.problem.wrongHint);
        setTipTone('warn');
      }
    },
    [addPopup, spawnBurst, syncHudNow, syncStatus]
  );

  // Player throws a Substrate Tool rock at the Stage 4 Boss!
  const throwBossTool = useCallback(
    (tool: BossTool) => {
      const s = simRef.current;
      if (statusRef.current === 'stage-intro') {
        syncStatus('playing');
      }
      if (statusRef.current !== 'playing' || s.stage !== 4) return;
      if (s.projectiles.length >= 2) return;

      const meta = BOSS_TOOLS.find(t => t.key === tool)!;
      const startX = CANVAS_W / 2 + s.playerX * 190;
      const startY = PLAYER_Y - 46;
      s.jumpVz = Math.max(s.jumpVz, 1.5);
      sfxRef.current.throwRock();

      s.projectiles.push({
        x: startX,
        y: startY,
        startX,
        startY,
        targetX: s.bossX,
        targetY: 146,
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
    } else if (statusRef.current === 'paused' || statusRef.current === 'stage-intro' || statusRef.current === 'ready') {
      syncStatus('playing');
    } else if (statusRef.current === 'gameover' || statusRef.current === 'victory') {
      resetGame(true);
    }
  }, [resetGame, syncStatus]);

  const toggleMute = useCallback(() => {
    setMuted(prev => {
      const next = !prev;
      sfxRef.current.muted = next;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!open && statusRef.current === 'playing') {
      syncStatus('paused');
    }
  }, [open, syncStatus]);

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
        resetGame(true);
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (statusRef.current === 'ready') {
          startStage(1, true, true);
        } else if (statusRef.current === 'stage-intro') {
          syncStatus('playing');
        } else if (statusRef.current === 'stage-clear') {
          startStage(simRef.current.stage + 1, false, true);
        } else if (statusRef.current === 'victory' || statusRef.current === 'gameover') {
          resetGame(true);
        } else if (statusRef.current === 'playing' && simRef.current.stage < 4) {
          // Space jumps freely in road stages
          if (simRef.current.jumpZ <= 0.05) {
            simRef.current.jumpVz = 2.55;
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

      // Stages 1-3 tool keys: K, L, J
      const up = e.key.toUpperCase();
      if (simRef.current.stage < 4) {
        if (up === 'K' || up === 'L' || up === 'J') {
          e.preventDefault();
          triggerRoadTool(up as RoadTool);
        }
      } else {
        // Stage 4 Boss tool keys: 1, 2, 3, 4
        if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
          e.preventDefault();
          throwBossTool(e.key as BossTool);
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

    const pickProblemForStage = (stage: number): RoadProblem => {
      const cfg = STAGE_CONFIG[stage - 1];
      const pool: RoadProblem[] = [];
      for (const tool of cfg.tools) {
        // Weight newer tools slightly higher so learners practice the new concept!
        const weight = tool === cfg.tools[cfg.tools.length - 1] ? 2 : 1;
        for (let w = 0; w < weight; w++) {
          pool.push(...ROAD_PROBLEMS[tool]);
        }
      }
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const update = (dt: number) => {
      const s = simRef.current;
      const curStatus = statusRef.current;

      // Update floating popups & particles in all states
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
          if (s.stage < 4) {
            startStage(s.stage + 1, false, true);
          } else {
            syncStatus('victory');
          }
        }
        return;
      }

      if (curStatus !== 'playing') return;

      // Shared jump physics
      if (s.jumpZ > 0 || s.jumpVz !== 0) {
        s.jumpZ += s.jumpVz * dt;
        s.jumpVz -= 7.2 * dt;
        if (s.jumpZ <= 0) {
          s.jumpZ = 0;
          s.jumpVz = 0;
        }
      }
      if (s.stumbleTimer > 0) s.stumbleTimer = Math.max(0, s.stumbleTimer - dt);

      // Player steering
      let move = 0;
      if (keysRef.current.left) move -= 1;
      if (keysRef.current.right) move += 1;
      if (move !== 0) {
        s.playerX = Math.max(-0.82, Math.min(0.82, s.playerX + move * 1.45 * dt));
      } else if (s.playerTargetX !== null) {
        const diff = s.playerTargetX - s.playerX;
        s.playerX += diff * Math.min(1, dt * 8);
        if (Math.abs(diff) < 0.02) s.playerTargetX = null;
      }

      // ── STAGE 4: BOSS BATTLE UPDATE ──
      if (s.stage === 4) {
        s.stridePhase += dt * 6;
        // Boss drifts smoothly left & right across the arena
        s.bossX += s.bossDir * 85 * dt;
        if (s.bossX > CANVAS_W - 140) s.bossDir = -1;
        if (s.bossX < 140) s.bossDir = 1;
        if (s.bossFlash > 0) s.bossFlash = Math.max(0, s.bossFlash - dt);
        if (s.bossShieldFlash > 0) s.bossShieldFlash = Math.max(0, s.bossShieldFlash - dt);
        s.aimX = s.bossX;

        // Update thrown tool rocks
        for (const proj of s.projectiles) {
          proj.t += dt * 2.15;
          proj.targetX = s.bossX;
          const u = Math.min(1, proj.t);
          proj.x = proj.startX + (proj.targetX - proj.startX) * u;
          proj.y = proj.startY + (proj.targetY - proj.startY) * u - Math.sin(u * Math.PI) * 58;

          if (proj.t >= 1) {
            if (proj.tool === s.bossProblem.answer) {
              // DIRECT HIT!
              s.bossHp = Math.max(0, s.bossHp - 1);
              s.solvedInStage = s.bossMaxHp - s.bossHp;
              s.bossFlash = 0.45;
              s.score += 350;
              s.savedDollars += 250;
              sfxRef.current.bossHit();
              addPopup(s.bossX, 120, `HIT! +$250 (${proj.label})`, '#4ade80');
              spawnBurst(s.bossX, 146, proj.color, 18);
              spawnBurst(s.bossX, 140, '#4ade80', 10);
              setTipText(s.bossProblem.successTip);
              setTipTone('good');
              syncHudNow();

              if (s.bossHp <= 0) {
                sfxRef.current.victory();
                s.score += 1000;
                syncHudNow();
                setTipText('BOSS DEFEATED! You mastered Kubernetes, Knative, and Agent Substrate!');
                syncStatus('victory');
              } else {
                nextBossProblem();
              }
            } else {
              // Wrong tool bounced off shield!
              s.bossShieldFlash = 0.45;
              sfxRef.current.wrong();
              addPopup(s.bossX, 130, `SHIELDED! Wrong tool`, '#f87171');
              spawnBurst(s.bossX, 150, '#94a3b8', 8);
              setTipText(s.bossProblem.wrongHint);
              setTipTone('warn');
            }
          }
        }
        s.projectiles = s.projectiles.filter(p => p.t < 1);
        return;
      }

      // ── STAGES 1–3: ANTARCTIC ADVENTURE ROAD UPDATE (Thoughtful Pace!) ──
      s.curveTimer -= dt;
      if (s.curveTimer <= 0) {
        s.curveTimer = 3.2 + Math.random() * 2.5;
        const dirs = [-0.4, -0.2, 0, 0, 0.2, 0.4];
        s.curveTarget = dirs[Math.floor(Math.random() * dirs.length)];
      }
      s.curve += (s.curveTarget - s.curve) * Math.min(1, dt * 1.1);

      const activeSpeed = s.stumbleTimer > 0 ? s.speed * 0.45 : s.speed;
      s.roadScroll = (s.roadScroll + activeSpeed * 3.4 * dt) % 1;
      s.stridePhase += dt * (7 + activeSpeed * 18);

      // Keep 1 clear computer coming at a calm readable pace (max 2 on road far apart)
      s.spawnTimer -= dt;
      const activeUnsolved = s.computers.filter(c => !c.solved && c.z > 0.05);
      if (s.spawnTimer <= 0 && activeUnsolved.length < 2) {
        const farEnough = s.computers.every(c => c.z < 0.52);
        if (farEnough) {
          s.spawnTimer = 2.05;
          const lanes = [-0.42, 0, 0.42];
          const lane = lanes[Math.floor(Math.random() * lanes.length)];
          s.computers.push({
            id: s.nextObjId++,
            lane,
            z: 1.0,
            problem: pickProblemForStage(s.stage),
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
          comp.moneyPop = Math.min(1.15, comp.moneyPop + dt * 2.2);
        } else if (comp.z < 0.72 && comp.z > 0.0) {
          // Money peeks up out of the monitor as it approaches (like the seal!)
          const phase = Math.max(0, Math.min(1, (0.72 - comp.z) / 0.65));
          comp.moneyPop = 0.25 + Math.sin(phase * Math.PI * 0.85) * 0.65;
        }

        // If an unsolved computer reaches the player without the right tool pressed
        if (!comp.solved && !comp.missed && comp.z <= 0.03) {
          comp.missed = true;
          s.stumbleTimer = 0.55;
          sfxRef.current.wrong();
          const pr = project(comp.lane, 0.04, s.curve);
          addPopup(pr.x, PLAYER_Y - 72, `USE [${comp.problem.answer}]!`, '#f87171');
          spawnBurst(pr.x, PLAYER_Y - 26, '#f87171', 8);
          setTipText(comp.problem.wrongHint);
          setTipTone('warn');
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

      // Ground shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 2 * scale, w * 0.56, Math.max(2, 7 * scale), 0, 0, Math.PI * 2);
      ctx.fill();

      // Highlight glow ring for the next computer to solve
      if (isNextTarget && !comp.solved && !comp.missed) {
        ctx.strokeStyle = comp.problem.badgeColor;
        ctx.lineWidth = Math.max(1.5, 3 * scale);
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 2 * scale, w * 0.68, Math.max(4, 11 * scale), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Desktop chassis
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

      // CRT Monitor
      const monW = w * 0.88;
      const monH = h * 0.72;
      const monX = cx - monW / 2;
      const monY = baseY - baseH - monH + 1;
      ctx.fillStyle = '#e7e5d8';
      ctx.fillRect(monX, monY, monW, monH);
      ctx.strokeRect(monX, monY, monW, monH);

      // CRT Screen
      const pad = monW * 0.11;
      ctx.fillStyle = comp.solved ? '#052e16' : '#0f172a';
      ctx.fillRect(monX + pad, monY + pad * 0.85, monW - pad * 2, monH - pad * 1.75);

      // Popping $ bill jumping out of the monitor!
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

      // Crisp readable Workload Label Pill floating cleanly above the PC!
      if (scale > 0.25 && !comp.solved) {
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
      stumbling: boolean
    ) => {
      const y = groundY - jumpZ * 92;
      const shScale = Math.max(0.45, 1 - jumpZ * 0.45);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 5, 24 * shScale, 7 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, y);
      if (stumbling) ctx.rotate(Math.sin(stride * 3.5) * 0.22);

      // Feet
      const leftStep = jumpZ > 0.05 ? -5 : Math.sin(stride) * 6;
      const rightStep = jumpZ > 0.05 ? -5 : -Math.sin(stride) * 6;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-13, -6 + leftStep * 0.45, 10, 9);
      ctx.fillRect(3, -6 + rightStep * 0.45, 10, 9);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-14, 0 + leftStep * 0.45, 11, 4);
      ctx.fillRect(3, 0 + rightStep * 0.45, 11, 4);

      // Torso
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-16, -34, 32, 28);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-16, -34, 32, 28);

      // AI badge backpack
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

      // Arms
      const armY = jumpZ > 0.08 ? -38 : -28;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-23, armY, 7, 14);
      ctx.fillRect(16, armY, 7, 14);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-23, armY, 7, 14);
      ctx.strokeRect(16, armY, 7, 14);

      // Head
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(-14, -56, 28, 22, 8);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Headphones + antenna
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

      // Retro cyber-arena night sky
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

      // Boss HP bar
      const hpBarW = 240;
      const hpX = (CANVAS_W - hpBarW) / 2;
      ctx.fillStyle = '#020617';
      ctx.fillRect(hpX, 46, hpBarW, 14);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(hpX + 2, 48, (hpBarW - 4) * (s.bossHp / s.bossMaxHp), 10);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hpX, 46, hpBarW, 14);
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`CHAOS BOSS HP: ${s.bossHp} / ${s.bossMaxHp}`, CANVAS_W / 2, 53);

      // Boss Problem Speech Banner raised above Boss!
      const prob = s.bossProblem;
      const boxW = 360;
      const boxH = 44;
      const boxX = Math.max(16, Math.min(CANVAS_W - boxW - 16, s.bossX - boxW / 2));
      const boxY = 68;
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

      // Giant Retro Chaos Server Boss Sprite
      const bx = s.bossX;
      const by = 166 + Math.sin(s.stridePhase * 0.8) * 5;
      ctx.save();
      ctx.translate(bx, by);

      // Shield flash if wrong tool bounced
      if (s.bossShieldFlash > 0) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 62, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Main server-monster body
      ctx.fillStyle = s.bossFlash > 0 ? '#ffffff' : '#334155';
      ctx.fillRect(-52, -38, 104, 72);
      ctx.strokeStyle = prob.color;
      ctx.lineWidth = 3;
      ctx.strokeRect(-52, -38, 104, 72);

      // Angry glowing CRT visor eyes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-40, -24, 80, 26);
      ctx.fillStyle = s.bossFlash > 0 ? '#fde047' : prob.color;
      // Left & right slanted pixel eyes
      ctx.fillRect(-28, -16, 18, 10);
      ctx.fillRect(10, -16, 18, 10);

      // Server rack grill mouth
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-36, 10, 72, 16);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#f59e0b';
        ctx.fillRect(-30 + i * 11, 14, 7, 8);
      }

      // Boss mechanical arms holding lightning/problem orbs
      ctx.fillStyle = '#475569';
      ctx.fillRect(-68, -12, 16, 32);
      ctx.fillRect(52, -12, 16, 32);
      ctx.restore();

      // Aiming dotted line from player pointing straight at the boss weak point!
      const px = CANVAS_W / 2 + s.playerX * 190;
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, PLAYER_Y - 52);
      ctx.lineTo(s.bossX, by + 20);
      ctx.stroke();
      ctx.setLineDash([]);
      // Target crosshair reticle on Boss
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.bossX, by + 4, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Thrown Tool Rocks flying toward Boss!
      for (const proj of s.projectiles) {
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(proj.t * Math.PI * 4);
        // Faceted glowing rock/orb
        ctx.fillStyle = proj.color;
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
        ctx.fillText(proj.label, proj.x, proj.y - 18);
      }

      // Hero Agent at bottom of arena
      drawAgentHero(ctx, px, PLAYER_Y, s.jumpZ, s.stridePhase, s.stumbleTimer > 0);
    };

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = simRef.current;
      const cfg = STAGE_CONFIG[s.stage - 1];

      if (s.stage === 4) {
        drawBossArena(ctx);
      } else {
        // ── STAGES 1–3: ANTARCTIC ADVENTURE ROAD ──
        const skyGrad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
        skyGrad.addColorStop(0, '#1d4ed8');
        skyGrad.addColorStop(0.55, '#38bdf8');
        skyGrad.addColorStop(1, '#bae6fd');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, CANVAS_W, HORIZON_Y);

        // Clouds + snow mountains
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

        // Ground & perspective road stripes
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
          ctx.fillStyle = alt ? '#0284c7' : '#38bdf8';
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

        // Draw computers back-to-front
        const nextUnsolved = s.computers
          .filter(c => !c.solved && !c.missed && c.z > 0.0)
          .sort((a, b) => a.z - b.z)[0];
        const sorted = [...s.computers].sort((a, b) => b.z - a.z);
        for (const comp of sorted) {
          if (comp.z < -0.06 || comp.z > 0.98) continue;
          const pr = project(comp.lane, comp.z, s.curve);
          drawRetroComputer(ctx, pr.x, pr.y, pr.scale, comp, nextUnsolved?.id === comp.id);
        }

        const heroProj = project(s.playerX, 0.02, s.curve);
        drawAgentHero(ctx, heroProj.x, PLAYER_Y, s.jumpZ, s.stridePhase, s.stumbleTimer > 0);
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
      ctx.fillText(cfg.short.toUpperCase(), 12, 17);

      ctx.fillStyle = '#94a3b8';
      ctx.fillText(s.stage === 4 ? 'HITS' : 'SOLVED', 148, 17);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`${s.solvedInStage}/${s.stageGoal}`, 204, 17);

      ctx.fillStyle = '#94a3b8';
      ctx.fillText('SAVED', 274, 17);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`$${s.savedDollars}`, 320, 17);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`SCORE ${Math.floor(s.score)}   BEST ${Math.floor(s.highScore)}`, CANVAS_W - 12, 17);

      // Modal State Overlays on Canvas
      const curStatus = statusRef.current;
      if (
        curStatus === 'ready' ||
        curStatus === 'stage-intro' ||
        curStatus === 'paused' ||
        curStatus === 'stage-clear' ||
        curStatus === 'victory'
      ) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(0, 35, CANVAS_W, CANVAS_H - 35);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (curStatus === 'ready') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 26px monospace';
          ctx.fillText('AGENT SUBSTRATE ADVENTURE', CANVAS_W / 2, 126);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '13px monospace';
          ctx.fillText('Solve each incoming workload with the right cloud tool —', CANVAS_W / 2, 164);
          ctx.fillText('jump over PCs, snatch popping $, then defeat the Chaos Boss!', CANVAS_W / 2, 186);

          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 13px monospace';
          ctx.fillText('Stage 1: [K] K8s   ·   Stage 2: [K] K8s + [L] Knative', CANVAS_W / 2, 224);
          ctx.fillStyle = '#34d399';
          ctx.fillText('Stage 3: + [J] Substrate   ·   Stage 4: Boss [1-4] Tools!', CANVAS_W / 2, 248);

          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 15px monospace';
          ctx.fillText('Press SPACE or click Play to start', CANVAS_W / 2, 294);
        } else if (curStatus === 'stage-intro') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 23px monospace';
          ctx.fillText(cfg.title, CANVAS_W / 2, 140);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '13px monospace';
          ctx.fillText(cfg.brief, CANVAS_W / 2, 186);

          if (s.stage === 4) {
            ctx.fillStyle = '#c084fc';
            ctx.font = 'bold 13px monospace';
            ctx.fillText('[1] gVisor  ·  [2] atenet-egress  ·  [3] WorkerPool  ·  [4] GCS Snapshot', CANVAS_W / 2, 224);
          } else {
            ctx.fillStyle = '#86efac';
            ctx.font = 'bold 13px monospace';
            ctx.fillText(`Goal: Solve ${cfg.goalCount} workloads at a calm pace to unlock the next level`, CANVAS_W / 2, 224);
          }
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 15px monospace';
          ctx.fillText('Press SPACE (or any tool key) to begin!', CANVAS_W / 2, 276);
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
          ctx.fillText(`STAGE ${s.stage} COMPLETE!`, CANVAS_W / 2, 152);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 13px monospace';
          ctx.fillText('KEY TAKEAWAY UNLOCKED:', CANVAS_W / 2, 196);
          ctx.fillStyle = '#fde047';
          ctx.font = '13px monospace';
          ctx.fillText(cfg.takeaway, CANVAS_W / 2, 224);
          ctx.fillStyle = '#38bdf8';
          ctx.font = '12px monospace';
          ctx.fillText('Advancing to next stage...', CANVAS_W / 2, 268);
        } else if (curStatus === 'victory') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 28px monospace';
          ctx.fillText('PRODUCTION BOSS DEFEATED!', CANVAS_W / 2, 118);
          ctx.fillStyle = '#4ade80';
          ctx.font = 'bold 15px monospace';
          ctx.fillText(`FINAL SCORE: ${Math.floor(s.score)}   ·   CLOUD SAVED: $${s.savedDollars}`, CANVAS_W / 2, 154);

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '12px monospace';
          ctx.fillText('✓ K8s Pods -> LLMs & steady apps   ·   Knative -> Idempotent bursts', CANVAS_W / 2, 194);
          ctx.fillText('✓ Agent Substrate -> 95%-idle stateful AI agents ($0 idle, <500ms thaw)', CANVAS_W / 2, 218);
          ctx.fillText('✓ gVisor (Security) · atenet-egress (Secrets) · WorkerPool (Scale)', CANVAS_W / 2, 242);

          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 15px monospace';
          ctx.fillText('Press SPACE or click Rerun to play again!', CANVAS_W / 2, 290);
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
  }, [open, addPopup, nextBossProblem, spawnBurst, startStage, syncHudNow, syncStatus]);

  if (!open) return null;

  const gkeRunning = labState?.jobs?.gke?.status === 'running';
  const gkeReady = Boolean(labState?.gke_ready);
  const currentStageCfg = STAGE_CONFIG[stageNum - 1];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-rise"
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

            {/* Stage Selector Pills */}
            <div className="hidden md:flex items-center gap-1 ml-2">
              {STAGE_CONFIG.map(cfg => {
                const active = stageNum === cfg.stage;
                return (
                  <button
                    key={cfg.stage}
                    type="button"
                    onClick={() => startStage(cfg.stage, false, true)}
                    className="rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                      background: active
                        ? 'color-mix(in srgb, var(--accent) 16%, var(--card))'
                        : 'var(--card)',
                      color: active ? 'var(--accent)' : 'var(--fg-muted)',
                    }}
                  >
                    {cfg.short}
                  </button>
                );
              })}
            </div>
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
              onClick={() => resetGame(false)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-card transition-colors cursor-pointer"
              style={{ borderColor: 'var(--hairline)' }}
              title="Rerun from Stage 1 (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rerun</span>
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

        {/* Game Canvas */}
        <div className="bg-slate-950 flex justify-center">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onClick={() => {
              if (statusRef.current === 'ready') startStage(1, true, true);
              else if (statusRef.current === 'stage-intro') syncStatus('playing');
              else if (statusRef.current === 'victory') resetGame(false);
            }}
            className="w-full h-auto max-h-[60vh] block cursor-pointer select-none"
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

        {/* Dynamic Tool Action Bar (adapts per stage: [K] -> [K][L] -> [K][L][J] -> Boss [1][2][3][4]!) */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t select-none"
          style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
        >
          {stageNum < 4 ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {currentStageCfg.tools.map(tk => {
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
                Keys: <strong className="text-fg">{currentStageCfg.tools.join(' / ')}</strong> · ←/→ Steer · P Pause
              </span>
            </>
          ) : (
            <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BOSS_TOOLS.map(bt => (
                <button
                  key={bt.key}
                  type="button"
                  onClick={() => throwBossTool(bt.key)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold bg-card hover:scale-[1.02] active:scale-95 transition-all cursor-pointer shadow-xs"
                  style={{ borderColor: bt.color }}
                >
                  <kbd
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold text-slate-950"
                    style={{ background: bt.color }}
                  >
                    {bt.key}
                  </kbd>
                  <span className="text-fg truncate">{bt.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
