export type GameId = 'flappy' | 'snakes' | 'hopper' | 'sprint' | 'stars';
export type SpeedPreset = 'santai' | 'standar' | 'cepat';
export type AppScreenState = 'title' | 'lobby' | 'playing' | 'paused' | 'gameover';

export interface PlayerColorOption {
  id: number;
  name: string;
  body: string;
  wing: string;
  belly: string;
  accent: string;
}

export const PLAYER_COLORS: PlayerColorOption[] = [
  { id: 0, name: 'Jingga Senja', body: '#F97316', wing: '#EA580C', belly: '#FFEDD5', accent: '#FDBA74' },
  { id: 1, name: 'Biru Samudra', body: '#0EA5E9', wing: '#0284C7', belly: '#E0F2FE', accent: '#7DD3FC' },
  { id: 2, name: 'Hijau Zamrud', body: '#10B981', wing: '#059669', belly: '#D1FAE5', accent: '#6EE7B7' },
  { id: 3, name: 'Merah Koral', body: '#F43F5E', wing: '#E11D48', belly: '#FFE4E6', accent: '#FDA4AF' },
  { id: 4, name: 'Kuning Mentari', body: '#EAB308', wing: '#CA8A04', belly: '#FEF9C3', accent: '#FDE047' },
  { id: 5, name: 'Ungu Anggrek', body: '#8B5CF6', wing: '#7C3AED', belly: '#EDE9FE', accent: '#C4B5FD' },
  { id: 6, name: 'Toska Karang', body: '#14B8A6', wing: '#0D9488', belly: '#CCFBF1', accent: '#5EEAD4' },
  { id: 7, name: 'Pink Sakura', body: '#EC4899', wing: '#DB2777', belly: '#FCE7F3', accent: '#F9A8D4' },
];

export interface GameCatalogItem {
  id: GameId;
  title: string;
  shortTag: string;
  tagline: string;
  controlsDesktop: string;
  controlsMobile: string;
  accentColor: string;
  durationHint: string;
  coverImage: string;
}

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'flappy',
    title: 'Flappy Lomba',
    shortTag: 'Terbang Bebas',
    tagline: 'Kepakkan sayap lewati pipa langit dan cincin emas bareng hingga 8 pemain sekaligus.',
    controlsDesktop: 'Spasi / Klik untuk kepak sayap',
    controlsMobile: 'Ketuk layar di mana saja',
    accentColor: '#F97316',
    durationHint: 'Bertahan hidup',
    coverImage: '/src/assets/images/game_card_flappy_1796120480709.jpg',
  },
  {
    id: 'snakes',
    title: 'Ular Tangga ToD',
    shortTag: 'Truth or Dare',
    tagline: '49 petak penuh tangga emas, ular jahil, kartu Truth or Dare, angin turbo & portal tukar untuk 1–8 pemain!',
    controlsDesktop: 'Klik / Spasi untuk kocok dadu & jawab kartu',
    controlsMobile: 'Ketuk Kocok Dadu & kartu di bawah papan',
    accentColor: '#E11D48',
    durationHint: 'Papan 49 Petak',
    coverImage: '/src/assets/images/game_card_snakes_tod_1796120479017.jpg',
  },
  {
    id: 'hopper',
    title: 'Lompat Awan',
    shortTag: 'Hindar Meteor',
    tagline: 'Lari & lompat di jembatan awan menghindari hujan meteor, bilah angin, dan bola magma.',
    controlsDesktop: 'A / D atau Panah gerak · Spasi lompat',
    controlsMobile: 'Tombol Kiri / Kanan & Lompat di bawah',
    accentColor: '#0EA5E9',
    durationHint: 'Bertahan hidup',
    coverImage: '/src/assets/images/game_card_hopper_1796120482123.jpg',
  },
  {
    id: 'sprint',
    title: 'Tarik Kilat',
    shortTag: 'Balap Irama',
    tagline: 'Pacu pesawat layang 100m! Tekan saat bar hijau untuk turbo 2x, hindari zona merah.',
    controlsDesktop: 'Spasi / Klik saat bar di zona hijau',
    controlsMobile: 'Ketuk tombol PACU pas zona hijau',
    accentColor: '#10B981',
    durationHint: 'Balap 100m',
    coverImage: '/src/assets/images/game_card_sprint_1796120481708.jpg',
  },
  {
    id: 'stars',
    title: 'Tangkap Bintang',
    shortTag: 'Arena Dash',
    tagline: 'Rebut bintang jatuh di arena batu langit sambil hindari 3 jenis drone penjaga.',
    controlsDesktop: 'WASD / Panah gerak · Spasi dash',
    controlsMobile: 'Pad arah & tombol Dash di bawah',
    accentColor: '#8B5CF6',
    durationHint: '45 detik',
    coverImage: '/src/assets/images/game_card_stars_1796120482557.jpg',
  },
];

export interface RoomSettings {
  roomName: string;
  gameId: GameId;
  maxPlayers: number;
  speed: SpeedPreset;
  totalRounds: number;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  colorIndex: number;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  cupPoints: number;
  lastRoundScore: number;
}

