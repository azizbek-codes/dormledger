// Murojaatlar roʻyxatlari: talaba (meniki), sardor (qavat), usta/tozalik (vazifalar), tarbiyachi (hammasi + filtrlar).
import { holdPill } from './request-actions.js';
import { syncInventory } from './inventory.js';
import T from '../i18n/uz.js';
import { h, clear } from '../core/dom.js';
import { dataTable } from './kit.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, reqItem, statusBadge, dueTag, urgTag, catTag, field, fold, busy, toast, setTitle, pageHead, filterBar, taskDone, keepLast, fitTabs } from '../core/ui.js';
import { setQuery } from '../core/router.js';
import { OPEN, SIMPLE, allCats, simpleStatus, URGENCY, scopeOf, can, isOverdue, placeLabel, reqNo, catLabel, urgencyLabel, floorsOf, reqGroup, ownerText, ownerIds, dueOf, checkBy, DAY } from '../data/model.js';
import { dateText, dateTime } from '../core/fmt.js';

export default function requests(ctx) {
  const u = ctx.S.user;
  if (u.role === 'admin' || u.role === 'binobon') return adminList(ctx);
  if (u.role === 'tech' || u.role === 'cleaner' || u.role === 'guard') return tasks(ctx);
  const leader = u.role === 'leader';
  setTitle(leader ? 'Qavat murojaatlari' : 'Murojaatlarim');
  return tabbedList(ctx, {
    scope: scopeOf(u),
    title: leader ? (u.floor ? `${u.floor}-qavat murojaatlari` : 'Barcha qavatlar murojaatlari') : 'Murojaatlarim',
    showAuthor: leader, floorFilter: leader && !u.floor,
  });
}

