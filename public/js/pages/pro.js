// Prorektor: tanlangan davrdagi rasmiy (tasdiqlangan) hisobotlar jadvali, qator tafsiloti, davr xulosasi.
// Raqamlar api.ttjPeriod dan: qaysi hisobot kirishi, ustma-ust davrlar va oʻrinlar qoidasi oʻsha yerda yozilgan.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { HOLAT, names } from '../data/holat.js';
import { failed, toast, busy, field, fold, statRow, setTitle, pageHead, empty, modal } from '../core/ui.js';
import { inp, area, sel, fmtDT, dmy, dayEnd, keepF, saveF, num, exportCSV } from './kit.js';
import { DAY, tkDate, dayBase, REP_KEYS, ttjName } from '../data/model.js';
import { repNums, showRep } from './chain.js';

// Holat qoidasi: ijro 80% va yuqori — me’yorida, 65% dan 80% gacha (80 kirmaydi) — e’tibor kerak, undan past yoki 5+ kechikkan — muammoli
const PWHY = { ok: 'ijro 80% va undan yuqori', warn: 'ijro 65% dan 80% gacha, 80% kirmaydi', bad: 'ijro 65% dan past yoki 5 va undan koʻp murojaat kechikkan', gray: 'admin tasdiqlagan hisobot yoʻq, jamiga kirmaydi', nodata: 'hisobotda murojaat soni yoʻq', partial: 'hisobot tanlangan davrdan keyin tugaydi, jamiga kirmaydi' };
export const PSTATE = Object.fromEntries(Object.keys(PWHY).map(k => { const [t, c] = HOLAT.ttj[k] || HOLAT.ttj.none; return [k, [c, k === 'nodata' ? 'Ma’lumot toʻliq emas' : t, PWHY[k]]]; }));
export const STAGE = { ...names('report'), draft: HOLAT.report.none[0], revising: 'Tasdiqlangan, tuzatish koʻrilmoqda', partial: 'Davrdan keyin tugaydi' };
export const PERIODS = [['last', 'Oxirgi tasdiqlangan hisobotlar'], ['day', 'Bugun'], ['week', 'Oxirgi 7 kun'], ['month', 'Shu oy'], ['quarter', 'Shu chorak'], ['year', 'Shu yil'], ['custom', 'Ixtiyoriy davr']];
const pc = v => (v == null ? '—' : num(v, 1) + '%');

// Davr chegarasi Toshkent kuni boʻyicha: boshlanish kuni 00:00 dan tugash kuni 23:59 gacha
export function range(period, now = Date.now()) {
  if (period === 'last') return [null, null]; // davr emas: har TTJning eng oxirgi rasmiy hisoboti
  const today = tkDate(now), start = dayBase(today), end = start + DAY - 1, [year, month] = today.split('-');
  if (period === 'day') return [start, end];
  if (period === 'week') return [start - 6 * DAY, end];
  const m = period === 'year' ? '01' : period === 'quarter' ? String(Math.floor((+month - 1) / 3) * 3 + 1).padStart(2, '0') : month;
  return [dayBase(`${year}-${m}-01`), end];
}

