import RAPIER from '@dimforge/rapier3d-compat';
import { COURSE_LENGTH, COLS, HALF_WIDTH, MAX_Z, MIN_Z, ROWS, START_Z, surfaceAt, type Obstacle, type Tire, createField } from './course';

export const STEP = 1 / 90;
const radians = (degrees: number) => degrees * Math.PI / 180;
export type Launch = { x: number; aim: number; tilt: number; power: number };
export type Result = { distance: number; peak: number; airtime: number; reason: string };
type Hit = { strength: number; broken?: number };

export function rotationFor(aim: number, tilt: number) {
  const h = radians(aim) / 2, t = radians(tilt) / 2;
  return { x: Math.sin(h) * Math.sin(t), y: Math.sin(h) * Math.cos(t),
    z: Math.cos(h) * Math.sin(t), w: Math.cos(h) * Math.cos(t) };
}

export class Downhill {
  readonly world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  readonly ground;
  readonly events = new RAPIER.EventQueue(true);
  readonly broken = new Set<number>();
  private fences = new Map<number, { index: number; collider: RAPIER.Collider }>();
  private bodyCollider: RAPIER.Collider | null = null;
  body: RAPIER.RigidBody | null = null;
  private tire: Tire | null = null;
  private still = 0;
  private time = 0;
  private surface = 'grass';
  private wasAirborne = false;
  speed = 0;
  heightAboveGround = 0;
  result: Result = { distance: 0, peak: 0, airtime: 0, reason: '' };

  constructor(readonly field: ReturnType<typeof createField>, readonly obstacles: Obstacle[]) {
    this.world.timestep = STEP;
    this.world.maxCcdSubsteps = 4;
    this.world.numSolverIterations = 5;
    this.ground = this.world.createCollider(
      RAPIER.ColliderDesc.heightfield(ROWS, COLS, field.values, { x: HALF_WIDTH * 2, y: 1, z: MAX_Z - MIN_Z })
        .setTranslation(0, 0, (MAX_Z + MIN_Z) / 2).setFriction(.9).setRestitution(.18),
    );
    obstacles.forEach((obstacle, index) => this.place(obstacle, index));
  }

  private place(obstacle: Obstacle, index: number) {
    const { x, z, size, type } = obstacle;
    const y = this.field.height(x, z);
    const yaw = rotationFor(obstacle.angle * 180 / Math.PI, 0);
    let collider: RAPIER.ColliderDesc;
    if (type === 'pine') {
      collider = RAPIER.ColliderDesc.cylinder(size * 1.65, size * .14).setTranslation(x, y + size * 1.45, z);
    } else if (type === 'rock') {
      collider = RAPIER.ColliderDesc.roundCuboid(size * .57, size * .29, size * .47, size * .17)
        .setRotation(yaw).setTranslation(x, y + size * .24, z);
    } else if (type === 'hay') {
      collider = RAPIER.ColliderDesc.cuboid(size * .85, size * .55, size * .72).setRotation(yaw)
        .setTranslation(x, y + size * .45, z).setFriction(1.9);
    } else {
      collider = RAPIER.ColliderDesc.cuboid(size, .70, .17).setTranslation(x, y + .70, z);
    }
    const instance = this.world.createCollider(collider.setRestitution(type === 'hay' ? 0 : .23));
    if (type === 'fence') this.fences.set(instance.handle, { index, collider: instance });
  }

  reset() {
    if (this.body) this.world.removeRigidBody(this.body);
    this.body = this.bodyCollider = this.tire = null;
    for (const index of this.broken) this.place(this.obstacles[index], index);
    this.broken.clear();
    this.still = this.time = this.speed = this.heightAboveGround = 0;
    this.wasAirborne = false;
    this.surface = 'grass';
    this.ground.setFriction(.9);
    this.ground.setRestitution(.18);
    this.result = { distance: 0, peak: 0, airtime: 0, reason: '' };
  }

