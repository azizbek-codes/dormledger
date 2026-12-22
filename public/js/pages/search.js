// Universal qidiruv. AI ishlatilmaydi: ma’lumot rolga koʻra bazadan olinadi va brauzerda oddiy indeks bilan qidiriladi
// (katta-kichik harf, oʻzbekcha apostrof turlari, qisman soʻz). Foydalanuvchi oʻziga ruxsat berilmagan ma’lumotni umuman yuklamaydi.
// Maxfiy murojaatlar (secret) qidiruvga kiritilmaydi.
import { h, clear } from '../core/dom.js';
import { loading, empty, setTitle, pageHead, toast, errMsg } from '../core/ui.js';
import { setQuery } from '../core/router.js';
import { allCats, floorsOf, roomsOf, capOf, roomInfo, normQ, modOn, roleLabel, placeLabel, aiOn, ttjName, POWER } from '../data/model.js';
import { pill, fmtDate } from './kit.js';
import { REPORTS } from './reports.js';
import { ST as LEAVE_ST } from './arizalar.js';
import { APPT_ST } from './reception.js';
import { FORM_ST } from './forms.js';
import T from '../i18n/uz.js';

const TYPES = { student: 'Talaba', staff: 'Xodim', room: 'Xona', floor: 'Qavat', req: 'Murojaat', inv: 'Inventar', pay: 'Toʻlov', leave: 'Ruxsatnoma', appt: 'Uchrashuv', form: 'Soʻrovnoma', report: 'Hisobot', page: 'Boʻlim', contact: 'Aloqa' };
const TTL = 5 * 6e4;
let CACHE = { key: '', at: 0, docs: null };

const once = (api, fn, ...a) => new Promise((res, rej) => { let s; s = fn.call(api, ...a, v => { res(v); setTimeout(() => s?.()); }, rej); });
const num = r => 'SD-' + String(r.no).padStart(6, '0');

