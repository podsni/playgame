import type { GameId } from '../shared/protocol';

export function TitleEmblem() {
  return (
    <svg
      viewBox="0 0 460 156"
      className="w-[310px] sm:w-[410px] md:w-[450px] h-auto drop-shadow-[0_6px_0_rgba(30,41,59,0.95)]"
      role="img"
      aria-label="Laga Lobi — Arcade Pesta 1 sampai 8 Pemain"
    >
      {/* Left stylized wing crest */}
      <g stroke="#1E293B" strokeWidth="4.5" strokeLinejoin="round">
        <path
          d="M62 66 C26 52, 10 30, 18 18 C36 22, 62 36, 78 52 Z"
          fill="#FFFBF0"
        />
        <path
          d="M58 84 C20 78, 8 60, 16 48 C34 52, 56 62, 74 72 Z"
          fill="#FDE68A"
        />
        <path
          d="M66 98 C34 98, 22 86, 28 74 C44 78, 60 82, 76 88 Z"
          fill="#FB923C"
        />
      </g>

      {/* Right stylized wing crest */}
      <g stroke="#1E293B" strokeWidth="4.5" strokeLinejoin="round">
        <path
          d="M398 66 C434 52, 450 30, 442 18 C424 22, 398 36, 382 52 Z"
          fill="#FFFBF0"
        />
        <path
          d="M402 84 C440 78, 452 60, 444 48 C426 52, 404 62, 386 72 Z"
          fill="#FDE68A"
        />
        <path
          d="M394 98 C426 98, 438 86, 432 74 C416 78, 400 82, 384 88 Z"
          fill="#FB923C"
        />
      </g>

      {/* Main sky-plaque banner */}
      <rect
        x="68"
        y="24"
        width="324"
        height="94"
        rx="22"
        fill="#FFFBF0"
        stroke="#1E293B"
        strokeWidth="5"
      />
      <rect
        x="78"
        y="32"
        width="304"
        height="14"
        rx="7"
        fill="#FEF3C7"
      />

      {/* Crown accent on top center */}
      <path
        d="M206 26 L202 8 L218 16 L230 3 L242 16 L258 8 L254 26 Z"
        fill="#FACC15"
        stroke="#1E293B"
        strokeWidth="4"
        strokeLinejoin="round"
      />

      {/* Bold hand-crafted title lettering */}
      <text
        x="230"
        y="89"
        textAnchor="middle"
        fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
        fontWeight="800"
        fontSize="54"
        letterSpacing="-1.5"
        fill="#F97316"
        stroke="#1E293B"
        strokeWidth="8"
        paintOrder="stroke fill"
      >
        LAGA LOBI
      </text>

      {/* Clean ribbon subtitle */}
      <rect
        x="112"
        y="104"
        width="236"
        height="32"
        rx="10"
        fill="#1E293B"
      />
      <text
        x="230"
        y="125"
        textAnchor="middle"
        fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
        fontWeight="700"
        fontSize="13.5"
        letterSpacing="0.8"
        fill="#FEF3C7"
      >
        5 GAME PESTA · 1–8 PEMAIN
      </text>
    </svg>
  );
}

export function GameEmblemIcon({ gameId, className = 'w-8 h-8' }: { gameId: GameId; className?: string }) {
  if (gameId === 'flappy') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <ellipse cx="15" cy="17" rx="10" ry="8" fill="#F97316" stroke="#1E293B" strokeWidth="2.4" />
        <ellipse cx="12" cy="18" rx="5.5" ry="3.5" fill="#EA580C" stroke="#1E293B" strokeWidth="2" />
        <path d="M23 15 L30 17.5 L23 20 Z" fill="#FACC15" stroke="#1E293B" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="19" cy="14" r="2.8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.8" />
        <circle cx="20" cy="14" r="1.2" fill="#1E293B" />
      </svg>
    );
  }
  if (gameId === 'snakes') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="4" y="4" width="24" height="24" rx="6" fill="#FEF3C7" stroke="#1E293B" strokeWidth="2.4" />
        <path d="M9 24 L15 8 M15 24 L21 8 M10.5 19 H16.5 M12.5 13 H18.5" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M22 10 C27 12, 26 19, 20 21 C17 22, 18 25, 22 25" fill="none" stroke="#10B981" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="22" cy="10" r="3" fill="#10B981" stroke="#1E293B" strokeWidth="1.6" />
        <circle cx="22.8" cy="9.5" r="0.9" fill="#FFFFFF" />
      </svg>
    );
  }
  if (gameId === 'hopper') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M16 4 L22 14 L10 14 Z" fill="#F97316" stroke="#1E293B" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="16" cy="16" r="7" fill="#0EA5E9" stroke="#1E293B" strokeWidth="2.4" />
        <rect x="4" y="25" width="24" height="4" rx="2" fill="#F59E0B" stroke="#1E293B" strokeWidth="2" />
      </svg>
    );
  }
  if (gameId === 'sprint') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M28 16 L7 7 L11 16 L7 25 Z" fill="#10B981" stroke="#1E293B" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M3 16 L8 13 L8 19 Z" fill="#FACC15" stroke="#1E293B" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M16 4 L19.4 11.4 L27.5 12.2 L21.4 17.8 L23 26 L16 21.8 L9 26 L10.6 17.8 L4.5 12.2 L12.6 11.4 Z"
        fill="#FACC15"
        stroke="#1E293B"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
