import type { GameId } from '../shared/protocol';

interface TitleEmblemProps {
  compact?: boolean;
}

export function TitleEmblem({ compact = false }: TitleEmblemProps) {
  if (compact) {
    return (
      <svg
        viewBox="0 0 288 64"
        className="h-11 sm:h-13 w-auto drop-shadow-[0_3px_0_rgba(30,41,59,0.92)] shrink-0"
        role="img"
        aria-label="Playgame — Arena Game Pesta 1 sampai 8 Pemain"
      >
        {/* Stylized sunlit arcade emblem badge */}
        <rect
          x="3"
          y="6"
          width="52"
          height="52"
          rx="15"
          fill="#F97316"
          stroke="#1E293B"
          strokeWidth="4"
        />
        <rect
          x="10"
          y="12"
          width="38"
          height="10"
          rx="5"
          fill="#FDBA74"
          opacity="0.7"
        />
        {/* Bold play triangle inside emblem */}
        <path
          d="M22 20 L42 32 L22 44 Z"
          fill="#FFFBF0"
          stroke="#1E293B"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Star spark accent */}
        <path
          d="M49 5 L51.4 10.6 L57 13 L51.4 15.4 L49 21 L46.6 15.4 L41 13 L46.6 10.6 Z"
          fill="#FACC15"
          stroke="#1E293B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Crisp PLAYGAME wordmark */}
        <text
          x="67"
          y="45"
          fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
          fontWeight="800"
          fontSize="41"
          letterSpacing="-1.2"
          fill="#FFFBF0"
          stroke="#1E293B"
          strokeWidth="7.5"
          paintOrder="stroke fill"
        >
          Playgame
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 460 148"
      className="w-[300px] sm:w-[400px] md:w-[430px] h-auto drop-shadow-[0_6px_0_rgba(30,41,59,0.95)]"
      role="img"
      aria-label="Playgame — Arena Game Pesta 1 sampai 8 Pemain"
    >
      {/* Left stylized wing crest */}
      <g stroke="#1E293B" strokeWidth="4.5" strokeLinejoin="round">
        <path d="M62 62 C26 48, 10 26, 18 14 C36 18, 62 32, 78 48 Z" fill="#FFFBF0" />
        <path d="M58 80 C20 74, 8 56, 16 44 C34 48, 56 58, 74 68 Z" fill="#FDE68A" />
        <path d="M66 94 C34 94, 22 82, 28 70 C44 74, 60 78, 76 84 Z" fill="#FB923C" />
      </g>

      {/* Right stylized wing crest */}
      <g stroke="#1E293B" strokeWidth="4.5" strokeLinejoin="round">
        <path d="M398 62 C434 48, 450 26, 442 14 C424 18, 398 32, 382 48 Z" fill="#FFFBF0" />
        <path d="M402 80 C440 74, 452 56, 444 44 C426 48, 404 58, 386 68 Z" fill="#FDE68A" />
        <path d="M394 94 C426 94, 438 82, 432 70 C416 74, 400 78, 384 84 Z" fill="#FB923C" />
      </g>

      {/* Main sky-plaque banner */}
      <rect x="68" y="20" width="324" height="92" rx="22" fill="#FFFBF0" stroke="#1E293B" strokeWidth="5" />
      <rect x="78" y="28" width="304" height="14" rx="7" fill="#FEF3C7" />

      {/* Crown accent on top center */}
      <path
        d="M206 22 L202 4 L218 12 L230 0 L242 12 L258 4 L254 22 Z"
        fill="#FACC15"
        stroke="#1E293B"
        strokeWidth="4"
        strokeLinejoin="round"
      />

      {/* Bold hand-crafted Playgame lettering */}
      <text
        x="230"
        y="84"
        textAnchor="middle"
        fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
        fontWeight="800"
        fontSize="54"
        letterSpacing="-1.4"
        fill="#F97316"
        stroke="#1E293B"
        strokeWidth="8"
        paintOrder="stroke fill"
      >
        PLAYGAME
      </text>

      {/* Clean ribbon subtitle */}
      <rect x="108" y="98" width="244" height="32" rx="10" fill="#1E293B" />
      <text
        x="230"
        y="119"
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
