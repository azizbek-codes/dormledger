// Hisobotlar markazi. Barcha raqamlar haqiqiy ma’lumotlar bazasidan hisoblanadi; taxminiy yoki soxta natija koʻrsatilmaydi.
// PDF pullik xizmatsiz: «Chop etish» sahifasi ochiladi, brauzerda «PDF sifatida saqlash» tanlanadi (bepul, barcha qurilmada).
import { h, clear } from '../core/dom.js';
import { attChart, reqChart, payChart } from './chart.js';
import { loading, empty, toast, busy, setTitle, field, pageHead } from '../core/ui.js';
import { floorsOf, dayBase, tkDate, roomReg, defaultRooms, availableCapacity, housingTotals, isOverdue, allCats, OPEN, DAY, ROOM_TYPES, reqStatus, placeLabel, accountOf } from '../data/model.js';
import { inp, sel, exportCSV, exportXLS, table, ymd, dmy, dayEnd, fmtDate, fmtDT, money, xc, cv, download, keepF, saveF } from './kit.js';
import { PAY_ST } from './payments.js';
import { INV_STATE, CLEAN, STATES } from './rooms.js';

// Hisobotlar mavzular boʻyicha: [id, nom]. Sana oraligʻiga bogʻliq boʻlmaganlari NOW_ONLY da (hozirgi holat)
export const GROUPS = [
  ['Davomat', [['att', 'Davomat qavatlar boʻyicha'], ['att-list', 'Davomat talabalar boʻyicha, kunma-kun'], ['leave', 'Kelib-ketish: tasdiqlangan arizalar']]],
  ['Murojaatlar va ishlar', [['req', 'Murojaatlar roʻyxati'], ['work', 'Bajarilgan va bajarilmagan ishlar'], ['staff', 'Xodimlar faoliyati'], ['clean', 'Tozalik tekshiruvlari']]],
  ['Joylashuv va jihozlar', [['rooms', 'Xonalar bandligi'], ['moves', 'Talabalar harakati'], ['inv', 'Inventarizatsiya'], ['invst', 'Ta’mir talab jihozlar']]],
  ['Toʻlov va umumiy', [['pay', 'Toʻlovlar va qarzdorlik'], ['all', 'TTJ faoliyati, umumiy']]],
];
export const REPORTS = GROUPS.flatMap(g => g[1]);
const NOW_ONLY = ['rooms', 'inv', 'invst', 'pay'];

// Tayyor davrlar: Toshkent kuni boʻyicha [boshlanish, tugash]
export function presetRange(k, now = Date.now()) {
  const t = tkDate(now), [y, m] = t.split('-').map(Number), p2 = n => String(n).padStart(2, '0');
  const back = n => ymd(now - n * DAY);
  return { day: [t, t], week: [back(6), t], d30: [back(29), t], d90: [back(89), t], month: [`${y}-${p2(m)}-01`, t], quarter: [`${y}-${p2(Math.floor((m - 1) / 3) * 3 + 1)}-01`, t],
    term: [m >= 9 ? `${y}-09-01` : m === 1 ? `${y - 1}-09-01` : `${y}-02-01`, t], year: [m >= 9 ? `${y}-09-01` : `${y - 1}-09-01`, t] }[k];
}

