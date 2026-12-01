import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  buildRoundStandings,
  createInitialSim,
  generateRoomCode,
  stepSimulation,
} from './src/game/rules';
import {
  buildSnakesStandings,
  chooseTruthOrDare,
  createSnakesBoard,
  resolveTruthOrDare,
  rollSnakesDice,
} from './src/game/snakes';
import type { PlayerInputFrame, SimBundle } from './src/game/rules';
import type {
  ClientMessage,
  GameId,
  LobbyPlayer,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  SnakesBoardState,
  SpeedPreset,
} from './src/shared/protocol';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientConn {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface ServerRoom {
  code: string;
  settings: RoomSettings;
  phase: RoomSnapshot['phase'];
  currentRound: number;
  countdownSeconds: number;
  players: LobbyPlayer[];
  sockets: Map<string, WebSocket>;
  sim: SimBundle | null;
  snakesBoard: SnakesBoardState | null;
  inputs: Record<string, PlayerInputFrame>;
  tickTimer: ReturnType<typeof setInterval> | null;
  countdownTimer: ReturnType<typeof setInterval> | null;
  lastTickAt: number;
  broadcastCounter: number;
}

const rooms = new Map<string, ServerRoom>();
let nextPlayerSeq = 1;

function sanitizeName(raw: string | undefined, fallbackNum: number): string {
  const clean = (raw || '').trim().replace(/\s+/g, ' ').slice(0, 16);
  return clean || `Pemain ${fallbackNum}`;
}

function clampColor(idx: number | undefined): number {
  const n = Number(idx);
  if (!Number.isFinite(n)) return 0;
  return ((Math.floor(n) % 8) + 8) % 8;
}

function pickAvailableColor(room: ServerRoom, preferred: number): number {
  const used = new Set(room.players.map((p) => p.colorIndex));
  if (!used.has(preferred)) return preferred;
  for (let i = 0; i < 8; i++) {
    if (!used.has(i)) return i;
  }
  return preferred;
}

function sendMsg(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: ServerRoom, msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function toRoomSnapshot(room: ServerRoom): RoomSnapshot {
  return {
    code: room.code,
    settings: { ...room.settings },
    phase: room.phase,
    currentRound: room.currentRound,
    countdownSeconds: room.countdownSeconds,
    players: room.players.map((p) => ({ ...p })),
  };
}

function stopRoomTimers(room: ServerRoom): void {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  if (room.countdownTimer) {
    clearInterval(room.countdownTimer);
    room.countdownTimer = null;
  }
}

function startRoundCountdown(room: ServerRoom): void {
  stopRoomTimers(room);
  room.inputs = {};

  // Board game mode (Ular Tangga Truth or Dare) enters live play immediately
  if (room.settings.gameId === 'snakes') {
    room.sim = null;
    room.snakesBoard = createSnakesBoard(
      room.players.map((p) => ({ id: p.id, name: p.name, colorIndex: p.colorIndex })),
    );
    room.phase = 'playing';
    room.countdownSeconds = 0;
    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
    broadcastRoom(room, { type: 'snakes:state', board: room.snakesBoard });
    return;
  }

  room.snakesBoard = null;
  room.phase = 'countdown';
  room.countdownSeconds = 3;

  // Build initial simulation state right away so clients can preview arena during countdown
  room.sim = createInitialSim(
    room.settings.gameId,
    room.players.map((p) => ({ id: p.id, name: p.name, colorIndex: p.colorIndex })),
    room.settings.speed,
  );

  broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
  broadcastRoom(room, { type: 'game:state', world: room.sim.world });

  room.countdownTimer = setInterval(() => {
    room.countdownSeconds -= 1;
    if (room.countdownSeconds > 0) {
      broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
    } else {
      if (room.countdownTimer) {
        clearInterval(room.countdownTimer);
        room.countdownTimer = null;
      }
      beginActiveSimulation(room);
    }
  }, 850);
}

function beginActiveSimulation(room: ServerRoom): void {
  if (!room.sim) return;
  room.phase = 'playing';
  room.lastTickAt = Date.now();
  room.broadcastCounter = 0;
  broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });

  // 33ms (~30Hz) server-authoritative tick loop
  room.tickTimer = setInterval(() => {
    if (!room.sim || room.phase !== 'playing') return;
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - room.lastTickAt) / 1000));
    room.lastTickAt = now;

    // Copy & consume one-shot edge triggers while keeping held directional intents
    const stepInputs: Record<string, PlayerInputFrame> = {};
    for (const [pid, frame] of Object.entries(room.inputs)) {
      stepInputs[pid] = { ...frame };
      frame.flapPressed = false;
      frame.jumpPressed = false;
      frame.pumpPressed = false;
      frame.dashPressed = false;
    }

    const events = stepSimulation(room.sim, dt, stepInputs);
    for (const ev of events) {
      broadcastRoom(room, { type: 'game:event', ...ev });
    }

    broadcastRoom(room, { type: 'game:state', world: room.sim.world });

    if (room.sim.world.roundEnded) {
      finishRound(room);
    }
  }, 33);
}

