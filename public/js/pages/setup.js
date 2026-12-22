// Ishga tushirish: bosh sahifadagi roʻyxat (hammasi tugaguncha turadi) va «Ulanishlar» sahifasi (HEMIS, turniket, Face ID).
// Holatlar api.setupState() dan: haqiqiy ma’lumotdan sanaladi. Tekshirib boʻlmasa — «Tekshirilmagan».
import { h, clear } from '../core/dom.js';
import { busy, errMsg, setTitle, pageHead, failed } from '../core/ui.js';
import { fmtDT, pill, num } from './kit.js';
import { recHref } from './records.js';

const state = api => { try { return api.setupState?.() || null; } catch { return null; } };
const part = (x, unit) => (!x ? ['Tekshirilmagan', 'gray'] : x.all && x.done === x.all ? ['Bajarildi', 'green', `${x.done} / ${x.all} ${unit}`] : [x.done ? 'Qisman' : 'Kiritilmagan', x.done ? 'amber' : 'gray', `${x.done} / ${x.all} ${unit}`]);
const link = (x, yes = 'Ulandi') => (!x ? ['Tekshirilmagan', 'gray'] : x.ok ? [yes, 'green'] : ['Ulanmagan', 'gray']);
const lastLoad = H => (H?.at ? `oxirgi yuklash: ${fmtDT(H.at)}` : 'hali yuklanmagan');
const stepsOf = s => [
  ['HEMIS', '#/ulanish', ...link(s?.hemis), lastLoad(s?.hemis)], ['TTJ va xonalar', '#/ttjs', ...part(s?.rooms, 'TTJ')],
  ['Xodimlar', '#/people', ...part(s?.staff, 'TTJ')], ['Turniket', '#/ulanish', ...link(s?.gate), s?.gate?.sample && !s.gate.ok ? 'hozir namuna ishlayapti' : ''],
].map(([name, href, text, color, ...sub]) => ({ name, href, text, color, sub: sub.filter(Boolean).at(-1) || '' }));

// { el, first } — first: xona yoki xodim hali kiritilmagan, roʻyxat sahifa tepasida turadi
export function setupCard(api) {
  const s = state(api), l = stepsOf(s), done = l.filter(x => x.color === 'green').length; if (done === l.length) return { el: null, first: false };
  return { first: !s || s.rooms.done < s.rooms.all || s.staff.done < s.staff.all,
    el: h('section', { class: 'card setup' }, h('div', { class: 'card-h' }, h('h2', null, 'Ishga tushirish'), h('span', { class: 'small muted' }, `${done} / ${l.length} bajarildi`)),
      h('ol', { class: 'setup-list' }, l.map(x => h('li', null, h('a', { href: x.href }, h('b', null, x.name), pill(x.text, x.color), h('span', { class: 'small muted' }, x.sub)))))) };
}

export default function setupPage({ api }) {
  setTitle('Ulanishlar');
  const body = h('div', { class: 'stack' }), msg = h('p', { class: 'danger-t', role: 'alert', hidden: true });
  function draw() {
    const s = state(api); if (!s) return clear(body, failed({ code: 'unavailable' }, draw));
    const F = s.face, T = F.reduce((a, x) => ({ all: a.all + x.all, done: a.done + x.done, no: a.no + x.no, none: a.none + x.none }), { all: 0, done: 0, no: 0, none: 0 });
    const kv = l => h('dl', { class: 'kv' }, l.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])), have = x => (x.all && x.none === x.all ? 'Ma’lumot kelmagan' : `${num(x.done)} / ${num(x.all)}`);
    const again = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Qayta urinish');
    // Javob boʻlmasa ekrandagi oxirgi ma’lumot oʻzgarmaydi, faqat sababi va vaqti chiqadi
    again.onclick = () => busy(again, async () => { try { await api.hemisPull(); msg.hidden = true; draw(); } catch (e) { msg.hidden = false; msg.textContent = `${errMsg(e)} ${s.hemis.at ? `Ekrandagi ma’lumot ${fmtDT(s.hemis.at)} da yuklangan.` : 'Oldin yuklangan ma’lumot yoʻq.'}`; } });
    clear(body, h('div', { class: 'grid-halves even' },
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'HEMIS'), again), h('div', { class: 'card-b stack' }, kv([['Holati', pill(...link(s.hemis))], ['Oxirgi yuklash', s.hemis.at ? fmtDT(s.hemis.at) : 'Hali yuklanmagan'], ['Yuklangan talabalar', s.hemis.at ? num(s.hemis.n) : '—']]), msg)),
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Turniket')), h('div', { class: 'card-b' }, kv([['Holati', pill(...link(s.gate))], ['Hodisalar', s.gate.sample ? 'Namuna, haqiqiy qurilmadan emas' : 'Kelmayapti'], ['Face ID kiritganlar', have(T)]])))),
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Face ID, TTJlar boʻyicha')), h('div', { class: 'tbl-wrap', tabindex: 0 }, h('table', { class: 'tbl num-table' },
        h('thead', null, h('tr', null, ['TTJ', 'Talabalar', 'Kiritgan', 'Kiritmagan'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', null, F.map(x => h('tr', null, h('td', null, x.name), h('td', null, num(x.all)), h('td', null, x.all && x.none === x.all ? '—' : num(x.done)), h('td', null, x.no ? h('a', { class: 'num-link', href: recHref('noface', x.ttj) }, num(x.no)) : x.all && x.none === x.all ? '—' : '0')))),
        h('tfoot', null, h('tr', null, h('td', null, 'Jami'), h('td', null, num(T.all)), h('td', null, num(T.done)), h('td', null, T.no ? h('a', { class: 'num-link', href: recHref('noface') }, num(T.no)) : '0')))))));
  }
  draw();
  return { el: h('div', { class: 'stack' }, pageHead('Ulanishlar'), body) };
}
