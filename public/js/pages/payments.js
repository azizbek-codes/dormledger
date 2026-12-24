// Toʻlovlar nazorati: bepul elektron hisob. Bank, Click, Payme ulanmagan: toʻlov yotoqxona rekvizitlari boʻyicha talaba tomonidan amalga oshiriladi,
// kvitansiya tarbiyachi tomonidan tekshirilgandan keyingina toʻlov deb hisoblanadi. Bu universitetning rasmiy moliyaviy hisobidan mustaqil yordamchi hisob.
import { h, clear } from '../core/dom.js';
import { binBtn } from './bin.js';
import { payChart } from './chart.js';
import { names, holat } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, note, setTitle, modal, errMsg, pageHead, statRow, filterBar, taskDone } from '../core/ui.js';
import { setQuery } from '../core/router.js';
import { compress } from '../core/image.js';
import { floorsOf, calcAccount, FEE_DEFAULT, accountOf, normQ } from '../data/model.js';
import { tabsBar, inp, sel, area, pill, fmtDate, money, ymd, pickFile, readDataURL, exportCSV, exportXLS, table, track, keepF, saveF, parseLocal, pillOf, dataTable, num } from './kit.js';

export const PAY_ST = names('pay');
export { calcAccount, FEE_DEFAULT };

export default function payments(ctx) {
  setTitle('Toʻlovlar');
  return ctx.S.user.role === 'admin' ? adminView(ctx) : studentView(ctx);
}

