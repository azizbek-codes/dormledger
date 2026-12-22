// Sana, vaqt va davomiylik formatlari (oʻzbekcha).
import { tkDate, hm, attRate } from '../data/model.js';
import T from '../i18n/uz.js';

// Hamma vaqt Toshkent boʻyicha (UTC+5)
export const time = hm;

// Sana ikki xil yoziladi, boshqasi yoʻq: jadvalda «21.12.2026, 08:44» (dateTime), matnda «21-dekabr, 08:44» (dateText; boshqa yil boʻlsa yili bilan)
export const date = ms => (ms ? tkDate(ms).split('-').reverse().join('.') : '—');
export const dateTime = ms => (ms ? `${date(ms)}, ${time(ms)}` : '—');
export function dateText(ms, now = Date.now()) { if (!ms) return '—'; const [y, m, d] = tkDate(ms).split('-'); return `${+d}-${T.months[m - 1]}${y === tkDate(now).slice(0, 4) ? '' : ` ${y}`}, ${time(ms)}`; }
// Son: minglik boʻshliq bilan (4 277), kasr vergul bilan (87,5)
export const num = (n, digits) => { if (n == null || n === '' || Number.isNaN(+n)) return '—'; const [a, b] = (digits == null ? String(Math.round(+n * 100) / 100) : (+n).toFixed(digits)).split('.'); return a.replace(/\B(?=(\d{3})+$)/g, '\u00a0').replace('-', '−') + (b ? ',' + b : ''); };
export const pct = (a, b, digits = 0) => (b ? num(a * 100 / b, digits) + '%' : '—');

// Davomat foizi hamma joyda bir xil yoziladi: 93,14%
export const attPct = m => { const v = attRate(m); return v == null ? '—' : num(v, 2) + '%'; };

// Muddat hamma joyda bitta koʻrinishda: 20 daqiqa / 5 soat / 8 kun 7 soat
export function dur(ms) {
  ms = Math.abs(ms);
  const m = Math.round(ms / 6e4), hrs = Math.floor(m / 60), d = Math.floor(hrs / 24);
  if (d >= 1) return `${d} kun${hrs % 24 ? ` ${hrs % 24} soat` : ''}`;
  if (hrs >= 1) return `${hrs} soat`;
  return `${Math.max(m, 1)} daqiqa`;
}

