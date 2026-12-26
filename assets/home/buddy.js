// The buddy: the same three pets, the same 11x12 grids and the same walk as the LilBuddy app.
// One buddy lives on the whole page. Each scene lends it a "perch" that says how it moves there.

import { state, on, emit, run, box, clamp, lerp, pointer } from './core.js';

const INK = '#1a1721';
const PETS = {
  cat: {
    colors: { O: INK, K: INK, B: '#ff9e6b' },
    head: ['.OO.....OO.', '.OBO...OBO.', '.OBBOOOBBO.', 'OBBBBBBBBBO', 'OBBBBKBBKBO', 'OBBBBKBBKBO', 'OBBBBBBBBBO', 'OBBBBBBBBBO', '.OBBBBBBBO.', '..OOOOOOO..'],
    shut: { 4: 'OBBBBBBBBBO', 5: 'OBBBKKBKKBO' },
  },
  robot: {
    colors: { O: INK, B: '#85adf0', A: '#ff5c57', C: '#73f5ff' },
    head: ['.....A.....', '.....O.....', '.OOOOOOOOO.', 'OBBBBBBBBBO', 'OBOOOOOOOBO', 'OBOCCOOCCBO', 'OBOOOOOOOBO', 'OBBBBBBBBBO', '.OBBBBBBBO.', '..OOOOOOO..'],
    shut: { 5: 'OBOOOOOOOBO' },
  },
  frog: {
    colors: { O: INK, K: INK, B: '#6bc761', L: '#dbf294', W: '#ffffff', P: '#ff8c9e' },
    head: ['.OOO...OOO.', 'OWKWO.OWKWO', 'OBBBOOOBBBO', 'OBBBBBBBBBO', 'OBBBBBBBBBO', 'OBBPBBBBPBO', 'OBBOOOOOBBO', 'OBLLLLLLLBO', '.OLLLLLLLO.', '..OOOOOOO..'],
    shut: { 1: 'OBBBO.OBBBO' },
  },
};
export const ORDER = ['cat', 'robot', 'frog'];
const LEGS = [['..OBO.OBO..', '..OOO......'], ['..OOO.OOO..', '...........'], ['..OBO.OBO..', '......OOO..'], ['..OOO.OOO..', '...........']];

/** Draws one pose at (x, y), one grid cell per canvas pixel. `flip` looks left. */
export function drawPet(ctx, id, { frame = 1, shut = false, asleep = false, flip = false, x = 0, y = 0, tint } = {}) {
  const pet = PETS[id];
  let rows = shut || asleep ? pet.head.map((r, i) => pet.shut[i] ?? r) : pet.head;
  rows = asleep ? ['...........', '...........', ...rows] : [...rows, ...LEGS[frame & 3]];
  rows.forEach((row, r) => {
    for (let c = 0; c < 11; c++) {
      const color = pet.colors[row[flip ? 10 - c : c]];
      if (color) { ctx.fillStyle = tint ?? color; ctx.fillRect(x + c, y + r, 1, 1); }
    }
  });
}

const G = 2600; // page pixels per second squared

export const buddy = {
  x: 0, y: 0, angle: 0, dir: 1, px: 6, vy: 0, lift: 0, walked: 0,
  frame: 1, shut: false, asleep: false, hidden: false, perch: null, leap: null,
  blind: 'blind' in document.body.dataset, // on the Privacy page it keeps its eyes shut and ignores the pointer
};

let el, ctx, drawn = '';
const perches = {};

export function mountBuddy() {
  el = document.createElement('canvas');
  el.className = 'buddy'; el.width = 11; el.height = 12;
  el.setAttribute('aria-hidden', 'true');
  ctx = el.getContext('2d');
  document.body.append(el);
  on('buddy', () => { drawn = ''; paint(); });
  on('knock', () => startle());
  on('motion', () => goTo(state.scene, true));
  // The first screen measures its letters again by itself
  let t, wide = innerWidth;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (state.scene !== 'top' && (innerWidth !== wide || !state.motion)) goTo(state.scene, true); wide = innerWidth; }, 240); });
  // Watching the pointer is enough to notice the buddy; clicking it gets a heart.
  addEventListener('pointerdown', e => {
    if (buddy.hidden || Math.hypot(e.pageX - buddy.x, e.pageY - (buddy.y - buddy.px * 6)) > buddy.px * 8) return;
    puff('puff');
    startle(0.8);
  });
}

