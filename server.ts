import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { WebSocketServer, WebSocket } from 'ws';
import { generateRoomCode } from './src/game/rules';
import type { ClientMessage, ServerMessage } from './src/shared/protocol';
import {
  addPlayer, advanceRoom, applyAction, createRoom, removePlayer,
  roomMessages, snapshot, TICK_MS, type Room,
} from './src/server/room';

interface LiveRoom {
  room: Room;
  clients: Map<string, Client>;
  lastEvent: number;
}

interface Client {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

const root = path.dirname(fileURLToPath(import.meta.url));
const rooms = new Map<string, LiveRoom>();

function send(client: Client, message: ServerMessage) {
  if (client.ws.readyState === WebSocket.OPEN) client.ws.send(JSON.stringify(message));
}

function publish(live: LiveRoom) {
  for (const message of roomMessages(live.room, live.lastEvent)) {
    const data = JSON.stringify(message);
    for (const client of live.clients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) client.ws.send(data);
    }
  }
  live.lastEvent = live.room.eventSequence;
}

function leave(client: Client) {
  const live = rooms.get(client.roomCode ?? '');
  client.roomCode = null;
  if (!live) return;
  live.clients.delete(client.id);
  removePlayer(live.room, client.id);
  if (live.clients.size) publish(live);
  else rooms.delete(live.room.code);
}

function handleMessage(client: Client, message: ClientMessage) {
  if (message.type === 'room:create') {
    leave(client);
    let code = generateRoomCode();
    while (rooms.has(code)) code = generateRoomCode();
    const room = createRoom(code, client.id, message);
    const live: LiveRoom = { room, clients: new Map([[client.id, client]]), lastEvent: 0 };
    rooms.set(code, live);
    client.roomCode = code;
    publish(live);
    return;
  }
  if (message.type === 'room:join') {
    const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
    const live = rooms.get(code);
    if (!live) {
      send(client, { type: 'room:error', message: `Kode ruang "${code || '-'}" tidak ditemukan.` });
      return;
    }
    const error = addPlayer(live.room, client.id, message.name, message.colorIndex);
    if (error) {
      send(client, { type: 'room:error', message: error });
      return;
    }
    if (client.roomCode !== code) {
      leave(client);
      client.roomCode = code;
      live.clients.set(client.id, client);
    }
    publish(live);
    return;
  }
  if (message.type === 'room:leave') {
    leave(client);
    return;
  }

  const live = rooms.get(client.roomCode ?? '');
  if (!live) return;
  applyAction(live.room, client.id, message, Date.now());
  if (message.type === 'room:kick') {
    const target = live.clients.get(message.targetId);
    if (target && !live.room.players.some(player => player.id === target.id)) {
      target.roomCode = null;
      live.clients.delete(target.id);
      send(target, { type: 'room:kicked', message: 'Anda dikeluarkan oleh Host dari ruang lobi.' });
    }
  }
  if (message.type !== 'game:input' || live.room.board) publish(live);
}

async function startServer() {
  const app = express();
  app.get('/api/health', (_req, res) => res.json({ ok: true, activeRooms: rooms.size }));
  app.get('/api/rooms/:code', (req, res) => {
    const live = rooms.get(req.params.code.trim().toUpperCase());
    if (!live) return res.status(404).json({ exists: false, message: 'Ruang tidak ditemukan.' });
    const { code, settings, players, phase } = snapshot(live.room);
    return res.json({
      exists: true, code, roomName: settings.roomName, gameId: settings.gameId,
      playerCount: players.length, maxPlayers: settings.maxPlayers, phase,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192 });
  wss.on('connection', (ws) => {
    const client: Client = { id: `p_${crypto.randomUUID()}`, ws, roomCode: null };
    send(client, { type: 'connected', playerId: client.id });
    ws.on('message', raw => {
      let message: ClientMessage;
      try {
        message = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (message && typeof message.type === 'string') handleMessage(client, message);
    });
    ws.on('error', () => leave(client));
    ws.on('close', () => leave(client));
  });

  setInterval(() => {
    const now = Date.now();
    for (const live of rooms.values()) {
      if (advanceRoom(live.room, now)) publish(live);
    }
  }, TICK_MS).unref();

  if (process.env.NODE_ENV === 'production' || process.argv.includes('--production')) {
    const dist = path.join(root, 'dist');
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  const { values } = parseArgs({
    strict: false,
    options: { host: { type: 'string' }, port: { type: 'string' } },
  });
  const port = Number(values.port ?? process.env.PORT) || 3000;
  const host = typeof values.host === 'string' ? values.host : '0.0.0.0';
  server.listen(port, host, () => {
    console.log(`Playgame server running on http://${host}:${port}`);
  });
}

startServer().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
