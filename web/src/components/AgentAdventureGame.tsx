import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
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

type GameStatus = 'ready' | 'playing' | 'paused' | 'stage-clear' | 'gameover';

interface TrackObject {
  id: number;
  kind: 'pc-money' | 'pc' | 'flag';
  lane: number; // -0.78 .. 0.78 in road coordinates
  z: number; // 1.0 (horizon) -> 0.0 (player) -> -0.15 (behind)
  width: number; // road-space half-width
  moneyPop: number; // 0..1 jump height of dollar bundle popping out of PC
  moneyCollected: boolean;
  cleared: boolean;
  hit: boolean;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number; // 0..1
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

const STAGE_NAMES = [
  'GKE NODE',
  'gVISOR POOL',
  'GCS SNAPSHOT',
  'ZERO-SECRETS',
  'WARM THAW',
];

const CANVAS_W = 640;
const CANVAS_H = 390;
const HORIZON_Y = 128;
const PLAYER_Y = 336;
const HIGH_SCORE_KEY = 'agent_dash_high_score_v1';

class RetroSfx {
  private ctx: AudioContext | null = null;
  muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private beep(freq: number, endFreq: number, dur: number, type: OscillatorType = 'square', gainVal = 0.06, delay = 0) {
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
    this.beep(260, 620, 0.13, 'square', 0.055);
  }

  money() {
    this.beep(784, 784, 0.07, 'square', 0.06, 0);
    this.beep(1046, 1318, 0.12, 'square', 0.06, 0.065);
  }

  flag() {
    this.beep(523, 523, 0.06, 'triangle', 0.08, 0);
    this.beep(659, 659, 0.06, 'triangle', 0.08, 0.06);
    this.beep(1046, 1046, 0.12, 'triangle', 0.08, 0.12);
  }

  stumble() {
    this.beep(190, 75, 0.22, 'sawtooth', 0.07);
  }

  stageClear() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.beep(n, n, 0.11, 'square', 0.06, i * 0.095));
  }

  gameOver() {
    const notes = [392, 349, 311, 261];
    notes.forEach((n, i) => this.beep(n, n * 0.94, 0.16, 'sawtooth', 0.055, i * 0.14));
  }
}

