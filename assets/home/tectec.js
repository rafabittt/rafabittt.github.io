// TecTec: a Brazilian ABNT2 keyboard that lights up and, when the sound is on, plays the app's own recordings.
import { $, $$, on, state, tec, loadKit, set, toggle, box, clamp, typing, typed as note } from './core.js';
import { addPerch, ledge } from './buddy.js';

const ROWS = [
  [['Tab', 'tab', 1.5], 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', ['BracketLeft', '´', 1], ['BracketRight', '[', 1], ['Enter', 'return', 1.5]],
  [['CapsLock', 'caps', 1.8], 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ['Semicolon', 'ç', 1], ['Quote', '~', 1], ['Backslash', ']', 1], ['Enter2', '', 1.2]],
  [['ShiftLeft', 'shift', 1.4], ['IntlBackslash', '\\', 1], 'z', 'x', 'c', 'v', 'b', 'n', 'm', ['Comma', ',', 1], ['Period', '.', 1], ['Slash', ';', 1], ['ShiftRight', 'shift', 1.6]],
  [['ControlLeft', 'control', 1.4], ['AltLeft', 'option', 1.2], ['MetaLeft', 'command', 1.5], ['Space', ' ', 6.4], ['MetaRight', 'command', 1.5], ['AltRight', 'option', 1.2]],
];
const WIDE = /^(Tab|CapsLock|Shift|Enter|Control|Alt|Meta|Intl|Bracket|Quote|Backslash|Slash)/;

export default function () {
  const keys = $('#keys'), typed = $('#typed'), all = [];
  ROWS.forEach((row, r) => {
    const line = document.createElement('div');
    line.className = 'keys__row';
    for (const k of row) {
      const [code, label, w] = Array.isArray(k) ? k : [`Key${k.toUpperCase()}`, k.toUpperCase(), 1];
      const el = document.createElement('div');
      el.className = `key${WIDE.test(code) ? ' key--wide' : ''}`;
      el.style.setProperty('--w', w);
      el.textContent = label === 'ç' ? 'Ç' : label.trim();
      if (label.length > 1) el.style.fontSize = 'max(.8125rem,.95vw)';
      line.append(el);
      all.push({ code, char: label.length > 1 ? '' : label.toLowerCase(), el, row: r });
    }
    keys.append(line);
  });

  let text = '';
  const pan = el => { const r = el.getBoundingClientRect(); return (r.left + r.width / 2) / innerWidth * 2 - 1; };
  function write(ch) { text = (text + ch).slice(-24); typed.textContent = text; }
  function down(k, ch = k.char, volume = 1) {
    if (k.el.classList.contains('is-down')) return;
    k.el.classList.add('is-down');
    tec(k.row + 1, pan(k.el), { volume });
    if (ch) write(ch);
  }
  function up(k) { if (k.el.classList.replace('is-down', 'was')) { k.el.classList.remove('was'); tec(k.row + 1, pan(k.el), { release: true, volume: 0.7 }); } }

  // ---- the visitor's own keyboard. The typed character wins, so every layout lights the right letter.
  let mine = -1e9;
  const pressed = new Map();
  addEventListener('keydown', e => {
    if (state.scene !== 'tectec' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.key === 'Tab' || e.key === 'Escape' || e.target.closest?.('button,a,input') && (/Arrow/.test(e.key) || !typing() && (e.key === ' ' || e.key === 'Enter'))) return;
    if (e.key === 'Backspace') { text = text.slice(0, -1); typed.textContent = text; tec(1, 0.9); return; }
    const ch = e.key.length === 1 ? e.key.toLowerCase() : '';
    const k = (ch && ch !== ' ' && all.find(q => q.char === ch)) || all.find(q => q.code === e.code);
    if (!k) return;
    if (e.key === ' ' && !typing()) return; // the space bar still scrolls the page until you start typing
    if (e.key === "'" || e.key === '/') e.preventDefault(); // Firefox opens its search with these
    mine = performance.now();
    note();
    down(k, ch);
    pressed.set(e.code, k);
  });
  // macOS never reports a letter let go while Command is down, so Command lets go of all of them
  addEventListener('keyup', e => {
    if (e.key === 'Meta') { pressed.forEach(up); pressed.clear(); return; }
    const k = pressed.get(e.code);
    if (k) { up(k); pressed.delete(e.code); }
  });
  addEventListener('blur', () => { pressed.clear(); all.forEach(up); });

  // ---- fingers and mouse, several at once
  const held = new Map();
  const at = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.key'); return all.find(k => k.el === el); };
  keys.addEventListener('pointerdown', e => { const k = at(e); if (!k) return; mine = performance.now(); held.set(e.pointerId, k); down(k); });
  keys.addEventListener('pointermove', e => {
    const was = held.get(e.pointerId);
    if (!was) return;
    const k = at(e);
    if (!k || k === was) return;
    up(was); held.set(e.pointerId, k); mine = performance.now(); down(k);
  });
  const lift = e => { const k = held.get(e.pointerId); if (k) { up(k); held.delete(e.pointerId); } };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);

  // ---- sound
  const turn = $('[data-turn=sound]');
  const label = () => { turn.textContent = state.sound ? 'Turn the sound off' : 'Turn the sound on'; };
  turn.addEventListener('click', () => toggle('sound'));
  on('sound', label); label();
  $$('input[name=switch]').forEach(r => r.addEventListener('change', () => { loadKit(r.value); if (!state.sound) set('sound', true); }));

  // ---- nobody typing? The buddy crosses the keyboard, and it is heavy enough
  const first = all.filter(k => k.row === 0);
  let last = null;
  const stepOn = b => {
    if (performance.now() - mine < 2500) return;
    const k = first.find(q => { const r = q.el.getBoundingClientRect(); return b.x >= r.left && b.x < r.right; });
    if (!k || k === last) return;
    last = k;
    down(k, k.char, 0.7);
    setTimeout(up, 170, k);
  };
  addPerch('tectec', ledge({
    px: () => innerWidth <= 820 ? 4 : clamp(innerWidth / 200, 5.5, 8), speed: 150, onStep: stepOn,
    edge: () => { const r = box(keys); return { x0: Math.max(24, r.x + 40), x1: Math.min(innerWidth - 24, r.x + r.w - 40), y: r.y + 3 }; },
  }));
}
