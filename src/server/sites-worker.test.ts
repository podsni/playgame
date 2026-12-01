import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { ClientMessage, GameId, ServerMessage } from '../shared/protocol';
import worker, { type SyncResponse } from './sites-worker';

function createHarness() {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../../drizzle/0000_rooms.sql', import.meta.url), 'utf8'));
  const env: Parameters<typeof worker.fetch>[1] = {
    DB: {
      prepare(sql: string) {
        const statement = database.prepare(sql);
        let values: Array<string | number> = [];
        const adapter = {
          bind(...params: Array<string | number>) {
            values = params;
            return adapter;
          },
          async first<T>() { return (statement.get(...values) as T | undefined) ?? null; },
          async run() { return { meta: { changes: Number(statement.run(...values).changes) } }; },
        };
        return adapter;
      },
    },
    ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
  };

  function client(number: number) {
    const token = number.toString(16).padStart(32, '0');
    let sequence = 0;
    const request = (code: string, actions: ClientMessage[], requestSequence: number, inputRound?: number) => worker.fetch(
      new Request(`https://playgame.test/api/rooms/${code}/sync`, {
        method: 'POST',
        body: JSON.stringify({ token, sequence: requestSequence, actions, inputRound }),
      }), env);
    return Object.assign(
      (code: string, ...actions: ClientMessage[]) => request(code, actions, ++sequence),
      { input: (code: string, round: number, inputSequence: number, ...actions: ClientMessage[]) =>
          request(code, actions, inputSequence, round) },
    );
  }

  return { client, close: () => database.close() };
}

function create(gameId: GameId, maxPlayers = 8): ClientMessage {
  return { type: 'room:create', name: 'Host', colorIndex: 0, settings: { gameId, maxPlayers } };
}

function join(code: string, name: string): ClientMessage {
  return { type: 'room:join', code, name, colorIndex: 0 };
}

async function read(response: Response) {
  const state = await response.json();
  assert.equal(response.status, 200, JSON.stringify(state));
  return state as SyncResponse;
}

function message<Type extends ServerMessage['type']>(state: SyncResponse, type: Type) {
  const result = state.messages.find(entry => entry.type === type);
  assert.ok(result, `Expected ${type} in ${state.messages.map(entry => entry.type).join(', ')}`);
  return result as Extract<ServerMessage, { type: Type }>;
}

test('eight simultaneous players share one room, turns, and host migration', async () => {
  const harness = createHarness();
  try {
    const code = 'PL4Y23';
    const host = harness.client(1);
    const guests = Array.from({ length: 7 }, (_, index) => harness.client(index + 2));
    const initial = await read(await host(code, create('snakes')));
    const players = await Promise.all(guests.map(async (guest, index) =>
      read(await guest(code, join(code, `Teman ${index + 1}`))),
    ));
    const lobby = message(await read(await host(code)), 'room:state').room;
    assert.equal(lobby.players.length, 8);
    assert.equal(new Set(lobby.players.map(player => player.colorIndex)).size, 8);
    assert.equal((await harness.client(9)(code, join(code, 'Lebih'))).status, 409);

    const unauthorized = await read(await guests[0](code, { type: 'room:start' }));
    assert.equal(message(unauthorized, 'room:state').room.phase, 'waiting');
    const started = await read(await host(code, { type: 'room:start' }));
    assert.equal(message(started, 'snakes:state').board.players.length, 8);
    const blockedRoll = await read(await guests[0](code, { type: 'game:input', action: 'roll' }));
    assert.equal(message(blockedRoll, 'snakes:state').board.rollSeq, 0);

    const rolled = await read(await host(code, { type: 'game:input', action: 'roll' }));
    const board = message(rolled, 'snakes:state').board;
    assert.equal(board.rollSeq, 1);
    assert.equal(board.lastRollerId, initial.playerId);
    const refreshed = await read(await harness.client(2)(code));
    assert.equal(refreshed.playerId, players[0].playerId);
    assert.deepEqual(message(refreshed, 'snakes:state').board, board);

    const beforeLeave = board.players[board.currentTurnIndex].id;
    await read(await host(code, { type: 'room:leave' }));
    const afterLeave = await read(await guests[0](code));
    const movedBoard = message(afterLeave, 'snakes:state').board;
    const movedRoom = message(afterLeave, 'room:state').room;
    assert.equal(movedBoard.players.length, 7);
    assert.equal(movedRoom.players[0].isHost, true);
    if (beforeLeave !== initial.playerId) {
      assert.equal(movedBoard.players[movedBoard.currentTurnIndex].id, beforeLeave);
    }
  } finally {
    harness.close();
  }
});

