// The end of the day: the buddy goes to sleep on the first line of the list.
import { $, box, clamp } from './core.js';
import { addPerch, hop, puff } from './buddy.js';

export default function () {
  const list = $('.list');
  let zed = 0, awake = 0;
  const spot = () => { const r = box(list); return { x: r.x + r.w * (innerWidth <= 820 ? 0.84 : 0.51), y: r.y + 1 }; };
  addPerch('all', {
    px: () => innerWidth <= 820 ? 4 : clamp(innerWidth / 200, 5, 7.5),
    start: spot,
    land() { awake = 0.9; },
    still(b) { b.asleep = true; },
    tick(b, dt) {
      if (b.vy) awake = 1.6; // a knock wakes it for a moment
      hop(b, dt);
      Object.assign(b, spot());
      awake -= dt;
      b.asleep = awake < 0 && b.lift === 0;
      b.frame = 1;
      if (b.asleep && (zed -= dt) < 0) { zed = 1.4; puff('puff--z', b.x + 24, b.y - b.px * 12); }
    },
  });
}
