// Universitet darajasidagi panellar: superadmin, admin, mas’ul shaxs va prorektor — 9 ta TTJ bir oynada.
// Prorektor faqat koʻradi. Dekan — kelib-ketish arizalari (2-bosqichda toʻliq).
import { h, clear } from '../core/dom.js';
import { attChart } from './chart.js';
import { proSection, proTtj, STAGE } from './pro.js';
import { recHref } from './records.js';
import { sel, keepF, saveF, dmy, parseLocal, ymd, num, inp, fmtDT } from './kit.js';
import { icon } from '../core/icons.js';
import { loading, failed, fold, setTitle, empty, busy, toast, modal, pageHead, statRow, keepLast } from '../core/ui.js';
import { dateText, attPct } from '../core/fmt.js';
import { setupCard } from './setup.js';
import { histBox, trashBox } from './bin.js';
import { danger } from './settings.js';
import arizalar, { isOut, isLate } from './arizalar.js';
import { catLabel, ttjName, TTJS, dayBase, todayStart, hm, normQ } from '../data/model.js';
import T from '../i18n/uz.js';


export default function univHome(ctx) {
  const { S } = ctx, r = S.user.role;
  if (r === 'dean') return arizalar(ctx);
  return overview(ctx);
}

function overview({ S, api }) {
  const me = S.user, role = me.role, pro = role === 'prorector';
  const title = { super: 'Superadmin paneli', uadmin: 'Admin paneli', curator: 'Mas’ul shaxs paneli', prorector: 'Prorektor paneli' }[role];
  setTitle(title);
  const box = () => h('div', null, loading(3));
  const stats = h('div', null, loading(2)), tableSub = h('span', { class: 'small muted' });
  const chart = h('div', null, loading(3));
  const events = box(), status = box(), table = box(), queue = box(), leavesBox = box(), sys = box(), audit = box();
  const updated = h('span', { class: 'updated' });
  let reports = [], leaves = [];

  // Raqam bosilsa — aynan shu sonni hosil qilgan yozuvlar (#/records)
  const LAB = { cap: 'Sigʻim', residents: 'Band', free: 'Boʻsh', p: 'Davomatda bor', e: 'Ruxsatli yoʻq', a: 'Sababsiz yoʻq', open: 'Ochiq murojaat', late: 'Muddati oʻtgan' };
  const dcell = (n, kind, v, cls) => h('td', { 'data-l': LAB[kind], class: cls || null }, v > 0 ? h('a', { class: 'num-link', href: recHref(kind, n), 'aria-label': `${n ? ttjName(n) : 'Barcha TTJlar'}: ${num(v)} ta yozuvni ochish` }, num(v)) : num(v));
  // Jadval tartibi nomi bilan: muddati oʻtgani koʻp TTJ tepada yoki TTJ raqami boʻyicha
  const SF = keepF('adm-sort', { by: 'late' }), sortSel = sel([['late', 'Muddati oʻtgani koʻp'], ['n', 'TTJ raqami']], SF.by); sortSel.onchange = () => { SF.by = sortSel.value; saveF('adm-sort', SF); if (last.length) draw(last, lastEv); };
  const P = pro ? proSection({ api }) : null;
  let last = [], lastEv = []; const narrow = matchMedia('(max-width: 1039px)'), reflow = () => { if (last.length) draw(last, lastEv); }; narrow.addEventListener('change', reflow);
  function draw(list, evs) {
    last = list; lastEv = evs; drawStatus();
    const sum = k => list.reduce((a, x) => a + x[k], 0), A = k => list.reduce((a, x) => a + x.att[k], 0);
    const cap = sum('cap'), res = sum('residents'), wait = reports.filter(r => r.status === 'admin').length;
    const lt = sum('late');
    clear(stats, statRow([
      ['Band oʻrinlar', `${num(res)} / ${num(cap)}`, { sub: cap ? pct(res, cap) + ' band' : null, href: recHref('residents') }],
      ['Sababsiz yoʻq', A('absent'), { sub: 'oxirgi kecha', href: recHref('a') }],
      ['Muddati oʻtgan murojaat', lt, { sub: `ochiq: ${num(sum('open'))}`, href: recHref('late'), tone: lt ? 'red' : null }],
      ['Tasdiq kutayotgan hisobot', wait, { href: '#/chain' }]]));

    try { clear(chart, h('div', { class: 'card-b' }, attChart(api.attTrend(30)))); } catch (e) { clear(chart, failed(e)); }
    clear(events, evs.length ? h('ul', { class: 'log-list' }, evs.map(e => h('li', null, h('span', null, e.text), h('time', null, when(e.at))))) : h('p', { class: 'muted small' }, 'Hodisa yoʻq'));

    // Asosiy jadval: joy, davomat, murojaat. Davomat qaysi kecha va qachon yuborilgani sarlavhada
    const nights = [...new Set(list.map(x => x.att.at ? x.attDate : ''))].filter(Boolean).sort(), sent = Math.max(0, ...list.map(x => x.att.at || 0));
    tableSub.textContent = nights.length ? `Davomat: ${nights.map(d => dmy(dayBase(d))).join(', ')} kechasi${sent ? `, oxirgi yuborilgan ${hm(sent)}` : ''}` : 'Davomat hali yuborilmagan';
    // Keng ekranda mantiqiy tartib; planshet va telefonda muammoli ustunlar birinchi: kechikkan, sababsiz yoʻq, ochiq
    const C = { cap: ['Sigʻim'], residents: ['Band'], pct: ['Bandlik'], free: ['Boʻsh'], p: ['Davomatda bor'], e: ['Ruxsatli yoʻq'], a: ['Sababsiz yoʻq', 1], open: ['Ochiq murojaat'], late: ['Muddati oʻtgan', 1] };
    const order = narrow.matches ? ['late', 'a', 'open', 'free', 'residents', 'cap', 'pct', 'p', 'e'] : ['cap', 'residents', 'pct', 'free', 'p', 'e', 'a', 'open', 'late'], split = narrow.matches ? ['free', 'p'] : ['p', 'open'];
    const H = [['TTJ'], ...order.map(k => [C[k][0], split.includes(k)])];
    const cells = (n, x) => order.map(k => { const cls = [split.includes(k) && 'group-start', C[k][1] && x[k] && 'urg-urgent'].filter(Boolean).join(' '); return k === 'pct' ? h('td', { 'data-l': 'Bandlik', class: cls || null }, pct(x.residents, x.cap) || '—') : dcell(n, k, x[k], cls); });
    clear(table, h('div', { class: 'tbl-wrap stackable', tabindex: 0 }, h('table', { class: 'tbl num-table' },
      h('thead', null, h('tr', null, H.map(([t, g]) => h('th', { scope: 'col', class: g ? 'group-start' : null }, t)))),
      h('tbody', null, [...list].sort((a, b) => (SF.by === 'n' ? a.ttj - b.ttj : 0) || b.late - a.late || b.att.absent - a.att.absent || a.ttj - b.ttj).map(x => h('tr', null, h('td', { class: 'td-t' }, h('a', { class: 'record-link', href: '#/ttj/' + x.ttj }, x.name)), cells(x.ttj, { cap: x.cap, residents: x.residents, free: x.free, p: x.att.present, e: x.att.excused, a: x.att.absent, open: x.open, late: x.late })))),
      h('tfoot', null, h('tr', null, h('td', { class: 'td-t' }, `Jami · ${list.length} TTJ`), cells(0, { cap, residents: res, free: sum('free'), p: A('present'), e: A('excused'), a: A('absent'), open: sum('open'), late: sum('late') }))))), h('div', { class: 'table-caption tap-hint' }, 'Tafsilot uchun sonni bosing'));
    updated.textContent = `Yangilandi: ${hm(Date.now())}`;
  }
  // Har TTJning oxirgi hisoboti qaysi bosqichda, kim javobgar
  function drawStatus() {
    if (!last.length) return;
    const latest = n => reports.filter(r => r.ttj === n).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    const rows = last.map(x => ({ x, r: latest(x.ttj) })), cnt = f => rows.filter(f).length;
    clear(status, h('div', { class: 'table-caption top' }, `Yuborgan: ${cnt(o => o.r && !o.r.status.startsWith('returned'))}, qaytarilgan: ${cnt(o => o.r?.status.startsWith('returned'))}, yubormagan: ${cnt(o => !o.r)}`),
      h('div', { class: 'tbl-wrap stackable', tabindex: 0 }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['TTJ', 'Hisobot bosqichi', 'Hisobot davri', 'Oʻzgargan vaqti', 'Tarbiyachi', 'Binobon', 'Murojaatlar'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', null, rows.map(({ x, r }) => h('tr', null, h('td', { class: 'td-t' }, h('a', { class: 'record-link', href: '#/ttj/' + x.ttj }, x.name)),
          h('td', { 'data-l': 'Bosqich' }, r ? h('a', { class: 'num-link', href: '#/chain?id=' + r.id }, STAGE[r.official ? 'revising' : r.status]) : STAGE.none), h('td', { 'data-l': 'Davri' }, r ? `${dm2(r.from)}–${dm2(r.to)}` : '—'), h('td', { 'data-l': 'Oʻzgargan' }, r ? when(r.updatedAt) : '—'),
          h('td', { 'data-l': 'Tarbiyachi' }, x.tarbiyachi || 'Biriktirilmagan'), h('td', { 'data-l': 'Binobon' }, x.binobon || 'Biriktirilmagan'), h('td', { 'data-l': 'Murojaatlar' }, x.reason)))))));
  }

  // Hisobotlar navbati: mas’ul shaxs — tekshiruvga kelganlar; admin — tasdiqlash navbati; prorektor — tasdiqlanganlar
  // Navbatda hisobot boʻlsa, u jadvaldan keyin, grafikdan oldin turadi; boʻsh boʻlsa grafikdan keyin
  const queueUp = h('div', { class: 'slot' }), queueLow = h('div', { class: 'slot' }), queueCard = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Tasdiqlashni kutayotgan hisobotlar')), queue);
  function drawQueue() {
    const want = { curator: ['curator', 'returned_c'], uadmin: ['admin'], super: ['admin'], prorector: ['approved'] }[role] || [];
    const l = reports.filter(r => want.includes(r.status)), more = l.length - 6;
    if (['uadmin', 'super'].includes(role)) { const to = l.length ? queueUp : queueLow; if (queueCard.parentNode !== to) to.append(queueCard); }
    clear(queue, l.length ? h('div', { class: 'tbl-wrap stackable', tabindex: 0 }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Hisobot', pro ? 'Tasdiqlangan' : 'Kelgan vaqti', pro ? 'Xulosa' : 'Yuborgan', ''].map(t => h('th', { scope: 'col' }, t)))),
      h('tbody', null, l.slice(0, 6).map(r => h('tr', null, h('td', { class: 'td-t' }, h('b', null, ttjName(r.ttj)), h('div', { class: 'small muted' }, `${dm2(r.from)}–${dm2(r.to)}`)), h('td', { 'data-l': pro ? 'Tasdiqlangan' : 'Kelgan vaqti' }, when(pro ? r.approvedAt || r.updatedAt : r.updatedAt)), h('td', { 'data-l': pro ? 'Xulosa' : 'Yuborgan' }, pro ? r.adminNote || r.issues || '—' : r.byName),
        h('td', { class: 'cell-act' }, h('a', { class: 'btn btn-ghost btn-sm', href: '#/chain?id=' + r.id }, pro ? 'Koʻrish' : 'Tekshirish')))))))
      : empty(pro ? 'Tasdiqlangan hisobot yoʻq' : 'Tekshiriladigan hisobot yoʻq', pro ? 'Admin tasdiqlagan hisobot shu yerda chiqadi.' : 'Navbatga yangi hisobot kelganda shu yerda chiqadi.'), more > 0 ? h('div', { class: 'table-caption' }, h('a', { href: '#/chain' }, `Yana ${more} ta hisobot`)) : null);
  }
  function drawLeaves() {
    const n = Date.now(), out = leaves.filter(l => isOut(l, n)).length, late = leaves.filter(l => isLate(l, n)).length, wait = leaves.filter(l => l.status === 'pending').length;
    clear(leavesBox, h('dl', { class: 'kv' }, [['Dekan koʻrib chiqmoqda', wait], ['Ruxsat bilan tashqarida', out], ['Qaytish muddati oʻtgan', late]].map(([l, v]) => [h('dt', null, l), h('dd', null, v)])));
  }
  async function drawSys() {
    try {
      const d = await api.systemInfo();
      const on = d.devices.filter(x => x.online).length;
      const RL = { super: 'Superadmin', uadmin: 'Admin', prorector: 'Prorektor', dean: 'Dekan', curator: 'Mas’ul shaxs', admin: 'Tarbiyachi', binobon: 'Binobon', leader: 'Sardor', tech: 'Usta', cleaner: 'Farrosh', guard: 'Qorovul', student: 'Talaba' };
      clear(sys, h('div', { class: 'card-b stack' },
        h('div', { class: 'sys-grid' },
          sysItem('HEMIS', d.hemis.connected, d.hemis.note), sysItem('Turniket', d.turnstile.connected, d.turnstile.note),
          sysItem('Qurilmalar', d.devices.length > 0 && on === d.devices.length, `${on} / ${d.devices.length} onlayn`), sysItem('Xatolar', !d.errors, d.errors ? `${d.errors} ta` : 'Yoʻq')),
        h('details', null, h('summary', { class: 'small' }, 'Turniket qurilmalari (namuna)'), h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl tbl-clean' },
          h('thead', null, h('tr', null, ['Qurilma', 'TTJ', 'Holat', 'Oxirgi sinxronlash'].map(t => h('th', null, t)))),
          h('tbody', null, d.devices.map(x => h('tr', null, h('td', null, x.point || x.name, x.methods ? h('div', { class: 'small muted' }, x.methods.join(', ')) : null),
            h('td', null, x.id ? h('select', { class: 'select select-sm', 'aria-label': 'TTJga biriktirish', onchange: e => api.moveDevice(x.ttj, x.id, +e.target.value).then(() => { toast('Biriktirildi'); drawSys(); }).catch(er => { toast(er.message || 'Xato', 'bad'); drawSys(); }) },
              TTJS.map(n => h('option', { value: n, selected: n === x.ttj || null }, ttjName(n)))) : ttjName(x.ttj)), h('td', null, h('span', { class: 'pill pill-' + (x.online ? 'green' : 'red') }, x.online ? 'Onlayn' : 'Oflayn')), h('td', { class: 'small' }, when(x.lastSync)))))))),
        h('div', { class: 'role-chips' }, Object.entries(d.roles).map(([k, v]) => h('span', { class: 'pill pill-gray' }, `${RL[k] || k}: ${v}`))),
        h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => {
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([api.backupJson()], { type: 'application/json' })); a.download = `zaxira-${ymd(Date.now())}.json`; a.click();
        } }, icon('download'), 'Zaxira nusxa'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: devDlg }, icon('plus'), 'Qurilma qoʻshish (namuna)'), h('a', { class: 'btn btn-ghost btn-sm', href: '#/people' }, icon('users'), 'Rollar va kirish'))));
      // Jurnal: joy (TTJ), xodim, amal matni va sana boʻyicha filtr
      const AF = { where: '', q: '', from: '' }, auBox = h('div');
      const drawAu = () => { const a = parseLocal(AF.from);
        const l = d.audit.filter(x => (!AF.where || x.where === AF.where) && (!AF.q || normQ(`${x.action} ${x.details || ''} ${x.byName || ''}`).includes(normQ(AF.q))) && x.at >= a);
        clear(auBox, l.length ? h('ul', { class: 'log-list' }, l.slice(0, 40).map(x => h('li', null, h('span', null, `${x.where}: ${x.action}${x.details ? ' — ' + x.details : ''} (${x.byName || '—'}${x.as ? ', ' + x.as : ''})`), h('time', null, when(x.at)))))
          : h('div', { class: 'card-b' }, empty('Yozuv yoʻq'))); };
      const wheres = [...new Set(d.audit.map(x => x.where))];
      clear(audit, h('div', { class: 'row filters card-b' },
        h('select', { class: 'select', 'aria-label': 'Joy', onchange: e => { AF.where = e.target.value; drawAu(); } }, h('option', { value: '' }, 'Barcha joylar'), wheres.map(w => h('option', { value: w }, w))),
        h('input', { class: 'input', type: 'search', placeholder: 'Xodim yoki amal', oninput: e => { AF.q = e.target.value.trim().toLowerCase(); drawAu(); } }),
        inp({ type: 'date', 'aria-label': 'Sanadan', onchange: e => { AF.from = e.target.value; drawAu(); } })), auBox);
      drawAu();
    } catch (e) { clear(sys, failed(e)); }
  }
  function devDlg() {
    const tt = h('select', { class: 'select' }, TTJS.map(n => h('option', { value: n }, ttjName(n)))), nm = h('input', { class: 'input', placeholder: 'Masalan: Yon kirish', maxlength: 40 });
    const ms = ['card', 'face', 'finger', 'qr', 'pin'], lbl = { card: 'Karta', face: 'Yuz', finger: 'Barmoq izi', qr: 'QR', pin: 'PIN' };
    const cb = ms.map(m => h('label', { class: 'check' }, h('input', { type: 'checkbox', value: m, checked: m === 'card' || null }), h('span', null, lbl[m])));
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qoʻshish');
    const m = modal({ title: 'Qurilma qoʻshish (namuna)', body: h('div', { class: 'form' }, h('label', { class: 'field' }, h('span', { class: 'label' }, 'TTJ'), tt), h('label', { class: 'field' }, h('span', { class: 'label' }, 'Kirish nuqtasi'), nm),
      h('div', { class: 'row' }, cb), null),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.addDevice({ ttj: +tt.value, name: nm.value, methods: cb.map(l => l.querySelector('input')).filter(i => i.checked).map(i => i.value) }); m.close(); toast('Qoʻshildi'); drawSys(); }).catch(() => {});
  }
  const sysItem = (t, ok, n) => h('div', { class: 'sys-i' }, h('span', { class: 'sys-dot ' + (ok ? 'ok' : 'off') }), h('div', null, h('b', null, t), h('small', null, n)));

  // Yangilab boʻlmasa, jadvaldagi oxirgi ma’lumot vaqti bilan qoladi
  const live = keepLast(table), load = () => Promise.all([api.univOverview(), api.univEvents(6)]).then(([l, e]) => { live.ok(); draw(l, e); }).catch(e => live.fail(e, load));
  const stops = [api.watchReports(l => { reports = l; drawQueue(); if (last.length) draw(last, lastEv); P?.reload(); }),
    api.watchLeaves?.(l => { leaves = l; if (P) P.drawLeaves(); else drawLeaves(); }) || (() => {})];
  if (role === 'super') drawSys();
  if (!pro) load();
  const t = pro ? null : setInterval(load, 30000);
  const head = pageHead(title, pro ? null : updated);
  const main = h('section', { class: 'card' }, h('div', { class: 'card-h sheet-heading' }, h('h2', null, 'TTJlar: joylar, davomat, murojaatlar'), tableSub, h('label', { class: 'choice-select' }, 'Tartib', sortSel)), table);
  // Ishga tushirish roʻyxati: xona yoki xodim kiritilmagan boʻlsa tepada, faqat ulanish qolgan boʻlsa asosiy jadvaldan keyin
  const su = ['uadmin', 'super'].includes(role) ? setupCard(api) : {}, first = su.first ? su.el : null, later = su.first ? null : su.el;
  // Superadmin va admin: platforma rejimi, toʻliq tarix, oʻchirilgan yozuvlar
  const ctl = () => { const a = histBox(api), b = trashBox(api); stops.push(a.stop, b.stop); return [fold('Toʻliq tarix: eski va yangi qiymat', a.el), fold('Oʻchirilgan yozuvlar', b.el), fold('Platforma rejimi', h('div', { class: 'card-b' }, danger({ S, api })))]; };
  const layouts = {
    prorector: () => [head, P.head, P.table, P.review, P.leaves, fold('Tasdiqlangan hisobotlar', queue)],
    curator: () => [head, cardI('Tekshiruvni kutayotgan hisobotlar', queue), cardI('TTJlar boʻyicha hisobot holati', status), fold('Soʻnggi hodisalar', events)],
    uadmin: () => [head, first, stats, main, queueUp, cardI('Davomat, oxirgi 30 kecha', chart), later, queueLow, fold('Hisobot holati va mas’ullar', status), fold('Kelib-ketish arizalari', leavesBox), fold('Soʻnggi hodisalar', events), ...ctl()],
    super: () => [head, first, stats, main, queueUp, cardI('Davomat, oxirgi 30 kecha', chart), later, queueLow, fold('Hisobot holati va mas’ullar', status), fold('Kelib-ketish arizalari', leavesBox),
      fold('Texnik boshqaruv: ulanishlar, qurilmalar, zaxira', sys), fold('Oʻzgarishlar jurnali', audit), ...ctl()],
  };
  const el = h('div', { class: 'stack dash' }, (layouts[role] || layouts.uadmin)());
  return { el, stop: () => { clearInterval(t); narrow.removeEventListener('change', reflow); stops.forEach(f => f()); } };
}

