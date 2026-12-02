import { HALF_WIDTH, MAX_Z, MIN_Z, START_Z, surfaceAt, type createField, type Obstacle, type Tire } from './course';
import type { Launch } from './physics';

type Vector = { x: number; y: number; z: number };
type Rotation = Vector & { w: number };
type Point = { x: number; y: number; scale: number };
export interface RaceView {
  setup(tire: Tire, controls: Launch): void;
  markRecord(distance: number, x: number): void;
  reset(): void;
  pose(position: Vector, rotation: Rotation): void;
  impact(strength: number, broken?: number): void;
  render(dt: number, running: boolean, speed: number, air: number, sideCamera: boolean, motion: boolean): void;
  dispose(): void;
}

export class LightView implements RaceView {
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private resize: ResizeObserver;
  private width = 0;
  private height = 0;
  private position: Vector = { x: 0, y: 0, z: START_Z };
  private follow: Vector = { ...this.position };
  private rotation: Rotation = { x: 0, y: 0, z: 0, w: 1 };
  private radius = 1;
  private widthOfTire = .47;
  private aim = 0;
  private flag = { x: 0, z: 0 };
  private removed = new Set<number>();
  private shake = 0;
  private firstFrame = true;
  private renderClock = 0;

  constructor(private mount: HTMLElement, private field: ReturnType<typeof createField>, private obstacles: Obstacle[]) {
    const context = this.canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('Canvas 2D tidak tersedia.');
    this.ctx = context;
    this.canvas.setAttribute('aria-hidden','true');
    mount.append(this.canvas);
    this.resize = new ResizeObserver(() => this.resizeCanvas());
    this.resize.observe(mount);
    this.resizeCanvas();
  }