/** A perch: { px, start(b) -> {x, y, angle?}, tick(b, dt, now), leave?(b), still?(b) } */
export function addPerch(scene, perch) {
  perches[scene] = perch;
  if (scene === state.scene && buddy.perch !== perch) goTo(scene);
}

export function goTo(scene, instant = false) {
  const next = perches[scene];
  if (!next || !el) return;
  if (buddy.perch !== next) buddy.perch?.leave?.(buddy);
  buddy.perch = next;
  buddy.asleep = false; buddy.lift = 0; buddy.vy = 0;
  const end = next.start(buddy);
  if (instant || !state.motion) {
    // Still version: the buddy is simply there, facing you.
    Object.assign(buddy, { angle: 0, px: next.px(), leap: null, frame: 1, shut: buddy.blind }, end);
    buddy.hidden = !!next.inside;
    next.still?.(buddy);
    paint();
    if (state.motion) run(live);
    return;
  }
  buddy.hidden = false;
  let from = { x: buddy.x, y: buddy.y };
  // Coming from far away (a jump in the menu): drop in from the top of the screen instead.
  if (Math.abs(end.y - from.y) > innerHeight * 1.3) from = { x: end.x, y: scrollY + (end.y > from.y ? -40 : innerHeight + 90) };
  const dist = Math.hypot(end.x - from.x, end.y - from.y);
  buddy.leap = { from, t: 0, time: clamp(0.42 + dist / 2400, 0.45, 0.95), px: buddy.px, angle: buddy.angle % 360 };
  run(live);
}

function live(dt, now) {
  if (!state.motion || !buddy.perch) return false;
  const b = buddy, p = b.perch;
  if (b.leap) {
    const l = b.leap, end = p.start(b);
    l.t = Math.min(1, l.t + dt / l.time);
    const up = Math.max(90, (l.from.y - end.y) * 0.25 + 90);
    b.x = lerp(l.from.x, end.x, l.t);
    // A parabola through both ends that rises before it falls
    b.y = lerp(l.from.y, end.y, l.t * l.t * 0.55 + l.t * 0.45) - up * 4 * l.t * (1 - l.t) * 0.7;
    b.px = lerp(l.px, p.px(), l.t);
    b.angle = lerp(l.angle > 180 ? l.angle - 360 : l.angle, end.angle ?? 0, Math.min(1, l.t * 1.6));
    if (Math.abs(end.x - l.from.x) > 4) b.dir = Math.sign(end.x - l.from.x) * ((end.angle ?? 0) ? -1 : 1);
    b.frame = 0;
    if (l.t === 1) { b.leap = null; b.y = end.y; p.land?.(b); if (p.inside) b.hidden = true; }
  } else p.tick(b, dt, now);
  const beat = now % 3400;
  b.shut = b.blind || beat < 130;
  paint();
}

function paint() {
  if (!el) return;
  const b = buddy;
  const pose = `${state.buddy}${b.frame & 3}${b.shut}${b.asleep}`;
  if (pose !== drawn) { drawn = pose; ctx.clearRect(0, 0, 11, 12); drawPet(ctx, state.buddy, { frame: b.frame, shut: b.shut, asleep: b.asleep }); }
  const s = b.px / 10;
  el.style.opacity = b.hidden ? 0 : 1;
  el.style.transform = `translate(${b.x.toFixed(1)}px,${(b.y - b.lift).toFixed(1)}px) rotate(${b.angle}deg) scale(${s * b.dir},${s})`;
}

/** Steps the 4-frame walk by distance, so feet never slide. Returns true when a foot lands. */
export function stride(b, distance) {
  const before = b.frame;
  b.walked += Math.abs(distance);
  b.frame = Math.floor(b.walked / (b.px * 2.6)) & 3;
  return b.frame !== before && !(b.frame & 1);
}

export function startle(power = 1) {
  if (state.motion && !buddy.leap && !buddy.hidden && buddy.lift === 0) buddy.vy = 760 * power;
}
/** Vertical hop on a flat perch. */
export function hop(b, dt) {
  if (b.vy === 0 && b.lift === 0) return;
  b.lift += b.vy * dt; b.vy -= G * dt;
  if (b.lift <= 0) { b.lift = 0; b.vy = 0; }
}

