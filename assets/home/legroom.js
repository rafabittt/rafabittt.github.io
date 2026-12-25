// Legroom: the files are this page's own, measured by the browser. Trash some and the headline gets room.
import { $, on, state, box, say, clamp } from './core.js';
import { addPerch, ledge, puff, goTo, hop } from './buddy.js';

const ICONS = /\/icons\//;
// Files the page still needs. The rest already did its job and can be downloaded again.
const IN_USE = /^(index\.html|home\.css|archivo\.woff2|core\.js|buddy\.js|home\.js|knock\.js|legroom\.js|headline\.js)$/;
const kb = b => b < 1024 * 10 ? `${(b / 1024).toFixed(1)} KB` : `${Math.round(b / 1024)} KB`;

function measure() {
  const seen = new Map();
  for (const e of [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]) {
    const url = new URL(e.name);
    if (url.origin !== location.origin || /favicon|icon-180/.test(url.pathname)) continue;
    const size = e.encodedBodySize || e.decodedBodySize;
    if (!size) continue;
    const name = ICONS.test(url.pathname) ? 'app icons' : /\/sounds\//.test(url.pathname) ? 'key sounds' : e.entryType === 'navigation' ? 'index.html' : url.pathname.split('/').pop();
    const key = url.pathname;
    if (seen.has(key)) continue;
    seen.set(key, { name, size });
  }
  const files = new Map();
  for (const { name, size } of seen.values()) files.set(name, (files.get(name) ?? 0) + size);
  return [...files].map(([name, size]) => ({ name, size, used: IN_USE.test(name) })).sort((a, b) => b.size - a.size);
}

