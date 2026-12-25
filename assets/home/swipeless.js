// Swipeless: five half-empty pages become two full ones. On a phone you swipe them for real.
import { $, run, state, spring, box, isPhone, say, on } from './core.js';
import { addPerch, ledge, drawPet, goTo } from './buddy.js';

const COLS = 4, ROWS = 6, PAGES = 5;
const HUES = ['#ffd43b', '#ff9e6b', '#ff5c57', '#7ea2ff', '#28cd8f', '#f7f1ec'];
// Plain shapes, not anybody's icons
const SHAPES = [
  '<circle cx="8" cy="8" r="5.5"/>', '<path d="M2.5 3h11v10h-11z"/>', '<path d="M8 2l6.2 11.5H1.8z"/>', '<path d="M2 6.5h12v3H2zM6.5 2h3v12h-3z"/>',
  '<path d="M2 4h12v2.4H2zM2 9.6h8V12H2z"/>', '<path d="M8 2a6 6 0 0 1 0 12z"/><path opacity=".5" d="M8 2a6 6 0 0 0 0 12z"/>', '<circle cx="5" cy="5" r="2.8"/><circle cx="11" cy="11" r="2.8"/>', '<path d="M8 1.8 14.2 8 8 14.2 1.8 8z"/>',
];
// [page, cell, hue] for a layout nobody planned
const MESS = [[0, 0, 3], [0, 1, 0], [0, 3, 2], [0, 6, 4], [0, 9, 1], [0, 10, 5], [0, 15, 3], [0, 20, 2], [1, 1, 4], [1, 4, 1], [1, 7, 5], [1, 13, 0], [1, 18, 2], [1, 22, 3], [2, 2, 1], [2, 5, 2], [2, 12, 3], [2, 19, 5], [2, 23, 0], [3, 0, 5], [3, 10, 4], [3, 11, 0], [3, 17, 1], [4, 6, 2], [4, 8, 4], [4, 21, 3], [4, 14, 'buddy']];

