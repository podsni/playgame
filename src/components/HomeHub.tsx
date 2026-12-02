import { Check, ChevronRight, Play, ScanLine, Users } from 'lucide-react';
import { GAME_CATALOG, type GameId, type SpeedPreset } from '../shared/protocol';
import { GameEmblemIcon, TitleEmblem } from './TitleEmblem';

interface HomeHubProps {
  selectedGame: GameId;
  soloSpeed: SpeedPreset;
  onSelectGame: (gameId: GameId) => void;
  onChangeSpeed: (speed: SpeedPreset) => void;
  onStartSolo: (gameId?: GameId) => void;
  onOpenLobby: () => void;
  onOpenScanner: () => void;
}

const SPEED_OPTIONS: { value: SpeedPreset; label: string }[] = [
  { value: 'santai', label: 'Santai' },
  { value: 'standar', label: 'Standar' },
  { value: 'cepat', label: 'Cepat' },
];

export function HomeHub({
  selectedGame,
  soloSpeed,
  onSelectGame,
  onChangeSpeed,
  onStartSolo,
  onOpenLobby,
  onOpenScanner,
}: HomeHubProps) {
  const activeGame = GAME_CATALOG.find((g) => g.id === selectedGame) || GAME_CATALOG[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 h-[100dvh] flex flex-col justify-between overflow-hidden">
      {/* Top Bar: Clean Brand Wordmark + Quick Multiplayer Actions */}
      <header className="pointer-events-auto shrink-0 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-2.5 sm:pt-5 pb-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <TitleEmblem compact />
          <span className="hidden md:inline text-xs font-bold text-amber-50 hud-stroke-sm whitespace-nowrap">
            5 Game Pesta · 1–8 Pemain Lintas HP
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenScanner}
            aria-label="Scan QR gabung ruang"
            className="arcade-btn min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#FFFBF0] hover:bg-amber-50 text-slate-900 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 whitespace-nowrap"
          >
            <ScanLine className="w-4 h-4 text-sky-600 shrink-0" />
            Scan QR
          </button>

          <button
            type="button"
            onClick={onOpenLobby}
            className="hidden sm:flex arcade-btn min-h-[44px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-extrabold items-center gap-2 whitespace-nowrap"
          >
            <Users className="w-4 h-4 shrink-0" />
            Ruang Lobi (1–8)
          </button>
        </div>
      </header>

      {/* Main Scrollable Stage: Featured Game Spotlight + Direct 5-Game List */}
      <div className="pointer-events-auto flex-1 min-h-0 overflow-y-auto w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-1.5 sm:py-2 flex flex-col justify-start lg:justify-center gap-3.5 sm:gap-5">
        <a href="/jalur-ban/" className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-slate-900 bg-[#172923] px-4 py-3 text-amber-50 shadow-[0_3px_0_#1E293B]">
          <span><strong className="font-display text-lg">Jalur Ban</strong><span className="ml-2 text-xs text-[#c6dcba]">Simulasi downhill 3D</span></span>
          <span className="rounded-full bg-[#ffcc72] px-3 py-1.5 text-xs font-bold text-[#282117]">Main solo</span>
        </a>
        {/* Featured Selected Game Card */}
        <section
          aria-label="Detail game terpilih"
          className="arcade-panel rounded-2xl sm:rounded-3xl overflow-hidden shrink-0"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Artwork Preview Frame */}
            <div
              className="lg:col-span-6 relative aspect-[16/9] sm:aspect-[16/8.5] lg:aspect-auto lg:min-h-[256px] overflow-hidden border-b-2 lg:border-b-0 lg:border-r-2 border-slate-900 flex items-center justify-center"
              style={{ backgroundColor: `${activeGame.accentColor}22` }}
            >
              <GameEmblemIcon gameId={activeGame.id} className="w-16 h-16 opacity-35 absolute" />
              <img
                key={activeGame.id}
                src={activeGame.coverImage}
                alt={`Ilustrasi game ${activeGame.title}`}
                referrerPolicy="no-referrer"
                className="relative z-10 w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              {/* Measured Contrast Scrim for Artwork Metadata */}
              <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent px-4 pt-8 pb-3 flex items-center justify-between gap-2 text-xs font-bold text-amber-50">
                <div className="flex items-center gap-2 truncate">
                  <span>{activeGame.shortTag}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeGame.durationHint}</span>
                </div>
                <span className="whitespace-nowrap text-amber-200">1–8 Pemain</span>
              </div>
            </div>

            {/* Game Information & Primary Launch Controls */}
            <div className="lg:col-span-6 p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between gap-3.5 bg-[#FFFBF0]">
              <div>
                <div className="flex items-center gap-2.5">
                  <GameEmblemIcon gameId={activeGame.id} className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                    {activeGame.title}
                  </h1>
                </div>

                <p className="mt-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {activeGame.tagline}
                </p>

                <dl className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <dt className="font-semibold text-slate-500">Kontrol</dt>
                    <dd className="mt-0.5 font-bold text-slate-900 leading-snug">
                      <span className="sm:hidden">{activeGame.controlsMobile}</span>
                      <span className="hidden sm:inline">{activeGame.controlsDesktop}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-500">Mode Main</dt>
                    <dd className="mt-0.5 font-bold text-slate-900 leading-snug">
                      {activeGame.id === 'snakes'
                        ? 'Solo + Bot · 1–8 Pass & Play · Lobi QR'
                        : 'Solo Langsung · Lobi Daring 1–8 Orang'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Tempo Selector (Arcade) or Board Mode Summary (Snakes) */}
              <div className="space-y-3">
                {activeGame.id !== 'snakes' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Kecepatan Main</span>
                    <div
                      className="inline-flex items-center gap-1 p-1 rounded-xl bg-amber-100 border-2 border-slate-800"
                      role="group"
                      aria-label="Pilih kecepatan main"
                    >
                      {SPEED_OPTIONS.map((opt) => {
                        const active = soloSpeed === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => onChangeSpeed(opt.value)}
                            aria-pressed={active}
                            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-slate-900 text-amber-50'
                                : 'text-slate-700 hover:text-slate-950'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-600">
                    <span className="font-bold text-rose-700">Isi Papan:</span>
                    <span>49 Petak</span>
                    <span aria-hidden="true">·</span>
                    <span>5 Tangga &amp; 5 Ular</span>
                    <span aria-hidden="true">·</span>
                    <span>40 Kartu Truth or Dare</span>
                  </div>
                )}

                {/* Desktop Primary & Secondary CTAs */}
                <div className="hidden sm:flex items-center gap-3 pt-0.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onStartSolo(activeGame.id)}
                    className="arcade-btn flex-1 min-h-[52px] px-6 py-3 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-display text-base lg:text-lg font-extrabold flex items-center justify-center gap-2.5 whitespace-nowrap"
                  >
                    <Play className="w-5 h-5 fill-current shrink-0" />
                    Mulai Main
                  </button>

                  <button
                    type="button"
                    onClick={onOpenLobby}
                    className="arcade-btn min-h-[52px] px-5 py-3 rounded-2xl bg-white hover:bg-amber-50 text-slate-900 font-display text-sm lg:text-base font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <Users className="w-4 h-4 text-sky-600 shrink-0" />
                    Main Bareng (1–8)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Direct Visible List of All 5 Games */}
        <section aria-labelledby="playgame-list-heading" className="shrink-0 pb-2 sm:pb-0">
          <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
            <h2
              id="playgame-list-heading"
              className="font-display text-base sm:text-lg font-extrabold text-[#FFFBF0] hud-stroke-sm"
            >
              Pilihan Game
            </h2>
            <span className="text-xs font-extrabold text-[#FFFBF0] hud-stroke-sm whitespace-nowrap">
              {GAME_CATALOG.length} Permainan · Ketuk untuk pilih
            </span>
          </div>

          <div
            data-testid="home-game-list"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3"
          >
            {GAME_CATALOG.map((g) => {
              const isSelected = selectedGame === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectGame(g.id)}
                  onDoubleClick={() => onStartSolo(g.id)}
                  className={`group text-left rounded-2xl border-2 transition-transform duration-150 overflow-hidden flex flex-row sm:flex-col items-center sm:items-stretch p-2 sm:p-0 min-h-[72px] sm:min-h-0 active:scale-[0.985] ${
                    isSelected
                      ? 'bg-[#FFFBF0] border-slate-900 ring-2 ring-orange-400 shadow-[0_5px_0_#1E293B] sm:-translate-y-0.5'
                      : 'bg-[#FFFBF0]/95 border-slate-800/85 hover:border-slate-950 hover:bg-[#FFFBF0] shadow-[0_3px_0_rgba(30,41,59,0.75)] sm:hover:-translate-y-0.5'
                  }`}
                >
                  {/* Thumbnail */}
                  <div
                    className="relative w-20 h-14 sm:w-full sm:h-auto sm:aspect-[16/10] rounded-xl sm:rounded-none overflow-hidden border-2 sm:border-0 sm:border-b-2 border-slate-900 shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: `${g.accentColor}24` }}
                  >
                    <GameEmblemIcon gameId={g.id} className="w-8 h-8 opacity-40 absolute" />
                    <img
                      src={g.coverImage}
                      alt={g.title}
                      referrerPolicy="no-referrer"
                      className="relative z-10 w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>

                  {/* Card Text */}
                  <div className="flex-1 min-w-0 pl-3 pr-1 sm:p-3 flex items-center sm:items-stretch sm:flex-col justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display text-sm sm:text-[15px] font-extrabold text-slate-900 truncate">
                          {g.title}
                        </span>
                        {isSelected && (
                          <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] font-extrabold text-orange-600 shrink-0">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            Aktif
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 truncate">
                        <span className="truncate">{g.shortTag}</span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">{g.durationHint}</span>
                      </div>
                    </div>

                    {/* Mobile Selection / Disclosure Affordance */}
                    <div className="sm:hidden shrink-0 flex items-center">
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-orange-600 whitespace-nowrap">
                          <Check className="w-4 h-4 stroke-[3]" />
                          Dipilih
                        </span>
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Mobile Sticky Thumb-Zone Action Dock (<= 10% Viewport Height) */}
      <div className="sm:hidden pointer-events-auto shrink-0 bg-[#FFFBF0] border-t-2 border-slate-900 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.12)]">
        <button
          type="button"
          data-start="true"
          onClick={() => onStartSolo(activeGame.id)}
          className="arcade-btn flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white font-display text-sm font-extrabold flex items-center justify-center gap-2 min-w-0"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span className="truncate">Mulai · {activeGame.title}</span>
        </button>

        <button
          type="button"
          onClick={onOpenLobby}
          className="arcade-btn min-h-[48px] px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-display text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Users className="w-4 h-4 shrink-0" />
          Lobi 1–8
        </button>
      </div>

      {/* Desktop Quiet Single-Line Control Hint */}
      <div className="hidden sm:flex pointer-events-none shrink-0 w-full max-w-6xl mx-auto px-6 lg:px-8 pb-3.5 pt-1 items-center justify-between text-xs font-bold text-amber-50 hud-stroke-sm">
        <span>Spasi / Enter: Mulai Main · Klik kartu: Pilih game · Klik ganda: Langsung main</span>
        <span>P / Esc: Jeda · M: Bisukan suara</span>
      </div>
    </div>
  );
}