export default function reports({ S, api }) {
  setTitle('Hisobot tayyorlash');
  const F = keepF('reports', { p: 'd30', from: '', to: '', pick: ['att'] });
  if (F.p !== 'custom' || !F.from || !F.to) { if (F.p === 'custom') F.p = 'd30'; [F.from, F.to] = presetRange(F.p); }
  const pick = new Set(F.pick.filter(id => REPORTS.some(r => r[0] === id)));
  let built = null;
  const out = h('div', { class: 'stack', 'aria-live': 'polite' });
  const fromIn = inp({ type: 'date', value: F.from }), toIn = inp({ type: 'date', value: F.to });
  const per = sel([['day', 'Bugun'], ['week', 'Oxirgi 7 kun'], ['d30', 'Oxirgi 30 kun'], ['d90', 'Oxirgi 90 kun'], ['month', 'Shu oy'], ['quarter', 'Shu chorak'], ['term', 'Semestr'], ['year', 'Oʻquv yili'], ['custom', 'Ixtiyoriy davr']], F.p);
  const stale = () => { if (built) { built = null; clear(out, h('p', { class: 'muted' }, 'Tanlov oʻzgardi. Hisobotni qayta tayyorlang.')); } };
  const keep = () => { Object.assign(F, { p: per.value, from: fromIn.value, to: toIn.value, pick: [...pick] }); saveF('reports', F); stale(); };
  per.onchange = () => { const r = presetRange(per.value); if (r) [fromIn.value, toIn.value] = r; else fromIn.focus(); keep(); };
  fromIn.onchange = toIn.onchange = () => { per.value = 'custom'; keep(); };
  const types = h('div', { class: 'report-types' }, GROUPS.map(([g, items]) => h('fieldset', null, h('legend', null, g), items.map(([id, name]) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: pick.has(id), onchange: e => { e.target.checked ? pick.add(id) : pick.delete(id); keep(); } }), h('span', null, name))))));
  const go = h('button', { class: 'btn btn-primary', type: 'button' }, 'Hisobotni tayyorlash');
  go.onclick = () => busy(go, async () => {
    const from = fromIn.value, to = toIn.value;
    if (!from || !to) return toast('Boshlanish va tugash sanasini tanlang.', 'bad');
    if (to < from) return toast('Tugash sanasi boshlanish sanasidan oldin boʻlishi mumkin emas.', 'bad');
    if (!pick.size) return toast('Kamida bitta hisobot turini tanlang.', 'bad');
    clear(out, loading(4));
    const ctx = makeCtx(api, S, from, to), secs = [];
    for (const [id, name] of REPORTS) if (pick.has(id)) secs.push({ id, name, ...(await build(id, ctx)) });
    built = { secs, from, to, at: Date.now() }; draw();
  }).catch(e => clear(out, empty('Hisobot tayyorlanmadi', 'Qayta urinib koʻring.')));
  function draw() {
    const b = built, tabs = b.secs.filter(s => s.head), nm = fileName(S, b);
    clear(out, h('div', { class: 'toolbar' }, h('h2', null, 'Natija'), h('div', { class: 'row' },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => printReport(S, b) }, 'PDF yoki chop etish'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => printReport(S, b, 'word') }, 'Word'),
      h('button', { class: 'btn btn-ghost', type: 'button', disabled: !tabs.length, onclick: () => exportXLS(nm, tabs.map(s => ({ name: s.name, head: s.head, rows: s.rows, pre: metaRows(S, b, s) }))) }, 'Excel'),
      tabs.length === 1 ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => exportCSV(nm, tabs[0].head, tabs[0].rows, metaRows(S, b, tabs[0])) }, 'CSV') : null)),
      b.secs.map(s => section(s, b)));
  }
  const section = (s, b) => h('section', { class: 'card' }, h('div', { class: 'card-h sheet-heading' }, h('h2', null, s.name), h('span', { class: 'small muted' }, periodOf(s, b))),
    s.stats?.length ? h('dl', { class: 'figures' }, s.stats.map(([l, v]) => h('div', null, h('dt', null, l), h('dd', null, v)))) : null,
    s.view && s.rows?.length ? h('div', { class: 'card-b' }, s.view()) : null,
    s.head ? table(s.head, s.rows.slice(0, 40).map(r => r.map(x => x ?? '')), 'Bu davrda ma’lumot yoʻq') : null, s.rows?.length > 40 ? h('div', { class: 'table-caption' }, `Ekranda ${s.rows.length} qatordan 40 tasi. Faylda hammasi bor.`) : null, s.note ? h('div', { class: 'table-caption' }, s.note) : null);
  return { el: h('div', { class: 'stack' }, pageHead('Hisobot tayyorlash'),
    h('section', { class: 'card card-b stack' }, h('h2', null, '1. Davr'), h('div', { class: 'filter-row' }, field('Tayyor davr', per), field('Boshlanish sanasi', fromIn), field('Tugash sanasi', toIn)),
      h('h2', null, '2. Hisobot turi'), types, h('div', null, go)), out) };
}
const periodOf = (s, b) => NOW_ONLY.includes(s.id) ? `Hozirgi holat, ${fmtDT(b.at)}` : `Davr: ${dmy(dayBase(b.from))} – ${dmy(dayBase(b.to))}`;
const fileName = (S, b) => `hisobot_${(S.pub?.dormName || 'TTJ').replace(/[^\p{L}\d]+/gu, '-')}_${b.from}_${b.to}`;
// Fayl boshidagi qatorlar: TTJ, davr, tayyorlangan vaqt
const metaRows = (S, b, s) => [['Hisobot', s.name], ['TTJ', S.pub?.dormName || ''], ['Davr', NOW_ONLY.includes(s.id) ? periodOf(s, b) : `${dmy(dayBase(b.from))} – ${dmy(dayBase(b.to))}`], ['Tayyorlandi', `${fmtDT(b.at)}, ${S.user.name}`], []];

