import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  QrCode,
  ScanLine,
  Settings2,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import {
  GAME_CATALOG,
  PLAYER_COLORS,
  type GameId,
  type RoomSettings,
  type RoomSnapshot,
  type SpeedPreset,
} from '../shared/protocol';
import { parseRoomCodeFromInput } from '../game/rules';
import { GameEmblemIcon } from './TitleEmblem';

const ROOM_CAPACITIES = PLAYER_COLORS.map((_, index) => index + 1);

interface LobbyViewProps {
  connected: boolean;
  playerId: string | null;
  room: RoomSnapshot | null;
  error: string | null;
  initialJoinCode: string;
  initialGame?: GameId;
  playerName: string;
  colorIndex: number;
  onChangeName: (name: string) => void;
  onChangeColor: (idx: number) => void;
  onCreateRoom: (name: string, colorIndex: number, settings: Partial<RoomSettings>) => void;
  onJoinRoom: (code: string, name: string, colorIndex: number) => void;
  onLeaveRoom: () => void;
  onUpdateProfile: (name: string, colorIndex: number) => void;
  onSetReady: (ready: boolean) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onKickPlayer: (targetId: string) => void;
  onStartMatch: () => void;
  onOpenScanner: () => void;
  onBackToTitle: () => void;
  onClearError: () => void;
}