export interface RoomSnapshot {
  code: string;
  settings: RoomSettings;
  phase: 'waiting' | 'countdown' | 'playing' | 'round_over' | 'match_over';
  currentRound: number;
  roundStartedAt?: number;
  countdownSeconds: number;
  players: LobbyPlayer[];
}

export interface NetPlayerState {
  id: string;
  name: string;
  colorIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  score: number;
  finished: boolean;
  finishTime: number;
  dashCooldown: number;
  overheatTimer: number;
  invulnTimer: number;
  facing: number;
  flapImpulseAt: number;
  lastFlapId?: number;
  hitAt: number;
}

export interface FlappyPipe {
  id: number;
  x: number;
  gapY: number;
  gapHeight: number;
  width: number;
  passedBy: string[];
  moving: boolean;
  movePhase: number;
  moveAmp: number;
  ringY: number | null;
  ringTakenBy: string[];
}

export interface HopperHazard {
  id: number;
  kind: 'meteor' | 'sawblade' | 'orb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  telegraph: number;
  maxTelegraph: number;
  targetX: number;
}

export interface CollectibleStar {
  id: number;
  x: number;
  y: number;
  value: number;
  isSuper: boolean;
  ttl: number;
}

export interface ArenaDrone {
  id: number;
  kind: 'chaser' | 'orbiter' | 'charger';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  telegraph: number;
  chargeDirX: number;
  chargeDirY: number;
  state: 'patrol' | 'windup' | 'charging' | 'recover';
  stateTimer: number;
}

export interface GameWorldSnapshot {
  gameId: GameId;
  elapsed: number;
  timeRemaining: number;
  worldScroll: number;
  rhythmPhase: number;
  rhythmZone: 'green' | 'amber' | 'red';
  players: NetPlayerState[];
  pipes: FlappyPipe[];
  hazards: HopperHazard[];
  stars: CollectibleStar[];
  drones: ArenaDrone[];
  roundEnded: boolean;
  winnerIds: string[];
  renderAgeMs?: number;
}

// ---------------------------------------------------------------------------
// Ular Tangga Truth or Dare (Snakes & Ladders ToD) 1–8 Player Types
// ---------------------------------------------------------------------------

export type SnakesTileKind = 'normal' | 'start' | 'finish' | 'truth' | 'dare' | 'choice' | 'extra' | 'turbo' | 'swap';

export interface SnakesPlayerState {
  id: string;
  name: string;
  colorIndex: number;
  isBot?: boolean;
  tile: number; // 1..49
  score: number;
  tasksCompleted: number;
  turnsTaken: number;
}

export interface TruthOrDarePrompt {
  mode: 'truth' | 'dare' | 'choice';
  playerId: string;
  playerName: string;
  colorIndex: number;
  tile: number;
  promptText: string;
  rewardSteps: number;
  penaltySteps: number;
}

export interface SnakesBoardState {
  totalTiles: number;
  gridSize: number;
  players: SnakesPlayerState[];
  currentTurnIndex: number;
  lastRoll: number | null;
  lastRollerId: string | null;
  rollSeq: number;
  pendingCard: TruthOrDarePrompt | null;
  lastEventKind: 'idle' | 'roll' | 'ladder' | 'snake' | 'truth' | 'dare' | 'boost' | 'swap' | 'extra' | 'win';
  lastEventText: string;
  finished: boolean;
  winnerId: string | null;
  usedTruthIndices: number[];
  usedDareIndices: number[];
}

export interface RoundStanding {
  playerId: string;
  name: string;
  colorIndex: number;
  score: number;
  alive: boolean;
  cupPointsAwarded: number;
  totalCupPoints: number;
  rank: number;
}

export type ClientMessage =
  | { type: 'room:create'; name: string; colorIndex: number; settings: Partial<RoomSettings> }
  | { type: 'room:join'; code: string; name: string; colorIndex: number }
  | { type: 'room:leave' }
  | { type: 'room:update_profile'; name: string; colorIndex: number }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'room:update_settings'; settings: Partial<RoomSettings> }
  | { type: 'room:kick'; targetId: string }
  | { type: 'room:start' }
  | { type: 'room:next_round' }
  | { type: 'room:return_lobby' }
  | {
      type: 'game:input';
      flapId?: number;
      action: 'flap' | 'jump' | 'pump' | 'dash' | 'move' | 'roll' | 'tod_choose' | 'tod_done' | 'tod_skip';
      moveX?: number;
      moveY?: number;
      heldLeft?: boolean;
      heldRight?: boolean;
      choice?: 'truth' | 'dare';
    };

export type ServerMessage =
  | { type: 'connected'; playerId: string }
  | { type: 'room:state'; room: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'room:kicked'; message: string }
  | { type: 'game:state'; world: GameWorldSnapshot; ageMs?: number }
  | { type: 'snakes:state'; board: SnakesBoardState }
  | { type: 'game:event'; kind: 'flap' | 'score' | 'hit' | 'dash' | 'boost' | 'overheat'; playerId: string; x: number; y: number }
  | { type: 'game:round_summary'; standings: RoundStanding[]; isFinalMatch: boolean; room: RoomSnapshot };
