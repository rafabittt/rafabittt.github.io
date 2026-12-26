// Starts the page. The first screen loads now; each app's scene loads when the browser is free or when it gets close.

import { $, $$, state, on, emit, set, toggle, keep, kept, say } from './core.js';
import { mountBuddy, goTo, pickBuddy } from './buddy.js';
import { mountKnock } from './knock.js';
import { mountHeadline } from './headline.js';
import { mountDock } from './dock.js';

// ---- switches in the menu bar
$('.menubar__switches').hidden = false;
if (!state.motion) document.documentElement.dataset.motion = 'off';
for (const b of $$('[data-switch]')) {
  b.setAttribute('aria-checked', state[b.dataset.switch]);
  b.addEventListener('click', () => toggle(b.dataset.switch));
}
const follow = (name, query) => matchMedia(query).addEventListener('change', e => { keep(name); set(name, !e.matches); });
follow('lights', '(prefers-color-scheme: dark)');
follow('motion', '(prefers-reduced-motion: reduce)');
// Back and forward can show a page as it was left: bring it up to date
addEventListener('pageshow', e => { if (e.persisted) for (const [name, value] of Object.entries(kept())) if (state[name] !== value) set(name, value); });

// ---- which buddy
const radios = $$('input[name=buddy]');
radios.forEach(r => r.addEventListener('change', () => pickBuddy(r.value)));
radios.find(r => r.checked) && (state.buddy = radios.find(r => r.checked).value);
on('buddy', id => { radios.forEach(r => { r.checked = r.value === id; }); say(`${id[0].toUpperCase()}${id.slice(1)} walks with you`); });

mountBuddy();
mountKnock();
mountHeadline();
mountDock();

// ---- which scene is on screen
const scenes = $$('.scene');
const chrome = $('meta[name=theme-color]');
function tone() {
  // Browser bars take the color of the scene
  const css = getComputedStyle(scenes.find(q => q.dataset.scene === state.scene) ?? scenes[0]);
  document.documentElement.style.backgroundColor = css.backgroundColor;
  chrome.content = css.backgroundColor;
}
const middle = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting || state.scene === e.target.dataset.scene) continue;
    state.scene = e.target.dataset.scene;
    document.body.dataset.scene = state.scene;
    emit('scene', state.scene);
    goTo(state.scene);
  }
}, { rootMargin: '-50% 0px -50% 0px' });
const top = new IntersectionObserver(([e]) => document.body.classList.toggle('is-scrolled', !e.isIntersecting), { rootMargin: '60px 0px 0px' });
top.observe($('#top-mark'));
on('scene', tone);
scenes.forEach(s => middle.observe(s));
on('lights', () => { tone(); setTimeout(tone, 520); });
tone();

// ---- scenes, one small file each
const names = scenes.map(q => q.dataset.scene).filter(name => name !== 'top');
const started = new Set();
async function start(name) {
  if (!names.includes(name) || started.has(name)) return;
  started.add(name);
  // A weak connection can drop a file: try again a few times, and once more when the visitor comes back
  for (let n = 0; n < 4; n++) {
    let scene;
    try { scene = await import(`./${name}.js${n ? `?${n}` : ''}`); } catch { await new Promise(r => setTimeout(r, 1500 * (n + 1))); continue; }
    return scene.default();
  }
  started.delete(name);
}
const near = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { start(e.target.dataset.scene); near.unobserve(e.target); } }), { rootMargin: '100% 0px' });
scenes.forEach(s => near.observe(s));
on('scene', start);
const idle = window.requestIdleCallback ?? (f => setTimeout(f, 600));
addEventListener('load', async () => { for (const name of names) await new Promise(done => idle(() => start(name).then(done, done))); });
