// MacSenses: knocks beside the trackpad, once, twice or three times. Same 380 ms window as the app.
import { $, $$, on, run, state, toggle, say, box, clamp } from './core.js';
import { addPerch, ledge, startle, pickBuddy, ORDER, puff } from './buddy.js';
import { knock } from './knock.js';

const WINDOW = 380;

export default function () {
  const zones = $$('.zone'), word = $('#tapword'), deck = $('#deck'), trace = $('#trace'), ctx = trace.getContext('2d');

  const shake = () => {
    if (state.motion) $('main').animate([0, -14, 11, -8, 5, -2, 0].map(x => ({ transform: `translate(${x}px,${-x / 2}px)` })), { duration: 520 });
    say('Shake');
  };
  const act = {
    left: [() => { startle(1.25); puff('puff'); say('Jump'); }, () => toggle('lights'), shake],
    right: [() => pickBuddy(ORDER[(ORDER.indexOf(state.buddy) + 1) % 3]), () => toggle('sound'), () => { say('Back to the top'); scrollTo({ top: 0, behavior: state.motion ? 'smooth' : 'auto' }); }],
  };

  // ---- grouping: tap, tap tap, tap tap tap
  const groups = { left: { n: 0 }, right: { n: 0 } };
  function tap(side, x, y) {
    const g = groups[side], zone = zones.find(z => z.dataset.side === side);
    const r = zone.getBoundingClientRect();
    knock(x || r.left + r.width / 2, y || r.top + r.height / 2, { quiet: true, power: 1.1 });
    spike(((x || r.left + r.width / 2)) / innerWidth);
    navigator.vibrate?.(12);
    g.n = Math.min(3, g.n + 1);
    word.textContent = Array(g.n).fill('tap').join(' ');
    $$('.zone__row', zone).forEach(row => row.classList.toggle('is-hit', +row.dataset.n === g.n));
    clearTimeout(g.timer);
    const fire = () => { act[side][g.n - 1](); g.n = 0; setTimeout(() => { if (!g.n) $$('.zone__row', zone).forEach(row => row.classList.remove('is-hit')); }, 900); };
    if (g.n === 3) fire(); else g.timer = setTimeout(fire, WINDOW);
  }
  zones.forEach(z => z.addEventListener('click', e => tap(z.dataset.side, e.detail ? e.clientX : 0, e.detail ? e.clientY : 0)));

  // ---- the live line. Flat until something hits the machine.
  let hits = [], w = 0, h = 0, dpr = 1;
  function fit() {
    dpr = Math.min(2, devicePixelRatio || 1); w = trace.clientWidth; h = trace.clientHeight;
    trace.width = w * dpr; trace.height = h * dpr; paint();
  }
  function paint() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = getComputedStyle(trace.closest('.scene')).color;
    ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath();
    const mid = h * 0.62;
    for (let x = -4; x <= w + 4; x += 3) {
      let y = 0;
      for (const q of hits) {
        const d = Math.abs(x - q.x), reach = state.motion ? q.t * 1500 : 260;
        if (d > reach) continue;
        const age = state.motion ? Math.exp(-q.t * 2.6) : 1;
        y += Math.sin((d - reach) * 0.085) * Math.exp(-d / 230) * h * 0.62 * age;
      }
      x < 0 ? ctx.moveTo(x, mid + y) : ctx.lineTo(x, mid + clamp(y, -h * 0.58, h * 0.34));
    }
    ctx.stroke();
  }
  function spike(at) {
    hits.push({ x: at * w, t: state.motion ? 0.01 : 1 });
    if (hits.length > 5) hits.shift();
    if (state.motion) run(shiver); else { hits = hits.slice(-1); paint(); }
  }
  function shiver(dt) {
    hits.forEach(q => { q.t += dt; });
    hits = hits.filter(q => q.t < 2.4);
    paint();
    return hits.length > 0;
  }
  on('knock', k => { if (state.scene === 'macsenses') spike(k.x / innerWidth); });
  on('lights', () => { paint(); setTimeout(paint, 520); });
  addEventListener('resize', fit);
  fit();

  // ---- on a phone, the same trick with the phone's own sensor
  const feel = $('#feel');
  if (!('DeviceMotionEvent' in window)) feel.remove();
  else {
    const button = $('button', feel), note = $('.hint', feel);
    let listening = false, quiet = 0, base = null, readings = 0;
    const listen = e => {
      const a = e.accelerationIncludingGravity;
      if (a?.z == null) return;
      readings++;
      const size = Math.hypot(a.x, a.y, a.z);
      base = base === null ? size : base * 0.9 + size * 0.1;
      const now = performance.now();
      if (readings > 20 && Math.abs(size - base) > 1.7 && now > quiet && state.scene === 'macsenses') { quiet = now + 130; tap('left', innerWidth / 2, innerHeight / 2); }
    };
    button.addEventListener('click', async () => {
      if (listening) { removeEventListener('devicemotion', listen); listening = false; button.textContent = 'Feel real knocks on this phone'; return; }
      try { if (DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted') throw 0; }
      catch { note.textContent = 'The phone did not allow the motion sensor. The buttons above still work.'; return; }
      readings = 0; base = null; listening = true;
      addEventListener('devicemotion', listen);
      button.textContent = 'Stop feeling knocks';
      note.textContent = 'Knock on the back of the phone with a finger.';
      setTimeout(() => { if (listening && !readings) note.textContent = 'No reading from the motion sensor here. The buttons above still work.'; }, 1500);
    });
  }

  const walk = ledge({
    px: () => innerWidth <= 820 ? 4 : 7, speed: 80,
    edge: () => { const r = box(deck); return { x0: r.x + 60, x1: r.x + r.w - 60, y: r.y }; },
  });
  if (!state.motion) word.textContent = 'tap';
  // The landing is the first knock: that is how the visitor learns the deck can feel
  addPerch('macsenses', { ...walk, land(b) { knock(b.x - scrollX, b.y - scrollY, { quiet: true, power: 0.9 }); spike(b.x / innerWidth); word.textContent = 'tap'; } });
}
