// 404: the buddy lands on the title, knocks the "o" of "not" off the page and stands in for it.
import { $, $$, box, clamp, on, run, state } from './core.js';
import { addPerch, buddy, hop } from './buddy.js';
import { knock } from './knock.js';

const G = 2600, ASCENT = 0.878, DESCENT = 0.21;

export default function () {
  const h1 = $('#headline'), hero = h1.closest('.scene');
  const letters = $$('.l', h1), gone = letters.find(l => l.textContent === 'o');
  const ball = document.createElement('span');
  ball.className = 'fallen'; ball.textContent = 'o'; ball.hidden = true;
  ball.setAttribute('aria-hidden', 'true');
  hero.append(ball);

  let em, home, rest, from;
  const base = r => r.y + (r.h - (ASCENT + DESCENT) * em) / 2 + ASCENT * em;
  function measure() {
    const css = getComputedStyle(h1), view = box(hero);
    em = parseFloat(css.fontSize);
    gone.style.transform = '';
    const g = box(gone), last = box(letters.at(-1));
    home = { x: g.x + g.w / 2, y: base(g) };
    // It stops at the right edge: beside the last line when it fits there, or else on its own line
    const w = g.w, edge = view.x + view.w - parseFloat(getComputedStyle(hero).paddingRight) - w * 0.55;
    const fits = edge - w * 0.75 > last.x + last.w;
    rest = { x: edge, y: fits ? base(last) : home.y };
    Object.assign(ball.style, { fontSize: css.fontSize, fontStretch: css.fontStretch, letterSpacing: css.letterSpacing });
    ball.wide = w / 2; ball.high = em * 0.276;
  }
  const place = (x, floor, lift, angle) => {
    // An "o" is wider than tall, so its middle goes up and down as it rolls
    const a = angle * Math.PI / 180, middle = Math.hypot(ball.wide * Math.sin(a), ball.high * Math.cos(a));
    const r = box(hero);
    ball.style.transform = `translate(${(x - r.x - ball.offsetWidth / 2).toFixed(1)}px,${(floor - r.y - lift - middle - em * 0.565).toFixed(1)}px) rotate(${angle.toFixed(1)}deg)`;
  };
  const settle = () => { from = null; ball.hidden = false; gone.classList.add('is-gone'); place(rest.x, rest.y, 0, 360); };

  // ---- the fall: up, over and a few bounces to the right
  let y = 0, vy = 0, t = 0;
  function roll(dt) {
    if (!state.motion || !from) return false;
    t = Math.min(1, t + dt / 1.7);
    const go = 1 - (1 - t) ** 2.4;
    vy -= G * dt; y += vy * dt;
    if (y < 0) { y = 0; vy = vy < -240 ? -vy * 0.46 : 0; }
    place(from.x + (rest.x - from.x) * go, rest.y, y, 360 * go);
    if (t === 1 && y === 0 && vy === 0) { from = null; return false; }
  }
  function kick() {
    gone.classList.add('is-gone'); ball.hidden = false;
    from = home; t = 0; y = rest.y - home.y; vy = Math.sqrt(2 * G * em * 0.7);
    run(roll);
  }
  on('knock', () => { if (state.motion && !from && !ball.hidden) { from = rest; t = 0.9; vy = 620; run(roll); } });

  // ---- the buddy, as tall as the letter it replaced
  let done = false;
  const px = () => clamp(em * 0.052, 3.4, 13);
  const hole = {
    px,
    start() { measure(); if (done && !from) settle(); return { x: home.x, y: home.y }; },
    land(b) { if (done) return; done = true; kick(); knock(b.x - scrollX, b.y - scrollY, { quiet: true, power: 1.1 }); },
    still() { done = true; settle(); },
    tick(b, dt) { hop(b, dt); Object.assign(b, { x: home.x, y: home.y, angle: 0, frame: 1 }); },
  };
  measure();
  addPerch('lost', hole); // the footer is its own scene, and the buddy stays in the title
  // On a wide window the edge can move while the letters stay where they are
  let later;
  addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => { measure(); if (done && !from) settle(); }, 260); });
  // Wait for the normal opening: from the notch to the title
  run(() => {
    if (!done) {
      if (state.scene !== 'top') return true;
      if (!buddy.perch?.land || buddy.leap) return true;
    }
    addPerch('top', hole);
    return false;
  });
}
