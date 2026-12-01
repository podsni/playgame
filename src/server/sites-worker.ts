import type { ClientMessage, ServerMessage } from '../shared/protocol';
import {
  addPlayer, advanceRoom, applyAction, createRoom, removePlayer,
  roomMessages, snapshot, type Room,
} from './room';

interface Statement {
  bind(...values: Array<string | number>): Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}

interface Env {
  DB: { prepare(sql: string): Statement };
  ASSETS: { fetch(request: Request): Promise<Response> };
}

interface Member {
  seen: number;
  sequence: number;
  inputSequence?: number;
}

interface StoredRoom {
  room: Room;
  members: Record<string, Member>;
}

interface RoomRow {
  revision: number;
  data: string;
}

interface SyncRequest {
  token: string;
  revision?: number;
  sinceEvent?: number;
  sequence?: number;
  actions?: ClientMessage[];
  inputRound?: number;
}

export interface SyncResponse {
  revision: number;
  eventSequence: number;
  playerId: string;
  messages: ServerMessage[];
}

const ROOM_TTL = 30 * 60_000;
const MEMBER_TTL = 95_000;
const PRESENCE_INTERVAL = 12_000;
const MAX_REQUEST_BYTES = 8192;
const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
const SESSION_TOKEN = /^[a-f0-9]{32}$/;

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
}

function problem(message: string, status: number) {
  return json({ message }, status);
}

