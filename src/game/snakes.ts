import type {
  LobbyPlayer,
  RoundStanding,
  SnakesBoardState,
  SnakesPlayerState,
  SnakesTileKind,
} from '../shared/protocol';

export const SNAKES_GRID_SIZE = 7;
export const SNAKES_TOTAL_TILES = 49;

export interface BoardLink {
  from: number;
  to: number;
  color: string;
  accent: string;
}

// 5 Golden Ladders climbing cleanly across the 7x7 serpentine board
export const SNAKES_LADDERS: BoardLink[] = [
  { from: 3, to: 16, color: '#D97706', accent: '#FEF3C7' },
  { from: 9, to: 23, color: '#B45309', accent: '#FDE68A' },
  { from: 18, to: 32, color: '#CA8A04', accent: '#FEF9C3' },
  { from: 27, to: 41, color: '#D97706', accent: '#FFEDD5' },
  { from: 34, to: 45, color: '#B45309', accent: '#FDE68A' },
];

// 5 Playful Colorful Cartoon Snakes sliding down
export const SNAKES_SLIDES: BoardLink[] = [
  { from: 14, to: 5, color: '#10B981', accent: '#6EE7B7' },
  { from: 24, to: 12, color: '#F43F5E', accent: '#FDA4AF' },
  { from: 31, to: 19, color: '#8B5CF6', accent: '#C4B5FD' },
  { from: 40, to: 26, color: '#0EA5E9', accent: '#7DD3FC' },
  { from: 47, to: 33, color: '#EC4899', accent: '#F9A8D4' },
];

export const SNAKES_SPECIAL_TILES: Record<number, SnakesTileKind> = {
  1: 'start',
  49: 'finish',
  // Truth (Jujur — Sapphire Star)
  4: 'truth',
  11: 'truth',
  20: 'truth',
  29: 'truth',
  36: 'truth',
  42: 'truth',
  46: 'truth',
  // Dare (Tantangan — Coral Flame)
  6: 'dare',
  15: 'dare',
  22: 'dare',
  30: 'dare',
  38: 'dare',
  44: 'dare',
  48: 'dare',
  // Choice (Bebas Pilih Truth / Dare — Violet Crown)
  8: 'choice',
  17: 'choice',
  28: 'choice',
  39: 'choice',
  // Extra Dice Roll (Dadu +1 — Emerald Spark)
  10: 'extra',
  25: 'extra',
  37: 'extra',
  // Turbo Wind (+3 Petak — Amber Bolt)
  7: 'turbo',
  21: 'turbo',
  35: 'turbo',
  // Portal Swap (Tukar Posisi — Teal Vortex)
  13: 'swap',
  33: 'swap',
};

export const TRUTH_PROMPTS: string[] = [
  'Apa kebiasaan paling konyol yang masih sering kamu lakukan diam-diam di rumah?',
  'Siapa orang di ruangan ini yang paling cepat bikin kamu ketawa dan kenapa?',
  'Ceritakan momen paling bikin malu yang sekarang malah jadi lucu kalau diingat!',
  'Kalau dapat tiket liburan gratis besok, siapa satu teman di sini yang bakal kamu ajak?',
  'Makanan aneh apa yang menurutmu enak banget tapi orang lain sering heran?',
  'Pernah pura-pura sibuk biar nggak diajak keluar? Ceritakan alasannya!',
  'Apa lagu guilty pleasure yang diam-diam kamu hafal liriknya di luar kepala?',
  'Hal kecil apa yang paling gampang bikin mood kamu langsung naik 100%?',
  'Siapa pemain di sini yang menurutmu paling jago nge-gombal atau paling kocak?',
  'Kalau kamu bisa punya 1 kekuatan super konyol selama sehari, mau kekuatan apa?',
  'Apa barang paling nggak penting tapi tetap kamu beli karena lapar mata?',
  'Ceritakan mimpi paling absurd yang pernah kamu ingat sampai bangun tidur!',
  'Lebih pilih nggak pegang HP 3 hari atau nggak minum kopi/teh seminggu?',
  'Apa kesan pertama kamu waktu baru kenal salah satu teman yang main bareng ini?',
  'Pernah salah kirim chat ke orang yang salah? Apa isinya waktu itu?',
  'Kalau hidupmu dijadiin judul film komedi, kira-kira apa judulnya?',
  'Kebiasaan begadang paling nggak jelas yang pernah kamu lakuin jam 2 pagi apa?',
  'Siapa karakter kartun atau game yang paling mirip sama sifat aslimu?',
  'Apa bakat terpendam kamu yang jarang banget orang tahu?',
  'Hal paling nekat tapi seru apa yang pernah kamu coba bareng teman?',
];

