// Qayta ishlatiladigan UI boʻlaklari: toast, modal, holatlar, status belgilari, murojaat kartasi.
import { h, add, clear } from './dom.js';
import { icon } from './icons.js';
import T from '../i18n/uz.js';
import { urgencyLabel, catLabel, catIcon, placeLabel, reqNo, dueOf, isOverdue, dueSoon, simpleStatus, staffClosed, checkBy, ownerText } from '../data/model.js';
import { dateText, dur, dateTime, num } from './fmt.js';
import { holat } from '../data/holat.js';

// ---- Xato matni ----
export function errMsg(e) {
  const code = e?.code || e?.message, text = T.errors[code] || T.errors[String(code).replace(/^firestore\//, '')] || (e?.uz ? e.message : T.errors.default);
  last = e && typeof e === 'object' ? { e, text } : null; return text;
}
// Bitta xato bitta xabar: uni busy ham, chaqirgan joy ham koʻrsatmoqchi boʻlsa, ikkinchisi chiqmaydi. Boshqa xato matni bir xil boʻlsa ham chiqadi.
let last = null; const told = new WeakSet();
export class UzError extends Error { constructor(msg, code) { super(msg); this.uz = true; this.code = code; } }

// ---- Toast ----
let box;
export function toast(text, kind = 'ok') {
  if (kind === 'bad' && last?.text === text) { const { e } = last; last = null; if (told.has(e)) return; told.add(e); }
  if (!box) { box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  // Ekranda turgan aynan shu xabar qayta chiqmaydi: muddati yangilanadi, boshqa hodisa boʻlsa yonida soni koʻrinadi
  const same = [...box.children].find(x => x.dataset.k === kind + text), life = kind === 'bad' ? 6000 : 3500;
  if (same) { const n = same.n = (same.n || 1) + 1; let c = same.querySelector('.cnt'); if (!c) same.append(c = h('span', { class: 'cnt' })); c.textContent = `×${n}`; clearTimeout(same.t); same.t = setTimeout(() => same.remove(), life); return; }
  const t = h('div', { class: 'toast ' + kind, 'data-k': kind + text }, icon(kind === 'bad' ? 'alert' : 'checkCircle'), h('span', null, text));
  const activeDialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  (activeDialog || document.body).append(box);
  box.append(t);
  t.t = setTimeout(() => t.remove(), life);
}

// ---- Modal ----
const openModals = new Set();
// Manzil oʻzgarganda (havola, orqaga tugmasi) ochiq oynalar yopiladi
export function closeModals() { for (const f of [...openModals].reverse()) f(); }
export function modal({ title, body, actions = [], onClose, wide }) {
  const close = () => {
    openModals.delete(close);
    if (!surface.open) return;
    if (box && surface.contains(box)) document.body.append(box); // xabar oyna bilan birga yoʻqolmasin
    surface.close();
    surface.remove();
    onClose?.();
  };
  const dlg = h('div', { class: 'dialog' },
    title && h('div', { class: 'dialog-h' }, h('h2', null, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Yopish', onclick: close }, icon('x'))),
    h('div', { class: 'dialog-b' }, body),
    actions.length ? h('div', { class: 'dialog-f' }, actions) : null);
  const surface = h('dialog', { class: 'modal-surface' + (wide ? ' wide' : ''), 'aria-label': title,
    oncancel: e => { e.preventDefault(); close(); }, onclick: e => { if (e.target === surface) close(); } }, dlg);
  document.body.append(surface);
  surface.showModal(); openModals.add(close);
  const initial = dlg.querySelector('input:not([type="checkbox"]):not([readonly]),textarea:not([readonly]),select');
  if (initial && !matchMedia('(max-width: 600px)').matches) initial.focus({ preventScroll: true });
  return { close, el: dlg };
}

export function fold(label, content, open = false) {
  return h('details', { class: 'fold', open },
    h('summary', null, h('span', null, label), icon('right')), h('div', { class: 'fold-body' }, content));
}

// Tasdiqlash oynasi: true — tasdiqlandi. Xavfli va qaytarib boʻlmaydigan amallar shundan oʻtadi.
export function confirmDlg({ title, text, ok = 'Tasdiqlash', danger = false }) {
  return new Promise(res => {
    let done = false; const answer = v => { if (done) return; done = true; m.close(); res(v); };
    const yes = h('button', { class: 'btn ' + (danger ? 'btn-red' : 'btn-primary'), type: 'button', onclick: () => answer(true) }, ok);
    const m = modal({ title, body: text ? h('p', { class: 'wrap-t' }, text) : null, onClose: () => { if (!done) { done = true; res(false); } },
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => answer(false) }, 'Bekor'), yes] });
    m.el.closest('dialog').classList.add('confirm'); yes.focus();
  });
}
export function dangerBtn(label, run, cls = 'btn btn-danger', text = '') {
  const b = h('button', { class: cls, type: 'button' }, label);
  b.addEventListener('click', async () => { if (!await confirmDlg({ title: `${label}?`, text, ok: label, danger: true })) return; b.disabled = true; try { await run(); } finally { b.disabled = false; } });
  return b;
}

// ---- Menyu tugmasi («⋯» yoki profil): items — [nom, amal | '#/manzil', {danger}] ----
let openMenu = null;
export function menuBtn(content, items, { label = 'Amallar', cls = 'btn btn-ghost btn-sm', head = null } = {}) {
  const list = items.filter(Boolean);
  const b = h('button', { class: cls, type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': label, title: label }, content || icon('dots'));
  const box = h('div', { class: 'menu-pop', role: 'menu' }, head, list.map(([t, act, o = {}]) => h(typeof act === 'string' ? 'a' : 'button', { role: 'menuitem', class: o.danger ? 'danger-t' : null, ...(typeof act === 'string' ? { href: act } : { type: 'button' }), onclick: e => { close(); if (typeof act !== 'string') act(e); } }, t)));
  const outside = e => { if (!box.contains(e.target) && !b.contains(e.target)) close(); };
  function close(back) { if (openMenu !== close) return; openMenu = null; box.remove(); b.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', outside, true); removeEventListener('scroll', close, true); removeEventListener('resize', close); removeEventListener('hashchange', close); if (back === true) b.focus(); }
  box.addEventListener('keydown', e => { const l = [...box.querySelectorAll('[role=menuitem]')], i = l.indexOf(document.activeElement); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); } else if (e.key === 'Tab') close(); });
  b.addEventListener('click', e => { e.stopPropagation(); if (openMenu === close) return close(); openMenu?.(); openMenu = close; (b.closest('dialog') || document.body).append(box);
    const r = b.getBoundingClientRect(), H = box.offsetHeight; box.style.left = Math.max(8, Math.min(r.right - box.offsetWidth, innerWidth - box.offsetWidth - 8)) + 'px'; box.style.top = (r.bottom + 4 + H < innerHeight || r.top < H ? r.bottom + 4 : r.top - H - 4) + 'px';
    b.setAttribute('aria-expanded', 'true'); box.querySelector('[role=menuitem]')?.focus({ preventScroll: true }); setTimeout(() => { if (openMenu !== close) return; addEventListener('pointerdown', outside, true); addEventListener('scroll', close, true); addEventListener('resize', close); addEventListener('hashchange', close); }); });
  return b;
}

// Qatorda bitta asosiy amal, qolgani «⋯» menyusida
export function rowActions(btns, keep = 1) {
  const l = btns.filter(Boolean); if (l.length <= keep + 1) return h('div', { class: 'row user-act' }, l);
  return h('div', { class: 'row user-act' }, l.slice(0, keep), menuBtn(null, l.slice(keep).map(b => [b.textContent, () => b.click(), { danger: b.classList.contains('btn-danger') }]), { label: 'Boshqa amallar', cls: 'icon-btn' }));
}
// Bitta qisqa matn soʻrash (brauzerning prompt() oynasi oʻrniga)
export function askDlg({ title, label, ok = 'Saqlash' }) {
  return new Promise(res => { const i = h('input', { class: 'input', maxlength: 80 }), go = () => { const v = i.value.trim(); if (v.length < 2) return i.focus(); res(v); m.close(); };
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const m = modal({ title, body: field(label, i), onClose: () => res(null), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), h('button', { class: 'btn btn-primary', type: 'button', onclick: go }, ok)] }); m.el.closest('dialog').classList.add('confirm'); });
}

// ---- Sahifa sarlavhasi: nom menyudan olinadi, oʻngda amallar, pastda shu boʻlimning tablari ----
let navInfo = () => ({});
export const setNavInfo = f => { navInfo = f; };
export function pageHead(title, ...actions) {
  const n = navInfo(), acts = actions.flat().filter(Boolean);
  return h('header', { class: 'page-top' }, h('div', { class: 'page-head' }, h('h1', null, n.title || title), acts.length ? h('div', { class: 'page-actions' }, acts) : null),
    n.tabs?.length > 1 ? h('nav', { class: 'section-tabs', 'aria-label': n.title }, n.tabs.map(([href, label, on]) => h('a', { href: '#' + href, 'aria-current': on ? 'page' : null }, label))) : null);
}
// ---- Koʻrsatkichlar qatori: koʻpi bilan 4 ta, har kenglikda boʻsh katak qolmaydi. items: [nom, qiymat, {sub, tone, href, onclick, on}] ----
export const statRow = items => h('div', { class: 'stats' }, items.filter(Boolean).slice(0, 4).map(([label, value, o = {}]) => h(o.href ? 'a' : o.onclick ? 'button' : 'div', { class: 'stat' + (o.tone ? ' t-' + o.tone : '') + (o.on ? ' on' : ''), href: o.href, type: o.onclick ? 'button' : null, onclick: o.onclick, 'aria-pressed': o.on == null ? null : String(!!o.on) },
  h('span', null, label), h('b', { class: String(value).length > 11 ? 'long' : null }, typeof value === 'number' ? num(value) : value), o.sub ? h('small', null, o.sub) : null)));
// ---- Filtr paneli: qidiruv, 2–3 filtr, «Tozalash», natija soni ----
export function filterBar({ search, fields = [], onClear, count } = {}) {
  const counter = h('output', { class: 'filter-n' }), reset = onClear ? h('button', { class: 'btn-link', type: 'button', onclick: onClear }, 'Filtrni tozalash') : null;
  const el = h('div', { class: 'filterbar' }, search ? h('label', { class: 'field grow' }, h('span', null, 'Qidiruv'), h('span', { class: 'search' }, icon('search'), search)) : null,
    fields.filter(Boolean).map(([label, input]) => h('label', { class: 'field' }, h('span', null, label), input)), h('div', { class: 'filter-end' }, counter, reset));
  const set = (n, dirty = false, name = '', total = null) => { counter.replaceChildren(...(name ? ['Filtr: ', h('b', null, name), ', '] : []), n == null ? '' : total == null ? `${num(n)} ta` : `${num(n)} / ${num(total)} ta`); if (reset) reset.hidden = !dirty; };
  set(count); return { el, set };
}
// Ichki tablar: keng ekranda hammasi, telefonda asosiylari va qolganlari uchun roʻyxat. Tanlangani qayerda boʻlsa ham nomi koʻrinadi.
// items: [kalit, nom, son elementi | null, telefondagi qisqa nom]; main — telefonda ochiq qoladigan kalitlar
export function fitTabs(items, cur, pick, main, rest) {
  const sub = items.filter(([k]) => !main.includes(k)), inRest = sub.some(([k]) => k === cur);
  return [...items.map(([k, t, n, s]) => h('button', { type: 'button', role: 'tab', class: [cur === k && 'on', !main.includes(k) && 'tab-x'].filter(Boolean).join(' ') || null, 'aria-selected': String(cur === k), onclick: () => pick(k) }, s ? [h('span', { class: 'wd' }, t), h('span', { class: 'nw' }, s)] : t, n)),
    h('select', { class: 'select tab-more' + (inRest ? ' on' : ''), 'aria-label': rest, onchange: e => e.target.value && pick(e.target.value) }, h('option', { value: '', selected: !inRest || null, disabled: inRest || null }, rest), sub.map(([k, t, n]) => h('option', { value: k, selected: k === cur || null }, n ? `${t} (${n.textContent})` : t)))];
}
// Vazifa havolasidan ochilgan roʻyxat boʻshab qolsa
export const taskDone = onAll => empty('Bu vazifa bajarilgan', null, h('button', { class: 'btn btn-ghost', type: 'button', onclick: onAll }, 'Toʻliq roʻyxatni ochish'));
export const statusPill = (g, k) => { const [t, c] = holat(g, k); return h('span', { class: 'pill pill-' + c }, t); };

// Tugma bosilganda: yuklanish, xato boʻlsa toast.
export async function busy(btn, fn) {
  const old = [...btn.childNodes];
  btn.style.minWidth = btn.offsetWidth ? btn.offsetWidth + 'px' : ''; btn.setAttribute('aria-busy', 'true');
  btn.disabled = true; btn.replaceChildren(h('span', { class: 'spin spin-s' }));
  try { return await fn(); }
  catch (e) { console.error(e); toast(errMsg(e), 'bad'); throw e; }
  finally { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.style.minWidth = ''; btn.replaceChildren(...old); }
}

// ---- Holatlar ----
export const loading = (n = 4) => h('div', { class: 'skel', 'aria-label': 'Yuklanmoqda' }, Array.from({ length: n }, () => h('i')));
export const empty = (title, text, action) => h('div', { class: 'state' }, icon('inbox'), h('b', null, title), text && h('p', null, text), action);
export const failed = (e, retry) => h('div', { class: 'state err' }, icon('alert'), h('b', null, 'Ma’lumotni yuklab boʻlmadi'),
  h('p', null, errMsg(e)), retry && h('button', { class: 'btn btn-ghost btn-sm', onclick: retry }, 'Qayta urinish'));
// Yangilab boʻlmaganda: oxirgi yuklangan ma’lumot ekranda qoladi, tepasida uning vaqti va «Qayta urinish». Hech narsa yuklanmagan boʻlsa — oddiy xato koʻrinishi.
// const live = keepLast(quti); ma’lumot kelganda live.ok(), xatoda live.fail(xato, qayta)
// key berilsa, oxirgi muvaffaqiyatli vaqt sahifa qayta ochilganda ham esda qoladi.
export function keepLast(box, key = '') {
  let at = 0, bar = null; const K = 'sd_ok_' + key, past = () => { try { return key ? +sessionStorage.getItem(K) || 0 : 0; } catch { return 0; } };
  return { ok() { at = Date.now(); if (key) try { sessionStorage.setItem(K, at); } catch { } bar?.remove(); bar = null; }, loaded: () => at > 0,
    fail(e, retry) { if (!at) return void clear(box, failed(e, retry), key ? h('p', { class: 'small muted last-ok' }, past() ? `Oxirgi muvaffaqiyatli yuklash: ${dateTime(past())}` : 'Bu qurilmada hali yuklanmagan') : null); bar?.remove();
      bar = h('div', { class: 'stale', role: 'status' }, h('span', null, `${errMsg(e)} Ekrandagi ma’lumot ${dateTime(at)} da yuklangan.`), retry ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: retry }, 'Qayta urinish') : null); box.before(bar); } };
}
export const note = (kind, ic, ...kids) => h('div', { class: 'note note-' + kind }, icon(ic), h('div', null, kids));

