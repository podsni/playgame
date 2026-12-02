import './style.css';
import { COURSE_LENGTH, START_Z, courseObstacles, createField, dailySeed, tires, utcDay, zoneAt } from './course';
import { Downhill, STEP, initializePhysics, type Result } from './physics';
import { LightView, type RaceView } from './lightView';
import { TireSound } from './sound';
import { OrbitCamera, bindCamera } from './camera';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const lane = get<HTMLInputElement>('lane'), aim = get<HTMLInputElement>('aim'), tilt = get<HTMLInputElement>('tilt');
const launch = get<HTMLButtonElement>('launch'), mute = get<HTMLButtonElement>('mute'), camera = get<HTMLButtonElement>('camera');
const status = get('status'), stage = get('view'), distanceText = get('distance'), speedText = get('speed'), airtimeText = get('airtime');
const controls = get('setup'), run = get('run'), results = get('results');
const fmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const today = utcDay();
const seed = dailySeed(today);
const STORAGE = 'playgame.jalur-ban.v1';
type RecordEntry = { tire: string; distance: number; peak: number; airtime: number; x: number };

function recordsForDay(): RecordEntry[] {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE) ?? '{}');
    if (data.day !== today || !Array.isArray(data.entries)) return [];
    return data.entries.filter((entry: RecordEntry) => tires.some(t => t.name === entry?.tire) &&
      [entry.distance, entry.peak, entry.airtime, entry.x].every(Number.isFinite)).slice(0, 5);
  } catch { return []; }
}

const dateLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
get('date').textContent = 'BUKIT HARIAN · ' + dateLabel.format(new Date(today + 'T00:00:00Z'));
const desiredMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const sound = new TireSound();
let entries = recordsForDay();
let view: RaceView;
let physics: Downhill;
let tireIndex = 0;
let state: 'setup' | 'run' | 'results' = 'setup';
const orbit = new OrbitCamera();
let chargingAt: number | null = null;
let pointerId: number | null = null;
let isSpaceDown = false;
let slowUntil = 0;
let slowCooldown = 0;
let accumulated = 0;
let lastUi = 0;
let lastZone = '';
let pointerHandledAt = -1000;
let frameId = 0;
let lastFrame = performance.now();
let disposed = false;
const chargeNow = (now: number) => chargingAt === null ? 0 : Math.min(1, (now - chargingAt) / 1220);

function showStatus(message: string) {
  if (status.textContent !== message) status.textContent = message;
}
function current(power = 0) {
  return { x: lane.valueAsNumber, aim: aim.valueAsNumber, tilt: tilt.valueAsNumber, power };
}
function renderSetup() {
  const setup = current();
  get('lane-read').textContent = setup.x === 0 ? 'Tengah' : `${Math.abs(setup.x)} m ${setup.x < 0 ? 'kiri' : 'kanan'}`;
  get('aim-read').textContent = `${setup.aim > 0 ? '+' : ''}${setup.aim}°`;
  get('tilt-read').textContent = `${setup.tilt > 0 ? '+' : ''}${setup.tilt}°`;
  get('profile').textContent = tires[tireIndex].profile;
  document.querySelectorAll('#tire-select button').forEach((button, index) =>
    button.setAttribute('aria-pressed', String(tireIndex === index)));
  view?.setup(tires[tireIndex], setup);
}

tires.forEach((tire, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = tire.name;
  button.setAttribute('aria-pressed', String(index === tireIndex));
  button.addEventListener('click', () => {
    if (state !== 'setup') return;
    tireIndex = index;
    renderSetup();
  });
  get('tire-select').append(button);
});
for (const input of [lane, aim, tilt]) input.addEventListener('input', renderSetup);