function finishRound(room: ServerRoom): void {
  if (!room.sim) return;
  stopRoomTimers(room);

  const standings = buildRoundStandings(room.sim.world, room.players);
  for (const st of standings) {
    const lp = room.players.find((p) => p.id === st.playerId);
    if (lp) {
      lp.cupPoints = st.totalCupPoints;
      lp.lastRoundScore = st.score;
    }
  }

  const isFinalMatch = room.currentRound >= room.settings.totalRounds;
  room.phase = isFinalMatch ? 'match_over' : 'round_over';

  broadcastRoom(room, {
    type: 'game:round_summary',
    standings,
    isFinalMatch,
    room: toRoomSnapshot(room),
  });
}

function finishSnakesRound(room: ServerRoom): void {
  if (!room.snakesBoard) return;
  stopRoomTimers(room);

  const standings = buildSnakesStandings(room.snakesBoard, room.players);
  for (const st of standings) {
    const lp = room.players.find((p) => p.id === st.playerId);
    if (lp) {
      lp.cupPoints = st.totalCupPoints;
      lp.lastRoundScore = st.score;
    }
  }

  const isFinalMatch = room.currentRound >= room.settings.totalRounds;
  room.phase = isFinalMatch ? 'match_over' : 'round_over';

  broadcastRoom(room, {
    type: 'game:round_summary',
    standings,
    isFinalMatch,
    room: toRoomSnapshot(room),
  });
}

function removePlayerFromRoom(client: ClientConn): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.sockets.delete(client.id);
  const idx = room.players.findIndex((p) => p.id === client.id);
  if (idx !== -1) {
    const wasHost = room.players[idx].isHost;
    room.players.splice(idx, 1);
    delete room.inputs[client.id];

    if (room.sim) {
      const simPlayer = room.sim.world.players.find((p) => p.id === client.id);
      if (simPlayer) simPlayer.alive = false;
    }

    if (room.snakesBoard) {
      const sIdx = room.snakesBoard.players.findIndex((p) => p.id === client.id);
      if (sIdx !== -1) {
        room.snakesBoard.players.splice(sIdx, 1);
        if (room.snakesBoard.pendingCard?.playerId === client.id) {
          room.snakesBoard.pendingCard = null;
        }
        if (room.snakesBoard.players.length > 0) {
          room.snakesBoard.currentTurnIndex =
            room.snakesBoard.currentTurnIndex % room.snakesBoard.players.length;
          broadcastRoom(room, { type: 'snakes:state', board: room.snakesBoard });
        }
      }
    }

    if (room.players.length === 0) {
      stopRoomTimers(room);
      rooms.delete(room.code);
      return;
    }

    if (wasHost && room.players.length > 0) {
      room.players[0].isHost = true;
      room.players[0].ready = true;
    }

    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
  }
}

function sanitizeGameId(g: unknown): GameId {
  if (g === 'flappy' || g === 'snakes' || g === 'hopper' || g === 'sprint' || g === 'stars') return g;
  return 'flappy';
}

