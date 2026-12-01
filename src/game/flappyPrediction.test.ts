import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FlappyPrediction } from './flappyPrediction';
import { createInitialSim, FLAPPY_FLAP_VELOCITY } from './rules';

function worldAt(elapsed = 1) {
  const { world } = createInitialSim('flappy', [
    { id: 'self', name: 'Pemain', colorIndex: 0 },
    { id: 'guest', name: 'Teman', colorIndex: 1 },
  ]);
  world.elapsed = elapsed;
  world.worldScroll = 100;
  world.pipes.push({
    id: 1, x: 500, width: 68, gapY: 250, gapHeight: 155, passedBy: [],
    moving: false, movePhase: 0, moveAmp: 0, ringY: null, ringTakenBy: [],
  });
  return world;
}

test('a local tap predicts a flap before any new server snapshot', () => {
  const view = new FlappyPrediction();
  const world = worldAt();
  const before = view.sample(world, world, 100, 'self', 'round A', 'standar');
  const startY = before.players[0].y;
  view.tap(1, 108, 'round A');
  const next = view.sample(world, world, 145, 'self', 'round A', 'standar');
  assert.ok(next.players[0].y < startY);
  assert.ok(next.players[0].vy < 0);
  assert.ok(next.players[0].flapImpulseAt > 0);
  assert.equal(world.players[0].flapImpulseAt, 0);
  assert.equal(next.players[1], world.players[1]);
  assert.equal(next.players[0].score, world.players[0].score);
  assert.ok(next.pipes[0].x < world.pipes[0].x);
});

test('flap acknowledgement reconciles smoothly and collisions remain authoritative', () => {
  const view = new FlappyPrediction();
  const original = worldAt();
  view.sample(original, original, 100, 'self', 'round A', 'standar');
  view.tap(5, 120, 'round A');
  const pendingY = view.sample(original, original, 150, 'self', 'round A', 'standar').players[0].y;

  const confirmed = worldAt(1.05);
  confirmed.players[0].lastFlapId = 5;
  confirmed.players[0].flapImpulseAt = 1.05;
  confirmed.players[0].vy = FLAPPY_FLAP_VELOCITY;
  const reconciled = view.sample(confirmed, confirmed, 151, 'self', 'round A', 'standar');
  assert.ok(Math.abs(reconciled.players[0].y - pendingY) < 6);
  assert.equal(reconciled.players[0].lastFlapId, 5);

  const hit = structuredClone(confirmed);
  hit.elapsed += 0.03;
  hit.players[0].alive = false;
  const landed = view.sample(hit, hit, 181, 'self', 'round A', 'standar');
  assert.equal(landed.players[0].alive, false);
  const newRound = worldAt(0);
  const reset = view.sample(newRound, newRound, 190, 'self', 'round B', 'standar');
  assert.equal(reset.players[0].flapImpulseAt, 0);
});

test('pipes advance between snapshots and stop extrapolating during a long outage', () => {
  const view = new FlappyPrediction();
  const world = worldAt();
  const start = view.sample(world, world, 0, 'self', 'round A', 'standar').pipes[0].x;
  const moving = view.sample(world, world, 150, 'self', 'round A', 'standar').pipes[0].x;
  const frozen = view.sample(world, world, 600, 'self', 'round A', 'standar').pipes[0].x;
  assert.ok(start > moving && moving > frozen);
  assert.equal(view.sample(world, world, 900, 'self', 'round A', 'standar').pipes[0].x, frozen);
  view.tap(1, 902, 'round A');
  assert.ok(view.sample(world, world, 930, 'self', 'round A', 'standar').players[0].vy < 0);
});