  private resizeCanvas() {
    this.width = this.mount.clientWidth;
    this.height = this.mount.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.3);
    this.canvas.width = Math.max(1, this.width * ratio);
    this.canvas.height = Math.max(1, this.height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  setup(tire: Tire, controls: Launch) {
    this.radius = tire.radius;
    this.widthOfTire = tire.width;
    this.aim = controls.aim * Math.PI / 180;
    this.position = { x: controls.x, y: this.field.height(controls.x, START_Z) + tire.radius + .2, z: START_Z };
    const tilt = controls.tilt * Math.PI / 360;
    this.rotation = { x: 0, y: 0, z: Math.sin(tilt), w: Math.cos(tilt) };
  }
  markRecord(distance: number, x: number) { this.flag = { x, z: distance ? distance + START_Z : 0 }; }
  reset() { this.firstFrame = true; this.removed.clear(); this.shake = 0; }
  pose(position: Vector, rotation: Rotation) { this.position = position; this.rotation = rotation; }

  impact(strength: number, broken?: number) {
    this.shake = Math.max(this.shake, Math.min(8, strength * .34));
    if (broken !== undefined) this.removed.add(broken);
  }

  private polygon(points: Point[], fill: string) {
    const ctx = this.ctx;
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const { x, y } = points[i];
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  render(dt: number, running: boolean, speed: number, air: number, sideCamera: boolean, motion: boolean) {
    this.renderClock += dt;
    if (!this.firstFrame && this.renderClock < 1 / 32) return;
    dt = this.renderClock;
    this.renderClock = 0;
    const { ctx, width, height } = this;
    if (!width || !height) return;
    const p = this.position;
    const a = this.firstFrame ? 1 : 1 - Math.exp(-7 * dt);
    this.firstFrame = false;
    this.follow.x += (p.x - this.follow.x) * a;
    this.follow.y += (p.y - this.follow.y) * a;
    this.follow.z += (p.z - this.follow.z) * a;
    const focal = Math.min(width * .94, height * 1.07);
    const back = (sideCamera ? 17 : 11) + Math.min(6, speed * .14);
    const eyeX = this.follow.x + (sideCamera ? 4.8 : -1.8);
    const eyeY = this.follow.y + 5 + speed * .05;
    const eyeZ = this.follow.z - back;
    const shake = motion ? this.shake * Math.sin(performance.now() / 28) : 0;
    this.shake *= Math.exp(-12 * dt);
    const project = (x: number, y: number, z: number): Point => {
      const scale = focal / Math.max(2, z - eyeZ);
      return { x: width * .50 + (x - eyeX) * scale + shake, y: height * .27 + (eyeY - y) * scale, scale };
    };

    ctx.clearRect(0, 0, width, height);
    for (let row = 0; row < 3; row++) {
      const ridge = [];
      for (let x = 0; x <= width + 18; x += 18) {
        const skyline = height * (.32 + row * .09) + Math.sin(x / 56 + row * 5) * height * .054 +
          Math.cos(x / 22 + row) * height * .032;
        ridge.push({ x, y: skyline, scale: 1 });
      }
      ridge.push({ x: width + 18, y: height, scale: 1 }, { x: 0, y: height, scale: 1 });
      this.polygon(ridge, ['#b9b09b','#999d82','#7e8766'][row]);
    }

    const positionX = Math.round(this.follow.x / 8) * 8;
    const startX = Math.max(-HALF_WIDTH, positionX - 88);
    const endX = Math.min(HALF_WIDTH, positionX + 88);
    const front = Math.max(MIN_Z, Math.ceil((eyeZ + 3) / 7) * 7);
    const end = Math.min(MAX_Z, front + 245);
    const pointsAt = (x: number, z: number) => project(x, this.field.height(x, z), z);
    const palette = [['#8d9651','#949d58'],['#68794d','#6f8054'],['#947c54','#9e865e']];
    for (let z = end; z > front; z -= 7) {
      const colors = palette[z < 300 ? 0 : z < 700 ? 1 : 2];
      for (let x = startX; x < endX; x += 8) {
        const right = Math.min(endX, x + 8);
        const corners = [pointsAt(x, z), pointsAt(right, z), pointsAt(right, z - 7), pointsAt(x, z - 7)];
        if (corners.every(point => point.x < -8) || corners.every(point => point.x > width + 8)) continue;
        const surface = surfaceAt(x + 4, z - 3.5);
        this.polygon(corners, surface === 'mud' ? '#715643' : surface === 'asphalt' ? '#575b5e' : colors[Math.abs(Math.round(x / 8 + z / 7)) % 2]);
      }
    }

    const visible = this.obstacles.map((item,index) => ({ item,index }))
      .filter(({item,index}) => item.z > eyeZ + 3 && item.z < end && !this.removed.has(index))
      .sort((left,right) => right.item.z - left.item.z);
    for (const {item} of visible) {
      const point = pointsAt(item.x, item.z);
      if (point.x < -120 || point.x > width + 120) continue;
      const size = point.scale * item.size;
      const f = (x:number,y:number) => ({x: point.x + size * x,y: point.y + size * y,scale:point.scale});
      if (item.type === 'pine') {
        ctx.fillStyle = '#62472d';
        ctx.fillRect(point.x - size * .12, point.y - size * 2.8, size * .24, size * 2.8);
        this.polygon([f(-.8,-1),f(.76,-1),f(0,-3.5)],'#314736');
        this.polygon([f(-.55,-2),f(.57,-2),f(0,-4)],'#455f41');
      } else {
        this.polygon([f(-.77,0),f(.76,0),f(.6,-.72),f(-.37,-.85)],item.type === 'rock' ? '#77736a' : '#ac7742');
      }
    }
    if (this.flag.z > eyeZ + 3 && this.flag.z < end) {
      const point = pointsAt(this.flag.x, this.flag.z);
      ctx.fillStyle = '#e8dcb8';
      ctx.fillRect(point.x, point.y - point.scale * 4, 2, point.scale * 4);
      ctx.fillStyle = '#ffc16c';
      ctx.fillRect(point.x, point.y - point.scale * 4, point.scale * 2, point.scale * 1.1);
    }

    if (!running) {
      ctx.strokeStyle = '#fff1ab'; ctx.setLineDash([6,5]); ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 1; i <= 18; i++) {
        const dist = i * 2;
        const target = pointsAt(p.x + Math.sin(this.aim) * dist, p.z + Math.cos(this.aim) * dist);
        if (i === 1) ctx.moveTo(target.x, target.y - 1); else ctx.lineTo(target.x, target.y - 1);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
    const ground = pointsAt(p.x,p.z);
    const tire = project(p.x,p.y,p.z);
    const size = tire.scale * this.radius;
    ctx.fillStyle = air > .8 ? '#25291b30' : '#25291b77';
    ctx.beginPath(); ctx.ellipse(ground.x,ground.y,size*1.18,size*.27,0,0,Math.PI*2); ctx.fill();
    ctx.save();
    ctx.translate(tire.x,tire.y);
    ctx.rotate(Math.max(-1.1,Math.min(1.1,2*(this.rotation.x * this.rotation.y + this.rotation.w * this.rotation.z))));
    ctx.lineWidth = Math.max(2,size*.50);
    ctx.strokeStyle = '#262b26';
    const cross = Math.min(.89,.31 + this.widthOfTire * .38 + (sideCamera ? .23 : 0));
    ctx.beginPath(); ctx.ellipse(-size*.10,0,size*cross,size,0,0,Math.PI*2); ctx.stroke();
    ctx.strokeStyle = '#696353';
    ctx.lineWidth = Math.max(1.5,size*.13);
    ctx.beginPath(); ctx.ellipse(size*.06,0,size*cross,size*.88,0,0,Math.PI*2); ctx.stroke();
    if (motion && speed > 6 && air < .3) {
      ctx.fillStyle = '#d9b48262';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(-size * (.35 + Math.random() * 1.75),size * Math.random(),size*.10,0,Math.PI*2); ctx.fill();
      }
    }
    ctx.restore();
  }
  dispose() { this.resize.disconnect(); this.canvas.remove(); }
}
