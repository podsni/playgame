import * as THREE from 'three';
import { COLS, COURSE_LENGTH, HALF_WIDTH, MIN_Z, ROWS, START_Z, randomFor, surfaceAt, type createField, type Obstacle, type Tire } from './course';
import { rotationFor, type Launch } from './physics';

type Vector = { x: number; y: number; z: number };
type Rotation = Vector & { w: number };
const temp = new THREE.Object3D();
const color = new THREE.Color();
const fogColor = '#dfc7a3';

function geometryFor(field: ReturnType<typeof createField>) {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let x = 0; x <= COLS; x += 1) {
    for (let z = 0; z <= ROWS; z += 1) {
      const px = x * field.dx - HALF_WIDTH, pz = MIN_Z + z * field.dz;
      const y = field.values[x * (ROWS + 1) + z];
      vertices.push(px, y, pz);
      const surface = surfaceAt(px, pz);
      const grass = pz < 298 ? '#929b55' : pz < 702 ? '#57643d' : '#8e7852';
      color.set(surface === 'mud' ? '#594337' : surface === 'asphalt' ? '#545761' : grass);
      const shade = Math.sin(px * .15 + pz * .23) * .045 + Math.cos(px * .077 - pz * .062) * .06;
      color.multiplyScalar(1 + shade);
      colors.push(color.r, color.g, color.b);
      if (x === COLS || z === ROWS) continue;
      const a = x * (ROWS + 1) + z, b = a + ROWS + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function instance(geometry: THREE.BufferGeometry, items: Obstacle[], tint: number, field: ReturnType<typeof createField>,
  shape: (item: Obstacle, anchor: number) => [number, number, number, number]) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: tint, roughness: 1 }), items.length);
  items.forEach((item, index) => {
    const [y, a, b, c] = shape(item, field.height(item.x, item.z));
    temp.rotation.set(0, item.angle, 0);
    temp.position.set(item.x, y, item.z);
    temp.scale.set(a, b, c);
    temp.updateMatrix();
    mesh.setMatrixAt(index, temp.matrix);
    mesh.setColorAt(index, color.setScalar(.82 + (index % 11) * .022));
  });
  return mesh;
}

