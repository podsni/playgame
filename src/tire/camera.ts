export type Vector = { x: number; y: number; z: number };
type Point = { x: number; y: number };
const start = { yaw: .43, pitch: .32, zoom: 1 };
const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class OrbitCamera {
  private wanted = { ...start };
  private shown = { ...start };
  private following: Vector | null = null;
  readonly eye: Vector = { x: 0, y: 0, z: 0 };
  readonly target: Vector = { ...this.eye };
  get yaw() { return this.shown.yaw; }
  get pitch() { return this.shown.pitch; }
  get sideView() { return Math.cos(this.wanted.yaw - 1.53) > .99999 && Math.abs(this.wanted.pitch - .30) < .001; }

  drag(dx: number, dy: number, width: number) {
    const rate = 1.9 / limit(width, 265, 690);
    this.wanted.yaw -= dx * rate;
    this.wanted.pitch = limit(this.wanted.pitch + dy * rate, .11, 1.12);
  }

  zoomBy(factor: number) {
    if (Number.isFinite(factor) && factor > 0) this.wanted.zoom = limit(this.wanted.zoom * factor, .58, 1.85);
  }

  preset(side: boolean) {
    const intended = side ? 1.53 : start.yaw;
    this.wanted.yaw = this.shown.yaw + Math.atan2(Math.sin(intended - this.shown.yaw), Math.cos(intended - this.shown.yaw));
    this.wanted.pitch = side ? .30 : start.pitch;
    this.wanted.zoom = start.zoom;
  }

  resetFollow() { this.following = null; }

  update(focus: Vector, dt: number, speed: number, portrait: boolean, ground: (x: number, z: number) => number) {
    const response = 1 - Math.exp(-14 * dt);
    this.shown.yaw = mix(this.shown.yaw, this.wanted.yaw, response);
    this.shown.pitch = mix(this.shown.pitch, this.wanted.pitch, response);
    this.shown.zoom = mix(this.shown.zoom, this.wanted.zoom, response);
    this.following ??= { ...focus };
    const center = this.following;
    const follow = 1 - Math.exp(-8 * dt);
    center.x = mix(center.x, focus.x, follow);
    center.y = mix(center.y, focus.y, follow);
    center.z = mix(center.z, focus.z, follow);
    const radius = ((portrait ? 15.8 : 14) + Math.min(7, speed * .18)) * this.shown.zoom;
    const horizontal = radius * Math.cos(this.shown.pitch);
    const sx = Math.sin(this.shown.yaw), cz = Math.cos(this.shown.yaw);
    this.eye.x = center.x + sx * horizontal;
    this.eye.z = center.z - cz * horizontal;
    this.eye.y = Math.max(center.y + radius * Math.sin(this.shown.pitch), ground(this.eye.x, this.eye.z) + 1.38);
    const lead = Math.min(radius * .32, 7.5);
    this.target.x = center.x - sx * lead;
    this.target.y = center.y + .35;
    this.target.z = center.z + cz * lead;
  }
}

export function bindCamera(area: HTMLElement, orbit: OrbitCamera, changed: () => void) {
  const pointers = new Map<number, Point>();
  const pinchDistance = () => {
    const [a, b] = pointers.values();
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  function release(id: number) {
    pointers.delete(id);
    if (!pointers.size) area.classList.remove('dragging');
  }
  area.addEventListener('pointerdown', event => {
    if (pointers.size >= 2 || (event.pointerType === 'mouse' && event.button !== 0)) return;
    area.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    area.classList.add('dragging');
  });
  area.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const pinch = pinchDistance();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) orbit.drag(event.clientX - previous.x, event.clientY - previous.y, area.clientWidth);
    else if (pinch > 10) orbit.zoomBy(pinch / Math.max(10, pinchDistance()));
    changed();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    area.addEventListener(name, event => release(event.pointerId));
  }
  window.addEventListener('blur', () => {
    pointers.clear();
    area.classList.remove('dragging');
  });
  area.addEventListener('wheel', event => {
    event.preventDefault();
    orbit.zoomBy(Math.exp(limit(event.deltaY, -100, 100) * .003));
    changed();
  }, { passive: false });
  area.addEventListener('keydown', event => {
    const step = 32;
    switch (event.key) {
      case 'ArrowLeft': orbit.drag(-step, 0, area.clientWidth); break;
      case 'ArrowRight': orbit.drag(step, 0, area.clientWidth); break;
      case 'ArrowUp': orbit.drag(0, step, area.clientWidth); break;
      case 'ArrowDown': orbit.drag(0, -step, area.clientWidth); break;
      case '+': case '=': orbit.zoomBy(.85); break;
      case '-': orbit.zoomBy(1.16); break;
      case 'Home': orbit.preset(false); break;
      default: return;
    }
    event.preventDefault();
    changed();
  });
}
