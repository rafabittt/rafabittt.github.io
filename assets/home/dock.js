// The Dock is the real menu of the page. Icons swell near the pointer; each opens its three "windows".

import { $, $$, on, run, spring, state } from './core.js';

/** Swells `icons` near the pointer, keeping the row centered. `glass` widens to match. */
export function magnify(dock, icons, { max = 1.34, range = 130, glass } = {}) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const s = icons.map(() => spring(1, 0.22, 1));
  let homes = null;
  const measure = () => { homes = icons.map(i => { const b = i.offsetParent.getBoundingClientRect(); return { x: b.left + i.offsetLeft + i.offsetWidth / 2, w: i.offsetWidth }; }); };
  const step = dt => {
    if (!homes) measure();
    let moving = false, total = 0;
    for (const q of s) moving = q.step(dt) || moving;
    s.forEach((q, i) => { total += homes[i].w * (q.x - 1); });
    let left = -total / 2;
    s.forEach((q, i) => {
      const extra = homes[i].w * (q.x - 1);
      icons[i].style.transform = total < 0.01 ? '' : `translateX(${(left + extra / 2).toFixed(2)}px) scale(${q.x.toFixed(4)})`;
      left += extra;
    });
    if (glass) glass.style.inset = total > 0.5 ? `0 ${(-total / 2).toFixed(1)}px` : '';
    return moving;
  };
  // The strip only: moving over an open panel must not disturb the row
  dock.addEventListener('pointermove', e => {
    if (!state.motion) return;
    if (!homes) measure();
    const strip = icons[0].closest('ul,.desk__dock').getBoundingClientRect();
    const inside = e.clientY > strip.top - 6;
    s.forEach((q, i) => {
      const d = Math.abs(e.clientX - homes[i].x);
      q.to = inside && d < range ? 1 + (max - 1) * Math.cos(d / range * Math.PI / 2) ** 2 : 1;
    });
    run(step);
  });
  dock.addEventListener('pointerleave', () => { s.forEach(q => { q.to = 1; }); run(step); });
  addEventListener('resize', () => { homes = null; });
}

export function mountDock() {
  const dock = $('#dock'), items = $$('.dock__item', dock);
  magnify(dock, $$('.dock__app img', dock), { glass: $('.dock__glass', dock) });

  // Keep every panel on screen, growing from its own icon
  const place = () => items.forEach(item => {
    const panel = $('.dock__panel', item);
    panel.style.marginLeft = '';
    if (!panel.offsetWidth) return;
    const home = item.getBoundingClientRect(), half = panel.offsetWidth / 2, mid = home.left + home.width / 2;
    const push = Math.max(0, 16 - (mid - half)) - Math.max(0, mid + half - (innerWidth - 16));
    panel.style.marginLeft = push ? `${push}px` : '';
    panel.style.setProperty('--from', `${half - push}px`);
  });
  place();
  addEventListener('resize', place);

  // After the first panel, the next ones open at once
  let cool;
  dock.addEventListener('pointerover', e => { if (e.target.closest('.dock__item')) { clearTimeout(cool); setTimeout(() => dock.classList.add('is-warm'), 300); } });
  dock.addEventListener('pointerleave', () => { cool = setTimeout(() => dock.classList.remove('is-warm'), 400); });
  dock.addEventListener('keydown', e => { if (e.key === 'Escape') document.activeElement.blur(); });

  const mark = scene => items.forEach(i => {
    const here = i.dataset.app === scene;
    i.classList.toggle('is-here', here);
    here ? $('.dock__app', i).setAttribute('aria-current', 'true') : $('.dock__app', i).removeAttribute('aria-current');
  });
  on('scene', mark);
  mark(state.scene);
}