// ---------------- Talaba ----------------
function studentView({ S, api }) {
  const u = S.user, box = h('div', { class: 'stack' }, loading(3));
  let fees = null, acc = null, pays = [];
  const stops = [
    api.gdoc('config', 'fees', d => { fees = d; draw(); }, () => {}),
    api.gwatch('feeAcc', [['uid', '==', u.uid]], l => { acc = l[0] || null; draw(); }, () => {}),
    api.gwatch('payments', [['uid', '==', u.uid]], l => { pays = l.sort((a, b) => b.date - a.date); draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e)))),
  ];
  function draw() {
    if (!fees || !fees.total) return clear(box, h('div', { class: 'card' }, empty('Toʻlov hali belgilanmagan', 'Tarbiyachi toʻlov miqdori va muddatini kiritgach, hisobingiz shu yerda chiqadi.')));
    const c = accountOf(fees, acc ? [acc] : [], pays, { rid: u.residentId, uid: u.uid });
    let left = c.paid; const sched = (fees.dues || []).slice().sort((x, y) => x.date - y.date).map(d => { const got = Math.min(left, d.amount); left -= got; return { ...d, got }; }), now = Date.now(), pend = pays.filter(p => p.status === 'pending');
    const lead = c.overdue ? ['Muddati oʻtgan toʻlov', c.overdue, 'red', c.next && `muddat: ${fmtDate(c.next.date)}`] : c.next ? ['Keyingi toʻlov', c.next.amount, null, `${fmtDate(c.next.date)} gacha`] : ['Toʻlov toʻliq qilingan', c.paid, 'green', ''];
    clear(box, h('section', { class: 'card card-b lead' }, h('div', { class: 'grow' }, h('div', { class: 'muted' }, lead[0]), h('b', { class: 'lead-n' + (lead[2] === 'red' ? ' danger-t' : '') }, money(lead[1])), h('div', { class: 'small muted' }, lead[3])), c.remaining > 0 ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => receiptDlg(c) }, 'Kvitansiya yuklash') : null),
      pend.length ? h('p', { class: 'hint-line' }, `Kvitansiya tekshirilmoqda: ${pend.map(p => `${money(p.amount)}, ${fmtDate(p.date)}`).join('; ')}`) : null,
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, `Toʻlov jadvali, ${fees.year || ''}`), h('span', { class: 'updated' }, `${money(c.paid)} / ${money(c.due)}`)), h('div', { class: 'list' }, sched.map(d => h('div', { class: 'item rec' }, h('span', { class: 'rec-a' }, `${fmtDate(d.date)} gacha`), h('span', { class: 'rec-b' }, money(d.amount), d.got && d.got < d.amount ? h('span', { class: 'small muted' }, `, toʻlangani ${money(d.got)}`) : null), h('span', { class: 'rec-c' }, d.got >= d.amount ? pill('Toʻlangan', 'green') : d.date < now && c.overdue ? pill('Muddati oʻtgan', 'red') : pill('Kutilmoqda', 'gray'))))), c.discount ? h('p', { class: 'table-caption' }, `Imtiyoz: ${money(c.discount)}${acc?.discountNote ? ', ' + acc.discountNote : ''}`) : null),
      fees.requisites ? h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Rekvizitlar'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => navigator.clipboard?.writeText(fees.requisites).then(() => toast('Nusxa olindi')).catch(() => toast('Nusxa olinmadi', 'bad')) }, 'Nusxa olish')), h('div', { class: 'card-b wrap-t' }, fees.requisites)) : null,
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Toʻlovlar tarixi')), pays.length ? h('div', { class: 'list' }, pays.map(p => h('div', { class: 'item rec' }, h('span', { class: 'rec-a' }, fmtDate(p.date)), h('span', { class: 'rec-b' }, money(p.amount), p.status === 'rejected' && p.rejectReason ? h('div', { class: 'small danger-t' }, p.rejectReason) : null), h('span', { class: 'rec-c' }, pillOf('receipt', p.status))))) : h('div', null, empty('Hali toʻlov yoʻq', 'Tasdiqlangan kvitansiya shu yerda chiqadi.'))));
  }
  function receiptDlg(c) {
    const amt = inp({ type: 'number', min: 1, value: c.remaining || '' }), dt = inp({ type: 'date', value: ymd(Date.now()) }), nt = area({ maxlength: 200, placeholder: 'Izoh (ixtiyoriy)' });
    let file = '', fname = '';
    const pb = h('button', { class: 'btn btn-ghost', type: 'button' }, icon('image'), 'Rasm yoki PDF tanlash'), info = h('span', { class: 'small muted' }, 'Kvitansiya majburiy');
    pb.onclick = () => pickFile('image/*,application/pdf', async f => {
      try { if (f.type === 'application/pdf') { if (f.size > 180000) return toast('PDF 180 KB dan kichik boʻlsin yoki rasm yuboring.', 'bad'); file = await readDataURL(f); } else file = await compress(f, { side: 1000, limit: 230000 }); fname = f.name; info.textContent = fname; }
      catch (e) { toast(e.message || errMsg(e), 'bad'); }
    });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yuborish');
    const m = modal({ title: 'Kvitansiya yuklash', body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Summa (soʻm)', amt), field('Toʻlov sanasi', dt)), field('Izoh', nt), h('div', { class: 'row' }, pb, info)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      if (!(+amt.value > 0)) return toast('Summani kiriting.', 'bad'); if (!file) return toast('Kvitansiya rasmini yoki PDF ni biriktiring.', 'bad');
      await api.gadd('payments', { uid: u.uid, rid: u.residentId || '', name: u.name, floor: u.floor, room: u.room, amount: Math.round(+amt.value), date: (parseLocal(dt.value) || Date.now()), year: fees.year || '', note: nt.value.trim(), receipt: file, receiptName: fname, status: 'pending', createdAt: api.NOW });
      const ids = (S.staff?.admins || []); if (ids.length) await api.notify(ids.map(to => ({ to, text: `${u.name} kvitansiya yukladi (${money(+amt.value)})`, cat: 'payment', link: '#/payments' }))).catch(() => {});
      m.close(); toast('Kvitansiya tarbiyachiga yuborildi');
    });
  }
  return { el: h('div', { class: 'narrow stack one-scroll' }, pageHead('Toʻlovlar'), box), stop: () => stops.forEach(s => s?.()) };
}

