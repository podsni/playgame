import { START_Z, type createField, type Obstacle, type Tire } from './course';
import type { OrbitCamera } from './camera';
import { distantOutline, groundTint, plantPatches, scenicGround } from './landscape';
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
  render(dt: number, running: boolean, speed: number, air: number, orbit: OrbitCamera, motion: boolean): void;
  dispose(): void;
}

export class LightView implements RaceView {
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private resize: ResizeObserver;
  private width = 0;
  private height = 0;
  private position: Vector = { x: 0, y: 0, z: START_Z };
  private rotation: Rotation = { x: 0, y: 0, z: 0, w: 1 };
  private radius = 1;
  private widthOfTire = .47;
  private aim = 0;
  private flag = { x: 0, z: 0 };
  private removed = new Set<number>();
  private shake = 0;
  private firstFrame = true;
  private items: { item: Obstacle; index: number; y: number; foliage: boolean }[];
  private renderClock = 0;

  constructor(private mount: HTMLElement, private field: ReturnType<typeof createField>, obstacles: Obstacle[], seed: number) {
    const context = this.canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('Canvas 2D tidak tersedia.');
    this.ctx = context;
    this.items = [...obstacles, ...plantPatches(seed)].map((item,index) => ({
      item, index, y: scenicGround(field,item.x,item.z), foliage: index >= obstacles.length,
    }));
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

  render(dt: number, running: boolean, speed: number, air: number, orbit: OrbitCamera, motion: boolean) {
    this.renderClock += dt;
    if (!this.firstFrame && this.renderClock < 1 / 32) return;
    dt = this.renderClock;
    this.renderClock = 0;
    const { ctx, width, height } = this;
    if (!width || !height) return;
    const p = this.position;
    this.firstFrame = false;
    orbit.update(p, dt, speed, width < height, (x,z) => scenicGround(this.field,x,z));
    const eye = orbit.eye;
    const dx = orbit.target.x - eye.x, dy = orbit.target.y - eye.y, dz = orbit.target.z - eye.z;
    const length = Math.hypot(dx,dy,dz), horizontal = Math.hypot(dx,dz);
    const fx = dx / horizontal, fz = dz / horizontal;
    const cosine = horizontal / length, sine = dy / length;
    const focal = height * .5 / Math.tan((width < height ? 62 : 54) * Math.PI / 360);
    const shake = motion ? this.shake * Math.sin(performance.now() / 28) : 0;
    this.shake *= Math.exp(-12 * dt);
    const depthAt = (x: number, z: number) => (x-eye.x)*fx + (z-eye.z)*fz;
    const project = (x: number, y: number, z: number): Point => {
      const lateral = -(x-eye.x)*fz + (z-eye.z)*fx;
      const forward = depthAt(x,z);
      const vertical = y-eye.y;
      const scale = focal / Math.max(1.7,forward*cosine + vertical*sine);
      return { x: width*.5 + lateral*scale + shake,
        y: height*.5 - (vertical*cosine - forward*sine)*scale, scale };
    };
    const pointsAt = (x: number, z: number) => project(x,scenicGround(this.field,x,z),z);

    ctx.clearRect(0,0,width,height);
    const heading = Math.atan2(fx,fz);
    const sky = ctx.createLinearGradient(0,0,0,height*.71);
    sky.addColorStop(0,'#7dacc1');
    sky.addColorStop(.53,'#c6d5c2');
    sky.addColorStop(1,'#f4d29a');
    ctx.fillStyle = sky;
    ctx.fillRect(0,0,width,height);
    const sunOffset = Math.atan2(Math.sin(-.66-heading),Math.cos(-.66-heading));
    if (Math.abs(sunOffset) < 1.55) {
      const sunX = width*.5 - Math.tan(sunOffset)*focal;
      const sunY = Math.max(19,height*(.19 - orbit.pitch*.20));
      const halo = ctx.createRadialGradient(sunX,sunY,4,sunX,sunY,86);
      halo.addColorStop(0,'#fff7c4d9');
      halo.addColorStop(1,'#ffe5a500');
      ctx.fillStyle = halo;
      ctx.fillRect(sunX-86,sunY-86,172,172);
      ctx.beginPath();
      ctx.arc(sunX,sunY,13,0,Math.PI*2);
      ctx.fillStyle='#fff2bf';
      ctx.fill();
    }
    for (let layer=0;layer<4;layer++) {
      const ridge: Point[] = [];
      for (let x=0;x<=width+10;x+=10) {
        const angle=heading-Math.atan((x-width*.5)/focal);
        const hill=distantOutline(angle,layer);
        const skyline=height*(.29 + layer*.064 - orbit.pitch*.18 - hill*(.105 + layer*.026));
        ridge.push({x,y:skyline,scale:1});
      }
      ridge.push({x:width+10,y:height,scale:1},{x:0,y:height,scale:1});
      this.polygon(ridge,['#d0c4ae','#a7af99','#85977e','#637d62'][layer]);
    }

    const distances = [3.0,4.5,6.3,8.6,11.6,15,19.7,25,32,41,52,65,81,102,130,165,215,282,355];
    const columns = width < 610 ? 18 : 25;
    const plane = distances.map(depth => {
      const row = [];
      const span = depth * width / focal * .70 + 5;
      for (let i=0;i<=columns;i++) {
        const side=(i/columns*2-1)*span;
        const x=eye.x+depth*fx-side*fz, z=eye.z+depth*fz+side*fx;
        const y=scenicGround(this.field,x,z);
        row.push({screen:project(x,y,z),x,y,z});
      }
      return row;
    });
    for (let depth=plane.length-1;depth>0;depth--) {
      const far=plane[depth], near=plane[depth-1];
      const fade=Math.min(.66, distances[depth]/485);
      for (let col=0;col<columns;col++) {
        const a=far[col], b=far[col+1], c=near[col+1], d=near[col];
        const corners=[a.screen,b.screen,c.screen,d.screen];
        if (corners.every(v=>v.x<-4 || v.y>height+5) || corners.every(v=>v.x>width+4)) continue;
        const [r,g,bg]=groundTint((a.x+c.x)*.5,(a.z+c.z)*.5,(a.y+c.y)*.5);
        const lambert=Math.max(-13,Math.min(13,(a.y-b.y)*3 + (c.y-b.y)*.45));
        const lit = [r,g,bg].map((v,index)=>Math.round((v+lambert)*(1-fade)+[200,195,145][index]*fade));
        this.polygon(corners,`rgb(${lit[0]} ${lit[1]} ${lit[2]})`);
      }
    }

    const visible = [];
    for (const entry of this.items) {
      const {item,index,foliage} = entry;
      const depth=depthAt(item.x,item.z);
      const lateral = Math.abs(-(item.x-eye.x)*fz + (item.z-eye.z)*fx);
      if (depth>2.8 && depth<(foliage?53:192) && lateral < depth * width / focal * .70 + 9 &&
          !this.removed.has(index)) visible.push({ ...entry, depth });
    }
    visible.sort((left,right)=>right.depth-left.depth);
    for (const {item,y,foliage,index,depth} of visible) {
      const point=project(item.x,y,item.z);
      if (point.x < -100 || point.x > width+100 || point.y>height+80) continue;
      const size=point.scale*item.size;
      const f=(x:number,y:number)=>({x:point.x+size*x,y:point.y+size*y,scale:point.scale});
      ctx.globalAlpha = 1 - Math.min(.48,depth/375);
      if (foliage) {
        const hue=index%7===0 ? '#edcd81' : index%3===0 ? '#849249' : '#546e39';
        this.polygon([f(-.45,0),f(-.25,-.55),f(-.12,0),f(.16,-.8),f(.15,0),f(.42,-.41),f(.32,0)],hue);
      } else if (item.type==='pine') {
        ctx.fillStyle='#674b32';
        ctx.fillRect(point.x-size*.11,point.y-size*2.85,size*.22,size*2.85);
        this.polygon([f(-.82,-1),f(.78,-1),f(0,-3.4)],'#334c35');
        this.polygon([f(-.60,-1.8),f(.58,-1.8),f(0,-3.75)],'#42623b');
        this.polygon([f(-.42,-2.52),f(.42,-2.52),f(0,-4.07)],'#65804a');
        this.polygon([f(0,-4.07),f(.42,-2.52),f(.03,-2.68)],'#3b5d38');
      } else {
        this.polygon([f(-.77,0),f(.76,0),f(.6,-.72),f(-.37,-.85)],item.type==='rock'?'#776c59':'#ac7742');
        this.polygon([f(-.37,-.85),f(.6,-.72),f(.27,-.40),f(-.60,-.35)],item.type==='rock'?'#a2967d':'#dca050');
      }
      ctx.globalAlpha=1;
    }
    if (this.flag.z && depthAt(this.flag.x,this.flag.z)>3 && depthAt(this.flag.x,this.flag.z)<200) {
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
    const {x:qx,y:qy,z:qz,w:qw}=this.rotation;
    const along = Math.abs(fx*(1-2*(qy*qy+qz*qz)) + fz*2*(qx*qz-qw*qy));
    const cross = Math.min(.94,.23 + this.widthOfTire*.30 + along*.57);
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
