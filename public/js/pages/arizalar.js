// Kelib-ketish arizalari: talaba shablon boʻyicha yozadi → fakultet dekani tasdiqlaydi → tarbiyachi koʻradi (tasdiqlamaydi).
import { h, clear } from '../core/dom.js';
import { binBtn, isPower } from './bin.js';
import { HOLAT } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, fold, setTitle, modal, pageHead, taskDone, confirmDlg, fitTabs } from '../core/ui.js';
import { ttjName, TTJS, dayBase, DAY, leaveLate, leaveOut, leaveUnknown, normQ } from '../data/model.js';
import { setQuery } from '../core/router.js';
import { fmtDT, inp, area, sel, parseLocal, ymdhm, keepF, saveF, dmy, pillOf } from './kit.js';

export const ST = HOLAT.leave;
// Turniket ulangan TTJda (l.gate) holat chiqish/kirish hodisasidan, qolganlarida sana oraligʻidan olinadi
export const isOut = leaveOut, isLate = leaveLate;
const notLeft = (l, now = Date.now()) => l.gate && l.status === 'approved' && !l.exitAt && l.from <= now;
const d2 = dmy;

export default function arizalar(ctx) {
  setTitle('Kelib-ketish arizalari');
  const r = ctx.S.user.role;
  if (r === 'student') return studentView(ctx);
  if (r === 'dean') return deanView(ctx);
  return ttjView(ctx);
}

// Ariza kartasi (hamma uchun umumiy)
// Talaba uchun bosqichlar: yuborildi → dekanda → tasdiqlandi
function stages(l) {
  if (l.status === 'cancelled') return null;
  const no = l.status === 'rejected', back = l.status === 'info', yes = l.status === 'approved', at = (l.history || []).at(-1)?.at;
  const st = [['Yuborildi', 'done', l.createdAt], [back ? 'Dekan qaytardi' : 'Dekanda', yes || no ? 'done' : 'cur', back ? at : 0], [no ? 'Rad etildi' : 'Tasdiqlandi', yes ? 'done' : no ? 'bad' : '', yes || no ? l.decidedAt || at : 0]];
  return h('ol', { class: 'steps' }, st.map(([t, c, x], i) => h('li', { class: c || null }, h('span', { class: 'steps-dot' }, c === 'done' ? icon('check') : c === 'bad' ? icon('x') : i + 1), h('span', { class: 'steps-l' }, t), h('span', { class: 'steps-t' }, x ? fmtDT(x) : ''))));
}
function leaveCard(l, { full, actions, quick, own = false, compact = false } = {}) {
  const late = isLate(l), out = isOut(l), wait = notLeft(l);
  const who = own ? h('b', null, `${fmtDT(l.from)} – ${fmtDT(l.to)}`) : h('div', null, h('b', null, l.name), h('div', { class: 'small muted' },
    [ttjName(l.ttj), l.room && `${l.room}-xona`, l.group].filter(Boolean).join(', ')));
  const state = pillOf('leave', leaveUnknown(l) ? 'unknown' : late ? 'late' : out ? 'away' : wait ? 'wait' : l.returnedAt ? 'back' : l.status);
  const dates = h('div', { class: 'leave-range small' }, `${fmtDT(l.from)} – ${fmtDT(l.to)}`);
  const body = h('div', { class: 'card-b stack leave' },
    compact ? null : h('div', { class: 'row between' }, who, state), compact || own ? null : dates, own ? stages(l) : null,
    h('div', { class: 'small' }, h('b', null, 'Maqsad: '), l.purpose),
    l.gate && l.status === 'approved' ? h('div', { class: 'small leave-gate' }, icon('activity'), `Turniket: chiqdi ${l.exitAt ? fmtDT(l.exitAt) : '—'}, kirdi ${l.returnedAt ? fmtDT(l.returnedAt) : '—'}`) : null,
    full ? h('dl', { class: 'kv' }, [['Telefon', l.phone], ['Ota-onasi', l.parentPhone]].map(([k, v]) => [h('dt', null, k), h('dd', null, v ? h('a', { href: 'tel:' + v.replace(/[^\d+]/g, '') }, v) : '—')])) : null,
    l.deanNote ? h('div', { class: 'small' }, h('b', null, 'Dekan izohi: '), l.deanNote) : null,
    full ? h('details', { class: 'leave-text', open: compact }, h('summary', null, 'Ariza matni va tarix'), h('pre', null, l.text || '—'),
      h('ul', { class: 'small muted' }, (l.history || []).map(x => h('li', null, `${fmtDT(x.at)}, ${x.by}: ${x.text}`)))) : null,
    actions ? h('div', { class: 'row' }, actions) : null);
  return compact ? h('details', { 'data-leave': l.id }, h('summary', { class: 'lv' }, who, dates, h('div', { class: 'small lv-why' }, l.purpose), h('div', { class: 'row lv-act' }, quick, state), icon('right')), body)
    : h('section', { class: 'card' }, body);
}