export function AgentAdventureGame({ open, onClose, labState }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sfxRef = useRef<RetroSfx>(new RetroSfx());
  const keysRef = useRef({ left: false, right: false, jumpQueued: false });

  const [status, setStatus] = useState<GameStatus>('ready');
  const statusRef = useRef<GameStatus>('ready');
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState({
    score: 0,
    savedDollars: 0,
    stage: 1,
    timeLeft: 45,
    distLeft: 1000,
    highScore: (() => {
      try {
        return Number(localStorage.getItem(HIGH_SCORE_KEY) || '0') || 0;
      } catch {
        return 0;
      }
    })(),
  });

  // Mutable simulation state kept in a ref for smooth 60fps Canvas rendering
  const simRef = useRef({
    stage: 1,
    score: 0,
    savedDollars: 0,
    highScore: hud.highScore,
    timeLeft: 45,
    stageLength: 1000,
    distTraveled: 0,
    speed: 0.36, // road z-units per second (max ~0.82)
    turboTimer: 0,
    playerX: 0, // -0.92 .. 0.92
    playerVx: 0,
    jumpZ: 0, // height off ground (0..1.2)
    jumpVz: 0,
    stumbleTimer: 0,
    stridePhase: 0,
    roadScroll: 0,
    curve: 0,
    curveTarget: 0,
    curveTimer: 2.2,
    spawnTimer: 0.7,
    nextObjId: 1,
    objects: [] as TrackObject[],
    popups: [] as FloatingPopup[],
    particles: [] as Particle[],
    stageClearTimer: 0,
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
    setHud({
      score: Math.floor(s.score),
      savedDollars: s.savedDollars,
      stage: s.stage,
      timeLeft: Math.max(0, Math.ceil(s.timeLeft)),
      distLeft: Math.max(0, Math.ceil(s.stageLength - s.distTraveled)),
      highScore: Math.floor(s.highScore),
    });
  }, []);

  const resetGame = useCallback(
    (autoStart: boolean) => {
      const s = simRef.current;
      s.stage = 1;
      s.score = 0;
      s.savedDollars = 0;
      s.timeLeft = 45;
      s.stageLength = 1000;
      s.distTraveled = 0;
      s.speed = 0.42;
      s.turboTimer = 0;
      s.playerX = 0;
      s.playerVx = 0;
      s.jumpZ = 0;
      s.jumpVz = 0;
      s.stumbleTimer = 0;
      s.stridePhase = 0;
      s.roadScroll = 0;
      s.curve = 0;
      s.curveTarget = 0;
      s.curveTimer = 2.0;
      s.spawnTimer = 0.55;
      s.objects = [];
      s.popups = [];
      s.particles = [];
      s.stageClearTimer = 0;
      keysRef.current = { left: false, right: false, jumpQueued: false };
      syncStatus(autoStart ? 'playing' : 'ready');
      syncHudNow();
    },
    [syncHudNow, syncStatus]
  );

  const togglePause = useCallback(() => {
    if (statusRef.current === 'playing') {
      syncStatus('paused');
    } else if (statusRef.current === 'paused') {
      syncStatus('playing');
    } else if (statusRef.current === 'ready') {
      syncStatus('playing');
    } else if (statusRef.current === 'gameover') {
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

  // Auto-pause when the overlay is closed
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
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        keysRef.current.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        keysRef.current.right = true;
      }
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        if (statusRef.current === 'ready') {
          syncStatus('playing');
        } else if (statusRef.current === 'gameover') {
          resetGame(true);
          return;
        }
        keysRef.current.jumpQueued = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = false;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [open, onClose, resetGame, syncStatus, togglePause]);

  // Main 60fps simulation + renderer loop
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTs = performance.now();

    const project = (roadX: number, z: number, curve: number) => {
      // z = 1 at horizon, z = 0 at player line
      const clampedZ = Math.max(-0.18, Math.min(1.05, z));
      const depth = 1 - clampedZ; // 0 at horizon, 1 at player
      const persp = 0.14 + 0.86 * Math.pow(Math.max(0, depth), 1.68);
      const y = HORIZON_Y + (PLAYER_Y - HORIZON_Y) * Math.pow(Math.max(0, depth), 1.55);
      const roadHalfW = 36 + 264 * persp;
      const curveOffset = curve * Math.pow(clampedZ, 2) * 145;
      const centerX = CANVAS_W / 2 + curveOffset;
      const x = centerX + roadX * roadHalfW;
      return { x, y, scale: persp, roadHalfW, centerX };
    };

    const spawnBurst = (x: number, y: number, color: string, count = 10) => {
      const s = simRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 45 + Math.random() * 95;
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          color,
          size: 3 + Math.random() * 3,
          life: 1,
        });
      }
    };

    const addPopup = (x: number, y: number, text: string, color: string) => {
      simRef.current.popups.push({ x, y, text, color, life: 1 });
    };

    const update = (dt: number) => {
      const s = simRef.current;
      const curStatus = statusRef.current;

      if (curStatus === 'stage-clear') {
        s.stageClearTimer -= dt;
        s.stridePhase += dt * 10;
        if (s.stageClearTimer <= 0) {
          s.stage += 1;
          s.stageLength = 1000 + (s.stage - 1) * 200;
          s.distTraveled = 0;
          s.timeLeft = Math.max(36, 46 - (s.stage - 1) * 2);
          s.speed = 0.44 + Math.min(0.18, (s.stage - 1) * 0.04);
          s.objects = [];
          s.curve = 0;
          s.curveTarget = 0;
          s.spawnTimer = 0.6;
          syncStatus('playing');
          syncHudNow();
        }
        return;
      }

      if (curStatus !== 'playing') return;

      // Countdown & stage progression
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) {
        s.timeLeft = 0;
        sfxRef.current.gameOver();
        syncStatus('gameover');
        syncHudNow();
        return;
      }

      // Curve dynamics (gentle Antarctic Adventure bends)
      s.curveTimer -= dt;
      if (s.curveTimer <= 0) {
        s.curveTimer = 2.4 + Math.random() * 2.6;
        const dirs = [-0.65, -0.35, 0, 0, 0.35, 0.65];
        s.curveTarget = dirs[Math.floor(Math.random() * dirs.length)];
      }
      s.curve += (s.curveTarget - s.curve) * Math.min(1, dt * 1.4);

      // Speed control
      if (s.turboTimer > 0) s.turboTimer = Math.max(0, s.turboTimer - dt);
      const baseMax = 0.66 + Math.min(0.22, (s.stage - 1) * 0.05) + (s.turboTimer > 0 ? 0.18 : 0);
      if (s.stumbleTimer > 0) {
        s.stumbleTimer = Math.max(0, s.stumbleTimer - dt);
        s.speed = Math.max(0.16, s.speed - dt * 1.1);
      } else {
        s.speed += (baseMax - s.speed) * Math.min(1, dt * 1.6);
      }

      // Advance distance & road stripes
      const metersDelta = s.speed * 135 * dt;
      s.distTraveled += metersDelta;
      s.roadScroll = (s.roadScroll + s.speed * 3.8 * dt) % 1;
      s.stridePhase += dt * (8 + s.speed * 16);
      s.score += metersDelta * 0.5;

      // Stage clear!
      if (s.distTraveled >= s.stageLength) {
        const timeBonus = Math.ceil(s.timeLeft) * 50;
        s.score += 500 + timeBonus;
        s.stageClearTimer = 2.1;
        sfxRef.current.stageClear();
        addPopup(CANVAS_W / 2, 190, `STAGE CLEAR +${500 + timeBonus}!`, '#fde047');
        spawnBurst(CANVAS_W / 2, 180, '#fde047', 18);
        syncStatus('stage-clear');
        syncHudNow();
        return;
      }

      // Player horizontal steering + slight curve drift
      const steerAccel = s.stumbleTimer > 0 ? 1.1 : 3.2;
      let move = 0;
      if (keysRef.current.left) move -= 1;
      if (keysRef.current.right) move += 1;
      if (move !== 0) {
        s.playerVx = move * 1.42;
      } else {
        s.playerVx *= Math.max(0, 1 - dt * 10);
      }
      // Subtle curve centrifugal pull
      const drift = -s.curve * s.speed * 0.28;
      s.playerX = Math.max(-0.88, Math.min(0.88, s.playerX + (s.playerVx + drift) * dt * (steerAccel / 2.2)));

      // Jumping physics
      if (keysRef.current.jumpQueued) {
        keysRef.current.jumpQueued = false;
        if (s.jumpZ <= 0.001 && s.stumbleTimer <= 0.1) {
          s.jumpVz = 2.65;
          sfxRef.current.jump();
        }
      }
      if (s.jumpZ > 0 || s.jumpVz !== 0) {
        s.jumpZ += s.jumpVz * dt;
        s.jumpVz -= 7.4 * dt;
        if (s.jumpZ <= 0) {
          s.jumpZ = 0;
          s.jumpVz = 0;
        }
      }

      // Spawn computers, jumping-money computers, and snapshot flags
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0 && s.stageLength - s.distTraveled > 110) {
        const minGap = Math.max(0.55, 1.05 - (s.stage - 1) * 0.07);
        s.spawnTimer = minGap + Math.random() * 0.55;
        const r = Math.random();
        const lanes = [-0.62, -0.22, 0.22, 0.62];
        const lane = lanes[Math.floor(Math.random() * lanes.length)] + (Math.random() - 0.5) * 0.12;
        if (r < 0.56) {
          // Retro computer with money jumping out of the monitor!
          s.objects.push({
            id: s.nextObjId++,
            kind: 'pc-money',
            lane,
            z: 1.0,
            width: 0.2,
            moneyPop: 0,
            moneyCollected: false,
            cleared: false,
            hit: false,
          });
        } else if (r < 0.84) {
          // Plain retro computer obstacle
          s.objects.push({
            id: s.nextObjId++,
            kind: 'pc',
            lane,
            z: 1.0,
            width: 0.19,
            moneyPop: 0,
            moneyCollected: false,
            cleared: false,
            hit: false,
          });
        } else {
          // Bonus GCS snapshot flag on edge
          const edgeLane = Math.random() < 0.5 ? -0.7 : 0.7;
          s.objects.push({
            id: s.nextObjId++,
            kind: 'flag',
            lane: edgeLane,
            z: 1.0,
            width: 0.16,
            moneyPop: 0,
            moneyCollected: false,
            cleared: false,
            hit: false,
          });
        }
      }

      // Update track objects & collisions
      for (const obj of s.objects) {
        obj.z -= s.speed * dt * 0.92;

        // Money pops up dynamically out of pc-money as it approaches (like the seal!)
        if (obj.kind === 'pc-money' && obj.z < 0.72 && obj.z > -0.05) {
          const phase = Math.max(0, Math.min(1, (0.72 - obj.z) / 0.62));
          // Smooth bouncing pop-up curve peaking right as it reaches player
          obj.moneyPop = Math.sin(phase * Math.PI * 0.85);
        }

        // Player collision window around z in [-0.04, 0.08]
        if (obj.z < 0.085 && obj.z > -0.045) {
          const dx = Math.abs(s.playerX - obj.lane);
          const pPos = project(s.playerX, 0.02, s.curve);

          if (obj.kind === 'flag' && !obj.cleared && dx < obj.width + 0.14) {
            obj.cleared = true;
            s.score += 300;
            s.turboTimer = 2.6;
            sfxRef.current.flag();
            addPopup(pPos.x, PLAYER_Y - 72, 'GCS THAW +300!', '#38bdf8');
            spawnBurst(pPos.x, PLAYER_Y - 38, '#38bdf8', 12);
          } else if (obj.kind === 'pc-money' || obj.kind === 'pc') {
            if (dx < obj.width + 0.07) {
              if (s.jumpZ > 0.16) {
                // Successfully jumped OVER the computer!
                if (!obj.cleared) {
                  obj.cleared = true;
                  if (obj.kind === 'pc-money' && !obj.moneyCollected) {
                    obj.moneyCollected = true;
                    s.score += 250;
                    s.savedDollars += 100;
                    sfxRef.current.money();
                    addPopup(pPos.x, PLAYER_Y - 88, '+$100 SAVED!', '#4ade80');
                    spawnBurst(pPos.x, PLAYER_Y - 62, '#4ade80', 14);
                  } else {
                    s.score += 100;
                    addPopup(pPos.x, PLAYER_Y - 76, 'CLEAR +100', '#fde047');
                  }
                }
              } else if (!obj.hit && !obj.cleared) {
                // Tripped on the computer!
                obj.hit = true;
                s.stumbleTimer = 0.58;
                s.turboTimer = 0;
                s.speed = Math.max(0.18, s.speed * 0.45);
                sfxRef.current.stumble();
                addPopup(pPos.x, PLAYER_Y - 68, 'COLD START!', '#f87171');
                spawnBurst(pPos.x, PLAYER_Y - 24, '#f87171', 10);
              }
            } else if (
              obj.kind === 'pc-money' &&
              !obj.moneyCollected &&
              dx < obj.width + 0.18 &&
              s.jumpZ > 0.22
            ) {
              // Generous airborne grab of the jumping money!
              obj.moneyCollected = true;
              s.score += 250;
              s.savedDollars += 100;
              sfxRef.current.money();
              addPopup(pPos.x, PLAYER_Y - 88, '+$100 SAVED!', '#4ade80');
              spawnBurst(pPos.x, PLAYER_Y - 62, '#4ade80', 14);
            }
          }
        }
      }
      s.objects = s.objects.filter(o => o.z > -0.15);

      // Update floating popups & particles
      for (const p of s.popups) {
        p.y -= 42 * dt;
        p.life -= dt * 1.15;
      }
      s.popups = s.popups.filter(p => p.life > 0);

      for (const pt of s.particles) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 220 * dt;
        pt.life -= dt * 1.6;
      }
      s.particles = s.particles.filter(pt => pt.life > 0);

      // Sync React HUD ~10x/sec
      s.hudSyncAccum += dt;
      if (s.hudSyncAccum >= 0.1) {
        s.hudSyncAccum = 0;
        syncHudNow();
      }
    };

    const drawRetroComputer = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      baseY: number,
      scale: number,
      withMoney: boolean,
      moneyPop: number,
      moneyCollected: boolean
    ) => {
      const w = Math.max(10, 86 * scale);
      const h = Math.max(8, 66 * scale);
      const x = cx - w / 2;

      // Ground shadow under computer
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 2 * scale, w * 0.56, Math.max(2, 7 * scale), 0, 0, Math.PI * 2);
      ctx.fill();

      // Desktop keyboard/base chassis (classic beige 90s PC)
      const baseH = h * 0.28;
      ctx.fillStyle = '#d6d3c4';
      ctx.fillRect(x - w * 0.04, baseY - baseH, w * 1.08, baseH);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1, 2 * scale);
      ctx.strokeRect(x - w * 0.04, baseY - baseH, w * 1.08, baseH);
      // Floppy drive slot + power LED
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + w * 0.55, baseY - baseH * 0.62, w * 0.34, Math.max(2, baseH * 0.24));
      ctx.fillStyle = withMoney ? '#22c55e' : '#ef4444';
      ctx.fillRect(x + w * 0.1, baseY - baseH * 0.6, Math.max(2, w * 0.1), Math.max(2, baseH * 0.25));

      // CRT Monitor casing
      const monW = w * 0.88;
      const monH = h * 0.72;
      const monX = cx - monW / 2;
      const monY = baseY - baseH - monH + 1;
      ctx.fillStyle = '#e7e5d8';
      ctx.fillRect(monX, monY, monW, monH);
      ctx.strokeRect(monX, monY, monW, monH);

      // CRT Screen bezel & glowing retro screen
      const pad = monW * 0.11;
      const scrX = monX + pad;
      const scrY = monY + pad * 0.85;
      const scrW = monW - pad * 2;
      const scrH = monH - pad * 1.75;
      ctx.fillStyle = withMoney ? '#052e16' : '#0f172a';
      ctx.fillRect(scrX, scrY, scrW, scrH);

      // Screen scanlines / prompt
      ctx.fillStyle = withMoney ? '#4ade80' : '#38bdf8';
      if (scale > 0.28) {
        ctx.fillRect(scrX + scrW * 0.12, scrY + scrH * 0.28, scrW * 0.52, Math.max(1.5, 3 * scale));
        ctx.fillRect(scrX + scrW * 0.12, scrY + scrH * 0.56, scrW * 0.36, Math.max(1.5, 3 * scale));
      }

      // JUMPING MONEY popping up out of the computer (instead of the seal!)
      if (withMoney && !moneyCollected && moneyPop > 0.04) {
        const popLift = moneyPop * 62 * scale;
        const bw = Math.max(10, 52 * scale);
        const bh = Math.max(6, 28 * scale);
        const by = monY - popLift - bh * 0.45;

        // Motion sparkle lines underneath jumping bill
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = Math.max(1, 2 * scale);
        ctx.beginPath();
        ctx.moveTo(cx - bw * 0.25, by + bh + 2 * scale);
        ctx.lineTo(cx - bw * 0.25, Math.min(monY, by + bh + 12 * scale));
        ctx.moveTo(cx + bw * 0.25, by + bh + 2 * scale);
        ctx.lineTo(cx + bw * 0.25, Math.min(monY, by + bh + 12 * scale));
        ctx.stroke();

        // Crisp emerald dollar bill with gold band & "$"
        ctx.save();
        ctx.translate(cx, by + bh / 2);
        ctx.rotate(Math.sin(moneyPop * Math.PI * 2) * 0.16);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = Math.max(1.2, 2.2 * scale);
        ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        // Inner border & gold money band
        ctx.fillStyle = '#bbf7d0';
        ctx.fillRect(-bw * 0.36, -bh * 0.32, bw * 0.72, bh * 0.64);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-bw * 0.14, -bh / 2, bw * 0.28, bh);
        if (scale > 0.24) {
          ctx.fillStyle = '#14532d';
          ctx.font = `bold ${Math.max(9, Math.round(18 * scale))}px monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('$', 0, 1);
        }
        ctx.restore();
      }
    };

    const drawFlag = (ctx: CanvasRenderingContext2D, cx: number, baseY: number, scale: number) => {
      const poleH = Math.max(12, 62 * scale);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.5, 3 * scale);
      ctx.beginPath();
      ctx.moveTo(cx, baseY);
      ctx.lineTo(cx, baseY - poleH);
      ctx.stroke();

      // Waving cyan GCS Snapshot pennant
      const fw = Math.max(10, 34 * scale);
      const fh = Math.max(6, 18 * scale);
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.moveTo(cx, baseY - poleH);
      ctx.lineTo(cx + fw, baseY - poleH + fh * 0.45);
      ctx.lineTo(cx, baseY - poleH + fh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.stroke();
    };

    const drawAgentHero = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      groundY: number,
      jumpZ: number,
      stride: number,
      lean: number,
      stumbling: boolean,
      turbo: boolean
    ) => {
      const liftPx = jumpZ * 95;
      const y = groundY - liftPx;

      // Ground shadow shrinks as agent jumps higher
      const shScale = Math.max(0.45, 1 - jumpZ * 0.45);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 5, 24 * shScale, 7 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, y);
      ctx.rotate(lean * 0.14 + (stumbling ? Math.sin(stride * 3) * 0.25 : 0));

      // Turbo aura
      if (turbo) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.beginPath();
        ctx.arc(0, -24, 30, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pumping pixel feet (classic Penta-style alternating stride!)
      const leftStep = jumpZ > 0.05 ? -5 : Math.sin(stride) * 7;
      const rightStep = jumpZ > 0.05 ? -5 : -Math.sin(stride) * 7;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-13, -6 + leftStep * 0.45, 10, 9);
      ctx.fillRect(3, -6 + rightStep * 0.45, 10, 9);
      // Bright cyan sneakers
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-14, 0 + leftStep * 0.45, 11, 4);
      ctx.fillRect(3, 0 + rightStep * 0.45, 11, 4);

      // Agent hoodie torso (behind-the-back view with subtle backpack/jetpack!)
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-16, -34, 32, 28);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-16, -34, 32, 28);

      // Cute mini gVisor shield backpack on the agent's back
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

      // Arms swinging / raised when jumping
      const armY = jumpZ > 0.08 ? -38 : -28;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-23, armY, 7, 14);
      ctx.fillRect(16, armY, 7, 14);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-23, armY, 7, 14);
      ctx.strokeRect(16, armY, 7, 14);

      // Agent round helmet / head + antenna (matching our papercraft/bot aesthetic!)
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(-14, -56, 28, 22, 8);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Headphones / ear cups
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-17, -51, 4, 12);
      ctx.fillRect(13, -51, 4, 12);

      // Glowing antenna on top of helmet
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(0, -64);
      ctx.stroke();
      ctx.fillStyle = turbo ? '#38bdf8' : '#facc15';
      ctx.beginPath();
      ctx.arc(0, -66, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Dizzy stars when stumbling
      if (stumbling) {
        ctx.fillStyle = '#fde047';
        for (let i = 0; i < 3; i++) {
          const a = stride * 1.4 + (i * Math.PI * 2) / 3;
          ctx.fillRect(Math.cos(a) * 18 - 2, -66 + Math.sin(a) * 5, 5, 5);
        }
      }

      ctx.restore();
    };

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = simRef.current;

      // 1. Retro Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
      skyGrad.addColorStop(0, '#1d4ed8');
      skyGrad.addColorStop(0.55, '#38bdf8');
      skyGrad.addColorStop(1, '#bae6fd');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, CANVAS_W, HORIZON_Y);

      // Pixel clouds (parallax with road curve)
      const cloudShift = -s.curve * 45;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      const drawCloud = (cx: number, cy: number, sc: number) => {
        ctx.fillRect(cx - 22 * sc, cy, 44 * sc, 10 * sc);
        ctx.fillRect(cx - 12 * sc, cy - 8 * sc, 26 * sc, 10 * sc);
      };
      drawCloud(110 + cloudShift, 52, 1.1);
      drawCloud(320 + cloudShift * 0.8, 36, 0.85);
      drawCloud(525 + cloudShift * 1.1, 58, 1.2);

      // Distant snow/cloud mountains on horizon
      const mShift = -s.curve * 70;
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(0, HORIZON_Y);
      const peaks = [
        [40, 38],
        [150, 22],
        [260, 44],
        [410, 28],
        [540, 40],
        [660, 24],
      ];
      for (const [px, ph] of peaks) {
        ctx.lineTo(px + mShift - 65, HORIZON_Y);
        ctx.lineTo(px + mShift, HORIZON_Y - ph);
        ctx.lineTo(px + mShift + 65, HORIZON_Y);
      }
      ctx.lineTo(CANVAS_W, HORIZON_Y);
      ctx.closePath();
      ctx.fill();

      // Distant GKE Cluster Base growing at the horizon as you approach finish!
      const prog = Math.min(1, s.distTraveled / s.stageLength);
      const baseScale = 0.25 + prog * 1.15;
      const goalProj = project(0, 1.0, s.curve);
      const gx = goalProj.centerX;
      const bw = 44 * baseScale;
      const bh = 22 * baseScale;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(gx - bw / 2, HORIZON_Y - bh, bw, bh);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(gx - bw * 0.36, HORIZON_Y - bh * 0.72, bw * 0.72, bh * 0.34);
      // Little goal flag on the GKE base
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx, HORIZON_Y - bh);
      ctx.lineTo(gx, HORIZON_Y - bh - 16 * baseScale);
      ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(gx, HORIZON_Y - bh - 16 * baseScale, 12 * baseScale, 7 * baseScale);

      // 2. Ground Backdrop below horizon
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, HORIZON_Y, CANVAS_W, CANVAS_H - HORIZON_Y);

      // 3. Perspective Scrolling Track Bands (Antarctic Adventure signature!)
      const bands = 22;
      for (let i = 0; i < bands; i++) {
        const zFar = 1 - (i + s.roadScroll) / bands;
        const zNear = 1 - (i + 1 + s.roadScroll) / bands;
        if (zNear > 1 || zFar < -0.05) continue;
        const pFar = project(0, Math.min(1, zFar), s.curve);
        const pNear = project(0, Math.max(-0.05, zNear), s.curve);

        const alt = (i + Math.floor(s.distTraveled / 18)) % 2 === 0;

        // Side snow/ice plains stripes
        ctx.fillStyle = alt ? '#e2e8f0' : '#f1f5f9';
        ctx.fillRect(0, pFar.y, CANVAS_W, Math.max(1, pNear.y - pFar.y + 1));

        // Road surface quad
        ctx.fillStyle = alt ? '#f8fafc' : '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(pFar.centerX - pFar.roadHalfW, pFar.y);
        ctx.lineTo(pFar.centerX + pFar.roadHalfW, pFar.y);
        ctx.lineTo(pNear.centerX + pNear.roadHalfW, pNear.y + 1);
        ctx.lineTo(pNear.centerX - pNear.roadHalfW, pNear.y + 1);
        ctx.closePath();
        ctx.fill();

        // Crisp retro curb rails
        const curbFar = Math.max(2, pFar.roadHalfW * 0.055);
        const curbNear = Math.max(3, pNear.roadHalfW * 0.055);
        ctx.fillStyle = alt ? '#0284c7' : '#38bdf8';
        // Left curb
        ctx.beginPath();
        ctx.moveTo(pFar.centerX - pFar.roadHalfW - curbFar, pFar.y);
        ctx.lineTo(pFar.centerX - pFar.roadHalfW, pFar.y);
        ctx.lineTo(pNear.centerX - pNear.roadHalfW, pNear.y + 1);
        ctx.lineTo(pNear.centerX - pNear.roadHalfW - curbNear, pNear.y + 1);
        ctx.closePath();
        ctx.fill();
        // Right curb
        ctx.beginPath();
        ctx.moveTo(pFar.centerX + pFar.roadHalfW, pFar.y);
        ctx.lineTo(pFar.centerX + pFar.roadHalfW + curbFar, pFar.y);
        ctx.lineTo(pNear.centerX + pNear.roadHalfW + curbNear, pNear.y + 1);
        ctx.lineTo(pNear.centerX + pNear.roadHalfW, pNear.y + 1);
        ctx.closePath();
        ctx.fill();

        // Center dashed lane guide
        if (alt) {
          ctx.fillStyle = 'rgba(2, 132, 199, 0.22)';
          ctx.beginPath();
          ctx.moveTo(pFar.centerX - 2 * pFar.scale, pFar.y);
          ctx.lineTo(pFar.centerX + 2 * pFar.scale, pFar.y);
          ctx.lineTo(pNear.centerX + 3 * pNear.scale, pNear.y + 1);
          ctx.lineTo(pNear.centerX - 3 * pNear.scale, pNear.y + 1);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 4. Draw Track Objects back-to-front (farther z first)
      const sorted = [...s.objects].sort((a, b) => b.z - a.z);
      for (const obj of sorted) {
        if (obj.z < -0.08 || obj.z > 0.98) continue;
        const pr = project(obj.lane, obj.z, s.curve);
        if (obj.kind === 'flag') {
          if (!obj.cleared) drawFlag(ctx, pr.x, pr.y, pr.scale);
        } else {
          drawRetroComputer(
            ctx,
            pr.x,
            pr.y,
            pr.scale,
            obj.kind === 'pc-money',
            obj.moneyPop,
            obj.moneyCollected
          );
        }
      }

      // 5. Draw Our Agent Hero
      const heroProj = project(s.playerX, 0.02, s.curve);
      drawAgentHero(
        ctx,
        heroProj.x,
        PLAYER_Y,
        s.jumpZ,
        s.stridePhase,
        s.playerVx,
        s.stumbleTimer > 0,
        s.turboTimer > 0
      );

      // 6. Particles & Floating Score Popups
      for (const pt of s.particles) {
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      for (const pop of s.popups) {
        ctx.globalAlpha = Math.max(0, pop.life);
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;

      // 7. Classic Famicom Top HUD Bar painted right onto Canvas
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(0, 0, CANVAS_W, 34);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 33, CANVAS_W, 2);

      ctx.font = 'bold 12px monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('STAGE', 12, 17);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(
        `${s.stage} ${STAGE_NAMES[(s.stage - 1) % STAGE_NAMES.length]}`,
        56,
        17
      );

      ctx.fillStyle = '#94a3b8';
      ctx.fillText('REST', 216, 17);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`${Math.max(0, Math.ceil(s.stageLength - s.distTraveled))}m`, 254, 17);

      ctx.fillStyle = '#94a3b8';
      ctx.fillText('TIME', 322, 17);
      ctx.fillStyle = s.timeLeft <= 10 ? '#f87171' : '#fde047';
      ctx.fillText(`${Math.max(0, Math.ceil(s.timeLeft))}s`, 360, 17);

      ctx.fillStyle = '#94a3b8';
      ctx.fillText('SAVED', 416, 17);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`$${s.savedDollars}`, 462, 17);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`SCORE ${Math.floor(s.score)}`, CANVAS_W - 12, 17);

      // 8. State Overlays (Ready / Paused / Game Over)
      const curStatus = statusRef.current;
      if (curStatus === 'ready' || curStatus === 'paused' || curStatus === 'gameover') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
        ctx.fillRect(0, 35, CANVAS_W, CANVAS_H - 35);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (curStatus === 'ready') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 28px monospace';
          ctx.fillText('AGENT SUBSTRATE ADVENTURE', CANVAS_W / 2, 152);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '14px monospace';
          ctx.fillText('Jump over retro PCs & snatch the $ bills popping out!', CANVAS_W / 2, 192);
          ctx.fillStyle = '#86efac';
          ctx.font = 'bold 14px monospace';
          ctx.fillText('← / → Steer   ·   SPACE / ↑ Jump   ·   P Pause   ·   R Rerun', CANVAS_W / 2, 224);
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 16px monospace';
          ctx.fillText('Press SPACE or click Play to start', CANVAS_W / 2, 266);
        } else if (curStatus === 'paused') {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 30px monospace';
          ctx.fillText('PAUSED', CANVAS_W / 2, 185);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '14px monospace';
          ctx.fillText('Press P or click Resume to continue  ·  R to Rerun', CANVAS_W / 2, 226);
        } else {
          ctx.fillStyle = '#f87171';
          ctx.font = 'bold 30px monospace';
          ctx.fillText('TIME UP!', CANVAS_W / 2, 165);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 16px monospace';
          ctx.fillText(
            `SCORE: ${Math.floor(s.score)}   ·   SAVED: $${s.savedDollars}   ·   BEST: ${Math.floor(s.highScore)}`,
            CANVAS_W / 2,
            206
          );
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 15px monospace';
          ctx.fillText('Press SPACE or click Rerun to play again', CANVAS_W / 2, 250);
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
  }, [open, syncHudNow, syncStatus]);

  if (!open) return null;

  const gkeRunning = labState?.jobs?.gke?.status === 'running';
  const gkeReady = Boolean(labState?.gke_ready);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-sm animate-rise"
      role="dialog"
      aria-modal="true"
      aria-label="Agent Substrate Adventure Mini-Game"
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
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b"
          style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
        >
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span className="font-display font-bold text-sm tracking-tight">
              Agent Substrate Adventure
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-fg-muted">
              1990s Retro Break · Best {hud.highScore}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Live GKE provisioning indicator right inside the game overlay! */}
            {gkeRunning ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border"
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
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border"
                style={{
                  borderColor: 'color-mix(in srgb, var(--green) 45%, transparent)',
                  color: 'var(--green)',
                  background: 'color-mix(in srgb, var(--green) 12%, transparent)',
                }}
              >
                <CheckCircle2 className="w-3 h-3" />
                GKE cluster ready!
              </span>
            ) : null}

            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-card transition-colors cursor-pointer"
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
              onClick={() => resetGame(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-card transition-colors cursor-pointer"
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
              title={muted ? 'Unmute chiptune SFX' : 'Mute chiptune SFX'}
              aria-label={muted ? 'Unmute' : 'Mute'}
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
              if (statusRef.current === 'ready') {
                syncStatus('playing');
              } else if (statusRef.current === 'gameover') {
                resetGame(true);
              } else if (statusRef.current === 'playing') {
                keysRef.current.jumpQueued = true;
              }
            }}
            className="w-full h-auto max-h-[65vh] block cursor-pointer select-none"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        {/* Bottom Controls Bar (Keyboard hints + clickable touch/trackpad pad) */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t text-xs text-fg-muted"
          style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
            <span>
              <strong className="text-fg">← / →</strong> Steer
            </span>
            <span>
              <strong className="text-fg">Space / ↑</strong> Jump over PCs &amp; grab $
            </span>
            <span>
              <strong className="text-fg">P</strong> Pause
            </span>
            <span>
              <strong className="text-fg">R</strong> Rerun
            </span>
          </div>

          <div className="flex items-center gap-1.5 select-none">
            <button
              type="button"
              onPointerDown={() => {
                if (statusRef.current === 'ready') syncStatus('playing');
                keysRef.current.left = true;
              }}
              onPointerUp={() => {
                keysRef.current.left = false;
              }}
              onPointerLeave={() => {
                keysRef.current.left = false;
              }}
              className="rounded-lg border px-3 py-1.5 font-mono text-xs font-bold text-fg bg-card hover:bg-hairline active:scale-95 cursor-pointer"
              style={{ borderColor: 'var(--hairline-strong)' }}
            >
              ◀
            </button>
            <button
              type="button"
              onPointerDown={() => {
                if (statusRef.current === 'ready') syncStatus('playing');
                else if (statusRef.current === 'gameover') resetGame(true);
                keysRef.current.jumpQueued = true;
              }}
              className="rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold bg-vibe-cyan text-slate-950 hover:opacity-90 active:scale-95 cursor-pointer"
            >
              JUMP
            </button>
            <button
              type="button"
              onPointerDown={() => {
                if (statusRef.current === 'ready') syncStatus('playing');
                keysRef.current.right = true;
              }}
              onPointerUp={() => {
                keysRef.current.right = false;
              }}
              onPointerLeave={() => {
                keysRef.current.right = false;
              }}
              className="rounded-lg border px-3 py-1.5 font-mono text-xs font-bold text-fg bg-card hover:bg-hairline active:scale-95 cursor-pointer"
              style={{ borderColor: 'var(--hairline-strong)' }}
            >
              ▶
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