async function load(api, S) {
  const u = S.user, key = u.uid + u.role + u.floor + S.notifs.length;
  if (CACHE.key === key && Date.now() - CACHE.at < TTL) return CACHE.docs;
  const names = Object.fromEntries(allCats().map(c => [c.id, c.name]));
  const D = [], add = (type, title, sub, hay, href, extra = {}) => D.push({ type, title, sub, hay: normQ(`${title} ${sub} ${hay}`), href, ...extra });
  const A = u.role === 'admin', L = u.role === 'leader', safe = p => p.catch(() => []);
  const [res, reqs, usrs, inv, leaves, appts, forms] = await Promise.all([
    A || L ? safe(once(api, api.watchResidents, { status: null })) : [],
    A || L || u.role === 'student' || u.role === 'tech' || u.role === 'cleaner' ? safe(once(api, api.watchRequests, { scope: A ? 'all' : L ? 'floor' : u.role === 'student' ? 'mine' : 'assigned', max: 5000 })) : [],
    A ? safe(once(api, api.watchUsers, {})) : [],
    modOn('inventory') && (A || L || u.role === 'tech' || u.role === 'cleaner') ? safe(api.glist('inventory', L && u.floor ? [['floor', '==', u.floor]] : [])) : [],
    modOn('leave') && (A || L || u.role === 'student') ? safe(api.glist('leaves', A || (L && !u.floor) ? [] : L ? [['floor', '==', u.floor]] : [['uid', '==', u.uid]])) : [],
    modOn('reception') && (A || u.role === 'student') ? safe(api.glist('appts', A ? [] : [['uid', '==', u.uid]])) : [],
    modOn('forms') ? safe(api.glist('forms', A ? [] : [['status', '==', 'open']])) : [],
  ]);
  for (const x of res) {
    if (x.status === 'archived' && !A) continue;
    add('student', x.name, `${x.room}-xona, ${x.floor}-qavat${x.status !== 'active' ? ', ' + (x.status === 'left' ? 'chiqib ketgan' : 'arxiv') : ''}`, `${x.patronymic || ''} ${x.phone || ''} ${x.hemisId || ''} davomat`, '#/student/' + encodeURIComponent(x.id));
  }
  for (const x of usrs) if (x.role !== 'student') add('staff', x.name, `${roleLabel(x)}${x.phone ? ', ' + x.phone : ''}`, x.email || '', '#/users');
  else if (!res.some(r => r.uid === x.uid)) add('student', x.name, `hisob, ${x.room}-xona, ${(T.userStatus[x.status] || 'holati noma’lum').toLowerCase()}`, x.email || '', '#/users');
  if (modOn('rooms') && (A || L)) for (const f of floorsOf(S.pub)) {
    if (L && u.floor && f !== u.floor) continue;
    add('floor', `${f}-qavat`, `${roomsOf(S.pub, f).length} xona`, `qavat ${f}`, '#/rooms');
    for (const r of roomsOf(S.pub, f)) { const o = res.filter(x => x.room === r && x.status === 'active'); add('room', `${r}-xona`, `${o.length}/${capOf(S.pub, r)} talaba${roomInfo(r)?.state && roomInfo(r).state !== 'ok' ? ', yopiq' : ''}`, `xona ${r} ${o.map(x => x.name).join(' ')}`, '#/room/' + r); }
  }
  for (const r of reqs) add('req', r.sensitive && !A ? '(maxfiy murojaat)' : `${num(r)}: ${r.title}`, `${names[r.category] || r.category}, ${placeLabel(r)}, ${fmtDate(r.createdAt)}`, `${r.no} ${r.place} ${r.authorName || ''} sd-${r.no}`, '#/r/' + r.id);
  for (const x of inv) add('inv', `${x.name}${x.deleted ? ' (savatchada)' : ''}`, `${x.code}, ${x.room ? x.room + '-xona' : 'umumiy'}`, `${x.cat} ${x.owner || ''}`, '#/inventory');
  for (const x of leaves) add('leave', `${x.name}: ketish`, `${fmtDate(x.from)} – ${fmtDate(x.to)}, ${(LEAVE_ST[x.status]?.[0] || 'holati noma’lum').toLowerCase()}`, `${x.room} ${x.reason}`, '#/leaves');
  for (const x of appts) add('appt', `${x.name}: qabul ${x.time}`, `${x.date.split('-').reverse().join('.')}, ${(APPT_ST[x.status]?.[0] || 'holati noma’lum').toLowerCase()}`, x.room || '', '#/reception');
  for (const f of forms) if (!f.deleted) add('form', f.title, (FORM_ST[f.status]?.[0] || '').toLowerCase(), f.desc || '', '#/forms');
  if (A) for (const [id, name] of REPORTS) add('report', name, 'Hisobot tayyorlash', '', '#/reports');
  const pages = [['Davomat', '#/attendance'], ['Murojaatlar', '#/requests'], ['Bogʻlanish', '#/contacts'], ['Bildirishnomalar', '#/notifications'], ['Profil', '#/profile'], ['Ilovani oʻrnatish', '#/install'],
    ...(modOn('leave') ? [['Kelib-ketish arizalari', '#/leaves']] : []), ...(modOn('payments') ? [['Toʻlovlar', '#/payments']] : []), ...(modOn('reception') ? [['Tarbiyachi qabuli', '#/reception']] : []), ...(modOn('forms') ? [['Soʻrovnomalar', '#/forms']] : []),
    ...(u.role === 'student' && modOn('confidential') ? [['Maxfiy murojaat', '#/secret']] : []), ...(A ? [['Sozlamalar', '#/settings'], ['Talabalar', '#/users'], ['Oʻzgarishlar tarixi', '#/history']] : []), ...(u.actAs === 'super' ? [['Tizim holati', '#/health']] : []), ...(A && (aiOn() || u.actAs === 'super') ? [['Yordamchi', '#/agent']] : [])];
  for (const [t, href] of pages) add('page', t, 'Boʻlim', '', href);
  if (u.role === 'student' || A || L) { const dir = await once(api, api.watchDirectory).catch(() => []); for (const x of dir) if (A || !x.floor || x.floor === u.floor) add('contact', x.name, `${x.title || ''}${x.phone ? ', ' + x.phone : ''}`, x.duties || '', '#/contacts'); }
  CACHE = { key, at: Date.now(), docs: D };
  return D;
}

export function search(q, docs, type = '') {
  const toks = normQ(q).split(' ').filter(Boolean);
  if (!toks.length) return [];
  const score = d => { let s = 0; const t = normQ(d.title); for (const k of toks) { if (!d.hay.includes(k)) return -1; s += t === k ? 10 : t.startsWith(k) ? 6 : t.includes(k) ? 4 : 1; } return s + (d.type === 'room' && toks.length === 1 && t.startsWith(toks[0]) ? 5 : 0); };
  return docs.filter(d => !type || d.type === type).map(d => [score(d), d]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0]).map(([, d]) => d);
}

