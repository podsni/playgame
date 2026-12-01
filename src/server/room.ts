import {
  buildRoundStandings, createInitialSim, flapBird, stepSimulation,
  type PlayerInputFrame, type SimBundle, type SimEvent,
} from '../game/rules';
import {
  buildSnakesStandings, chooseTruthOrDare, createSnakesBoard,
  resolveTruthOrDare, rollSnakesDice,
} from '../game/snakes';
import {
  GAME_CATALOG, PLAYER_COLORS,
  type ClientMessage, type LobbyPlayer, type RoomSettings, type RoomSnapshot,
  type RoundStanding, type ServerMessage, type SnakesBoardState,
} from '../shared/protocol';

type GameEvent = Extract<ServerMessage, { type: 'game:event' }>;

export interface Room extends RoomSnapshot {
  sim: SimBundle | null;
  board: SnakesBoardState | null;
  standings: RoundStanding[] | null;
  inputs: Record<string, PlayerInputFrame>;
  countdownUntil: number;
  lastTickAt: number;
  eventSequence: number;
  events: Array<{ sequence: number; event: GameEvent }>;
}

export const MAX_PLAYERS = PLAYER_COLORS.length;
export const TICK_MS = 33;
const COUNTDOWN_MS = 2550;
const SKIP_EVENTS_AFTER = 48;

function cleanName(value: unknown, fallback: number) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 16) : '';
  return name || `Pemain ${fallback}`;
}

function chooseColor(room: Room, value: unknown, ignoreId?: string) {
  const preferred = typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < MAX_PLAYERS
    ? value : 0;
  const used = new Set(room.players.filter(player => player.id !== ignoreId).map(player => player.colorIndex));
  if (!used.has(preferred)) return preferred;
  return PLAYER_COLORS.findIndex((_, index) => !used.has(index));
}

function updateSettings(room: Room, input: Partial<RoomSettings> | undefined) {
  if (!input || typeof input !== 'object') return;
  const { roomName, gameId, speed, maxPlayers, totalRounds } = input;
  if (typeof roomName === 'string' && roomName.trim()) room.settings.roomName = roomName.trim().slice(0, 24);
  if (gameId && GAME_CATALOG.some(game => game.id === gameId)) room.settings.gameId = gameId;
  if (speed === 'santai' || speed === 'standar' || speed === 'cepat') room.settings.speed = speed;
  if (typeof maxPlayers === 'number' && Number.isInteger(maxPlayers)) {
    room.settings.maxPlayers = Math.max(1, room.players.length, Math.min(MAX_PLAYERS, maxPlayers));
  }
  if (typeof totalRounds === 'number' && [1, 3, 5].includes(totalRounds)) room.settings.totalRounds = totalRounds;
}

export function snapshot(room: Room): RoomSnapshot {
  const { code, settings, phase, currentRound, countdownSeconds, players, roundStartedAt } = room;
  return { code, settings, phase, currentRound, countdownSeconds, players, roundStartedAt };
}

export function roomMessages(room: Room, sinceEvent: number): ServerMessage[] {
  const state = snapshot(room);
  const messages: ServerMessage[] = [];
  if (room.sim) {
    const ageMs = room.settings.gameId === 'flappy' && room.phase === 'playing'
      ? Math.max(0, Date.now() - room.lastTickAt) : undefined;
    messages.push({ type: 'game:state', world: room.sim.world, ageMs });
  }
  if (room.board) messages.push({ type: 'snakes:state', board: room.board });
  for (const { sequence, event } of room.events) {
    if (sequence > sinceEvent) messages.push(event);
  }
  if (room.standings) {
    messages.push({
      type: 'game:round_summary', room: state, standings: room.standings,
      isFinalMatch: room.phase === 'match_over',
    });
  } else {
    messages.push({ type: 'room:state', room: state });
  }
  return messages;
}

export function addPlayer(room: Room, id: string, name: string, colorIndex: number): string | undefined {
  if (room.players.some(player => player.id === id)) return;
  if (room.players.length >= room.settings.maxPlayers) {
    return `Ruang ${room.code} sudah penuh (${room.settings.maxPlayers} pemain).`;
  }
  if (room.phase !== 'waiting' && room.phase !== 'match_over') {
    return 'Pertandingan sedang berlangsung. Bergabunglah setelah pertandingan selesai.';
  }
  const isHost = room.players.length === 0;
  room.players.push({
    id, name: cleanName(name, room.players.length + 1), colorIndex: chooseColor(room, colorIndex),
    isHost, ready: isHost, connected: true, cupPoints: 0, lastRoundScore: 0,
  });
}