// o: { init — havoladan kelgan yorliq, onPick(k) — tanlov oʻzgarganda, task(k) — roʻyxat boʻsh boʻlganda koʻrsatiladigan element }
function tabbed(groups, names, render, compact = false, o = {}) {
  let tab = groups[o.init] ? o.init : Object.keys(groups)[0], data = [], ready = false, any = false; const pick = k => { tab = k; o.onPick?.(k); draw(); };
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), body = h('div', { class: 'stack' }, loading(3));
  const draw = () => {
    const opened = new Set([...body.querySelectorAll('details[data-leave][open]')].map(el => el.dataset.leave));
    const go = k => { pick(k); tabs.querySelector('[aria-selected="true"]')?.focus(); }, n = k => h('span', { class: 'cnt' }, data.filter(groups[k]).length);
    clear(tabs, o.main ? fitTabs(Object.keys(groups).map(k => [k, names[k], n(k)]), tab, go, o.main, 'Boshqa holatlar') : Object.keys(groups).map(k => h('button', { class: tab === k ? 'on' : null, role: 'tab', 'aria-selected': String(tab === k), onclick: () => go(k) }, names[k], n(k))));
    const l = data.filter(groups[tab]);
    const items = l.map(render);
    if (compact) for (const el of items) el.open = opened.has(el.dataset.leave);
    clear(body, l.length ? (compact ? h('div', { class: 'leave-inbox' }, items) : items) : h('div', { class: 'card' }, o.task?.(tab) || (any ? empty('Bu holatdagi arizalar yoʻq') : empty('Hali ariza yoʻq', o.none || 'Talaba ariza yuborganda shu yerda koʻrinadi.'))));
  };
  return { el: h('div', { class: 'stack' }, tabs, body), pick, set: (d, total = d.length) => { const first = !ready; ready = true; data = d; any = total > 0; if (first && !groups[o.init] && tab === 'late' && !d.some(groups.late)) tab = Object.keys(groups).find(k => d.some(groups[k])) || tab; draw(); } };
}

