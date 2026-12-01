import type {
  ArenaDrone,
  CollectibleStar,
  FlappyPipe,
  GameId,
  GameWorldSnapshot,
  HopperHazard,
  LobbyPlayer,
  NetPlayerState,
  RoundStanding,
  SpeedPreset,
} from '../shared/protocol';

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;
export const FLAPPY_GROUND_Y = 476;
export const FLAPPY_BIRD_X = 210;
export const FLAPPY_BIRD_RADIUS = 16;

export const HOPPER_FLOOR_Y = 456;
export const HOPPER_PLAYER_RADIUS = 18;

export const SPRINT_TRACK_LENGTH = 100;

export const STARS_ARENA_PADDING = 54;
export const STARS_MATCH_DURATION = 45;

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6, rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(rng() * ROOM_ALPHABET.length);
    code += ROOM_ALPHABET[idx];
  }
  return code;
}

/**
 * Extracts a valid 4-8 char uppercase room code from either raw code input
 * or a scanned QR URL like `https://example.app/?room=SKY492`.
 */
export function parseRoomCodeFromInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Try URL parsing first
  try {
    if (trimmed.includes('://') || trimmed.includes('room=')) {
      const normalized = trimmed.includes('://') ? trimmed : `https://laga.local/?${trimmed.replace(/^\?/, '')}`;
      const url = new URL(normalized);
      const param = url.searchParams.get('room') || url.searchParams.get('code');
      if (param) {
        const cleanParam = param.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (cleanParam.length >= 4 && cleanParam.length <= 8) {
          return cleanParam;
        }
      }
    }
  } catch {
    // Fall through to raw code parsing
  }

  const clean = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length >= 4 && clean.length <= 8) {
    return clean;
  }
  return null;
}

export function getSpeedMultiplier(speed: SpeedPreset): number {
  switch (speed) {
    case 'santai':
      return 0.85;
    case 'cepat':
      return 1.22;
    case 'standar':
    default:
      return 1.0;
  }
}

export function evaluateRhythmZone(phase: number): 'green' | 'amber' | 'red' {
  const p = ((phase % 1) + 1) % 1;
  // Sweet spot centered around 0.42..0.64, red danger zone at 0.82..1.0
  if (p >= 0.38 && p <= 0.64) return 'green';
  if (p >= 0.80) return 'red';
  return 'amber';
}

export interface PlayerInputFrame {
  heldLeft?: boolean;
  heldRight?: boolean;
  moveX?: number;
  moveY?: number;
  flapPressed?: boolean;
  jumpPressed?: boolean;
  pumpPressed?: boolean;
  dashPressed?: boolean;
}

export interface SimEvent {
  kind: 'flap' | 'score' | 'hit' | 'dash' | 'boost' | 'overheat';
  playerId: string;
  x: number;
  y: number;
}

export interface InternalSimMeta {
  nextEntityId: number;
  pipeSpawnTimer: number;
  hazardSpawnTimer: number;
  starSpawnTimer: number;
  jumpBuffer: Record<string, number>;
  coyoteTime: Record<string, number>;
  grounded: Record<string, boolean>;
  hasFlapped: Record<string, boolean>;
}

export interface SimBundle {
  world: GameWorldSnapshot;
  meta: InternalSimMeta;
  speed: SpeedPreset;
}

