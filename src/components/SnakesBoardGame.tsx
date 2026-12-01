import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  Dices,
  Flame,
  HelpCircle,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  PLAYER_COLORS,
  type RoomSnapshot,
  type RoundStanding,
  type SnakesBoardState,
  type SnakesTileKind,
} from '../shared/protocol';
import {
  chooseTruthOrDare,
  createSnakesBoard,
  getTileKind,
  getVisualBoardTiles,
  resolveTruthOrDare,
  rollSnakesDice,
  SNAKES_LADDERS,
  SNAKES_SLIDES,
  tileToSvgPoint,
} from '../game/snakes';
import { arcadeAudio } from '../game/audio';

const BOARD_BACKDROP_IMG = '/src/assets/images/snakes_board_backdrop_1796120478682.jpg';

interface SnakesBoardGameProps {
  mode: 'solo' | 'multiplayer';
  selfId: string;
  playerName: string;
  colorIndex: number;
  room: RoomSnapshot | null;
  netBoard: SnakesBoardState | null;
  roundStandings: RoundStanding[] | null;
  isFinalMatch: boolean;
  onSendNetInput: (msg: {
    type: 'game:input';
    action: 'roll' | 'tod_choose' | 'tod_done' | 'tod_skip';
    choice?: 'truth' | 'dare';
  }) => void;
  onOpenGamePicker: () => void;
  onBackToTitle: () => void;
  onNextRound: () => void;
  onStartMatch: () => void;
  onReturnLobby: () => void;
}

interface LocalRosterMember {
  id: string;
  name: string;
  colorIndex: number;
  isBot: boolean;
}