// ---------------- Tarbiyachi ----------------
function adminView({ S, api, query = {} }) {
  let task = query.v === '1';
  let tab = ['sum', 'rec', 'cfg', 'exp'].includes(query?.tab) ? query.tab : 'sum', fees = null, accs = {}, pays = [], residents = [], F = query.st || query.floor ? { q: '', st: query.st || '', floor: query.floor || '' } : keepF('pay', { q: '', st: '', floor: '' });
  // Tanlov manzilda va xotirada: yangilanganda ham saqlanadi
  const keep = () => { task = false; saveF('pay', F); setQuery('/payments', { tab: tab === 'sum' ? '' : tab, st: tab === 'sum' && F.st, floor: tab === 'sum' && F.floor }); };
  const clearAll = () => { Object.assign(F, { q: '', floor: '', st: '' }); keep(); draw(); };
  const accOf = r => accountOf(fees, accs[r.id] ? [accs[r.id]] : [], pays, { rid: r.id, uid: r.uid });
  const box = h('div', null, loading(3)), bar = h('div');
  const stops = [
    api.gdoc('config', 'fees', d => { fees = d; subscribePays(); draw(); }, () => {}),
    api.gwatch('feeAcc', [], l => { accs = Object.fromEntries(l.map(a => [a.rid || a.id, a])); draw(); }, () => {}),
    api.watchResidents({ status: 'active' }, l => { residents = l; draw(); }, () => {}),
  ];
  let payStop = null;
  function subscribePays() {
    payStop?.(); const y = fees?.year || '';
    payStop = api.gwatch('payments', y ? [['year', '==', y]] : [], l => { pays = l; draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))));
  }
  const byRid = () => { const m = {}; for (const p of pays) (m[p.rid || 'u_' + p.uid] ||= []).push(p); return m; };
  const rows = () => {
    const pm = byRid();
    return residents.map(r => { const c = accOf(r); return { r, c }; })
      .filter(({ r, c }) => (!F.floor || r.floor === +F.floor) && (!F.st || c.color === F.st) && (!F.q || normQ(`${r.name} ${r.room}`).includes(normQ(F.q)))).sort((a, b) => (b.c.overdue || 0) - (a.c.overdue || 0) || b.c.remaining - a.c.remaining);
  };
  function drawBar() {
    clear(bar, tabsBar([['sum', 'Talabalar'], ['rec', `Kvitansiyalar (${pays.filter(p => p.status === 'pending').length})`], ['cfg', 'Sozlama'], ['exp', 'Hisobot']], tab, k => { tab = k; keep(); draw(); }));
  }
  function draw() {
    drawBar();
    if (!fees || !fees.total) return clear(box, null, tab === 'cfg' ? cfgView() : h('div', { class: 'card' }, empty('Toʻlov miqdori belgilanmagan', 'Miqdor va muddat kiritilgach, talabalar hisobi shu yerda chiqadi.', h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { tab = 'cfg'; draw(); } }, 'Toʻlovni sozlash'))));
    clear(box, tab === 'sum' ? sumView() : tab === 'rec' ? recView() : tab === 'cfg' ? cfgView() : expView());
  }
  function sumView() {
    const R = rows(), all = residents.map(accOf);
    const bar = filterBar({ search: inp({ type: 'search', placeholder: 'Ism yoki xona', value: F.q, oninput: e => { F.q = e.target.value; keep(); const l = rows(); bar.set(l.length, !!(F.q || F.floor || F.st), PAY_ST[F.st]); clear(listBox, list(l)); } }), onClear: clearAll,
      fields: [['Qavat', sel([['', 'Barcha qavatlar'], ...floorsOf(S.pub).map(f => [f, `${f}-qavat`])], F.floor, { onchange: e => { F.floor = e.target.value; keep(); draw(); } })], ['Toʻlov holati', sel([['', 'Barcha holatlar'], ...Object.entries(PAY_ST)], F.st, { onchange: e => { F.st = e.target.value; keep(); draw(); } })]] });
    bar.set(R.length, !!(F.q || F.floor || F.st), PAY_ST[F.st]);
    const T = all.reduce((s, c) => ({ due: s.due + c.due, paid: s.paid + c.paid }), { due: 0, paid: 0 });
    return h('div', { class: 'stack' }, statRow([['Jami toʻlanishi kerak', money(T.due)], ['Toʻlangan', money(T.paid)], ['Qoldiq', money(Math.max(0, T.due - T.paid))], ['Muddati oʻtgan talaba', all.filter(c => c.color === 'red').length, { tone: 'red', on: F.st === 'red', onclick: () => { F.st = F.st === 'red' ? '' : 'red'; keep(); draw(); } }]]),
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Toʻlov tushumi, oylar boʻyicha')), h('div', { class: 'card-b' }, payChart(pays, { H: 150 }))),
      bar.el,
      listBox = h('div'), (clear(listBox, list(R)), h('span')));
  }
  let listBox = h('div');
  function list(R) {
    if (!R.length) return h('div', { class: 'card' }, task && residents.length ? taskDone(clearAll) : residents.length ? empty('Talaba topilmadi') : empty('Hali talaba yoʻq', 'Talaba joylashtirilgach, toʻlov hisobi shu yerda chiqadi.'));
    const so = n => num(Math.round(n));
    return dataTable('pay', [{ h: 'F.I.Sh.', t: true, v: o => o.r.name }, { h: 'Xona', v: o => o.r.room, s: o => +o.r.room || o.r.room }, { h: 'Toʻlangan, soʻm', n: true, v: o => so(o.c.paid), s: o => o.c.paid }, { h: 'Qoldiq, soʻm', n: true, v: o => so(o.c.remaining), s: o => o.c.remaining }, { h: 'Muddati oʻtgan, soʻm', n: true, v: o => (o.c.overdue ? h('span', { class: 'danger-t' }, so(o.c.overdue)) : '—'), s: o => o.c.overdue || 0 }, { h: 'Holat', v: o => pillOf('pay', o.c.color), s: o => PAY_ST[o.c.color] }],
      R, () => clear(listBox, list(rows())), { onRow: o => studentDlg(o.r), menu: o => [['Toʻlov qoʻshish', () => addPay(o.r)], ['Imtiyoz yoki chegirma', () => discDlg(o.r)], ['Talaba sahifasi', '#/student/' + encodeURIComponent(o.r.id) + '?t=pay']] });
  }
  function studentDlg(r) {
    const mine = pays.filter(p => p.rid === r.id || (r.uid && p.uid === r.uid)).sort((a, b) => b.date - a.date), acc = accs[r.id], c = accOf(r);
    const m = modal({ title: `${r.name}, ${r.room}-xona`, wide: true, body: h('div', { class: 'stack' },
      statRow([['Jami', money(c.due)], ['Toʻlangan', money(c.paid)], ['Qolgan', money(c.remaining)]]), h('div', null, pillOf('pay', c.color), c.next ? h('span', { class: 'small muted' }, `  keyingi: ${fmtDate(c.next.date)}`) : null),
      c.discount ? h('div', { class: 'small' }, `Imtiyoz: ${money(c.discount)} ${acc?.discountNote || ''}`) : null,
      h('h3', null, 'Tarix'), mine.length ? h('ul', { class: 'plain' }, mine.map(p => h('li', { class: 'row between' }, `${fmtDate(p.date)}, ${money(p.amount)}, ${holat('receipt', p.status)[0].toLowerCase()}${p.note ? ', ' + p.note : ''}`,
        p.receipt ? h('button', { class: 'btn btn-link btn-sm', type: 'button', onclick: () => showReceipt(p) }, 'Kvitansiya') : null, binBtn(S, api, 'payment', p.id, `${p.name}, ${money(p.amount)}`, () => m.close())))) : h('p', { class: 'muted' }, 'Yoʻq'),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => { m.close(); addPay(r); } }, icon('plus'), 'Toʻlov qoʻshish'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { m.close(); discDlg(r); } }, 'Imtiyoz / chegirma'))),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] });
  }
  function showReceipt(p) {
    const body = p.receipt.startsWith('data:image') ? h('img', { class: 'doc-img', src: p.receipt, alt: 'Kvitansiya' }) : h('a', { class: 'btn btn-primary', href: p.receipt, download: p.receiptName || 'kvitansiya.pdf' }, icon('download'), 'PDF ni yuklab olish');
    const m = modal({ title: 'Kvitansiya', body, actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] });
  }
  function addPay(r) {
    const amt = inp({ type: 'number', min: 1 }), dt = inp({ type: 'date', value: ymd(Date.now()) }), meth = sel([['Naqd', 'Naqd'], ['Bank oʻtkazmasi', 'Bank oʻtkazmasi'], ['Karta', 'Karta']], 'Naqd'), nt = inp({ maxlength: 120, placeholder: 'Izoh' });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qayd etish');
    const m = modal({ title: `${r.name}: toʻlov`, body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Summa (soʻm)', amt), field('Sana', dt)), field('Usul', meth), field('Izoh', nt)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      if (!(+amt.value > 0)) return toast('Summani kiriting.', 'bad');
      await api.gadd('payments', { uid: r.uid || '', rid: r.id, name: r.name, floor: r.floor, room: r.room, amount: Math.round(+amt.value), date: parseLocal(dt.value), year: fees.year || '', method: meth.value, note: nt.value.trim(), receipt: '', status: 'confirmed', confirmedAt: api.NOW, by: S.user.uid, createdAt: api.NOW });
      if (r.uid) await api.notify([{ to: r.uid, text: `Toʻlovingiz qayd etildi: ${money(+amt.value)}`, cat: 'payment', link: '#/payments' }]).catch(() => {});
      m.close(); toast('Toʻlov qayd etildi');
    });
  }
  function discDlg(r) {
    const acc = accs[r.id] || {}, d = inp({ type: 'number', min: 0, value: acc.discount || 0 }), nt = inp({ value: acc.discountNote || '', maxlength: 120, placeholder: 'Sababi (masalan: ijtimoiy imtiyoz)' }), tt = inp({ type: 'number', min: 0, value: acc.total ?? '', placeholder: `Standart: ${fees.total}` });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: `${r.name}: imtiyoz`, body: h('div', { class: 'form' }, field('Chegirma summasi (soʻm)', d), field('Sababi', nt), field('Alohida toʻlov miqdori (ixtiyoriy)', tt, 'Boʻsh qoldirilsa, umumiy miqdor ishlatiladi.')), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      const next = { rid: r.id, uid: r.uid || '', name: r.name, floor: r.floor, room: r.room, discount: Math.max(0, +d.value || 0), discountNote: nt.value.trim(), total: tt.value === '' ? '' : +tt.value, updatedAt: api.NOW };
      await api.gset('feeAcc', r.id, next);
      await track(api, S, { area: 'Toʻlovlar', label: `${r.name}: imtiyoz`, path: 'feeAcc', id: r.id, before: { discount: acc.discount || 0, discountNote: acc.discountNote || '', total: acc.total ?? '' }, after: { discount: next.discount, discountNote: next.discountNote, total: next.total } });
      m.close(); toast('Saqlandi');
    });
  }
  function recView() {
    const pend = pays.filter(p => p.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
    return pend.length ? h('div', { class: 'stack' }, pend.map(p => h('section', { class: 'card card-b stack' },
      h('div', { class: 'row between' }, h('b', null, `${p.name}, ${p.room}-xona`), h('b', null, money(p.amount))), h('div', { class: 'small muted' }, `${fmtDate(p.date)}${p.note ? ', ' + p.note : ''}`),
      p.receipt?.startsWith('data:image') ? h('img', { class: 'doc-img', src: p.receipt, alt: 'Kvitansiya', onclick: () => showReceipt(p) }) : p.receipt ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => showReceipt(p) }, icon('file'), 'PDF kvitansiya') : null,
      h('div', { class: 'row' }, h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => decide(p, true)).then(() => toast('Tasdiqlandi')) }, icon('check'), 'Tasdiqlash'), h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => reject(p) }, 'Rad etish'), binBtn(S, api, 'payment', p.id, `${p.name}, ${money(p.amount)}`))))) : h('div', { class: 'card' }, task ? taskDone(() => { tab = 'sum'; clearAll(); }) : empty('Tekshiriladigan kvitansiya yoʻq', 'Talaba kvitansiya yuklaganda shu yerda chiqadi.'));
  }
  async function decide(p, ok, why = '') {
    await api.gupdate('payments', p.id, ok ? { status: 'confirmed', confirmedAt: api.NOW, by: S.user.uid } : { status: 'rejected', rejectReason: why, by: S.user.uid });
    if (p.uid) await api.notify([{ to: p.uid, text: ok ? `Toʻlovingiz tasdiqlandi: ${money(p.amount)}` : `Kvitansiya rad etildi: ${why}`, cat: 'payment', link: '#/payments', imp: !ok }]).catch(() => {});
  }
  function reject(p) {
    const t = area({ maxlength: 200, placeholder: 'Sabab (majburiy)' }), b = h('button', { class: 'btn btn-danger', type: 'button' }, 'Rad etish');
    const m = modal({ title: 'Kvitansiyani rad etish', body: h('div', { class: 'form' }, field('Sabab', t)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { if (t.value.trim().length < 3) return toast('Sababni yozing.', 'bad'); await decide(p, false, t.value.trim()); m.close(); toast('Rad etildi'); });
  }
  function cfgView() {
    const f = { ...FEE_DEFAULT, ...(fees || {}) };
    const year = inp({ value: f.year, placeholder: '2026-2027' }), total = inp({ type: 'number', min: 0, value: f.total || '' }), req = area({ rows: 5, value: f.requisites, placeholder: 'Bank, hisob raqami, qabul qiluvchi, toʻlov maqsadi...' }), nt = area({ value: f.note, placeholder: 'Talabalarga izoh (ixtiyoriy)' });
    let dues = (f.dues || []).map(d => ({ ...d }));
    const dl = h('div', { class: 'stack' });
    const drawDues = () => clear(dl, dues.map((d, i) => h('div', { class: 'row' }, inp({ type: 'date', value: ymd(d.date), onchange: e => { d.date = parseLocal(e.target.value); } }), inp({ type: 'number', min: 0, value: d.amount, placeholder: 'summa', onchange: e => { d.amount = +e.target.value; } }),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { dues.splice(i, 1); drawDues(); } }, icon('x')))));
    drawDues();
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    b.onclick = () => busy(b, async () => {
      const t = +total.value || 0, sum = dues.reduce((s, d) => s + (+d.amount || 0), 0);
      if (!year.value.trim()) return toast('Akademik yilni yozing.', 'bad'); if (t <= 0) return toast('Toʻlov miqdorini kiriting.', 'bad');
      if (dues.length && Math.abs(sum - t) > 1) return toast(`Muddatli toʻlovlar yigʻindisi (${money(sum)}) umumiy miqdorga (${money(t)}) teng boʻlsin.`, 'bad');
      const next = { year: year.value.trim(), total: t, dues: dues.filter(d => d.date).sort((a, b) => a.date - b.date), requisites: req.value.trim(), note: nt.value.trim() };
      await track(api, S, { area: 'Toʻlovlar', label: 'Toʻlov sozlamasi oʻzgartirildi', path: 'config', id: 'fees', before: f, after: next });
      await api.gset('config', 'fees', next); toast('Saqlandi');
    });
    return h('section', { class: 'card card-b form narrow' }, h('div', { class: 'form-2' }, field('Akademik yil', year), field('Yillik toʻlov (soʻm)', total)),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Muddatli toʻlovlar (oylik yoki semestrlik)'), dl, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { dues.push({ date: Date.now() + 30 * 864e5, amount: 0 }); drawDues(); } }, icon('plus'), 'Muddat qoʻshish')),
      field('Toʻlov rekvizitlari (talabalarga koʻrinadi)', req), field('Izoh', nt), b);
  }
  function expView() {
    const R = rows(), head = ['Talaba', 'Qavat', 'Xona', 'Jami', 'Chegirma', 'Toʻlangan', 'Qolgan', 'Holat'];
    const data = R.map(({ r, c }) => [r.name, r.floor, r.room, c.due, c.discount, c.paid, c.remaining, PAY_ST[c.color]]);
    return h('div', { class: 'stack' }, null,
      h('div', { class: 'row' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => exportCSV('tolovlar', head, data) }, icon('download'), 'CSV'), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => exportXLS('tolovlar', [{ name: 'Toʻlovlar', head, rows: data }]) }, icon('download'), 'Excel')),
      table(head, data.slice(0, 50).map(r => r.map(x => typeof x === 'number' && x > 1000 ? money(x) : x))), data.length > 50 ? h('p', { class: 'muted small' }, `Koʻrsatilgan: 50 / ${data.length}. Eksport hammasini oladi.`) : null);
  }
  draw();
  return { el: h('div', { class: 'stack one-scroll' }, pageHead('Toʻlovlar nazorati'), bar, box), stop: () => { payStop?.(); stops.forEach(s => s?.()); } };
}