test('a room capped at one starts and synchronizes every arcade game', async () => {
  const harness = createHarness();
  try {
    const code = 'S8L234';
    const host = harness.client(1);
    await read(await host(code, create('flappy', 1)));
    assert.equal((await harness.client(2)(code, join(code, 'Tamu'))).status, 409);
    const games: GameId[] = ['flappy', 'hopper', 'sprint', 'stars'];
    for (const gameId of games) {
      await read(await host(code, { type: 'room:update_settings', settings: { gameId } }));
      const state = await read(await host(code, { type: 'room:start' }));
      assert.equal(message(state, 'room:state').room.phase, 'countdown');
      const { world } = message(state, 'game:state');
      assert.equal(world.gameId, gameId);
      assert.equal(world.players.length, 1);
      assert.ok(Number.isFinite(world.players[0].x));
      await read(await host(code, { type: 'room:return_lobby' }));
    }
  } finally {
    harness.close();
  }
});

test('arcade input is independent of sync, idempotent, and expires with its round', async t => {
  const harness = createHarness();
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  try {
    const host = harness.client(1);
    const code = 'F4ST34';
    await read(await host(code, create('flappy', 1)));
    const started = await read(await host(code, { type: 'room:start' }));
    const round = message(started, 'room:state').room.roundStartedAt;
    assert.equal(round, now);
    now += 2600;
    const active = await read(await host(code));
    assert.equal(message(active, 'room:state').room.phase, 'playing');

    const flap: ClientMessage = { type: 'game:input', action: 'flap' };
    const sent = await host.input(code, round!, 100, flap);
    assert.equal(sent.status, 204);
    now += 100;
    const applied = await read(await host(code));
    const firstFlap = message(applied, 'game:state').world.players[0].flapImpulseAt;
    assert.ok(firstFlap > 0);
    assert.equal((await host.input(code, round!, 100, flap)).status, 204);
    now += 100;
    const deduped = await read(await host(code));
    assert.equal(message(deduped, 'game:state').world.players[0].flapImpulseAt, firstFlap);

    const waiting = await read(await host(code, { type: 'room:return_lobby' }));
    assert.equal(message(waiting, 'room:state').room.phase, 'waiting');
    await read(await host(code, { type: 'room:start' }));
    now += 2600;
    await read(await host(code));
    assert.equal((await host.input(code, round!, 101, flap)).status, 204);
    now += 100;
    const restarted = await read(await host(code));
    assert.equal(message(restarted, 'game:state').world.players[0].flapImpulseAt, 0);
  } finally {
    harness.close();
  }
});

test('two Flappy presses are applied before the next poll and delayed presses cannot replay', async t => {
  const harness = createHarness();
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  try {
    const host = harness.client(1);
    const code = 'FLAP34';
    await read(await host(code, create('flappy', 1)));
    const started = await read(await host(code, { type: 'room:start' }));
    const round = message(started, 'room:state').room.roundStartedAt!;
    now += 2580;
    await read(await host(code));

    now += 40;
    assert.equal((await host.input(code, round, 100, { type: 'game:input', action: 'flap', flapId: 10 })).status, 204);
    now += 65;
    assert.equal((await host.input(code, round, 101, { type: 'game:input', action: 'flap', flapId: 11 })).status, 204);
    now += 10;
    assert.equal((await host.input(code, round, 102, { type: 'game:input', action: 'flap', flapId: 10 })).status, 204);

    const view = await read(await host(code));
    const bird = message(view, 'game:state').world.players[0];
    assert.equal(bird.lastFlapId, 11);
    assert.equal(view.messages.filter(value => value.type === 'game:event' && value.kind === 'flap').length, 2);
  } finally {
    harness.close();
  }
});