export function createInitialSim(
  gameId: GameId,
  players: Array<{ id: string; name: string; colorIndex: number }>,
  speed: SpeedPreset = 'standar',
): SimBundle {
  const count = Math.max(1, players.length);
  const netPlayers: NetPlayerState[] = players.map((p, idx) => {
    if (gameId === 'flappy') {
      const spreadX = count === 1 ? 0 : (idx - (count - 1) / 2) * 18;
      const spreadY = count === 1 ? 0 : ((idx % 2 === 0 ? -1 : 1) * 14);
      return {
        id: p.id,
        name: p.name,
        colorIndex: p.colorIndex,
        x: FLAPPY_BIRD_X + spreadX,
        y: 235 + spreadY,
        vx: 0,
        vy: 0,
        alive: true,
        score: 0,
        finished: false,
        finishTime: 0,
        dashCooldown: 0,
        overheatTimer: 0,
        invulnTimer: 0,
        facing: 1,
        flapImpulseAt: 0,
        hitAt: 0,
      };
    }

    if (gameId === 'hopper') {
      const span = Math.min(540, count * 85);
      const startX = WORLD_WIDTH / 2 - span / 2 + (count === 1 ? 0 : (idx / (count - 1)) * span);
      return {
        id: p.id,
        name: p.name,
        colorIndex: p.colorIndex,
        x: startX,
        y: HOPPER_FLOOR_Y - HOPPER_PLAYER_RADIUS,
        vx: 0,
        vy: 0,
        alive: true,
        score: 0,
        finished: false,
        finishTime: 0,
        dashCooldown: 0,
        overheatTimer: 0,
        invulnTimer: 1.5,
        facing: 1,
        flapImpulseAt: 0,
        hitAt: 0,
      };
    }

    if (gameId === 'sprint') {
      const laneTop = 108;
      const laneHeight = (WORLD_HEIGHT - 165) / Math.max(2, count);
      const laneY = laneTop + laneHeight * (idx + 0.5);
      return {
        id: p.id,
        name: p.name,
        colorIndex: p.colorIndex,
        x: 0, // progress in meters 0..100
        y: laneY,
        vx: 0,
        vy: 0,
        alive: true,
        score: 0,
        finished: false,
        finishTime: 0,
        dashCooldown: 0,
        overheatTimer: 0,
        invulnTimer: 0,
        facing: 1,
        flapImpulseAt: 0,
        hitAt: 0,
      };
    }

    // stars arena
    const angle = (idx / count) * Math.PI * 2;
    const spawnR = count === 1 ? 0 : 120;
    return {
      id: p.id,
      name: p.name,
      colorIndex: p.colorIndex,
      x: WORLD_WIDTH / 2 + Math.cos(angle) * spawnR,
      y: WORLD_HEIGHT / 2 + Math.sin(angle) * spawnR,
      vx: 0,
      vy: 0,
      alive: true,
      score: 0,
      finished: false,
      finishTime: 0,
      dashCooldown: 0,
      overheatTimer: 0,
      invulnTimer: 2.0,
      facing: 1,
      flapImpulseAt: 0,
      hitAt: 0,
    };
  });

  const drones: ArenaDrone[] = [];
  const stars: CollectibleStar[] = [];
  let nextId = 1;

  if (gameId === 'stars') {
    // 3 distinct enemy archetype policies: chaser, orbiter, charger
    drones.push(
      {
        id: nextId++,
        kind: 'chaser',
        x: 120,
        y: 120,
        vx: 0,
        vy: 0,
        radius: 17,
        angle: 0,
        telegraph: 0,
        chargeDirX: 0,
        chargeDirY: 0,
        state: 'patrol',
        stateTimer: 1.5,
      },
      {
        id: nextId++,
        kind: 'orbiter',
        x: WORLD_WIDTH - 120,
        y: WORLD_HEIGHT / 2,
        vx: 0,
        vy: 0,
        radius: 18,
        angle: 0,
        telegraph: 0,
        chargeDirX: 0,
        chargeDirY: 0,
        state: 'patrol',
        stateTimer: 0,
      },
      {
        id: nextId++,
        kind: 'charger',
        x: WORLD_WIDTH - 120,
        y: 110,
        vx: 0,
        vy: 0,
        radius: 19,
        angle: 0,
        telegraph: 0,
        chargeDirX: -1,
        chargeDirY: 0,
        state: 'patrol',
        stateTimer: 2.6,
      },
    );

    // Seed 4 starting stars away from center
    const seedPositions = [
      [250, 150],
      [710, 150],
      [250, 390],
      [710, 390],
    ];
    for (const [sx, sy] of seedPositions) {
      stars.push({ id: nextId++, x: sx, y: sy, value: 1, isSuper: false, ttl: 12 });
    }
  }

  const meta: InternalSimMeta = {
    nextEntityId: nextId,
    pipeSpawnTimer: 1.4,
    hazardSpawnTimer: 1.8,
    starSpawnTimer: 1.4,
    jumpBuffer: {},
    coyoteTime: {},
    grounded: {},
    hasFlapped: {},
  };

  for (const p of netPlayers) {
    meta.grounded[p.id] = true;
    meta.coyoteTime[p.id] = 0.12;
    meta.jumpBuffer[p.id] = 0;
    meta.hasFlapped[p.id] = false;
  }

  return {
    speed,
    meta,
    world: {
      gameId,
      elapsed: 0,
      timeRemaining: gameId === 'stars' ? STARS_MATCH_DURATION : 0,
      worldScroll: 0,
      rhythmPhase: 0.2,
      rhythmZone: evaluateRhythmZone(0.2),
      players: netPlayers,
      pipes: [],
      hazards: [],
      stars,
      drones,
      roundEnded: false,
      winnerIds: [],
    },
  };
}