// Superadmin va admin: 9 ta TTJ boʻyicha. Yozilgan soʻzga mos natijaning oʻzi soʻraladi, roʻyxat oldindan yuklanmaydi. Ochilganda oʻsha TTJga kiriladi.
function allTtj({ S, api, query }) {
  const input = h('input', { class: 'input search-in', type: 'search', placeholder: 'Ism, HEMIS ID yoki xona raqami', value: query.q || '', autocomplete: 'off', 'aria-label': 'Qidiruv' }), box = h('div'); let t, no = 0;
  const open = async x => { try { await api.enterTtj(x.ttj); location.hash = x.kind === 'room' ? '#/room/' + encodeURIComponent(x.room) : '#/student/' + encodeURIComponent(x.rid); } catch (e) { toast(errMsg(e), 'bad'); } };
  async function run() {
    const q = input.value.trim(), my = ++no; if (normQ(q).length < 2) return clear(box, h('p', { class: 'muted' }, 'Kamida 2 ta belgi yozing. Masalan «307» yoki familiya.'));
    try { const l = await api.searchAll(q); if (my !== no) return;
      clear(box, l.length ? [h('p', { class: 'small muted' }, `${l.length === 200 ? 'Birinchi 200 ta natija' : `${l.length} ta natija`}`), h('div', { class: 'card list' }, l.map(x => h('button', { class: 'item found', type: 'button', onclick: () => open(x) }, h('div', { class: 'item-top' }, pill(ttjName(x.ttj), 'blue'), h('b', null, x.kind === 'room' ? `${x.room}-xona` : x.name)),
        h('div', { class: 'item-meta small muted' }, x.kind === 'room' ? `${x.floor}-qavat, ${x.n} yashovchi` : [`${x.floor}-qavat`, `${x.room}-xona`, x.hemisId && `HEMIS ID ${x.hemisId}`, x.left && 'chiqib ketgan'].filter(Boolean).join(', ')))))] : empty('Hech narsa topilmadi', 'Ismning bir qismi, HEMIS ID yoki xona raqamini yozib koʻring.')); }
    catch (e) { if (my === no) clear(box, empty('Qidiruv ishlamadi', errMsg(e))); }
  }
  input.oninput = () => { clearTimeout(t); t = setTimeout(() => { setQuery('/search', { q: input.value.trim() }); run(); }, 200); }; run(); setTimeout(() => input.focus(), 50);
  return { el: h('div', { class: 'narrow stack' }, pageHead('Qidiruv'), input, box), stop: () => { no++; clearTimeout(t); } };
}

export default function searchPage({ S, api, query }) {
  if (POWER.includes(S.user.role)) { setTitle('Qidiruv'); return allTtj({ S, api, query }); }
  setTitle('Qidiruv');
  let docs = null, type = '', q = query.q || '';
  const input = h('input', { class: 'input search-in', type: 'search', placeholder: 'Ism, xona, murojaat raqami (SD-000012), jihoz...', value: q, autocomplete: 'off', 'aria-label': 'Qidiruv' });
  const chips = h('div', { class: 'chips' }), box = h('div', null, loading(3));
  let t;
  input.oninput = () => { clearTimeout(t); t = setTimeout(() => { q = input.value; draw(); }, 120); };
  function draw() {
    if (!docs) return;
    const all = search(q, docs), by = {}; all.forEach(d => { by[d.type] = (by[d.type] || 0) + 1; });
    clear(chips, all.length ? [['', `Barchasi (${all.length})`], ...Object.entries(by).map(([k, n]) => [k, `${TYPES[k]} (${n})`])].map(([k, l]) => h('button', { class: 'chip' + (type === k ? ' on' : ''), type: 'button', onclick: () => { type = k; draw(); } }, l)) : null);
    const rows = (type ? all.filter(d => d.type === type) : all).slice(0, 60);
    clear(box, !q.trim() ? h('p', { class: 'muted' }, 'Yozishni boshlang. Masalan «307»: xona, undagi talabalar va murojaatlar chiqadi.')
      : rows.length ? h('div', { class: 'card list' }, rows.map(d => h('a', { class: 'item', href: d.href }, h('div', { class: 'item-top' }, pill(TYPES[d.type], 'gray'), h('b', null, d.title)), h('div', { class: 'item-meta small muted' }, d.sub))))
        : empty('Hech narsa topilmadi', 'Boshqacha yozib koʻring: ism yoki familiyaning bir qismi, xona raqami yoki SD-000012.'));
  }
  load(api, S).then(d => { docs = d; draw(); }).catch(e => clear(box, empty('Qidiruv ishlamadi', String(e.message || e))));
  setTimeout(() => input.focus(), 50);
  return { el: h('div', { class: 'narrow stack' }, pageHead('Qidiruv'), input, chips, box) };
}