// ---------------- Talaba ----------------
function studentView({ S, api }) {
  const u = S.user;
  const list = h('div', { class: 'stack' }, loading(2));
  const stop = api.watchLeaves(l => {
    clear(list, l.length ? l.map(x => leaveCard(x, { own: true, actions: [
      x.status === 'info' ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => editDlg(x) }, 'Tuzatib qayta yuborish') : null,
      ['pending', 'info'].includes(x.status) ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.cancelLeave(x.id)).then(() => toast('Bekor qilindi')) }, 'Bekor qilish') : null,
      x.status === 'approved' && !x.gate && !x.returnedAt && x.from <= Date.now() ? h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.returnedLeave(x.id)).then(() => toast('Qaytganingiz qayd etildi')) }, 'Qaytdim') : null] }))
      : h('div', { class: 'card' }, empty('Hali ariza yoʻq', 'Yuborgan arizangiz va dekan qarori shu yerda koʻrinadi.', h('button', { class: 'btn btn-primary', type: 'button', onclick: newDlg }, icon('plus'), 'Ariza yozish'))));
  });
  function editDlg(x) {
    const t = area({ rows: 12, value: x.text }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qayta yuborish');
    const m = modal({ title: 'Arizani tuzatish', wide: true, body: h('div', { class: 'form' }, x.deanNote ? h('p', { class: 'quote' }, h('b', null, 'Dekan: '), x.deanNote) : null, field('Ariza matni', t)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.resubmitLeave(x.id, t.value); m.close(); toast('Qayta yuborildi'); });
  }
  // Yangi ariza: forma → shablonga qoʻyiladi → «Tasdiqlaysizmi yoki oʻzgartirish kerakmi?» → yuborish
  function newDlg() {
    const now = Date.now(), x = u.hemis || {};
    const from = inp({ type: 'datetime-local', value: ymdhm(now + 864e5) }), to = inp({ type: 'datetime-local', value: ymdhm(now + 3 * 864e5) });
    const purpose = inp({ maxlength: 200, placeholder: 'Masalan: oilaviy tadbir' }), phone = inp({ type: 'tel', value: u.phone || '', placeholder: '+998' }), parent = inp({ type: 'tel', placeholder: '+998' });
    const body = h('div', { class: 'form' },
      h('div', { class: 'kv-line small muted' }, `${u.name}, ${x.faculty || ''}, ${x.group || ''}, ${ttjName(u.ttj)}, ${u.room}-xona`),
      h('div', { class: 'form-2' }, field('Ketish', from), field('Qaytish', to)), field('Ketishdan maqsad', purpose),
      h('div', { class: 'form-2' }, field('Telefoningiz', phone), field('Ota-onangiz telefoni', parent)));
    const next = h('button', { class: 'btn btn-primary', type: 'button' }, 'Arizani koʻrish');
    const m = modal({ title: 'Kelib-ketish arizasi', wide: true, body, actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), next] });
    next.onclick = () => {
      const f = parseLocal(from.value), t = parseLocal(to.value);
      if (!(f < t)) return toast('Qaytish sanasi ketish sanasidan keyin boʻlsin.', 'bad');
      if (purpose.value.trim().length < 3) return toast('Ketish maqsadini yozing.', 'bad');
      if (phone.value.trim().length < 7 || parent.value.trim().length < 7) return toast('Telefon raqamlarini yozing.', 'bad');
      const fill = { fio: u.name, fakultet: x.faculty || '', kurs: x.course || '', guruh: x.group || '', ttj: ttjName(u.ttj), xona: u.room, sana_dan: d2(f), sana_gacha: d2(t),
        maqsad: purpose.value.trim(), telefon: phone.value.trim(), ota_ona_tel: parent.value.trim(), dekan: api.deanOf(x.faculty || ''), bugun: d2(Date.now()) };
      const text = api.leaveTemplate().replace(/\{(\w+)\}/g, (all, k) => (k in fill ? String(fill[k]) : all));
      const ta = area({ rows: 14, value: text, readonly: true, class: 'input leave-pre' });
      const edit = h('button', { class: 'btn btn-ghost', type: 'button' }, icon('edit'), 'Oʻzgartirish');
      const send = h('button', { class: 'btn btn-primary', type: 'button' }, icon('check'), 'Tasdiqlab yuborish');
      edit.onclick = () => { ta.readOnly = false; ta.focus(); edit.disabled = true; };
      clear(body, h('p', null, h('b', null, 'Arizani tasdiqlaysizmi yoki oʻzgartirish kerakmi?')), ta);
      clear(next.parentElement, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), edit, send);
      send.onclick = () => busy(send, async () => {
        await api.createLeave({ from: f, to: t, purpose: purpose.value, phone: phone.value, parentPhone: parent.value, text: ta.value });
        m.close(); toast('Ariza dekanga yuborildi');
      });
    };
  }
  const el = h('div', { class: 'stack' },
    pageHead('Kelib-ketish arizalari', h('button', { class: 'btn btn-primary', type: 'button', onclick: newDlg }, icon('plus'), 'Ariza yozish')),
    list);
  return { el, stop };
}

