import type { FlappyPipe, GameWorldSnapshot, NetPlayerState, SpeedPreset } from '../shared/protocol';
import {
  FLAPPY_BIRD_RADIUS, FLAPPY_FLAP_VELOCITY, FLAPPY_GRACE_SECONDS, FLAPPY_GROUND_Y,
  flappyHoverY, flappyScrollSpeed, getSpeedMultiplier, stepFlappyFlight,
} from './rules';

const MAX_LOOKAHEAD_MS = 260;
const TAP_LIFETIME_MS = 450;
const FLIGHT_STEP_MS = 16;

interface Tap {
  id: number;
  at: number;
}

interface Flight {
  y: number;
  vy: number;
  lastTap?: number;
}

function flyFor(flight: Flight, start: number, end: number) {
  for (let at = start; at < end;) {
    const step = Math.min(FLIGHT_STEP_MS, end - at);
    stepFlappyFlight(flight, step / 1000);
    at += step;
  }
}

export class FlappyPrediction {
  private round = '';
  private source: GameWorldSnapshot | null = null;
  private anchorAt = 0;
  private shownAt = 0;
  private taps: Tap[] = [];
  private previousTapCount: number | null = null;
  private yCorrection = 0;
  private scrollCorrection = 0;
  private shownScroll = 0;
  private output: GameWorldSnapshot | null = null;
  private localBird: NetPlayerState | null = null;
  private birds: NetPlayerState[] = [];
  private pipes: FlappyPipe[] = [];

  tap(id: number, now: number, round: string) {
    if (!this.source || this.round !== round) return;
    this.previousTapCount ??= this.taps.length;
    this.taps.push({ id, at: now });
  }

  sample(confirmed: GameWorldSnapshot, blended: GameWorldSnapshot, now: number, selfId: string, round: string, speed: SpeedPreset) {
    const before = this.source;
    const reset = !before || this.round !== round || confirmed.elapsed < before.elapsed;
    const newestBird = confirmed.players.find(player => player.id === selfId);
    const previousBird = before?.players.find(player => player.id === selfId);
    const received = reset || confirmed.elapsed !== before?.elapsed ||
      newestBird?.lastFlapId !== previousBird?.lastFlapId || newestBird?.alive !== previousBird?.alive;
    const multiplier = getSpeedMultiplier(speed);
    const delta = Math.max(0, now - this.shownAt);
    this.shownAt = now;
    const expiringTap = this.taps[0] && now - this.taps[0].at > TAP_LIFETIME_MS;
    const oldFlight = previousBird?.alive && !reset && (received || this.previousTapCount !== null || expiringTap)
      ? this.project(previousBird, now, this.taps.slice(0, this.previousTapCount ?? this.taps.length))
      : null;
    const oldScroll = before && !reset ? this.trackAt(before, now, multiplier) : confirmed.worldScroll;
    if (reset) {
      this.round = round;
      this.taps = [];
      this.yCorrection = this.scrollCorrection = 0;
      this.shownScroll = confirmed.worldScroll;
    }
    if (received) {
      this.source = confirmed;
      this.anchorAt = now - Math.min(180, Math.max(0, confirmed.renderAgeMs ?? 0));
      if (!reset) this.scrollCorrection += oldScroll - this.trackAt(confirmed, now, multiplier);
    }
    const confirmedTap = newestBird?.lastFlapId ?? 0;
    while (this.taps.length && (this.taps[0].id <= confirmedTap || now - this.taps[0].at > TAP_LIFETIME_MS)) {
      this.taps.shift();
    }
    if (newestBird?.alive) {
      const flight = this.project(newestBird, now, this.taps);
      if (oldFlight) this.yCorrection += oldFlight.y - flight.y;
      this.yCorrection = Math.max(-96, Math.min(96, this.yCorrection)) * Math.exp(-delta / 78);
      this.localBird ??= { ...newestBird };
      Object.assign(this.localBird, newestBird, {
        y: Math.max(FLAPPY_BIRD_RADIUS + 8, Math.min(FLAPPY_GROUND_Y - FLAPPY_BIRD_RADIUS, flight.y + this.yCorrection)),
        vy: flight.vy,
      });
      if (flight.lastTap !== undefined) {
        this.localBird.flapImpulseAt = Math.max(Number.EPSILON, this.flightTime(confirmed, now) - (now - flight.lastTap) / 1000);
      }
    } else {
      this.taps = [];
      this.yCorrection = 0;
      this.localBird = null;
    }
    this.previousTapCount = null;

    this.scrollCorrection = Math.max(-100, Math.min(100, this.scrollCorrection)) * Math.exp(-delta / 78);
    this.shownScroll = Math.max(this.shownScroll, this.trackAt(confirmed, now, multiplier) + this.scrollCorrection);
    const scrollDelta = this.shownScroll - confirmed.worldScroll;
    this.pipes.length = confirmed.pipes.length;
    for (let i = 0; i < confirmed.pipes.length; i += 1) {
      const pipe = confirmed.pipes[i];
      const rendered = this.pipes[i] ?? (this.pipes[i] = { ...pipe });
      Object.assign(rendered, pipe);
      rendered.x -= scrollDelta;
    }

    this.birds.length = blended.players.length;
    for (let i = 0; i < blended.players.length; i += 1) {
      const bird = blended.players[i];
      this.birds[i] = bird.id === selfId && this.localBird ? this.localBird : bird;
    }
    this.output ??= { ...blended };
    return Object.assign(this.output, blended, {
      elapsed: this.flightTime(confirmed, now),
      worldScroll: this.shownScroll,
      players: this.birds,
      pipes: this.pipes,
    });
  }

  private endAt(now: number) {
    return Math.min(now, this.anchorAt + MAX_LOOKAHEAD_MS);
  }

  private flightTime(world: GameWorldSnapshot, now: number) {
    return world.elapsed + (this.endAt(now) - this.anchorAt) / 1000;
  }

  private trackAt(world: GameWorldSnapshot, now: number, multiplier: number) {
    return world.worldScroll + flappyScrollSpeed(world.elapsed, multiplier) * (this.endAt(now) - this.anchorAt) / 1000;
  }

  private project(bird: NetPlayerState, now: number, taps: Tap[]): Flight {
    const source = this.source;
    const flight: Flight = { y: bird.y, vy: bird.vy };
    if (!source) return flight;
    let limit = this.anchorAt + MAX_LOOKAHEAD_MS;
    let at = this.anchorAt;
    let hover = !bird.flapImpulseAt && source.elapsed < FLAPPY_GRACE_SECONDS;
    const hoverUntil = this.anchorAt + (FLAPPY_GRACE_SECONDS - source.elapsed) * 1000;

    const advanceTo = (to: number) => {
      if (hover) {
        const hoverEnd = Math.min(to, hoverUntil);
        flight.y = flappyHoverY(source.elapsed + (hoverEnd - this.anchorAt) / 1000, bird.colorIndex);
        flight.vy = 0;
        at = hoverEnd;
        hover = at < hoverUntil;
      }
      flyFor(flight, at, to);
      at = to;
    };

    for (const tap of taps) {
      if (tap.at > now) break;
      advanceTo(Math.max(at, Math.min(tap.at, limit)));
      at = Math.max(at, tap.at);
      limit = Math.max(limit, at + 150);
      flight.vy = FLAPPY_FLAP_VELOCITY;
      flight.lastTap = tap.at;
      hover = false;
    }
    advanceTo(Math.max(at, Math.min(now, limit)));
    return flight;
  }
}