export function createRoom(code: string, id: string, message: Extract<ClientMessage, { type: 'room:create' }>): Room {
  const room: Room = {
    code,
    settings: { roomName: `Lobi ${code}`, gameId: 'flappy', maxPlayers: MAX_PLAYERS, speed: 'standar', totalRounds: 3 },
    phase: 'waiting', currentRound: 1, countdownSeconds: 0, players: [],
    sim: null, board: null, standings: null, inputs: {}, countdownUntil: 0,
    lastTickAt: 0, eventSequence: 0, events: [],
  };
  updateSettings(room, message.settings);
  addPlayer(room, id, message.name, message.colorIndex);
  return room;
}

export function removePlayer(room: Room, id: string) {
  const playerIndex = room.players.findIndex(player => player.id === id);
  if (playerIndex < 0) return false;
  const [departed] = room.players.splice(playerIndex, 1);
  delete room.inputs[id];
  if (departed.isHost && room.players.length) {
    room.players[0].isHost = true;
    room.players[0].ready = true;
  }

  const actor = room.sim?.world.players.find(player => player.id === id);
  if (actor) actor.alive = false;
  const board = room.board;
  if (board && !board.finished) {
    const index = board.players.findIndex(player => player.id === id);
    if (index >= 0) {
      board.players.splice(index, 1);
      if (board.pendingCard?.playerId === id) board.pendingCard = null;
      if (index < board.currentTurnIndex) board.currentTurnIndex -= 1;
      board.currentTurnIndex %= Math.max(1, board.players.length);
    }
  }
  return true;
}

function startRound(room: Room, now: number) {
  room.roundStartedAt = now;
  room.inputs = {};
  room.events = [];
  room.standings = null;
  if (room.settings.gameId === 'snakes') {
    room.sim = null;
    room.board = createSnakesBoard(room.players);
    room.phase = 'playing';
    room.countdownSeconds = 0;
  } else {
    room.board = null;
    room.sim = createInitialSim(room.settings.gameId, room.players, room.settings.speed);
    room.phase = 'countdown';
    room.countdownSeconds = 3;
    room.countdownUntil = now + COUNTDOWN_MS;
  }
  room.lastTickAt = now;
}

function finishRound(room: Room, standings: RoundStanding[]) {
  room.standings = standings;
  for (const player of room.players) {
    const standing = standings.find(entry => entry.playerId === player.id);
    if (!standing) continue;
    player.cupPoints = standing.totalCupPoints;
    player.lastRoundScore = standing.score;
  }
  room.phase = room.currentRound >= room.settings.totalRounds ? 'match_over' : 'round_over';
}

function recordGameEvent(room: Room, event: SimEvent) {
  room.events.push({ sequence: ++room.eventSequence, event: { type: 'game:event', ...event } });
  if (room.events.length > SKIP_EVENTS_AFTER) room.events.splice(0, room.events.length - SKIP_EVENTS_AFTER);
}

export function advanceRoom(room: Room, now: number) {
  if (room.phase === 'countdown') {
    const before = room.countdownSeconds;
    room.countdownSeconds = Math.max(0, Math.ceil((room.countdownUntil - now) / (COUNTDOWN_MS / 3)));
    if (room.countdownSeconds > 0) return before !== room.countdownSeconds;
    room.phase = 'playing';
    room.lastTickAt = room.countdownUntil;
    return true;
  }
  const sim = room.sim;
  if (room.phase !== 'playing' || !sim || now - room.lastTickAt < TICK_MS) return false;

  // Catch up after delayed network ticks while bounding the physics step and work per request.
  let elapsed = Math.min(500, now - room.lastTickAt);
  room.lastTickAt = now;
  while (elapsed > 0 && !sim.world.roundEnded) {
    const step = Math.min(TICK_MS, elapsed);
    for (const event of stepSimulation(sim, step / 1000, room.inputs)) {
      recordGameEvent(room, event);
    }
    for (const input of Object.values(room.inputs)) {
      input.flapPressed = input.jumpPressed = input.pumpPressed = input.dashPressed = false;
    }
    elapsed -= step;
  }
  if (sim.world.roundEnded) finishRound(room, buildRoundStandings(sim.world, room.players));
  return true;
}