// ---- Belgilar ----
// Talaba va xodim bir xil koʻradigan holat (nomi va rangi: data/holat.js)
export function statusBadge(r) {
  const s = simpleStatus(r);
  if (staffClosed(r)) return h('span', { class: 'pill pill-green' }, 'Xodim yopdi');
  const [t, c] = holat('req', s); return h('span', { class: 'pill pill-' + c }, t);
}
export function dueTag(r, now = Date.now()) {
  if (isOverdue(r, now)) return h('span', { class: 'tag tag-red' }, icon('alert'), `Muddati oʻtgan: ${dur(now - dueOf(r))}`);
  if (dueSoon(r, now)) return h('span', { class: 'tag tag-amber' }, icon('clock'), `${dur(dueOf(r) - now)} qoldi`);
  return null;
}
export const urgTag = r => r.urgency === 'urgent'
  ? h('span', { class: 'tag tag-amber' }, icon('zap'), urgencyLabel(r.urgency)) : null;
export const catTag = id => h('span', { class: 'tag' }, icon(catIcon(id)), catLabel(id));

// Murojaat kartasi (roʻyxatlarda)
export function reqItem(r, { showAuthor, now = Date.now(), extra } = {}) {
  return h('a', { class: 'item', href: '#/r/' + r.id },
    h('div', { class: 'item-top' }, h('span', { class: 'mono' }, reqNo(r)), catTag(r.category), h('span', { class: 'spacer' }), h('span', null, dateText(r.createdAt))),
    h('div', { class: 'item-title' }, r.title),
    h('div', { class: 'item-meta' }, statusBadge(r), h('span', { class: 'tag' }, icon('pin'), placeLabel(r)),
      showAuthor && h('span', { class: 'tag' }, `Yuborgan: ${r.authorName}`),
      urgTag(r), dueTag(r, now), simpleStatus(r) === 'check' ? h('span', { class: 'tag tag-amber' }, `Javob ${dateText(checkBy(r))} gacha`) : null,
      extra, h('span', { class: 'tag' }, `Mas’ul: ${ownerText(r)}`)));
}

let fid = 0;
export function field(label, input, hint) {
  const ctl = input?.matches?.('input,select,textarea');
  if (ctl && !input.id) input.id = 'f' + (++fid);
  return h('div', { class: 'field' }, ctl ? h('label', { for: input.id }, label) : h('div', { class: 'label' }, label), input, hint && h('div', { class: 'hint' }, hint));
}
export const card = (title, right, ...body) => h('section', { class: 'card' },
  title && h('div', { class: 'card-h' }, h('h2', null, title), right), body);
export { dateTime };
export function setTitle(t) {
  const n = navInfo(), name = n.title || t;
  document.title = name ? `${name} | TTJ boshqaruvi` : 'TTJ boshqaruvi';
  const c = document.querySelector('.crumb-cur'); if (c && !n.exact) c.textContent = t || '';
}
export { add };
