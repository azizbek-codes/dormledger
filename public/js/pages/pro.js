// Prorektor: tanlangan davrdagi rasmiy (tasdiqlangan) hisobotlar jadvali, qator tafsiloti, davr xulosasi.
// Raqamlar api.ttjPeriod dan: qaysi hisobot kirishi, ustma-ust davrlar va oʻrinlar qoidasi oʻsha yerda yozilgan.
import { h, clear } from '../core/dom.js';
import { HOLAT, names } from '../data/holat.js';
import { failed, toast, busy, modal, field, fold, statRow } from '../core/ui.js';
import { inp, area, sel, fmtDate, fmtDT, dmy, dayEnd, keepF, saveF, num } from './kit.js';
import { DAY, tkDate, dayBase } from '../data/model.js';

// Holat qoidasi: ijro 80% va yuqori — me’yorida, 65–80% — e’tibor kerak, undan past yoki 5+ kechikkan — muammoli
const PWHY = { ok: 'ijro 80% va undan yuqori', warn: 'ijro 65–80%', bad: 'ijro 65% dan past yoki 5 va undan koʻp murojaat kechikkan', gray: 'admin tasdiqlagan hisobot yoʻq, jamiga kirmaydi', nodata: 'hisobotda murojaat soni yoʻq' };
export const PSTATE = Object.fromEntries(Object.keys(PWHY).map(k => { const [t, c] = HOLAT.ttj[k] || HOLAT.ttj.none; return [k, [c, k === 'nodata' ? 'Ma’lumot toʻliq emas' : t, PWHY[k]]]; }));
export const STAGE = { ...names('report'), draft: HOLAT.report.none[0], revising: 'Tasdiqlangan, tuzatish koʻrilmoqda' };
export const PERIODS = [['day', 'Bugun'], ['week', 'Oxirgi 7 kun'], ['month', 'Shu oy'], ['quarter', 'Shu chorak'], ['year', 'Shu yil'], ['custom', 'Ixtiyoriy davr']];
const pc = v => (v == null ? '—' : num(v, 1) + '%');

// Davr chegarasi Toshkent kuni boʻyicha: boshlanish kuni 00:00 dan tugash kuni 23:59 gacha
export function range(period, now = Date.now()) {
  const today = tkDate(now), start = dayBase(today), end = start + DAY - 1, [year, month] = today.split('-');
  if (period === 'day') return [start, end];
  if (period === 'week') return [start - 6 * DAY, end];
  const m = period === 'year' ? '01' : period === 'quarter' ? String(Math.floor((+month - 1) / 3) * 3 + 1).padStart(2, '0') : month;
  return [dayBase(`${year}-${m}-01`), end];
}