// ---------------- Dekan ----------------
function deanView({ S, api }) {
  const now = () => Date.now();
  const t = tabbed({
    pending: l => l.status === 'pending', out: l => isOut(l, now()), late: l => isLate(l, now()),
    approved: l => l.status === 'approved', info: l => l.status === 'info', rejected: l => l.status === 'rejected',
  }, { pending: 'Kutilayotgan', out: 'Hozir tashqarida', late: 'Qaytmaganlar', approved: 'Tasdiqlangan', info: 'Qaytarilgan', rejected: 'Rad etilgan' },
  l => leaveCard(l, { full: true, compact: true, quick: l.status === 'pending' ? h('button', { class: 'btn btn-ghost btn-sm lv-ok', type: 'button', onclick: e => { e.preventDefault(); approve(l, e.currentTarget); } }, 'Tasdiqlash') : null, actions: l.status === 'pending' ? [
    h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: e => approve(l, e.currentTarget) }, icon('check'), 'Tasdiqlash'),
    h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => reasonDlg(l, 'info') }, 'Aniqlashtirishga qaytarish'),
    h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => reasonDlg(l, 'reject') }, 'Rad etish')] : null }), true, { main: ['pending'] });
  // Qaror faqat shu oynadagi tasdiqdan keyin yuboriladi: bekor qilinsa soʻrov ketmaydi
  async function approve(l, b) {
    if (b.disabled || !await confirmDlg({ title: 'Ariza tasdiqlansinmi?', text: `${l.name}, ${ttjName(l.ttj)}. ${fmtDT(l.from)} – ${fmtDT(l.to)}`, ok: 'Tasdiqlash' })) return;
    busy(b, () => api.decideLeave(l.id, 'approve')).then(() => toast('Tasdiqlandi')).catch(() => {});
  }
  function reasonDlg(l, action) {
    const ta = area({ maxlength: 300, placeholder: action === 'reject' ? 'Rad etish sababi' : 'Nimani aniqlashtirish kerak' }), b = h('button', { class: 'btn ' + (action === 'reject' ? 'btn-danger' : 'btn-primary'), type: 'button' }, action === 'reject' ? 'Rad etish' : 'Qaytarish');
    const m = modal({ title: action === 'reject' ? 'Rad etish' : 'Aniqlashtirishga qaytarish', body: h('div', { class: 'form' }, field('Sabab', ta)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.decideLeave(l.id, action, ta.value); m.close(); toast(action === 'reject' ? 'Ariza rad etildi' : 'Aniqlashtirishga qaytarildi'); }).catch(() => {});
  }
  // Filtrlar: talaba yoki guruh, TTJ, sana oraligʻi (ariza davri kesishsa), saralash
  let raw = [];
  const F = keepF('dean', { q: '', ttj: '', from: '', to: '', sort: 'new' });
  const apply = () => {
    saveF('dean', F); drawChips();
    const a = F.from ? dayBase(F.from) : 0, b = F.to ? dayBase(F.to) + DAY - 1 : Infinity;
    const l = raw.filter(x => (!F.q || normQ(`${x.name} ${x.group || ''}`).includes(normQ(F.q))) && (!F.ttj || String(x.ttj) === F.ttj) && x.to >= a && x.from <= b);
    const by = { new: (x, y) => (y.createdAt || 0) - (x.createdAt || 0), from: (x, y) => x.from - y.from, back: (x, y) => x.to - y.to, name: (x, y) => x.name.localeCompare(y.name) }[F.sort];
    t.set(l.sort(by), raw.length);
  };
  const dateFilter = (key, label) => field(label, inp({ type: 'date', value: F[key], onchange: e => {
    const v = e.target.value;
    if (v && (key === 'from' ? F.to && v > F.to : F.from && v < F.from)) {
      e.target.value = F[key]; return toast('Tugash sanasini boshlanish sanasidan keyin yoki shu kunga qoʻying.', 'bad');
    }
    F[key] = v; apply();
  } }));
  const bar = h('div', { class: 'filter-row' }), chips = h('div', { class: 'applied' });
  const SORT = [['new', 'Yangi arizalar avval'], ['from', 'Ketish sanasi boʻyicha'], ['back', 'Qaytish sanasi boʻyicha'], ['name', 'Ism boʻyicha']];
  const drawBar = () => clear(bar,
    field('Talaba yoki guruh', inp({ type: 'search', value: F.q, placeholder: 'Ism yoki guruh', oninput: e => { F.q = e.target.value.trim().toLowerCase(); apply(); } })),
    field('TTJ', sel([['', 'Barcha TTJlar'], ...TTJS.map(n => [String(n), ttjName(n)])], F.ttj, { onchange: e => { F.ttj = e.target.value; apply(); } })),
    fold('Qoʻshimcha filtrlar', h('div', { class: 'filter-row' }, dateFilter('from', 'Boshlanish sanasi'), dateFilter('to', 'Tugash sanasi'),
      field('Tartib', sel(SORT, F.sort, { onchange: e => { F.sort = e.target.value; apply(); } }))), Boolean(F.from || F.to || F.sort !== 'new')));
  // Qoʻllangan filtrlar har doim koʻrinadi va bitta tugma bilan tozalanadi
  const drawChips = () => { const l = [F.q && `Qidiruv: ${F.q}`, F.ttj && ttjName(+F.ttj), F.from && `${dmy(dayBase(F.from))} dan`, F.to && `${dmy(dayBase(F.to))} gacha`].filter(Boolean);
    clear(chips, l.length ? [h('span', { class: 'small muted' }, 'Filtr: ' + l.join(', ')), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { Object.assign(F, { q: '', ttj: '', from: '', to: '', sort: 'new' }); drawBar(); apply(); } }, 'Filtrni tozalash')] : null); };
  drawBar();
  const stop = api.watchLeaves(l => { raw = l; apply(); });
  return { el: h('div', { class: 'stack' }, pageHead('Kelib-ketish arizalari', h('span', { class: 'updated' }, `${S.user.faculty} fakulteti`)), bar, chips, t.el), stop };
}

