import type { GameWorldSnapshot } from '../shared/protocol';

type Tween = (progress: number) => void;

const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

function cycle(from: number, to: number, progress: number, period: number) {
  const delta = (to - from + period) % period;
  return (from + delta * progress + period) % period;
}

type Entity = { id: string | number };
type NumericKeys<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T];

function matchEntities<T extends Entity>(
  output: T[], from: T[], next: T[], fields: NumericKeys<T>[], tweens: Tween[],
  duration: (entity: T) => number = () => 1,
  canTween: (from: T, next: T) => boolean = () => true,
) {
  const positions = new Map(from.map(entity => [entity.id, entity]));
  for (let i = 0; i < next.length; i += 1) {
    const target = next[i];
    const previous = positions.get(target.id);
    if (!previous || !canTween(previous, target)) continue;
    const shown = output[i] as Record<NumericKeys<T>, number>;
    const before = previous as Record<NumericKeys<T>, number>;
    const after = target as Record<NumericKeys<T>, number>;
    const factor = duration(target);
    const pairs = fields.map(field => ({ field, from: before[field], to: after[field] }));
    tweens.push(progress => {
      const t = Math.min(1, progress / factor);
      for (const pair of pairs) shown[pair.field] = mix(pair.from, pair.to, t);
    });
  }
}

function cloneWorld(world: GameWorldSnapshot): GameWorldSnapshot {
  return {
    ...world,
    players: world.players.map(player => ({ ...player })),
    pipes: world.pipes.map(pipe => ({ ...pipe })),
    hazards: world.hazards.map(hazard => ({ ...hazard })),
    stars: world.stars.map(star => ({ ...star })),
    drones: world.drones.map(drone => ({ ...drone })),
  };
}

export class WorldInterpolation {
  private source: GameWorldSnapshot | null = null;
  private display: GameWorldSnapshot | null = null;
  private arrival = 0;
  private duration = 0;
  private interval = 0;
  private round = '';
  private tweens: Tween[] = [];

  sample(next: GameWorldSnapshot, now: number, selfId: string, round: string): GameWorldSnapshot | null {
    const previous = this.source;
    const shown = this.display;
    const sameRound = previous && shown && this.round === round &&
      previous.gameId === next.gameId && next.elapsed >= previous.elapsed;
    if (sameRound && previous === next) return this.paint(now);
    if (!sameRound || next.roundEnded) {
      this.round = round;
      this.source = next;
      this.display = cloneWorld(next);
      this.arrival = now;
      this.duration = this.interval = 0;
      this.tweens = [];
      return this.display;
    }

    if (next.elapsed > previous.elapsed) {
      this.paint(now);
      const gap = now - this.arrival;
      if (gap > 550) {
        this.round = '';
        return this.sample(next, now, selfId, round);
      }
      this.interval = this.interval ? this.interval * 0.65 + gap * 0.35 : gap;
      this.duration = Math.max(24, Math.min(280, this.interval * 0.95));
      this.source = next;
      this.arrival = now;
      const output = cloneWorld(next);
      this.display = output;

      const fromElapsed = shown.elapsed;
      const fromScroll = shown.worldScroll;
      const fromRhythm = shown.rhythmPhase;
      const tweens = this.tweens = [
        progress => {
          output.elapsed = mix(fromElapsed, next.elapsed, progress);
          output.worldScroll = mix(fromScroll, next.worldScroll, progress);
          output.rhythmPhase = cycle(fromRhythm, next.rhythmPhase, Math.min(1, progress * 1.65), 1);
        },
      ];
      matchEntities(output.players, shown.players, next.players,
        ['x', 'y', 'vx', 'vy', 'dashCooldown', 'overheatTimer', 'invulnTimer'], tweens,
        player => player.id === selfId ? 0.52 : 1,
        (from, to) => from.alive && to.alive && !to.finished);
      matchEntities(output.pipes, shown.pipes, next.pipes, ['x', 'gapY'], tweens);
      matchEntities(output.hazards, shown.hazards, next.hazards, ['x', 'y', 'telegraph'], tweens);
      matchEntities(output.stars, shown.stars, next.stars, ['ttl'], tweens);
      matchEntities(output.drones, shown.drones, next.drones, ['x', 'y', 'telegraph'], tweens);
    }
    return this.paint(now);
  }

  private paint(now: number) {
    const progress = this.duration ? Math.min(1, Math.max(0, (now - this.arrival) / this.duration)) : 1;
    for (const tween of this.tweens) tween(progress);
    if (progress === 1) this.tweens = [];
    return this.display;
  }
}