export const DARE_PROMPTS: string[] = [
  'Tirukan gaya dan suara komentator bola saat gol selama 10 detik penuh semangat!',
  'Pose ala patung pahlawan super selama 15 detik tanpa boleh ketawa sedikit pun!',
  'Nyanyikan 1 bait lagu anak-anak memakai nada drama opera yang super serius!',
  'Berikan pujian paling lebay dan puitis untuk pemain di sebelah kananmu!',
  'Ucapkan "Kuku kaki kakak kakekku kaku-kaku" 3 kali secepat mungkin tanpa belibet!',
  'Buat suara ketawa penjahat kartun paling ikonik versi kamu selama 5 detik!',
  'Tunjukkan gerakan joget kemenangan paling kocak kalau kamu menang game ini!',
  'Berbicara pakai gaya presenter berita TV saat menjelaskan cuaca hari ini selama 10 detik!',
  'Sebutkan 5 nama buah dalam 5 detik sambil menepuk meja mengikuti irama!',
  'Tahan ekspresi wajah super serius sambil menatap pemain lain selama 10 detik!',
  'Tirukan suara 3 hewan berbeda secara berurutan — teman-teman harus menebaknya!',
  'Berikan tos paling heboh dengan gaya slow-motion ke pemain terdekat!',
  'Bikin pantun dadakan 2 baris bertema ular tangga atau nongkrong sekarang juga!',
  'Eja nama panggilanmu secara terbalik dari belakang ke depan tanpa mencatat!',
  'Tepuk tangan mengikuti ritme lagu favoritmu sementara yang lain menebak lagunya!',
  'Berdiri lalu lakukan 5 lompatan kecil sambil berteriak "Laga Lobi Juara!"',
  'Ceritakan kegiatanmu pagi ini hanya memakai bahasa gerak (pantomim) selama 10 detik!',
  'Tunjuk pemain yang paling santai di ruangan dan tirukan gaya duduknya selama 1 giliran!',
  'Katakan kalimat penyemangat ala pelatih timnas ke semua pemain dalam 1 napas!',
  'Acungkan dua jempol lalu promosikan air putih seperti iklan TV paling dramatis!',
];

export function getTileKind(tile: number): SnakesTileKind {
  return SNAKES_SPECIAL_TILES[tile] ?? 'normal';
}

/**
 * Converts 1-based tile (1..49) into 0-based (row, col) on a 7x7 boustrophedon grid.
 * Tile 1 is bottom-left (row=6, col=0); Tile 49 is top-right (row=0, col=6).
 */
export function tileToGridCoord(tile: number): { row: number; col: number } {
  const clamped = Math.max(1, Math.min(SNAKES_TOTAL_TILES, Math.floor(tile)));
  const zero = clamped - 1;
  const rowFromBottom = Math.floor(zero / SNAKES_GRID_SIZE);
  const posInRow = zero % SNAKES_GRID_SIZE;
  const row = SNAKES_GRID_SIZE - 1 - rowFromBottom;
  const col = rowFromBottom % 2 === 0 ? posInRow : SNAKES_GRID_SIZE - 1 - posInRow;
  return { row, col };
}

/**
 * Returns tile center coordinates in 0..700 SVG space (each cell is 100x100).
 */
export function tileToSvgPoint(tile: number): { x: number; y: number } {
  const { row, col } = tileToGridCoord(tile);
  return {
    x: col * 100 + 50,
    y: row * 100 + 50,
  };
}

/**
 * Returns the 49 tiles ordered visually from top-left (row 0, col 0) to bottom-right (row 6, col 6)
 * for direct CSS Grid rendering.
 */
export function getVisualBoardTiles(): number[] {
  const result: number[] = [];
  for (let row = 0; row < SNAKES_GRID_SIZE; row++) {
    const rowFromBottom = SNAKES_GRID_SIZE - 1 - row;
    for (let col = 0; col < SNAKES_GRID_SIZE; col++) {
      const posInRow = rowFromBottom % 2 === 0 ? col : SNAKES_GRID_SIZE - 1 - col;
      result.push(rowFromBottom * SNAKES_GRID_SIZE + posInRow + 1);
    }
  }
  return result;
}