export default function () {
  const stage = $('#pages'), track = $('.pages__track', stage), button = $('#arrange'), note = $('#swipes');
  let tidy = false, swiped = 0, page = 0, byItself = false;

  const phones = Array.from({ length: PAGES }, () => { const el = document.createElement('div'); el.className = 'phone'; track.append(el); return { el, x: spring(1, 0.5) }; });
  const snaps = Array.from({ length: PAGES }, () => { const el = document.createElement('div'); el.className = 'snap'; track.append(el); return el; });
  const tiles = MESS.map(([p, c, hue], i) => {
    const el = document.createElement('div');
    el.className = 'tile';
    if (hue === 'buddy') {
      el.classList.add('tile--buddy');
      const c2 = document.createElement('canvas'); c2.width = 11; c2.height = 10;
      const g = c2.getContext('2d');
      const paint = () => { g.clearRect(0, 0, 11, 10); drawPet(g, state.buddy, {}); };
      paint(); on('buddy', paint); el.append(c2);
    } else {
      el.style.background = HUES[hue]; el.style.color = '#17100c';
      el.innerHTML = `<svg viewBox="0 0 16 16" fill="currentColor">${SHAPES[(i * 5 + hue) % SHAPES.length]}</svg>`;
    }
    track.append(el);
    return { el, p, c, hue, x: spring(0.86, 0.5), y: spring(0.86, 0.5), wait: 0 };
  });
  // Sorted by color, with the buddy first
  [...tiles].sort((a, b) => (a.hue === 'buddy' ? -1 : b.hue === 'buddy' ? 1 : a.hue - b.hue)).forEach((t, i) => { t.tp = Math.floor(i / (COLS * ROWS)); t.tc = i % (COLS * ROWS); });

  let g = {};
  function geometry() {
    const W = stage.clientWidth, H = stage.clientHeight, phone = isPhone();
    const ph = H, pw = phone ? Math.min(W - 72, H * 0.6) : Math.min((W - 4 * 22) / 5, H * 0.72);
    const step = phone ? pw + 18 : pw + (W - pw * 5) / 4;
    const pad = pw * 0.09, size = (pw - pad * 2) / (COLS + (COLS - 1) * 0.3), gap = size * 0.3;
    const rowGap = Math.min(size * 0.42, (ph - pad * 2.4 - size * ROWS) / (ROWS - 1));
    g = { W, H, pw, ph, step, pad, size, gap, rowGap, phone, x0: phone ? (W - pw) / 2 : 0 };
    // Only the phone version scrolls, so only there it needs to take the keyboard
    if (phone) { stage.tabIndex = 0; stage.setAttribute('role', 'group'); stage.setAttribute('aria-label', 'Home Screen pages'); } else { stage.removeAttribute('tabindex'); stage.removeAttribute('role'); stage.removeAttribute('aria-label'); }
    track.style.width = phone ? `${g.x0 * 2 + pw + step * ((tidy ? 2 : PAGES) - 1)}px` : '';
    snaps.forEach((s, i) => { s.style.left = `${g.x0 + step * i}px`; s.style.width = `${pw}px`; s.hidden = tidy && i > 1; });
    for (const p of phones) { p.el.style.width = `${pw}px`; p.el.style.height = `${ph}px`; p.el.style.setProperty('--r', `${pw * 0.13}px`); }
    for (const t of tiles) { t.el.style.width = t.el.style.height = `${size}px`; }
  }
  const pageX = p => g.x0 + g.step * p;
  function aim(now) {
    // The pages you no longer need stay as empty outlines, so the saving is there to see
    phones.forEach((p, i) => { p.x.to = pageX(tidy && g.phone ? Math.min(i, 1) : i); p.el.classList.toggle('is-gone', tidy && i > 1); });
    for (const t of tiles) {
      const p = tidy ? t.tp : t.p, c = tidy ? t.tc : t.c;
      t.x.to = pageX(p) + g.pad + (c % COLS) * (g.size + g.gap);
      t.y.to = g.pad * 1.2 + Math.floor(c / COLS) * (g.size + g.rowGap);
      t.wait = now ? 0 : (tidy ? t.tp * 24 + t.tc : t.p * 5 + t.c * 0.3) * 0.011;
    }
    if (now || !state.motion) {
      for (const p of phones) { p.x.x = p.x.to; p.x.v = 0; }
      for (const t of tiles) for (const k of ['x', 'y']) { t[k].x = t[k].to; t[k].v = 0; }
      paint();
    } else run(fly);
  }
  function paint() {
    for (const p of phones) p.el.style.transform = `translateX(${p.x.x.toFixed(1)}px)`;
    for (const t of tiles) t.el.style.transform = `translate(${t.x.x.toFixed(1)}px,${t.y.x.toFixed(1)}px)`;
  }
  function fly(dt) {
    let moving = false;
    for (const p of phones) moving = p.x.step(dt) || moving;
    for (const t of tiles) {
      if ((t.wait -= dt) > 0) { moving = true; continue; }
      const a = t.x.step(dt), b = t.y.step(dt);
      moving = a || b || moving;
    }
    paint();
    return moving;
  }

  const say2 = text => { note.textContent = text; };
  const count = n => `${n} swipe${n === 1 ? '' : 's'}`;
  const messy = () => g.phone ? 'Five pages. Your buddy is on the last one: swipe to it.' : 'Five pages. The last app is 4 swipes away.';
  button.addEventListener('click', () => {
    tidy = !tidy;
    geometry(); aim();
    button.textContent = tidy ? 'Make a mess again' : 'Arrange by color';
    if (g.phone && stage.scrollLeft > 4) { byItself = true; setTimeout(() => { byItself = false; }, 900); stage.scrollTo({ left: 0, behavior: state.motion ? 'smooth' : 'auto' }); }
    swiped = 0; page = 0;
    say2(tidy ? 'Two pages. The last app is 1 swipe away, not 4.' : messy());
    say(tidy ? 'Five pages became two' : 'Five pages again');
    setTimeout(() => { if (state.scene === 'swipeless') goTo('swipeless'); }, state.motion ? 380 : 0);
  });

  // Real swipes, really counted
  stage.addEventListener('scroll', () => {
    if (!g.phone) return;
    if (byItself) return; // the page moved this one, not a thumb
    const p = Math.round(stage.scrollLeft / g.step);
    if (p === page) return;
    swiped += Math.abs(p - page); page = p;
    if (!tidy) say2(p === PAGES - 1 ? `Found it, after ${count(swiped)}. Now arrange the pages.` : `Page ${p + 1} of 5, ${count(swiped)} so far.`);
  }, { passive: true });

  // Safari holds on to the page it snapped to while they were still being built, so snapping starts at page 1
  stage.style.scrollSnapType = 'none'; byItself = true;
  geometry(); aim(true); say2(messy());
  stage.scrollLeft = 0;
  setTimeout(() => { stage.scrollLeft = 0; stage.style.scrollSnapType = ''; setTimeout(() => { byItself = false; }, 100); }, 60);
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { geometry(); aim(true); }, 120); });

  addPerch('swipeless', ledge({
    px: () => innerWidth <= 820 ? 4 : 6, speed: 60,
    edge: () => { const r = box(stage), x = r.x + (g.phone ? g.x0 : phones[0].x.to); return { x0: x + 34, x1: x + g.pw - 34, y: r.y }; },
  }));
}
