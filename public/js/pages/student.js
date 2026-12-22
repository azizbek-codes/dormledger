// Talaba sahifasi (#/student/<id>): tarbiyachi va sardor uchun hamma ma’lumot bir joyda. Tablar manzilda turadi (?t=pay), shuning uchun havola aynan oʻsha tabni ochadi.
import { h, clear, initials } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { empty, failed, menuBtn, setTitle, statRow } from '../core/ui.js';
import { accountOf, dutyDate } from '../data/model.js';
import { dateTime, dur, attPct } from '../core/fmt.js';
import { fmtDate, money, pillOf, tabsBar } from './kit.js';
import { hm, gateDays } from './gate.js';
import { monthCal, monthNav } from './calendar.js';
import { residentDlgs } from './resident-dlg.js';

const TABS = [['att', 'Davomat'], ['pay', 'Toʻlov'], ['req', 'Murojaatlar'], ['move', 'Kelib-ketish'], ['log', 'Tarix']];
const no = q => 'SD-' + String(q.no).padStart(6, '0');

export default function studentPage(ctx) {
  const { S, api, params, query } = ctx, id = params.id, D = residentDlgs(ctx), admin = S.user.role === 'admin';
  setTitle('Talaba');
  let tab = TABS.some(t => t[0] === query.t) ? query.t : 'att', month = '', c = null;
  const head = h('div'), bar = h('div'), body = h('div', { class: 'stack' });
  function load() {
    try { c = api.studentCard(id); } catch (e) { c = null; clear(bar); clear(body); return clear(head, h('div', { class: 'card' }, empty('Talaba topilmadi', 'Yozuv oʻchirilgan yoki boshqa qavatda.', h('a', { class: 'btn btn-ghost', href: admin ? '#/users' : '#/attendance' }, admin ? 'Talabalar roʻyxati' : 'Davomat')))); }
    setTitle(c.r.name); drawHead(); draw();
  }
  const acc = () => (c.fees?.total ? accountOf(c.fees, c.acc ? [c.acc] : [], c.pays, { rid: c.id, uid: c.r.uid }) : null);
  function drawHead() {
    const r = c.r, m = r.hemis || {}, a = acc(), items = D.menu({ ...r, id: c.id });
    clear(head, h('section', { class: 'card person-head' }, h('span', { class: 'avatar avatar-xl', 'aria-hidden': 'true' }, initials(r.name)),
      h('div', { class: 'grow' }, h('h1', null, r.name), h('p', { class: 'muted' }, [m.group, m.faculty, m.course && `${m.course}-kurs`].filter(Boolean).join(', ') || 'HEMIS ma’lumoti yoʻq'),
        h('div', { class: 'row' }, h('a', { href: '#/room/' + r.room }, `${r.room}-xona, ${r.floor}-qavat`), r.status !== 'active' ? pillOf('user', r.status) : c.gate ? pillOf('gate', c.gate.status) : null, r.face === false ? h('span', { class: 'pill pill-amber' }, 'Face ID kiritilmagan') : null, a ? pillOf('pay', a.color) : null)),
      h('div', { class: 'row' }, r.phone ? h('a', { class: 'btn btn-ghost nowrap', href: 'tel:' + r.phone.replace(/[^\d+]/g, '') }, r.phone) : null, items.length ? menuBtn(null, items, { label: 'Amallar', cls: 'icon-btn' }) : null)));
  }
  const V = {
    att() {
      const days = Object.fromEntries(c.att.map(x => [x.date, x])), all = Object.keys(days).sort(), today = dutyDate(api.now()); month ||= today.slice(0, 7);
      const inM = c.att.filter(x => x.date.startsWith(month)), n = k => inM.filter(x => x.s === k).length, tot = inM.length;
      return [statRow([['Mavjud', n('p'), { sub: `${tot} kechadan` }], ['Sababsiz yoʻq', n('a'), { tone: n('a') ? 'red' : null }], ['Uzrli', n('e')], ['Davomat', attPct({ p: n('p'), a: n('a'), e: n('e') })]]),
        h('section', { class: 'card card-b stack' }, monthNav(month, x => { month = x; draw(); }, { min: all[0]?.slice(0, 7), max: today.slice(0, 7) }), monthCal(month, d => days[d], { today })),
        list(inM.filter(x => x.s !== 'p' && x.note), x => [x.date.split('-').reverse().join('.'), x.note, pillOf('mark', x.s)])];
    },
    pay() {
      const a = acc(); if (!a) return [h('div', { class: 'card' }, empty('Toʻlov miqdori belgilanmagan', 'Toʻlov sozlamasi kiritilgach hisob shu yerda chiqadi.'))];
      const next = a.next && !a.overdue ? h('p', null, `Keyingi toʻlov: ${fmtDate(a.next.date)} gacha ${money(a.next.amount)}`) : a.overdue ? h('p', { class: 'danger-t' }, `Muddati oʻtgan: ${money(a.overdue)}`) : null;
      return [statRow([['Jami', money(a.due)], ['Toʻlangan', money(a.paid)], ['Qoldiq', money(a.remaining), { tone: a.overdue ? 'red' : null }]]), next, list([...c.pays].sort((x, y) => y.date - x.date), p => [fmtDate(p.date), `${money(p.amount)}${p.method ? ', ' + p.method : ''}`, pillOf('receipt', p.status)], 'Toʻlov yoʻq')];
    },
    req() { return [list(c.reqs, q => [q.open ? h('a', { href: '#/r/' + q.no }, no(q)) : no(q), h('span', null, q.title, h('span', { class: 'small muted' }, ` ${fmtDate(q.at)}`)), [q.late ? h('span', { class: 'tag tag-red' }, 'Muddati oʻtgan ') : null, pillOf('req', q.status)]], c.r.uid ? 'Murojaat yubormagan' : 'Saytda roʻyxatdan oʻtmagan')]; },
    move() {
      return [c.gate ? h('section', { class: 'card card-b row between' }, h('div', { class: 'row' }, pillOf('gate', c.gate.status), h('span', null, `Oxirgi kirish ${hm(c.gate.lastIn)}, oxirgi chiqish ${hm(c.gate.lastOut)}`))) : null,
        h('h2', null, 'Arizalar'), list(c.leaves, l => [`${fmtDate(l.from)} – ${fmtDate(l.to)}`, `${l.purpose || ''}${l.returnedAt ? `, qaytdi ${dateTime(l.returnedAt)}` : ''}`, pillOf('leave', l.returnedAt ? 'back' : l.status)], 'Ariza yozmagan'),
        c.events.length ? h('h2', null, 'Soʻnggi 48 soat') : null, c.events.length ? gateDays(c.events) : null];
    },
    log() {
      const E = [[c.r.addedAt, 'Joylashtirildi', c.r.addedByName], ...c.moves.map(m => [m.at, `Koʻchirildi: ${[m.from, m.to].filter(Boolean).join(' → ')}`, [m.note, m.byName].filter(Boolean).join(', ')]), ...c.leaves.flatMap(l => [l.from <= Date.now() && l.status === 'approved' ? [l.from, 'Ariza bilan ketdi', l.purpose] : null, l.returnedAt ? [l.returnedAt, 'Qaytdi', ''] : null]),
        ...c.pays.filter(p => p.status === 'confirmed').map(p => [p.date, `Toʻlov: ${money(p.amount)}`, p.method]), ...c.reqs.map(q => [q.at, `Murojaat ${no(q)}`, q.title]), ...c.achv.map(a => [a.date, `Yutuq: ${a.title}`, ''])].filter(Boolean).sort((a, b) => b[0] - a[0]);
      return [h('p', { class: 'muted' }, `TTJda ${dur(Date.now() - c.r.addedAt)} yashaydi. Ball: ${c.coins}. HEMIS ID: ${c.r.hemisId || '—'}. ${c.r.uid ? 'Saytda roʻyxatdan oʻtgan.' : 'Saytda roʻyxatdan oʻtmagan.'}`), list(E, e => [dateTime(e[0]), e[1], h('span', { class: 'small muted' }, e[2] || '')])];
    },
  };
  // Uch ustunli oddiy roʻyxat: [sana yoki raqam, mazmun, holat]
  const list = (l, f, none) => (l.length ? h('div', { class: 'card list' }, l.map(x => { const [a, b, d] = f(x); return h('div', { class: 'item rec' }, h('span', { class: 'rec-a' }, a), h('span', { class: 'rec-b' }, b), h('span', { class: 'rec-c' }, d)); })) : none ? h('div', { class: 'card' }, empty(none)) : null);
  function draw() {
    const cnt = { req: c.reqs.length, move: c.leaves.length };
    clear(bar, tabsBar(TABS.map(([k, l]) => [k, cnt[k] ? `${l} (${cnt[k]})` : l]), tab, k => { tab = k; history.replaceState(history.state, '', `#/student/${encodeURIComponent(id)}${k === 'att' ? '' : '?t=' + k}`); draw(); }));
    clear(body, V[tab]());
  }
  let t = 0; const stop = api.watchResidents({ status: null }, () => { clearTimeout(t); t = setTimeout(load, 20); }, e => clear(head, failed(e)));
  return { el: h('div', { class: 'stack' }, h('a', { class: 'back', href: admin ? '#/users' : '#/attendance' }, icon('left'), admin ? 'Talabalar' : 'Davomat'), head, bar, body), stop: () => { clearTimeout(t); stop?.(); } };
}