function bestText() {
  get('best').textContent = 'Rekor · ' + fmt.format(entries[0]?.distance ?? 0) + ' m';
  if (entries[0]) view?.markRecord(entries[0].distance, entries[0].x);
  else view?.markRecord(0, 0);
}
function showResults(result: Result) {
  state = 'results';
  run.hidden = true;
  results.hidden = false;
  const personal = !entries.length || result.distance > entries[0].distance;
  const record = { tire: tires[tireIndex].name, distance: result.distance, peak: result.peak,
    airtime: result.airtime, x: physics.body?.translation().x ?? 0 };
  entries = [...entries, record].sort((a, b) => b.distance - a.distance || b.peak - a.peak).slice(0, 5);
  try { localStorage.setItem(STORAGE, JSON.stringify({ day: today, entries })); } catch { /* private browsing */ }
  bestText();
  get('panel-title').textContent = personal ? 'Rekor baru!' : 'Lintasan selesai.';
  get('summary').textContent = `${result.reason}. Puncak ${fmt.format(result.peak * 3.6)} km/j · Terbang ${decimal.format(result.airtime)} dtk.`;
  const list = get('scores');
  list.replaceChildren(...entries.map(entry => {
    const li = document.createElement('li');
    const value = document.createElement('strong');
    value.textContent = fmt.format(entry.distance) + ' m';
    li.append(entry.tire, value);
    return li;
  }));
  showStatus(fmt.format(result.distance) + ' m · ' + result.reason);
  sound.update(0, 0);
}

function updateStats() {
  const result = physics.result;
  distanceText.textContent = fmt.format(result.distance);
  speedText.textContent = fmt.format(physics.speed * 3.6);
  airtimeText.textContent = decimal.format(result.airtime);
  get('progress').style.width = (result.distance / COURSE_LENGTH * 100) + '%';
  const zone = zoneAt(result.distance);
  if (lastZone !== zone) {
    get('zone').textContent = zone;
    lastZone = zone;
  }
}

function startCharge() {
  if (!view || !physics || state !== 'setup' || chargingAt !== null) return;
  chargingAt = performance.now();
}
function cancelCharge() {
  chargingAt = null;
  launch.style.setProperty('--power', '0%');
  get('launch-text').textContent = 'Tahan untuk mendorong';
}
function release() {
  if (chargingAt === null || state !== 'setup') return;
  const power = Math.max(.29, chargeNow(performance.now()));
  cancelCharge();
  physics.launch(tires[tireIndex], current(power));
  state = 'run';
  get('camera-help').classList.add('compact-hint');
  accumulated = slowUntil = slowCooldown = 0;
  controls.hidden = true;
  run.hidden = false;
  get('panel-title').textContent = 'Ban meluncur.';
  get('live-description').textContent = 'Kamera mengikuti ban secara otomatis.';
  showStatus('');
}

function restart() {
  if (!view || state === 'setup') return;
  state = 'setup';
  physics.reset();
  view.reset();
  orbit.resetFollow();
  results.hidden = run.hidden = true;
  controls.hidden = false;
  get('panel-title').textContent = 'Siapkan turunan.';
  showStatus('Geser posisi awal atau ubah arah untuk mencari jalur baru.');
  cancelCharge();
  updateStats();
  renderSetup();
}

launch.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  pointerId = event.pointerId;
  launch.setPointerCapture(event.pointerId);
  startCharge();
});
launch.addEventListener('pointerup', event => {
  if (event.pointerId !== pointerId) return;
  pointerHandledAt = performance.now();
  pointerId = null;
  release();
});
const cancelPointer = () => {
  if (pointerId === null) return;
  pointerId = null;
  cancelCharge();
};
launch.addEventListener('pointercancel', cancelPointer);
launch.addEventListener('lostpointercapture', cancelPointer);
launch.addEventListener('click', event => {
  if (event.detail !== 0 || performance.now() - pointerHandledAt < 500 || state !== 'setup') return;
  startCharge();
  release();
});
document.addEventListener('keydown', event => {
  if (event.repeat) return;
  if (event.code === 'KeyR' && state !== 'setup') restart();
  if (event.code === 'Space' && (event.target === launch || event.target === document.body) && state === 'setup') {
    event.preventDefault();
    isSpaceDown = true;
    startCharge();
  }
});
document.addEventListener('keyup', event => {
  if (!isSpaceDown || event.code !== 'Space') return;
  event.preventDefault();
  isSpaceDown = false;
  pointerHandledAt = performance.now();
  release();
});
window.addEventListener('blur', () => {
  isSpaceDown = false;
  cancelPointer();
  cancelCharge();
});
get('retry-run').addEventListener('click', restart);
get('retry-end').addEventListener('click', restart);
function reflectCamera() {
  const side = orbit.sideView;
  const pressed = String(side);
  if (camera.getAttribute('aria-pressed') !== pressed) {
    camera.setAttribute('aria-pressed', pressed);
    camera.textContent = side ? 'Kamera kejar' : 'Kamera samping';
  }
}
bindCamera(stage, orbit, reflectCamera);
camera.addEventListener('click', () => {
  orbit.preset(!orbit.sideView);
  reflectCamera();
});
get('camera-reset').addEventListener('click', () => {
  orbit.preset(false);
  reflectCamera();
});
mute.addEventListener('click', async () => {
  await sound.toggle();
  mute.setAttribute('aria-pressed', String(sound.enabled));
  mute.setAttribute('aria-label', sound.enabled ? 'Matikan suara' : 'Nyalakan suara');
});

