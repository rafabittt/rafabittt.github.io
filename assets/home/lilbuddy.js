// LilBuddy: the same walk as the app, around a notch big enough to hold the text.
import { $, box, clamp } from './core.js';
import { addPerch, contour } from './buddy.js';

export default function () {
  const notch = $('#bignotch');
  const px = () => innerWidth <= 820 ? 3 : clamp(innerWidth / 205, 5, 8);
  const perch = contour({ px, radius: () => innerWidth <= 820 ? 34 : 44, speed: innerWidth <= 820 ? 70 : 125, rect: () => box(notch) });
  perch.still = b => { const r = box(notch); b.angle = -180; b.x = r.x + r.w * 0.72; b.y = r.y + r.h; };
  addPerch('lilbuddy', perch);
}
