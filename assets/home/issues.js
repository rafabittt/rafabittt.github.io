// Seven keys: the buddy walks on the first row and each key goes down under it.
import { $$, box, clamp, tec } from './core.js';
import { addPerch, ledge } from './buddy.js';

const DOWN = 6; // how far .is-down lowers a key, in page.css

export default function () {
  const keys = $$('.cap').map(el => ({ el, li: el.parentElement }));
  const px = () => innerWidth <= 820 ? 3.8 : clamp(innerWidth / 215, 5, 7);
  const edge = () => {
    const y = box(keys[0].li).y, first = keys.filter(k => Math.abs(box(k.li).y - y) < 4).map(k => box(k.li)), m = px() * 6;
    return { x0: first[0].x + m, x1: first.at(-1).x + first.at(-1).w - m, y: y + DOWN };
  };
  let under = null;
  const press = key => {
    if (key === under) return;
    under?.el.classList.remove('is-down');
    under = key;
    if (!key) return;
    key.el.classList.add('is-down');
    const b = box(key.li);
    tec(1, (b.x + b.w / 2) / innerWidth * 2 - 1, { volume: 0.7 });
  };
  const find = b => {
    const y = box(keys[0].li).y;
    let best = null, near = 1e9;
    for (const k of keys) {
      const r = box(k.li), d = Math.max(r.x - b.x, b.x - r.x - r.w, 0);
      if (Math.abs(r.y - y) < 4 && d < near) { near = d; best = k; }
    }
    return best;
  };
  const walk = ledge({ px, edge, speed: 85 });
  addPerch('issues', {
    ...walk,
    land(b) { press(find(b)); },
    leave() { press(null); },
    still(b) { b.x = edge().x1; press(find(b)); },
    tick(b, dt, now) { walk.tick(b, dt, now); press(b.lift > 0 ? null : find(b)); },
  });
}
