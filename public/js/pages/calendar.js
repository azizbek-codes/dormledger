// Oylik davomat kalendari: talabaning oʻz sahifasi ham, tarbiyachi koʻradigan talaba sahifasi ham shundan foydalanadi.
import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { HOLAT } from '../data/holat.js';
import T from '../i18n/uz.js';

export const monthName = m => { const [y, k] = m.split('-').map(Number), t = T.months[k - 1]; return `${t[0].toUpperCase()}${t.slice(1)} ${y}`; };
export const shiftMonth = (m, n) => { const [y, k] = m.split('-').map(Number), d = new Date(Date.UTC(y, k - 1 + n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
export const monthNav = (month, set, { min = '', max = '' } = {}) => h('div', { class: 'row month-nav' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Oldingi oy', disabled: (min && month <= min) || null, onclick: () => set(shiftMonth(month, -1)) }, icon('left')),
  h('b', null, monthName(month)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Keyingi oy', disabled: (max && month >= max) || null, onclick: () => set(shiftMonth(month, 1)) }, icon('right')));
// get(date) → { s: 'p'|'a'|'e', note } yoki undefined; today dan keyingi kunlar xira
export function monthCal(month, get, { today, onPick } = {}) {
  const [y, m] = month.split('-').map(Number), lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() || 7) - 1, n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return h('div', null, h('div', { class: 'cal' }, ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'].map(d => h('div', { class: 'cal-h' }, d)), Array.from({ length: lead }, () => h('div')),
    Array.from({ length: n }, (_, i) => { const date = `${month}-${String(i + 1).padStart(2, '0')}`, x = get(date), future = date > today, s = x?.s || 'u';
      return h('button', { type: 'button', class: `cal-d cal-${future ? 'f' : s}`, disabled: future || !onPick || null, title: x?.note || null, 'aria-label': `${i + 1}: ${future ? 'hali kelmagan' : T.att[s]}${x?.note ? ', ' + x.note : ''}`, onclick: () => onPick(date, x) }, h('span', null, i + 1), !future && x && s !== 'p' ? h('small', null, s === 'a' ? 'Yoʻq' : 'Uzrli') : null); })),
    h('div', { class: 'cal-legend small' }, ['p', 'a', 'e', 'u'].map(k => h('span', { class: 'cal-' + k }, HOLAT.mark[k][0]))));
}