export function stepSimulation(
  bundle: SimBundle,
  rawDt: number,
  inputs: Record<string, PlayerInputFrame>,
  rng: () => number = Math.random,
): SimEvent[] {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: SimEvent[] = [];
  const { world, meta } = bundle;
  if (world.roundEnded || dt <= 0) return events;

  const spd = getSpeedMultiplier(bundle.speed);
  world.elapsed += dt;

  if (world.gameId === 'flappy') {
    stepFlappy(world, meta, dt, spd, inputs, events, rng);
  } else if (world.gameId === 'hopper') {
    stepHopper(world, meta, dt, spd, inputs, events, rng);
  } else if (world.gameId === 'sprint') {
    stepSprint(world, dt, spd, inputs, events);
  } else if (gameIdIsStars(world.gameId)) {
    stepStars(world, meta, dt, spd, inputs, events, rng);
  }

  return events;
}

function gameIdIsStars(id: GameId): boolean {
  return id === 'stars';
}

export const FLAPPY_FLAP_VELOCITY = -382;
export const FLAPPY_GRACE_SECONDS = 2.6;

export function flappyScrollSpeed(elapsed: number, multiplier: number) {
  return (188 + Math.min(1, elapsed / 55) * 82) * multiplier;
}

export function flappyHoverY(elapsed: number, colorIndex: number) {
  return 235 + Math.sin(elapsed * 4.5 + colorIndex) * 10;
}

export function stepFlappyFlight(bird: { y: number; vy: number }, dt: number) {
  bird.vy = Math.min(560, bird.vy + 1120 * dt);
  bird.y += bird.vy * dt;
  const ceiling = FLAPPY_BIRD_RADIUS + 8;
  if (bird.y < ceiling) {
    bird.y = ceiling;
    bird.vy = Math.max(0, bird.vy);
  } else {
    bird.y = Math.min(FLAPPY_GROUND_Y - FLAPPY_BIRD_RADIUS, bird.y);
  }
}

export function flapBird(world: GameWorldSnapshot, meta: InternalSimMeta, bird: NetPlayerState): SimEvent {
  meta.hasFlapped[bird.id] = true;
  bird.vy = FLAPPY_FLAP_VELOCITY;
  bird.flapImpulseAt = Math.max(Number.EPSILON, world.elapsed);
  return { kind: 'flap', playerId: bird.id, x: bird.x, y: bird.y };
}