function sanitizeSpeed(s: unknown): SpeedPreset {
  if (s === 'santai' || s === 'standar' || s === 'cepat') return s;
  return 'standar';
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, message: 'Ruang tidak ditemukan.' });
      return;
    }
    res.json({
      exists: true,
      code: room.code,
      roomName: room.settings.roomName,
      gameId: room.settings.gameId,
      playerCount: room.players.length,
      maxPlayers: room.settings.maxPlayers,
      phase: room.phase,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: ClientConn = {
      id: `p_${Date.now().toString(36)}_${nextPlayerSeq++}`,
      ws,
      roomCode: null,
    };

    sendMsg(ws, { type: 'connected', playerId: client.id });

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:create') {
        removePlayerFromRoom(client);
        let code = generateRoomCode(6);
        while (rooms.has(code)) {
          code = generateRoomCode(6);
        }

        const settings: RoomSettings = {
          roomName: (msg.settings?.roomName || '').trim().slice(0, 24) || `Lobi ${code}`,
          gameId: sanitizeGameId(msg.settings?.gameId),
          maxPlayers: Math.max(1, Math.min(8, Number(msg.settings?.maxPlayers) || 8)),
          speed: sanitizeSpeed(msg.settings?.speed),
          totalRounds: [1, 3, 5].includes(Number(msg.settings?.totalRounds))
            ? Number(msg.settings?.totalRounds)
            : 3,
        };

        const hostPlayer: LobbyPlayer = {
          id: client.id,
          name: sanitizeName(msg.name, 1),
          colorIndex: clampColor(msg.colorIndex),
          isHost: true,
          ready: true,
          connected: true,
          cupPoints: 0,
          lastRoundScore: 0,
        };

        const room: ServerRoom = {
          code,
          settings,
          phase: 'waiting',
          currentRound: 1,
          countdownSeconds: 0,
          players: [hostPlayer],
          sockets: new Map([[client.id, ws]]),
          sim: null,
          snakesBoard: null,
          inputs: {},
          tickTimer: null,
          countdownTimer: null,
          lastTickAt: Date.now(),
          broadcastCounter: 0,
        };

        rooms.set(code, room);
        client.roomCode = code;
        sendMsg(ws, { type: 'room:state', room: toRoomSnapshot(room) });
        return;
      }

      if (msg.type === 'room:join') {
        const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'room:error', message: `Kode ruang "${code || '-'}" tidak ditemukan.` });
          return;
        }
        if (room.players.length >= room.settings.maxPlayers) {
          sendMsg(ws, { type: 'room:error', message: `Ruang ${code} sudah penuh (${room.settings.maxPlayers} pemain).` });
          return;
        }
        if (room.phase === 'playing' || room.phase === 'countdown') {
          sendMsg(ws, { type: 'room:error', message: 'Pertandingan sedang berlangsung. Tunggu ronde selesai.' });
          return;
        }

        removePlayerFromRoom(client);
        const player: LobbyPlayer = {
          id: client.id,
          name: sanitizeName(msg.name, room.players.length + 1),
          colorIndex: pickAvailableColor(room, clampColor(msg.colorIndex)),
          isHost: false,
          ready: false,
          connected: true,
          cupPoints: 0,
          lastRoundScore: 0,
        };

        room.players.push(player);
        room.sockets.set(client.id, ws);
        client.roomCode = code;
        broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
        return;
      }

      if (msg.type === 'room:leave') {
        removePlayerFromRoom(client);
        return;
      }

      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const actor = room.players.find((p) => p.id === client.id);
      if (!actor) return;

      if (msg.type === 'room:update_profile') {
        actor.name = sanitizeName(msg.name, 1);
        actor.colorIndex = clampColor(msg.colorIndex);
        broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
        return;
      }

      if (msg.type === 'room:ready') {
        actor.ready = Boolean(msg.ready);
        broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
        return;
      }

      if (msg.type === 'room:update_settings') {
        if (!actor.isHost || room.phase !== 'waiting') return;
        const s = msg.settings || {};
        if (typeof s.roomName === 'string' && s.roomName.trim()) {
          room.settings.roomName = s.roomName.trim().slice(0, 24);
        }
        if (s.gameId) room.settings.gameId = sanitizeGameId(s.gameId);
        if (s.speed) room.settings.speed = sanitizeSpeed(s.speed);
        if (typeof s.maxPlayers === 'number') {
          room.settings.maxPlayers = Math.max(room.players.length, Math.min(8, Math.floor(s.maxPlayers)));
        }
        if (typeof s.totalRounds === 'number' && [1, 3, 5].includes(s.totalRounds)) {
          room.settings.totalRounds = s.totalRounds;
        }
        broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
        return;
      }

      if (msg.type === 'room:kick') {
        if (!actor.isHost || msg.targetId === client.id) return;
        const targetWs = room.sockets.get(msg.targetId);
        const tIdx = room.players.findIndex((p) => p.id === msg.targetId);
        if (tIdx !== -1) {
          room.players.splice(tIdx, 1);
          room.sockets.delete(msg.targetId);
          delete room.inputs[msg.targetId];
          if (targetWs) {
            sendMsg(targetWs, { type: 'room:kicked', message: 'Anda dikeluarkan oleh Host dari ruang lobi.' });
          }
          broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
        }
        return;
      }

      if (msg.type === 'room:start') {
        if (!actor.isHost) return;
        if (room.phase !== 'waiting' && room.phase !== 'match_over') return;
        room.currentRound = 1;
        for (const p of room.players) {
          p.cupPoints = 0;
          p.lastRoundScore = 0;
        }
        startRoundCountdown(room);
        return;
      }

      if (msg.type === 'room:next_round') {
        if (!actor.isHost || room.phase !== 'round_over') return;
        room.currentRound += 1;
        // Cycle games automatically during multi-round Party Cup if players want variety? Keep selected game or let host switch in lobby; here we keep chosen game unless host picks another, crisp and predictable.
        startRoundCountdown(room);
        return;
      }

      if (msg.type === 'room:return_lobby') {
        if (!actor.isHost) return;
        stopRoomTimers(room);
        room.phase = 'waiting';
        room.sim = null;
        room.snakesBoard = null;
        for (const p of room.players) {
          p.ready = p.isHost;
        }
        broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
        return;
      }

      if (msg.type === 'game:input') {
        if (room.phase !== 'playing') return;

        // Authoritative Ular Tangga Truth or Dare actions
        if (room.settings.gameId === 'snakes' && room.snakesBoard) {
          const board = room.snakesBoard;
          if (msg.action === 'roll') {
            rollSnakesDice(board, client.id);
          } else if (msg.action === 'tod_choose' && (msg.choice === 'truth' || msg.choice === 'dare')) {
            chooseTruthOrDare(board, client.id, msg.choice, Math.random, actor.isHost);
          } else if (msg.action === 'tod_done') {
            resolveTruthOrDare(board, client.id, true, actor.isHost);
          } else if (msg.action === 'tod_skip') {
            resolveTruthOrDare(board, client.id, false, actor.isHost);
          } else {
            return;
          }

          broadcastRoom(room, { type: 'snakes:state', board });
          if (board.finished) {
            finishSnakesRound(room);
          }
          return;
        }

        const frame = room.inputs[client.id] || {};
        if (msg.action === 'flap') frame.flapPressed = true;
        if (msg.action === 'jump') frame.jumpPressed = true;
        if (msg.action === 'pump') frame.pumpPressed = true;
        if (msg.action === 'dash') frame.dashPressed = true;
        if (msg.action === 'move') {
          if (typeof msg.moveX === 'number') frame.moveX = Math.max(-1, Math.min(1, msg.moveX));
          if (typeof msg.moveY === 'number') frame.moveY = Math.max(-1, Math.min(1, msg.moveY));
          if (typeof msg.heldLeft === 'boolean') frame.heldLeft = msg.heldLeft;
          if (typeof msg.heldRight === 'boolean') frame.heldRight = msg.heldRight;
        }
        room.inputs[client.id] = frame;
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(client);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Laga Lobi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
