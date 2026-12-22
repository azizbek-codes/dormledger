// Murojaatlar roʻyxatlari: talaba (meniki), sardor (qavat), usta/tozalik (vazifalar), tarbiyachi (hammasi + filtrlar).
import { holdPill } from './request-actions.js';
import { syncInventory } from './inventory.js';
import T from '../i18n/uz.js';
import { h, clear } from '../core/dom.js';
import { dataTable } from './kit.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, reqItem, statusBadge, dueTag, urgTag, catTag, field, fold, busy, toast, setTitle, pageHead, filterBar, taskDone } from '../core/ui.js';
import { setQuery } from '../core/router.js';
import { OPEN, SIMPLE, allCats, simpleStatus, URGENCY, scopeOf, can, isOverdue, placeLabel, reqNo, catLabel, urgencyLabel, floorsOf, isActiveReq, dueOf, checkBy } from '../data/model.js';
import { ago, dateTime } from '../core/fmt.js';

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
  let tab = query.tab || 'open', max = 60, data = null, floor = '', stop = null;
  const body = h('div', null, loading());
  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const more = h('button', { class: 'btn btn-ghost btn-block', hidden: true, onclick: () => { max += 60; sub(); } }, 'Yana koʻrsatish');
  const floorSel = o.floorFilter ? h('select', { class: 'select', style: { maxWidth: '180px' }, onchange: e => { floor = e.target.value; draw(); } },
    h('option', { value: '' }, 'Barcha qavatlar'), floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat`))) : null;

  const groups = { open: isActiveReq, done: r => simpleStatus(r) === 'confirmed', all: () => true };
  const names = { open: 'Faol', done: 'Tasdiqlangan', all: 'Barchasi' };
  function draw() {
    if (!data) return;
    const list = floor ? data.filter(r => String(r.floor) === floor) : data;
    clear(tabsEl, Object.keys(groups).map(k => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } },
      names[k], h('span', { class: 'cnt' }, list.filter(groups[k]).length))));
    const shown = list.filter(groups[tab]);
    clear(body, shown.length ? h('div', { class: 'card list' }, shown.map(r => reqItem(r, { showAuthor: o.showAuthor })))
      : empty(tab === 'open' ? 'Faol murojaat yoʻq' : 'Hozircha boʻsh',
        S.user.role === 'student' ? null : null,
        S.user.role === 'student' ? h('a', { class: 'btn btn-primary', href: '#/new' }, icon('plus'), 'Murojaat yuborish') : null));
    more.hidden = data.length < max;
  }
  function sub() {
    stop?.();
    stop = api.watchRequests({ scope: o.scope, max }, list => { data = list; draw(); }, e => clear(body, failed(e, sub)));
  }
  sub();
  const el = h('div', { class: 'stack' },
    pageHead(o.title, h('div', { class: 'row' }, floorSel, S.user.role === 'student' ? h('a', { class: 'btn btn-primary', href: '#/new' }, icon('plus'), 'Yangi murojaat') : null)),
    tabsEl, body, h('div', { style: { marginTop: '12px' } }, more));
  return { el, stop: () => stop?.() };
}

// ---- Usta va tozalik xodimi: vazifalar ----
export function tasks(ctx) {
  const { S, api } = ctx;
  setTitle('Vazifalar');
  const body = h('div', { class: 'stack' }, loading());
  const stop = api.watchRequests({ scope: 'assigned', max: 100 }, list => {
    const fresh = list.filter(r => OPEN.includes(r.status) && !r.accepted);
    const work = list.filter(r => OPEN.includes(r.status) && r.accepted);
    const done = list.filter(r => r.status === 'done').slice(0, 10);
    const sec = (title, arr, emptyText) => h('section', null, h('div', { class: 'sec-title' }, `${title} (${arr.length})`),
      arr.length ? h('div', { class: 'stack' }, arr.map(r => taskCard(r, S, api))) : h('div', { class: 'card' }, empty(emptyText)));
    clear(body,
      sec('Yangi vazifalar', fresh, 'Yangi vazifa yoʻq'),
      sec('Ish jarayonida', work, 'Qabul qilingan vazifa yoʻq'),
      done.length ? h('section', null, h('div', { class: 'sec-title' }, 'Oxirgi bajarilganlar'), h('div', { class: 'card list' }, done.map(r => reqItem(r)))) : null);
  }, e => clear(body, failed(e)));
  const el = h('div', { class: 'stack' },
    pageHead('Mening vazifalarim'),
    body);
  return { el, stop };
}

function taskCard(r, S, api) {
  const actions = [];
  const run = (action, label, cls, ic) => h('button', { class: `btn ${cls}`, type: 'button', onclick: e => busy(e.currentTarget, async () => { await api.act(r, action); await syncInventory(api, S, r, action); toast(label === 'Qabul qilish' ? 'Vazifa qabul qilindi' : label === 'Davom ettirish' ? 'Ish davom ettirildi' : 'Ish boshlandi deb belgilandi'); }) }, icon(ic), label);
  if (can(S.user, 'accept', r)) actions.push(run('accept', 'Qabul qilish', 'btn-primary', 'check'));
  if (can(S.user, 'start', r)) actions.push(run('start', 'Ishni boshladim', 'btn-dark', 'wrench'));
  if (can(S.user, 'done', r)) actions.push(h('a', { class: 'btn btn-ok', href: `#/r/${r.id}?done=1` }, icon('checkCircle'), 'Bajarildi'));
  if (can(S.user, 'resume', r)) actions.push(run('resume', 'Davom ettirish', 'btn-dark', 'wrench'));
  if (can(S.user, 'pause', r) || can(S.user, 'material', r)) actions.push(h('a', { class: 'btn btn-ghost', href: '#/r/' + r.id }, icon('clock'), 'Toʻxtatish / material'));
  return h('article', { class: 'card task' + (isOverdue(r) ? ' task-late' : '') },
    h('a', { class: 'task-main', href: '#/r/' + r.id },
      h('div', { class: 'task-place' }, icon('pin'), placeLabel(r)),
      h('div', { class: 'item-title' }, r.title),
      h('div', { class: 'item-meta' }, catTag(r.category), statusBadge(r), urgTag(r), dueTag(r), holdPill(r)),
      h('div', { class: 'small muted' }, `${reqNo(r)}, ${dateTime(r.createdAt)}${r.photoCount ? `, ${r.photoCount} ta rasm` : ''}`)),
    actions.length ? h('div', { class: 'task-act' }, actions) : null);
}