function stepFlappy(
  world: GameWorldSnapshot,
  meta: InternalSimMeta,
  dt: number,
  spd: number,
  inputs: Record<string, PlayerInputFrame>,
  events: SimEvent[],
  rng: () => number,
) {
  // Progressive difficulty ramp across elapsed time
  const ramp = Math.min(1, world.elapsed / 55);
  const scrollSpeed = flappyScrollSpeed(world.elapsed, spd);
  world.worldScroll += scrollSpeed * dt;

  // Spawn pipes (first pipe gives ~2.8s safe runway)
  meta.pipeSpawnTimer -= dt;
  if (meta.pipeSpawnTimer <= 0) {
    const gapHeight = Math.max(122, 164 - ramp * 34);
    const minCenter = 112 + gapHeight / 2;
    const maxCenter = FLAPPY_GROUND_Y - 82 - gapHeight / 2;
    const gapY = minCenter + rng() * Math.max(20, maxCenter - minCenter);
    const moving = world.elapsed > 14 && rng() < 0.35 + ramp * 0.25;
    const hasRing = rng() < 0.45;
    world.pipes.push({
      id: meta.nextEntityId++,
      x: WORLD_WIDTH + 60,
      gapY,
      gapHeight,
      width: 68,
      passedBy: [],
      moving,
      movePhase: rng() * Math.PI * 2,
      moveAmp: moving ? 26 + ramp * 20 : 0,
      ringY: hasRing ? gapY + (rng() - 0.5) * (gapHeight * 0.35) : null,
      ringTakenBy: [],
    });
    const baseInterval = Math.max(1.25, 1.95 - ramp * 0.45);
    meta.pipeSpawnTimer = baseInterval / spd;
  }

  // Update pipes
  for (const pipe of world.pipes) {
    pipe.x -= scrollSpeed * dt;
    if (pipe.moving) {
      pipe.movePhase += dt * (1.8 + ramp * 0.9);
      const offset = Math.sin(pipe.movePhase) * pipe.moveAmp * dt * 1.8;
      pipe.gapY = Math.max(115 + pipe.gapHeight / 2, Math.min(FLAPPY_GROUND_Y - 75 - pipe.gapHeight / 2, pipe.gapY + offset));
    }
  }
  world.pipes = world.pipes.filter((p) => p.x + p.width > -40);

  // Update players
  let aliveCount = 0;
  for (const p of world.players) {
    if (!p.alive) continue;
    const inp = inputs[p.id];

    if (inp?.flapPressed) events.push(flapBird(world, meta, p));

    const inGraceHover = !meta.hasFlapped[p.id] && world.elapsed < FLAPPY_GRACE_SECONDS;
    if (inGraceHover) {
      p.y = flappyHoverY(world.elapsed, p.colorIndex);
      p.vy = 0;
    } else {
      stepFlappyFlight(p, dt);
    }

    // Ground collision
    if (p.y + FLAPPY_BIRD_RADIUS >= FLAPPY_GROUND_Y) {
      p.y = FLAPPY_GROUND_Y - FLAPPY_BIRD_RADIUS;
      p.alive = false;
      p.hitAt = world.elapsed;
      events.push({ kind: 'hit', playerId: p.id, x: p.x, y: p.y });
      continue;
    }

    // Pipe collision & scoring
    const hitR = FLAPPY_BIRD_RADIUS - 2;
    let crashed = false;
    for (const pipe of world.pipes) {
      const pipeLeft = pipe.x;
      const pipeRight = pipe.x + pipe.width;
      const gapTop = pipe.gapY - pipe.gapHeight / 2;
      const gapBottom = pipe.gapY + pipe.gapHeight / 2;

      if (p.x + hitR > pipeLeft && p.x - hitR < pipeRight) {
        if (p.y - hitR < gapTop || p.y + hitR > gapBottom) {
          crashed = true;
          break;
        }
      }

      // Passing pipe center scores +1
      if (!pipe.passedBy.includes(p.id) && p.x > pipe.x + pipe.width * 0.5) {
        pipe.passedBy.push(p.id);
        p.score += 1;
        events.push({ kind: 'score', playerId: p.id, x: p.x, y: p.y - 24 });
      }

      // Bonus golden ring inside pipe gap (+2)
      if (pipe.ringY !== null && !pipe.ringTakenBy.includes(p.id)) {
        const ringX = pipe.x + pipe.width * 0.5;
        const dx = p.x - ringX;
        const dy = p.y - pipe.ringY;
        if (dx * dx + dy * dy <= 28 * 28) {
          pipe.ringTakenBy.push(p.id);
          p.score += 2;
          events.push({ kind: 'boost', playerId: p.id, x: ringX, y: pipe.ringY });
        }
      }
    }

    if (crashed) {
      p.alive = false;
      p.hitAt = world.elapsed;
      events.push({ kind: 'hit', playerId: p.id, x: p.x, y: p.y });
    } else {
      aliveCount++;
    }
  }

  // Round ends when all players crash (for solo or multiplayer survival; multiplayer stops when all out OR last survivor passes 1 extra pipe after others out)
  if (aliveCount === 0) {
    world.roundEnded = true;
    world.winnerIds = computeTopScorerIds(world.players);
  }
}