export function createSnakesBoard(
  players: Array<{ id: string; name: string; colorIndex: number; isBot?: boolean }>,
): SnakesBoardState {
  const safePlayers = players.length > 0 ? players.slice(0, 8) : [{ id: 'p1', name: 'Pemain 1', colorIndex: 0 }];
  const states: SnakesPlayerState[] = safePlayers.map((p) => ({
    id: p.id,
    name: p.name,
    colorIndex: p.colorIndex,
    isBot: Boolean(p.isBot),
    tile: 1,
    score: 10,
    tasksCompleted: 0,
    turnsTaken: 0,
  }));

  return {
    totalTiles: SNAKES_TOTAL_TILES,
    gridSize: SNAKES_GRID_SIZE,
    players: states,
    currentTurnIndex: 0,
    lastRoll: null,
    lastRollerId: null,
    rollSeq: 0,
    pendingCard: null,
    lastEventKind: 'idle',
    lastEventText: `Giliran ${states[0].name} mengocok dadu pertama!`,
    finished: false,
    winnerId: null,
    usedTruthIndices: [],
    usedDareIndices: [],
  };
}

function drawPrompt(
  pool: string[],
  used: number[],
  rng: () => number,
): { text: string; nextUsed: number[] } {
  let available = pool.map((_, i) => i).filter((i) => !used.includes(i));
  let baseUsed = [...used];
  if (available.length === 0) {
    baseUsed = [];
    available = pool.map((_, i) => i);
  }
  const pickIdx = available[Math.floor(rng() * available.length) % available.length];
  baseUsed.push(pickIdx);
  return { text: pool[pickIdx], nextUsed: baseUsed };
}

function recomputePlayerScore(p: SnakesPlayerState): void {
  p.score = p.tile * 10 + p.tasksCompleted * 25;
}

function advanceTurn(board: SnakesBoardState): void {
  if (board.finished || board.players.length === 0) return;
  board.currentTurnIndex = (board.currentTurnIndex + 1) % board.players.length;
}

function applyDestinationEffects(
  board: SnakesBoardState,
  player: SnakesPlayerState,
  rng: () => number,
  allowCard: boolean,
): { keepTurn: boolean } {
  // Check Win first
  if (player.tile >= SNAKES_TOTAL_TILES) {
    player.tile = SNAKES_TOTAL_TILES;
    recomputePlayerScore(player);
    board.finished = true;
    board.winnerId = player.id;
    board.pendingCard = null;
    board.lastEventKind = 'win';
    board.lastEventText = `${player.name} mencapai Petak 49 dan menjuarai Ular Tangga ToD!`;
    return { keepTurn: false };
  }

  // Check Golden Ladders
  const ladder = SNAKES_LADDERS.find((l) => l.from === player.tile);
  if (ladder) {
    player.tile = ladder.to;
    recomputePlayerScore(player);
    board.lastEventKind = 'ladder';
    board.lastEventText = `${player.name} naik Tangga Emas dari petak ${ladder.from} ke ${ladder.to}!`;
    return { keepTurn: false };
  }

  // Check Playful Snakes
  const snake = SNAKES_SLIDES.find((s) => s.from === player.tile);
  if (snake) {
    player.tile = snake.to;
    recomputePlayerScore(player);
    board.lastEventKind = 'snake';
    board.lastEventText = `Ups! ${player.name} meluncur di Ular dari petak ${snake.from} ke ${snake.to}!`;
    return { keepTurn: false };
  }

  const kind = getTileKind(player.tile);

  // Turbo Wind (+3 petak)
  if (kind === 'turbo') {
    const prev = player.tile;
    player.tile = Math.min(SNAKES_TOTAL_TILES, player.tile + 3);
    recomputePlayerScore(player);
    board.lastEventKind = 'boost';
    board.lastEventText = `Angin Turbo mendorong ${player.name} maju +3 petak (${prev} → ${player.tile})!`;
    if (player.tile >= SNAKES_TOTAL_TILES) {
      board.finished = true;
      board.winnerId = player.id;
      board.lastEventKind = 'win';
      board.lastEventText = `${player.name} melesat lewat Angin Turbo ke Petak 49 dan menang!`;
    }
    return { keepTurn: false };
  }

  // Extra Dice Roll
  if (kind === 'extra') {
    board.lastEventKind = 'extra';
    board.lastEventText = `Dadu Ekstra! ${player.name} berhak kocok dadu 1 kali lagi!`;
    return { keepTurn: true };
  }

  // Portal Swap (swaps with another player in 2-8p, or +2 boost in solo)
  if (kind === 'swap') {
    const others = board.players.filter((o) => o.id !== player.id);
    if (others.length > 0) {
      // Pick the furthest rival to make swaps thrilling
      const sortedRivals = [...others].sort((a, b) => b.tile - a.tile);
      const target = sortedRivals[0];
      const myTile = player.tile;
      player.tile = target.tile;
      target.tile = myTile;
      recomputePlayerScore(player);
      recomputePlayerScore(target);
      board.lastEventKind = 'swap';
      board.lastEventText = `Portal Tukar! ${player.name} bertukar petak dengan ${target.name} (${myTile} ⇄ ${player.tile})!`;
    } else {
      const prev = player.tile;
      player.tile = Math.min(SNAKES_TOTAL_TILES, player.tile + 2);
      recomputePlayerScore(player);
      board.lastEventKind = 'boost';
      board.lastEventText = `Portal Langit mendorong ${player.name} maju +2 petak (${prev} → ${player.tile})!`;
    }
    return { keepTurn: false };
  }

  // Truth / Dare / Choice Cards
  if (allowCard && (kind === 'truth' || kind === 'dare' || kind === 'choice')) {
    if (kind === 'choice') {
      board.pendingCard = {
        mode: 'choice',
        playerId: player.id,
        playerName: player.name,
        colorIndex: player.colorIndex,
        tile: player.tile,
        promptText: 'Pilih kartu favoritmu: TRUTH (Jujur +1 petak) atau DARE (Tantangan +2 petak)!',
        rewardSteps: 2,
        penaltySteps: 2,
      };
      board.lastEventKind = 'truth';
      board.lastEventText = `${player.name} mendarat di Petak Bebas Pilih Truth or Dare!`;
      return { keepTurn: true };
    }

    if (kind === 'truth') {
      const drawn = drawPrompt(TRUTH_PROMPTS, board.usedTruthIndices, rng);
      board.usedTruthIndices = drawn.nextUsed;
      board.pendingCard = {
        mode: 'truth',
        playerId: player.id,
        playerName: player.name,
        colorIndex: player.colorIndex,
        tile: player.tile,
        promptText: drawn.text,
        rewardSteps: 1,
        penaltySteps: 2,
      };
      board.lastEventKind = 'truth';
      board.lastEventText = `${player.name} mendapat kartu TRUTH di petak ${player.tile}!`;
      return { keepTurn: true };
    }

    if (kind === 'dare') {
      const drawn = drawPrompt(DARE_PROMPTS, board.usedDareIndices, rng);
      board.usedDareIndices = drawn.nextUsed;
      board.pendingCard = {
        mode: 'dare',
        playerId: player.id,
        playerName: player.name,
        colorIndex: player.colorIndex,
        tile: player.tile,
        promptText: drawn.text,
        rewardSteps: 2,
        penaltySteps: 2,
      };
      board.lastEventKind = 'dare';
      board.lastEventText = `${player.name} mendapat kartu DARE di petak ${player.tile}!`;
      return { keepTurn: true };
    }
  }

  return { keepTurn: false };
}

