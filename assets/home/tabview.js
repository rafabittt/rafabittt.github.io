// TabView: a pile of windows, a Dock, and the small pictures that find the right one.
import { $, $$, box, say, state, clamp } from './core.js';
import { addPerch, ledge, goTo } from './buddy.js';
import { magnify } from './dock.js';

export default function () {
  const desk = $('#desk'), pile = $('.desk__pile'), dock = $('#desk-dock');
  const wins = $$('.win', pile), buttons = $$('button', dock);
  const names = { notes: 'Notebook', browser: 'Browser', music: 'Music' };
  wins.forEach((w, i) => { w.style.zIndex = i + 1; });
  let top = wins.length, open = null, timer, front = wins.at(-1), found = false;

  magnify(dock, buttons.map(b => b.firstElementChild), { max: 1.16, range: 130 });

  function close() { const old = open; open = null; old?.remove(); buttons.forEach(b => b.setAttribute('aria-expanded', 'false')); }

  function show(button) {
    clearTimeout(timer);
    const app = button.dataset.app;
    if (open?.dataset.app === app) return;
    close();
    const own = wins.filter(w => w.dataset.app === app);
    open = document.createElement('div');
    open.className = 'peek'; open.dataset.app = app;
    open.innerHTML = `<p class="peek__title">${names[app]} <span>${own.length} window${own.length > 1 ? 's' : ''}</span></p><div class="peek__row"></div>`;
    for (const w of own) {
      const pick = document.createElement('button'), shot = document.createElement('span'), copy = w.cloneNode(true);
      pick.type = 'button'; shot.className = 'peek__shot'; shot.setAttribute('aria-hidden', 'true'); copy.removeAttribute('style');
      shot.append(copy);
      const title = document.createElement('b');
      title.textContent = $('.win__bar b', w).textContent;
      pick.append(shot, title);
      pick.addEventListener('click', () => { raise(w); close(); button.focus({ preventScroll: true }); });
      open.lastElementChild.append(pick);
    }
    const home = button.getBoundingClientRect(), row = dock.getBoundingClientRect();
    dock.append(open);
    const mid = home.left + home.width / 2, half = open.offsetWidth / 2, center = row.left + row.width / 2;
    const x = clamp(mid, 16 + half, innerWidth - 16 - half);
    open.style.marginLeft = `${x - center}px`;
    open.style.setProperty('--from', `${mid - x + half}px`);
    button.setAttribute('aria-expanded', 'true');
  }

  function raise(w) {
    front = w;
    w.style.zIndex = ++top;
    if (state.motion) w.animate([{ transform: 'scale(.94)' }, { transform: 'scale(1.015)', offset: 0.55 }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.23,1,.32,1)' });
    const title = $('.win__bar b', w).textContent;
    if (title === 'Cat names' && !found) { found = true; say('Found: Cat names'); $('#desk-hint').textContent = 'One look, one click. The other windows did not move.'; }
    else say(`${title} is in front`);
    if (state.scene === 'tabview') goTo('tabview');
  }

  buttons.forEach((b, i) => {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { clearTimeout(timer); timer = setTimeout(show, open ? 0 : 90, b); } });
    b.addEventListener('click', () => { open?.dataset.app === b.dataset.app && !matchMedia('(hover:hover)').matches ? close() : show(b); });
    b.addEventListener('keydown', e => {
      if (e.key === 'ArrowUp') { show(b); $('button', open)?.focus(); e.preventDefault(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { buttons[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3].focus(); e.preventDefault(); }
    });
  });
  dock.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { clearTimeout(timer); timer = setTimeout(close, 260); } });
  dock.addEventListener('pointerenter', () => clearTimeout(timer));
  dock.addEventListener('keydown', e => {
    if (e.key === 'Escape' && open) { const app = open.dataset.app; close(); buttons.find(b => b.dataset.app === app).focus(); }
    const row = open && [...open.querySelectorAll('button')], at = row ? row.indexOf(document.activeElement) : -1;
    if (at >= 0 && /Arrow(Left|Right)/.test(e.key)) { row[(at + (e.key === 'ArrowRight' ? 1 : row.length - 1)) % row.length].focus(); e.preventDefault(); }
  });
  dock.addEventListener('focusout', e => { if (open && e.relatedTarget && !dock.contains(e.relatedTarget)) close(); });
  addEventListener('pointerdown', e => { if (open && !dock.contains(e.target)) close(); });

  addPerch('tabview', ledge({
    px: () => innerWidth <= 820 ? 4 : 5.5, speed: 80,
    edge: () => { const r = box(front); return { x0: r.x + 40, x1: r.x + r.w - 40, y: r.y }; },
  }));
}