function stepHopper(
  world: GameWorldSnapshot,
  meta: InternalSimMeta,
  dt: number,
  spd: number,
  inputs: Record<string, PlayerInputFrame>,
  events: SimEvent[],
  rng: () => number,
) {
  const ramp = Math.min(1, world.elapsed / 45);
  const moveSpeed = 300 * spd;
  const gravity = 1480;
  const jumpVel = -575;
  world.worldScroll += 90 * spd * dt;

  // Spawn hazards with visible windup telegraphs (3 distinct archetypes: meteor, sawblade, bouncing orb)
  meta.hazardSpawnTimer -= dt;
  if (meta.hazardSpawnTimer <= 0) {
    const roll = rng();
    if (roll < 0.45) {
      // Falling Meteor with 0.65s ground target ring telegraph
      const targetX = 80 + rng() * (WORLD_WIDTH - 160);
      world.hazards.push({
        id: meta.nextEntityId++,
        kind: 'meteor',
        x: targetX,
        y: -40,
        vx: 0,
        vy: (390 + ramp * 170) * spd,
        radius: 22,
        telegraph: 0.65,
        maxTelegraph: 0.65,
        targetX,
      });
    } else if (roll < 0.78) {
      // Horizontal wind sawblade sweeping low across bridge with 0.55s edge warning
      const fromLeft = rng() < 0.5;
      world.hazards.push({
        id: meta.nextEntityId++,
        kind: 'sawblade',
        x: fromLeft ? 28 : WORLD_WIDTH - 28,
        y: HOPPER_FLOOR_Y - 24,
        vx: (fromLeft ? 1 : -1) * (310 + ramp * 150) * spd,
        vy: 0,
        radius: 20,
        telegraph: 0.55,
        maxTelegraph: 0.55,
        targetX: fromLeft ? 28 : WORLD_WIDTH - 28,
      });
    } else {
      // Bouncing magma orb with 0.55s telegraph
      const fromLeft = rng() < 0.5;
      world.hazards.push({
        id: meta.nextEntityId++,
        kind: 'orb',
        x: fromLeft ? 40 : WORLD_WIDTH - 40,
        y: 260,
        vx: (fromLeft ? 1 : -1) * (205 + ramp * 95) * spd,
        vy: -140,
        radius: 19,
        telegraph: 0.55,
        maxTelegraph: 0.55,
        targetX: fromLeft ? 40 : WORLD_WIDTH - 40,
      });
    }
    meta.hazardSpawnTimer = Math.max(0.45, (1.15 - ramp * 0.55) / spd);
  }

  // Spawn bonus stars
  meta.starSpawnTimer -= dt;
  if (meta.starSpawnTimer <= 0 && world.stars.length < 4) {
    world.stars.push({
      id: meta.nextEntityId++,
      x: 90 + rng() * (WORLD_WIDTH - 180),
      y: HOPPER_FLOOR_Y - 38 - rng() * 115,
      value: 3,
      isSuper: rng() < 0.25,
      ttl: 9,
    });
    meta.starSpawnTimer = 2.4;
  }

  // Update hazards
  for (const h of world.hazards) {
    if (h.telegraph > 0) {
      h.telegraph = Math.max(0, h.telegraph - dt);
      continue;
    }
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    if (h.kind === 'orb') {
      h.vy += 860 * dt;
      if (h.y + h.radius >= HOPPER_FLOOR_Y) {
        h.y = HOPPER_FLOOR_Y - h.radius;
        h.vy = -440;
      }
    }
  }
  world.hazards = world.hazards.filter(
    (h) => h.x > -80 && h.x < WORLD_WIDTH + 80 && h.y < HOPPER_FLOOR_Y + 60,
  );

  // Update stars
  for (const s of world.stars) {
    s.ttl -= dt;
  }
  world.stars = world.stars.filter((s) => s.ttl > 0);

  let aliveCount = 0;
  const survivalTickScore = dt * 1.5;

  for (const p of world.players) {
    if (!p.alive) continue;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    const inp = inputs[p.id];

    let dir = 0;
    if (inp?.heldLeft) dir -= 1;
    if (inp?.heldRight) dir += 1;
    if (typeof inp?.moveX === 'number' && Math.abs(inp.moveX) > 0.1) {
      dir = Math.max(-1, Math.min(1, inp.moveX));
    }

    p.vx = dir * moveSpeed;
    if (Math.abs(dir) > 0.1) p.facing = dir > 0 ? 1 : -1;

    // Input buffering + coyote time for snappy jumps
    if (inp?.jumpPressed) {
      meta.jumpBuffer[p.id] = 0.12;
    } else {
      meta.jumpBuffer[p.id] = Math.max(0, (meta.jumpBuffer[p.id] || 0) - dt);
    }

    if (meta.grounded[p.id]) {
      meta.coyoteTime[p.id] = 0.10;
    } else {
      meta.coyoteTime[p.id] = Math.max(0, (meta.coyoteTime[p.id] || 0) - dt);
    }

    if ((meta.jumpBuffer[p.id] || 0) > 0 && (meta.coyoteTime[p.id] || 0) > 0) {
      p.vy = jumpVel;
      meta.grounded[p.id] = false;
      meta.jumpBuffer[p.id] = 0;
      meta.coyoteTime[p.id] = 0;
      p.flapImpulseAt = world.elapsed;
      events.push({ kind: 'flap', playerId: p.id, x: p.x, y: p.y });
    }

    p.vy += gravity * dt;
    p.x = Math.max(46, Math.min(WORLD_WIDTH - 46, p.x + p.vx * dt));
    p.y += p.vy * dt;

    if (p.y + HOPPER_PLAYER_RADIUS >= HOPPER_FLOOR_Y) {
      p.y = HOPPER_FLOOR_Y - HOPPER_PLAYER_RADIUS;
      p.vy = 0;
      meta.grounded[p.id] = true;
    } else {
      meta.grounded[p.id] = false;
    }

    // Survival points
    p.score = Math.round((p.score + survivalTickScore) * 100) / 100;

    // Star pickup
    for (let i = world.stars.length - 1; i >= 0; i--) {
      const s = world.stars[i];
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      if (dx * dx + dy * dy <= (HOPPER_PLAYER_RADIUS + 18) ** 2) {
        p.score += s.isSuper ? 8 : s.value;
        events.push({ kind: 'score', playerId: p.id, x: s.x, y: s.y });
        world.stars.splice(i, 1);
      }
    }

    // Active hazard collision
    if (p.invulnTimer <= 0) {
      for (const h of world.hazards) {
        if (h.telegraph > 0) continue;
        const dx = p.x - h.x;
        const dy = p.y - h.y;
        const hitDist = HOPPER_PLAYER_RADIUS + h.radius - 6;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          p.alive = false;
          p.hitAt = world.elapsed;
          events.push({ kind: 'hit', playerId: p.id, x: p.x, y: p.y });
          break;
        }
      }
    }

    if (p.alive) aliveCount++;
  }

  // Round up displayed integer scores only on end, keep numeric precision while running
  if (aliveCount === 0) {
    for (const p of world.players) {
      p.score = Math.floor(p.score);
    }
    world.roundEnded = true;
    world.winnerIds = computeTopScorerIds(world.players);
  }
}

