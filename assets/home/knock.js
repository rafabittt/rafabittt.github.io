// Knock anywhere: the page feels it, like a MacBook running MacSenses.
// The shock wave is drawn at one canvas pixel per 14px cell, so a frame costs almost nothing.

import { state, emit, run, clamp } from './core.js';

const CELL = 14, SPEED = 1150, LIFE = 1.05;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const TINT = { tectec: [255, 212, 59], all: [23, 169, 192] };

let canvas, ctx, img, cols = 0, rows = 0;
export const waves = [];

function size() {
  cols = Math.ceil(innerWidth / CELL); rows = Math.ceil(innerHeight / CELL);
  canvas.width = cols; canvas.height = rows;
  canvas.style.width = `${cols * CELL}px`; canvas.style.height = `${rows * CELL}px`;
  img = ctx.createImageData(cols, rows);
}

function draw(dt) {
  const d = img.data, [R, G, B] = TINT[state.scene] ?? [255, 255, 255];
  d.fill(0);
  for (let i = waves.length; i--;) if ((waves[i].t += dt) > LIFE) waves.splice(i, 1);
  if (!waves.length || !state.motion) { waves.length = 0; canvas.style.display = 'none'; return false; }
  for (const w of waves) {
    const radius = w.t * SPEED / CELL, fade = (1 - w.t / LIFE) ** 1.4 * w.power;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i += 4) {
      const gap = radius - Math.hypot(x + 0.5 - w.cx, y + 0.5 - w.cy);
      if (gap < 0 || gap > 13) continue;
      if ((1 - gap / 13) * fade * 1.25 > BAYER[(y & 3) * 4 + (x & 3)]) { d[i] = R; d[i + 1] = G; d[i + 2] = B; d[i + 3] = 205; }
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** x and y in viewport pixels */
export function knock(x, y, { power = 1, quiet = false } = {}) {
  if (state.motion) {
    if (innerWidth > cols * CELL || innerHeight > rows * CELL || innerWidth < (cols - 1) * CELL) size();
    waves.push({ cx: x / CELL, cy: y / CELL, x: x + scrollX, y: y + scrollY, t: 0, power: clamp(power, 0.3, 1.6), id: Math.random() });
    if (waves.length > 4) waves.shift();
    canvas.style.display = 'block';
    run(draw);
  }
  if (!quiet) emit('knock', { x, y, power });
}
export const waveRadius = w => w.t * SPEED;

export function mountKnock() {
  canvas = document.createElement('canvas');
  canvas.className = 'pixels';
  canvas.setAttribute('aria-hidden', 'true');
  ctx = canvas.getContext('2d');
  document.body.append(canvas);

  const busy = 'a,button,input,label,textarea,legend,.keys,.film__frame,.desk__dock,.dock,.menubar';
  let down = null;
  addEventListener('pointerdown', e => {
    if (e.button || e.target.closest?.(busy)) return;
    if (e.pointerType === 'mouse') knock(e.clientX, e.clientY);
    else down = { x: e.clientX, y: e.clientY, at: e.timeStamp, id: e.pointerId };
  });
  // On a touch screen a knock is a short touch that did not turn into a scroll
  addEventListener('pointerup', e => {
    if (down?.id === e.pointerId && e.timeStamp - down.at < 350 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12) knock(e.clientX, e.clientY);
    down = null;
  });
  addEventListener('pointercancel', () => { down = null; });
}