export function puff(kind, x = buddy.x, y = buddy.y - buddy.px * 13) {
  if (!state.motion) return;
  const p = document.createElement('div');
  p.className = `puff ${kind}`;
  document.body.append(p);
  p.animate([
    { transform: `translate(${x - 14}px,${y}px) scale(.8)`, opacity: 0 },
    { transform: `translate(${x - 14}px,${y - 14}px) scale(1)`, opacity: 1, offset: 0.25 },
    { transform: `translate(${x + (kind === 'puff' ? -14 : 14)}px,${y - (kind === 'puff' ? 70 : 34)}px) scale(1)`, opacity: 0 },
  ], { duration: kind === 'puff' ? 900 : 1900, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
}

// ---- two ready-made perches

/** Walks back and forth on a straight edge, stops now and then, follows a nearby pointer. */
export function ledge({ px, edge, speed = 70, onStep, still }) {
  let to = null, rest = 0;
  return {
    px, still,
    start(b) { const e = edge(); return { x: clamp(b.x || e.x0, e.x0, e.x1), y: e.y }; },
    tick(b, dt, now) {
      const e = edge();
      hop(b, dt);
      b.y = e.y; b.angle = 0;
      b.x = clamp(b.x, e.x0, e.x1);
      if (to !== null) to = clamp(to, e.x0, e.x1); // the edge may have moved since
      const near = !b.blind && now - pointer.at < 2500 && Math.abs(pointer.y - e.y) < 260 && pointer.x > e.x0 - 80 && pointer.x < e.x1 + 80;
      if (near) to = clamp(pointer.x, e.x0, e.x1);
      else if (to === null || (Math.abs(to - b.x) < 6 && (rest -= dt) <= 0)) { to = lerp(e.x0, e.x1, Math.random()); rest = 0.8 + Math.random() * 1.6; }
      const d = to - b.x;
      if (Math.abs(d) < 6) { b.frame = 1; return; }
      const v = Math.sign(d) * speed * (near ? 2 : 1) * dt;
      b.x += v; b.dir = Math.sign(d);
      if (stride(b, v)) onStep?.(b);
    },
  };
}

/** Walks around a notch like the app does: down the left side, across the bottom, up the right, and back. */
export function contour({ px, rect, radius, speed = 60 }) {
  let s = 0, way = 1, rest = 0;
  const at = (r, q, len) => {
    const R = radius(), arc = Math.PI * R / 2, side = r.h - R, base = r.w - 2 * R;
    q = clamp(q, 0, len);
    if (q <= side) return { x: r.x, y: r.y + q, angle: -90 };
    if ((q -= side) <= arc) { const a = q / R; return { x: r.x + R - Math.cos(a) * R, y: r.y + side + Math.sin(a) * R, angle: -90 - Math.round(a / (Math.PI / 4)) * 45 }; }
    if ((q -= arc) <= base) return { x: r.x + R + q, y: r.y + r.h, angle: -180 };
    if ((q -= base) <= arc) { const a = q / R; return { x: r.x + r.w - R + Math.sin(a) * R, y: r.y + side + Math.cos(a) * R, angle: -180 - Math.round(a / (Math.PI / 4)) * 45 }; }
    return { x: r.x + r.w, y: r.y + side - (q - arc), angle: -270 };
  };
  const total = r => 2 * (r.h - radius()) + Math.PI * radius() + r.w - 2 * radius();
  return {
    px,
    from(q) { s = q; },
    start() { const r = rect(); return at(r, s || (s = r.h * 0.55), total(r)); },
    tick(b, dt) {
      const r = rect(), len = total(r), margin = b.px * 7;
      if (rest > 0) { rest -= dt; b.frame = 1; }
      else {
        const v = speed * dt;
        s += v * way; stride(b, v);
        if (s > len - margin || s < margin) { s = clamp(s, margin, len - margin); way *= -1; rest = 1; }
      }
      hop(b, dt);
      const p = at(r, s, len);
      b.x = p.x; b.y = p.y; b.angle = p.angle; b.dir = -way;
      if (b.lift) { const a = (p.angle - 90) * Math.PI / 180; b.x += Math.cos(a) * b.lift; b.y += Math.sin(a) * b.lift + b.lift; }
    },
  };
}
export function pickBuddy(id) { state.buddy = id; emit('buddy', id); }
