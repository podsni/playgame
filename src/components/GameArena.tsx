import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crown,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  GAME_CATALOG,
  PLAYER_COLORS,
  type AppScreenState,
  type GameId,
  type GameWorldSnapshot,
  type RoomSnapshot,
  type RoundStanding,
  type SpeedPreset,
} from '../shared/protocol';
import {
  createInitialSim,
  stepSimulation,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type PlayerInputFrame,
  type SimBundle,
} from '../game/rules';
import { drawGameWorld, drawTitleBackdrop } from '../game/renderer';
import { ParticlePool } from '../game/particles';
import { arcadeAudio } from '../game/audio';
import { WorldInterpolation } from '../game/interpolation';
import { FlappyPrediction } from '../game/flappyPrediction';
import type { GameNetEvent } from '../network/useLobbySocket';

interface GameArenaProps {
  screenState: AppScreenState;
  modalCovered?: boolean;
  mode: 'title' | 'solo' | 'multiplayer';
  gameId: GameId;
  speed: SpeedPreset;
  playerName: string;
  colorIndex: number;
  selfId: string;
  room: RoomSnapshot | null;
  worldRef: React.MutableRefObject<GameWorldSnapshot | null>;
  roundStandings: RoundStanding[] | null;
  isFinalMatch: boolean;
  soloRunKey: number;
  onSetOnGameEvent: (cb: ((ev: GameNetEvent) => void) | null) => void;
  onSendNetInput: (msg: {
    type: 'game:input';
    flapId?: number;
    action: 'flap' | 'jump' | 'pump' | 'dash' | 'move';
    moveX?: number;
    moveY?: number;
    heldLeft?: boolean;
    heldRight?: boolean;
  }) => void;
  onTogglePause: () => void;
  onSoloGameOver: (finalScore: number) => void;
  onRestartSolo: () => void;
  onOpenGamePicker: () => void;
  onBackToTitle: () => void;
  onNextRound: () => void;
  onStartMatch: () => void;
  onReturnLobby: () => void;
}

interface HudSnapshot {
  score: number;
  best: number;
  timeRemaining: number;
  alive: boolean;
  standingsMini: Array<{ id: string; name: string; score: number; colorIndex: number; alive: boolean }>;
}

const BEST_SCORE_PREFIX = 'laga_lobi_best_';

