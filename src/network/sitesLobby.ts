import { generateRoomCode } from '../game/rules';
import type { ClientMessage, ServerMessage } from '../shared/protocol';
import type { SyncResponse } from '../server/sites-worker';

const SESSION_KEY = 'playgame_room_session';

interface RoomSession {
  code: string;
  token: string;
}

export function readRoomSession(): RoomSession | null {
  if (import.meta.env.MODE !== 'sites') return null;
  try {
    const stored = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null') as RoomSession | null;
    const invitedCode = new URLSearchParams(location.search).get('room')?.trim().toUpperCase();
    if (stored?.code && stored.token && (!invitedCode || invitedCode === stored.code)) return stored;
  } catch {
    // Private browsing can disable session storage.
  }
  return null;
}

function saveSession(value: RoomSession | null) {
  try {
    if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // An active room can still be played without storage.
  }
}

function createSession(code: string): RoomSession {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const token = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return { code, token };
}

function makeCode() {
  return generateRoomCode(6, () => crypto.getRandomValues(new Uint32Array(1))[0] / 0x1_0000_0000);
}

interface Callbacks {
  connection: (connected: boolean) => void;
  receive: (message: ServerMessage) => void;
}

interface Batch {
  sequence: number;
  actions: ClientMessage[];
}

export function connectSitesLobby({ connection, receive }: Callbacks) {
  let session = readRoomSession();
  let phase = '';
  let game = '';
  let revision = -1;
  let sinceEvent = 0;
  let playerId = '';
  let sequence = 0;
  let queue: ClientMessage[] = [];
  let batch: Batch | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let closed = false;
  let connected = false;

  function setConnection(value: boolean) {
    if (connected === value) return;
    connected = value;
    connection(value);
  }

  function nextSequence() {
    sequence = Math.max(sequence + 1, Date.now() * 1000);
    return sequence;
  }

  function resetRoom() {
    clearTimeout(timer);
    controller?.abort();
    controller = undefined;
    session = null;
    revision = -1;
    sinceEvent = 0;
    playerId = '';
    phase = game = '';
    queue = [];
    batch = null;
    saveSession(null);
  }

  async function requestRoom(current: RoomSession, pending: Batch | null, signal?: AbortSignal) {
    const localPoll = pending || { actions: [], sequence: 0 };
    return await fetch(`/api/rooms/${encodeURIComponent(current.code)}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: current.token, revision, sinceEvent, ...localPoll }),
      signal,
      keepalive: pending?.actions[0]?.type === 'room:leave',
    });
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!closed && !controller) timer = setTimeout(() => void sync(), delay);
  }

  async function sync() {
    if (closed || controller) return;
    const active = new AbortController();
    controller = active;
    const timeout = setTimeout(() => active.abort(), 9000);
    const current = session;
    let delay = 600;
    try {
      if (!current) {
        const response = await fetch('/api/health', { cache: 'no-store', signal: active.signal });
        if (!response.ok) throw new Error('Layanan ruang belum siap.');
        if (controller === active) setConnection(true);
        return;
      }

      if (!batch && queue.length) batch = { sequence: nextSequence(), actions: queue.splice(0, 12) };
      const response = await requestRoom(current, batch, active.signal);
      const payload = await response.json();
      if (controller !== active) return;
      if (response.status >= 500 || response.status === 429) throw new Error(payload.message);
      setConnection(true);
      if (!response.ok) {
        const expired = response.status === 410 || response.status === 404;
        const wasInRoom = playerId !== '';
        resetRoom();
        receive({
          type: expired && wasInRoom ? 'room:kicked' : 'room:error',
          message: payload.message || 'Gagal masuk ruang.',
        });
        return;
      }

      const data = payload as SyncResponse;
      if (!data.playerId || !Array.isArray(data.messages)) throw new Error('Respons ruang tidak valid.');
      batch = null;
      revision = data.revision;
      sinceEvent = data.eventSequence;
      if (playerId !== data.playerId) {
        playerId = data.playerId;
        saveSession(current);
        receive({ type: 'connected', playerId });
      }
      for (const message of data.messages) {
        if (message.type === 'room:state' || message.type === 'game:round_summary') {
          phase = message.room.phase;
          game = message.room.settings.gameId;
        }
        receive(message);
      }
      delay = phase === 'countdown' || (phase === 'playing' && game !== 'snakes') ? 75
        : phase === 'playing' ? 240 : 500;
    } catch {
      if (controller !== active || closed) return;
      setConnection(false);
      delay = 900;
    } finally {
      clearTimeout(timeout);
      if (controller === active) {
        controller = undefined;
        if (session || !connected) schedule(queue.length && connected ? 0 : delay);
      }
    }
  }

  schedule(0);
  return {
    send(message: ClientMessage) {
      if (message.type === 'room:leave') {
        const current = session;
        if (current) {
          void requestRoom(current, { sequence: nextSequence(), actions: [message] }).catch(() => {});
        }
        resetRoom();
        if (!connected) schedule(0);
        return;
      }
      if (message.type === 'room:create' || message.type === 'room:join') {
        if (session) return;
        clearTimeout(timer);
        controller?.abort();
        controller = undefined;
        session = createSession(message.type === 'room:create' ? makeCode() : message.code);
      }
      if (!session) return;
      if (message.type === 'game:input' && message.action === 'move') {
        queue = queue.filter(action => action.type !== 'game:input' || action.action !== 'move');
      }
      if (queue.length < 48) queue.push(message);
      schedule(0);
    },
    close() {
      closed = true;
      clearTimeout(timer);
      controller?.abort();
      controller = undefined;
    },
  };
}
