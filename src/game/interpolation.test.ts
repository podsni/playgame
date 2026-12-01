import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WorldInterpolation } from './interpolation';
import { createInitialSim } from './rules';

test('rendering blends irregular snapshots from the current visual position', () => {
  const interpolation = new WorldInterpolation();
  const initial = createInitialSim('flappy', [
    { id: 'self', name: 'Host', colorIndex: 0 },
    { id: 'guest', name: 'Guest', colorIndex: 1 },
  ]).world;
  const second = structuredClone(initial);
  second.elapsed = 0.1;
  second.players.forEach(player => player.x += 100);
  second.worldScroll = 20;
  const third = structuredClone(second);
  third.elapsed = 0.16;
  third.players.forEach(player => player.x += 50);

  interpolation.sample(initial, 0, 'self', 'round 1');
  const start = interpolation.sample(second, 100, 'self', 'round 1');
  assert.equal(start?.players[1].x, initial.players[1].x);
  assert.equal(start?.worldScroll, 0);

  const midway = interpolation.sample(second, 140, 'self', 'round 1');
  const myAdvance = midway!.players[0].x - initial.players[0].x;
  const guestAdvance = midway!.players[1].x - initial.players[1].x;
  assert.ok(myAdvance > guestAdvance && guestAdvance > 0);
  assert.ok(guestAdvance < 100);
  const beforeUpdate = interpolation.sample(second, 160, 'self', 'round 1')!.players[1].x;
  assert.equal(interpolation.sample(third, 160, 'self', 'round 1')?.players[1].x, beforeUpdate);
  assert.equal(interpolation.sample(third, 270, 'self', 'round 1')?.players[1].x, third.players[1].x);
  assert.equal(second.players[1].x, initial.players[1].x + 100);

  const reset = interpolation.sample(initial, 300, 'self', 'round 2');
  assert.equal(reset?.players[1].x, initial.players[1].x);
});
