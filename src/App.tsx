import { useCallback, useEffect, useState } from 'react';
import { Gamepad2, Play, Users, X } from 'lucide-react';
import {
  GAME_CATALOG,
  type AppScreenState,
  type GameId,
  type SpeedPreset,
} from './shared/protocol';
import { parseRoomCodeFromInput } from './game/rules';
import { useLobbySocket } from './network/useLobbySocket';
import { GameArena } from './components/GameArena';
import { LobbyView } from './components/LobbyView';
import { QrScannerModal } from './components/QrScannerModal';
import { SnakesBoardGame } from './components/SnakesBoardGame';
import { GameEmblemIcon, TitleEmblem } from './components/TitleEmblem';

const SOLO_SELF_ID = 'solo_local';

function readInitialQuery() {
  if (typeof window === 'undefined') return { autostart: false, roomCode: '', gameParam: '' };
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const rawRoom = params.get('room') || '';
  const roomCode = parseRoomCodeFromInput(rawRoom) || '';
  const gameParam = params.get('game') || '';
  return { autostart, roomCode, gameParam };
}

export default function App() {
  const initialQuery = readInitialQuery();

  const [screen, setScreen] = useState<AppScreenState>(() => {
    if (initialQuery.autostart) return 'playing';
    if (initialQuery.roomCode) return 'lobby';
    return 'title';
  });

  const [playMode, setPlayMode] = useState<'title' | 'solo' | 'multiplayer'>(() =>
    initialQuery.autostart ? 'solo' : 'title',
  );
  const [selectedGame, setSelectedGame] = useState<GameId>(() => {
    if (['flappy', 'snakes', 'hopper', 'sprint', 'stars'].includes(initialQuery.gameParam)) {
      return initialQuery.gameParam as GameId;
    }
    return 'flappy';
  });
  const [soloSpeed, setSoloSpeed] = useState<SpeedPreset>('standar');
  const [soloRunKey, setSoloRunKey] = useState(1);

  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('laga_lobi_name') || 'Pemain 1';
    } catch {
      return 'Pemain 1';
    }
  });
  const [colorIndex, setColorIndex] = useState<number>(0);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [prefilledJoinCode, setPrefilledJoinCode] = useState(initialQuery.roomCode);

  const socketEnabled = screen === 'lobby' || playMode === 'multiplayer';
  const lobby = useLobbySocket(socketEnabled);

  // Persist nickname for convenience across phone refreshes
  const handleNameChange = useCallback((next: string) => {
    setPlayerName(next);
    try {
      localStorage.setItem('laga_lobi_name', next);
    } catch {
      // ignore
    }
  }, []);

  // Sync authoritative multiplayer room phase into AppScreenState
  useEffect(() => {
    if (!lobby.room) return;
    setPlayMode('multiplayer');
    setSelectedGame(lobby.room.settings.gameId);

    if (lobby.room.phase === 'waiting') {
      setScreen('lobby');
    } else if (lobby.room.phase === 'countdown' || lobby.room.phase === 'playing') {
      setScreen('playing');
    } else if (lobby.room.phase === 'round_over' || lobby.room.phase === 'match_over') {
      setScreen('gameover');
    }
  }, [lobby.room]);

  // Mirror screen state to document.body.dataset.state for deterministic accessibility & automation
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  const startSoloGame = useCallback(
    (overrideGame?: GameId) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if (overrideGame) setSelectedGame(overrideGame);
      setPickerOpen(false);
      setPlayMode('solo');
      setSoloRunKey((k) => k + 1);
      setScreen('playing');
    },
    [],
  );

  // Title-to-Start handshake: Enter or Space starts immediately from 'title'
  useEffect(() => {
    if (screen !== 'title' || pickerOpen || scannerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startSoloGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, pickerOpen, scannerOpen, startSoloGame]);

  // Quick restart on Solo Game Over via Enter/Space after a brief guard (arcade games)
  useEffect(() => {
    if (screen !== 'gameover' || playMode !== 'solo' || selectedGame === 'snakes' || pickerOpen || scannerOpen) return;
    const openedAt = performance.now();
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.code === 'Enter' || e.code === 'Space') && performance.now() - openedAt > 350) {
        e.preventDefault();
        startSoloGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, playMode, selectedGame, pickerOpen, scannerOpen, startSoloGame]);

  const handleOpenLobby = useCallback(() => {
    setPickerOpen(false);
    setScreen('lobby');
  }, []);

  const handleLeaveLobbyToTitle = useCallback(() => {
    lobby.leaveRoom();
    setPlayMode('title');
    setScreen('title');
  }, [lobby]);

  const handleDetectedQrCode = useCallback(
    (code: string) => {
      setScannerOpen(false);
      setPrefilledJoinCode(code);
      setScreen('lobby');
      const cleanName = playerName.trim() || 'Pemain';
      lobby.joinRoom(code, cleanName, colorIndex);
    },
    [playerName, colorIndex, lobby],
  );

  const effectiveGameId: GameId =
    playMode === 'multiplayer' && lobby.room ? lobby.room.settings.gameId : selectedGame;
  const activeGameMeta = GAME_CATALOG.find((g) => g.id === effectiveGameId) || GAME_CATALOG[0];
  const isPlayingSnakes =
    effectiveGameId === 'snakes' && (screen === 'playing' || screen === 'gameover') && playMode !== 'title';

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden">
      {/* Full-Viewport Live Canvas Stage for Title + 4 Real-Time Arcade Games */}
      {!isPlayingSnakes && (
        <GameArena
          screenState={screen}
          modalCovered={pickerOpen || scannerOpen}
          mode={screen === 'title' || screen === 'lobby' ? 'title' : playMode}
          gameId={effectiveGameId === 'snakes' ? 'flappy' : effectiveGameId}
          speed={playMode === 'multiplayer' && lobby.room ? lobby.room.settings.speed : soloSpeed}
          playerName={playerName}
          colorIndex={colorIndex}
          selfId={playMode === 'multiplayer' && lobby.playerId ? lobby.playerId : SOLO_SELF_ID}
          room={lobby.room}
          worldRef={lobby.worldRef}
          roundStandings={lobby.roundStandings}
          isFinalMatch={lobby.isFinalMatch}
          soloRunKey={soloRunKey}
          onSetOnGameEvent={lobby.setOnGameEvent}
          onSendNetInput={lobby.sendInput}
          onTogglePause={() => setScreen((s) => (s === 'playing' ? 'paused' : s === 'paused' ? 'playing' : s))}
          onSoloGameOver={() => setScreen('gameover')}
          onRestartSolo={() => startSoloGame()}
          onOpenGamePicker={() => setPickerOpen(true)}
          onBackToTitle={handleLeaveLobbyToTitle}
          onNextRound={lobby.nextRound}
          onStartMatch={lobby.startMatch}
          onReturnLobby={lobby.returnLobby}
        />
      )}

      {/* Dedicated 49-Tile Ular Tangga Truth or Dare Board Game (1–8 Players Local & Online) */}
      {isPlayingSnakes && (
        <SnakesBoardGame
          mode={playMode === 'multiplayer' ? 'multiplayer' : 'solo'}
          selfId={playMode === 'multiplayer' && lobby.playerId ? lobby.playerId : SOLO_SELF_ID}
          playerName={playerName}
          colorIndex={colorIndex}
          room={lobby.room}
          netBoard={lobby.snakesBoard}
          roundStandings={lobby.roundStandings}
          isFinalMatch={lobby.isFinalMatch}
          onSendNetInput={lobby.sendInput}
          onOpenGamePicker={() => setPickerOpen(true)}
          onBackToTitle={handleLeaveLobbyToTitle}
          onNextRound={lobby.nextRound}
          onStartMatch={lobby.startMatch}
          onReturnLobby={lobby.returnLobby}
        />
      )}

      {/* Title Screen Overlay (Asymmetric Left-Third Negative Space Composition, Mobile-First Polished) */}
      {screen === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-10 h-[100dvh] flex flex-col justify-between p-4 sm:p-10 md:p-12 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="my-auto max-w-lg pointer-events-auto flex flex-col items-start">
            <TitleEmblem />

            <p className="mt-3.5 max-w-md text-xs sm:text-base font-bold text-slate-900 bg-[#FFFBF0]/95 border-2 border-slate-900 rounded-2xl px-3.5 sm:px-4 py-2 sm:py-2.5 shadow-[0_4px_0_#1E293B]">
              Main Flappy Lomba, Ular Tangga Truth or Dare, &amp; 3 game lainnya — 1–8 pemain di berbagai HP lewat Lobi &amp; Scan QR.
            </p>

            {/* Focused Primary & Secondary Menu Actions (<= 3 actions) */}
            <div className="mt-4 sm:mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
              <button
                type="button"
                data-start="true"
                onClick={() => startSoloGame()}
                className="arcade-btn min-h-[52px] px-6 sm:px-7 py-3 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-base sm:text-lg font-extrabold flex items-center justify-center gap-2.5 whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-current shrink-0" />
                Mulai Main ({activeGameMeta.title})
              </button>

              <button
                type="button"
                onClick={handleOpenLobby}
                className="arcade-btn min-h-[52px] px-5 sm:px-6 py-3 rounded-2xl bg-[#FFFBF0] hover:bg-amber-100 text-slate-900 font-display text-base font-extrabold flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Users className="w-5 h-5 text-sky-600 shrink-0" />
                Ruang Lobi (1–8 Orang)
              </button>
            </div>

            <div className="mt-2.5 sm:mt-3 flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="arcade-btn min-h-[46px] px-5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-slate-900 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap flex-1 sm:flex-initial"
              >
                <Gamepad2 className="w-4 h-4 text-orange-600 shrink-0" />
                Pilih 5 Game (Ular Tangga ToD!)
              </button>
            </div>
          </div>

          {/* Flat Single-Line Control Hint in Bottom Safe Margin */}
          <div className="text-[11px] sm:text-sm font-bold text-amber-50 hud-stroke-sm">
            Spasi / Tap: Terbang &amp; Dadu · WASD / Panah: Gerak · P / Esc: Jeda
          </div>
        </div>
      )}

      {/* Custom Lobby Hub & Waiting Room */}
      {screen === 'lobby' && (
        <LobbyView
          connected={lobby.connected}
          playerId={lobby.playerId}
          room={lobby.room}
          error={lobby.error}
          initialJoinCode={prefilledJoinCode}
          playerName={playerName}
          colorIndex={colorIndex}
          onChangeName={handleNameChange}
          onChangeColor={setColorIndex}
          onCreateRoom={lobby.createRoom}
          onJoinRoom={lobby.joinRoom}
          onLeaveRoom={lobby.leaveRoom}
          onUpdateProfile={lobby.updateProfile}
          onSetReady={lobby.setReady}
          onUpdateSettings={lobby.updateSettings}
          onKickPlayer={lobby.kickPlayer}
          onStartMatch={lobby.startMatch}
          onOpenScanner={() => setScannerOpen(true)}
          onBackToTitle={handleLeaveLobbyToTitle}
          onClearError={lobby.clearError}
        />
      )}

      {/* Solo / Quick-Launch 5-Game Selector Modal with Illustrated Artwork Cards */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-40 h-[100dvh] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="game-picker-title"
        >
          <div className="arcade-panel w-full max-w-4xl rounded-3xl p-4 sm:p-6 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 pb-3 border-b-2 border-slate-200">
              <div>
                <h2 id="game-picker-title" className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
                  Pilih Mode Permainan (5 Game)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Semua 5 game mendukung 1–8 pemain — langsung main di HP ini atau bareng lintas HP di Ruang Lobi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Tutup pilihan game"
                className="arcade-btn w-10 h-10 rounded-xl bg-amber-100 hover:bg-amber-200 flex items-center justify-center text-slate-900 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {GAME_CATALOG.map((g) => {
                const isSelected = selectedGame === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => startSoloGame(g.id)}
                    className={`group text-left rounded-2xl border-2 overflow-hidden transition-transform active:scale-[0.99] flex flex-col ${
                      isSelected
                        ? 'bg-amber-50 border-slate-900 shadow-[0_4px_0_#1E293B]'
                        : 'bg-white border-slate-300 hover:border-slate-900'
                    }`}
                  >
                    {/* Illustrated 16:10 Cover Art Banner with Zero-Broken-Image Fallback */}
                    <div
                      className="relative w-full aspect-[16/10] overflow-hidden border-b-2 border-slate-900 flex items-center justify-center"
                      style={{ backgroundColor: `${g.accentColor}22` }}
                    >
                      <GameEmblemIcon gameId={g.id} className="w-12 h-12 opacity-40 absolute" />
                      <img
                        src={g.coverImage}
                        alt={`Ilustrasi game ${g.title}`}
                        referrerPolicy="no-referrer"
                        className="relative z-10 w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-base font-extrabold text-slate-900">{g.title}</span>
                          <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">{g.durationHint}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-700 leading-snug line-clamp-2">{g.tagline}</p>
                      </div>
                      <div className="text-[11px] font-bold text-orange-700">{g.controlsMobile}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t-2 border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Tempo Arcade:</span>
                <div className="flex items-center gap-1 p-1 bg-amber-100 rounded-xl border-2 border-slate-800">
                  {(['santai', 'standar', 'cepat'] as SpeedPreset[]).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSoloSpeed(sp)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold capitalize ${
                        soloSpeed === sp ? 'bg-slate-900 text-amber-50' : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenLobby}
                className="arcade-btn min-h-[44px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Users className="w-4 h-4" />
                Buat Lobi 1–8 Orang (QR)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real Camera + Image Upload + Manual QR Scanner Modal */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetectedCode={handleDetectedQrCode}
      />
    </main>
  );
}
