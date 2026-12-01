import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoundStandings,
  createInitialSim,
  evaluateRhythmZone,
  FLAPPY_GROUND_Y,
  generateRoomCode,
  parseRoomCodeFromInput,
  SPRINT_TRACK_LENGTH,
  stepSimulation,
} from './rules';
import type { LobbyPlayer } from '../shared/protocol';

test('generateRoomCode creates 6-char uppercase alphanumeric codes without ambiguous chars', () => {
  const code = generateRoomCode(6, () => 0.5);
  assert.equal(code.length, 6);
  assert.match(code, /^[A-Z2-9]{6}$/);
});

test('parseRoomCodeFromInput extracts code from raw codes and QR URLs', () => {
  assert.equal(parseRoomCodeFromInput('sky492'), 'SKY492');
  assert.equal(parseRoomCodeFromInput('  ab-cd-99  '), 'ABCD99');
  assert.equal(parseRoomCodeFromInput('https://laga-lobi.app/?room=k7m9p2'), 'K7M9P2');
  assert.equal(parseRoomCodeFromInput('?room=XYZ123&ref=qr'), 'XYZ123');
  assert.equal(parseRoomCodeFromInput(''), null);
  assert.equal(parseRoomCodeFromInput('AB'), null);
});

test('Flappy Lomba survives first 2 seconds without input and scores on passing pipe', () => {
  const sim = createInitialSim('flappy', [{ id: 'p1', name: 'Raka', colorIndex: 0 }], 'standar');
  // Run 2.0 seconds with no input -> grace hover keeps bird alive
  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, 0.05, {}, () => 0.5);
  }
  assert.equal(sim.world.players[0].alive, true);

  // Flap triggers upward velocity and emits flap event
  const flapEvents = stepSimulation(sim, 0.016, { p1: { flapPressed: true } }, () => 0.5);
  assert.ok(sim.world.players[0].vy < -300);
  assert.ok(flapEvents.some((e) => e.kind === 'flap'));

  // Place a pipe directly behind the bird to test scoring
  sim.world.pipes.push({
    id: 999,
    x: sim.world.players[0].x - 50,
    gapY: sim.world.players[0].y,
    gapHeight: 160,
    width: 68,
    passedBy: [],
    moving: false,
    movePhase: 0,
    moveAmp: 0,
    ringY: null,
    ringTakenBy: [],
  });
  const scoreEvents = stepSimulation(sim, 0.016, {}, () => 0.5);
  assert.equal(sim.world.players[0].score, 1);
  assert.ok(scoreEvents.some((e) => e.kind === 'score'));

  // Ground crash kills bird and ends round
  sim.world.players[0].y = FLAPPY_GROUND_Y - 2;
  sim.world.players[0].vy = 200;
  const crashEvents = stepSimulation(sim, 0.03, {}, () => 0.5);
  assert.equal(sim.world.players[0].alive, false);
  assert.equal(sim.world.roundEnded, true);
  assert.ok(crashEvents.some((e) => e.kind === 'hit'));
});

test('Lompat Awan moves horizontally, jumps cleanly, and respects meteor telegraph before impact', () => {
  const sim = createInitialSim('hopper', [{ id: 'p1', name: 'Nadia', colorIndex: 1 }], 'standar');
  const startX = sim.world.players[0].x;
  const startY = sim.world.players[0].y;

  stepSimulation(sim, 0.05, { p1: { heldRight: true, jumpPressed: true } }, () => 0.5);
  assert.ok(sim.world.players[0].x > startX);
  assert.ok(sim.world.players[0].y < startY);

  // Telegraphing hazard does NOT eliminate player even when overlapping
  sim.world.players[0].invulnTimer = 0;
  sim.world.hazards.push({
    id: 77,
    kind: 'meteor',
    x: sim.world.players[0].x,
    y: sim.world.players[0].y,
    vx: 0,
    vy: 0,
    radius: 24,
    telegraph: 0.4,
    maxTelegraph: 0.65,
    targetX: sim.world.players[0].x,
  });
  stepSimulation(sim, 0.016, {}, () => 0.5);
  assert.equal(sim.world.players[0].alive, true);
});

test('Tarik Kilat awards turbo boost in green zone, overheats in red zone, and finishes at 100m', () => {
  assert.equal(evaluateRhythmZone(0.5), 'green');
  assert.equal(evaluateRhythmZone(0.9), 'red');
  assert.equal(evaluateRhythmZone(0.15), 'amber');

  const sim = createInitialSim('sprint', [{ id: 'p1', name: 'Bima', colorIndex: 2 }], 'standar');
  // Position rhythm bar inside green sweet spot
  sim.world.rhythmPhase = 0.48;
  const boostEv = stepSimulation(sim, 0.016, { p1: { pumpPressed: true } }, () => 0.5);
  assert.ok(boostEv.some((e) => e.kind === 'boost'));
  assert.ok(sim.world.players[0].x > 4);

  // Position rhythm bar inside red overheat zone
  sim.world.rhythmPhase = 0.88;
  const heatEv = stepSimulation(sim, 0.016, { p1: { pumpPressed: true } }, () => 0.5);
  assert.ok(heatEv.some((e) => e.kind === 'overheat'));
  assert.ok(sim.world.players[0].overheatTimer > 0.5);

  // Reaching 100m completes race
  sim.world.players[0].overheatTimer = 0;
  sim.world.players[0].x = SPRINT_TRACK_LENGTH - 1;
  sim.world.rhythmPhase = 0.48;
  stepSimulation(sim, 0.016, { p1: { pumpPressed: true } }, () => 0.5);
  assert.equal(sim.world.players[0].finished, true);
  assert.equal(sim.world.roundEnded, true);
});

test('Tangkap Bintang spawns 3 distinct drone policies and collects stars', () => {
  const sim = createInitialSim('stars', [{ id: 'p1', name: 'Sari', colorIndex: 3 }], 'standar');
  const kinds = new Set(sim.world.drones.map((d) => d.kind));
  assert.deepEqual(kinds, new Set(['chaser', 'orbiter', 'charger']));

  // Place a star right on player to verify pickup
  sim.world.stars.push({
    id: 500,
    x: sim.world.players[0].x,
    y: sim.world.players[0].y,
    value: 3,
    isSuper: true,
    ttl: 10,
  });
  const ev = stepSimulation(sim, 0.016, { p1: { dashPressed: true, moveX: 1 } }, () => 0.5);
  assert.equal(sim.world.players[0].score, 3);
  assert.ok(ev.some((e) => e.kind === 'dash'));
});

test('buildRoundStandings ranks up to 8 players and accumulates Party Cup points', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Pemain ${i + 1}`,
    colorIndex: i,
  }));
  const sim = createInitialSim('flappy', players, 'standar');
  sim.world.players.forEach((p, idx) => {
    p.score = (idx + 1) * 3; // p8 has highest score (24), p1 lowest (3)
  });
  const lobbyPlayers: LobbyPlayer[] = players.map((p) => ({
    ...p,
    isHost: p.id === 'p1',
    ready: true,
    connected: true,
    cupPoints: 5,
    lastRoundScore: 0,
  }));

  const standings = buildRoundStandings(sim.world, lobbyPlayers);
  assert.equal(standings.length, 8);
  assert.equal(standings[0].playerId, 'p8');
  assert.equal(standings[0].rank, 1);
  assert.equal(standings[0].cupPointsAwarded, 10);
  assert.equal(standings[0].totalCupPoints, 15);
  assert.equal(standings[7].playerId, 'p1');
  assert.equal(standings[7].cupPointsAwarded, 1);
});