function stepSprint(
  world: GameWorldSnapshot,
  dt: number,
  spd: number,
  inputs: Record<string, PlayerInputFrame>,
  events: SimEvent[],
) {
  // Rhythm bar oscillates smoothly 0 -> 1
  const rhythmSpeed = 0.85 * spd;
  world.rhythmPhase = (world.rhythmPhase + dt * rhythmSpeed) % 1;
  world.rhythmZone = evaluateRhythmZone(world.rhythmPhase);
  world.worldScroll += 130 * spd * dt;

  let finishedCount = 0;
  let firstFinishTime = Infinity;

  for (const p of world.players) {
    p.overheatTimer = Math.max(0, p.overheatTimer - dt);
    if (p.finished) {
      finishedCount++;
      firstFinishTime = Math.min(firstFinishTime, p.finishTime);
      continue;
    }

    // Gentle wind drift so craft always feels alive
    p.vx = Math.max(0, p.vx - 14 * dt);

    const inp = inputs[p.id];
    if (inp?.pumpPressed && p.overheatTimer <= 0) {
      if (world.rhythmZone === 'green') {
        p.vx = Math.min(28, p.vx + 10.5);
        p.x += 4.6;
        p.flapImpulseAt = world.elapsed;
        events.push({ kind: 'boost', playerId: p.id, x: 110 + (p.x / SPRINT_TRACK_LENGTH) * 740, y: p.y });
      } else if (world.rhythmZone === 'amber') {
        p.vx = Math.min(22, p.vx + 5.2);
        p.x += 2.2;
        p.flapImpulseAt = world.elapsed;
        events.push({ kind: 'flap', playerId: p.id, x: 110 + (p.x / SPRINT_TRACK_LENGTH) * 740, y: p.y });
      } else {
        // Red zone overheat brief stall
        p.vx = 0;
        p.overheatTimer = 0.75;
        p.hitAt = world.elapsed;
        events.push({ kind: 'overheat', playerId: p.id, x: 100 + (p.x / SPRINT_TRACK_LENGTH) * (WORLD_WIDTH - 196), y: p.y });
      }
    }

    p.x = Math.min(SPRINT_TRACK_LENGTH, p.x + p.vx * dt * 0.48);
    p.score = Math.round(p.x);

    if (p.x >= SPRINT_TRACK_LENGTH) {
      p.x = SPRINT_TRACK_LENGTH;
      p.score = SPRINT_TRACK_LENGTH;
      p.finished = true;
      p.finishTime = world.elapsed;
      finishedCount++;
      firstFinishTime = Math.min(firstFinishTime, p.finishTime);
      events.push({ kind: 'score', playerId: p.id, x: WORLD_WIDTH - 96, y: p.y });
    }
  }

  // Finish race when everyone crosses or 3.5s after first player crosses
  const graceExpired = firstFinishTime < Infinity && world.elapsed - firstFinishTime >= 3.5;
  if (finishedCount === world.players.length || graceExpired) {
    world.roundEnded = true;
    const sorted = [...world.players].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.x - a.x;
    });
    const best = sorted[0];
    world.winnerIds = best ? [best.id] : [];
  }
}