// ---------- Ma’lumot yuklagichlar (har biri bir marta) ----------
function makeCtx(api, S, from, to) {
  const cache = {}, memo = (k, f) => (cache[k] ||= f());
  const t0 = dayBase(from), t1 = dayEnd(to);
  const watchOnce = (fn, ...a) => new Promise((res, rej) => { let s; s = fn.call(api, ...a, v => { res(v); setTimeout(() => s?.()); }, rej); });
  return {
    api, S, from, to, t0, t1, inR: ms => ms >= t0 && ms <= t1,
    residents: () => memo('res', () => watchOnce(api.watchResidents, { status: null })),
    requests: () => memo('req', () => watchOnce(api.watchRequests, { scope: 'all', max: 2000 })),
    att: () => memo('att', () => api.attRange(from, to)),
    inv: () => memo('inv', () => api.glist('inventory', []).then(l => l.filter(x => !x.deleted))),
    pays: () => memo('pay', async () => { const f = await api.gget('config', 'fees'); return { fees: f, list: await api.glist('payments', f?.year ? [['year', '==', f.year]] : []), accs: Object.fromEntries((await api.glist('feeAcc', [])).map(a => [a.rid || a.id, a])) }; }),
    leaves: () => memo('lv', () => watchOnce(api.watchLeaves)),
    moves: () => memo('mv', () => api.glist('moves', [])),
    checks: () => memo('ck', () => api.glist('cleanChecks', [])),
  };
}

