// Panel raqami ortidagi aniq yozuvlar: #/records?kind=a&ttj=3&date=2026-12-21. Filtrlar manzilda turadi, shuning uchun ortga qaytganda va yangilaganda saqlanadi.
import { h, clear } from '../core/dom.js';
import { empty, failed, setTitle, pageHead, toast, errMsg } from '../core/ui.js';
import { TTJS, ttjActive, ttjName, normQ } from '../data/model.js';
import { dur } from '../core/fmt.js';
import T from '../i18n/uz.js';
import { inp, sel, fmtDT, fmtDate, exportCSV, dataTable, pillOf } from './kit.js';
import { dayBase } from '../data/model.js';

export const KINDS = {
  cap: 'Oʻrinlar', residents: 'Yashovchilar', free: 'Boʻsh oʻrinlar', p: 'TTJda bor', e: 'Ruxsatli yoʻq', a: 'Sababsiz yoʻq', u: 'Belgilanmagan', open: 'Ochiq murojaatlar', late: 'Muddati oʻtgan murojaatlar', noface: 'Face ID kiritmaganlar',
};
const isAtt = k => ['p', 'e', 'a', 'u'].includes(k), isReq = k => k === 'open' || k === 'late', isRoom = k => k === 'cap' || k === 'free';
export const recHref = (kind, ttj = 0, date = '') => `#/records?kind=${kind}${ttj ? '&ttj=' + ttj : ''}${date ? '&date=' + date : ''}`;