// ---------------- Tarbiyachi (faqat koʻradi) va yuqori rollar ----------------
function ttjView({ S, api, query }) {
  const now = () => api.now(), NM = { late: 'Qaytmaganlar', out: 'Hozir tashqarida', soon: 'Ketadiganlar', back: 'Qaytganlar', all: 'Barchasi' };
  // Yorliq manzilda turadi (?f=late): yangilanganda ham, vazifadan kelganda ham oʻsha roʻyxat
  let task = query?.v === '1'; const note = h('div', { class: 'applied' });
  const mark = k => clear(note, k && k !== 'all' ? [h('span', { class: 'small' }, 'Filtr: ', h('b', null, NM[k])), h('button', { class: 'btn-link', type: 'button', onclick: () => t.pick('all') }, 'Filtrni tozalash')] : null);
  const t = tabbed({ late: l => isLate(l, now()), out: l => isOut(l, now()), soon: l => l.status === 'approved' && !l.returnedAt && (l.from > now() || notLeft(l, now())), back: l => !!l.returnedAt, all: () => true }, NM,
    l => leaveCard(l, { full: true, compact: true, quick: isLate(l, now()) && l.phone ? h('a', { class: 'btn btn-ghost btn-sm', href: 'tel:' + l.phone.replace(/[^\d+]/g, '') }, 'Qoʻngʻiroq') : null, actions: [S.user.role === 'admin' && l.status === 'approved' && !l.gate && !l.returnedAt && l.from <= now() ? h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.returnedLeave(l.id)).then(() => toast('Qaytgani qayd etildi')) }, 'Qaytganini belgilash') : null, ...(isPower(S.user) ? [
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => powerEdit(l) }, 'Tahrirlash'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => powerDecide(l) }, 'Qarorni oʻzgartirish'), binBtn(S, api, 'leave', l.id, l.name)] : [])] }), true, { init: query?.f, onPick: k => { task = false; setQuery('/leaves', { f: k }); mark(k); }, none: 'Dekan tasdiqlagan ariza shu yerda koʻrinadi.', task: k => (task && k === query.f ? taskDone(() => t.pick('all')) : null) });
  // Superadmin va admin: istalgan holatdagi arizani tuzatadi, qarorini oʻzgartiradi, talaba nomidan ariza kiritadi. Sababi va eski qiymat tarixda qoladi.
  const foot = (m, b) => [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m().close() }, 'Bekor'), b];
  function powerEdit(l) {
    const a = inp({ type: 'datetime-local', value: ymdhm(l.from) }), z = inp({ type: 'datetime-local', value: ymdhm(l.to) }), p = inp({ value: l.purpose, maxlength: 200 }), why = inp({ maxlength: 200 }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: `${l.name}: arizani tahrirlash`, body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Ketish', a), field('Qaytish', z)), field('Maqsad', p), field('Sabab (majburiy)', why)), actions: foot(() => m, b) });
    b.onclick = () => busy(b, async () => { await api.editLeave(l.id, { from: parseLocal(a.value), to: parseLocal(z.value), purpose: p.value }, why.value); m.close(); toast('Saqlandi'); }).catch(() => {});
  }
  function powerDecide(l) {
    const d = sel([['approve', 'Tasdiqlash'], ['info', 'Aniqlashtirishga qaytarish'], ['reject', 'Rad etish']], l.status === 'approved' ? 'reject' : 'approve'), why = area({ maxlength: 300 }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: `${l.name}: qaror`, body: h('div', { class: 'form' }, field('Yangi qaror', d), field('Sabab (majburiy)', why)), actions: foot(() => m, b) });
    b.onclick = () => busy(b, async () => { if (why.value.trim().length < 3) return toast('Sababini yozing.', 'bad'); await api.decideLeave(l.id, d.value, why.value); m.close(); toast('Qaror saqlandi'); }).catch(() => {});
  }
  function powerNew() {
    const L = Object.values(api._res || {}).sort((a, b) => a.name.localeCompare(b.name)), who = sel([['', 'Talabani tanlang'], ...L.map(r => [r.id, `${r.name}, ${r.room}-xona`])], ''), n = Date.now(), a = inp({ type: 'datetime-local', value: ymdhm(n + 864e5) }), z = inp({ type: 'datetime-local', value: ymdhm(n + 3 * 864e5) }), p = inp({ maxlength: 200 }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Dekanga yuborish');
    const m = modal({ title: 'Talaba nomidan ariza', body: h('div', { class: 'form' }, field('Talaba', who), h('div', { class: 'form-2' }, field('Ketish', a), field('Qaytish', z)), field('Maqsad', p)), actions: foot(() => m, b) });
    b.onclick = () => busy(b, async () => { if (!who.value) return toast('Talabani tanlang.', 'bad'); await api.createLeave({ rid: who.value, from: parseLocal(a.value), to: parseLocal(z.value), purpose: p.value, phone: api._res[who.value]?.phone, text: p.value }); m.close(); toast('Ariza yuborildi'); }).catch(() => {});
  }
  mark(NM[query?.f] ? query.f : '');
  const stop = api.watchLeaves(l => t.set(l));
  return { el: h('div', { class: 'stack' }, pageHead('Kelib-ketish arizalari', isPower(S.user) ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: powerNew }, 'Ariza kiritish') : null), note, t.el), stop };
}