export function LobbyView({
  connected,
  playerId,
  room,
  error,
  initialJoinCode,
  initialGame = 'flappy',
  playerName,
  colorIndex,
  onChangeName,
  onChangeColor,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateProfile,
  onSetReady,
  onUpdateSettings,
  onKickPlayer,
  onStartMatch,
  onOpenScanner,
  onBackToTitle,
  onClearError,
}: LobbyViewProps) {
  const [hubTab, setHubTab] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create');
  const [joinCodeInput, setJoinCodeInput] = useState(initialJoinCode);
  const [localError, setLocalError] = useState<string | null>(null);

  // Create-room draft settings
  const [roomNameDraft, setRoomNameDraft] = useState('');
  const [gameDraft, setGameDraft] = useState<GameId>(initialGame);
  const [maxPlayersDraft, setMaxPlayersDraft] = useState<number>(8);
  const [speedDraft, setSpeedDraft] = useState<SpeedPreset>('standar');
  const [roundsDraft, setRoundsDraft] = useState<number>(3);

  // Active room QR code & copy feedback
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCodeInput(initialJoinCode);
      setHubTab('join');
    }
  }, [initialJoinCode]);

  const inviteUrl = room ? `${window.location.origin}/?room=${room.code}` : '';

  useEffect(() => {
    if (!room || !inviteUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#1E293B', light: '#FFFBF0' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [room, inviteUrl]);

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy via textarea
      const ta = document.createElement('textarea');
      ta.value = inviteUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const cleanName = playerName.trim();
    if (!cleanName) {
      setLocalError('Isi nama panggilan terlebih dahulu.');
      return;
    }
    setLocalError(null);
    onCreateRoom(cleanName, colorIndex, {
      roomName: roomNameDraft.trim() || `Lobi ${cleanName}`,
      gameId: gameDraft,
      maxPlayers: maxPlayersDraft,
      speed: speedDraft,
      totalRounds: roundsDraft,
    });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const cleanName = playerName.trim();
    if (!cleanName) {
      setLocalError('Isi nama panggilan terlebih dahulu.');
      return;
    }
    const parsed = parseRoomCodeFromInput(joinCodeInput);
    if (!parsed) {
      setLocalError('Masukkan kode ruang yang valid (4–8 huruf/angka).');
      return;
    }
    setLocalError(null);
    onJoinRoom(parsed, cleanName, colorIndex);
  };

  const displayError = localError || error;

  // -------------------------------------------------------------------------
  // ACTIVE WAITING ROOM VIEW (1–8 PLAYERS)
  // -------------------------------------------------------------------------
  if (room) {
    const me = room.players.find((p) => p.id === playerId) || null;
    const isHost = Boolean(me?.isHost);
    const activeGame = GAME_CATALOG.find((g) => g.id === room.settings.gameId) || GAME_CATALOG[0];
    const emptySlots = Math.max(0, room.settings.maxPlayers - room.players.length);

    return (
      <div className="lobby-shell fixed inset-0 z-20 flex w-full items-center justify-center">
        <div data-testid="waiting-room" className="lobby-panel arcade-panel w-full min-w-0 max-w-5xl rounded-3xl p-3 sm:p-6">
          {/* Room Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-slate-200">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-600">
                <span>Ruang Lobi Daring</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{room.players.length}/{room.settings.maxPlayers} Pemain</span>
                <span aria-hidden="true">·</span>
                <span>{room.settings.totalRounds} Ronde</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 [overflow-wrap:anywhere]">
                {room.settings.roomName}
              </h1>
            </div>

            <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2">
              <div className="px-2 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-amber-100 border-2 border-slate-800 flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">KODE</span>
                <span
                  data-testid="room-code-display"
                  className="font-mono-code text-sm sm:text-xl font-bold tracking-wide text-slate-900"
                >
                  {room.code}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="arcade-btn min-h-[44px] shrink-0 px-2.5 sm:px-3.5 py-2 rounded-xl bg-white hover:bg-amber-50 text-slate-900 text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Tersalin!' : 'Salin Tautan'}
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                aria-label="Keluar dari ruang lobi"
                className="arcade-btn min-h-[44px] min-w-[44px] justify-center px-2.5 sm:px-3 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>

          {displayError && (
            <div className="mt-3 px-4 py-2.5 rounded-xl bg-rose-100 border-2 border-rose-700 text-rose-900 text-sm font-semibold">
              {displayError}
            </div>
          )}

          {/* Main 2-Column Room Grid */}
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left 7 cols: QR Invite Card + 1–8 Players Grid */}
            <div className="min-w-0 lg:col-span-7 space-y-4 sm:space-y-5">
              {/* QR Invite Banner */}
              <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 sm:gap-4 p-2.5 sm:p-4 rounded-2xl bg-sky-50 border-2 border-slate-800">
                <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-xl bg-[#FFFBF0] border-2 border-slate-800 p-1.5 flex items-center justify-center shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Kode QR ruang ${room.code}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  ) : (
                    <QrCode className="w-12 h-12 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0 text-left">
                  <h2 className="font-display text-base sm:text-lg font-extrabold leading-tight text-slate-900">
                    Undang lewat QR
                  </h2>
                  <p className="mt-1 text-sm text-slate-700 leading-snug">
                    Teman bisa memindai kode ini dengan kamera HP.
                  </p>
                  <p className="mt-2 hidden sm:block select-text font-mono-code text-xs text-slate-600 [overflow-wrap:anywhere]">{inviteUrl}</p>
                </div>
              </div>

              {/* 1–8 Player Slots */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 mb-2.5">
                  <h2 className="font-display text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-orange-600" />
                    Daftar Pemain ({room.players.length}/{room.settings.maxPlayers})
                  </h2>
                  <span className="text-xs font-semibold text-slate-600">{emptySlots > 0 ? `${emptySlots} slot tersedia` : 'Ruang penuh'}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="lobby-player-list">
                  {room.players.map((p) => {
                    const pal = PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length];
                    const isMe = p.id === playerId;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border-2 ${
                          isMe ? 'bg-amber-50 border-slate-900' : 'bg-white border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-9 h-9 rounded-full border-2 border-slate-900 shrink-0 flex items-center justify-center font-display font-extrabold text-white text-sm"
                            style={{ backgroundColor: pal.body }}
                            aria-hidden="true"
                          >
                            {p.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-sm text-slate-900 truncate">{p.name}</span>
                              {isMe && <span className="text-xs font-semibold text-orange-600">(Kamu)</span>}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-slate-600">
                              {p.isHost ? (
                                <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                                  <Crown className="w-3 h-3" /> Host
                                </span>
                              ) : (
                                <span className={p.ready ? 'font-bold text-emerald-700' : 'text-slate-500'}>
                                  {p.ready ? 'Siap Main' : 'Belum Siap'}
                                </span>
                              )}
                              {p.cupPoints > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums font-bold text-slate-700">{p.cupPoints} Poin</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {isHost && !p.isHost && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(p.id)}
                            aria-label={`Keluarkan ${p.name}`}
                            className="w-11 h-11 rounded-lg border-2 border-slate-300 hover:border-rose-600 hover:bg-rose-50 text-slate-500 hover:text-rose-700 flex items-center justify-center shrink-0"
                          >
                            <UserX className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {Array.from({ length: emptySlots }).map((_, idx) => (
                    <div
                      key={`empty-${idx}`}
                      className="hidden sm:flex items-center gap-2.5 p-3 rounded-xl border-2 border-dashed border-slate-300 text-slate-400"
                    >
                      <span className="w-9 h-9 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center shrink-0">
                        <UserPlus className="w-4 h-4" />
                      </span>
                      <span className="text-xs font-semibold">Slot kosong #{room.players.length + idx + 1}</span>
                    </div>
                  ))}
                </div>

                {/* Quick color swap bar for self */}
                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-600 mr-1">Warna Karakter:</span>
                  {PLAYER_COLORS.map((c) => {
                    const selected = (me?.colorIndex ?? colorIndex) === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onChangeColor(c.id);
                          onUpdateProfile(me?.name || playerName || 'Pemain', c.id);
                        }}
                        aria-label={`Pilih warna ${c.name}`}
                        className={`w-8 h-8 rounded-full border-2 transition-transform ${
                          selected ? 'border-slate-950 scale-110 ring-2 ring-orange-400' : 'border-slate-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.body }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 5 cols: Game & Room Settings + Start/Ready CTA */}
            <div className="min-w-0 lg:col-span-5 space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50/70 border-2 border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-orange-600" />
                    Pengaturan Permainan
                  </h2>
                  <span className="text-xs font-semibold text-slate-500">
                    {isHost ? 'Atur sebagai Host' : 'Diatur oleh Host'}
                  </span>
                </div>

                {/* Game selector (5 games with illustrated artwork thumbnails) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {GAME_CATALOG.map((g) => {
                    const active = room.settings.gameId === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ gameId: g.id })}
                        className={`text-left p-2 rounded-xl border-2 transition-colors flex items-center gap-2.5 ${
                          active
                            ? 'bg-white border-slate-900 shadow-[0_3px_0_#1E293B]'
                            : 'bg-white/70 border-slate-300 hover:border-slate-500'
                        } ${!isHost ? 'cursor-default' : ''}`}
                      >
                        <div className="w-14 h-11 rounded-lg overflow-hidden border border-slate-800 bg-sky-100 shrink-0 relative flex items-center justify-center">
                          <img
                            src={g.coverImage}
                            alt={g.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-sm font-extrabold text-slate-900 truncate">{g.title}</div>
                          <div className="text-[11px] font-semibold text-slate-500 truncate">{g.shortTag}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">{activeGame.tagline}</p>

                {/* Speed & Rounds & Max Players controls */}
                <div className="space-y-3 pt-2 border-t border-slate-300">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Kecepatan</span>
                    <div className="flex min-w-0 flex-1 basis-44 items-stretch gap-1 p-1 bg-white rounded-xl border-2 border-slate-800">
                      {(['santai', 'standar', 'cepat'] as SpeedPreset[]).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ speed: sp })}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold capitalize whitespace-nowrap ${
                            room.settings.speed === sp
                              ? 'bg-slate-900 text-amber-50'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {sp}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Jumlah Ronde</span>
                    <div className="flex min-w-0 flex-1 basis-44 items-stretch gap-1 p-1 bg-white rounded-xl border-2 border-slate-800">
                      {[1, 3, 5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ totalRounds: r })}
                          className={`flex-1 min-w-0 min-h-[44px] px-1 py-1 rounded-lg text-xs font-bold tabular-nums ${
                            room.settings.totalRounds === r
                              ? 'bg-slate-900 text-amber-50'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {r} Ronde
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="room-max-players" className="text-xs font-bold text-slate-700">
                      Maksimal Pemain
                    </label>
                    <select
                      id="room-max-players"
                      disabled={!isHost}
                      value={room.settings.maxPlayers}
                      onChange={(e) => onUpdateSettings({ maxPlayers: Number(e.target.value) })}
                      className="px-3 py-1.5 rounded-xl bg-white border-2 border-slate-800 text-xs font-bold text-slate-900 tabular-nums"
                    >
                      {ROOM_CAPACITIES.map((n) => (
                        <option key={n} value={n} disabled={n < room.players.length}>
                          {n} Orang
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

            </div>
          </div>
          <div className="sticky bottom-0 z-10 mt-3 border-t border-slate-200 bg-[#FFFBF0] pt-2.5 pb-2">
            {isHost ? (
              <button
                type="button"
                onClick={onStartMatch}
                disabled={!connected}
                className="arcade-btn w-full min-h-[54px] px-3 py-2.5 sm:px-6 sm:py-3 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-base sm:text-lg font-extrabold flex items-center justify-center gap-2.5 whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-current" />
                Mulai Permainan ({room.players.length} Pemain)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSetReady(!me?.ready)}
                disabled={!connected}
                className={`arcade-btn w-full min-h-[54px] px-3 py-2.5 sm:px-6 sm:py-3 rounded-2xl font-display text-base sm:text-lg font-extrabold flex items-center justify-center gap-2 whitespace-nowrap ${
                  me?.ready
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                    : 'bg-amber-300 hover:bg-amber-200 text-slate-900'
                }`}
              >
                <Check className="w-5 h-5" />
                {me?.ready ? 'Siap! Menunggu Host...' : 'Tandai Siap Main'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // PRE-ROOM CUSTOM LOBBY HUB (CREATE / JOIN / SCAN QR)
  // -------------------------------------------------------------------------
  return (
    <div className="lobby-shell fixed inset-0 z-20 flex w-full items-center justify-center">
      <div className="lobby-panel arcade-panel w-full min-w-0 max-w-3xl rounded-3xl p-3.5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b-2 border-slate-200">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBackToTitle}
              aria-label="Kembali ke menu utama"
              className="arcade-btn w-11 h-11 rounded-xl bg-amber-100 hover:bg-amber-200 flex items-center justify-center text-slate-900 shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-3xl font-extrabold text-slate-900 leading-tight">
                Ruang Lobi
              </h1>
              <p className="text-xs sm:text-sm font-medium text-slate-600 leading-snug">
                Main bareng 1–8 pemain lintas HP lewat kode ruang atau Scan QR.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenScanner}
            className="arcade-btn min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ScanLine className="w-4 h-4" />
            Scan QR
          </button>
        </div>

        {/* Profile Row: Name + 8-Color Picker */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-6">
            <label htmlFor="player-nickname" className="block text-xs font-bold text-slate-700 mb-1.5">
              Nama Panggilan Kamu
            </label>
            <input
              id="player-nickname"
              type="text"
              maxLength={16}
              value={playerName}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Contoh: Raka, Nadia, Bima..."
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-800 text-base sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="md:col-span-6">
            <span className="block text-xs font-bold text-slate-700 mb-1.5">Pilih Warna Karakter</span>
            <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2">
              {PLAYER_COLORS.map((c) => {
                const active = colorIndex === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeColor(c.id)}
                    aria-label={`Warna ${c.name}`}
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 transition-transform shrink-0 ${
                      active ? 'border-slate-950 scale-110 ring-2 ring-orange-400' : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.body }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {displayError && (
          <div className="mt-4 px-4 py-2.5 rounded-xl bg-rose-100 border-2 border-rose-700 text-rose-900 text-sm font-semibold">
            {displayError}
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div className="mt-5 flex items-center gap-1.5 p-1.5 rounded-2xl bg-amber-100 border-2 border-slate-800">
          <button
            type="button"
            onClick={() => {
              setHubTab('create');
              setLocalError(null);
            }}
            className={`flex-1 min-h-[44px] rounded-xl text-xs sm:text-sm font-extrabold transition-colors ${
              hubTab === 'create'
                ? 'bg-slate-900 text-amber-50'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            Buat Ruang Kustom
          </button>
          <button
            type="button"
            onClick={() => {
              setHubTab('join');
              setLocalError(null);
            }}
            className={`flex-1 min-h-[44px] rounded-xl text-xs sm:text-sm font-extrabold transition-colors ${
              hubTab === 'join'
                ? 'bg-slate-900 text-amber-50'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            Gabung Pakai Kode / QR
          </button>
        </div>

        {/* Create Custom Room Form */}
        {hubTab === 'create' ? (
          <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="custom-room-name" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nama Ruang (Opsional)
                </label>
                <input
                  id="custom-room-name"
                  type="text"
                  maxLength={24}
                  value={roomNameDraft}
                  onChange={(e) => setRoomNameDraft(e.target.value)}
                  placeholder="Contoh: Tongkrongan Malam"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border-2 border-slate-800 text-base sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="create-max-players" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Pemain
                  </label>
                  <select
                    id="create-max-players"
                    value={maxPlayersDraft}
                    onChange={(e) => setMaxPlayersDraft(Number(e.target.value))}
                    className="w-full min-h-[44px] px-2.5 py-2 rounded-xl bg-white border-2 border-slate-800 text-xs font-bold text-slate-900 tabular-nums"
                  >
                    {ROOM_CAPACITIES.map((n) => (
                      <option key={n} value={n}>
                        Maks {n}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="create-speed" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tempo
                  </label>
                  <select
                    id="create-speed"
                    value={speedDraft}
                    onChange={(e) => setSpeedDraft(e.target.value as SpeedPreset)}
                    className="w-full min-h-[44px] px-2.5 py-2 rounded-xl bg-white border-2 border-slate-800 text-xs font-bold text-slate-900"
                  >
                    <option value="santai">Santai</option>
                    <option value="standar">Standar</option>
                    <option value="cepat">Cepat</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="create-rounds" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ronde
                  </label>
                  <select
                    id="create-rounds"
                    value={roundsDraft}
                    onChange={(e) => setRoundsDraft(Number(e.target.value))}
                    className="w-full min-h-[44px] px-2.5 py-2 rounded-xl bg-white border-2 border-slate-800 text-xs font-bold text-slate-900 tabular-nums"
                  >
                    <option value={1}>1 Ronde</option>
                    <option value={3}>3 Ronde</option>
                    <option value={5}>5 Ronde</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 mb-2">Pilih Game Awal (5 Mode)</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GAME_CATALOG.map((g) => {
                  const selected = gameDraft === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGameDraft(g.id)}
                      className={`text-left p-2.5 rounded-2xl border-2 transition-colors flex items-center gap-3 ${
                        selected
                          ? 'bg-amber-50 border-slate-900 shadow-[0_3px_0_#1E293B]'
                          : 'bg-white border-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="w-16 h-12 rounded-xl overflow-hidden border-2 border-slate-800 bg-sky-100 shrink-0 relative flex items-center justify-center">
                        <img
                          src={g.coverImage}
                          alt={g.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <GameEmblemIcon gameId={g.id} className="w-4 h-4 shrink-0" />
                          <span className="font-display text-sm font-extrabold text-slate-900 truncate">{g.title}</span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{g.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={!connected}
              className="arcade-btn w-full min-h-[52px] px-3 sm:px-6 py-3 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-base sm:text-lg font-extrabold flex items-center justify-center gap-2"
            >
              <Users className="w-5 h-5" />
              {connected ? 'Buat Ruang Lobi Sekarang' : 'Menghubungkan ke Server...'}
            </button>
          </form>
        ) : (
          /* Join Room by Code / QR Form */
          <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="join-room-code" className="block text-xs font-bold text-slate-700 mb-1.5">
                Masukkan Kode Ruang (6 Karakter)
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="join-room-code"
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: SKY492"
                  className="flex-1 min-h-[52px] px-4 py-3 rounded-2xl bg-white border-2 border-slate-800 font-mono-code text-xl font-bold tracking-widest uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="submit"
                  disabled={!connected}
                  className="arcade-btn min-h-[52px] px-7 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-display text-lg font-extrabold whitespace-nowrap shrink-0"
                >
                  {connected ? 'Gabung Ruang' : 'Menghubungkan...'}
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-sky-50 border-2 border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-center sm:text-left">
                <div className="font-display text-sm font-extrabold text-slate-900">Punya QR dari HP Teman?</div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Pindai langsung pakai kamera atau unggah tangkapan layar QR.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenScanner}
                className="arcade-btn min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <ScanLine className="w-4 h-4" />
                Buka Pemindai QR
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