export default function records({ S, api, query }) {
  // Murojaat TTJ ichida ochiladi: faqat TTJga kira oladigan rollarda qator bosiladi
  const open = ['super', 'uadmin'].includes(S.user.role) ? async x => { try { await api.enterTtj(x.ttj); location.hash = '#/r/' + parseInt(x.id.slice(3), 10); } catch (e) { toast(errMsg(e), 'bad'); } } : null;
  const F = { kind: KINDS[query.kind] ? query.kind : 'residents', ttj: +query.ttj || 0, date: query.date || '', floor: +query.floor || 0, q: query.q || '' };
  const head = h('div'), count = h('p', { class: 'counter-note', 'aria-live': 'polite' }), body = h('div'), bar = h('div', { class: 'filter-row' });
  const keep = () => { const p = new URLSearchParams(Object.entries(F).filter(([, v]) => v)); history.replaceState(history.state, '', '#/records?' + p); };
  let list = [];
  const cols = () => isReq(F.kind) ? [['Raqam', x => x.id], ['TTJ', x => x.ttjName], ['Joy', x => x.place], ['Toifa', x => x.cat], ['Holat', x => T.simple[x.status]], ['Yuborilgan', x => fmtDT(x.created)], ['Muddat', x => fmtDT(x.due)], ['Kechikish', x => (x.lateMs ? dur(x.lateMs) : '—')], ['Ijrochi', x => x.who || 'Biriktirilmagan']]
    : isRoom(F.kind) ? [['Xona', x => `${x.room}-xona`], ['TTJ', x => x.ttjName], ['Qavat', x => x.floor], ['Sigʻim', x => x.cap], ['Band', x => x.used], ['Boʻsh oʻrin', x => x.free]]
      : ['residents', 'noface'].includes(F.kind) ? [['Talaba', x => x.name], ['TTJ', x => x.ttjName], ['Qavat', x => x.floor], ['Xona', x => x.room], ['ID', x => x.id], ['Fakultet', x => x.faculty || '—'], ['Guruh', x => x.group || '—']]
        : [['Talaba', x => x.name], ['TTJ', x => x.ttjName], ['Qavat', x => x.floor], ['Xona', x => x.room], ['ID', x => x.id], ['Kecha', x => fmtDate(dayBase(x.date))], ['Nazorat vaqti', x => (x.at ? fmtDT(x.at) : '—')], ['Sabab yoki izoh', x => x.note || '—'], ['Qayd etgan', x => x.by || '—']];
  function load() {
    try { list = api.drill(F.ttj, F.kind, isAtt(F.kind) ? F.date : ''); } catch (e) { list = []; clear(count); return clear(body, failed(e, load)); }
    drawBar(); draw();
  }
  function drawBar() {
    const floors = [...new Set(list.map(x => x.floor))].filter(Boolean).sort((a, b) => a - b);
    if (F.floor && !floors.includes(F.floor)) F.floor = 0;
    const on = (k, num) => ({ onchange: e => { F[k] = num ? +e.target.value : e.target.value; load(); } });
    const lab = (l, c) => h('label', { class: 'field' }, h('span', { class: 'label' }, l), c);
    const focusQ = document.activeElement?.type === 'search';
    clear(bar, h('div', { class: 'field search-field' }, h('label', { for: 'rec-q' }, 'Qidirish'), inp({ id: 'rec-q', type: 'search', value: F.q, placeholder: isReq(F.kind) ? 'Raqam, toifa yoki ijrochi' : isRoom(F.kind) ? 'Xona raqami' : 'Ism yoki xona', oninput: e => { F.q = e.target.value; draw(); } })),
      lab('Koʻrsatkich', sel(Object.entries(KINDS), F.kind, on('kind'))),
      lab('TTJ', sel([[0, 'Barcha TTJlar'], ...TTJS.filter(ttjActive).map(n => [n, ttjName(n)])], F.ttj, on('ttj', true))),
      F.ttj && floors.length > 1 ? lab('Qavat', sel([[0, 'Barcha qavatlar'], ...floors.map(f => [f, `${f}-qavat`])], F.floor, { onchange: e => { F.floor = +e.target.value; draw(); } })) : null,
      isAtt(F.kind) ? lab('Davomat kechasi', sel([['', 'Oxirgi kecha'], ...api.drillDates(F.ttj).map(d => [d, fmtDate(dayBase(d))])], F.date, on('date'))) : null);
    if (focusQ) bar.querySelector('#rec-q')?.focus();
  }
  function draw() {
    keep();
    const q = normQ(F.q), l = list.filter(x => (!F.floor || x.floor === F.floor) && (!q || normQ(`${x.name || ''} ${x.room || ''} ${x.id || ''} ${x.cat || ''} ${x.who || ''}`).includes(q)));
    const place = F.ttj ? ttjName(F.ttj) : 'Barcha TTJlar', title = `${place}: ${KINDS[F.kind]}`;
    setTitle(KINDS[F.kind]);
    const beds = isRoom(F.kind) ? l.reduce((s, x) => s + (F.kind === 'free' ? x.free : x.cap), 0) : null;
    const C = cols();
    clear(head, pageHead(title, l.length ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => exportCSV(`${title}`.replace(/[^\p{L}\d]+/gu, '-'), C.map(c => c[0]), l.map(x => C.map(c => c[1](x)))) }, 'CSV yuklab olish') : null));
    const filtered = q || F.floor;
    count.textContent = (isRoom(F.kind) ? `${beds} ta ${F.kind === 'free' ? 'boʻsh oʻrin' : 'oʻrin'}, ${l.length} ta xona` : `${l.length} ta yozuv`) + (filtered ? ` (filtrsiz: ${isRoom(F.kind) ? list.reduce((s, x) => s + (F.kind === 'free' ? x.free : x.cap), 0) + ' ta oʻrin' : list.length + ' ta'})` : '');
    if (!l.length) return clear(body, h('div', { class: 'card' }, empty(filtered ? 'Mos yozuv topilmadi' : 'Yozuv yoʻq', filtered ? null : 'Shu koʻrsatkichga mos yozuv paydo boʻlganda shu yerda chiqadi.', filtered ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { F.q = ''; F.floor = 0; drawBar(); draw(); } }, 'Filtrni tozalash') : null)));
    const NUM = ['Qavat', 'Sigʻim', 'Band', 'Boʻsh oʻrin'], RAW = { Yuborilgan: x => x.created, Muddat: x => x.due, Kechikish: x => x.lateMs, 'Nazorat vaqti': x => x.at, Kecha: x => x.date };
    const rows = dataTable('rec-' + F.kind, C.map(([t, f], i) => ({ h: t, t: i === 0, n: NUM.includes(t), v: t === 'Holat' ? x => pillOf('req', x.status) : t === 'Kechikish' ? x => (x.lateMs ? h('span', { class: 'danger-t' }, f(x)) : '—') : f, s: RAW[t] || f })), l, draw, { onRow: isReq(F.kind) ? open : null });
    clear(body, rows);
  }
  load();
  return h('div', { class: 'stack' }, head, bar, count, body);
}
