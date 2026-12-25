// Retake: a six second film drawn frame by frame, a note on frame 72, and a second version that fixes it.
import { $, $$, run, state, on, clamp, say } from './core.js';
import { addPerch, drawPet } from './buddy.js';

const W = 128, H = 72, LAST = 143, FPS = 24, NOTE = 72, FISH = 70, WALL = 52;

const STARS = Array.from({ length: 34 }, (_, i) => [(i * 47 + 13) % W, (i * 29 + 5) % 34, i % 5]);
const HOUSES = [[0, 20, 17], [18, 13, 24], [32, 17, 14], [50, 12, 21], [63, 19, 12], [83, 13, 26], [97, 16, 16], [114, 14, 22]];

/** Where the buddy is on a given frame. Version 1 never stops; version 2 stops for the fish. */
function actor(f, cut) {
  if (cut === 1) return { x: -8 + f * (W + 16) / LAST, walk: true };
  if (f < 60) return { x: -8 + f * (FISH + 1) / 60, walk: true };
  if (f < 112) return { x: FISH - 7, walk: false, eat: f - 60 };
  return { x: FISH - 7 + (f - 112) * (W + 14 - FISH) / (LAST - 112), walk: true };
}

function paint(g, f, cut) {
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  box('#0b1033', 0, 0, W, H); box('#121a4d', 0, 20, W, 14); box('#1c2766', 0, 34, W, 20);
  for (let x = 0; x < W; x += 2) { box('#121a4d', x, 19, 1, 1); box('#1c2766', x + 1, 33, 1, 1); }
  for (const [x, y, k] of STARS) if ((f + k * 11) % 48 > 5) box(k ? '#8fa2ff' : '#ffffff', x, y, 1, 1);
  box('#ffe9a8', 98, 7, 10, 12); box('#ffe9a8', 97, 8, 12, 10); box('#f2cf73', 100, 10, 2, 2); box('#f2cf73', 104, 14, 2, 1);
  HOUSES.forEach(([x, w, h], i) => {
    box('#0a0e2b', x, WALL - h, w, h);
    for (let wy = WALL - h + 3; wy < WALL - 3; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4) if ((wx * 7 + wy * 3 + i) % 4 === 0) box('#ffc85a', wx, wy, 2, 2);
  });
  box('#c5533a', 0, WALL, W, H - WALL); box('#e27a58', 0, WALL, W, 2);
  for (let y = WALL + 6, r = 0; y < H; y += 5, r++) { box('#93351f', 0, y, W, 1); for (let x = r % 2 * 6; x < W; x += 12) box('#93351f', x, y - 4, 1, 4); }

  const a = actor(f, cut), eaten = cut === 2 && f > 98;
  const fx = FISH, fy = WALL - 5;
  if (eaten) { box('#eef2ff', fx + 1, fy + 2, 8, 1); for (const x of [3, 5, 7]) box('#eef2ff', fx + x, fy + 1, 1, 3); box('#eef2ff', fx + 9, fy + 1, 1, 3); }
  else {
    const bite = cut === 2 && f > 78 ? 3 : 0;
    box('#79d7ea', fx + bite, fy + 1, 8 - bite, 3); box('#79d7ea', fx + 1 + bite, fy, 6 - bite, 5); box('#79d7ea', fx + 8, fy, 2, 2); box('#79d7ea', fx + 8, fy + 3, 2, 2);
    if (!bite) box('#0b1033', fx + 2, fy + 1, 1, 1);
  }
  const chew = a.eat > 8 && a.eat < 42 && f % 8 < 4;
  const pose = { frame: a.walk ? Math.floor(f / 3) & 3 : 1, shut: chew || f % 70 < 3 }, px = Math.round(a.x - 5), py = WALL - 12 + (chew ? 1 : 0);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) drawPet(g, state.buddy, { ...pose, x: px + dx, y: py + dy, tint: '#fff1e6' });
  drawPet(g, state.buddy, { ...pose, x: px, y: py });
  if (cut === 2 && f > 100 && f < 118) { const y = WALL - 22 - (f - 100) / 3, x = FISH - 9; box('#ff3d5a', x + 1, y, 2, 1); box('#ff3d5a', x + 4, y, 2, 1); box('#ff3d5a', x, y + 1, 7, 2); box('#ff3d5a', x + 1, y + 3, 5, 1); box('#ff3d5a', x + 2, y + 4, 3, 1); box('#ff3d5a', x + 3, y + 5, 1, 1); }
}