// Tablar bilan roʻyxat (talaba va sardor)
export function tabbedList(ctx, o) {
  const { S, api, query } = ctx;
  const G = ['open', 'wait', 'closed', 'rejected', 'all'], mine = S.user.role === 'student';
  let tab = G.includes(query.tab) ? query.tab : query.tab === 'done' ? 'closed' : 'open', max = 500, data = null, floor = '', stop = null;
  const body = h('div', null, loading());
  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const more = h('button', { class: 'btn btn-ghost btn-block', hidden: true, onclick: () => { max += 500; sub(); } }, 'Yana koʻrsatish');
  const floorSel = o.floorFilter ? h('select', { class: 'select', onchange: e => { floor = e.target.value; draw(); } },
    h('option', { value: '' }, 'Barcha qavatlar'), floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat`))) : null;

  // Guruh bitta qoidadan (model.js reqGroup): tabdagi son va ochilgan qatorlar har doim teng, tanlov manzilda turadi
  const groups = Object.fromEntries(G.map(k => [k, k === 'all' ? () => true : r => reqGroup(r) === k]));
  const names = { open: 'Faol', wait: mine ? 'Sizning tasdigʻingiz kutilmoqda' : 'Tasdiq kutilmoqda', closed: 'Yopilgan', rejected: 'Rad etilgan', all: 'Barchasi' };
  const none = { open: 'Faol murojaat yoʻq', wait: 'Javob kutayotgan ish yoʻq', closed: 'Yopilgan murojaat yoʻq', rejected: 'Rad etilgan murojaat yoʻq', all: 'Hali murojaat yoʻq' };
  function draw() {
    if (!data) return;
    const list = floor ? data.filter(r => String(r.floor) === floor) : data;
    const pick = k => { tab = k; setQuery('/requests', { tab: k === 'open' ? '' : k }); draw(); }, cnt = k => h('span', { class: 'cnt' + (k === 'wait' && list.some(groups.wait) ? ' cnt-amber' : '') }, list.filter(groups[k]).length);
    clear(tabsEl, fitTabs(G.map(k => [k, names[k], cnt(k), k === 'wait' ? 'Tasdiq kutmoqda' : '']), tab, pick, ['open', 'wait'], 'Yana'));
    const shown = list.filter(groups[tab]);
    clear(body, shown.length ? h('div', { class: 'card list' }, shown.map(r => reqItem(r, { showAuthor: o.showAuthor })))
      : h('div', { class: 'card' }, empty(!list.length ? none.all : none[tab], list.length ? null : mine ? 'Yuborgan murojaatingiz va uning holati shu yerda koʻrinadi.' : 'Talaba yuborganda shu yerda koʻrinadi.', mine && !list.length ? h('a', { class: 'btn btn-primary', href: '#/new' }, 'Murojaat yuborish') : null)));
    more.hidden = data.length < max;
  }
  function sub() {
    stop?.();
    stop = api.watchRequests({ scope: o.scope, max }, list => { live.ok(); data = list; draw(); }, e => live.fail(e, sub));
  }
  const live = keepLast(body); sub();
  const el = h('div', { class: 'stack' },
    pageHead(o.title, h('div', { class: 'row' }, floorSel, S.user.role === 'student' ? h('a', { class: 'btn btn-primary', href: '#/new' }, icon('plus'), 'Yangi murojaat') : null)),
    tabsEl, body, more);
  return { el, stop: () => stop?.() };
}

// ---- Usta va tozalik xodimi: vazifalar ----
export function tasks(ctx) {
  const { S, api } = ctx;
  setTitle('Vazifalar');
  const body = h('div', { class: 'stack' }, loading()), live = keepLast(body); let stop = null;
  const sub = () => { stop?.(); stop = api.watchRequests({ scope: 'assigned', max: 500 }, list => { live.ok();
    // Har ish bitta guruhda. Ichida: muddati oʻtgan, shoshilinch, keyin muddati yaqini
    const now = api.now(), open = list.filter(r => OPEN.includes(r.status)), rank = r => (isOverdue(r, now) ? 0 : r.urgency === 'urgent' ? 1 : 2), grp = r => (r.hold ? 'hold' : r.status === 'progress' ? 'work' : r.accepted ? 'ready' : 'new');
    const done = list.filter(r => r.status === 'done').slice(0, 10);
    const sec = ([k, title]) => { const arr = open.filter(r => grp(r) === k).sort((a, b) => rank(a) - rank(b) || dueOf(a) - dueOf(b)); return arr.length ? h('section', { 'data-grp': k }, h('div', { class: 'sec-title' }, `${title} (${arr.length})`), h('div', { class: 'card list' }, arr.map(r => taskCard(r, S, api)))) : null; };
    clear(body,
      open.length ? [['new', 'Yangi'], ['ready', 'Qabul qilingan, boshlanmagan'], ['work', 'Ish jarayonida'], ['hold', 'Toʻxtatilgan']].map(sec) : h('div', { class: 'card' }, empty('Hozir vazifa yoʻq', 'Sizga ish biriktirilganda shu yerda chiqadi.')),
      done.length ? h('section', null, h('div', { class: 'sec-title' }, 'Oxirgi bajarilganlar'), h('div', { class: 'card list' }, done.map(r => reqItem(r)))) : null);
  }, e => live.fail(e, sub)); }; sub();
  const el = h('div', { class: 'stack' },
    pageHead('Mening vazifalarim'),
    body);
  return { el, stop: () => stop?.() };
}

function taskCard(r, S, api) {
  const actions = [];
  const run = (action, label, cls, ic) => h('button', { class: `btn ${cls}`, type: 'button', onclick: e => busy(e.currentTarget, async () => { await api.act(r, action); await syncInventory(api, S, r, action); toast(label === 'Qabul qilish' ? 'Vazifa qabul qilindi' : label === 'Davom ettirish' ? 'Ish davom ettirildi' : 'Ish boshlandi deb belgilandi'); }) }, icon(ic), label);
  if (can(S.user, 'accept', r)) actions.push(run('accept', 'Qabul qilish', 'btn-primary', 'check'));
  if (can(S.user, 'start', r)) actions.push(run('start', 'Ishni boshlash', 'btn-dark', 'wrench'));
  if (can(S.user, 'done', r)) actions.push(h('a', { class: 'btn btn-ok', href: `#/r/${r.id}?done=1` }, icon('checkCircle'), 'Bajarildi'));
  if (can(S.user, 'resume', r)) actions.push(run('resume', 'Davom ettirish', 'btn-dark', 'wrench'));
  if (can(S.user, 'pause', r) || can(S.user, 'material', r)) actions.push(h('a', { class: 'btn btn-ghost', href: '#/r/' + r.id }, icon('clock'), 'Ish tafsilotlari'));
  // Hamma roʻyxatda bitta qator koʻrinishi (reqItem), faol ishda yonida amallari
  return h('div', { class: 'task-row' }, reqItem(r, { extra: holdPill(r) }), actions.length ? h('div', { class: 'task-act' }, actions) : null);
}

// ---- Tarbiyachi: barcha murojaatlar, filtrlar va jadval ----
function adminList(ctx) {
  const { S, api, query } = ctx;
  setTitle('Murojaatlar');
  // Hamma filtr manzilda: vazifadan (?v=1) kelganda, yangilanganda va ortga qaytganda oʻsha roʻyxat
  let task = query.v === '1'; const now = () => api.now();
  const me = S.user, f = { mine: !me.superAs && me.role === 'admin' && (query.mine ? query.mine === '1' : !Object.keys(query).length), hold: query.hold || '', q: query.q || '', status: 'status' in query ? (query.status === 'all' ? '' : query.status) : 'open', cat: query.cat || '', floor: query.floor || '', who: query.who || '', urg: query.urg || '', tech: query.tech === '1' && me.role === 'admin' && !me.superAs, late: query.f === 'overdue', done: query.done === '30' }; if (f.done) f.status = '';
  const keep = () => { task = false; setQuery('/requests', { status: f.status === 'open' ? '' : f.status || 'all', f: f.late && 'overdue', done: f.done && '30', hold: f.hold, cat: f.cat, floor: f.floor, who: f.who, urg: f.urg, q: f.q, tech: f.tech && '1', ...(me.role === 'admin' && !me.superAs ? { mine: f.mine ? '1' : '0' } : {}) }); };
  let data = null, own = null, max = 5000, stop = null; // own — oʻz yoʻnalishi (tugmadagi sonlar uchun)
  const body = h('div', null, loading(6));
  const more = h('button', { class: 'btn btn-ghost btn-block', hidden: true, onclick: () => { max += 5000; sub(); } }, 'Eskiroq murojaatlarni yuklash');

  const sel = (key, opts, label) => h('select', { class: 'select', 'aria-label': label, value: f[key], onchange: e => { f[key] = e.target.value; if (key === 'status') f.done = false; keep(); draw(); } },
    opts.map(([v, t]) => h('option', { value: v, selected: v === f[key] || null }, t)));
  const allow = S.user.superAs ? ['tech', 'cleaner', 'guard', 'leader', 'admin', 'binobon'] : S.user.role === 'binobon' ? ['tech', 'cleaner', 'guard'] : ['leader', 'admin'];
  const staffOpts = () => [['', 'Barcha mas’ullar'], ['none', me.role === 'admin' && !me.superAs ? 'Xodimga biriktirilmagan' : 'Biriktirilmagan'], ...Object.entries(S.staff?.names || {}).filter(([id]) => allow.includes(S.staff?.roles?.[id]?.role)).map(([id, n]) => [id, n])];
  const whoSel = sel('who', staffOpts(), 'Mas’ul');
  const advanced = fold('Qoʻshimcha filtrlar', h('div', { class: 'filter-row' },
    field('Toifa', sel('cat', [['', 'Barcha toifalar'], ...allCats().filter(c => !c.deleted).map(c => [c.id, c.name])], 'Toifa')),
    field('Qavat', sel('floor', [['', 'Barcha qavatlar'], ...floorsOf(S.pub).map(x => [String(x), x + '-qavat']), ['0', 'Umumiy joylar']], 'Qavat')),
    field('Mas’ul xodim', whoSel),
    field('Muhimlik', sel('urg', [['', 'Barchasi'], ...URGENCY.map(x => [x, urgencyLabel(x)])], 'Muhimlik')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: f.late, onchange: e => { f.late = e.target.checked; keep(); draw(); } }), 'Faqat muddati oʻtgan')
  ), !!(f.cat || f.floor || f.who || f.late));
  const qIn = h('input', { class: 'input', type: 'search', value: f.q, placeholder: 'Raqam, mavzu, xona yoki ism', oninput: e => { f.q = e.target.value.trim().toLowerCase(); keep(); draw(); } });
  const bar = filterBar({ search: qIn, fields: [['Holat', sel('status', [['open', 'Hal qilinmagan'], ['', 'Barcha holatlar'], ...SIMPLE.flatMap(s => (s === 'accepted' ? [['busy', 'Qabul qilingan va jarayonda'], [s, T.simple[s]]] : [[s, T.simple[s]]]))], 'Holat')]],
    onClear: () => clearAll() });
  const clearAll = () => { Object.assign(f, { q: '', status: 'open', cat: '', floor: '', who: '', urg: '', late: false, done: false, hold: '' }); qIn.value = ''; for (const s of filters.querySelectorAll('select')) s.value = s.getAttribute('aria-label') === 'Holat' ? 'open' : ''; advanced.querySelector('[type=checkbox]').checked = false; keep(); draw(); };
  const filters = h('div', { class: 'stack-m req-filters' }, bar.el, advanced);

  const isMine = r => !r.assignees?.length || r.assignees.includes(me.uid);
  function match(r) {
    if (f.mine && !f.tech && !isMine(r)) return false;
    if (f.hold && r.hold?.kind !== f.hold) return false;
    if (f.done && !(r.status === 'done' && r.doneAt >= now() - 30 * DAY)) return false;
    if (f.status === 'open' ? !OPEN.includes(r.status) : f.status === 'busy' ? !['accepted', 'work'].includes(simpleStatus(r)) : f.status && simpleStatus(r) !== (({ new: 'sent', done: 'confirmed' })[f.status] || f.status)) return false;
    if (f.cat && r.category !== f.cat) return false;
    if (f.floor && String(r.floor) !== f.floor) return false;
    if (f.who === 'none' ? r.assignees?.length : f.who && !ownerIds(r).includes(f.who)) return false;
    if (f.urg && r.urgency !== f.urg) return false;
    if (f.late && !isOverdue(r, now())) return false;
    if (f.q) {
      const hay = [reqNo(r), r.title, r.desc, r.place, r.authorName, r.authorRoom, ownerText(r)].join(' ').toLowerCase();
      if (!hay.includes(f.q.replace(/^sd-?0*/, '')) && !hay.includes(f.q)) return false;
    }
    return true;
  }
  function draw() {
    if (!data) return;
    const list = data.filter(match);
    bar.set(list.length, !!(f.q || f.status !== 'open' || f.cat || f.floor || f.who || f.urg || f.late || f.hold || f.done), [f.done && 'Hal qilingan, 30 kun', f.late && 'Muddati oʻtgan', f.hold === 'material' ? 'Material kutmoqda' : f.hold && 'Toʻxtatilgan', f.status && f.status !== 'open' && (T.simple[f.status] || 'Qabul qilingan va jarayonda'), f.who === 'none' && 'Biriktirilmagan'].filter(Boolean).join(', '));
    drawScope();
    const activeFilters = [f.cat, f.floor, f.who, f.urg, f.late].filter(Boolean).length;
    advanced.querySelector('summary span').textContent = activeFilters ? 'Qoʻshimcha filtrlar (' + activeFilters + ')' : 'Qoʻshimcha filtrlar';
    more.hidden = data.length < max;
    if (!list.length) return clear(body, h('div', { class: 'card' }, task ? taskDone(clearAll) : data.length ? empty('Mos murojaat topilmadi', null, h('button', { class: 'btn btn-ghost', type: 'button', onclick: clearAll }, 'Filtrni tozalash')) : empty('Hali murojaat yoʻq', 'Talaba yuborganda shu yerda koʻrinadi.')));
    clear(body, dataTable('req', [{ h: 'Raqam', v: r => h('span', { class: 'mono nowrap' }, reqNo(r)), s: r => r.no }, { h: 'Mavzu', t: true, v: r => r.title, s: r => r.title }, { h: 'Toifa', v: r => catLabel(r.category) }, { h: 'Joy', v: r => placeLabel(r) }, { h: 'Yuborgan', v: r => r.authorName, w: false },
      { h: 'Mas’ul', v: r => ownerText(r), s: r => ownerText(r) }, { h: 'Holat', v: r => [statusBadge(r), simpleStatus(r) === 'check' ? h('div', { class: 'small muted' }, can(me, 'verify', r) ? 'Tekshirib yoping' : 'Talaba tasdigʻi kutilmoqda') : null, urgTag(r) ? h('div', null, urgTag(r)) : null], s: r => simpleStatus(r) },
      { h: 'Muddat', v: r => (simpleStatus(r) === 'check' ? `Javob: ${dateTime(checkBy(r))} gacha` : dueTag(r) || h('span', { class: 'muted' }, OPEN.includes(r.status) ? dateTime(dueOf(r)) : '—')), s: r => (simpleStatus(r) === 'check' ? checkBy(r) : OPEN.includes(r.status) ? dueOf(r) : 9e15) }, { h: 'Yuborilgan', v: r => dateTime(r.createdAt), s: r => r.createdAt }], list, draw, { href: r => '#/r/' + r.id }));
  }
  // «Oʻzimda» — tarbiyachining oʻzi hal qiladiganlari; «Mening yoʻnalishim» — sardorlarga biriktirilganlari ham. Texnik ishlar binobonda: faqat soni koʻrinadi.
  const scopeBox = h('div'), sumsText = h('span'), sums = h('details', { class: 'sums small muted' }, h('summary', null, 'TTJ boʻyicha jami'), sumsText);
  function drawScope() {
    if (me.superAs) return; let c = null; try { c = api.ttjCounts?.(); } catch { }
    const openL = (own || []).filter(r => OPEN.includes(r.status)), on = v => (v === 'tech' ? f.tech : !f.tech && f.mine === v), bt = (v, t, n) => h('button', { type: 'button', class: on(v) ? 'on' : null, 'aria-pressed': String(on(v)), onclick: () => { const was = f.tech; f.tech = v === 'tech'; if (!f.tech) f.mine = v; keep(); if (was !== f.tech) sub(); else draw(); } }, t, h('span', { class: 'cnt' }, n));
    const total = c ? `TTJ boʻyicha jami: ochiq ${c.open}, muddati oʻtgan ${c.late}. ` + (me.role === 'admin' ? `Texnik ishlar binobonda: ochiq ${c.techOpen}, muddati oʻtgan ${c.techLate}` : `Tarbiyachi yoʻnalishida: ochiq ${c.open - c.techOpen}, muddati oʻtgan ${c.late - c.techLate}`) : '';
    clear(scopeBox, h('div', { class: 'toolbar' }, me.role === 'admin' ? h('div', { class: 'tabs' }, bt(true, 'Oʻzimda', openL.filter(isMine).length), bt(false, 'Mening yoʻnalishim', openL.length), c ? bt('tech', 'Texnik', c.techOpen) : null) : h('b', null, `Texnik ishlar, ochiq ${openL.length}`)));
    if (total) { sumsText.textContent = total; if (!sums.isConnected) bar.el.querySelector('.filter-end').prepend(sums); }
  }
  function sub() {
    stop?.();
    const s1 = f.tech ? api.watchRequests({ scope: 'all', max }, l => { own = l; }) : null, s2 = api.watchRequests({ scope: f.tech ? 'tech' : 'all', max }, list => {
      live.ok(); data = list; if (!f.tech) own = list;
      whoSel.replaceChildren(...staffOpts().map(([v, t]) => h('option', { value: v }, t))); whoSel.value = f.who;
      draw();
    }, e => live.fail(e, sub)); stop = () => { s1?.(); s2(); };
  }
  const live = keepLast(body); sub();
  const el = h('div', { class: 'stack' },
    pageHead('Murojaatlar'),
    h('div', { class: 'stack' }, scopeBox, filters, body), more);
  return { el, stop: () => stop?.() };
}