// Tasdiq yoʻq boʻlsa: sabab va hozir kimda turgani
const WHY = { none: 'Tarbiyachi hisobot yubormagan', curator: 'Mas’ul shaxs tekshirmoqda', admin: 'Admin tasdigʻi kutilmoqda', returned_t: 'Tuzatish uchun tarbiyachiga qaytarilgan', returned_c: 'Admin mas’ul shaxsga qaytargan' };
const WHO = { none: 'Tarbiyachi', curator: 'Mas’ul shaxs', admin: 'Admin', returned_t: 'Tarbiyachi', returned_c: 'Mas’ul shaxs' };
const whyOf = x => x.near ? `Hisobot davri ${dmy(x.near.from)} – ${dmy(x.near.to)}` : (WHY[x.stage] || STAGE[x.stage]) + (x.returnNote ? `: ${x.returnNote}` : '');
const whoOf = x => WHO[x.stage] === 'Tarbiyachi' ? `Tarbiyachi${x.tarbiyachi ? ', ' + x.tarbiyachi : ''}` : WHO[x.stage] || '';
const savedRange = F => (F.p === 'custom' && F.a && F.b ? [dayBase(F.a), dayEnd(F.b)] : range(F.p === 'custom' ? (F.p = 'month') : F.p));
// Rasmiy javobdagi nomlar → hisobot koʻrsatkichlari (jadval, tafsilot va fayl bitta roʻyxatdan)
const FIELD = { reqTotal: 'total', reqDone: 'done', reqOpen: 'open', reqLate: 'late' }, valOf = (x, k) => x[FIELD[k] || k] ?? null;
// Davr qoidasi (foydalanuvchi qarori): tugash sanasi tanlangan davrga tushgan tasdiqlangan hisobot olinadi, raqamlari boʻlinmaydi. Haqiqiy qamrov alohida yoziladi.
const ruleOf = from => (from == null ? 'Har TTJning eng oxirgi tasdiqlangan hisoboti olinadi' : 'Tugash sanasi tanlangan davrga tushgan tasdiqlangan hisobotlar olinadi');
const LAST = 'Oxirgi tasdiqlangan hisobotlar', titleOf = (from, to) => (from == null ? LAST : period(from, to));
export function coverOf(list) { const u = list.flatMap(x => x.report?.used || []); return u.length ? { from: Math.min(...u.map(x => x.from)), to: Math.max(...u.map(x => x.to)) } : null; }
const period = (from, to) => `${dmy(from)} – ${dmy(to)}`, fileOf = (from, to) => (from == null ? 'oxirgi' : `${tkDate(from)}_${tkDate(to)}`);

