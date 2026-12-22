// Sana va vaqt maydoni: hamma brauzerda bir xil koʻrinadi (23.11.2026, 24 soatlik vaqt), Toshkent kuni boʻyicha.
// Bu oddiy <input>: `.value` ISO koʻrinishda oʻqiladi va yoziladi («2026-11-23» yoki «2026-11-23T18:00»), ekranda esa kk.oo.yyyy.
import { h, clear } from './dom.js';
import { icon } from './icons.js';
import T from '../i18n/uz.js';
import { tkDate, dayBase, DAY } from '../data/model.js';

const P2 = n => String(n).padStart(2, '0');
const okDate = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
// «23.11.2026 18:00», «23/11/26», «2026-11-23T18:00» → ISO; tushunarsiz boʻlsa — ''
export function toISO(raw, kind) {
  const s = String(raw || '').trim(); if (!s) return '';
  const tm = s.match(/(?:^|[T\s,])(\d{1,2}):(\d{2})/), t = tm && +tm[1] < 24 && +tm[2] < 60 ? `${P2(+tm[1])}:${tm[2]}` : '';
  if (kind === 'time') return t;
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/), y, mo, d;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]]; else { m = s.match(/(\d{1,2})[.\/\s](\d{1,2})[.\/\s](\d{4}|\d{2})/); if (!m) return ''; [d, mo, y] = [+m[1], +m[2], +m[3]]; if (y < 100) y += 2000; }
  if (!okDate(y, mo, d)) return '';
  const day = `${y}-${P2(mo)}-${P2(d)}`; return kind === 'datetime-local' ? `${day}T${t || '00:00'}` : day;
}
const show = (iso, kind) => { if (!iso || kind === 'time') return iso || ''; const [d, t] = iso.split('T'); return d.split('-').reverse().join('.') + (t && kind === 'datetime-local' ? ' ' + t : ''); };

let openPop = null;
export function dateInput({ type: kind = 'date', value = '', min = '', max = '', onchange, class: cls = 'input', ...rest } = {}) {
  const el = h('input', { ...rest, class: `${cls} date-in${kind === 'time' ? ' time-in' : ''}`, type: 'text', inputmode: 'numeric', autocomplete: 'off', 'data-kind': kind, placeholder: kind === 'time' ? 'ss:dd' : kind === 'date' ? 'kk.oo.yyyy' : 'kk.oo.yyyy ss:dd', maxlength: 16 });
  const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const raw = v => native.set.call(el, v), read = () => native.get.call(el);
  Object.defineProperty(el, 'value', { get: () => toISO(read(), kind), set: v => raw(show(toISO(v, kind), kind)), configurable: true });
  el.min = min; el.max = max; el.value = value;
  const check = () => { const bad = read().trim() && !el.value; const out = !bad && el.value && ((el.min && el.value.slice(0, 10) < el.min.slice(0, 10)) || (el.max && el.value.slice(0, 10) > el.max.slice(0, 10))); el.setCustomValidity(bad ? 'Sana kk.oo.yyyy koʻrinishida yozilsin' : out ? 'Bu sanani tanlab boʻlmaydi' : ''); el.classList.toggle('bad', !!(bad || out)); return !bad && !out; };
  el.addEventListener('change', e => { if (!check()) return; const v = el.value; if (v) el.value = v; onchange?.(e); });
  if (kind === 'time') return el;
  el.setAttribute('aria-haspopup', 'dialog');
  const pick = () => { if (el.disabled || el.readOnly) return; calendar(el, kind, () => { check(); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); };
  el.addEventListener('click', pick);
  el.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); pick(); openPop?.focusDay(); } });
  return el;
}

function calendar(el, kind, done) {
  if (openPop?.el === el) return; openPop?.close();
  const today = tkDate(Date.now()); let sel = el.value.slice(0, 10), cur = sel || today, [y, m] = cur.split('-').map(Number), t = el.value.slice(11) || '18:00';
  const pop = h('div', { class: 'cal-pop', role: 'dialog', 'aria-label': 'Sana tanlash' });
  const off = d => (el.min && d < el.min.slice(0, 10)) || (el.max && d > el.max.slice(0, 10));
  const set = d => { el.value = kind === 'date' ? d : `${d}T${t}`; done(); if (kind === 'date') { close(); el.focus({ preventScroll: true }); } else { sel = d; draw(); } };
  const move = n => { m += n; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } draw(); };
  function draw(focus) {
    const first = `${y}-${P2(m)}-01`, lead = (new Date(dayBase(first) + 12 * 36e5).getUTCDay() + 6) % 7, len = new Date(Date.UTC(y, m, 0)).getUTCDate();
    clear(pop, h('div', { class: 'cal-pop-h' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Oldingi oy', onclick: () => move(-1) }, icon('left')), h('b', null, `${T.months[m - 1]} ${y}`), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Keyingi oy', onclick: () => move(1) }, icon('right'))),
      h('div', { class: 'cal-pop-g' }, ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'].map(x => h('span', null, x)), Array.from({ length: lead }, () => h('i')),
        Array.from({ length: len }, (_, i) => { const d = `${y}-${P2(m)}-${P2(i + 1)}`; return h('button', { type: 'button', 'data-d': d, disabled: off(d) || null, 'aria-pressed': d === sel ? 'true' : null, 'aria-current': d === today ? 'date' : null, tabindex: d === cur ? 0 : -1, onclick: () => set(d) }, i + 1); })),
      h('div', { class: 'cal-pop-f' }, off(today) ? null : h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { [y, m] = today.split('-').map(Number); set(today); } }, 'Bugun'),
        kind === 'date' ? null : [timeSel(), h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => { close(); el.focus({ preventScroll: true }); } }, 'Tayyor')]));
    if (focus) pop.querySelector(`[data-d="${cur}"]`)?.focus();
  }
  function timeSel() { const i = h('input', { class: 'input time-in', inputmode: 'numeric', maxlength: 5, 'aria-label': 'Vaqt', value: t, onchange: e => { const v = toISO(e.target.value, 'time'); e.target.value = v || t; if (v) { t = v; el.value = `${sel || today}T${t}`; sel ||= today; done(); } } }); return i; }
  pop.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); el.focus({ preventScroll: true }); return; }
    const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!k || !e.target.dataset.d) return; e.preventDefault();
    cur = tkDate(dayBase(e.target.dataset.d) + 12 * 36e5 + k * DAY); [y, m] = cur.split('-').map(Number); draw(true);
  });
  const outside = e => { if (!pop.contains(e.target) && e.target !== el) close(); }, place = () => { const r = el.getBoundingClientRect(), H = pop.offsetHeight, W = pop.offsetWidth, below = r.bottom + 4 + H < innerHeight || r.top < H; pop.style.left = Math.max(8, Math.min(r.left, innerWidth - W - 8)) + 'px'; pop.style.top = Math.max(8, below ? Math.min(r.bottom + 4, innerHeight - H - 8) : r.top - H - 4) + 'px'; };
  function close() { pop.remove(); removeEventListener('pointerdown', outside, true); removeEventListener('scroll', place, true); removeEventListener('resize', place); removeEventListener('hashchange', close); if (openPop?.el === el) openPop = null; }
  draw(); (el.closest('dialog') || document.body).append(pop); place();
  addEventListener('pointerdown', outside, true); addEventListener('scroll', place, true); addEventListener('resize', place); addEventListener('hashchange', close);
  openPop = { el, close, focusDay: () => (pop.querySelector(`[data-d="${cur}"]`) || pop.querySelector('[data-d]'))?.focus() };
}
