import { HALF_WIDTH, MAX_Z, MIN_Z, randomFor, surfaceAt, type createField, type Obstacle } from './course';

const smooth = (n: number) => {
  const t = Math.min(1, Math.max(0, n));
  return t * t * (3 - 2 * t);
};

export type GroundColor = [number, number, number];

export function groundTint(x: number, z: number, y: number): GroundColor {
  const surface = surfaceAt(x, z);
  const ridge = Math.sin(x * .036 + z * .018) * Math.cos(z * .025 - x * .041);
  const grain = Math.sin(z * .41 + x * .9) * Math.sin(x * .38 - z * .51) * 3;
  const warm = smooth((z - 680) / 220);
  const woods = smooth((z - 232) / 105) * (1 - smooth((z - 680) / 115));
  const detail = ridge * 17 + 5 * Math.sin(x * .16 - z * .23) + grain;
  if (surface === 'asphalt') {
    const stripe = Math.abs(z - 951) < 1.8 && Math.floor((x + 112) / 10) % 2 === 0;
    return stripe ? [206, 179, 99] : [80 + grain, 86 + grain, 86 + grain];
  }
  if (surface === 'mud') return [99 + detail * .45, 74 + detail * .40, 53 + grain];
  const trailX = Math.sin(z * .016 - .73) * 22 + Math.sin(z * .038) * 5;
  const trail = (1 - smooth((Math.abs(x - trailX) - 1.2) / 3.5)) * (1 - smooth((z - 478) / 110));
  const exposed = smooth((z - 750) / 9) * (1 - smooth((z - 777) / 11));
  return [
    120 - woods * 35 + warm * 47 + exposed * 15 + detail + trail * 31,
    137 - woods * 22 - warm * 13 - exposed * 17 + detail + trail * 12,
    78 - woods * 12 + warm - exposed * 12 + detail * .56 + y * .035 + trail * 6,
  ];
}

export function scenicGround(field: ReturnType<typeof createField>, x: number, z: number) {
  const edgeX = Math.max(-HALF_WIDTH, Math.min(HALF_WIDTH, x));
  const edgeZ = Math.max(MIN_Z, Math.min(MAX_Z, z));
  const base = field.height(edgeX, edgeZ);
  const distance = Math.hypot(edgeX - x, edgeZ - z);
  const blend = smooth(distance / 115);
  const ridge = Math.sin(x * .017 + z * .012) * 19 + Math.cos(z * .022 - x * .016) * 14;
  return base + blend * (ridge - Math.min(66, distance * .27));
}

export function plantPatches(seed: number): Obstacle[] {
  const rng = randomFor(seed ^ 0xaf911678);
  const plants: Obstacle[] = [];
  for (let i = 0; i < 690; i++) {
    const centerX = (rng() - .5) * 288;
    const centerZ = MIN_Z + rng() * (i < 550 ? MAX_Z - MIN_Z : 161);
    for (let patch = 0; patch < 4; patch++) {
      const x = centerX + (rng() - .5) * 5;
      const z = centerZ + (rng() - .5) * 8;
      if (surfaceAt(x, z) !== 'grass') continue;
      plants.push({ x, z, type: 'rock', size: .24 + rng() * .61, angle: rng() * Math.PI * 2 });
    }
  }
  return plants;
}

export function distantOutline(angle: number, layer: number) {
  const base = .5 + Math.sin(angle * 3 + layer * 1.7) * .22 + Math.cos(angle * 7 - layer * 2) * .16;
  const spur = Math.sin(angle * 13 + .8 + layer) * .075 + Math.sin(angle * 21 + layer * 5) * .041;
  return base + spur;
}