export default function () {
  const film = $('#film'), frame = $('.film__frame', film), canvas = $('canvas', frame), g = canvas.getContext('2d');
  const play = $('.play', film), range = $('input[type=range]', film), out = $('.frame', film), pins = [$('.pin', film)], own = [], notes = $('#notes');
  const cuts = $$('input[name=cut]', film);
  let at = 0, cut = 1, on_ = false, paused = false, replied = false, draft = null, seen = false, visible = false;

  const show = f => {
    at = clamp(f, 0, LAST);
    const n = Math.round(at);
    paint(g, n, cut);
    range.value = n; out.textContent = `Frame ${n}`;
    const here = own.filter(p => p.f === n);
    if (cut === 1 && Math.abs(n - NOTE) <= 1) here.push({ x: (FISH + 5) / W, y: (WALL - 7) / H, n: 1 });
    if (draft?.f === n) here.push(draft);
    while (pins.length < here.length) { pins.push(pins[0].cloneNode()); pins.at(-2).after(pins.at(-1)); }
    pins.forEach((pin, i) => {
      const spot = here[i];
      pin.hidden = !spot;
      if (spot) { pin.style.left = `${spot.x * 100}%`; pin.style.top = `${spot.y * 100}%`; pin.innerHTML = `<em>${spot.n}</em>`; }
    });
  };
  const roll = dt => {
    if (!on_) return false;
    const next = at + dt * FPS;
    // Version 1 stops on the note once, the way a client would
    if (cut === 1 && !paused && at < NOTE && next >= NOTE) { paused = true; show(NOTE); halt(); reply(); return false; }
    if (next > LAST) { show(0); return true; }
    show(next);
  };
  const go = () => { on_ = true; play.classList.add('is-on'); play.setAttribute('aria-label', 'Pause'); run(roll); };
  const halt = () => { on_ = false; play.classList.remove('is-on'); play.setAttribute('aria-label', 'Play'); };
  play.addEventListener('click', () => { seen = true; on_ ? halt() : go(); });
  range.addEventListener('input', () => { seen = true; halt(); show(+range.value); });

  function reply() {
    if (replied) return;
    replied = true;
    const li = document.createElement('li');
    li.className = 'is-reply';
    li.innerHTML = '<b>Reply</b> Fixed in version 2. It stops and eats.';
    notes.children[0].after(li);
    if (state.motion) li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 500, fill: 'backwards', easing: 'cubic-bezier(.23,1,.32,1)' });
  }
  cuts.forEach(c => c.addEventListener('change', () => {
    seen = true; cut = +c.value; reply();
    if (state.motion) { show(cut === 2 ? 40 : 0); go(); } else show(cut === 2 ? 100 : NOTE);
    say(`Version ${cut}`);
  }));

  // ---- pin a note of your own. It never leaves this page.
  let count = 1, form = null;
  $('#pin-here').addEventListener('click', () => ask(0.5, 0.45));
  frame.addEventListener('click', e => { const r = frame.getBoundingClientRect(); ask((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  function ask(x, y) {
    seen = true; halt();
    // Pointing somewhere else moves the open note, with what was already written
    const written = form ? $('input', form).value : '';
    form?.remove();
    const note = draft = { f: Math.round(at), x, y, n: count + 1 };
    show(note.f);
    form = document.createElement('li');
    form.innerHTML = `<b>Frame ${note.f}</b><form><label class="sr" for="mine">What should change here?</label><input id="mine" maxlength="90" placeholder="What should change here?" autocomplete="off"><button>Pin note</button></form>`;
    notes.append(form);
    $('input', form).value = written;
    $('input', form).focus({ preventScroll: innerWidth > 820 });
    notes.scrollTop = notes.scrollHeight; // on a wide screen the list scrolls on its own
    $('form', form).addEventListener('submit', ev => {
      ev.preventDefault();
      const text = $('input', form).value.trim();
      if (!text) return $('input', form).focus();
      const li = document.createElement('li'), b = document.createElement('b');
      b.textContent = `Frame ${note.f}`;
      li.append(b, ` ${text}`);
      form.replaceWith(li); form = draft = null; own.push(note); count++;
      say('Note pinned, only on this page');
    });
  }

  on('buddy', () => show(at));
  on('motion', m => { if (!m) { halt(); show(NOTE); } });
  // Plays by itself once, when the film and its scene are both there, unless the visitor got to it first
  const begin = () => setTimeout(() => { if (!seen && visible && state.motion && state.scene === 'retake') { seen = true; go(); } }, 500);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? begin() : halt(); }, { threshold: 0.35 }).observe(frame);
  on('scene', begin);
  show(state.motion ? 0 : NOTE);
  if (!state.motion) reply();

  // The buddy jumps into the picture: from here on it is the actor
  addPerch('retake', {
    px: () => Math.max(3, frame.clientWidth / W), inside: true,
    start() { const r = frame.getBoundingClientRect(); return { x: r.left + scrollX + 8, y: r.top + scrollY + r.height * WALL / H }; },
    tick(b) { b.hidden = true; },
    leave(b) { b.hidden = false; },
  });
}
