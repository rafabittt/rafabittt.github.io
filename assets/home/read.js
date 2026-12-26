// A part to read: the buddy walks on the line above the text you are on, and hops to the next one as you scroll.
import { $$, box, clamp, say } from './core.js';
import { addPerch, buddy, goTo, ledge } from './buddy.js';

export default function () {
  const rows = $$('.read .row');
  const px = () => innerWidth <= 820 ? 3.6 : clamp(innerWidth / 230, 4.5, 7);
  let row = 0;
  const reading = () => {
    const eye = scrollY + innerHeight * 0.6;
    let n = 0;
    rows.forEach((r, i) => { if (box(r).y < eye) n = i; });
    return n;
  };
  const edge = () => { const r = box(rows[row]), m = px() * 7; return { x0: r.x + m, x1: r.x + r.w - m, y: r.y + 1 }; };
  const walk = ledge({ px, edge });
  addPerch('read', {
    ...walk,
    start(b) { row = reading(); return walk.start(b); },
    still(b) { b.x = edge().x1; },
    tick(b, dt, now) { if (b.lift === 0 && reading() !== row) goTo('read'); else walk.tick(b, dt, now); },
  });
  if (buddy.blind) say('The cat keeps its eyes shut here', 2600);
}
