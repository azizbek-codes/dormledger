// Yashovchilar jadvali: kim, qayerda, hozir qayerda, toʻlovi qanday. Qator bosilsa talabaning oʻz sahifasi ochiladi (#/student/<id>).
import { h, clear } from '../core/dom.js';
import { loading, empty, failed, toast, busy, filterBar, keepLast } from '../core/ui.js';
import { floorsOf, accountOf, normQ } from '../data/model.js';
import { GS, hm } from './gate.js';
import { dataTable, exportCSV, inp, keepF, pillOf, saveF, sel } from './kit.js';
import { PAY_ST } from './payments.js';
import { residentDlgs } from './resident-dlg.js';

export function residentsTab(ctx) {
  const { S, api } = ctx, D = residentDlgs(ctx), F = keepF('res', { q: '', floor: '', st: 'active', pay: '' });
  let list = null, pres = null, fees = null, pays = [], accs = [], timer = 0;
  const reqBox = h('div'), body = h('div', null, loading(8));
  const q = inp({ type: 'search', placeholder: 'Ism, xona, guruh yoki telefon', value: F.q, oninput: e => { F.q = e.target.value; draw(); } });
  const fl = sel([['', 'Barcha qavatlar'], ...floorsOf(S.pub).map(f => [f, `${f}-qavat`])], F.floor, { onchange: e => { F.floor = e.target.value; draw(); } });
  const st = sel([['active', 'Yashayotganlar'], ...Object.entries(GS).map(([k, v]) => ['g:' + k, v[0]]), ['left', 'Chiqib ketganlar'], ['archived', 'Arxiv']], F.st, { onchange: e => { F.st = e.target.value; draw(); } });
  const py = sel([['', 'Barcha holatlar'], ...Object.entries(PAY_ST)], F.pay, { onchange: e => { F.pay = e.target.value; draw(); } });
  const bar = filterBar({ search: q, fields: [['Qavat', fl], ['Holat', st], ['Toʻlov', py]], onClear: () => { Object.assign(F, { q: '', floor: '', st: 'active', pay: '' }); q.value = fl.value = py.value = ''; st.value = 'active'; draw(); } });
  // Bir xil HEMIS ID ikki marta uchrasa, yoki HEMIS ID siz yozuvda ism toʻliq mos kelsa
  const dupOf = l => { const by = {}, d = new Set(); for (const x of l) (by[x.hemisId || 'n:' + normQ(`${x.name} ${x.patronymic || ''}`)] ||= []).push(x); for (const g of Object.values(by)) if (g.length > 1) g.forEach(x => d.add(x)); return d; };
  const gate = x => pres?.map?.[x.id];
  function rows() {
    const gs = F.st.startsWith('g:') ? F.st.slice(2) : '', status = gs ? 'active' : F.st, s = normQ(F.q);
    const pm = {}; for (const p of pays) (pm[p.rid || 'u' + p.uid] ||= []).push(p); const am = Object.fromEntries(accs.map(a => [a.rid || a.id, a]));
    return list.filter(x => x.status === status && (!F.floor || x.floor === +F.floor) && (!gs || gate(x)?.status === gs) && (!s || normQ(`${x.name} ${x.patronymic || ''} ${x.room} ${x.phone || ''} ${x.hemis?.group || ''} ${x.hemisId || ''}`).includes(s)))
      .map(x => ({ x, pay: fees?.total ? accountOf(fees, am[x.id] ? [am[x.id]] : [], [...(pm[x.id] || []), ...(x.uid ? pm['u' + x.uid] || [] : [])], { rid: x.id, uid: x.uid }) : null })).filter(o => !F.pay || o.pay?.color === F.pay)
      .sort((a, b) => a.x.floor - b.x.floor || String(a.x.room).localeCompare(String(b.x.room), 'uz', { numeric: true }) || a.x.name.localeCompare(b.x.name));
  }
  const cols = dup => [{ h: '#', v: (o, i) => i, s: false, n: true, w: false }, { h: 'F.I.Sh.', t: true, v: o => [`${o.x.name}${o.x.patronymic ? ' ' + o.x.patronymic : ''}`, dup.has(o.x) ? h('span', { class: 'pill pill-amber' }, 'Takroriy?') : null], s: o => o.x.name },
    { h: 'Xona', v: o => o.x.room, s: o => +o.x.room || o.x.room }, { h: 'Guruh', v: o => o.x.hemis?.group || '—' },
    { h: 'Holat', v: o => o.x.status !== 'active' ? pillOf('user', o.x.status) : gate(o.x) ? pillOf('gate', gate(o.x).status) : '—', s: o => GS[gate(o.x)?.status]?.[0] || '' },
    fees?.total ? { h: 'Toʻlov', v: o => pillOf('pay', o.pay.color), s: o => o.pay.remaining } : null,
    { h: 'Oxirgi kirish', v: o => hm(gate(o.x)?.lastIn), s: o => gate(o.x)?.lastIn || 0, n: true }];
  function draw() {
    if (!list) return; saveF('res', F);
    const l = rows(), dup = dupOf(list.filter(x => x.status === 'active')); bar.set(l.length, !!(F.q || F.floor || F.pay || F.st !== 'active'));
    const req = list.filter(x => x.req && x.status === 'active');
    clear(reqBox, req.length ? h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, `Sardor soʻrovlari (${req.length})`)), h('div', { class: 'list' }, req.map(x => h('div', { class: 'item user-row' },
      h('div', null, h('b', null, x.name), h('div', { class: 'small muted' }, `${x.room}-xona. ${x.req.type === 'move' ? `${x.req.toRoom}-xonaga koʻchirish` : 'TTJdan chiqarish'}${x.req.note ? `: ${x.req.note}` : ''} (${x.req.byName})`)),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => D.answerReq(x, true)).then(() => toast('Bajarildi')).catch(() => {}) }, 'Tasdiqlash'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => D.answerReq(x, false)).then(() => toast('Rad etildi')).catch(() => {}) }, 'Rad etish')))))) : null);
    clear(body, l.length ? dataTable('res', cols(dup), l, draw, { href: o => '#/student/' + encodeURIComponent(o.x.id), menu: o => D.menu(o.x) }) : h('div', { class: 'card' }, list.length ? empty('Mos talaba topilmadi') : empty('Hali talaba yoʻq', 'HEMIS roʻyxati yuklanganda yoki siz qoʻshganingizda shu yerda chiqadi.')));
  }
  const live = keepLast(body, 'res'), soon = () => { clearTimeout(timer); timer = setTimeout(draw, 30); }, quiet = () => {};
  const stops = [() => stopRes?.(), api.watchPresence?.(p => { pres = p; soon(); }),
    api.gdoc('config', 'fees', d => { fees = d; soon(); }, quiet), api.gwatch('payments', [], l => { pays = l.filter(p => !fees?.year || p.year === fees.year); soon(); }, quiet), api.gwatch('feeAcc', [], l => { accs = l; soon(); }, quiet)];
  let stopRes = null; const load = () => { stopRes?.(); stopRes = api.watchResidents({ status: null }, l => { live.ok(); list = l; soon(); }, e => live.fail(e, load)); }; load();
  const csv = () => exportCSV('talabalar', ['F.I.Sh.', 'Xona', 'Qavat', 'Fakultet', 'Guruh', 'Telefon', 'HEMIS ID', 'Toʻlov'], rows().map(o => [o.x.name, o.x.room, o.x.floor, o.x.hemis?.faculty || '', o.x.hemis?.group || '', o.x.phone || '', o.x.hemisId || '', o.pay ? PAY_ST[o.pay.color] : '']));
  return { el: h('div', { class: 'stack' }, reqBox, bar.el, body), stop: () => { clearTimeout(timer); stops.forEach(f => f?.()); }, bulk: D.bulkDlg, csv };
}