function stepStars(
  world: GameWorldSnapshot,
  meta: InternalSimMeta,
  dt: number,
  spd: number,
  inputs: Record<string, PlayerInputFrame>,
  events: SimEvent[],
  rng: () => number,
) {
  world.timeRemaining = Math.max(0, world.timeRemaining - dt);
  const ramp = Math.min(1, world.elapsed / STARS_MATCH_DURATION);

  // Spawn stars
  meta.starSpawnTimer -= dt;
  if (meta.starSpawnTimer <= 0 && world.stars.length < 7) {
    const isSuper = rng() < 0.22;
    world.stars.push({
      id: meta.nextEntityId++,
      x: STARS_ARENA_PADDING + 30 + rng() * (WORLD_WIDTH - (STARS_ARENA_PADDING + 30) * 2),
      y: STARS_ARENA_PADDING + 30 + rng() * (WORLD_HEIGHT - (STARS_ARENA_PADDING + 30) * 2),
      value: isSuper ? 3 : 1,
      isSuper,
      ttl: isSuper ? 7.5 : 13,
    });
    meta.starSpawnTimer = Math.max(0.7, 1.4 - ramp * 0.45);
  }

  for (const s of world.stars) s.ttl -= dt;
  world.stars = world.stars.filter((s) => s.ttl > 0);

  // Move players
  const baseSpeed = 245 * spd;
  for (const p of world.players) {
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    const inp = inputs[p.id];
    let mx = inp?.moveX ?? 0;
    let my = inp?.moveY ?? 0;
    if (inp?.moveX === undefined) {
      if (inp?.heldLeft) mx -= 1;
      if (inp?.heldRight) mx += 1;
    }

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    if (len > 0.05) {
      if (Math.abs(mx) > 0.05) p.facing = mx >= 0 ? 1 : -1;
    }

    if (inp?.dashPressed && p.dashCooldown <= 0) {
      const dx = len > 0.05 ? mx : p.facing;
      const dy = len > 0.05 ? my : 0;
      p.vx = dx * 560;
      p.vy = dy * 560;
      p.dashCooldown = 1.15;
      p.flapImpulseAt = world.elapsed;
      events.push({ kind: 'dash', playerId: p.id, x: p.x, y: p.y });
    }

    // Damp dash velocity back toward controlled movement
    const targetVx = mx * baseSpeed;
    const targetVy = my * baseSpeed;
    const damp = 1 - Math.exp(-9 * dt);
    p.vx += (targetVx - p.vx) * damp;
    p.vy += (targetVy - p.vy) * damp;

    p.x = Math.max(STARS_ARENA_PADDING, Math.min(WORLD_WIDTH - STARS_ARENA_PADDING, p.x + p.vx * dt));
    p.y = Math.max(STARS_ARENA_PADDING, Math.min(WORLD_HEIGHT - STARS_ARENA_PADDING, p.y + p.vy * dt));

    // Collect stars
    for (let i = world.stars.length - 1; i >= 0; i--) {
      const s = world.stars[i];
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      if (dx * dx + dy * dy <= 32 * 32) {
        p.score += s.value;
        events.push({ kind: s.isSuper ? 'boost' : 'score', playerId: p.id, x: s.x, y: s.y });
        world.stars.splice(i, 1);
      }
    }
  }

  // Update 3 distinct drone AI policies
  for (const d of world.drones) {
    const nearest = findNearestPlayer(d.x, d.y, world.players);
    if (d.kind === 'chaser') {
      // Policy 1: Steady chaser pursuing nearest player with modest turn rate
      if (nearest) {
        const dx = nearest.x - d.x;
        const dy = nearest.y - d.y;
        const dist = Math.hypot(dx, dy) || 1;
        const chaseSpd = (92 + ramp * 42) * spd;
        d.vx += ((dx / dist) * chaseSpd - d.vx) * Math.min(1, dt * 3.5);
        d.vy += ((dy / dist) * chaseSpd - d.vy) * Math.min(1, dt * 3.5);
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle += dt * 3;
    } else if (d.kind === 'orbiter') {
      // Policy 2: Sweeping figure-8 arena sentinel patrolling mid-ring
      d.angle += dt * (1.25 + ramp * 0.55) * spd;
      const targetX = WORLD_WIDTH / 2 + Math.cos(d.angle) * 280;
      const targetY = WORLD_HEIGHT / 2 + Math.sin(d.angle * 2) * 155;
      d.vx = (targetX - d.x) * 4;
      d.vy = (targetY - d.y) * 4;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    } else {
      // Policy 3: Line-of-sight charger with explicit 0.65s windup sightline telegraph
      d.stateTimer -= dt;
      if (d.state === 'patrol') {
        d.angle += dt * 2;
        if (d.stateTimer <= 0 && nearest) {
          const dx = nearest.x - d.x;
          const dy = nearest.y - d.y;
          const dist = Math.hypot(dx, dy) || 1;
          d.chargeDirX = dx / dist;
          d.chargeDirY = dy / dist;
          d.state = 'windup';
          d.telegraph = 0.65;
          d.stateTimer = 0.65;
        }
      } else if (d.state === 'windup') {
        d.telegraph = Math.max(0, d.stateTimer);
        if (d.stateTimer <= 0) {
          d.state = 'charging';
          d.stateTimer = 0.72;
          const chargeSpd = (430 + ramp * 110) * spd;
          d.vx = d.chargeDirX * chargeSpd;
          d.vy = d.chargeDirY * chargeSpd;
        }
      } else if (d.state === 'charging') {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (
          d.x < STARS_ARENA_PADDING ||
          d.x > WORLD_WIDTH - STARS_ARENA_PADDING ||
          d.y < STARS_ARENA_PADDING ||
          d.y > WORLD_HEIGHT - STARS_ARENA_PADDING ||
          d.stateTimer <= 0
        ) {
          d.x = Math.max(STARS_ARENA_PADDING, Math.min(WORLD_WIDTH - STARS_ARENA_PADDING, d.x));
          d.y = Math.max(STARS_ARENA_PADDING, Math.min(WORLD_HEIGHT - STARS_ARENA_PADDING, d.y));
          d.vx = 0;
          d.vy = 0;
          d.state = 'recover';
          d.stateTimer = 1.25;
        }
      } else {
        if (d.stateTimer <= 0) {
          d.state = 'patrol';
          d.stateTimer = 1.4;
        }
      }
    }

    // Drone hit knocks 2 points + directional knockback + 1.4s invulnerability
    for (const p of world.players) {
      if (p.invulnTimer > 0) continue;
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const hitDist = d.radius + 15;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        const dist = Math.hypot(dx, dy) || 1;
        p.vx = (dx / dist) * 340;
        p.vy = (dy / dist) * 340;
        p.score = Math.max(0, p.score - 2);
        p.invulnTimer = 1.4;
        p.hitAt = world.elapsed;
        events.push({ kind: 'hit', playerId: p.id, x: p.x, y: p.y });
      }
    }
  }

  if (world.timeRemaining <= 0) {
    world.roundEnded = true;
    world.winnerIds = computeTopScorerIds(world.players);
  }
}

