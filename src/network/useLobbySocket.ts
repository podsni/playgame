import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientMessage,
  GameWorldSnapshot,
  RoomSettings,
  RoomSnapshot,
  RoundStanding,
  ServerMessage,
  SnakesBoardState,
} from '../shared/protocol';

export interface GameNetEvent {
  kind: 'flap' | 'score' | 'hit' | 'dash' | 'boost' | 'overheat';
  playerId: string;
  x: number;
  y: number;
}

export interface UseLobbySocketResult {
  connected: boolean;
  playerId: string | null;
  room: RoomSnapshot | null;
  error: string | null;
  roundStandings: RoundStanding[] | null;
  isFinalMatch: boolean;
  snakesBoard: SnakesBoardState | null;
  worldRef: React.MutableRefObject<GameWorldSnapshot | null>;
  setOnGameEvent: (cb: ((ev: GameNetEvent) => void) | null) => void;
  clearError: () => void;
  createRoom: (name: string, colorIndex: number, settings: Partial<RoomSettings>) => void;
  joinRoom: (code: string, name: string, colorIndex: number) => void;
  leaveRoom: () => void;
  updateProfile: (name: string, colorIndex: number) => void;
  setReady: (ready: boolean) => void;
  updateSettings: (settings: Partial<RoomSettings>) => void;
  kickPlayer: (targetId: string) => void;
  startMatch: () => void;
  nextRound: () => void;
  returnLobby: () => void;
  sendInput: (msg: Extract<ClientMessage, { type: 'game:input' }>) => void;
}

export function useLobbySocket(enabled: boolean): UseLobbySocketResult {
  const [connected, setConnected] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roundStandings, setRoundStandings] = useState<RoundStanding[] | null>(null);
  const [isFinalMatch, setIsFinalMatch] = useState(false);
  const [snakesBoard, setSnakesBoard] = useState<SnakesBoardState | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingQueueRef = useRef<ClientMessage[]>([]);
  const worldRef = useRef<GameWorldSnapshot | null>(null);
  const eventCbRef = useRef<((ev: GameNetEvent) => void) | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sendRaw = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      if (msg.type !== 'game:input') {
        pendingQueueRef.current.push(msg);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setConnected(true);
        setError(null);
        const queued = pendingQueueRef.current.splice(0);
        for (const q of queued) {
          ws.send(JSON.stringify(q));
        }
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'connected') {
          setPlayerId(msg.playerId);
        } else if (msg.type === 'room:state') {
          setRoom(msg.room);
          setError(null);
          if (msg.room.phase === 'waiting' || msg.room.phase === 'countdown') {
            setRoundStandings(null);
            setIsFinalMatch(false);
            if (msg.room.phase === 'waiting') setSnakesBoard(null);
          }
        } else if (msg.type === 'room:error') {
          setError(msg.message);
        } else if (msg.type === 'room:kicked') {
          setRoom(null);
          worldRef.current = null;
          setSnakesBoard(null);
          setError(msg.message);
        } else if (msg.type === 'game:state') {
          worldRef.current = msg.world;
        } else if (msg.type === 'snakes:state') {
          setSnakesBoard(msg.board);
        } else if (msg.type === 'game:event') {
          eventCbRef.current?.({
            kind: msg.kind,
            playerId: msg.playerId,
            x: msg.x,
            y: msg.y,
          });
        } else if (msg.type === 'game:round_summary') {
          setRoom(msg.room);
          setRoundStandings(msg.standings);
          setIsFinalMatch(msg.isFinalMatch);
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnected(false);
        wsRef.current = null;
        reconnectTimerRef.current = setTimeout(connect, 1500);
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled]);

  const setOnGameEvent = useCallback((cb: ((ev: GameNetEvent) => void) | null) => {
    eventCbRef.current = cb;
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const createRoom = useCallback(
    (name: string, colorIndex: number, settings: Partial<RoomSettings>) => {
      setError(null);
      sendRaw({ type: 'room:create', name, colorIndex, settings });
    },
    [sendRaw],
  );

  const joinRoom = useCallback(
    (code: string, name: string, colorIndex: number) => {
      setError(null);
      sendRaw({ type: 'room:join', code, name, colorIndex });
    },
    [sendRaw],
  );

  const leaveRoom = useCallback(() => {
    sendRaw({ type: 'room:leave' });
    setRoom(null);
    worldRef.current = null;
    setSnakesBoard(null);
    setRoundStandings(null);
  }, [sendRaw]);

  const updateProfile = useCallback(
    (name: string, colorIndex: number) => {
      sendRaw({ type: 'room:update_profile', name, colorIndex });
    },
    [sendRaw],
  );

  const setReady = useCallback(
    (ready: boolean) => {
      sendRaw({ type: 'room:ready', ready });
    },
    [sendRaw],
  );

  const updateSettings = useCallback(
    (settings: Partial<RoomSettings>) => {
      sendRaw({ type: 'room:update_settings', settings });
    },
    [sendRaw],
  );

  const kickPlayer = useCallback(
    (targetId: string) => {
      sendRaw({ type: 'room:kick', targetId });
    },
    [sendRaw],
  );

  const startMatch = useCallback(() => {
    sendRaw({ type: 'room:start' });
  }, [sendRaw]);

  const nextRound = useCallback(() => {
    sendRaw({ type: 'room:next_round' });
  }, [sendRaw]);

  const returnLobby = useCallback(() => {
    sendRaw({ type: 'room:return_lobby' });
    setSnakesBoard(null);
    setRoundStandings(null);
  }, [sendRaw]);

  const sendInput = useCallback(
    (msg: Extract<ClientMessage, { type: 'game:input' }>) => {
      sendRaw(msg);
    },
    [sendRaw],
  );

  return {
    connected,
    playerId,
    room,
    error,
    roundStandings,
    isFinalMatch,
    snakesBoard,
    worldRef,
    setOnGameEvent,
    clearError,
    createRoom,
    joinRoom,
    leaveRoom,
    updateProfile,
    setReady,
    updateSettings,
    kickPlayer,
    startMatch,
    nextRound,
    returnLobby,
    sendInput,
  };
}