export function rollSnakesDice(
  board: SnakesBoardState,
  actorId: string,
  forcedRoll?: number,
  rng: () => number = Math.random,
  allowOverrideTurn = false,
): SnakesBoardState {
  if (board.finished || board.pendingCard) return board;
  const active = board.players[board.currentTurnIndex];
  if (!active) return board;
  if (!allowOverrideTurn && active.id !== actorId) return board;

  const roll =
    typeof forcedRoll === 'number' && forcedRoll >= 1 && forcedRoll <= 6
      ? Math.floor(forcedRoll)
      : Math.floor(rng() * 6) + 1;

  board.lastRoll = roll;
  board.lastRollerId = active.id;
  board.rollSeq += 1;
  active.turnsTaken += 1;

  // Classic bounce-back if overshooting tile 49
  let dest = active.tile + roll;
  if (dest > SNAKES_TOTAL_TILES) {
    const overflow = dest - SNAKES_TOTAL_TILES;
    dest = SNAKES_TOTAL_TILES - overflow;
  }
  active.tile = Math.max(1, dest);
  recomputePlayerScore(active);

  board.lastEventKind = 'roll';
  board.lastEventText = `${active.name} melempar dadu ${roll} → maju ke petak ${active.tile}.`;

  const { keepTurn } = applyDestinationEffects(board, active, rng, true);

  if (!board.finished && !board.pendingCard && !keepTurn) {
    // Bonus roll when rolling a 6 on normal landing!
    if (roll === 6 && board.lastEventKind === 'roll') {
      board.lastEventKind = 'extra';
      board.lastEventText = `Dadu 6! ${active.name} maju ke petak ${active.tile} dan dapat kocok lagi!`;
    } else {
      advanceTurn(board);
    }
  }

  return board;
}