const cnt = (l, f) => l.filter(f).length;
async function build(id, c) {
  const { S } = c;
  switch (id) {
    case 'att': {
      const docs = await c.att(), byF = {}, byD = {};
      for (const d of docs) {
        const vals = Object.values(d.marks || {}), tot = Object.keys(d.roster || {}).length, F = (byF[d.floor] ||= { n: 0, tot: 0, p: 0, a: 0, e: 0, u: 0, sub: 0, apr: 0 }), D = (byD[d.date] ||= { p: 0, a: 0, e: 0 });
        F.n++; F.tot += tot; F.p += cnt(vals, v => v === 'p'); F.a += cnt(vals, v => v === 'a'); F.e += cnt(vals, v => v === 'e'); F.u += Math.max(0, tot - vals.length); if (d.submittedAt) F.sub++; if (d.status === 'approved') F.apr++;
        D.p += cnt(vals, v => v === 'p'); D.a += cnt(vals, v => v === 'a'); D.e += cnt(vals, v => v === 'e');
      }
      const fl = floorsOf(S.pub), rows = fl.map(f => { const x = byF[f] || { n: 0, tot: 0, p: 0, a: 0, e: 0, u: 0, sub: 0, apr: 0 }; const marked = x.p + x.a + x.e; return [`${f}-qavat`, x.n, x.sub, x.apr, x.p, x.a, x.e, x.u, marked ? Math.round(x.p * 100 / marked) + '%' : '—']; });
      const T = Object.values(byF).reduce((s, x) => ({ p: s.p + x.p, a: s.a + x.a, e: s.e + x.e, u: s.u + x.u }), { p: 0, a: 0, e: 0, u: 0 }), mk = T.p + T.a + T.e;
      const days = Object.keys(byD).sort(), chart = days.length > 1 && days.length <= 40 ? days.map(d => [d.slice(5), byD[d].a]) : null;
      return { stats: [['Davomat hujjatlari', docs.length], ['Mavjud', T.p], ['Mavjud emas', T.a], ['Uzrli', T.e], ['Belgilanmagan', T.u], ['Mavjudlik', mk ? Math.round(T.p * 100 / mk) + '%' : '—']],
        head: ['Qavat', 'Kechalar', 'Yuborilgan', 'Tasdiqlangan', 'Mavjud', 'Mavjud emas', 'Uzrli', 'Belgilanmagan', 'Mavjudlik'], rows, chart, view: () => attChart(days.map(d => ({ date: d, p: byD[d].p, n: byD[d].p + byD[d].a + byD[d].e }))), note: '' };
    }
    // Har talaba × har kun: Bor (yashil), Yoʻq (qizil), Uzrli (sariq). Bitta kun tanlansa — bir kunlik davomat roʻyxati.
    case 'att-list': {
      const docs = await c.att(), MAXD = 62;
      const days = [...new Set(docs.map(d => d.date))].sort(), shown = days.slice(-MAXD), st = {};
      for (const d of docs) for (const [rid, x] of Object.entries(d.roster || {})) { const s = (st[rid] ||= { n: x.n, r: x.r, f: d.floor, m: {} }); s.m[d.date] = d.marks?.[rid] || 'u'; }
      const M = { p: xc('Bor', 'ok'), a: xc('Yoʻq', 'bad'), e: xc('Uzrli', 'warn'), u: '—' };
      const rows = Object.values(st).sort((a, b) => a.f - b.f || String(a.r).localeCompare(String(b.r), 'uz', { numeric: true }) || a.n.localeCompare(b.n))
        .map(s => { const v = shown.map(d => s.m[d]); return [s.n, s.r, ...v.map(x => (x ? M[x] : '')), v.filter(x => x === 'p').length, v.filter(x => x === 'a').length]; });
      const T = rows.reduce((t, r) => ({ p: t.p + r[r.length - 2], a: t.a + r[r.length - 1] }), { p: 0, a: 0 });
      return { stats: [['Talabalar', rows.length], ['Kunlar', shown.length], ['Bor', T.p], ['Yoʻq', T.a]],
        head: ['Talaba', 'Xona', ...shown.map(d => d.slice(8) + '.' + d.slice(5, 7)), 'Bor', 'Yoʻq'], rows, note: days.length > MAXD ? `Jadvalda oxirgi ${MAXD} kun. Uzoqroq davr uchun oylik hisobotdan foydalaning.` : '' };
    }
    case 'req': {
      const l = (await c.requests()).filter(r => c.inR(r.createdAt)), byC = {}, byS = {};
      l.forEach(r => { byC[r.category] = (byC[r.category] || 0) + 1; byS[reqStatus(r)] = (byS[reqStatus(r)] || 0) + 1; });
      const names = Object.fromEntries(allCats().map(x => [x.id, x.name]));
      return { stats: [['Jami', l.length], ...Object.entries(byS)], view: () => reqChart(l, c.t0, Math.min(c.t1, Date.now())), chart: Object.entries(byC).map(([k, v]) => [names[k] || k, v]),
        head: ['Raqam', 'Sana', 'Toifa', 'Joy', 'Sarlavha', 'Holat'], rows: l.sort((a, b) => b.createdAt - a.createdAt).map(r => ['SD-' + String(r.no).padStart(6, '0'), fmtDate(r.createdAt), names[r.category] || r.category, placeLabel(r), r.sensitive ? '(maxfiy)' : r.title, reqStatus(r)]), note: 'Maxfiy toifadagi murojaatlar mazmuni koʻrsatilmaydi.' };
    }
    case 'work': {
      const l = (await c.requests()).filter(r => c.inR(r.createdAt)), done = l.filter(r => r.status === 'done'), open = l.filter(r => OPEN.includes(r.status)), over = open.filter(r => isOverdue(r));
      const hrs = done.filter(r => r.doneAt).map(r => (r.doneAt - r.createdAt) / 36e5);
      return { stats: [['Bajarilgan', done.length], ['Bajarilmagan', open.length], ['Muddati oʻtgan', over.length], ['Oʻrtacha bajarish (soat)', hrs.length ? Math.round(hrs.reduce((s, x) => s + x, 0) / hrs.length) : '—']],
        head: ['Raqam', 'Joy', 'Sarlavha', 'Mas’ul', 'Holat', 'Muddat'], rows: open.map(r => ['SD-' + String(r.no).padStart(6, '0'), placeLabel(r), r.sensitive ? '(maxfiy)' : r.title, (r.assigneeNames || []).join(', ') || 'Tarbiyachi', reqStatus(r), over.includes(r) ? 'oʻtgan' : 'muddatda']) };
    }
    case 'rooms': {
      const res = (await c.residents()).filter(x => x.status === 'active'), reg = roomReg() || defaultRooms(S.pub), T = housingTotals(reg, S.pub, res);
      const rows = [...reg.rooms].sort((a, b) => a.floor - b.floor || a.id.localeCompare(b.id, 'uz', { numeric: true })).map(r => {
        const o = cnt(res, x => x.room === r.id), cap = availableCapacity(r), live = !r.type || r.type === 'live';
        return [r.floor, r.id, cap, o, Math.max(0, cap - o), !live ? ROOM_TYPES[r.type] : r.state && r.state !== 'ok' ? STATES[r.state] : o > cap ? 'Sigʻimdan oshgan' : o === cap ? 'Toʻliq band' : o ? 'Boʻsh oʻrin bor' : 'Boʻsh xona']; });
      return { stats: [['Xonalar', T.rooms], ['Oʻrinlar', T.cap], ['Band', T.residents], ['Boʻsh', T.free], ['Boʻsh xona', T.emptyRooms], ['Bandlik', T.cap ? Math.round(T.residents * 100 / T.cap) + '%' : '—']], head: ['Qavat', 'Xona', 'Sigʻim', 'Band', 'Boʻsh', 'Holat'], rows, note: 'Xizmat, yopiq va ta’mirdagi xonalar oʻringa qoʻshilmaydi.' };
    }
    case 'moves': {
      const l = (await c.moves()).filter(m => c.inR(m.at)).sort((a, b) => b.at - a.at), T = { add: 'Joylashtirildi', move: 'Koʻchirildi', left: 'Chiqib ketdi', return: 'Qaytdi', archive: 'Arxivlandi' };
      return { stats: Object.entries(l.reduce((s, m) => ({ ...s, [m.type]: (s[m.type] || 0) + 1 }), {})).map(([k, v]) => [T[k] || k, v]), head: ['Sana', 'Talaba', 'Amal', 'Qayerdan', 'Qayerga', 'Kim'], rows: l.map(m => [fmtDT(m.at), m.name, T[m.type], m.from, m.to, m.byName]) };
    }
    case 'inv': {
      const l = await c.inv(), by = {}; l.forEach(x => { by[x.cat] = (by[x.cat] || 0) + (x.qty || 1); });
      return { stats: [['Yozuvlar', l.length], ['Jami dona', l.reduce((s, x) => s + (x.qty || 1), 0)], ['Qiymati (soʻm)', money(l.reduce((s, x) => s + (+x.value || 0) * (x.qty || 1), 0)).replace(' soʻm', '')]], chart: Object.entries(by), head: ['Raqam', 'Nomi', 'Turi', 'Soni', 'Qavat', 'Xona', 'Holati', 'Mas’ul'], rows: l.map(x => [x.code, x.name, x.cat, x.qty, x.floor, x.room, INV_STATE[x.state], x.owner]) };
    }
    case 'invst': {
      const l = await c.inv(), by = {}; l.forEach(x => { by[x.state] = (by[x.state] || 0) + (x.qty || 1); });
      return { stats: Object.entries(INV_STATE).map(([k, v]) => [v, by[k] || 0]), chart: Object.entries(INV_STATE).map(([k, v]) => [v, by[k] || 0]), head: ['Raqam', 'Nomi', 'Xona', 'Holati', 'Oxirgi ta’mirlash'], rows: l.filter(x => x.state !== 'ok').map(x => [x.code, x.name, x.room, INV_STATE[x.state], (x.repairs || []).slice(-1)[0]?.text || '']) };
    }
    case 'pay': {
      const { fees, list, accs } = await c.pays(), res = (await c.residents()).filter(x => x.status === 'active');
      if (!fees?.total) return { stats: [], head: null, note: 'Toʻlov miqdori hali belgilanmagan.' };
      const rows = res.map(r => { const k = accountOf(fees, Object.values(accs), list, { rid: r.id, uid: r.uid }); return [r.name, r.room, k.due, k.paid, k.remaining, PAY_ST[k.color], k.color]; });
      const T = rows.reduce((s, r) => ({ d: s.d + r[2], p: s.p + r[3] }), { d: 0, p: 0 });
      return { stats: [['Akademik yil', fees.year], ['Jami', money(T.d)], ['Toʻlangan', money(T.p)], ['Qarzdorlik', money(Math.max(0, T.d - T.p))], ['Muddati oʻtgan talaba', cnt(rows, r => r[6] === 'red')]], view: () => payChart(list), head: ['Talaba', 'Xona', 'Jami', 'Toʻlangan', 'Qolgan', 'Holat'], rows: rows.map(r => r.slice(0, 6)).sort((a, b) => b[4] - a[4]), note: 'Yordamchi hisob: universitetning rasmiy moliyaviy tizimidan mustaqil.' };
    }
    case 'staff': {
      const l = (await c.requests()).filter(r => c.inR(r.createdAt)), names = S.staff?.names || {}, by = {};
      l.forEach(r => (r.assignees?.length ? r.assignees : ['_admin']).forEach(u => { const x = (by[u] ||= { n: 0, d: 0, h: [], rt: [] }); x.n++; if (r.status === 'done') { x.d++; if (r.doneAt) x.h.push((r.doneAt - r.createdAt) / 36e5); } if (r.rating) x.rt.push(r.rating); }));
      const avg = a => (a.length ? (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : '—');
      return { stats: [['Murojaatlar', l.length]], head: ['Xodim', 'Biriktirilgan', 'Bajargan', 'Oʻrtacha vaqt (soat)', 'Oʻrtacha baho'], rows: Object.entries(by).map(([u, x]) => [u === '_admin' ? 'Tarbiyachi' : names[u] || 'Xodim', x.n, x.d, avg(x.h), avg(x.rt)]) };
    }
    case 'clean': {
      const l = (await c.checks()).filter(x => c.inR(x.at)).sort((a, b) => b.at - a.at), by = {}; l.forEach(x => { by[x.level] = (by[x.level] || 0) + 1; });
      return { stats: [['Tekshiruvlar', l.length], ...Object.entries(CLEAN).map(([k, v]) => [v, by[k] || 0])], head: ['Sana', 'Xona', 'Natija', 'Izoh', 'Tekshirdi'], rows: l.map(x => [fmtDT(x.at), x.room, CLEAN[x.level], x.note, x.byName]) };
    }
    case 'leave': {
      // Tasdiqlangan arizalar: ketish davri tanlangan oraliq bilan kesishsa kiradi
      const l = (await c.leaves()).filter(x => x.from <= c.t1 && x.to >= c.t0).sort((a, b) => a.from - b.from), now = Date.now();
      return { stats: [['Arizalar', l.length], ['Qaytgan', cnt(l, x => x.returnedAt)], ['Qaytish muddati oʻtgan', cnt(l, x => !x.returnedAt && x.to < now)]], head: ['Talaba', 'Xona', 'Guruh', 'Ketish', 'Qaytish', 'Maqsad', 'Qaytgan vaqti'], rows: l.map(x => [x.name, x.room, x.group, fmtDT(x.from), fmtDT(x.to), x.purpose, x.returnedAt ? fmtDT(x.returnedAt) : '']) };
    }
    case 'all': {
      const [res, req, docs, inv, lv] = await Promise.all([c.residents(), c.requests(), c.att(), c.inv(), c.leaves()]);
      const act = res.filter(x => x.status === 'active'), rq = req.filter(r => c.inR(r.createdAt)), vals = docs.flatMap(d => Object.values(d.marks || {})), p = cnt(vals, v => v === 'p'), a = cnt(vals, v => v === 'a');
      const { cap } = housingTotals(roomReg() || defaultRooms(S.pub), S.pub, act);
      return { stats: [['Yashovchilar', act.length], ['Bandlik', cap ? Math.round(act.length * 100 / cap) + '%' : '—'], ['Murojaatlar', rq.length], ['Bajarilgan', cnt(rq, r => r.status === 'done')], ['Mavjudlik', p + a ? Math.round(p * 100 / (p + a)) + '%' : '—'], ['Jihozlar (yozuv)', inv.length], ['Tasdiqlangan arizalar', cnt(lv, x => x.from <= c.t1 && x.to >= c.t0)]], note: 'Batafsil jadvallar uchun tegishli hisobotlarni ham belgilang.' };
    }
  }
  return { stats: [], head: null };
}

// ---------- Chop etish / PDF ----------
// mode: 'print' — PDF/chop etish oynasi; 'word' — .doc fayl (Word ochadi), rahbariyat yigʻma hisoboti uchun
export function printReport(S, b, mode = 'print') {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const name = S.pub?.dormName || 'TTJ', uni = S.pub?.university || '';
  const logo = `<img src="${esc(S.pub?.logo || location.origin + location.pathname.replace(/[^/]*$/, '') + 'img/tsue-logo.png')}" style="height:56px">`;
  const sec = s => `<section><h2>${esc(s.name)}</h2><div class="m">${esc(periodOf(s, b))}</div>${s.stats?.length ? `<div class="st">${s.stats.map(([l, v]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}${s.chart?.length ? chart(s.chart) : ''}${s.head ? `<table><thead><tr>${s.head.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${r.map(x => `<td${x && x.xc ? ` class="${x.s}"` : ''}>${esc(cv(x))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${s.head.length}">Ma’lumot yoʻq</td></tr>`}</tbody></table>` : ''}${s.note ? `<p class="n">${esc(s.note)}</p>` : ''}</section>`;
  const chart = d => { const max = Math.max(1, ...d.map(x => x[1])); return `<div class="ch">${d.map(([l, v]) => `<div class="b"><i style="height:${Math.round(v / max * 90)}px"></i><em>${esc(v)}</em><u>${esc(String(l).slice(0, 10))}</u></div>`).join('')}</div>`; };
  const html = `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>${esc(fileName(S, b))}</title><style>
  body{font:13px/1.45 'Source Sans 3',Arial,sans-serif;color:#111;margin:24px}header{display:flex;gap:14px;align-items:center;border-bottom:2px solid #1b2b5b;padding-bottom:10px;margin-bottom:12px}h1{font-size:18px;margin:0}h2{font-size:15px;margin:18px 0 6px}
  .m{color:#555;font-size:12px}.st{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.st div{border:1px solid #ccc;padding:6px 10px;min-width:90px}.st b{display:block;font-size:16px}.st span{font-size:11px;color:#555}
  table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #bbb;padding:3px 6px;text-align:left;font-size:11px}th{background:#eef1f7}td.ok{background:#C6EFCE;color:#006100}td.bad{background:#FFC7CE;color:#9C0006}td.warn{background:#FFEB9C;color:#9C5700}section{break-inside:auto}.n{color:#666;font-size:11px}
  .ch{display:flex;gap:6px;align-items:flex-end;margin:8px 0;height:130px;overflow:hidden}.b{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:10px}.b i{display:block;width:22px;background:#1f4fbf}.b u{text-decoration:none}
  .sig{margin-top:40px;display:flex;justify-content:space-between}.sig div{border-top:1px solid #000;width:220px;padding-top:4px;font-size:11px}@media print{body{margin:10mm}}</style></head><body>
  <header>${logo}<div><h1>${esc(name)}</h1><div class="m">${esc(uni)}</div></div></header>
  <div class="m">Hisobot davri: ${esc(dmy(dayBase(b.from)))} – ${esc(dmy(dayBase(b.to)))}, Yaratilgan: ${esc(fmtDT(b.at))}, Tayyorladi: ${esc(S.user.name)}</div>
  ${b.secs.map(sec).join('')}<div class="sig"><div>Tarbiyachi imzosi</div><div>Sana</div></div><script>onload=()=>setTimeout(()=>print(),400)<\/script></body></html>`;
  if (mode === 'word') return download(fileName(S, b) + '.doc', '\ufeff' + html.replace(/<script>[\s\S]*?<\/script>/, ''), 'application/msword');
  const w = window.open('', '_blank');
  if (!w) return toast('Brauzer yangi oynani toʻsdi. Ruxsat bering va qayta bosing.', 'bad');
  w.document.open(); w.document.write(html); w.document.close();
}