/** Squarified treemap in percent. `ratio` is width over height of the real box. */
function treemap(items, ratio) {
  const out = [], total = items.reduce((s, i) => s + i.area, 0);
  let x = 0, y = 0, w = ratio, h = 1;
  const queue = items.map(i => ({ i, a: i.area / total * ratio }));
  while (queue.length) {
    const side = Math.min(w, h), row = [];
    let sum = 0, worst = Infinity;
    while (queue.length) {
      const next = sum + queue[0].a, all = [...row, queue[0]];
      const bad = Math.max(...all.map(q => Math.max(side * side * q.a / next ** 2, next ** 2 / (side * side * q.a))));
      if (bad > worst) break;
      worst = bad; sum = next; row.push(queue.shift());
    }
    const thick = sum / side;
    let off = 0;
    for (const q of row) {
      const len = q.a / thick;
      out.push(w >= h ? { i: q.i, l: x, t: y + off, w: thick, h: len } : { i: q.i, l: x + off, t: y, w: len, h: thick });
      off += len;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
  }
  return out.map(o => ({ i: o.i, l: o.l / ratio * 100, t: o.t * 100, w: o.w / ratio * 100, h: o.h * 100 }));
}

export default function () {
  const map = $('#map'), title = $('#squeeze'), back = $('#putback'), sizeLabel = $('#trash-size');
  const phone = () => innerWidth <= 820;
  let files = [], trashed = new Set();

  function layout() {
    const live = files.filter(f => !trashed.has(f.name));
    // Tiny files stay readable: area grows with a softened size
    live.forEach(f => { f.area = Math.max(f.size, 2800) ** (phone() ? 0.42 : 0.62) * (f.name === 'buddy.js' && !phone() ? 1.45 : 1); }); // the buddy stands in its own
    const r = map.getBoundingClientRect();
    for (const o of treemap(live.sort((a, b) => b.area - a.area), Math.max(0.3, r.width / Math.max(1, r.height)))) {
      const s = o.i.el.style;
      s.setProperty('--l', o.l); s.setProperty('--t', o.t); s.setProperty('--w', o.w); s.setProperty('--h', o.h);
      const w = o.w / 100 * r.width, h = o.h / 100 * r.height;
      o.i.el.classList.toggle('is-short', h < 96);
      s.setProperty('--fs', `${clamp(Math.min(w / 5.2, h / 3.1), 13, 46)}px`);
    }
    const spare = files.filter(f => !f.used).reduce((s, f) => s + f.size, 0);
    const freed = files.filter(f => trashed.has(f.name)).reduce((s, f) => s + f.size, 0);
    title.style.fontStretch = `${62 + 63 * (spare ? freed / spare : 0)}%`;
    back.disabled = !trashed.size;
    sizeLabel.textContent = trashed.size ? `${kb(freed)} in the Trash` : 'Trash is empty';
    document.documentElement.toggleAttribute('data-no-icons', trashed.has('app icons'));
    // Without motion nothing carries the buddy along when its file moves
    if (!state.motion) setTimeout(() => { if (state.scene === 'legroom') goTo('legroom', true); }, 60);
    return freed;
  }

  function toss(f) {
    if (trashed.has(f.name)) return;
    if (f.used) {
      say(f.name === 'buddy.js' ? 'Your buddy needs that one' : `${f.name} is in use`);
      if (state.motion) f.el.firstChild.animate([{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 260 });
      return;
    }
    trashed.add(f.name);
    const from = f.el.getBoundingClientRect(), to = back.getBoundingClientRect();
    const gone = () => { f.el.style.visibility = 'hidden'; };
    if (state.motion) {
      f.el.style.zIndex = 3;
      f.el.animate([
        { transform: 'none', opacity: 1 },
        { transform: `translate(${to.left + to.width / 2 - from.left - from.width / 2}px,${to.top - from.top - from.height / 2}px) scale(.12)`, opacity: 0.2 },
      ], { duration: 460, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => { if (trashed.has(f.name)) gone(); f.el.style.zIndex = ''; };
    } else gone();
    const freed = layout();
    say(`${f.name} is in the Trash, ${kb(freed)} freed`);
    const next = files.find(q => !trashed.has(q.name) && !q.used);
    if (document.activeElement === f.el) (next?.el ?? back).focus({ preventScroll: true });
  }

  function draw() {
    files = measure();
    if (!files.length) { map.textContent = 'This browser keeps file sizes private, so there is nothing to weigh here.'; return; }
    trashed = new Set([...trashed].filter(n => files.some(f => f.name === n)));
    map.replaceChildren(...files.map(f => {
      f.el = document.createElement('button');
      f.el.type = 'button'; f.el.className = 'file';
      if (f.used) f.el.setAttribute('aria-disabled', 'true');
      f.el.innerHTML = f.used ? '<span><em></em><b></b></span>' : '<span><em></em><b></b><i>Trash</i></span>';
      f.el.querySelector('em').textContent = f.name;
      f.el.querySelector('b').textContent = kb(f.size);
      f.el.setAttribute('aria-label', `${f.name}, ${kb(f.size)}${f.used ? ', in use' : ', move to the Trash'}`);
      if (trashed.has(f.name)) f.el.style.visibility = 'hidden';
      f.el.addEventListener('click', () => toss(f));
      return f.el;
    }));
    layout();
  }

  back.addEventListener('click', () => {
    trashed.clear();
    files.forEach(f => { f.el.getAnimations().forEach(a => a.cancel()); f.el.style.visibility = f.el.style.zIndex = ''; if (state.motion) f.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); });
    layout();
    say('Everything is back');
  });
  // Count again when the scene arrives, until the visitor starts cleaning
  const recount = () => { if (!trashed.size && !map.contains(document.activeElement)) draw(); };
  on('scene', s => { if (s === 'legroom') recount(); });
  addEventListener('load', () => setTimeout(recount, 1500));
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(layout, 150); });
  draw();

  // The buddy lives inside its own file (on top of the pile on a phone). With enough room it lies down.
  const roomy = () => trashed.size >= Math.max(3, files.filter(f => !f.used).length - 2);
  const spot = () => {
    if (phone()) { const r = box(map); return { x0: r.x + 30, x1: r.x + r.w - 30, y: r.y + 4 }; }
    const own = files.find(f => f.name === 'buddy.js') ?? files[0];
    const r = box(own?.el ?? map);
    return { x0: r.x + 34, x1: Math.max(r.x + 35, r.x + r.w - 34), y: r.y + r.h - 5, h: r.h };
  };
  // Below the name and the size, whatever the size of the file
  const walk = ledge({ px: () => phone() ? 4 : clamp((spot().h - 88) / 13.6, 2.5, 8), speed: 46, edge: spot });
  let zed = 0;
  addPerch('legroom', {
    ...walk,
    tick(b, dt, now) {
      b.px = walk.px(); // its file grows and shrinks
      if (roomy()) { const e = spot(); hop(b, dt); b.x = clamp(b.x, e.x0, e.x1); b.y = e.y; b.angle = 0; } // asleep, so it stays put
      else walk.tick(b, dt, now);
      b.asleep = roomy() && b.lift === 0;
      if (b.asleep && (zed -= dt) < 0) { zed = 1.3; puff('puff--z', b.x + 20, b.y - b.px * 13); }
    },
    leave(b) { b.asleep = false; },
  });
}
