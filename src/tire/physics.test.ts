import assert from 'node:assert/strict';
import test from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import { courseObstacles, createField, dailySeed, tires } from './course';
import { Downhill, STEP, initializePhysics } from './physics';

await initializePhysics();

test('the daily track is reproducible and the collider follows the terrain', () => {
  const seed = dailySeed('2026-12-02');
  const field = createField(seed);
  assert.deepEqual(courseObstacles(seed), courseObstacles(seed));
  assert.notEqual(field.height(-43,715), createField(dailySeed('2026-12-03')).height(-43,715));
  const physics = new Downhill(field, []);
  try {
    for (const [x,z] of [[-55,4],[-2,205],[46,757],[10,951]]) {
      const ray = new RAPIER.Ray({ x, y: 300, z }, { x: 0, y: -1, z: 0 });
      const surface = 300 - physics.ground.castRay(ray, 500, true);
      assert.ok(Math.abs(surface - field.height(x,z)) < .12);
    }
  } finally {
    physics.events.free();
    physics.world.free();
  }
});

test('hands-off simulation records a completed run and clears it on retry', () => {
  const seed = dailySeed('2026-12-02');
  const physics = new Downhill(createField(seed), courseObstacles(seed));
  try {
    const launch = { x: -15, aim: 2, tilt: 0, power: .93 };
    physics.launch(tires[0], launch);
    for (let frame = 0; frame < 122 / STEP && !physics.result.reason; frame++) physics.step();
    assert.ok(physics.result.distance > 300);
    assert.ok(physics.result.peak > 10);
    assert.ok(physics.result.airtime > 0);
    assert.ok(physics.result.reason);
    const prior = physics.result.distance;
    physics.reset();
    assert.equal(physics.result.distance, 0);
    assert.equal(physics.body, null);
    physics.launch(tires[3], launch);
    for (let frame = 0; frame < 122 / STEP && !physics.result.reason; frame++) physics.step();
    assert.notEqual(Math.round(physics.result.distance), Math.round(prior));
  } finally {
    physics.events.free();
    physics.world.free();
  }
});