async function syncRoom(request: Request, db: Env['DB'], code: string) {
  if (request.headers.has('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) {
    return problem('Asal permintaan tidak valid.', 403);
  }

  let payload: SyncRequest;
  try {
    if (!request.body) return problem('Permintaan tidak lengkap.', 400);
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let body = '';
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return problem('Permintaan terlalu besar.', 413);
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    payload = JSON.parse(body + decoder.decode());
  } catch {
    return problem('Permintaan tidak valid.', 400);
  }

  const { token, revision, sinceEvent = 0, sequence = 0, actions = [], inputRound } = payload ?? {};
  if (typeof token !== 'string' || !SESSION_TOKEN.test(token) ||
      !Array.isArray(actions) || actions.length > 12 ||
      actions.some(action => !action || typeof action.type !== 'string') ||
      (actions.length > 0 && (!Number.isSafeInteger(sequence) || sequence <= 0))) {
    return problem('Sesi atau aksi pemain tidak valid.', 400);
  }

  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const playerId = 'p_' + Array.from(new Uint8Array(hash).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
  const cursor = Number.isSafeInteger(sinceEvent) && sinceEvent >= 0 ? sinceEvent : 0;
  const first = actions[0];
  const inputOnly = inputRound !== undefined;
  if (inputOnly && (!Number.isSafeInteger(inputRound) || !actions.length ||
      actions.some(action => action.type !== 'game:input' ||
        !['flap', 'jump', 'pump', 'dash', 'move'].includes(action.action)))) {
    return problem('Aksi permainan tidak valid.', 400);
  }

  for (let attempt = 0; attempt < 12; attempt++) {
    const now = Date.now();
    const row = await db.prepare('SELECT revision, data FROM playgame_rooms WHERE code = ? AND expires_at > ?')
      .bind(code, now).first<RoomRow>();

    if (!row) {
      if (first?.type !== 'room:create') return problem(`Ruang ${code} sudah berakhir atau tidak ditemukan.`, 404);
      const room = createRoom(code, playerId, first);
      const data: StoredRoom = { room, members: { [playerId]: { seen: now, sequence } } };
      const inserted = await db.prepare(
        'INSERT INTO playgame_rooms (code, expires_at, data) VALUES (?, ?, ?) ON CONFLICT(code) DO NOTHING',
      ).bind(code, now + ROOM_TTL, JSON.stringify(data)).run();
      if (!inserted.meta.changes) {
        const existing = await db.prepare('SELECT expires_at FROM playgame_rooms WHERE code = ?')
          .bind(code).first<{ expires_at: number }>();
        if (existing && existing.expires_at <= now) return problem('Kode ruang sedang digunakan. Buat ruang kembali.', 409);
        continue;
      }

      // Bound expired rows without requiring a scheduled job.
      await db.prepare('DELETE FROM playgame_rooms WHERE code IN (SELECT code FROM playgame_rooms WHERE expires_at <= ? LIMIT 32)')
        .bind(now).run();
      return json({ revision: 0, eventSequence: 0, playerId, messages: roomMessages(room, cursor) });
    }

    const { room, members } = JSON.parse(row.data) as StoredRoom;
    let dirty = false;
    for (const [id, member] of Object.entries(members)) {
      if (id === playerId || now - member.seen < MEMBER_TTL) continue;
      delete members[id];
      dirty = removePlayer(room, id) || dirty;
    }

    if (first?.type === 'room:create' && !members[playerId]) {
      return problem('Kode ruang sedang digunakan. Buat ruang kembali.', 409);
    }
    if (!members[playerId] && first?.type === 'room:join') {
      if (room.players.length === 0) return problem(`Ruang ${code} sudah berakhir.`, 404);
      const error = addPlayer(room, playerId, first.name, first.colorIndex);
      if (error) return problem(error, 409);
      members[playerId] = { seen: now, sequence };
      dirty = true;
    }
    if (!members[playerId]) return problem('Sesi di ruang ini sudah berakhir.', 410);

    const member = members[playerId];
    if (now - member.seen >= PRESENCE_INTERVAL) {
      member.seen = now;
      dirty = true;
    }

    if (inputOnly) {
      if (room.phase === 'playing' && !room.board && room.roundStartedAt === inputRound &&
          sequence > (member.inputSequence ?? 0)) {
        for (const action of actions) applyAction(room, playerId, action, now);
        member.inputSequence = sequence;
        dirty = true;
      }
    } else if (actions.length && sequence > member.sequence) {
      for (const action of actions) applyAction(room, playerId, action, now);
      member.sequence = sequence;
      for (const id of Object.keys(members)) {
        if (!room.players.some(player => player.id === id)) delete members[id];
      }
      dirty = true;
    }

    const host = room.players.find(player => player.isHost);
    if (!inputOnly && (host?.id === playerId || now - room.lastTickAt >= 180)) {
      dirty = advanceRoom(room, now) || dirty;
    }

    if (dirty) {
      const result = room.players.length
        ? await db.prepare('UPDATE playgame_rooms SET revision = revision + 1, data = ?, expires_at = ? WHERE code = ? AND revision = ?')
          .bind(JSON.stringify({ room, members }), now + ROOM_TTL, code, row.revision).run()
        : await db.prepare('DELETE FROM playgame_rooms WHERE code = ? AND revision = ?')
          .bind(code, row.revision).run();
      if (!result.meta.changes) continue;
    }

    if (inputOnly) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    const nextRevision = row.revision + Number(dirty);
    const messages = revision === nextRevision ? [] : roomMessages(room, cursor);
    return json({ revision: nextRevision, eventSequence: room.eventSequence, playerId, messages } satisfies SyncResponse);
  }
  return problem('Ruang sedang sibuk. Mencoba menyambung kembali…', 503);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/api/health') return json({ ok: true });
    const match = /^\/api\/rooms\/([A-Z0-9]+)(\/sync)?$/.exec(path);
    if (match && ROOM_CODE.test(match[1])) {
      try {
        const [, code, sync] = match;
        if (sync && request.method === 'POST') return await syncRoom(request, env.DB, code);
        if (!sync && request.method === 'GET') {
          const row = await env.DB.prepare('SELECT data FROM playgame_rooms WHERE code = ? AND expires_at > ?')
            .bind(code, Date.now()).first<Pick<RoomRow, 'data'>>();
          if (!row) return json({ exists: false }, 404);
          const room = snapshot((JSON.parse(row.data) as StoredRoom).room);
          return json({
            exists: true, code, roomName: room.settings.roomName, gameId: room.settings.gameId,
            playerCount: room.players.length, maxPlayers: room.settings.maxPlayers, phase: room.phase,
          });
        }
        return problem('Metode tidak didukung.', 405);
      } catch (error) {
        console.error('Playgame room request failed', error);
        return problem('Ruang permainan sementara tidak tersedia.', 503);
      }
    }
    if (path.startsWith('/api/')) return problem('Alamat API tidak ditemukan.', 404);
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404 || request.method !== 'GET' || !request.headers.get('Accept')?.includes('text/html')) {
      return response;
    }
    return env.ASSETS.fetch(new Request(new URL('/', request.url), request));
  },
};