function findNearestPlayer(x: number, y: number, players: NetPlayerState[]): NetPlayerState | null {
  let best: NetPlayerState | null = null;
  let bestDist = Infinity;
  for (const p of players) {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function computeTopScorerIds(players: NetPlayerState[]): string[] {
  if (players.length === 0) return [];
  const maxScore = Math.max(...players.map((p) => p.score));
  return players.filter((p) => p.score === maxScore).map((p) => p.id);
}

/**
 * Ranks 1-8 players at the end of a round and awards Party Cup points
 * (1st: 10, 2nd: 7, 3rd: 5, 4th: 4, 5th: 3, 6th: 2, 7th-8th: 1).
 */
export function buildRoundStandings(
  world: GameWorldSnapshot,
  lobbyPlayers: LobbyPlayer[],
): RoundStanding[] {
  const cupMap = new Map<string, number>();
  for (const lp of lobbyPlayers) {
    cupMap.set(lp.id, lp.cupPoints);
  }

  const sorted = [...world.players].sort((a, b) => {
    if (world.gameId === 'sprint') {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.x - a.x;
    }
    if (b.score !== a.score) return b.score - a.score;
    return Number(b.alive) - Number(a.alive);
  });

  const pointTable = [10, 7, 5, 4, 3, 2, 1, 1];
  return sorted.map((p, idx) => {
    const awarded = pointTable[Math.min(idx, pointTable.length - 1)];
    const prevCup = cupMap.get(p.id) ?? 0;
    return {
      playerId: p.id,
      name: p.name,
      colorIndex: p.colorIndex,
      score: Math.floor(p.score),
      alive: p.alive,
      cupPointsAwarded: awarded,
      totalCupPoints: prevCup + awarded,
      rank: idx + 1,
    };
  });
}