export function chooseTruthOrDare(
  board: SnakesBoardState,
  actorId: string,
  choice: 'truth' | 'dare',
  rng: () => number = Math.random,
  allowOverride = false,
): SnakesBoardState {
  if (!board.pendingCard || board.pendingCard.mode !== 'choice') return board;
  if (!allowOverride && board.pendingCard.playerId !== actorId) return board;

  const player = board.players.find((p) => p.id === board.pendingCard?.playerId);
  if (!player) return board;

  if (choice === 'truth') {
    const drawn = drawPrompt(TRUTH_PROMPTS, board.usedTruthIndices, rng);
    board.usedTruthIndices = drawn.nextUsed;
    board.pendingCard = {
      mode: 'truth',
      playerId: player.id,
      playerName: player.name,
      colorIndex: player.colorIndex,
      tile: player.tile,
      promptText: drawn.text,
      rewardSteps: 1,
      penaltySteps: 2,
    };
    board.lastEventKind = 'truth';
    board.lastEventText = `${player.name} memilih TRUTH!`;
  } else {
    const drawn = drawPrompt(DARE_PROMPTS, board.usedDareIndices, rng);
    board.usedDareIndices = drawn.nextUsed;
    board.pendingCard = {
      mode: 'dare',
      playerId: player.id,
      playerName: player.name,
      colorIndex: player.colorIndex,
      tile: player.tile,
      promptText: drawn.text,
      rewardSteps: 2,
      penaltySteps: 2,
    };
    board.lastEventKind = 'dare';
    board.lastEventText = `${player.name} memilih DARE!`;
  }
  return board;
}

export function resolveTruthOrDare(
  board: SnakesBoardState,
  actorId: string,
  completed: boolean,
  allowOverride = false,
): SnakesBoardState {
  const card = board.pendingCard;
  if (!card || card.mode === 'choice') return board;
  if (!allowOverride && card.playerId !== actorId) return board;

  const player = board.players.find((p) => p.id === card.playerId);
  board.pendingCard = null;
  if (!player) {
    advanceTurn(board);
    return board;
  }

  if (completed) {
    player.tasksCompleted += 1;
    player.tile = Math.min(SNAKES_TOTAL_TILES, player.tile + card.rewardSteps);
    recomputePlayerScore(player);
    board.lastEventKind = 'boost';
    board.lastEventText = `Mantap! ${player.name} menyelesaikan ${card.mode.toUpperCase()} (+${card.rewardSteps} petak → ${player.tile})!`;

    // Allow bonus step to finish or climb a ladder without chaining another card
    if (player.tile >= SNAKES_TOTAL_TILES) {
      player.tile = SNAKES_TOTAL_TILES;
      recomputePlayerScore(player);
      board.finished = true;
      board.winnerId = player.id;
      board.lastEventKind = 'win';
      board.lastEventText = `${player.name} menyelesaikan tantangan & finis di Petak 49!`;
      return board;
    }
    const ladder = SNAKES_LADDERS.find((l) => l.from === player.tile);
    if (ladder) {
      player.tile = ladder.to;
      recomputePlayerScore(player);
      board.lastEventKind = 'ladder';
      board.lastEventText = `Bonus kombo! ${player.name} langsung naik Tangga Emas ke petak ${ladder.to}!`;
    }
  } else {
    player.tile = Math.max(1, player.tile - card.penaltySteps);
    recomputePlayerScore(player);
    board.lastEventKind = 'snake';
    board.lastEventText = `${player.name} melewati tantangan dan mundur ${card.penaltySteps} petak ke ${player.tile}.`;
  }

  advanceTurn(board);
  return board;
}

export function buildSnakesStandings(
  board: SnakesBoardState,
  lobbyPlayers: LobbyPlayer[],
): RoundStanding[] {
  const cupMap = new Map<string, number>();
  for (const lp of lobbyPlayers) cupMap.set(lp.id, lp.cupPoints);

  const sorted = [...board.players].sort((a, b) => {
    if (a.id === board.winnerId) return -1;
    if (b.id === board.winnerId) return 1;
    if (b.tile !== a.tile) return b.tile - a.tile;
    return b.score - a.score;
  });

  const pointTable = [10, 7, 5, 4, 3, 2, 1, 1];
  return sorted.map((p, idx) => {
    const awarded = pointTable[Math.min(idx, pointTable.length - 1)];
    const prevCup = cupMap.get(p.id) ?? 0;
    return {
      playerId: p.id,
      name: p.name,
      colorIndex: p.colorIndex,
      score: p.score,
      alive: true,
      cupPointsAwarded: awarded,
      totalCupPoints: prevCup + awarded,
      rank: idx + 1,
    };
  });
}