// ---- Tarbiyachi: barcha murojaatlar, filtrlar va jadval ----
function adminList(ctx) {
  const { S, api, query } = ctx;
  setTitle('Murojaatlar');
  // Hamma filtr manzilda: vazifadan (?v=1) kelganda, yangilanganda va ortga qaytganda oʻsha roʻyxat
  let task = query.v === '1'; const now = () => api.now();
  const me = S.user, f = { mine: !me.superAs && me.role === 'admin' && (query.mine ? query.mine === '1' : !Object.keys(query).length), hold: query.hold || '', q: query.q || '', status: 'status' in query ? (query.status === 'all' ? '' : query.status) : 'open', cat: query.cat || '', floor: query.floor || '', who: query.who || '', urg: query.urg || '', late: query.f === 'overdue' };
  const keep = () => { task = false; setQuery('/requests', { status: f.status === 'open' ? '' : f.status || 'all', f: f.late && 'overdue', hold: f.hold, cat: f.cat, floor: f.floor, who: f.who, urg: f.urg, q: f.q, ...(me.role === 'admin' && !me.superAs ? { mine: f.mine ? '1' : '0' } : {}) }); };
  let data = null, max = Object.keys(query).length ? 1500 : 300, stop = null;
  const body = h('div', null, loading(6));
  const more = h('button', { class: 'btn btn-ghost btn-block', hidden: true, onclick: () => { max += 300; sub(); } }, 'Eskiroq murojaatlarni yuklash');

  const sel = (key, opts, label) => h('select', { class: 'select', 'aria-label': label, value: f[key], onchange: e => { f[key] = e.target.value; keep(); draw(); } },
    opts.map(([v, t]) => h('option', { value: v, selected: v === f[key] || null }, t)));
  const allow = S.user.superAs ? ['tech', 'cleaner', 'guard', 'leader', 'admin', 'binobon'] : S.user.role === 'binobon' ? ['tech', 'cleaner', 'guard'] : ['leader', 'admin'];
  const staffOpts = () => [['', 'Barcha mas’ullar'], ['none', 'Biriktirilmagan'], ...Object.entries(S.staff?.names || {}).filter(([id]) => allow.includes(S.staff?.roles?.[id]?.role)).map(([id, n]) => [id, n])];
  const whoSel = sel('who', staffOpts(), 'Mas’ul');
  const advanced = fold('Qoʻshimcha filtrlar', h('div', { class: 'filter-row' },
    field('Toifa', sel('cat', [['', 'Barcha toifalar'], ...allCats().filter(c => !c.deleted).map(c => [c.id, c.name])], 'Toifa')),
    field('Qavat', sel('floor', [['', 'Barcha qavatlar'], ...floorsOf(S.pub).map(x => [String(x), x + '-qavat']), ['0', 'Umumiy joylar']], 'Qavat')),
    field('Mas’ul xodim', whoSel),
    field('Muhimlik', sel('urg', [['', 'Barchasi'], ...URGENCY.map(x => [x, urgencyLabel(x)])], 'Muhimlik')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: f.late, onchange: e => { f.late = e.target.checked; keep(); draw(); } }), 'Faqat muddati oʻtgan')
  ), !!(f.cat || f.floor || f.who || f.late));
  const qIn = h('input', { class: 'input', type: 'search', value: f.q, placeholder: 'Raqam, mavzu, xona yoki ism', oninput: e => { f.q = e.target.value.trim().toLowerCase(); keep(); draw(); } });
  const bar = filterBar({ search: qIn, fields: [['Holat', sel('status', [['open', 'Hal qilinmagan'], ['', 'Barcha holatlar'], ...SIMPLE.map(s => [s, T.simple[s]])], 'Holat')]],
    onClear: () => clearAll() });
  const clearAll = () => { Object.assign(f, { q: '', status: 'open', cat: '', floor: '', who: '', urg: '', late: false, hold: '' }); qIn.value = ''; for (const s of filters.querySelectorAll('select')) s.value = s.getAttribute('aria-label') === 'Holat' ? 'open' : ''; advanced.querySelector('[type=checkbox]').checked = false; keep(); draw(); };
  const filters = h('div', { class: 'stack-m' }, bar.el, advanced);

  const isMine = r => !r.assignees?.length || r.assignees.includes(me.uid);
  function match(r) {
    if (f.mine && !isMine(r)) return false;
    if (f.hold && r.hold?.kind !== f.hold) return false;
    if (f.status === 'open' ? !OPEN.includes(r.status) : f.status && simpleStatus(r) !== (({ new: 'sent', done: 'confirmed' })[f.status] || f.status)) return false;
    if (f.cat && r.category !== f.cat) return false;
    if (f.floor && String(r.floor) !== f.floor) return false;
    if (f.who === 'none' ? r.assignees?.length : f.who && !r.assignees?.includes(f.who)) return false;
    if (f.urg && r.urgency !== f.urg) return false;
    if (f.late && !isOverdue(r, now())) return false;
    if (f.q) {
      const hay = [reqNo(r), r.title, r.desc, r.place, r.authorName, r.authorRoom, ...(r.assigneeNames || [])].join(' ').toLowerCase();
      if (!hay.includes(f.q.replace(/^sd-?0*/, '')) && !hay.includes(f.q)) return false;
    }
    return true;
  }
  function draw() {
    if (!data) return;
    const list = data.filter(match);
    bar.set(list.length, !!(f.q || f.status !== 'open' || f.cat || f.floor || f.who || f.urg || f.late || f.hold), [f.late && 'Muddati oʻtgan', f.hold === 'material' ? 'Material kutmoqda' : f.hold && 'Toʻxtatilgan', f.status && f.status !== 'open' && T.simple[f.status], f.who === 'none' && 'Biriktirilmagan'].filter(Boolean).join(', '));
    drawScope();
    const activeFilters = [f.cat, f.floor, f.who, f.urg, f.late].filter(Boolean).length;
    advanced.querySelector('summary span').textContent = activeFilters ? 'Qoʻshimcha filtrlar (' + activeFilters + ')' : 'Qoʻshimcha filtrlar';
    more.hidden = data.length < max;
    if (!list.length) return clear(body, h('div', { class: 'card' }, task ? taskDone(clearAll) : empty('Mos murojaat topilmadi', 'Filtrlarni oʻzgartirib koʻring.')));
    clear(body, dataTable('req', [{ h: 'Raqam', v: r => h('span', { class: 'mono nowrap' }, reqNo(r)), s: r => r.no }, { h: 'Mavzu', t: true, v: r => r.title, s: r => r.title }, { h: 'Toifa', v: r => catLabel(r.category) }, { h: 'Joy', v: r => placeLabel(r) }, { h: 'Yuborgan', v: r => r.authorName, w: false },
      { h: 'Mas’ul', v: r => (r.assigneeNames?.length ? r.assigneeNames.join(', ') : h('span', { class: 'muted' }, me.role === 'binobon' ? 'Biriktirilmagan' : 'Tarbiyachi')), s: r => r.assigneeNames?.[0] || '' }, { h: 'Holat', v: r => [statusBadge(r), simpleStatus(r) === 'check' ? h('div', { class: 'small muted' }, can(me, 'verify', r) ? 'Tekshirib yoping' : 'Talaba tasdigʻi kutilmoqda') : null, urgTag(r) ? h('div', null, urgTag(r)) : null], s: r => simpleStatus(r) },
      { h: 'Muddat', v: r => (simpleStatus(r) === 'check' ? `Javob: ${dateTime(checkBy(r))} gacha` : dueTag(r) || h('span', { class: 'muted' }, OPEN.includes(r.status) ? dateTime(dueOf(r)) : '—')), s: r => (simpleStatus(r) === 'check' ? checkBy(r) : OPEN.includes(r.status) ? dueOf(r) : 9e15) }, { h: 'Yuborilgan', n: true, v: r => ago(r.createdAt), s: r => r.createdAt }], list, draw, { href: r => '#/r/' + r.id }));
  }
  // «Menga tegishli» — tarbiyachining oʻzi hal qiladiganlari; «Butun TTJ» — sardorlarga biriktirilganlari ham. Texnik ishlar binobonda: faqat soni koʻrinadi.
  const scopeBox = h('div');
  function drawScope() {
    if (me.role !== 'admin' || me.superAs) return; let c = null; try { c = api.ttjCounts?.(); } catch { }
    const openL = (data || []).filter(r => OPEN.includes(r.status)), tech = c ? { open: c.open - openL.length, late: c.late - openL.filter(r => isOverdue(r)).length } : null, bt = (v, t, n) => h('button', { type: 'button', class: f.mine === v ? 'on' : null, 'aria-pressed': String(f.mine === v), onclick: () => { f.mine = v; keep(); draw(); } }, t, h('span', { class: 'cnt' }, n));
    clear(scopeBox, h('div', { class: 'toolbar' }, h('div', { class: 'tabs' }, bt(true, 'Menga tegishli', openL.filter(isMine).length), bt(false, 'Butun TTJ', openL.length)), !f.mine && tech?.open > 0 ? h('span', { class: 'small muted' }, `Binobonda yana ${tech.open} ta ochiq texnik murojaat${tech.late ? `, ${tech.late} tasi kechikkan` : ''}`) : null));
  }
  function sub() {
    stop?.();
    stop = api.watchRequests({ scope: 'all', max }, list => {
      data = list;
      whoSel.replaceChildren(...staffOpts().map(([v, t]) => h('option', { value: v }, t))); whoSel.value = f.who;
      draw();
    }, e => clear(body, failed(e, sub)));
  }
  sub();
  const el = h('div', { class: 'stack' },
    pageHead('Murojaatlar'),
    h('div', { class: 'stack' }, scopeBox, filters, body), h('div', { style: { marginTop: '12px' } }, more));
  return { el, stop: () => stop?.() };
}