function buildDistantHills(seed: number) {
  const rng = randomFor(seed + 1);
  const group = new THREE.Group();
  for (let line = 0; line < 3; line += 1) {
    const geometry = new THREE.BufferGeometry();
    const positions: number[] = [];
    const z = 500 + line * 360;
    for (let x = -1760; x < 1760; x += 80) {
      const a = 70 + Math.sin(x / 193 + line) * 66 + rng() * 37 + line * 15;
      const b = 85 + Math.cos(x / 273 + line) * 74 + rng() * 44 + line * 21;
      positions.push(x, -70, z, x + 80, -70, z, x + 50, a, z + 30,
        x + 50, a, z + 30, x + 80, -70, z, x + 112, b, z + 40,
        x + 112, b, z + 40, x + 80, -70, z, x + 160, -70, z);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.MeshBasicMaterial({ color: ['#ad9e83','#baa995','#c5ae98'][line], side: THREE.DoubleSide });
    group.add(new THREE.Mesh(geometry, material));
  }
  return group;
}

export class TireView {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(55, 1, .12, 2500);
  private readonly follow = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly spin = new THREE.Group();
  private readonly guide: THREE.Line;
  private readonly shadow: THREE.Mesh;
  private readonly marker = new THREE.Group();
  private readonly barriers = new Map<number, THREE.Group>();
  private readonly resizeObserver: ResizeObserver;
  private readonly points: THREE.Points;
  private readonly flecks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[];
  private fleckIndex = 0;
  private dustClock = 0;
  private shake = 0;
  private tire: Tire | null = null;
  private width = 0;
  private height = 0;
  private snapped = false;

  constructor(private readonly mount: HTMLElement, private readonly field: ReturnType<typeof createField>, obstacles: Obstacle[], seed: number, canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false, powerPreference: 'high-performance', alpha: true });
    this.renderer.setClearColor(0, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.36;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    mount.append(this.renderer.domElement);
    this.scene.fog = new THREE.FogExp2(fogColor, .0042);
    const sun = new THREE.DirectionalLight('#ffd4a2', 2.55);
    sun.position.set(-140, 95, -60);
    this.scene.add(sun, new THREE.HemisphereLight('#cee5f7', '#897656', 1.75));
    this.scene.add(buildDistantHills(seed));
    this.scene.add(new THREE.Mesh(geometryFor(field), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
    this.scene.add(this.spin);
    this.guide = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#fff4ba', transparent: true, opacity: .90 }));
    this.scene.add(this.guide);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 22), new THREE.MeshBasicMaterial({
      color: '#182918', transparent: true, opacity: .35, depthWrite: false,
    }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.055, .075, 4, 7), new THREE.MeshStandardMaterial({ color: '#eee4c7' }));
    pole.position.y = 2.1;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.08), new THREE.MeshStandardMaterial({ color: '#f5a74d', side: THREE.DoubleSide }));
    flag.position.set(1, 3.5, 0);
    this.marker.add(pole, flag);
    this.scene.add(this.marker);
    this.addObstacles(obstacles);
    this.addPosts();
    const positions = new Float32Array(96 * 3);
    positions.fill(10000);
    this.flecks = Array.from({ length: 96 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(dust, new THREE.PointsMaterial({ size: .22, color: '#e2bb83', opacity: .58, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(mount);
    this.resize();
  }

  private addObstacles(obstacles: Obstacle[]) {
    const pines = obstacles.filter(o => o.type === 'pine');
    const rocks = obstacles.filter(o => o.type === 'rock');
    const hay = obstacles.filter(o => o.type === 'hay');
    this.scene.add(
      instance(new THREE.CylinderGeometry(.72, 1, 1, 6), pines, 0x664d36, this.field, (o, y) => [y + o.size * 1.5, o.size * .14, o.size * 3, o.size * .14]),
      instance(new THREE.ConeGeometry(1, 1, 7), pines, 0x334c36, this.field, (o, y) => [y + o.size * 2.1, o.size * .63, o.size * 2.4, o.size * .63]),
      instance(new THREE.ConeGeometry(1, 1, 7), pines, 0x4b623d, this.field, (o, y) => [y + o.size * 3, o.size * .48, o.size * 2.2, o.size * .48]),
      instance(new THREE.DodecahedronGeometry(1, 0), rocks, 0x817766, this.field, (o, y) => [y + o.size * .24, o.size * .77, o.size * .59, o.size * .66]),
      instance(new THREE.BoxGeometry(1, 1, 1), hay, 0xcd9645, this.field, (o, y) => [y + o.size * .46, o.size * 1.68, o.size, o.size * 1.41]),
    );
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5839', roughness: 1 });
    obstacles.forEach((obstacle, index) => {
      if (obstacle.type !== 'fence') return;
      const group = new THREE.Group();
      for (const height of [.54, 1.22]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(obstacle.size * 2, .17, .22), wood);
        plank.position.y = height;
        group.add(plank);
      }
      for (const x of [-obstacle.size, 0, obstacle.size]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(.21, 1.76, .26), wood);
        post.position.set(x, .76, 0);
        group.add(post);
      }
      group.position.set(obstacle.x, this.field.height(obstacle.x, obstacle.z), obstacle.z);
      this.barriers.set(index, group);
      this.scene.add(group);
    });
  }

  private addPosts() {
    const items: Obstacle[] = [];
    for (let i = 1; i <= 12; i++) for (const x of [-89, 89]) items.push({ type:'fence', x, z:i * 100 + START_Z, size:1, angle:0 });
    this.scene.add(instance(new THREE.BoxGeometry(1, 1, 1), items, 0xf0be75, this.field, (_, y) => [y + .75, .32, 1.8, .32]));
    const finish = new THREE.Mesh(new THREE.BoxGeometry(175, .36, .55), new THREE.MeshStandardMaterial({ color: '#ffdd8f' }));
    finish.position.set(0, this.field.height(0, COURSE_LENGTH + START_Z) + 13, COURSE_LENGTH + START_Z);
    this.scene.add(finish);
  }

  private resize() {
    this.width = this.mount.clientWidth;
    this.height = this.mount.clientHeight;
    if (!this.width || !this.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.4, Math.sqrt(1020000 / (this.width * this.height)));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.fov = this.width < 680 ? 62 : 54;
    this.camera.updateProjectionMatrix();
  }

  setup(tire: Tire, controls: Launch) {
    if (this.tire !== tire) this.makeTire(tire);
    const y = this.field.height(controls.x, START_Z) + tire.radius + .20;
    const yaw = controls.aim * Math.PI / 180;
    const vectors = Array.from({ length: 16 }, (_, i) => {
      const d = 2.5 + i * 2.1;
      const x = controls.x + Math.sin(yaw) * d, z = START_Z + Math.cos(yaw) * d;
      return new THREE.Vector3(x, this.field.height(x, z) + .27, z);
    });
    this.guide.geometry.dispose();
    this.guide.geometry = new THREE.BufferGeometry().setFromPoints(vectors);
    this.guide.visible = true;
    this.pose({ x: controls.x, y, z: START_Z }, rotationFor(controls.aim, controls.tilt));
  }

  markRecord(distance: number, x: number) {
    this.marker.visible = distance > 0;
    this.marker.position.set(x, this.field.height(x, distance + START_Z), distance + START_Z);
  }

  reset() {
    this.snapped = false;
    this.shake = 0;
    this.flecks.forEach(fleck => { fleck.life = 0; });
    for (const group of this.barriers.values()) group.visible = true;
  }

  private makeTire(tire: Tire) {
    this.spin.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      (node.material as THREE.Material).dispose();
    });
    this.spin.clear();
    this.tire = tire;
    const rubber = new THREE.MeshStandardMaterial({ color: '#242925', roughness: .94 });
    const width = tire.width;
    const hull = new THREE.Mesh(new THREE.TorusGeometry(tire.radius * .78, tire.radius * .22, 14, 44), rubber);
    hull.rotation.y = Math.PI / 2;
    hull.scale.z = width / (tire.radius * .44);
    this.spin.add(hull);
    const tread = new THREE.InstancedMesh(new THREE.BoxGeometry(width * .74, tire.radius * .08, tire.radius * .134), rubber, 28);
    for (let i = 0; i < 28; i++) {
      const a = Math.PI * 2 * i / 28;
      temp.position.set(0, Math.cos(a) * tire.radius * .97, Math.sin(a) * tire.radius * .97);
      temp.rotation.set(a, 0, i % 2 ? -.20 : .20);
      temp.scale.setScalar(1);
      temp.updateMatrix();
      tread.setMatrixAt(i, temp.matrix);
    }
    this.spin.add(tread);
    for (const side of [-1, 1]) {
      const geometry = new THREE.TorusGeometry(tire.radius * .77, Math.max(.015, tire.radius * .025), 6, 42);
      const accent = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#777464', roughness: .87 }));
      accent.position.x = side * width * .48;
      accent.rotation.y = Math.PI / 2;
      this.spin.add(accent);
    }
  }

  pose(position: Vector, rotation: Rotation) {
    this.spin.position.set(position.x, position.y, position.z);
    this.spin.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    this.shadow.position.set(position.x, this.field.height(position.x, position.z) + .11, position.z);
    this.shadow.scale.setScalar((this.tire?.radius ?? 1) * 1.24);
  }

  impact(strength: number, broken?: number) {
    this.shake = Math.max(this.shake, Math.min(.8, strength * .027));
    if (broken !== undefined) {
      const fence = this.barriers.get(broken);
      if (fence) fence.visible = false;
      this.emit(29, 3.6, 1.1);
    } else this.emit(10, 1.6, .43);
  }

  private emit(count: number, force: number, duration: number) {
    for (let i = 0; i < count; i++) {
      const dust = this.flecks[this.fleckIndex++ % this.flecks.length];
      dust.x = this.spin.position.x + (Math.random() - .5) * .7;
      dust.y = this.shadow.position.y + .25;
      dust.z = this.spin.position.z;
      dust.vx = (Math.random() - .5) * force;
      dust.vy = .3 + Math.random() * force;
      dust.vz = -Math.random() * force;
      dust.life = duration * (.55 + Math.random() * .45);
    }
  }

  render(dt: number, running: boolean, speed: number, air: number, sideCamera: boolean, motion: boolean) {
    this.guide.visible = !running;
    const center = this.spin.position;
    const portrait = this.width < this.height;
    const near = running ? Math.min(11, speed * .23) : 0;
    this.desired.set(center.x + (sideCamera ? 14 : portrait ? 6.2 : 8.4), center.y + (running ? 3.2 + speed * .09 : 6.2), center.z - (sideCamera ? 4 : 11 + near));
    if (!this.snapped) {
      this.follow.copy(this.desired);
      this.look.set(center.x, center.y - 1, center.z + 19);
      this.snapped = true;
    }
    this.follow.lerp(this.desired, 1 - Math.exp(-5 * dt));
    const shake = motion ? this.shake : 0;
    this.shake *= Math.exp(-12 * dt);
    this.camera.position.copy(this.follow);
    this.camera.position.x += (Math.random() - .5) * shake;
    this.camera.position.y += (Math.random() - .5) * shake;
    this.desired.set(center.x, center.y - 1, center.z + (running ? 12 + near * .6 : 19));
    this.look.lerp(this.desired, 1 - Math.exp(-7 * dt));
    this.camera.lookAt(this.look);
    if (running && air < .28 && speed > 3 && motion) {
      this.dustClock += dt * Math.min(35, speed * 2);
      if (this.dustClock >= 1) {
        this.dustClock %= 1;
        const mud = surfaceAt(center.x, center.z) === 'mud';
        (this.points.material as THREE.PointsMaterial).color.set(mud ? '#684532' : '#e2bb83');
        this.emit(mud ? 3 : 2, Math.min(4, speed * .10), .5);
      }
    }
    const positions = this.points.geometry.attributes.position;
    this.flecks.forEach((dust, index) => {
      dust.life -= dt;
      if (dust.life <= 0) { positions.setXYZ(index, 10000, 10000, 10000); return; }
      dust.vy -= 2.7 * dt;
      dust.x += dust.vx * dt;
      dust.y += dust.vy * dt;
      dust.z += dust.vz * dt;
      positions.setXYZ(index, dust.x, dust.y, dust.z);
    });
    positions.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.scene.traverse(node => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
        node.geometry.dispose();
        (node.material as THREE.Material).dispose();
      }
    });
    this.renderer.dispose();
  }
}