function tick(now: number) {
  const dt = Math.min(.075, (now - lastFrame) / 1000);
  lastFrame = now;
  if (document.hidden) { frameId = requestAnimationFrame(tick); return; }
  if (chargingAt !== null) {
    const charge = chargeNow(now);
    launch.style.setProperty('--power', Math.round(charge * 100) + '%');
    get('launch-text').textContent = 'Lepas untuk meluncurkan · ' + Math.round(charge * 100) + '%';
  }
  if (state === 'run' && physics.body) {
    if (physics.heightAboveGround > 2.1 && physics.speed > 9 && now > slowCooldown && !desiredMotion.matches) {
      slowUntil = now + 1100;
      slowCooldown = now + 7000;
      get('live-description').textContent = 'Lompatan besar · gerak lambat';
    } else if (slowUntil && now >= slowUntil) {
      get('live-description').textContent = 'Kamera mengikuti ban secara otomatis.';
      slowUntil = 0;
    }
    accumulated += dt * (now < slowUntil ? .45 : 1);
    for (let i = 0; i < 7 && accumulated >= STEP; i++) {
      const hit = physics.step();
      if (hit) {
        sound.impact(hit.strength);
        view.impact(hit.strength, hit.broken);
      }
      accumulated -= STEP;
      if (physics.result.reason) break;
    }
    view.pose(physics.body.translation(), physics.body.rotation());
    if (now - lastUi > 105 || physics.result.reason) {
      updateStats();
      sound.update(physics.speed, physics.heightAboveGround);
      lastUi = now;
    }
    if (physics.result.reason) showResults(physics.result);
  }
  view.render(dt, state !== 'setup', state === 'run' ? physics.speed : 0,
    physics.heightAboveGround, orbit, !desiredMotion.matches);
  frameId = requestAnimationFrame(tick);
}

async function boot() {
  renderSetup();
  bestText();
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance', alpha: true });
    const graphics = context ? import('./view').catch(() => null) : null;
    await initializePhysics();
    if (disposed) return;
    const field = createField(seed), obstacles = courseObstacles(seed);
    const engine = await graphics;
    if (disposed) return;
    let webgl = false;
    if (context && engine) {
      try {
        view = new engine.TireView(stage, field, obstacles, seed, canvas, context);
        webgl = true;
      } catch {
        canvas.remove();
      }
    }
    if (!webgl) view = new LightView(stage, field, obstacles, seed);
    stage.dataset.graphics = webgl ? 'webgl' : 'light';
    physics = new Downhill(field, obstacles);
    stage.querySelector('canvas')?.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      window.cancelAnimationFrame(frameId);
      launch.disabled = true;
      showStatus('Grafik 3D terhenti. Muat ulang halaman untuk bermain kembali.');
      sound.update(0, 0);
    });
    renderSetup();
    bestText();
    launch.disabled = false;
    showStatus('');
    frameId = requestAnimationFrame(tick);
  } catch (error) {
    console.error('Jalur Ban initialization failed', error);
    showStatus('Simulasi gagal dimulai. Coba muat ulang halaman.');
  }
}
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  disposed = true;
  window.cancelAnimationFrame(frameId);
  physics?.events.free();
  physics?.world.free();
  view?.dispose();
  sound.close();
});
void boot();