export function proSection({ api }) {
  const F = keepF('pro', { p: 'last', a: '', b: '' });
  let [from, to] = savedRange(F);
  const tableBox = h('div'), compact = h('div', { class: 'pro-list' }), figures = h('div'), meta = h('div', { class: 'pro-meta' });
  const reviewState = h('span', { class: 'small muted' }), leaves = h('div'), csv = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'CSV yuklab olish');
  const detail = x => { location.hash = `#/ttj/${x.ttj}?` + (from == null ? 'p=last' : `from=${tkDate(from)}&to=${tkDate(to)}`); };
  let lastKey = 'oxirgi'; // oxirgi hisobotlar xulosasi shu hisobotlar toʻplamiga bogʻlanadi: yangi tasdiq kelsa, qayta koʻrib chiqiladi
  const note = area({ rows: 3, maxlength: 2000, placeholder: 'Xulosa va koʻrsatma' });
  const key = () => (from == null ? lastKey : tkDate(from) + '_' + tkDate(to));
  let reviewKey = '', savedText = '';
  const save = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => busy(save, async () => {
    await api.saveProReview(key(), note.value); savedText = note.value; toast('Xulosa saqlandi'); drawReview();
  }).catch(() => {}) }, 'Xulosani saqlash');
  function drawReview() {
    const review = api.proReview(key());
    if (reviewKey !== key() || note.value === savedText) { savedText = review?.text || ''; note.value = savedText; reviewKey = key(); }
    reviewState.textContent = review ? 'Koʻrib chiqilgan: ' + fmtDT(review.at) : 'Hali koʻrib chiqilmagan';
  }
  const perSel = sel(PERIODS, F.p);
  const [d1, d2] = from == null ? range('month') : [from, to], first = inp({ type: 'date', value: tkDate(d1), required: true }), last = inp({ type: 'date', value: tkDate(d2), required: true });
  const keep = () => { Object.assign(F, { p: perSel.value, a: first.value, b: last.value }); saveF('pro', F); };
  const custom = h('form', { class: 'filter-row', hidden: F.p !== 'custom', novalidate: true, onsubmit: e => {
    e.preventDefault();
    if (!first.value || !last.value) return toast('Ikkala sanani ham tanlang.', 'bad');
    if (first.value > last.value) return toast('Tugash sanasi boshlanish sanasidan oldin boʻlishi mumkin emas.', 'bad');
    from = dayBase(first.value); to = dayEnd(last.value); keep(); load();
  } }, field('Boshlanish sanasi', first), field('Tugash sanasi', last), h('button', { type: 'submit', class: 'btn btn-ghost' }, 'Davrni qoʻllash'));
  perSel.onchange = () => {
    custom.hidden = perSel.value !== 'custom';
    if (custom.hidden) { [from, to] = range(perSel.value); if (from != null) { first.value = tkDate(from); last.value = tkDate(to); } keep(); load(); } else first.focus();
  };
  const COLS = [['cap', 'Sigʻim'], ['residents', 'Band oʻrinlar'], ['free', 'Boʻsh oʻrinlar'], ['attPct', 'Davomat, %'], ['total', 'Jami murojaat'], ['done', 'Hal etilgan'], ['open', 'Ochiq'], ['late', 'Muddati oʻtgan']];
  const stateTag = x => h('span', { class: 'pill pill-' + PSTATE[x.state][0] }, PSTATE[x.state][1]);
  const sumOf = (l, k) => { const has = l.filter(x => x[k] != null); return has.length ? has.reduce((s, x) => s + x[k], 0) : null; };
  // Foiz faqat ikkala soni ham bor TTJlar boʻyicha: jami hal etilgan ÷ jami murojaat × 100
  const ratio = (l, a, b) => { const has = l.filter(x => x[a] != null && x[b] != null), t = sumOf(has, b); return t ? sumOf(has, a) / t * 100 : null; };
  // Davomat jamlanmaydi: har TTJ belgilangan talabalar soniga qarab oʻrtachalanadi (bitta TTJda ham shu qoida, demo.js officialSum)
  const attAll = l => { const has = l.filter(x => x.attPct != null && x.attN), N = has.reduce((s, x) => s + x.attN, 0); return N ? Math.round(has.reduce((s, x) => s + x.attPct * x.attN, 0) / N * 100) / 100 : null; };
  const totalOf = (l, k) => (k === 'attPct' ? attAll(l) : sumOf(l, k));
  function cellOf(k, v, p, fixed, x) {
    const txt = k === 'attPct' && v != null ? num(v) + '%' : num(v);
    return h('td', { 'data-l': COLS.find(c => c[0] === k)[1], class: k === 'total' ? 'group-start' : k === 'late' && v ? 'urg-urgent' : null }, x && v != null ? h('button', { class: 'num-link', type: 'button', 'aria-label': `${x.name}, ${COLS.find(c => c[0] === k)[1]}: ${txt}`, onclick: () => detail(x) }, txt) : txt, p != null ? h('small', null, pc(p)) : null, fixed ? h('small', null, 'Tuzatilgan') : null);
  }
  function drawTable(list) {
    const ok = list.filter(x => x.report), at = Math.max(0, ...ok.map(x => x.report.approvedAt));
    const cov = coverOf(ok), part = list.filter(x => x.near); if (from == null) lastKey = cov ? `oxirgi_${tkDate(cov.from)}_${tkDate(cov.to)}_${at}` : 'oxirgi';
    clear(meta, from == null ? null : h('b', null, period(from, to)), h('span', null, cov ? ['Hisobotlar qamrovi: ', h('b', null, period(cov.from, cov.to))] : from == null ? 'Tasdiqlangan hisobot yoʻq' : 'Bu davrda tugagan tasdiqlangan hisobot yoʻq'));
    // Taqqoslash: faqat ikkala davrda ham hisoboti bor TTJlar
    const both = ok.filter(x => x.total != null && x.done != null && x.prevTotal != null && x.prevDone != null);
    const a = ratio(both, 'done', 'total'), b = ratio(both, 'prevDone', 'prevTotal');
    const d = a == null || b == null ? null : Math.round((a - b) * 10) / 10;
    const late = sumOf(ok, 'late'), open = sumOf(ok, 'open'), res = sumOf(ok, 'residents'), cap = sumOf(ok, 'cap'), wait = list.filter(x => !x.report);
    // Raqam bosilsa: u qaysi rasmiy hisobotlardan yigʻilgani (har qator oʻsha TTJ hisobotini ochadi)
    const src = (title, val) => { const m = modal({ title, body: h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['TTJ', title, 'Hisobot davri'].map(t => h('th', { scope: 'col' }, t)))),
      h('tbody', null, [...ok].sort((x, y) => x.ttj - y.ttj).map(x => h('tr', null, h('td', { class: 'td-t' }, h('button', { class: 'record-link', type: 'button', onclick: () => { m.close(); detail(x); } }, x.name)), h('td', null, val(x)), h('td', null, period(Math.min(...x.report.used.map(u => u.from)), Math.max(...x.report.used.map(u => u.to)))))))) ) }); };
    clear(figures, statRow([
      ['Murojaatlar ijrosi', pc(ratio(ok, 'done', 'total')), { sub: d == null ? null : `oldingi ${from == null ? 'hisobotga' : 'davrga'} nisbatan ${d > 0 ? '+' : d < 0 ? '−' : ''}${num(Math.abs(d))} foiz bandi`, onclick: ok.length ? () => src('Murojaatlar ijrosi', x => `${pc(x.ijro)} (${num(x.done)} / ${num(x.total)})`) : null }],
      ['Muddati oʻtgan murojaat', late ?? '—', { sub: open == null ? null : `ochiq: ${num(open)}`, tone: late ? 'red' : null, onclick: ok.length ? () => src('Muddati oʻtgan murojaat', x => num(x.late)) : null }],
      ['Band oʻrinlar', res == null ? '—' : `${num(res)} / ${num(cap)}`, { sub: res == null ? null : pc(ratio(ok, 'residents', 'cap')) + ' band', onclick: ok.length ? () => src('Band oʻrinlar', x => `${num(x.residents)} / ${num(x.cap)}`) : null }],
      ['Tasdiqlangan hisobot', `${ok.length} / ${list.length}`, { sub: at ? `oxirgisi ${fmtDT(at)}` : null, href: '#/chain' }]]));
    // Barcha TTJ bitta jadvalda, raqam tartibida. Tasdiqlanmaganida son oʻrnida «—», bosqich ostida sababi turadi va u jamiga kirmaydi
    const stageOf = x => [h('span', null, STAGE[x.near?.stage || x.stage]), h('small', null, x.report ? (x.report.used.length > 1 ? `${x.report.used.length} hisobot: ` : '') + period(Math.min(...x.report.used.map(u => u.from)), Math.max(...x.report.used.map(u => u.to))) : whyOf(x) + (WHO[x.stage] === 'Tarbiyachi' ? `. Mas’ul: ${whoOf(x)}` : ''))];
    const row = x => h('tr', { class: x.report ? null : 'no-rep' }, h('td', { class: 'td-t' }, h('button', { class: 'record-link', type: 'button', 'aria-label': x.name + ' tafsilotini ochish', onclick: () => detail(x) }, x.name)),
      h('td', { 'data-l': 'Holat' }, stateTag(x)), h('td', { 'data-l': 'Hisobot bosqichi', class: 'stage' }, stageOf(x)), COLS.map(([k]) => cellOf(k, x[k], k === 'residents' && x.cap ? x.residents / x.cap * 100 : k === 'done' ? x.ijro : null, x.fixed.some(f => (FIELD[f] || f) === k), x)));
    // Telefon va planshet: har TTJ bitta ixcham qator, qolgani bosilganda ochiladi (jadval bilan bir xil ma’lumot)
    const val = (x, k, fixed) => [k === 'attPct' && x[k] != null ? num(x[k]) + '%' : num(x[k]), fixed ? h('small', null, ' Tuzatilgan') : null];
    const small = (name, x, mark, more, tail) => h('details', { class: 'pro-row', name: 'pro' }, h('summary', null, h('b', null, name), h('span', null, num(x.free)), h('span', null, num(x.open)), h('span', { class: x.late ? 'urg-urgent' : null }, num(x.late)), mark, icon('right')),
      h('div', { class: 'pro-more' }, h('dl', { class: 'kv' }, more, COLS.filter(([k]) => !['free', 'open', 'late'].includes(k)).map(([k, l]) => [h('dt', null, l), h('dd', null, val(x, k, x.fixed?.some(f => (FIELD[f] || f) === k)))])), tail));
    const sumX = Object.fromEntries(COLS.map(([k]) => [k, totalOf(ok, k)]));
    clear(compact, h('div', { class: 'pro-row pro-hd', 'aria-hidden': 'true' }, ['TTJ', 'Boʻsh oʻrin', 'Ochiq', 'Kechikkan', 'Tasdiq', ''].map(t => h('span', null, t))),
      [...list].sort((x, y) => x.ttj - y.ttj).map(x => small(x.name, x, h('span', { class: x.report ? 'yes' : 'no', role: 'img', 'aria-label': x.report ? 'Tasdiqlangan' : STAGE[x.stage], title: x.report ? 'Tasdiqlangan' : STAGE[x.stage] }, icon(x.report ? 'checkCircle' : 'clock')),
        [h('dt', null, 'Holat'), h('dd', null, stateTag(x)), h('dt', null, 'Hisobot bosqichi'), h('dd', { class: 'stage' }, stageOf(x))], h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => detail(x) }, 'Batafsil'))),
      small('Jami', sumX, h('span', null, `${ok.length}/${list.length}`), null, null));
    const miss = COLS.map(([k, l]) => [l, ok.filter(x => x[k] == null).length]).filter(([, n]) => n);
    clear(tableBox, compact, h('div', { class: 'tbl-wrap pro-wide', tabindex: 0, role: 'region', 'aria-label': 'TTJlar boʻyicha rasmiy koʻrsatkichlar' },
      h('table', { class: 'tbl report-ledger' }, h('thead', null, h('tr', null, ['TTJ', 'Holat', 'Hisobot bosqichi', ...COLS.map(c => c[1])].map((l, i) => h('th', { scope: 'col', class: i === 7 ? 'group-start' : null }, l)))),
        h('tbody', null, [...list].sort((x, y) => x.ttj - y.ttj).map(row)),
        h('tfoot', null, h('tr', null, h('td', { colspan: 3, class: 'td-t' }, `Jami · ${ok.length}/${list.length} TTJ tasdiqlangan`),
          COLS.map(([k]) => cellOf(k, totalOf(ok, k), !ok.length ? null : k === 'residents' ? ratio(ok, 'residents', 'cap') : k === 'done' ? ratio(ok, 'done', 'total') : null)))))),
      miss.length ? h('div', { class: 'table-caption' }, miss.map(([l, n]) => `«${l}» ${n} ta hisobotda yoʻq, jamiga kirmagan`).join('. ') + '.') : null,
      h('div', { class: 'table-caption' }, `${ruleOf(from)}.`, part.length ? ` ${part.length} ta TTJ hisoboti tanlangan davrdan keyin tugaydi, jamiga kirmadi.` : ''));
    const at2 = [...ok].sort((x, y) => x.ttj - y.ttj);
    csv.disabled = !ok.length;
    csv.onclick = () => { const K = Object.keys(REP_KEYS), row2 = x => [x.name, ...K.map(k => numCell(valOf(x, k))), x.fixed.map(k => REP_KEYS[k]).join(', '), x.report.used.map(u => period(u.from, u.to)).join('; '), fmtDT(x.report.approvedAt)];
      const sum = k => totalOf(ok, FIELD[k] || k);
      exportCSV(`rasmiy-hisobot_${fileOf(from, to)}`, ['TTJ', ...K.map(k => REP_KEYS[k]), 'Tuzatilgan', 'Hisobot davri', 'Tasdiqlangan'], [...[...list].sort((x, y) => x.ttj - y.ttj).map(x => (x.report ? row2(x) : [x.name, ...K.map(() => ''), '', '', x.near ? `Olinmagan: davrdan keyin tugaydi (${period(x.near.from, x.near.to)})` : `Tasdiqlanmagan: ${STAGE[x.stage].toLowerCase()}`])), [`Jami (${ok.length}/${list.length} TTJ)`, ...K.map(k => numCell(sum(k))), '', '', '']], [['Davr', titleOf(from, to)], ['Maqomi', 'Rasmiy, tasdiqlangan hisobotlar'], ['Hisoblash qoidasi', ruleOf(from)], ['Raqamlar qamrovi', period(cov.from, cov.to)], ...(wait.length ? [['Jamiga kirmagan', wait.map(x => `${x.name} (${STAGE[x.stage].toLowerCase()})`).join(', ')]] : []), []]); };
  }
  function load() {
    try { drawTable(api.ttjPeriod(from, to)); drawReview(); }
    catch (e) { clear(meta); clear(figures); clear(tableBox, failed(e, load)); }
  }
  function drawLeaves() {
    try {
      const l = api.leaveSummary();
      clear(leaves, h('dl', { class: 'kv' }, [['Dekan koʻrib chiqmoqda', l.pending], ['Tasdiqlangan', l.approved], ['Rad etilgan', l.rejected], ['Aniqlashtirishga qaytarilgan', l.info], ['Qaytish muddati oʻtgan', l.late], ['Maxfiy murojaatlar (ochiq / jami)', l.secret.open + ' / ' + l.secret.total]].map(([k, v]) => [h('dt', null, k), h('dd', null, v)])));
    } catch (e) { clear(leaves, failed(e, drawLeaves)); }
  }
  return {
    head: h('div', { class: 'stack' }, h('div', { class: 'toolbar pro-toolbar' }, h('label', { class: 'choice-select' }, 'Davr', perSel), meta), custom, figures),
    table: h('section', { class: 'card' }, h('div', { class: 'card-h sheet-heading' }, h('h2', null, 'TTJlar boʻyicha rasmiy hisobot'), csv), tableBox),
    review: fold('Davr boʻyicha xulosa', h('div', { class: 'form' }, field('Xulosa va koʻrsatma', note), h('div', { class: 'toolbar' }, reviewState, save))),
    leaves: fold('Kelib-ketish va maxfiy murojaatlar, hozirgi jami sonlar', leaves),
    reload: load, drawLeaves,
  };
}
// Fayldagi son: kasr vergul bilan, boʻsh qiymat boʻsh katak (0 emas)
const numCell = v => (v == null ? '' : String(v).replace('.', ','));

