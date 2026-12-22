// Sana, vaqt va davomiylik formatlari (oʻzbekcha).
import { tkDate, dayBase, hm, attRate } from '../data/model.js';

// Hamma vaqt Toshkent boʻyicha (UTC+5)
export const time = hm;

// Sana hamma joyda bir xil: 23.11.2026, vaqt bilan: 23.11.2026 08:44
export const date = ms => (ms ? tkDate(ms).split('-').reverse().join('.') : '—');
export const dateTime = ms => (ms ? `${date(ms)} ${time(ms)}` : '—');
// Son: minglik boʻshliq bilan (4 277), kasr vergul bilan (87,5)
export const num = (n, digits) => { if (n == null || n === '' || Number.isNaN(+n)) return '—'; const [a, b] = (digits == null ? String(Math.round(+n * 100) / 100) : (+n).toFixed(digits)).split('.'); return a.replace(/\B(?=(\d{3})+$)/g, '\u00a0').replace('-', '−') + (b ? ',' + b : ''); };
export const pct = (a, b, digits = 0) => (b ? num(a * 100 / b, digits) + '%' : '—');

// Davomat foizi hamma joyda bir xil yoziladi: 93,14%
export const attPct = m => { const v = attRate(m); return v == null ? '—' : num(v, 2) + '%'; };

export function ago(ms, now = Date.now()) {
  if (!ms) return '';
  const s = (now - ms) / 1000;
  if (s < 60) return 'hozirgina';
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  const today = dayBase(tkDate(now));
  if (ms >= today) return `bugun, ${time(ms)}`;
  if (ms >= today - 864e5) return `kecha, ${time(ms)}`;
  return dateTime(ms);
}

// Yagona format: 20 daqiqa / 5 soat (24 soatgacha) / 8 kun
export function dur(ms) {
  ms = Math.abs(ms);
  const m = Math.round(ms / 6e4), hrs = Math.floor(m / 60), d = Math.floor(hrs / 24);
  if (d >= 1) return `${d} kun`;
  if (hrs >= 1) return `${hrs} soat`;
  return `${Math.max(m, 1)} daqiqa`;
}