function DiceFaceSvg({ value, rolling }: { value: number; rolling: boolean }) {
  const pips: Record<number, Array<[number, number]>> = {
    1: [[32, 32]],
    2: [
      [18, 18],
      [46, 46],
    ],
    3: [
      [18, 18],
      [32, 32],
      [46, 46],
    ],
    4: [
      [18, 18],
      [46, 18],
      [18, 46],
      [46, 46],
    ],
    5: [
      [18, 18],
      [46, 18],
      [32, 32],
      [18, 46],
      [46, 46],
    ],
    6: [
      [18, 16],
      [46, 16],
      [18, 32],
      [46, 32],
      [18, 48],
      [46, 48],
    ],
  };
  const dots = pips[value] || pips[1];

  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-12 h-12 sm:w-14 sm:h-14 shrink-0 transition-transform duration-150 ${
        rolling ? 'rotate-12 scale-110' : ''
      }`}
      aria-label={`Dadu angka ${value}`}
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="14"
        fill="#FFFBF0"
        stroke="#1E293B"
        strokeWidth="4"
      />
      <rect x="9" y="8" width="46" height="8" rx="4" fill="#FEF3C7" />
      {dots.map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r={value === 1 ? 6.5 : 5}
          fill={value === 1 || value === 6 ? '#E11D48' : '#1E293B'}
        />
      ))}
    </svg>
  );
}

function getTileVisualStyle(tile: number, kind: SnakesTileKind): { bg: string; border: string; tag?: string; badgeColor?: string } {
  if (kind === 'start') {
    return { bg: 'bg-emerald-200/95', border: 'border-emerald-800', tag: 'MULAI', badgeColor: 'text-emerald-950' };
  }
  if (kind === 'finish') {
    return { bg: 'bg-amber-300/95', border: 'border-amber-900', tag: 'FINIS', badgeColor: 'text-amber-950' };
  }
  if (kind === 'truth') {
    return { bg: 'bg-sky-200/95', border: 'border-sky-800', tag: 'TRUTH', badgeColor: 'text-sky-950' };
  }
  if (kind === 'dare') {
    return { bg: 'bg-rose-200/95', border: 'border-rose-800', tag: 'DARE', badgeColor: 'text-rose-950' };
  }
  if (kind === 'choice') {
    return { bg: 'bg-violet-200/95', border: 'border-violet-800', tag: 'T / D', badgeColor: 'text-violet-950' };
  }
  if (kind === 'extra') {
    return { bg: 'bg-emerald-100/95', border: 'border-emerald-700', tag: '+DADU', badgeColor: 'text-emerald-900' };
  }
  if (kind === 'turbo') {
    return { bg: 'bg-amber-100/95', border: 'border-amber-700', tag: '+3', badgeColor: 'text-amber-900' };
  }
  if (kind === 'swap') {
    return { bg: 'bg-teal-100/95', border: 'border-teal-700', tag: 'TUKAR', badgeColor: 'text-teal-900' };
  }
  // Subtle checkered storybook parchment tiles
  return tile % 2 === 0
    ? { bg: 'bg-[#FFFDF6]/90', border: 'border-amber-900/25' }
    : { bg: 'bg-[#FEF3D6]/90', border: 'border-amber-900/25' };
}

function getPawnClusterOffset(indexInTile: number, countInTile: number): { dx: number; dy: number } {
  if (countInTile <= 1) return { dx: 0, dy: 0 };
  const radius = countInTile <= 4 ? 19 : 25;
  const angle = (indexInTile / countInTile) * Math.PI * 2 - Math.PI / 2;
  return {
    dx: Math.cos(angle) * radius,
    dy: Math.sin(angle) * radius,
  };
}

export function SnakesBoardGame({
  mode,
  selfId,
  playerName,
  colorIndex,
  room,
  netBoard,
  roundStandings,
  isFinalMatch,
  onSendNetInput,
  onOpenGamePicker,
  onBackToTitle,
  onNextRound,
  onStartMatch,
  onReturnLobby,
}: SnakesBoardGameProps) {
  const [localRoster, setLocalRoster] = useState<LocalRosterMember[]>(() => [
    { id: selfId, name: playerName.trim() || 'Pemain 1', colorIndex, isBot: false },
    { id: 'bot_1', name: 'Bot Langit', colorIndex: (colorIndex + 1) % 8, isBot: true },
  ]);

  const [localBoard, setLocalBoard] = useState<SnakesBoardState>(() =>
    createSnakesBoard([
      { id: selfId, name: playerName.trim() || 'Pemain 1', colorIndex, isBot: false },
      { id: 'bot_1', name: 'Bot Langit', colorIndex: (colorIndex + 1) % 8, isBot: true },
    ]),
  );

  const [muted, setMuted] = useState(arcadeAudio.isMuted());
  const [rollingAnim, setRollingAnim] = useState(false);
  const [displayDice, setDisplayDice] = useState(1);
  const [legendOpen, setLegendOpen] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);

  const board = mode === 'multiplayer' ? netBoard : localBoard;
  const visualTiles = useMemo(() => getVisualBoardTiles(), []);

  // Animate dice & play audio feedback whenever a new roll occurs
  useEffect(() => {
    if (!board || board.rollSeq === 0) return;
    setRollingAnim(true);
    arcadeAudio.playDiceRoll();

    const t1 = setTimeout(() => setDisplayDice(((board.lastRoll ?? 1) % 6) + 1), 70);
    const t2 = setTimeout(() => {
      setDisplayDice(board.lastRoll ?? 1);
      setRollingAnim(false);
      if (board.lastEventKind === 'ladder' || board.lastEventKind === 'boost') {
        arcadeAudio.playLadderClimb();
      } else if (board.lastEventKind === 'snake') {
        arcadeAudio.playSnakeSlide();
      } else if (board.lastEventKind === 'truth' || board.lastEventKind === 'dare') {
        arcadeAudio.playCardFlip();
      } else if (board.lastEventKind === 'win') {
        arcadeAudio.playVictory();
      }
    }, 240);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [board?.rollSeq]);

  // Bot automatic turns in local Solo/Bot mode
  useEffect(() => {
    if (mode !== 'solo' || !localBoard || localBoard.finished) return;
    const active = localBoard.players[localBoard.currentTurnIndex];
    if (!active?.isBot) return;

    if (localBoard.pendingCard && localBoard.pendingCard.playerId === active.id) {
      const timer = setTimeout(() => {
        setLocalBoard((prev) => {
          const clone: SnakesBoardState = structuredClone(prev);
          if (clone.pendingCard?.mode === 'choice') {
            chooseTruthOrDare(clone, active.id, Math.random() < 0.5 ? 'truth' : 'dare');
            return clone;
          }
          resolveTruthOrDare(clone, active.id, Math.random() < 0.72);
          return clone;
        });
      }, 1100);
      return () => clearTimeout(timer);
    }

    const rollTimer = setTimeout(() => {
      setLocalBoard((prev) => {
        const clone: SnakesBoardState = structuredClone(prev);
        rollSnakesDice(clone, active.id);
        return clone;
      });
    }, 850);

    return () => clearTimeout(rollTimer);
  }, [mode, localBoard]);

  const isHost = Boolean(room?.players.find((p) => p.id === selfId)?.isHost);
  const activePlayer = board ? board.players[board.currentTurnIndex] : null;

  const canControlActiveTurn =
    Boolean(board && !board.finished && activePlayer) &&
    (mode === 'solo'
      ? !activePlayer?.isBot
      : activePlayer?.id === selfId);

  const canResolveCard =
    Boolean(board?.pendingCard) &&
    (mode === 'solo'
      ? !board?.players.find((p) => p.id === board.pendingCard?.playerId)?.isBot
      : board?.pendingCard?.playerId === selfId || isHost);

  const handleRoll = () => {
    if (!board || board.finished || board.pendingCard || rollingAnim) return;
    if (mode === 'multiplayer') {
      if (!canControlActiveTurn) return;
      onSendNetInput({ type: 'game:input', action: 'roll' });
    } else if (activePlayer && !activePlayer.isBot) {
      setLocalBoard((prev) => {
        const clone: SnakesBoardState = structuredClone(prev);
        rollSnakesDice(clone, activePlayer.id);
        return clone;
      });
    }
  };

  const handleChooseCard = (choice: 'truth' | 'dare') => {
    if (!board?.pendingCard || !canResolveCard) return;
    if (mode === 'multiplayer') {
      onSendNetInput({ type: 'game:input', action: 'tod_choose', choice });
    } else {
      setLocalBoard((prev) => {
        const clone: SnakesBoardState = structuredClone(prev);
        chooseTruthOrDare(clone, clone.pendingCard?.playerId || '', choice, Math.random, true);
        return clone;
      });
    }
  };

  const handleResolveCard = (completed: boolean) => {
    if (!board?.pendingCard || !canResolveCard) return;
    if (mode === 'multiplayer') {
      onSendNetInput({ type: 'game:input', action: completed ? 'tod_done' : 'tod_skip' });
    } else {
      setLocalBoard((prev) => {
        const clone: SnakesBoardState = structuredClone(prev);
        resolveTruthOrDare(clone, clone.pendingCard?.playerId || '', completed, true);
        return clone;
      });
    }
  };

  const handleRestartLocal = (roster: LocalRosterMember[] = localRoster) => {
    setLocalBoard(createSnakesBoard(roster));
    setDisplayDice(1);
    setRosterOpen(false);
  };

  // Space/Enter keyboard shortcut to roll dice when it's your turn (stable deps)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (rosterOpen || legendOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.code === 'Space' || e.code === 'Enter') && canControlActiveTurn && !board?.pendingCard && !rollingAnim) {
        e.preventDefault();
        handleRoll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rosterOpen, legendOpen, canControlActiveTurn, board?.pendingCard, board?.finished, rollingAnim, mode, activePlayer]);

  if (!board) {
    return (
      <div className="fixed inset-0 z-20 flex items-center justify-center bg-sky-400 p-4">
        <div className="arcade-panel rounded-3xl p-6 text-center">
          <p className="font-display text-lg font-extrabold text-slate-900">Menyiapkan Papan Ular Tangga...</p>
        </div>
      </div>
    );
  }

  // Group players by tile so multiple pawns on the same tile fan out cleanly
  const tileGroups = new Map<number, string[]>();
  for (const p of board.players) {
    const arr = tileGroups.get(p.tile) || [];
    arr.push(p.id);
    tileGroups.set(p.tile, arr);
  }

  const rankedPlayers = [...board.players].sort((a, b) => {
    if (a.id === board.winnerId) return -1;
    if (b.id === board.winnerId) return 1;
    if (b.tile !== a.tile) return b.tile - a.tile;
    return b.score - a.score;
  });

  return (
    <div
      data-testid="snakes-board-shell"
      className="fixed inset-0 z-20 h-[100dvh] w-full flex flex-col bg-gradient-to-b from-[#0EA5E9] via-[#7DD3FC] to-[#FEF3C7] overflow-hidden pb-[env(safe-area-inset-bottom)]"
    >
      {/* Compact Top Perimeter Bar */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-2 sm:py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (mode === 'multiplayer' && isHost) onReturnLobby();
              else onBackToTitle();
            }}
            aria-label={mode === 'multiplayer' && isHost ? 'Kembali ke lobi' : 'Kembali ke menu utama'}
            className="arcade-btn w-11 h-11 rounded-xl bg-[#FFFBF0] hover:bg-amber-100 flex items-center justify-center text-slate-900 shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-[15px] sm:text-xl font-extrabold text-white hud-stroke-sm leading-tight truncate">
              Ular Tangga
            </h1>
            <div className="text-[10px] sm:text-[11px] font-bold text-amber-50 hud-stroke-sm truncate">
              Truth or Dare · 49 Petak
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {mode === 'solo' && (
            <button
              type="button"
              onClick={() => setRosterOpen(true)}
              className="arcade-btn min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-amber-100 hover:bg-amber-200 text-slate-900 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-orange-600" />
              <span>{board.players.length} Pemain</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            aria-label="Info petak spesial"
            className="arcade-btn w-11 h-11 rounded-xl bg-[#FFFBF0] hover:bg-amber-100 flex items-center justify-center text-slate-900"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setMuted(arcadeAudio.toggleMute())}
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="arcade-btn w-11 h-11 rounded-xl bg-[#FFFBF0] hover:bg-amber-100 flex items-center justify-center text-slate-900"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Main Responsive Split: Center Illustrated Board + Mobile Bottom / Desktop Right Control Dock */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-center justify-start lg:justify-center gap-2 lg:gap-6 px-2.5 sm:px-5 pb-4 overflow-y-auto overscroll-contain lg:overflow-hidden">
        {/* Illustrated Parchment Archipelago Board Frame */}
        <div className="relative aspect-square w-full max-w-[min(94vw,49dvh)] sm:max-w-[min(86vw,56dvh)] lg:max-w-[min(84dvh,680px)] rounded-3xl overflow-hidden border-[3px] border-slate-900 shadow-[0_8px_0_#1E293B,0_16px_32px_rgba(15,23,42,0.28)] bg-[#FEF3C7] shrink-0 lg:shrink">
          {/* Generated Archipelago Parchment Border Art */}
          {!backdropFailed && (
            <img
              src={BOARD_BACKDROP_IMG}
              alt="Bingkai peta pulau Ular Tangga Truth or Dare"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="pointer-events-none absolute inset-0 w-full h-full object-cover"
            />
          )}

          {/* 7x7 Extraordinary Tile Grid inset cleanly inside the compass parchment frame */}
          <div className="absolute inset-[8.5%] sm:inset-[9%] rounded-xl overflow-hidden border-2 border-slate-900 shadow-inner bg-[#FFFBF0]/85">
            <div
              data-testid="snakes-grid"
              className="grid grid-cols-7 grid-rows-7 w-full h-full"
            >
              {visualTiles.map((tileNum) => {
                const kind = getTileKind(tileNum);
                const st = getTileVisualStyle(tileNum, kind);
                const isLadderStart = SNAKES_LADDERS.some((l) => l.from === tileNum);
                const isSnakeHead = SNAKES_SLIDES.some((s) => s.from === tileNum);

                return (
                  <div
                    key={tileNum}
                    className={`relative flex flex-col justify-between p-0.5 sm:p-1 border ${st.bg} ${st.border} overflow-hidden`}
                  >
                    <div className="flex items-start justify-between leading-none">
                      <span className="font-mono-code text-[9px] sm:text-[11px] font-extrabold text-slate-800">
                        {tileNum}
                      </span>
                      {kind === 'truth' && <Sparkles className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-sky-700 shrink-0" />}
                      {kind === 'dare' && <Flame className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-rose-600 shrink-0" />}
                      {kind === 'choice' && <Crown className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-violet-700 shrink-0" />}
                      {kind === 'extra' && <Dices className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-emerald-700 shrink-0" />}
                      {kind === 'turbo' && <Wind className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-amber-700 shrink-0" />}
                      {kind === 'swap' && <RefreshCw className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-teal-700 shrink-0" />}
                      {kind === 'finish' && <Trophy className="w-3 h-3 sm:w-4 sm:h-4 text-amber-800 shrink-0" />}
                    </div>

                    {st.tag ? (
                      <div
                        className={`text-[7px] sm:text-[9px] font-extrabold tracking-tight text-center leading-none ${st.badgeColor}`}
                      >
                        {st.tag}
                      </div>
                    ) : isLadderStart ? (
                      <div className="text-[7px] sm:text-[8px] font-extrabold text-amber-800 text-center leading-none">
                        NAIK
                      </div>
                    ) : isSnakeHead ? (
                      <div className="text-[7px] sm:text-[8px] font-extrabold text-rose-700 text-center leading-none">
                        LICIN
                      </div>
                    ) : (
                      <div />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Hand-Crafted SVG Overlay: 5 Golden Ladders + 5 Expressive Cartoon Snakes */}
            <svg
              viewBox="0 0 700 700"
              className="pointer-events-none absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              {/* 5 Golden Wooden Ladders */}
              {SNAKES_LADDERS.map((l) => {
                const a = tileToSvgPoint(l.from);
                const b = tileToSvgPoint(l.to);
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy) || 1;
                const nx = (-dy / len) * 13;
                const ny = (dx / len) * 13;
                const steps = Math.max(4, Math.floor(len / 34));

                return (
                  <g key={`ladder-${l.from}`} opacity="0.92">
                    {/* Soft shadow */}
                    <line
                      x1={a.x - nx + 3}
                      y1={a.y - ny + 4}
                      x2={b.x - nx + 3}
                      y2={b.y - ny + 4}
                      stroke="rgba(15,23,42,0.22)"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    <line
                      x1={a.x + nx + 3}
                      y1={a.y + ny + 4}
                      x2={b.x + nx + 3}
                      y2={b.y + ny + 4}
                      stroke="rgba(15,23,42,0.22)"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    {/* Rungs */}
                    {Array.from({ length: steps - 1 }).map((_, idx) => {
                      const t = (idx + 1) / steps;
                      const rx = a.x + dx * t;
                      const ry = a.y + dy * t;
                      return (
                        <g key={idx}>
                          <line
                            x1={rx - nx}
                            y1={ry - ny}
                            x2={rx + nx}
                            y2={ry + ny}
                            stroke="#1E293B"
                            strokeWidth="8"
                            strokeLinecap="round"
                          />
                          <line
                            x1={rx - nx}
                            y1={ry - ny}
                            x2={rx + nx}
                            y2={ry + ny}
                            stroke={l.accent}
                            strokeWidth="4.2"
                            strokeLinecap="round"
                          />
                        </g>
                      );
                    })}
                    {/* Left & Right Rails */}
                    {[
                      [a.x - nx, a.y - ny, b.x - nx, b.y - ny],
                      [a.x + nx, a.y + ny, b.x + nx, b.y + ny],
                    ].map(([x1, y1, x2, y2], rIdx) => (
                      <g key={rIdx}>
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1E293B" strokeWidth="10" strokeLinecap="round" />
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={l.color} strokeWidth="5.5" strokeLinecap="round" />
                      </g>
                    ))}
                  </g>
                );
              })}

              {/* 5 Colorful Curving Cartoon Snakes */}
              {SNAKES_SLIDES.map((s, idx) => {
                const head = tileToSvgPoint(s.from);
                const tail = tileToSvgPoint(s.to);
                const mx = (head.x + tail.x) / 2;
                const my = (head.y + tail.y) / 2;
                const bend = idx % 2 === 0 ? 58 : -58;
                const c1x = head.x + (mx - head.x) * 0.5 + bend;
                const c1y = head.y + (my - head.y) * 0.5;
                const c2x = tail.x + (mx - tail.x) * 0.5 - bend;
                const c2y = tail.y + (my - tail.y) * 0.5;
                const pathD = `M ${head.x} ${head.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tail.x} ${tail.y}`;

                return (
                  <g key={`snake-${s.from}`} opacity="0.93">
                    {/* Ink outline body */}
                    <path d={pathD} fill="none" stroke="#1E293B" strokeWidth="20" strokeLinecap="round" />
                    {/* Main snake body */}
                    <path d={pathD} fill="none" stroke={s.color} strokeWidth="13.5" strokeLinecap="round" />
                    {/* Playful dotted scales along spine */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={s.accent}
                      strokeWidth="5"
                      strokeDasharray="5 15"
                      strokeLinecap="round"
                    />
                    {/* Forked cute tongue */}
                    <path
                      d={`M ${head.x} ${head.y - 12} L ${head.x} ${head.y - 23} M ${head.x} ${head.y - 21} L ${head.x - 5} ${head.y - 26} M ${head.x} ${head.y - 21} L ${head.x + 5} ${head.y - 26}`}
                      stroke="#E11D48"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                    {/* Expressive cartoon head */}
                    <circle cx={head.x} cy={head.y} r="14" fill={s.color} stroke="#1E293B" strokeWidth="3.2" />
                    <circle cx={head.x - 5} cy={head.y - 3} r="3.6" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.4" />
                    <circle cx={head.x + 5} cy={head.y - 3} r="3.6" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.4" />
                    <circle cx={head.x - 4.5} cy={head.y - 3} r="1.6" fill="#1E293B" />
                    <circle cx={head.x + 5.5} cy={head.y - 3} r="1.6" fill="#1E293B" />
                  </g>
                );
              })}
            </svg>

            {/* Animated 1–8 Player Pawns Layer */}
            <div className="pointer-events-none absolute inset-0">
              {board.players.map((p) => {
                const pt = tileToSvgPoint(p.tile);
                const group = tileGroups.get(p.tile) || [p.id];
                const idxInGroup = group.indexOf(p.id);
                const off = getPawnClusterOffset(idxInGroup, group.length);
                const leftPct = ((pt.x + off.dx) / 700) * 100;
                const topPct = ((pt.y + off.dy) / 700) * 100;
                const pal = PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length];
                const isTurn = activePlayer?.id === p.id && !board.finished;

                return (
                  <div
                    key={p.id}
                    style={{ transform: `translate3d(${leftPct}%, ${topPct}%, 0)` }}
                    className={`absolute inset-0 transition-transform duration-300 ease-out motion-reduce:transition-none ${isTurn ? 'z-20' : 'z-10'}`}
                  >
                    <div
                      style={{ backgroundColor: pal.body }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-950 flex items-center justify-center font-display font-extrabold text-white shadow-[0_3px_0_#1E293B] ${
                        isTurn
                          ? 'w-7 h-7 sm:w-8 sm:h-8 text-xs ring-2 ring-amber-300'
                          : 'w-5 h-5 sm:w-7 sm:h-7 text-[10px] sm:text-xs'
                      }`}
                    >
                      {p.name.slice(0, 1).toUpperCase()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Control Dock: Bottom Thumb Zone on Mobile / Right Side Panel on Desktop */}
        <div className="w-full max-w-[520px] lg:w-[340px] flex flex-col gap-2 sm:gap-3 shrink-0 min-w-0 lg:max-h-full lg:overflow-y-auto lg:overscroll-contain">
          {/* Live Narration Banner */}
          <div
            data-testid="snakes-event-feed"
            className="arcade-panel rounded-2xl px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-slate-900 leading-snug"
          >
            {board.lastEventText}
          </div>

          {/* Primary Dice + Roll CTA */}
          <div className="arcade-panel rounded-2xl p-3 sm:p-4 flex items-center gap-3">
            <DiceFaceSvg value={displayDice} rolling={rollingAnim} />
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-bold text-slate-500 truncate">
                {board.finished
                  ? 'Permainan Selesai'
                  : activePlayer
                  ? `Giliran ${activePlayer.name} (Petak ${activePlayer.tile})`
                  : 'Menunggu'}
              </div>
              <button
                type="button"
                data-testid="roll-dice-btn"
                disabled={!canControlActiveTurn || Boolean(board.pendingCard) || rollingAnim}
                onClick={handleRoll}
                className="arcade-btn mt-1 w-full min-h-[48px] px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white font-display text-base sm:text-lg font-extrabold flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Dices className="w-5 h-5" />
                {canControlActiveTurn
                  ? 'Kocok Dadu!'
                  : activePlayer?.isBot
                  ? `${activePlayer.name} Mengocok...`
                  : `Giliran ${activePlayer?.name ?? '...'}`}
              </button>
            </div>
          </div>

          {/* 1–8 Players Progress Strip (Horizontal scroll on mobile, vertical list on desktop) */}
          <div className="arcade-panel rounded-2xl p-2.5 sm:p-3.5">
            <div className="flex items-center justify-between mb-1.5 sm:mb-2">
              <span className="text-xs font-extrabold text-slate-800">
                Posisi Pemain ({board.players.length}/8)
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Target Petak 49</span>
            </div>
            <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto lg:max-h-[240px] pb-0.5">
              {rankedPlayers.map((p, idx) => {
                const pal = PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length];
                const isTurn = activePlayer?.id === p.id && !board.finished;
                const pct = Math.round((p.tile / 49) * 100);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border-2 shrink-0 lg:shrink ${
                      isTurn ? 'bg-amber-100 border-slate-900' : 'bg-white border-slate-200'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-full border-2 border-slate-900 shrink-0 flex items-center justify-center text-white font-display text-xs font-extrabold"
                      style={{ backgroundColor: pal.body }}
                    >
                      {idx === 0 ? <Crown className="w-3.5 h-3.5" /> : p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-[84px] lg:flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900">
                        <span className="truncate max-w-[82px] lg:max-w-[120px]">{p.name}</span>
                        <span className="font-mono-code tabular-nums text-orange-700">P.{p.tile}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: pal.body }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive TRUTH or DARE Card Modal */}
      {board.pendingCard && (
        <div
          className="fixed inset-0 z-40 h-[100dvh] flex items-center justify-center bg-slate-950/65 p-3 sm:p-4 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tod-card-title"
        >
          <div className="arcade-panel w-full max-w-md rounded-3xl overflow-hidden my-auto max-h-[90dvh] flex flex-col">
            {/* Colored Card Header */}
            <div
              className={`px-5 py-4 border-b-2 border-slate-900 flex items-center justify-between ${
                board.pendingCard.mode === 'truth'
                  ? 'bg-sky-500 text-white'
                  : board.pendingCard.mode === 'dare'
                  ? 'bg-rose-500 text-white'
                  : 'bg-violet-600 text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {board.pendingCard.mode === 'truth' ? (
                  <Sparkles className="w-6 h-6" />
                ) : board.pendingCard.mode === 'dare' ? (
                  <Flame className="w-6 h-6" />
                ) : (
                  <Crown className="w-6 h-6" />
                )}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                    Petak #{board.pendingCard.tile} · {board.pendingCard.playerName}
                  </div>
                  <h2 id="tod-card-title" className="font-display text-2xl font-extrabold leading-tight">
                    {board.pendingCard.mode === 'truth'
                      ? 'KARTU TRUTH (JUJUR)'
                      : board.pendingCard.mode === 'dare'
                      ? 'KARTU DARE (TANTANGAN)'
                      : 'BEBAS PILIH: TRUTH / DARE'}
                  </h2>
                </div>
              </div>
            </div>

            {/* Card Body */}
            <div className="p-5 sm:p-6 overflow-y-auto">
              <p className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-relaxed text-center">
                “{board.pendingCard.promptText}”
              </p>

              {board.pendingCard.mode === 'choice' ? (
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!canResolveCard}
                    onClick={() => handleChooseCard('truth')}
                    className="arcade-btn min-h-[54px] px-4 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-display text-base font-extrabold flex flex-col items-center justify-center"
                  >
                    <span>Pilih TRUTH</span>
                    <span className="text-[11px] font-semibold opacity-90">Bonus +1 Petak</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canResolveCard}
                    onClick={() => handleChooseCard('dare')}
                    className="arcade-btn min-h-[54px] px-4 py-3 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-display text-base font-extrabold flex flex-col items-center justify-center"
                  >
                    <span>Pilih DARE</span>
                    <span className="text-[11px] font-semibold opacity-90">Bonus +2 Petak</span>
                  </button>
                </div>
              ) : (
                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    disabled={!canResolveCard}
                    onClick={() => handleResolveCard(true)}
                    className="arcade-btn w-full min-h-[52px] px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-display text-base font-extrabold flex items-center justify-center gap-2"
                  >
                    <Check className="w-5 h-5" />
                    Selesai! (+{board.pendingCard.rewardSteps} Petak Bonus)
                  </button>
                  <button
                    type="button"
                    disabled={!canResolveCard}
                    onClick={() => handleResolveCard(false)}
                    className="arcade-btn w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-bold text-sm"
                  >
                    Lewati (Mundur -{board.pendingCard.penaltySteps} Petak)
                  </button>
                  {!canResolveCard && (
                    <p className="text-xs font-semibold text-slate-500 text-center pt-1">
                      Menunggu {board.pendingCard.playerName} atau Host mengonfirmasi tantangan...
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Legend / Info Petak Spesial Modal */}
      {legendOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="snakes-legend-title"
        >
          <div className="arcade-panel w-full max-w-md rounded-3xl p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-slate-200">
              <h2 id="snakes-legend-title" className="font-display text-xl font-extrabold text-slate-900">
                Petak Spesial Ular Tangga
              </h2>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                aria-label="Tutup panduan petak"
                className="arcade-btn w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs sm:text-sm font-medium text-slate-800">
              <div className="flex items-center gap-2.5"><span className="w-3 h-3 rounded-full bg-sky-400 border border-slate-900 shrink-0" /><strong>TRUTH:</strong> Jawab jujur (+1 petak) atau lewati (-2 petak).</div>
              <div className="flex items-center gap-2.5"><span className="w-3 h-3 rounded-full bg-rose-400 border border-slate-900 shrink-0" /><strong>DARE:</strong> Lakukan tantangan seru (+2 petak) atau lewati (-2 petak).</div>
              <div className="flex items-center gap-2.5"><span className="w-3 h-3 rounded-full bg-violet-400 border border-slate-900 shrink-0" /><strong>T / D:</strong> Bebas memilih kartu Truth atau Dare.</div>
              <div className="flex items-center gap-2.5"><span className="w-3 h-3 rounded-full bg-amber-400 border border-slate-900 shrink-0" /><strong>ANGIN +3:</strong> Dorongan angin langsung maju 3 petak!</div>
              <div className="flex items-center gap-2.5"><span className="w-3 h-3 rounded-full bg-emerald-400 border border-slate-900 shrink-0" /><strong>+DADU:</strong> Bonus lempar dadu 1 kali lagi.</div>
              <div className="flex items-center gap-2.5"><span className="w-3 h-3 rounded-full bg-teal-400 border border-slate-900 shrink-0" /><strong>TUKAR:</strong> Bertukar posisi dengan pemain terdepan!</div>
            </div>
          </div>
        </div>
      )}

      {/* Local 1–8 Players Setup Modal (Pass & Play or Solo + Bots) */}
      {mode === 'solo' && rosterOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="local-roster-title"
        >
          <div className="arcade-panel w-full max-w-md rounded-3xl p-5 my-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-slate-200">
              <div>
                <h2 id="local-roster-title" className="font-display text-xl font-extrabold text-slate-900">
                  Atur 1–8 Pemain (1 HP)
                </h2>
                <p className="text-xs text-slate-600">Main sendiri, lawan Bot, atau bergantian 1–8 orang!</p>
              </div>
              <button
                type="button"
                onClick={() => setRosterOpen(false)}
                aria-label="Tutup pengaturan pemain"
                className="arcade-btn w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 space-y-2 max-h-[44vh] overflow-y-auto pr-1">
              {localRoster.map((m, idx) => {
                const pal = PLAYER_COLORS[m.colorIndex % PLAYER_COLORS.length];
                return (
                  <div key={m.id} className="flex items-center gap-2 p-2 rounded-xl bg-white border-2 border-slate-300">
                    <span
                      className="w-7 h-7 rounded-full border-2 border-slate-900 shrink-0"
                      style={{ backgroundColor: pal.body }}
                    />
                    <input
                      type="text"
                      maxLength={14}
                      value={m.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLocalRoster((prev) => prev.map((x) => (x.id === m.id ? { ...x, name: val } : x)));
                      }}
                      className="flex-1 min-w-0 text-sm font-bold text-slate-900 bg-transparent focus:outline-none"
                    />
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLocalRoster((prev) =>
                            prev.map((x) => (x.id === m.id ? { ...x, isBot: !x.isBot } : x)),
                          )
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-extrabold border ${
                          m.isBot
                            ? 'bg-sky-100 border-sky-700 text-sky-900'
                            : 'bg-amber-100 border-amber-700 text-amber-900'
                        }`}
                      >
                        {m.isBot ? 'BOT' : 'MANUSIA'}
                      </button>
                    )}
                    {localRoster.length > 1 && idx > 0 && (
                      <button
                        type="button"
                        aria-label={`Hapus ${m.name}`}
                        onClick={() => setLocalRoster((prev) => prev.filter((x) => x.id !== m.id))}
                        className="w-8 h-8 rounded-lg hover:bg-rose-100 text-rose-600 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {localRoster.length < 8 && (
              <button
                type="button"
                onClick={() =>
                  setLocalRoster((prev) => [
                    ...prev,
                    {
                      id: `local_${Date.now()}_${prev.length}`,
                      name: `Pemain ${prev.length + 1}`,
                      colorIndex: prev.length % 8,
                      isBot: false,
                    },
                  ])
                }
                className="arcade-btn mt-3 w-full min-h-[42px] rounded-xl bg-sky-100 hover:bg-sky-200 text-slate-900 text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Tambah Pemain ({localRoster.length}/8)
              </button>
            )}

            <button
              type="button"
              onClick={() => handleRestartLocal(localRoster)}
              className="arcade-btn mt-3 w-full min-h-[48px] rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-base font-extrabold"
            >
              Mulai Papan Baru ({localRoster.length} Pemain)
            </button>
          </div>
        </div>
      )}

      {/* Local Victory Modal */}
      {mode === 'solo' && board.finished && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="snakes-win-title"
        >
          <div className="arcade-panel w-full max-w-md rounded-3xl p-6 text-center">
            <Trophy className="w-12 h-12 text-amber-500 mx-auto" />
            <h2 id="snakes-win-title" className="mt-2 font-display text-3xl font-extrabold text-slate-900">
              {rankedPlayers[0]?.name} Menang!
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-600">{board.lastEventText}</p>

            <div className="mt-4 space-y-2 text-left max-h-[34vh] overflow-y-auto">
              {rankedPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-amber-50 border-2 border-slate-800 text-sm font-bold"
                >
                  <span>
                    #{idx + 1} {p.name}
                  </span>
                  <span className="font-mono-code tabular-nums text-orange-700">
                    Petak {p.tile} · {p.score} Poin
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleRestartLocal(localRoster)}
                className="arcade-btn w-full min-h-[48px] rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display font-extrabold flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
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

      {/* Multiplayer Party Cup Round Summary Modal */}
      {mode === 'multiplayer' && roundStandings && (room?.phase === 'round_over' || room?.phase === 'match_over') && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="arcade-panel w-full max-w-lg rounded-3xl p-5 sm:p-6 my-auto">
            <div className="text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-orange-600">
                <Trophy className="w-4 h-4" />
                {isFinalMatch ? 'Podium Akhir Pesta Lobi' : `Hasil Ronde ${room.currentRound} / ${room.settings.totalRounds}`}
              </div>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                {roundStandings[0]?.name} Juara Ular Tangga!
              </h2>
            </div>

            <div className="mt-4 space-y-2 max-h-[40vh] overflow-y-auto">
              {roundStandings.map((st) => {
                const pal = PLAYER_COLORS[st.colorIndex % PLAYER_COLORS.length];
                return (
                  <div
                    key={st.playerId}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border-2 ${
                      st.rank === 1 ? 'bg-amber-100 border-slate-900' : 'bg-white border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-code text-sm font-bold text-slate-600 w-5">#{st.rank}</span>
                      <span
                        className="w-8 h-8 rounded-full border-2 border-slate-900 shrink-0 flex items-center justify-center text-white font-display font-extrabold text-xs"
                        style={{ backgroundColor: pal.body }}
                      >
                        {st.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">{st.name}</div>
                        <div className="text-xs text-slate-600 tabular-nums">
                          Skor {st.score} · +{st.cupPointsAwarded} Poin Cup
                        </div>
                      </div>
                    </div>
                    <div className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                      {st.totalCupPoints}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5">
              {isHost ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={isFinalMatch ? onStartMatch : onNextRound}
                    className="arcade-btn w-full min-h-[50px] rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-lg font-extrabold flex items-center justify-center gap-2"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    {isFinalMatch ? 'Main Set Baru' : `Lanjut Ronde ${room.currentRound + 1}`}
                  </button>
                  <button
                    type="button"
                    onClick={onReturnLobby}
                    className="arcade-btn w-full min-h-[44px] rounded-xl bg-amber-100 hover:bg-amber-200 text-slate-900 font-bold text-sm"
                  >
                    Kembali ke Ruang Lobi
                  </button>
                </div>
              ) : (
                <p className="text-center text-sm font-semibold text-slate-600">
                  Menunggu Host melanjutkan ronde...
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