  launch(tire: Tire, controls: Launch) {
    this.reset();
    this.tire = tire;
    const { x, aim, tilt, power } = controls;
    const y = this.field.height(x, START_Z) + tire.radius + .20;
    const velocity = 3.6 + tire.push * Math.max(.10, Math.min(1, power));
    const yaw = radians(aim);
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, START_Z)
      .setRotation(rotationFor(aim, tilt)).setLinvel(Math.sin(yaw) * velocity, -.3, Math.cos(yaw) * velocity)
      .setAngvel({ x: Math.cos(yaw) * velocity / tire.radius, y: 0, z: -Math.sin(yaw) * velocity / tire.radius })
      .setLinearDamping(.022).setAngularDamping(.09).setCcdEnabled(true).setAdditionalSolverIterations(2));
    this.bodyCollider = this.world.createCollider(
      RAPIER.ColliderDesc.roundCylinder(tire.width / 2 - .045, tire.radius - .045, .045)
        .setRotation(rotationFor(0, 90)).setMass(tire.mass).setFriction(tire.friction).setRestitution(tire.bounce)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), this.body,
    );
  }

  step(): Hit | undefined {
    const body = this.body, tire = this.tire;
    if (!body || !tire || this.result.reason) return;
    const p = body.translation(), v = body.linvel();
    const surface = surfaceAt(p.x, p.z);
    if (surface !== this.surface) {
      this.surface = surface;
      this.ground.setFriction(surface === 'mud' ? 1.20 : surface === 'asphalt' ? .64 : .90);
      this.ground.setRestitution(surface === 'asphalt' ? .60 : surface === 'mud' ? 0 : .18);
    }
    const onGround = p.y - this.field.height(p.x, p.z) < tire.radius + .46;
    const horizontal = Math.hypot(v.x, v.z);
    if (onGround && horizontal > .14) {
      const drag = tire.drag + (surface === 'mud' ? tire.mud * .52 : surface === 'asphalt' ? .009 : .032);
      const factor = Math.exp(-drag * STEP);
      body.setLinvel({ x: v.x * factor, y: v.y, z: v.z * factor }, true);
    }

    this.world.step(this.events);
    let hit: Hit | undefined;
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started || (a !== this.bodyCollider?.handle && b !== this.bodyCollider?.handle)) return;
      const other = a === this.bodyCollider.handle ? b : a;
      const fence = this.fences.get(other);
      if (fence && tire.mass * horizontal > 520) {
        this.fences.delete(other);
        this.broken.add(fence.index);
        this.world.removeCollider(fence.collider, true);
        hit = { strength: horizontal, broken: fence.index };
      } else if (other !== this.ground.handle && horizontal > 3) {
        hit = { strength: horizontal };
      }
    });

    const position = body.translation();
    const velocity = body.linvel();
    this.speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    this.heightAboveGround = Math.max(0, position.y - this.field.height(position.x, position.z) - tire.radius);
    const airborne = this.heightAboveGround > .65;
    if (airborne) this.result.airtime += STEP;
    if (this.wasAirborne && !airborne && v.y < -2.5 && !hit) hit = { strength: -v.y };
    this.wasAirborne = airborne;

    this.time += STEP;
    this.result.distance = Math.min(COURSE_LENGTH, Math.max(this.result.distance, position.z - START_Z));
    this.result.peak = Math.max(this.result.peak, this.speed);
    const spin = body.angvel();
    const stopped = this.speed < .46 && Math.hypot(spin.x, spin.y, spin.z) < .85 && !airborne;
    this.still = stopped ? this.still + STEP : 0;
    if (position.z - START_Z >= COURSE_LENGTH) this.result.reason = 'Garis finis tercapai';
    else if (Math.abs(position.x) > HALF_WIDTH + tire.radius || position.z < MIN_Z - 3 || position.y < -45) this.result.reason = 'Ban keluar lintasan';
    else if (this.still >= 3) this.result.reason = 'Ban berhenti selama 3 detik';
    else if (this.time >= 120) this.result.reason = 'Batas waktu lintasan tercapai';
    return hit;
  }
}

export const initializePhysics = () => RAPIER.init();