function loadBestScore(gameId: GameId): number {
  try {
    return Number(localStorage.getItem(`${BEST_SCORE_PREFIX}${gameId}`)) || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(gameId: GameId, score: number): number {
  const prev = loadBestScore(gameId);
  const next = Math.max(prev, Math.floor(score));
  try {
    localStorage.setItem(`${BEST_SCORE_PREFIX}${gameId}`, String(next));
  } catch {
    // ignore storage failures
  }
  return next;
}

export function GameArena({
  screenState,
  modalCovered = false,
  mode,
  gameId,
  speed,
  playerName,
  colorIndex,
  selfId,
  room,
  worldRef,
  roundStandings,
  isFinalMatch,
  soloRunKey,
  onSetOnGameEvent,
  onSendNetInput,
  onTogglePause,
  onSoloGameOver,
  onRestartSolo,
  onOpenGamePicker,
  onBackToTitle,
  onNextRound,
  onStartMatch,
  onReturnLobby,
}: GameArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wakeCanvasRef = useRef<(() => void) | null>(null);
  const [particles] = useState(() => new ParticlePool());
  const [flappyPrediction] = useState(() => new FlappyPrediction());
  const lastFlapIdRef = useRef(0);
  const bestScoreRef = useRef(0);
  const soloSimRef = useRef<SimBundle | null>(null);
  const soloEndedSentRef = useRef(false);
  const hitstopRef = useRef(0);
  const traumaRef = useRef(0);

  // Unified input state kept purely in refs so 60Hz loop never triggers React renders
  const keysHeldRef = useRef<Set<string>>(new Set());
  const touchHeldRef = useRef<{ left: boolean; right: boolean; up: boolean; down: boolean }>({
    left: false,
    right: false,
    up: false,
    down: false,
  });
  const touchAnalogRef = useRef<{ active: boolean; x: number; y: number; pointerId: number | null }>({
    active: false,
    x: 0,
    y: 0,
    pointerId: null,
  });
  const rockerPointerRef = useRef<number | null>(null);
  const joystickKnobRef = useRef<HTMLDivElement | null>(null);
  const cameraXRef = useRef<number | null>(null);
  const pendingEdgeRef = useRef<{ flap: boolean; jump: boolean; pump: boolean; dash: boolean }>({
    flap: false,
    jump: false,
    pump: false,
    dash: false,
  });
  const lastNetMoveSentRef = useRef<string>('');

  // Mirror React props into refs for stable single-mount rAF loop
  const propsRef = useRef({
    screenState,
    modalCovered,
    mode,
    gameId,
    speed,
    selfId,
    round: room ? `${room.code}/${room.currentRound}/${room.roundStartedAt ?? 0}` : '',
    phase: room?.phase,
    onSendNetInput,
    onSoloGameOver,
    onTogglePause,
  });
  propsRef.current = {
    screenState,
    modalCovered,
    mode,
    gameId,
    speed,
    selfId,
    round: room ? `${room.code}/${room.currentRound}/${room.roundStartedAt ?? 0}` : '',
    phase: room?.phase,
    onSendNetInput,
    onSoloGameOver,
    onTogglePause,
  };

  useEffect(() => {
    wakeCanvasRef.current?.();
  }, [mode, screenState, modalCovered, gameId, room?.phase, room?.currentRound, room?.roundStartedAt, soloRunKey]);

  useEffect(() => {
    cameraXRef.current = null;
    lastNetMoveSentRef.current = '';
  }, [mode, gameId, room?.code, room?.currentRound, room?.roundStartedAt, room?.phase]);

  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    score: 0,
    best: loadBestScore(gameId),
    timeRemaining: 0,
    alive: true,
    standingsMini: [],
  }));
  const [frozenSoloStats, setFrozenSoloStats] = useState<{ score: number; best: number }>(() => ({
    score: 0,
    best: loadBestScore(gameId),
  }));

  // Trigger visual/audio juice on simulation or network events
  const triggerJuiceEvent = (ev: GameNetEvent) => {
    const isMine = ev.playerId === propsRef.current.selfId;

    if (ev.kind === 'flap') {
      particles.burst(ev.x - 10, ev.y + 4, 5, '#FFFBF0', 'feather', 40, 125, 160);
      if (isMine && propsRef.current.mode !== 'multiplayer') arcadeAudio.playFlap();
    } else if (ev.kind === 'score') {
      particles.burst(ev.x, ev.y, 8, '#FACC15', 'star', 70, 180, 140);
      if (isMine) arcadeAudio.playScore();
    } else if (ev.kind === 'boost') {
      particles.spawnRing(ev.x, ev.y, '#10B981', 12);
      particles.burst(ev.x, ev.y, 12, '#FACC15', 'star', 90, 220, 120);
      if (isMine) arcadeAudio.playBoost();
    } else if (ev.kind === 'dash') {
      particles.spawnRing(ev.x, ev.y, '#38BDF8', 10);
      particles.burst(ev.x, ev.y, 8, '#E0F2FE', 'circle', 60, 150, 0);
      if (isMine) arcadeAudio.playDash();
    } else if (ev.kind === 'overheat') {
      particles.burst(ev.x, ev.y, 10, '#F43F5E', 'circle', 50, 140, -60);
      if (isMine) {
        traumaRef.current = Math.min(1, traumaRef.current + 0.35);
        arcadeAudio.playOverheat();
      }
    } else if (ev.kind === 'hit') {
      particles.spawnRing(ev.x, ev.y, '#F43F5E', 16);
      particles.burst(ev.x, ev.y, 18, '#F97316', 'feather', 90, 260, 280);
      if (isMine) {
        hitstopRef.current = 0.055;
        traumaRef.current = 0.72;
        arcadeAudio.playHit();
      }
    }
  };

  // Subscribe to multiplayer network events
  useEffect(() => {
    onSetOnGameEvent(triggerJuiceEvent);
    return () => onSetOnGameEvent(null);
  }, [onSetOnGameEvent]);

  // Countdown audio feedback in multiplayer
  useEffect(() => {
    if (mode === 'multiplayer' && room?.phase === 'countdown' && room.countdownSeconds > 0) {
      arcadeAudio.playCountdown(false);
    } else if (mode === 'multiplayer' && room?.phase === 'playing') {
      arcadeAudio.playCountdown(true);
    } else if (mode === 'multiplayer' && (room?.phase === 'round_over' || room?.phase === 'match_over')) {
      arcadeAudio.playVictory();
    }
  }, [mode, room?.phase, room?.countdownSeconds]);

  // Initialize / reset solo simulation whenever solo run restarts or game changes
  useEffect(() => {
    if (mode === 'solo') {
      soloSimRef.current = createInitialSim(
        gameId,
        [{ id: selfId, name: playerName.trim() || 'Pemain', colorIndex }],
        speed,
      );
      soloEndedSentRef.current = false;
      particles.clear();
      keysHeldRef.current.clear();
      touchHeldRef.current = { left: false, right: false, up: false, down: false };
      touchAnalogRef.current = { active: false, x: 0, y: 0, pointerId: null };
      rockerPointerRef.current = null;
      cameraXRef.current = null;
      pendingEdgeRef.current = { flap: false, jump: false, pump: false, dash: false };
      hitstopRef.current = 0;
      traumaRef.current = 0;
      const best = loadBestScore(gameId);
      bestScoreRef.current = best;
      setHud({
        score: 0,
        best,
        timeRemaining: soloSimRef.current.world.timeRemaining,
        alive: true,
        standingsMini: [],
      });
    } else {
      soloSimRef.current = null;
    }
  }, [mode, gameId, speed, playerName, colorIndex, selfId, soloRunKey, particles]);

  // Helper to dispatch one-shot primary action (flap / jump / pump / dash)
  const firePrimaryAction = () => {
    const p = propsRef.current;
    if (p.screenState !== 'playing' || (p.mode === 'multiplayer' && p.phase !== 'playing')) return;
    if (p.gameId === 'flappy') {
      if (p.mode === 'multiplayer') {
        const bird = worldRef.current?.players.find(player => player.id === p.selfId);
        if (!bird?.alive) return;
        const flapId = Math.max(lastFlapIdRef.current + 1, Date.now() * 1000);
        lastFlapIdRef.current = flapId;
        flappyPrediction.tap(flapId, performance.now(), p.round);
        arcadeAudio.playFlap();
        p.onSendNetInput({ type: 'game:input', action: 'flap', flapId });
      } else {
        pendingEdgeRef.current.flap = true;
      }
    } else if (p.gameId === 'hopper') {
      pendingEdgeRef.current.jump = true;
      if (p.mode === 'multiplayer') p.onSendNetInput({ type: 'game:input', action: 'jump' });
    } else if (p.gameId === 'sprint') {
      pendingEdgeRef.current.pump = true;
      if (p.mode === 'multiplayer') p.onSendNetInput({ type: 'game:input', action: 'pump' });
    } else if (p.gameId === 'stars') {
      pendingEdgeRef.current.dash = true;
      if (p.mode === 'multiplayer') p.onSendNetInput({ type: 'game:input', action: 'dash' });
    }
  };

  // Global keyboard & focus-loss hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      const code = e.code;
      const p = propsRef.current;

      if (code === 'KeyM') {
        const nextMuted = arcadeAudio.toggleMute();
        setMuted(nextMuted);
        return;
      }

      if ((code === 'Escape' || code === 'KeyP') && (p.screenState === 'playing' || p.screenState === 'paused') && p.mode === 'solo') {
        e.preventDefault();
        keysHeldRef.current.clear();
        p.onTogglePause();
        return;
      }

      if (p.screenState !== 'playing') return;

      const wasHeld = keysHeldRef.current.has(code);
      keysHeldRef.current.add(code);

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }

      // Edge-triggered one-shot actions (never auto-repeat while held)
      if (!wasHeld) {
        if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
          if (p.gameId === 'flappy' || p.gameId === 'hopper' || p.gameId === 'sprint') {
            firePrimaryAction();
          } else if (code === 'Space' && p.gameId === 'stars') {
            firePrimaryAction();
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const clearHeld = () => {
      keysHeldRef.current.clear();
      touchHeldRef.current = { left: false, right: false, up: false, down: false };
      touchAnalogRef.current = { active: false, x: 0, y: 0, pointerId: null };
      rockerPointerRef.current = null;
      const p = propsRef.current;
      if (p.mode === 'multiplayer' && p.phase === 'playing' && (p.gameId === 'hopper' || p.gameId === 'stars')) {
        lastNetMoveSentRef.current = '';
        p.onSendNetInput({ type: 'game:input', action: 'move', moveX: 0, moveY: 0, heldLeft: false, heldRight: false });
      }
      if (joystickKnobRef.current) {
        joystickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
  }, []);

  // Single-mount isolated 60fps Canvas Loop (decoupled from React reconciliation)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedClock = 0;
    let hudThrottle = 0;
    let lastDrawnSignature = '';
    let dpr = 1;
    const interpolation = new WorldInterpolation();
    const coarsePointer = window.matchMedia('(any-pointer: coarse)');
    const wake = () => {
      if (!rafId && !document.hidden) rafId = requestAnimationFrame(frame);
    };
    const syncCanvasSize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, coarsePointer.matches ? 1.25 : 1.5);
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        lastDrawnSignature = '';
      }
      wake();
    };

    const frame = (now: number) => {
      rafId = 0;
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      const p = propsRef.current;
      const isStaticBackdrop =
        p.modalCovered || p.phase === 'countdown' ||
        p.screenState === 'title' ||
        p.screenState === 'lobby' ||
        p.screenState === 'paused' ||
        p.screenState === 'gameover';
      const sig = `${p.screenState}:${p.mode}:${p.gameId}:${p.phase}:${p.modalCovered}:${p.round}:${canvas.width}x${canvas.height}`;

      // When showing HomeHub or static modals, draw crisp scenic backdrop once per resize/state change to save mobile battery & CPU
      if (isStaticBackdrop && sig === lastDrawnSignature) return;

      elapsedClock += dt;
      lastDrawnSignature = sig;

      // Decay hitstop & trauma shake in real dt
      if (hitstopRef.current > 0) {
        hitstopRef.current = Math.max(0, hitstopRef.current - dt);
      }
      traumaRef.current = Math.max(0, traumaRef.current - dt * 2.1);
      const shakeMag = traumaRef.current * traumaRef.current * 14;
      const shakeX = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;
      const shakeY = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;

      if (p.screenState === 'playing') {
        particles.update(dt);
      }

      // Compute directional inputs from keyboard + mobile touch rocker / analog joystick
      const keys = keysHeldRef.current;
      const th = touchHeldRef.current;
      const analog = touchAnalogRef.current;
      const left = keys.has('ArrowLeft') || keys.has('KeyA') || th.left;
      const right = keys.has('ArrowRight') || keys.has('KeyD') || th.right;
      const up = keys.has('ArrowUp') || keys.has('KeyW') || th.up;
      const down = keys.has('ArrowDown') || keys.has('KeyS') || th.down;
      const kbX = (right ? 1 : 0) - (left ? 1 : 0);
      const kbY = (down ? 1 : 0) - (up ? 1 : 0);
      const moveX = analog.active ? analog.x : kbX;
      const moveY = analog.active ? analog.y : kbY;

      // Send throttled directional changes in multiplayer when active
      if (p.mode === 'multiplayer' && p.phase === 'playing' && p.screenState === 'playing' && (p.gameId === 'hopper' || p.gameId === 'stars')) {
        const qx = Math.round(moveX * 10) / 10;
        const qy = Math.round(moveY * 10) / 10;
        const moveSig = `${qx},${qy},${left ? 1 : 0},${right ? 1 : 0}`;
        if (moveSig !== lastNetMoveSentRef.current) {
          lastNetMoveSentRef.current = moveSig;
          p.onSendNetInput({
            type: 'game:input',
            action: 'move',
            moveX: qx,
            moveY: qy,
            heldLeft: left,
            heldRight: right,
          });
        }
      }

      // Advance solo simulation if actively playing and not frozen in hitstop
      if (p.mode === 'solo' && p.screenState === 'playing' && soloSimRef.current && hitstopRef.current <= 0) {
        const inputFrame: PlayerInputFrame = {
          heldLeft: left,
          heldRight: right,
          moveX,
          moveY,
          flapPressed: pendingEdgeRef.current.flap,
          jumpPressed: pendingEdgeRef.current.jump,
          pumpPressed: pendingEdgeRef.current.pump,
          dashPressed: pendingEdgeRef.current.dash,
        };
        pendingEdgeRef.current.flap = false;
        pendingEdgeRef.current.jump = false;
        pendingEdgeRef.current.pump = false;
        pendingEdgeRef.current.dash = false;

        const events = stepSimulation(soloSimRef.current, dt, { [p.selfId]: inputFrame });
        for (const ev of events) {
          triggerJuiceEvent(ev);
        }

        if (soloSimRef.current.world.roundEnded && !soloEndedSentRef.current) {
          soloEndedSentRef.current = true;
          const finalScore = Math.floor(soloSimRef.current.world.players[0]?.score ?? 0);
          const best = saveBestScore(p.gameId, finalScore);
          bestScoreRef.current = best;
          setFrozenSoloStats({ score: finalScore, best });
          setTimeout(() => {
            p.onSoloGameOver(finalScore);
          }, 380);
        }
      }

      // Render world scaled crisply into viewport with smart portrait mobile camera zoom & zero HUD/thumb overlap
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      const latestWorld = p.mode === 'solo' ? soloSimRef.current?.world ?? null : p.mode === 'multiplayer' ? worldRef.current : null;
      let activeWorld = p.mode === 'multiplayer' && latestWorld && !isStaticBackdrop
        ? interpolation.sample(latestWorld, now, p.selfId, p.round)
        : latestWorld;
      if (activeWorld && latestWorld?.gameId === 'flappy' && p.mode === 'multiplayer' &&
          p.phase === 'playing' && !isStaticBackdrop && !latestWorld.roundEnded) {
        activeWorld = flappyPrediction.sample(latestWorld, activeWorld, now, p.selfId, p.round, p.speed);
      }
      const isPortraitMobile = p.mode !== 'title' && ch > cw * 1.12;

      // Determine horizontal visible window tuned for vertical mobile phones (WORLD_WIDTH = 960, WORLD_HEIGHT = 540)
      let viewW = WORLD_WIDTH;
      let targetCamX = 0;
      if (isPortraitMobile && activeWorld) {
        const me = activeWorld.players.find((pl) => pl.id === p.selfId) ?? activeWorld.players[0];
        if (p.gameId === 'flappy') {
          // Authentic vertical mobile Flappy Bird framing: bird (x=210) sits at ~26% from left, generous pipes sightline ahead!
          viewW = 365;
          targetCamX = 114;
        } else if (p.gameId === 'hopper') {
          viewW = 420;
          const focusX = me ? me.x : WORLD_WIDTH / 2;
          targetCamX = Math.max(0, Math.min(WORLD_WIDTH - viewW, focusX - viewW / 2));
        } else if (p.gameId === 'sprint') {
          viewW = 540;
          const meTrackX = me ? 100 + (me.x / 100) * (WORLD_WIDTH - 196) : 140;
          targetCamX = Math.max(0, Math.min(WORLD_WIDTH - viewW, meTrackX - viewW * 0.34));
        } else if (p.gameId === 'stars') {
          viewW = 460;
          const focusX = me ? me.x : WORLD_WIDTH / 2;
          targetCamX = Math.max(0, Math.min(WORLD_WIDTH - viewW, focusX - viewW / 2));
        }
      }

      if (p.gameId === 'hopper' || p.gameId === 'stars' || p.gameId === 'sprint') {
        if (cameraXRef.current === null) {
          cameraXRef.current = targetCamX;
        } else {
          const followRate = 1 - Math.exp(-8.5 * dt);
          cameraXRef.current += (targetCamX - cameraXRef.current) * followRate;
        }
      } else {
        cameraXRef.current = targetCamX;
      }
      const camX = isPortraitMobile ? Math.max(0, Math.min(WORLD_WIDTH - viewW, cameraXRef.current ?? targetCamX)) : 0;

      const topSafe = isPortraitMobile ? Math.round((p.gameId === 'flappy' ? 52 : 68) * dpr) : 0;
      const bottomSafe = isPortraitMobile
        ? Math.round((p.gameId === 'stars' ? 168 : p.gameId === 'hopper' ? 116 : 94) * dpr)
        : 0;
      const availH = Math.max(240, ch - topSafe - bottomSafe);

      const scale =
        p.mode === 'title'
          ? Math.max(cw / WORLD_WIDTH, ch / WORLD_HEIGHT)
          : isPortraitMobile
          ? Math.min(cw / viewW, availH / WORLD_HEIGHT)
          : Math.min(cw / WORLD_WIDTH, ch / WORLD_HEIGHT);

      const drawW = viewW * scale;
      const drawH = WORLD_HEIGHT * scale;
      const offsetX = (cw - drawW) / 2;
      const offsetY = isPortraitMobile
        ? p.gameId === 'flappy'
          ? topSafe + Math.max(0, (availH - drawH) * 0.25)
          : topSafe + (availH - drawH) * 0.38
        : (ch - drawH) / 2;

      // Seamless outer backdrop flush-matched to exact top & bottom playfield colors (zero horizontal seam on portrait mobile!)
      const topSkyColor = p.mode !== 'title' && (p.gameId === 'stars' || p.gameId === 'hopper') ? '#0284C7' : '#0EA5E9';
      const bottomFillColor =
        p.mode === 'title'
          ? '#B45309'
          : p.gameId === 'flappy'
          ? '#B45309'
          : p.gameId === 'hopper'
          ? '#CBD5E1'
          : p.gameId === 'stars'
          ? '#38BDF8'
          : '#FEF3C7';

      ctx.fillStyle = topSkyColor;
      ctx.fillRect(0, 0, cw, Math.max(0, offsetY + 2));

      if (offsetY + drawH < ch) {
        ctx.fillStyle = bottomFillColor;
        ctx.fillRect(0, offsetY + drawH - 2, cw, ch - (offsetY + drawH) + 4);
      }
      if (offsetX > 0) {
        ctx.fillStyle = topSkyColor;
        ctx.fillRect(0, offsetY, offsetX + 2, drawH);
        ctx.fillRect(offsetX + drawW - 2, offsetY, cw - (offsetX + drawW) + 2, drawH);
      }

      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      if (p.mode === 'title' || !activeWorld) {
        drawTitleBackdrop(ctx, elapsedClock);
      } else {
        ctx.beginPath();
        ctx.rect(0, 0, viewW, WORLD_HEIGHT);
        ctx.clip();
        ctx.translate(-camX, 0);
        drawGameWorld(
          ctx,
          activeWorld,
          p.selfId,
          particles,
          elapsedClock,
          shakeX,
          shakeY,
          camX,
          camX + viewW,
        );
      }
      ctx.restore();

      // Throttle React HUD sync to ~10Hz (discrete integers only)
      hudThrottle += dt;
      if (hudThrottle >= 0.1 && latestWorld && (p.screenState === 'playing' || p.screenState === 'paused')) {
        hudThrottle = 0;
        const me = latestWorld.players.find((pl) => pl.id === p.selfId);
        const myScore = Math.floor(me?.score ?? 0);
        const best = p.mode === 'solo' ? Math.max(bestScoreRef.current, myScore) : 0;
        const standingsMini = [...latestWorld.players]
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
          .map((pl) => ({
            id: pl.id,
            name: pl.name,
            score: Math.floor(pl.score),
            colorIndex: pl.colorIndex,
            alive: pl.alive,
          }));

        setHud((prev) => {
          if (
            prev.score === myScore &&
            prev.best === best &&
            Math.ceil(prev.timeRemaining) === Math.ceil(latestWorld.timeRemaining) &&
            prev.alive === (me?.alive ?? true) &&
            prev.standingsMini.length === standingsMini.length &&
            prev.standingsMini.every((s, i) => s.id === standingsMini[i].id && s.score === standingsMini[i].score && s.alive === standingsMini[i].alive)
          ) {
            return prev;
          }
          return {
            score: myScore,
            best,
            timeRemaining: latestWorld.timeRemaining,
            alive: me?.alive ?? true,
            standingsMini,
          };
        });
      }

      if (!isStaticBackdrop) wake();
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        lastTime = performance.now();
        wake();
      }
    };
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(canvas);
    window.addEventListener('resize', syncCanvasSize);
    document.addEventListener('visibilitychange', onVisibility);
    wakeCanvasRef.current = wake;
    syncCanvasSize();
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', syncCanvasSize);
      wakeCanvasRef.current = null;
    };
  }, [worldRef, particles, flappyPrediction]);

  const activeGameMeta = GAME_CATALOG.find((g) => g.id === gameId) || GAME_CATALOG[0];
  const isHost = Boolean(room?.players.find((p) => p.id === selfId)?.isHost);
  const showGameplayHud = mode !== 'title' && (screenState === 'playing' || screenState === 'paused');

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (screenState !== 'playing') return;
    if (gameId === 'flappy' || gameId === 'sprint') {
      e.preventDefault();
      firePrimaryAction();
    }
  };

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden">
      {/* Isolated Canvas Surface */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        onPointerDown={handleCanvasPointerDown}
        className="block w-full h-full touch-none cursor-pointer"
      />

      {/* World-Matched Low-Occlusion Playing HUD (pointer-events-none wrapper, no backdrop-filter) */}
      {showGameplayHud && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between px-2.5 pt-2.5 sm:p-5 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
          {/* Top Perimeter Row */}
          <div className="flex items-start justify-between gap-1.5 sm:gap-3">
            {/* Top-Left Primary Score Cluster */}
            <div className="flex min-w-0 items-start gap-2 sm:gap-4">
              <div>
                <div className="text-[10px] sm:text-[11px] font-extrabold tracking-wide uppercase text-amber-100 hud-stroke-sm">
                  {gameId === 'sprint' ? 'JARAK' : activeGameMeta.title}
                </div>
                <div
                  data-testid="hud-score"
                  className="font-display text-4xl sm:text-5xl font-extrabold text-white tabular-nums leading-none hud-stroke"
                >
                  {gameId === 'sprint' ? `${hud.score}m` : hud.score}
                </div>
                {mode === 'solo' && hud.best > 0 && (
                  <div className="mt-1 text-xs font-bold text-amber-100 tabular-nums hud-stroke-sm">
                    TERBAIK {hud.best}
                  </div>
                )}
              </div>

              {gameId === 'stars' && (
                <div>
                  <div className="text-[11px] font-extrabold tracking-wider uppercase text-amber-100 hud-stroke-sm">
                    WAKTU
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-extrabold text-amber-200 tabular-nums leading-none hud-stroke">
                    {Math.ceil(hud.timeRemaining)}s
                  </div>
                </div>
              )}
            </div>

            {/* Center Compact Live Leaderboard Strip (Desktop full + Mobile top-2 compact) */}
            {mode === 'multiplayer' && hud.standingsMini.length > 1 && (
              <>
                <div className="hidden md:flex items-center gap-3 px-4 py-1.5 rounded-2xl bg-[#FFFBF0]/95 border-2 border-slate-900 shadow-[0_3px_0_#1E293B]">
                  {hud.standingsMini.map((st, idx) => {
                    const pal = PLAYER_COLORS[st.colorIndex % PLAYER_COLORS.length];
                    return (
                      <div
                        key={st.id}
                        className={`flex items-center gap-1.5 text-xs font-bold ${
                          st.alive ? 'text-slate-900' : 'text-slate-400 line-through'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-slate-900 shrink-0"
                          style={{ backgroundColor: pal.body }}
                        />
                        <span className="max-w-[70px] truncate">
                          {idx === 0 ? '★ ' : ''}
                          {st.name}
                        </span>
                        <span className="font-mono-code tabular-nums">{st.score}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Mobile Compact Leader Chip */}
                <div className="flex md:hidden items-center gap-2 px-2.5 py-1 rounded-xl bg-[#FFFBF0]/95 border-2 border-slate-900 shadow-[0_2px_0_#1E293B] min-w-0 max-w-[25vw] sm:max-w-[140px]">
                  <span className="text-[11px] font-extrabold text-amber-600 shrink-0">★</span>
                  <span className="text-[11px] font-bold text-slate-900 truncate">{hud.standingsMini[0].name}</span>
                  <span className="font-mono-code text-[11px] font-extrabold text-orange-700 tabular-nums shrink-0">
                    {hud.standingsMini[0].score}
                  </span>
                </div>
              </>
            )}

            {/* Top-Right Compact Utility Controls */}
            <div className="pointer-events-auto flex items-center gap-2 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setMuted(arcadeAudio.toggleMute());
                }}
                aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                className="arcade-btn w-11 h-11 rounded-xl bg-[#FFFBF0] hover:bg-amber-100 flex items-center justify-center text-slate-900"
              >
                {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              {mode === 'solo' ? (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTogglePause();
                  }}
                  aria-label="Jeda permainan"
                  className="arcade-btn w-11 h-11 rounded-xl bg-[#FFFBF0] hover:bg-amber-100 flex items-center justify-center text-slate-900"
                >
                  <Pause className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (isHost) onReturnLobby();
                    else onBackToTitle();
                  }}
                  aria-label={isHost ? 'Kembali ke lobi' : 'Keluar dari permainan'}
                  className="arcade-btn min-h-[44px] px-3 rounded-xl bg-[#FFFBF0] hover:bg-amber-100 text-xs font-extrabold text-slate-900 whitespace-nowrap"
                >
                  {isHost ? 'Lobi' : 'Keluar'}
                </button>
              )}
            </div>
          </div>

          {/* Spectator Cue if Eliminated While Friends Keep Playing */}
          {mode === 'multiplayer' && !hud.alive && room?.phase === 'playing' && (
            <div className="self-center px-4 py-1.5 rounded-xl bg-slate-900/90 text-amber-100 text-xs font-bold">
              Kamu tereliminasi — Menyaksikan teman bermain...
            </div>
          )}

          {/* Responsive Native-Feel On-Screen Touch Controls for Mobile / Phone Play */}
          {screenState === 'playing' && (
            <div className="flex items-end justify-between gap-3 pb-1 select-none">
              {gameId === 'hopper' && (
                <>
                  {/* Slideable 2-Way Thumb Rocker Pad (supports sliding left<->right without lifting finger!) */}
                  <div
                    role="group"
                    aria-label="Kontrol geser kiri dan kanan"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      rockerPointerRef.current = e.pointerId;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const isLeftSide = e.clientX < rect.left + rect.width / 2;
                      touchHeldRef.current.left = isLeftSide;
                      touchHeldRef.current.right = !isLeftSide;
                    }}
                    onPointerMove={(e) => {
                      if (rockerPointerRef.current !== e.pointerId) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relX = (e.clientX - rect.left) / rect.width;
                      touchHeldRef.current.left = relX < 0.46;
                      touchHeldRef.current.right = relX > 0.54;
                    }}
                    onPointerUp={(e) => {
                      if (rockerPointerRef.current === e.pointerId) {
                        rockerPointerRef.current = null;
                        touchHeldRef.current.left = false;
                        touchHeldRef.current.right = false;
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (rockerPointerRef.current === e.pointerId) {
                        rockerPointerRef.current = null;
                        touchHeldRef.current.left = false;
                        touchHeldRef.current.right = false;
                      }
                    }}
                    className="pointer-events-auto touch-none select-none flex items-center gap-2 p-1.5 rounded-2xl bg-slate-900/20"
                  >
                    <div className="arcade-btn w-16 h-14 rounded-2xl bg-[#FFFBF0]/95 flex items-center justify-center text-slate-900 pointer-events-none">
                      <ArrowLeft className="w-6 h-6" />
                    </div>
                    <div className="arcade-btn w-16 h-14 rounded-2xl bg-[#FFFBF0]/95 flex items-center justify-center text-slate-900 pointer-events-none">
                      <ArrowRight className="w-6 h-6" />
                    </div>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Lompat"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      firePrimaryAction();
                    }}
                    className="pointer-events-auto touch-none select-none arcade-btn min-w-[104px] h-16 px-5 rounded-2xl bg-orange-500 text-white font-display font-extrabold text-base flex items-center justify-center gap-1.5"
                  >
                    <ArrowUp className="w-5 h-5" />
                    LOMPAT
                  </button>
                </>
              )}

              {gameId === 'stars' && (
                <>
                  {/* Smooth 360-Degree Virtual Analog Thumb Joystick (zero stuck buttons on mobile!) */}
                  <div
                    role="application"
                    aria-label="Joystick gerak 360 derajat"
                    data-testid="stars-joystick"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      const rect = e.currentTarget.getBoundingClientRect();
                      const cx = rect.left + rect.width / 2;
                      const cy = rect.top + rect.height / 2;
                      const maxR = rect.width * 0.36;
                      const dx = e.clientX - cx;
                      const dy = e.clientY - cy;
                      const dist = Math.hypot(dx, dy);
                      const clamped = Math.min(dist, maxR);
                      const nx = dist > 4 ? (dx / dist) * (clamped / maxR) : 0;
                      const ny = dist > 4 ? (dy / dist) * (clamped / maxR) : 0;
                      touchAnalogRef.current = { active: true, x: nx, y: ny, pointerId: e.pointerId };
                      if (joystickKnobRef.current) {
                        joystickKnobRef.current.style.transform = `translate3d(${nx * maxR}px, ${ny * maxR}px, 0px)`;
                      }
                    }}
                    onPointerMove={(e) => {
                      if (touchAnalogRef.current.pointerId !== e.pointerId) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const cx = rect.left + rect.width / 2;
                      const cy = rect.top + rect.height / 2;
                      const maxR = rect.width * 0.36;
                      const dx = e.clientX - cx;
                      const dy = e.clientY - cy;
                      const dist = Math.hypot(dx, dy);
                      const clamped = Math.min(dist, maxR);
                      const nx = dist > 4 ? (dx / dist) * (clamped / maxR) : 0;
                      const ny = dist > 4 ? (dy / dist) * (clamped / maxR) : 0;
                      touchAnalogRef.current.x = nx;
                      touchAnalogRef.current.y = ny;
                      if (joystickKnobRef.current) {
                        joystickKnobRef.current.style.transform = `translate3d(${nx * maxR}px, ${ny * maxR}px, 0px)`;
                      }
                    }}
                    onPointerUp={(e) => {
                      if (touchAnalogRef.current.pointerId === e.pointerId) {
                        touchAnalogRef.current = { active: false, x: 0, y: 0, pointerId: null };
                        if (joystickKnobRef.current) {
                          joystickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
                        }
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (touchAnalogRef.current.pointerId === e.pointerId) {
                        touchAnalogRef.current = { active: false, x: 0, y: 0, pointerId: null };
                        if (joystickKnobRef.current) {
                          joystickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
                        }
                      }
                    }}
                    className="pointer-events-auto touch-none select-none relative w-[132px] h-[132px] rounded-full bg-[#FFFBF0]/80 border-[3px] border-slate-900 shadow-[0_4px_0_#1E293B] flex items-center justify-center"
                  >
                    <ArrowUp className="w-4 h-4 text-slate-400 absolute top-2.5 pointer-events-none" />
                    <ArrowUp className="w-4 h-4 text-slate-400 absolute bottom-2.5 rotate-180 pointer-events-none" />
                    <ArrowLeft className="w-4 h-4 text-slate-400 absolute left-2.5 pointer-events-none" />
                    <ArrowRight className="w-4 h-4 text-slate-400 absolute right-2.5 pointer-events-none" />
                    <div
                      ref={joystickKnobRef}
                      className="w-12 h-12 rounded-full bg-orange-500 border-[3px] border-slate-900 shadow-[0_3px_0_#1E293B] pointer-events-none"
                    />
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Dash cepat"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      firePrimaryAction();
                    }}
                    className="pointer-events-auto touch-none select-none arcade-btn min-w-[104px] h-16 px-5 rounded-2xl bg-violet-500 text-white font-display font-extrabold text-base flex items-center justify-center gap-1.5"
                  >
                    <Zap className="w-5 h-5 fill-current" />
                    DASH
                  </button>
                </>
              )}

              {gameId === 'sprint' && (
                <div className="w-full flex justify-center">
                  <button
                    type="button"
                    tabIndex={-1}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      firePrimaryAction();
                    }}
                    className="pointer-events-auto touch-none select-none arcade-btn w-full sm:w-auto min-h-[58px] px-10 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-display text-lg font-extrabold flex items-center justify-center gap-2"
                  >
                    <Zap className="w-5 h-5 fill-current" />
                    PACU! (KETUK SAAT HIJAU)
                  </button>
                </div>
              )}

              {gameId === 'flappy' && (
                <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2">
                  <span className="hidden sm:inline text-xs font-bold text-amber-50 hud-stroke-sm">
                    Ketuk layar / Spasi untuk terbang
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      firePrimaryAction();
                    }}
                    className="sm:hidden pointer-events-auto touch-none select-none arcade-btn w-full min-h-[56px] px-6 rounded-2xl bg-orange-500 text-white font-display font-extrabold text-base"
                  >
                    KEPAK! (ATAU KETUK LAYAR)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Multiplayer Countdown Overlay */}
      {mode === 'multiplayer' && room?.phase === 'countdown' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center">
          <div className="text-sm font-extrabold uppercase tracking-widest text-amber-100 hud-stroke-sm mb-2">
            Ronde {room.currentRound} / {room.settings.totalRounds} · {activeGameMeta.title}
          </div>
          <div className="font-display text-8xl sm:text-9xl font-extrabold text-amber-300 tabular-nums hud-stroke">
            {room.countdownSeconds > 0 ? room.countdownSeconds : 'MULAI!'}
          </div>
        </div>
      )}

      {/* Solo Pause Modal */}
      {mode === 'solo' && screenState === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <div className="arcade-panel w-full max-w-sm rounded-3xl p-6 text-center">
            <h2 id="pause-title" className="font-display text-3xl font-extrabold text-slate-900">
              Permainan Dijeda
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-600">
              {activeGameMeta.title} · Skor saat ini <strong className="tabular-nums text-slate-900">{hud.score}</strong>
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="arcade-btn w-full min-h-[48px] rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-base font-extrabold flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" />
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={onRestartSolo}
                className="arcade-btn w-full min-h-[46px] rounded-2xl bg-amber-100 hover:bg-amber-200 text-slate-900 font-bold text-sm flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Ulangi Ronde
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenGamePicker}
                  className="arcade-btn min-h-[44px] rounded-xl bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm"
                >
                  Ganti Game
                </button>
                <button
                  type="button"
                  onClick={onBackToTitle}
                  className="arcade-btn min-h-[44px] rounded-xl bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm"
                >
                  Menu Utama
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Solo Game Over Modal */}
      {mode === 'solo' && screenState === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-labelledby="gameover-title">
          <div className="arcade-panel w-full max-w-md rounded-3xl p-6 text-center">
            <div className="text-xs font-extrabold uppercase tracking-wider text-orange-600">
              {activeGameMeta.title}
            </div>
            <h2 id="gameover-title" className="mt-1 font-display text-3xl font-extrabold text-slate-900">
              {gameId === 'sprint' || gameId === 'stars' ? 'Ronde Selesai!' : 'Permainan Berakhir'}
            </h2>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-slate-800">
                <div className="text-xs font-bold text-slate-500">SKOR AKHIR</div>
                <div className="mt-1 font-display text-3xl font-extrabold text-slate-900 tabular-nums">
                  {gameId === 'sprint' ? `${frozenSoloStats.score}m` : frozenSoloStats.score}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-slate-800">
                <div className="text-xs font-bold text-emerald-700">REKOR TERBAIK</div>
                <div className="mt-1 font-display text-3xl font-extrabold text-emerald-900 tabular-nums">
                  {gameId === 'sprint' ? `${frozenSoloStats.best}m` : frozenSoloStats.best}
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestartSolo}
                className="arcade-btn w-full min-h-[50px] rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-lg font-extrabold flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-5 h-5" />
                Main Lagi
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenGamePicker}
                  className="arcade-btn min-h-[44px] rounded-xl bg-amber-100 hover:bg-amber-200 text-slate-900 font-bold text-sm"
                >
                  Pilih Game Lain
                </button>
                <button
                  type="button"
                  onClick={onBackToTitle}
                  className="arcade-btn min-h-[44px] rounded-xl bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm"
                >
                  Menu Utama
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multiplayer Round Summary / Party Cup Podium Modal */}
      {mode === 'multiplayer' && roundStandings && (room?.phase === 'round_over' || room?.phase === 'match_over') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="mp-summary-title">
          <div className="arcade-panel w-full max-w-lg rounded-3xl p-5 sm:p-6 my-auto">
            <div className="text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-orange-600">
                <Trophy className="w-4 h-4" />
                {isFinalMatch ? 'Podium Akhir Pesta Lobi' : `Hasil Ronde ${room.currentRound} / ${room.settings.totalRounds}`}
              </div>
              <h2 id="mp-summary-title" className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                {roundStandings[0] ? `${roundStandings[0].name} Memimpin!` : 'Ronde Selesai'}
              </h2>
            </div>

            <div className="mt-4 space-y-2 max-h-[46vh] overflow-y-auto pr-1">
              {roundStandings.map((st) => {
                const pal = PLAYER_COLORS[st.colorIndex % PLAYER_COLORS.length];
                const isFirst = st.rank === 1;
                return (
                  <div
                    key={st.playerId}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border-2 ${
                      isFirst ? 'bg-amber-100 border-slate-900' : 'bg-white border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-code text-sm font-bold text-slate-600 w-5 text-center">
                        #{st.rank}
                      </span>
                      <span
                        className="w-8 h-8 rounded-full border-2 border-slate-900 shrink-0 flex items-center justify-center text-white font-display font-extrabold text-xs"
                        style={{ backgroundColor: pal.body }}
                      >
                        {isFirst ? <Crown className="w-4 h-4" /> : st.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">{st.name}</div>
                        <div className="text-xs text-slate-600 tabular-nums">
                          Skor ronde: <strong>{st.score}</strong> · +{st.cupPointsAwarded} Poin Cup
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                        {st.totalCupPoints}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-slate-500">Total</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5">
              {isHost ? (
                <div className="space-y-2.5">
                  {isFinalMatch ? (
                    <button
                      type="button"
                      data-start="true"
                      onClick={onStartMatch}
                      className="arcade-btn w-full min-h-[50px] rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-lg font-extrabold flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-5 h-5" />
                      Main Lagi (Set Baru)
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-start="true"
                      onClick={onNextRound}
                      className="arcade-btn w-full min-h-[50px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-display text-lg font-extrabold flex items-center justify-center gap-2"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      Lanjut Ronde {room.currentRound + 1}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReturnLobby}
                    className="arcade-btn w-full min-h-[44px] rounded-xl bg-amber-100 hover:bg-amber-200 text-slate-900 font-bold text-sm"
                  >
                    Kembali ke Ruang Lobi (Ganti Game)
                  </button>
                </div>
              ) : (
                <p className="text-center text-sm font-semibold text-slate-600 py-2">
                  Menunggu Host melanjutkan ke ronde berikutnya atau kembali ke lobi...
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