function gameInput(room: Room, actor: LobbyPlayer, message: Extract<ClientMessage, { type: 'game:input' }>, now: number) {
  if (room.phase !== 'playing') return;
  const board = room.board;
  if (board) {
    if (message.action === 'roll') rollSnakesDice(board, actor.id);
    if (message.action === 'tod_choose' && (message.choice === 'truth' || message.choice === 'dare')) {
      chooseTruthOrDare(board, actor.id, message.choice, Math.random, actor.isHost);
    }
    if (message.action === 'tod_done' || message.action === 'tod_skip') {
      resolveTruthOrDare(board, actor.id, message.action === 'tod_done', actor.isHost);
    }
    if (board.finished) finishRound(room, buildSnakesStandings(board, room.players));
    return;
  }

  if (message.action === 'flap') {
    const sim = room.sim;
    if (sim?.world.gameId !== 'flappy') return;
    const bird = sim.world.players.find(player => player.id === actor.id);
    if (!bird?.alive) return;
    const id = message.flapId;
    if (id !== undefined && (!Number.isSafeInteger(id) || id <= (bird.lastFlapId ?? 0))) return;
    // Advance the room to the arrival of the input so a flap cannot affect earlier ticks.
    advanceRoom(room, now);
    if (!bird.alive || room.phase !== 'playing') return;
    if (id !== undefined) bird.lastFlapId = id;
    recordGameEvent(room, flapBird(sim.world, sim.meta, bird));
    return;
  }

  const input = room.inputs[actor.id] ?? (room.inputs[actor.id] = {});
  switch (message.action) {
    case 'jump': input.jumpPressed = true; break;
    case 'pump': input.pumpPressed = true; break;
    case 'dash': input.dashPressed = true; break;
    case 'move':
      if (typeof message.moveX === 'number' && Number.isFinite(message.moveX)) input.moveX = Math.max(-1, Math.min(1, message.moveX));
      if (typeof message.moveY === 'number' && Number.isFinite(message.moveY)) input.moveY = Math.max(-1, Math.min(1, message.moveY));
      if (typeof message.heldLeft === 'boolean') input.heldLeft = message.heldLeft;
      if (typeof message.heldRight === 'boolean') input.heldRight = message.heldRight;
      break;
  }
}

export function applyAction(room: Room, id: string, message: ClientMessage, now: number) {
  const actor = room.players.find(player => player.id === id);
  if (!actor) return;
  switch (message.type) {
    case 'room:leave':
      removePlayer(room, id);
      break;
    case 'room:update_profile':
      if (room.phase !== 'waiting') break;
      actor.name = cleanName(message.name, room.players.indexOf(actor) + 1);
      actor.colorIndex = chooseColor(room, message.colorIndex, actor.id);
      break;
    case 'room:ready':
      if (!actor.isHost && room.phase === 'waiting') actor.ready = message.ready === true;
      break;
    case 'room:update_settings':
      if (actor.isHost && room.phase === 'waiting') updateSettings(room, message.settings);
      break;
    case 'room:kick':
      if (actor.isHost && room.phase === 'waiting' && message.targetId !== id) {
        removePlayer(room, message.targetId);
      }
      break;
    case 'room:start':
      if (!actor.isHost || (room.phase !== 'waiting' && room.phase !== 'match_over')) break;
      room.currentRound = 1;
      for (const player of room.players) {
        player.cupPoints = 0;
        player.lastRoundScore = 0;
      }
      startRound(room, now);
      break;
    case 'room:next_round':
      if (actor.isHost && room.phase === 'round_over') {
        room.currentRound += 1;
        startRound(room, now);
      }
      break;
    case 'room:return_lobby':
      if (!actor.isHost) break;
      room.phase = 'waiting';
      room.sim = room.board = room.standings = null;
      room.inputs = {};
      room.events = [];
      room.countdownSeconds = 0;
      room.currentRound = 1;
      for (const player of room.players) player.ready = player.isHost;
      break;
    case 'game:input':
      gameInput(room, actor, message, now);
      break;
  }
}
