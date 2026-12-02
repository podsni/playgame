export const COURSE_LENGTH = 1200;
export const MIN_Z = -22;
export const MAX_Z = 1246;
export const HALF_WIDTH = 112;
export const ROWS = 422;
export const COLS = 96;
export const START_Z = 4;

export const tires = [
  { name: 'Sedan', profile: 'Seimbang · pantulan sedang', radius: .77, width: .47, mass: 43, friction: .78, bounce: .35, push: 18, drag: .021, mud: 1.4 },
  { name: 'Off-road', profile: 'Berat · stabil di bebatuan', radius: 1.06, width: .66, mass: 105, friction: .96, bounce: .31, push: 15, drag: .023, mud: .9 },
  { name: 'Sepeda', profile: 'Ringan · cepat di jalur mulus', radius: .80, width: .18, mass: 9, friction: .57, bounce: .58, push: 22, drag: .013, mud: 1.3 },
  { name: 'Tambang', profile: 'Masif · rentan di lumpur', radius: 1.40, width: .88, mass: 255, friction: .91, bounce: .24, push: 13, drag: .024, mud: 3 },
] as const;
export type Tire = (typeof tires)[number];

export const relief = [
  { x: -39, z: 1032, width: 21, length: 80 },
  { x: 39, z: 880, width: 17, length: 56 },
  { x: 14, z: 675, width: 16, length: 46 },
];
export const ROAD_START = 940;
export const ROAD_END = 962;

export function utcDay(date = new Date()) { return date.toISOString().slice(0, 10); }

export function dailySeed(day: string) {
  let seed = 2166136261;
  for (const ch of day) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  return seed >>> 0;
}

export function randomFor(seed: number) {
  let value = seed || 1;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}

function fade(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

export function heightFunction(seed: number) {
  const rand = randomFor(seed);
  const a = rand() * 6.28, b = rand() * 6.28, c = rand() * 6.28;
  return (x: number, z: number) => {
    const down = Math.max(-10, z);
    const grade = .255 * Math.min(down, 300) + .129 * Math.max(0, Math.min(down - 300, 400))
      + .089 * Math.max(0, Math.min(480, down - 700));
    const cliff = 23 * fade((z - 750) / 31);
    const spur = 2.9 * Math.exp(-((z - 728) ** 2) / 205) * (.72 + .28 * Math.cos(x / 26));
    const road = 1 - .95 * fade((z - 925) / 15) * (1 - fade((z - 962) / 15));
    const rolling = (Math.sin(z * .031 + x * .068 + a) * 1.65
      + Math.cos(z * .064 - x * .045 + b) * .58 + Math.sin(z * .115 + x * .12 + c) * .23)
      * fade((z - 12) / 65) * road;
    return 222 - grade - cliff + spur + rolling + Math.cos(x / 29 + a) * 2.5 + (x / HALF_WIDTH) ** 4 * 5;
  };
}

export function createField(seed: number) {
  const height = heightFunction(seed);
  const dx = HALF_WIDTH * 2 / COLS, dz = (MAX_Z - MIN_Z) / ROWS;
  const values = new Float32Array((ROWS + 1) * (COLS + 1));
  for (let col = 0; col <= COLS; col += 1) {
    for (let row = 0; row <= ROWS; row += 1) {
      values[col * (ROWS + 1) + row] = height(col * dx - HALF_WIDTH, MIN_Z + row * dz);
    }
  }
  return { values, height, dx, dz };
}

export function zoneAt(z: number) {
  return z < 300 ? 'Padang Puncak' : z < 700 ? 'Hutan Pinus' : 'Jurang & Aspal';
}

export function surfaceAt(x: number, z: number) {
  if (z >= ROAD_START && z <= ROAD_END) return 'asphalt';
  if (relief.some(p => ((x - p.x) / p.width) ** 2 + ((z - p.z) / p.length) ** 2 < 1)) return 'mud';
  return 'grass';
}

export type Obstacle = { type: 'rock' | 'pine' | 'fence' | 'hay'; x: number; z: number; size: number; angle: number };
export function courseObstacles(seed: number): Obstacle[] {
  const rng = randomFor(seed ^ 0x9f340bde);
  const result: Obstacle[] = [];
  for (let i = 0; i < 250; i += 1) {
    const z = 36 + rng() * 1130, x = (rng() - .5) * 202;
    if (surfaceAt(x, z) !== 'grass') continue;
    const isPine = z > 290 && z < 703 && (Math.abs(x) > 50 || rng() < .65);
    const type = isPine ? 'pine' : 'rock';
    result.push({ x, z, type, size: isPine ? 2.1 + rng() * 2.4 : .32 + rng() * (z > 300 ? 1.65 : .85), angle: rng() * Math.PI });
  }
  const pieces: [Obstacle['type'], number, number][] = [
    ['fence', -24, 187], ['fence', 28, 390], ['fence', 4, 716],
    ['hay', 6, 179], ['hay', -31, 351], ['hay', 54, 975], ['hay', 19, 1090],
  ];
  for (const [type, x, z] of pieces) result.push({ type, x, z, size: type === 'fence' ? 3.5 : 1.7, angle: type === 'fence' ? 0 : rng() });
  return result;
}
