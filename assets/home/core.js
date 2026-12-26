// Shared by every scene: state, events, one animation clock, springs, sound, the notch.

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

const prefers = q => matchMedia(q).matches;
export const isPhone = () => prefers('(max-width:820px)');

// Motion and Lights follow the system. A choice made with the switches stays for the other pages,
// only in this tab and only until it closes. The small script in each <head> reads it before the first paint.
const KEPT = 'switches';
export function kept() { try { return JSON.parse(sessionStorage.getItem(KEPT)) ?? {}; } catch { return {}; } }
export function keep(name, value) { try { sessionStorage.setItem(KEPT, JSON.stringify({ ...kept(), [name]: value })); } catch { /* storage is blocked: the choice lasts for this page */ } }

export const state = {
  buddy: 'cat',
  scene: 'top',
  sound: false,
  motion: !prefers('(prefers-reduced-motion: reduce)'),
  lights: !prefers('(prefers-color-scheme: dark)'),
  ...kept(),
};

// ---- events
const bus = new EventTarget();
export const on = (type, fn) => bus.addEventListener(type, e => fn(e.detail));
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

// ---- one clock. A task runs until it returns false; with no tasks the page is idle.
const tasks = new Set();
let ticking = false, last = 0;
function tick(now) {
  const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000));
  last = now;
  for (const task of tasks) {
    // One broken task must not stop the clock for the others
    try { if (task(dt, now) === false) tasks.delete(task); } catch (err) { tasks.delete(task); console.error(err); }
  }
  ticking = tasks.size > 0;
  if (ticking) requestAnimationFrame(tick);
}
export function run(task) {
  tasks.add(task);
  if (!ticking) { ticking = true; last = performance.now(); requestAnimationFrame(tick); }
}

// ---- springs, described the way Apple does: damping (1 = no bounce) and response (seconds)
export function spring(damping = 1, response = 0.35, x = 0) {
  const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response;
  return {
    x, v: 0, to: x,
    step(dt) {
      for (let n = Math.ceil(dt / 0.008), h = dt / n; n--;) {
        this.v += (-k * (this.x - this.to) - c * this.v) * h;
        this.x += this.v * h;
      }
      if (Math.abs(this.x - this.to) < 0.02 && Math.abs(this.v) < 0.4) { this.x = this.to; this.v = 0; return false; }
      return true;
    },
  };
}

// ---- geometry in page coordinates
export function box(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
}

// ---- the notch speaks: short messages, also read by screen readers
let sayTimer;
export function say(text, ms = 1800) {
  const notch = $('#notch');
  $('#say').textContent = text;
  notch.classList.add('is-open');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => notch.classList.remove('is-open'), ms);
}

// ---- switches: sound, motion, lights
export function set(name, value) {
  state[name] = value;
  const root = document.documentElement;
  if (name === 'motion') root.dataset.motion = value ? 'on' : 'off';
  if (name === 'lights') root.dataset.lights = value ? 'on' : 'off';
  if (name === 'sound') value ? wakeAudio() : ctx?.suspend();
  $$(`[data-switch=${name}]`).forEach(b => b.setAttribute('aria-checked', value));
  emit(name, value);
}
export function toggle(name) {
  set(name, !state[name]);
  if (name !== 'sound') keep(name, state[name]);
  const word = { sound: 'Sound', motion: 'Motion', lights: 'Lights' }[name];
  say(`${word} ${state[name] ? 'on' : 'off'}`);
}

// ---- sound: real TecTec recordings, loaded only after the visitor turns the sound on
let ctx, kit = {}, kitName = 'cream';
const FILES = ['press-1', 'press-2', 'press-3', 'release'];
function wakeAudio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
  loadKit(kitName);
}
export function loadKit(name) {
  kitName = name;
  if (!ctx) return;
  kit[name] ??= {};
  for (const f of FILES) loadSound(name, f);
}
const loading = new Set();
async function loadSound(name, f) {
  const id = `${name}/${f}`;
  if (kit[name][f] || loading.has(id)) return;
  loading.add(id);
  // One lost file does not silence the others, and it gets a few more tries
  for (let n = 1; n < 5 && !kit[name][f]; n++) {
    try {
      const r = await fetch(`/assets/sounds/${id}.mp3`);
      if (!r.ok) throw new Error(r.status);
      kit[name][f] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch { await new Promise(done => setTimeout(done, 1200 * n)); }
  }
  loading.delete(id);
}
export function tec(row = 1, pan = 0, { release = false, volume = 1 } = {}) {
  if (!state.sound || !ctx) return;
  const buf = kit[kitName]?.[release ? 'release' : `press-${clamp(row, 1, 3)}`];
  if (!buf) return;
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = 0.96 + Math.random() * 0.08; // never quite the same twice
  gain.gain.value = 0.85 * volume;
  src.connect(gain);
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1) * 0.8;
    gain.connect(p).connect(ctx.destination);
  } else gain.connect(ctx.destination);
  src.start();
}

// ---- typing for fun: for 4 s after a letter, Space and Enter are part of the text.
// They do not scroll the page or press the button that was clicked last.
let typedAt = -1e9;
export const typing = () => performance.now() - typedAt < 4000;
export const typed = () => { typedAt = performance.now(); };
for (const type of ['keydown', 'keyup']) addEventListener(type, e => {
  if (e.key === 'Tab') typedAt = -1e9;
  if (e.key !== ' ' && e.key !== 'Enter' || e.metaKey || e.ctrlKey || e.altKey || !typing()) return;
  if (e.target.matches?.('input:not([type=radio],[type=range])')) return;
  typed(); e.preventDefault();
}, true);

// ---- pointer, in page coordinates
export const pointer = { x: 0, y: 0, at: -1e9 };
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  pointer.x = e.pageX; pointer.y = e.pageY; pointer.at = performance.now();
}, { passive: true });