export function proSection({ api }) {
  const F = keepF('pro', { p: 'month', a: '', b: '' });
  let [from, to] = F.p === 'custom' && F.a && F.b ? [dayBase(F.a), dayEnd(F.b)] : range(F.p === 'custom' ? (F.p = 'month') : F.p);
  const tableBox = h('div'), figures = h('div'), waitBox = h('div'), meta = h('div', { class: 'pro-meta' });
  const reviewState = h('span', { class: 'small muted' }), leaves = h('div');
  const note = area({ rows: 3, maxlength: 2000, placeholder: 'Xulosa va koʻrsatma' });
  const key = () => tkDate(from) + '_' + tkDate(to);
  let reviewKey = '', savedText = '';
  const save = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => busy(save, async () => {
    await api.saveProReview(key(), note.value); savedText = note.value; toast('Xulosa saqlandi'); drawReview();
  }).catch(() => {}) }, 'Xulosani saqlash');
  function drawReview() {
    const review = api.proReview(key());
    if (reviewKey !== key() || note.value === savedText) { savedText = review?.text || ''; note.value = savedText; reviewKey = key(); }
    reviewState.textContent = review ? 'Koʻrib chiqilgan: ' + fmtDT(review.at) : 'Hali koʻrib chiqilmagan';
  }
  const period = sel(PERIODS, F.p);
  const first = inp({ type: 'date', value: tkDate(from), required: true }), last = inp({ type: 'date', value: tkDate(to), required: true });
  const keep = () => { Object.assign(F, { p: period.value, a: first.value, b: last.value }); saveF('pro', F); };
  const custom = h('form', { class: 'filter-row', hidden: F.p !== 'custom', novalidate: true, onsubmit: e => {
    e.preventDefault();
    if (!first.value || !last.value) return toast('Ikkala sanani ham tanlang.', 'bad');
    if (first.value > last.value) return toast('Tugash sanasi boshlanish sanasidan oldin boʻlishi mumkin emas.', 'bad');
    from = dayBase(first.value); to = dayEnd(last.value); keep(); load();
  } }, field('Boshlanish sanasi', first), field('Tugash sanasi', last), h('button', { type: 'submit', class: 'btn btn-ghost' }, 'Davrni qoʻllash'));
  period.onchange = () => {
    custom.hidden = period.value !== 'custom';
    if (custom.hidden) { [from, to] = range(period.value); first.value = tkDate(from); last.value = tkDate(to); keep(); load(); } else first.focus();
  };
  const COLS = [['cap', 'Sigʻim'], ['residents', 'Band oʻrinlar'], ['free', 'Boʻsh oʻrinlar'], ['total', 'Jami murojaat'], ['done', 'Hal etilgan'], ['open', 'Ochiq'], ['late', 'Muddati oʻtgan']];
  const stateTag = x => h('span', { class: 'pill pill-' + PSTATE[x.state][0], title: PSTATE[x.state][2] }, PSTATE[x.state][1]);
  const sumOf = (l, k) => { const has = l.filter(x => x[k] != null); return has.length ? has.reduce((s, x) => s + x[k], 0) : null; };
  // Foiz faqat ikkala soni ham bor TTJlar boʻyicha: jami hal etilgan ÷ jami murojaat × 100
  const ratio = (l, a, b) => { const has = l.filter(x => x[a] != null && x[b] != null), t = sumOf(has, b); return t ? sumOf(has, a) / t * 100 : null; };
  function cellOf(k, v, p) {
    return h('td', { 'data-l': COLS.find(c => c[0] === k)[1], class: ['cap', 'free'].includes(k) ? 'td-x' : k === 'total' ? 'group-start' : k === 'late' && v ? 'urg-urgent' : null }, num(v), p != null ? h('small', null, pc(p)) : null);
  }
  function drawTable(list) {
    const ok = list.filter(x => x.report), at = Math.max(0, ...ok.map(x => x.report.approvedAt));
    clear(meta, h('b', null, `${dmy(from)} – ${dmy(to)}`));
    // Taqqoslash: faqat ikkala davrda ham hisoboti bor TTJlar
    const both = ok.filter(x => x.total != null && x.done != null && x.prevTotal != null && x.prevDone != null);
    const a = ratio(both, 'done', 'total'), b = ratio(both, 'prevDone', 'prevTotal');
    const d = a == null || b == null ? null : Math.round((a - b) * 10) / 10;
    const late = sumOf(ok, 'late'), open = sumOf(ok, 'open'), res = sumOf(ok, 'residents'), cap = sumOf(ok, 'cap'), wait = list.filter(x => !x.report);
    clear(figures, statRow([
      ['Murojaatlar ijrosi', pc(ratio(ok, 'done', 'total')), { sub: d == null ? null : `oldingi davrga nisbatan ${d > 0 ? '+' : d < 0 ? '−' : ''}${num(Math.abs(d))} foiz bandi` }],
      ['Muddati oʻtgan murojaat', late ?? '—', { sub: open == null ? null : `ochiq: ${num(open)}`, tone: late ? 'red' : null }],
      ['Band oʻrinlar', res == null ? '—' : `${num(res)} / ${num(cap)}`, { sub: res == null ? null : pc(ratio(ok, 'residents', 'cap')) + ' band' }],
      ['Tasdiqlangan hisobot', `${ok.length} / ${list.length}`, { sub: at ? `oxirgisi ${fmtDT(at)}` : null }]]));
    clear(waitBox, wait.length ? h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Hisobot kutilmoqda')), h('div', { class: 'today-list' }, wait.map(x => h('div', { class: 'today-i' }, h('button', { class: 'today-t record-link', type: 'button', onclick: () => detail(x) }, h('b', null, x.name), h('span', { class: 'small muted' }, x.resp || 'Tarbiyachi biriktirilmagan')), h('span', { class: 'pill pill-gray' }, STAGE[x.stage]))))) : null);
    const row = x => h('tr', null, h('td', { class: 'td-t' }, h('button', { class: 'record-link', type: 'button', 'aria-label': x.name + ' tafsilotini ochish', onclick: () => detail(x) }, x.name)),
      h('td', { 'data-l': 'Holat' }, stateTag(x)), h('td', { class: 'td-x' }, STAGE[x.stage]), COLS.map(([k]) => cellOf(k, x[k], k === 'residents' && x.cap ? x.residents / x.cap * 100 : k === 'done' ? x.ijro : null)));
    const miss = COLS.map(([k, l]) => [l, ok.filter(x => x[k] == null).length]).filter(([, n]) => n);
    clear(tableBox, h('div', { class: 'tbl-wrap stackable', tabindex: 0, role: 'region', 'aria-label': 'TTJlar boʻyicha rasmiy koʻrsatkichlar' },
      h('table', { class: 'tbl report-ledger' }, h('thead', null, h('tr', null, ['TTJ', 'Holat', 'Hisobot bosqichi', ...COLS.map(c => c[1])].map((l, i) => h('th', { scope: 'col', class: i === 6 ? 'group-start' : null }, l)))),
        h('tbody', null, [...ok].sort((x, y) => x.ttj - y.ttj).map(row)),
        h('tfoot', null, h('tr', null, h('td', { colspan: 3, class: 'td-t' }, `Jami · ${ok.length}/${list.length} TTJ tasdiqlangan`),
          COLS.map(([k]) => cellOf(k, sumOf(ok, k), !ok.length ? null : k === 'residents' ? ratio(ok, 'residents', 'cap') : k === 'done' ? ratio(ok, 'done', 'total') : null)))))),
      miss.length ? h('div', { class: 'table-caption' }, miss.map(([l, n]) => `«${l}» ${n} ta hisobotda yoʻq, jamiga kirmagan`).join('. ') + '.') : null,
      null);
  }
  function detail(x) {
    const kv = (name, value) => [h('dt', null, name), h('dd', null, value ?? '—')], r = x.report;
    const m = modal({ title: x.name, wide: true, body: h('div', { class: 'stack' }, h('div', { class: 'row' }, stateTag(x), h('span', { class: 'small muted' }, STAGE[x.stage])),
      h('dl', { class: 'kv' },
        kv('Muammo', r ? r.issues || 'Koʻrsatilmagan' : 'Bu davr uchun tasdiqlangan hisobot yoʻq'), kv('Mas’ul', x.resp || 'Biriktirilmagan'),
        kv('Muddat', x.oldestDue ? `Eng eski kechikkan murojaat: ${fmtDate(x.oldestDue)}` : 'Kechikkan murojaat yoʻq'), kv('Kerakli qaror', r ? r.help || 'Soʻralmagan' : '—'),
        x.repeat ? kv('Koʻp takrorlangan muammo', `${x.repeat.name}: hozir ${x.repeat.n} ta ochiq murojaat`) : null),
      r ? h('section', null, h('h3', null, 'Rasmiy raqamlar'), h('dl', { class: 'kv' }, kv('Hisobot davri', r.used.map(u => `${dmy(u.from)} – ${dmy(u.to)} (tasdiq: ${fmtDT(u.approvedAt)})`).join('; ')),
        kv('Murojaatlar ijrosi', x.total ? `${num(x.done)} / ${num(x.total)}, ${pc(x.ijro)}` : x.total === 0 ? 'Murojaat boʻlmagan' : '—'), kv('Bandlik', x.cap ? `${num(x.residents)} / ${num(x.cap)}, ${pc(100 * x.residents / x.cap)}` : '—'),
        r.note ? kv('Admin izohi', r.note) : null, r.skipped ? kv('Hisobga olinmagan', `${r.skipped} ta hisobot: davri boshqasi bilan ustma-ust`) : null, x.pending ? kv('Yangi hisobot', STAGE[x.pending]) : null)) : null),
      actions: [h('a', { class: 'btn btn-ghost', href: '#/ttj/' + x.ttj, onclick: () => m.close() }, 'TTJ ma’lumotini ochish'),
        h('a', { class: 'btn btn-primary', href: '#/tasks?ttj=' + x.ttj, onclick: () => m.close() }, 'Topshiriq berish')] });
  }
  function load() {
    try { drawTable(api.ttjPeriod(from, to)); drawReview(); }
    catch (e) { clear(meta); clear(figures); clear(waitBox); clear(tableBox, failed(e, load)); }
  }
  function drawLeaves() {
    try {
      const l = api.leaveSummary();
      clear(leaves, h('dl', { class: 'kv' }, [['Dekan koʻrib chiqmoqda', l.pending], ['Tasdiqlangan', l.approved], ['Rad etilgan', l.rejected], ['Aniqlashtirishga qaytarilgan', l.info], ['Qaytish muddati oʻtgan', l.late], ['Maxfiy murojaatlar (ochiq / jami)', l.secret.open + ' / ' + l.secret.total]].map(([k, v]) => [h('dt', null, k), h('dd', null, v)])));
    } catch (e) { clear(leaves, failed(e, drawLeaves)); }
  }
  return {
    head: h('div', { class: 'stack' }, h('div', { class: 'toolbar pro-toolbar' }, h('label', { class: 'choice-select' }, 'Davr', period), meta), custom, figures),
    table: h('section', { class: 'card' }, h('div', { class: 'card-h sheet-heading' }, h('h2', null, 'TTJlar boʻyicha rasmiy hisobot')), tableBox),
    wait: waitBox,
    review: fold('Davr boʻyicha xulosa', h('div', { class: 'form' }, field('Xulosa va koʻrsatma', note), h('div', { class: 'toolbar' }, reviewState, save))),
    leaves: fold('Kelib-ketish va maxfiy murojaatlar (jami sonlar)', leaves),
    reload: load, drawLeaves,
  };
}