const pct = (a, b) => (b ? num(a / b * 100, 1) + '%' : '');
const dm2 = dmy;
const when = fmtDT;
const cardI = (title, body) => h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, title)), body);

// Bitta TTJ: admin, mas’ul shaxs va superadmin uchun batafsil (faqat koʻrish)
export function ttjPage(ctx) {
  const { S, api, params } = ctx, n = +params.n;
  if (S.user.role === 'prorector') return proTtj(ctx);
  setTitle(ttjName(n));
  const body = h('div', { class: 'stack' }, loading(6));
  const load = () => api.ttjDetail(n).then(d => {
    const s = d.stats, r = s.req, A = s.att;
    const open = k => recHref(k, n), kv = l => h('dl', { class: 'kv card-b' }, l.map(([a, b]) => [h('dt', null, a), h('dd', null, b)]));
    const link = (k, v) => (v > 0 && open(k) ? h('a', { class: 'num-link', href: open(k) }, num(v)) : num(v));
    clear(body,
      statRow([
        ['Band oʻrinlar', `${num(s.residents)} / ${num(s.cap)}`, { sub: `${pct(s.residents, s.cap)} band, ${s.floors} qavat, ${num(s.rooms)} xona`, href: open('residents') }],
        ['Boʻsh oʻrinlar', s.free, { sub: `boʻsh xona: ${s.emptyRooms}`, href: open('free') }],
        ['Murojaatlar', r.total, { sub: r.total ? `hal etilgan: ${pct(r.done, r.total)}` : null }],
        ['Muddati oʻtgan', r.late, { sub: `ochiq: ${r.open}`, href: open('late'), tone: r.late ? 'red' : null }]]),
      h('p', { class: 'small muted' }, `TTJ boʻyicha jami ochiq ${r.open}, muddati oʻtgan ${r.late}. Texnik ishlar, binobonda: ochiq ${s.techOpen}, muddati oʻtgan ${s.techLate}. Tarbiyachi yoʻnalishida: ochiq ${r.open - s.techOpen}, muddati oʻtgan ${r.late - s.techLate}.`),
      h('div', { class: 'grid-halves' },
        cardI(`Davomat, ${dmy(dayBase(s.attDate))} kechasi`, kv([['Davomat', attPct({ p: A.present, a: A.absent, e: A.excused })], ['Davomatda bor', link('p', A.present)], ['Ruxsatli yoʻq', link('e', A.excused)], ['Sababsiz yoʻq', link('a', A.absent)], ['Belgilanmagan', link('u', A.unmarked)], ['Yuborilgan qavatlar', `${A.floorsSent} / ${s.floors}`]])),
        cardI('Rahbarlar', kv([['Tarbiyachi', s.tarbiyachi || 'Biriktirilmagan'], ['Binobon', s.binobon || 'Biriktirilmagan'], ['Xodimlar soni', s.staff], ['Rad etilgan yoki bekor qilingan murojaat', r.rejected]]))),
      cardI('Murojaatlar toifalar boʻyicha', d.cats.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl num-table' },
        h('thead', null, h('tr', null, ['Toifa', 'Ochiq', 'Muddati oʻtgan', 'Hal etilgan (30 kun)'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', null, d.cats.map(c => h('tr', null, h('td', null, catLabel(c.cat)), h('td', null, c.open), h('td', { class: c.late ? 'urg-urgent' : null }, c.late), h('td', null, c.done)))))) : empty('Hozircha murojaat yoʻq')),
      cardI('Xodimlar faoliyati', h('div', { class: 'tbl-wrap', tabindex: 0 }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ['Xodim', 'Lavozim', 'Faol ish', 'Muddati oʻtgan', 'Bajargan (30 kun)', 'Oxirgi kirish'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', null, d.staff.sort((a, b) => order(a) - order(b)).map(x => h('tr', null,
          h('td', null, x.name, x.status !== 'active' ? h('span', { class: 'small muted' }, ` (${T.userStatus[x.status] || x.status})`) : null),
          h('td', null, x.label), h('td', null, x.open), h('td', { class: x.late ? 'urg-urgent' : null }, x.late), h('td', null, x.done), h('td', null, x.lastSeenAt ? fmtDT(x.lastSeenAt) : '—'))))))));
  }).catch(e => clear(body, failed(e, load)));
  load();
  return h('div', { class: 'stack dash' },
    pageHead(ttjName(n), ['super', 'uadmin'].includes(S.user.role) ? h('button', { class: 'btn btn-primary', type: 'button', onclick: e => busy(e.currentTarget, async () => { location.hash = '#/'; await api.enterTtj(n); }) }, 'TTJga kirib boshqarish') : null),
    body);
}
const ORDER = ['admin', 'binobon', 'leader', 'tech', 'cleaner', 'guard'];
const order = x => ORDER.indexOf(x.role) * 100 + (x.floor || 0);

