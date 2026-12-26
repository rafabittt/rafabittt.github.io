// First screen: the headline is a keyboard. Letters sink under the buddy, under a typed key and when a knock passes.

import { $, on, run, state, box, spring, clamp, pointer, tec, typed } from './core.js';
import { addPerch, buddy, stride, contour, goTo } from './buddy.js';
import { knock, waves, waveRadius } from './knock.js';

const ASCENT = 0.878, DESCENT = 0.21;
// Height of each glyph above the baseline in em, measured in the font file
const TALL = {
  F: 0.688, M: 0.688, f: 0.736, '-': 0.351, ',': 0.183, u: 0.528, y: 0.528,
  A: 0.687, C: 0.699, P: 0.687, b: 0.724, d: 0.724, g: 0.624, i: 0.724, t: 0.685, v: 0.527, // the other pages
};
const G = 2600;

export function mountHeadline() {
  const h1 = $('#headline');
  const text = h1.textContent.trim();
  const letters = [];

  // Screen readers get the sentence; the eye gets one element per letter.
  const spoken = document.createElement('span');
  spoken.className = 'sr'; spoken.textContent = text;
  const seen = document.createElement('span');
  seen.setAttribute('aria-hidden', 'true'); seen.translate = false;
  for (const node of [...h1.childNodes]) {
    if (node.nodeType !== 3) { seen.append(node); continue; }
    for (const ch of node.data) {
      if (/\s/.test(ch)) { seen.append(' '); continue; }
      const el = document.createElement('span');
      el.className = 'l'; el.textContent = ch;
      seen.append(el);
      letters.push({ el, ch, line: 0, s: spring(0.42, 0.34), hold: 0, waves: new Set() });
    }
  }
  h1.replaceChildren(spoken, seen);

  let em = 100;
  const extent = [];
  function measure() {
    em = parseFloat(getComputedStyle(h1).fontSize);
    for (const l of letters) l.el.style.transform = '';
    extent.length = 0;
    let n = -1, last = -1e9;
    for (const l of letters) {
      const row = box(l.el), b = row;
      // The breaks differ on a phone, so the lines come from where the letters landed
      if (row.y > last + em * 0.3) { n++; last = row.y; }
      l.line = n;
      // The baseline: the line box is centered on ascent + descent
      const base = row.y + (row.h - (ASCENT + DESCENT) * em) / 2 + ASCENT * em;
      l.x0 = b.x; l.x1 = b.x + b.w; l.cx = b.x + b.w / 2; l.base = base; l.top = base - (TALL[l.ch] ?? 0.54) * em;
    }
    for (let i = 0; i <= n; i++) {
      const own = letters.filter(l => l.line === i);
      extent[i] = { x0: own[0].x0 + em * 0.2, x1: own.at(-1).x1 - em * 0.2, base: own[0].base };
    }
    run(settle);
  }

  function settle(dt) {
    let moving = false;
    for (const l of letters) {
      for (const w of waves) {
        const d = Math.hypot(l.cx - w.x, l.base - em * 0.3 - w.y);
        if (!l.waves.has(w.id) && waveRadius(w) >= d) { l.waves.add(w.id); l.s.v -= clamp(1500 - d * 0.9, 260, 1500) * w.power * em / 170; }
      }
      if (!waves.length) l.waves.clear();
      l.s.to = l.hold && state.motion ? em * 0.075 : 0;
      if (l.s.step(dt)) moving = true;
      l.el.style.transform = l.s.x ? `translateY(${l.s.x.toFixed(2)}px)` : '';
    }
    return moving || waves.length > 0;
  }

  const middle = () => innerWidth / 2;
  const press = (l, volume = 1) => { if (state.motion) l.s.v += em * 4.2; tec(l.line + 1, (l.cx - middle()) / middle(), { volume }); run(settle); };

  // ---- typing
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || state.scene !== 'top' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const hits = letters.filter(l => l.ch.toLowerCase() === e.key.toLowerCase());
    if (!hits.length) return;
    typed();
    hits.forEach((l, i) => { l.hold = 1; press(l, i ? 0 : 1); if (!state.motion) l.el.style.opacity = 0.45; });
  });
  addEventListener('keyup', () => {
    for (const l of letters) if (l.hold === 1) { l.hold = 0; l.el.style.opacity = ''; }
    run(settle);
  });
  addEventListener('blur', () => { for (const l of letters) { l.hold = 0; l.el.style.opacity = ''; } run(settle); });
  on('knock', () => run(settle));
  on('motion', m => { if (!m) for (const l of letters) { l.hold = l.s.x = l.s.v = 0; l.el.style.transform = l.el.style.opacity = ''; } });

  // ---- the buddy on the letters
  const px = () => clamp(em * 0.037, 3.4, 7);
  const under = (line, x) => {
    const reach = px() * 2.4;
    let best = null;
    for (const l of letters) if (l.line === line && l.x1 > x - reach && l.x0 < x + reach && (!best || l.top < best.top)) best = l;
    return best;
  };

  let landed = false, line = 0, vy = 0, air = false, to = null, rest = 0, on_ = null;
  const release = () => { if (on_) { on_.hold = 0; on_ = null; run(settle); } };

  const perch = {
    px,
    start(b) {
      release();
      // On a phone the first word is short, so the second line is the better walk
      line = extent.length > 3 ? 1 : 0;
      const e = extent[line], x = clamp(b.x || e.x1, e.x0, e.x1);
      return { x, y: under(line, x)?.top ?? e.base - em * 0.54 };
    },
    land(b) {
      const l = under(line, b.x);
      if (l) { press(l); on_ = l; l.hold = 2; }
      // The first landing shakes the whole page; the next ones only shake the neighbors
      if (!landed) { landed = true; knock(b.x - scrollX, b.y - scrollY, { quiet: true, power: 1.1 }); }
      else for (const q of letters) if (q !== l) q.s.v += em * 3 * Math.exp(-Math.hypot(q.cx - b.x, q.base - b.y) / (em * 0.9));
      run(settle);
    },
    leave() { release(); air = false; },
    still(b) { const l = letters.find(q => q.ch === 'p') ?? letters.at(-1); b.x = l.cx; b.y = l.top; },
    tick(b, dt, now) {
      b.angle = 0;
      const live = !b.blind && now - pointer.at < 6000 && pointer.y < box(h1).y + box(h1).h + 40;
      if (live) {
        to = pointer.x;
        if (!air) {
          let want = line, near = 1e9;
          extent.forEach((e, n) => { const d = Math.abs(pointer.y - (e.base - em * 0.42)); if (d < near) { near = d; want = n; } });
          if (want !== line) {
            const goal = under(want, clamp(b.x, extent[want].x0, extent[want].x1));
            if (goal) { const rise = b.y - goal.top; vy = -Math.sqrt(2 * G * Math.max(em * 0.16, rise + em * 0.2)); line = want; air = true; release(); }
          }
        }
      } else if (to === null || (Math.abs(clamp(to, extent[line].x0, extent[line].x1) - b.x) < 12 && (rest -= dt) <= 0)) {
        to = extent[line].x0 + Math.random() * (extent[line].x1 - extent[line].x0);
        rest = 0.7 + Math.random() * 1.5;
      }
      const e = extent[line];
      const goal = clamp(to, e.x0, e.x1), d = goal - b.x;
      const pace = clamp(Math.abs(d) * 1.5, 110, 520) * (em / 170 * 0.55 + 0.45);
      const moving = Math.abs(d) > 10;
      if (moving) { const v = Math.sign(d) * pace * dt; b.x += v; b.dir = Math.sign(d); if (!air) stride(b, v); }
      else if (live && Math.abs(pointer.x - b.x) > 14) b.dir = Math.sign(pointer.x - b.x);

      const l = under(line, b.x), floor = l ? l.top + l.s.x : e.base;
      if (b.vy > 0 && !air) { vy = -b.vy; air = true; release(); } // startled by a knock
      b.vy = 0; b.lift = 0;
      if (air) {
        vy += G * dt; b.y += vy * dt; b.frame = 0;
        if (vy > 0 && b.y >= floor) { b.y = floor; air = false; vy = 0; if (l) { press(l, 0.7); on_ = l; l.hold = 2; } }
        return;
      }
      if (l !== on_) {
        release();
        if (l && l.top < b.y - b.px * 0.8 || !l) { // a step up, or a gap: hop
          vy = -Math.sqrt(2 * G * (Math.max(0, b.y - (l?.top ?? b.y)) + b.px * 3.2)); air = true; return;
        }
        if (l && l.top > b.y + b.px * 2) { air = true; vy = 0; return; }
        if (l) { on_ = l; l.hold = 2; press(l, 0.35); }
      }
      b.y = floor;
      if (!moving) b.frame = 1;
    },
  };

  // ---- opening: the buddy starts where the app puts it, on the notch, then discovers the headline
  const notch = $('#notch');
  const intro = contour({ px: () => 3, radius: () => 12, speed: 120, rect: () => { const b = box(notch); return b; } });
  let opened = false;
  function open() {
    if (opened) return;
    opened = true;
    addPerch('top-intro', intro);
    if (!state.motion || scrollY > innerHeight * 0.5) return goTo(state.scene, true);
    goTo('top-intro', true);
    let gone = false;
    const go = () => { if (!gone && buddy.perch === intro) goTo(state.scene); gone = true; };
    const timer = setTimeout(go, 1500);
    addEventListener('pointermove', () => { clearTimeout(timer); setTimeout(go, 350); }, { once: true });
  }

  measure();
  document.fonts.ready.then(() => { measure(); addPerch('top', perch); open(); });
  // A phone resizes every time its address bar hides. The buddy only moves when the letters did.
  const places = () => extent.map(e => [e.x0, e.x1, e.base].map(Math.round)).join();
  let queued;
  addEventListener('resize', () => {
    clearTimeout(queued);
    queued = setTimeout(() => { const before = places(); measure(); if (state.scene === 'top' && places() !== before) goTo('top', true); }, 120);
  });
}