// ---------------- Bitta TTJ, tanlangan davr: faqat rasmiy hisobotlar ----------------
export function proTtj({ S, api, params, query }) {
  const n = +params.n, F = keepF('pro', { p: 'last', a: '', b: '' });
  const ymdOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s || ''), [from, to] = query.p === 'last' ? [null, null] : ymdOk(query.from) && ymdOk(query.to) ? [dayBase(query.from), dayEnd(query.to)] : savedRange(F);
  setTitle(ttjName(n));
  let x; try { x = api.ttjPeriod(from, to).find(t => t.ttj === n); } catch (e) { return h('div', { class: 'stack' }, pageHead(ttjName(n)), failed(e)); }
  if (!x) return h('div', { class: 'stack' }, pageHead(ttjName(n)), h('div', { class: 'card' }, empty('Bu TTJ boʻyicha rasmiy hisobot yoʻq')));
  const r = x.report, cov = coverOf([x]), [col, name] = PSTATE[x.state], kv = l => h('dl', { class: 'kv card-b' }, l.filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v || '—')]));
  const K = Object.keys(REP_KEYS), fixedOf = l => Object.fromEntries(l.map(k => [k, true]));
  const csv = () => exportCSV(`${x.name}_rasmiy_${fileOf(from, to)}`, ['Hisobot davri', 'Tasdiqlangan', ...K.map(k => REP_KEYS[k]), 'Tuzatilgan'],
    [...r.used.map(u => [period(u.from, u.to), fmtDT(u.approvedAt), ...K.map(k => numCell(u.v[k])), u.fixed.map(k => REP_KEYS[k]).join(', ')]), ['Davr boʻyicha', fmtDT(r.approvedAt), ...K.map(k => numCell(valOf(x, k))), x.fixed.map(k => REP_KEYS[k]).join(', ')]],
    [['TTJ', x.name], ['Davr', titleOf(from, to)], ['Maqomi', 'Rasmiy, tasdiqlangan'], ['Hisoblash qoidasi', ruleOf(from)], ['Raqamlar qamrovi', period(cov.from, cov.to)], []]);
  return h('div', { class: 'stack' },
    pageHead(x.name, r ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: csv }, 'CSV yuklab olish') : null, h('a', { class: 'btn btn-primary', href: '#/tasks?ttj=' + n }, 'Topshiriq berish')),
    h('div', { class: 'toolbar pro-toolbar' }, h('div', { class: 'pro-meta' }, h('b', null, from == null ? cov ? `Oxirgi hisobot: ${period(cov.from, cov.to)}` : LAST : period(from, to)), h('span', { class: 'pill pill-' + col }, name), r ? h('span', { class: 'small muted' }, `Tasdiqlangan: ${fmtDT(r.approvedAt)}`) : null), h('a', { class: 'btn-link', href: '#/' }, 'TTJlar roʻyxatiga qaytish')),
    r ? [h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Rasmiy koʻrsatkichlar')), h('div', { class: 'card-b' }, repNums({ snap: Object.fromEntries(K.map(k => [k, valOf(x, k)])), corr: {} }, { fixed: fixedOf(x.fixed) }))),
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, from == null ? 'Oxirgi rasmiy hisobot' : 'Shu davrga kirgan rasmiy hisobotlar')), h('div', { class: 'tbl-wrap stackable', tabindex: 0 }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Hisobot davri', 'Tasdiqlangan', 'Jami murojaat', 'Hal etilgan', 'Ochiq', 'Muddati oʻtgan', 'Davomat'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', null, r.used.map(u => h('tr', null, h('td', { class: 'td-t' }, h('a', { class: 'record-link', href: '#/chain?id=' + u.id }, period(u.from, u.to))), h('td', { 'data-l': 'Tasdiqlangan' }, fmtDT(u.approvedAt)), [['reqTotal', 'Jami murojaat'], ['reqDone', 'Hal etilgan'], ['reqOpen', 'Ochiq'], ['reqLate', 'Muddati oʻtgan'], ['attPct', 'Davomat']].map(([k, l]) => h('td', { 'data-l': l }, showRep(k, u.v[k])))))))),
        h('div', { class: 'table-caption' }, `${ruleOf(from)}.`, r.skipped ? ` ${r.skipped} ta hisobot hisobga olinmagan: davri boshqasi bilan ustma-ust.` : '')),
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Xulosa')), kv([['Muammo', r.issues || 'Koʻrsatilmagan'], ['Kerakli qaror', r.help || 'Soʻralmagan'], r.note && ['Admin izohi', r.note], ['Mas’ul', x.resp], x.stage === 'revising' ? ['Hisobot bosqichi', STAGE.revising] : null, x.pending ? ['Yangi hisobot', STAGE[x.pending]] : null]))]
      : h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, from == null ? 'Tasdiqlangan hisobot hali yoʻq' : x.near ? 'Bu davrda tugagan hisobot yoʻq' : 'Bu davr uchun tasdiqlangan hisobot yoʻq')), kv([['Sabab', whyOf(x)], x.near ? null : ['Mas’ul bosqich', whoOf(x)], ['Hisobot bosqichi', STAGE[x.stage]]])));
}
