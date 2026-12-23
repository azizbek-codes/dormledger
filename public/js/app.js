// Ilovani ishga tushirish: API, kirish holati, marshrutlar va sahifalarni almashtirish.
import { initApi, api } from './data/api.js';
import { DEMO, LIVE_READY } from './config.js';
import * as router from './core/router.js';
import { h, clear } from './core/dom.js';
import { failed, toast, setTitle, closeModals, setNavInfo } from './core/ui.js';
import { locate, allowed } from './core/nav.js';
import { shell, mountShell } from './pages/shell.js';
import { authPage, waitScreen, frame } from './pages/auth.js';
import home from './pages/home.js';
import newRequest from './pages/new-request.js';
import requests from './pages/requests.js';
import requestView from './pages/request-view.js';
import users from './pages/users.js';
import settings from './pages/settings.js';
import { notifications, profile } from './pages/misc.js';
import attendance from './pages/attendance.js';
import contacts from './pages/contacts.js';
import agent from './pages/agent.js';
import { setStaff, setCats, setRooms, setModules, modOn, setAi } from './data/model.js';
import more from './pages/more.js';
import rooms, { cleanPage, syncOcc, roomPage } from './pages/rooms.js';
import studentPage from './pages/student.js';
import inventory from './pages/inventory.js';
import payments from './pages/payments.js';
import reports from './pages/reports.js';
import reception from './pages/reception.js';
import confidential from './pages/confidential.js';
import forms from './pages/forms.js';
import searchPage from './pages/search.js';
import health from './pages/health.js';
import history from './pages/history.js';
import install from './pages/install.js';
import { startNetwork } from './data/offline.js';
import people from './pages/people.js';
import arizalar from './pages/arizalar.js';
import chain from './pages/chain.js';
import { livePage, myGatePage } from './pages/gate.js';
import activity, { achievements } from './pages/activity.js';
import ttjs from './pages/ttjs.js';
import tasks from './pages/tasks.js';
import records from './pages/records.js';
import help from './pages/help.js';
import setupPage from './pages/setup.js';
import controlPage from './pages/control.js';
import { startLang, lang } from './core/lang.js';
import { ttjPage } from './pages/univ-home.js';
import { isUniv, POWER } from './data/model.js';
import { startReminders } from './data/reminders.js';
import { installTapGuard } from './core/tapguard.js';

installTapGuard();

// Umumiy holat: hamma sahifalar shu obyektdan oʻqiydi.
export const S = { user: undefined, pub: null, staff: null, notifs: [], sys: { mode: 'normal' }, attCfg: null };

router.on('/', home);
router.on('/new', newRequest, { roles: ['student', 'admin'], only: u => u?.role === 'student' || !!u?.superAs });
router.on('/requests', requests, { roles: ['student', 'leader', 'admin', 'binobon', 'tech', 'cleaner', 'guard'] });
router.on('/r/:id', requestView, { only: u => !!u && !isUniv(u) && u.role !== 'ombud' });
router.on('/users', users, { roles: ['admin'] });
router.on('/people', people, { roles: ['super', 'uadmin', 'curator', 'admin', 'binobon'] });
// Prorektorda shu manzil faqat rasmiy davr sahifasini ochadi (pro.js proTtj)
router.on('/ttj/:n', ttjPage, { roles: ['super', 'uadmin', 'curator', 'prorector'] });
router.on('/settings', settings, { roles: ['admin'] });
router.on('/notifications', notifications);
router.on('/attendance', attendance, { roles: ['admin', 'leader', 'student'] });
router.on('/contacts', contacts, { roles: ['admin', 'binobon', 'leader', 'student', 'tech', 'cleaner', 'guard'] });
router.on('/agent', agent, { roles: ['admin'], mod: 'agent' });
router.on('/more', more);
router.on('/rooms', rooms, { roles: ['admin'], mod: 'rooms' });
router.on('/room/:id', roomPage, { roles: ['admin'], mod: 'rooms' });
router.on('/student/:id', studentPage, { roles: ['admin', 'leader'] });
router.on('/clean', cleanPage, { roles: ['cleaner'], mod: 'rooms' });
router.on('/leaves', arizalar, { roles: ['admin', 'student', 'dean'] });
router.on('/live', livePage, { roles: ['admin', 'leader'] });
router.on('/my-gate', myGatePage, { roles: ['student'] });
router.on('/tarix', c => controlPage(c, 'hist'), { roles: ['super', 'uadmin'] });
router.on('/savatcha', c => controlPage(c, 'bin'), { roles: ['super', 'uadmin'] });
router.on('/platforma', c => controlPage(c, 'mode'), { roles: ['super', 'uadmin'] });
router.on('/ttjs', ttjs, { roles: ['super', 'uadmin'] });
router.on('/ulanish', setupPage, { roles: ['super', 'uadmin'] });
router.on('/records', records, { roles: ['super', 'uadmin', 'curator'] });
router.on('/tasks', tasks, { roles: ['prorector', 'uadmin', 'curator', 'super'] });
router.on('/activity', activity, { roles: ['admin', 'leader', 'student'] });
router.on('/achievements', achievements, { roles: ['student'] });
router.on('/chain', chain, { roles: ['admin', 'curator', 'uadmin', 'super', 'prorector'] });
router.on('/inventory', inventory, { roles: ['admin', 'binobon'], mod: 'inventory' });
router.on('/payments', payments, { roles: ['admin', 'student'], mod: 'payments' });
router.on('/reports', reports, { roles: ['admin'], mod: 'reports' });
router.on('/reception', reception, { roles: ['admin'], mod: 'reception' });
router.on('/secret', confidential, { roles: ['admin', 'ombud'], mod: 'confidential' });
router.on('/forms', forms, { roles: ['admin', 'leader', 'student', 'tech', 'cleaner', 'guard'], mod: 'forms' });
router.on('/search', searchPage, { roles: ['super', 'uadmin', 'admin', 'binobon', 'leader', 'student', 'tech', 'cleaner', 'guard'], mod: 'search' });
// Texnik holat va zaxira: faqat superadmin (TTJ ichiga kirganida)
router.on('/health', health, { roles: ['admin'], only: u => u?.actAs === 'super' });
router.on('/history', history, { roles: ['admin'] });
router.on('/install', install);
router.on('/help', help);
router.on('/profile', profile);

const root = document.getElementById('app');
const PUBLIC = ['/login', '/register', '/forgot', '/taklif', '/parol'];
let stopPage = null, stopUserSubs = [], healed = false, lastUid = null;

async function boot() {
  await startLang(); // inglizcha rejim (?lang=en)
  if (!DEMO && !LIVE_READY) { registerSW(); return void clear(root, introScreen()); }
  try { await initApi(); api.whoami = () => S.user; setupDiagnostics(); registerSW(); }
  catch (e) { console.error(e); clear(root, failed(e, () => location.reload())); return; }
  // Faqat haqiqatan oʻzgarganda qayta chizamiz (aks holda yozayotgan forma tozalanib ketadi).
  // Tizim rejimi (texnik xizmat / toʻxtatish) — kirmagan foydalanuvchiga ham koʻrinadi.
  api.watchSystem(x => { const was = S.sys.mode; S.sys = x; if (x.mode !== was) render(); });
  api.watchPublic(p => { const was = JSON.stringify(S.pub); S.pub = p; if (JSON.stringify(p) !== was) render(); });
  api.onAuth(u => {
    const was = userKey(S.user);
    S.user = u;
    if (userKey(u) !== was) { onUser(); render(); }
  });
  addEventListener('hashchange', closeModals);
  // Sahifa sarlavhasi, tablar va brauzer tabi menyudagi nomdan olinadi
  setNavInfo(() => { const u = S.user; if (!u) return {}; const p = router.current().path, l = locate(p, u);
    return l.exact ? { exact: true, title: l.section.name, tabs: l.section.tabs.map(([href, label]) => [href, label, href === l.tab[0]]) } : l.extra ? { exact: true, title: l.extra[2] } : {}; });
  // «/» — qidiruv (matn yozilayotganda emas)
  addEventListener('keydown', e => { if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
    if (!S.user || S.user.status !== 'active' || !allowed('/search', S.user)) return; e.preventDefault(); if (router.current().path === '/search') document.querySelector('.search-in')?.focus(); else location.hash = '#/search'; });
  router.start(render);
}
let lastWho = '';
const userKey = u => u === undefined ? '-' : u ? [u.uid, u.ttj, u.status, u.role, u.floor, u.room, u.name, !!u.noProfile, !!u.duty, !!u.onDuty].join('|') : '0';

function onUser() {
  const u = S.user;
  const key = u ? `${u.ttj}|${u.uid}|${u.status}|${u.role}|${u.floor}|${!!u.onDuty}` : null;
  if (key === lastUid) return;
  lastUid = key;
  stopUserSubs.forEach(f => f()); stopUserSubs = [];
  S.staff = null; setStaff(null); S.notifs = []; S.dir = []; setAi(false);
  if (!u || u.status !== 'active') return;
  stopUserSubs.push(api.watchStaff(s => { S.staff = s; setStaff(s); }));
  // Universitet darajasidagi rollar (admin, prorektor, dekan, mas’ul shaxs) TTJ ichki sozlamalarini yuklamaydi
  if (isUniv(u)) { stopUserSubs.push(api.watchNotifs(list => { S.notifs = list; mountShell(S); dispatchEvent(new Event('sd:notifs')); }), startNetwork(api, S)); return; }
  // Toifalar mudir sozlamasidan: oʻzgarsa sahifa yangilanadi
  let catsKey = '';
  stopUserSubs.push(api.watchCats(list => { const k = JSON.stringify(list); setCats(list); if (catsKey && k !== catsKey) render(); catsKey = k; }));
  stopUserSubs.push(api.watchAttCfg(c => { S.attCfg = c; }));
  // Xonalar roʻyxati va modullar (mudir boshqaradi): oʻzgarsa sahifa yangilanadi
  let rk = '', mk = '';
  stopUserSubs.push(api.gdoc('config', 'rooms', d => { const k = JSON.stringify([d?.floors, d?.rooms]); setRooms(d); if (rk && k !== rk) render(); rk = k; }, () => {}));
  stopUserSubs.push(api.gdoc('config', 'modules', d => { const k = JSON.stringify(d || {}); setModules(d); if (mk && k !== mk) { render(); } mk = k; }, () => {}));
  // Bogʻlanish roʻyxati: telefon raqamlarining yagona manbasi (oʻng paneldagi aloqa ham shundan oladi)
  stopUserSubs.push(api.watchDirectory(l => { S.dir = l; dispatchEvent(new Event('sd:dir')); }, () => {}));
  if (u.role === 'admin') {
    // AI ulanmagan boʻlsa «Yordamchi» menyuda chiqmaydi (superadmindan tashqari)
    let ak = null; stopUserSubs.push(api.watchAiCfg(c => { const on = !!c?.url; setAi(on); if (ak !== null && ak !== on) render(); else if (ak === null && on) render(); ak = on; }));
    let t = null;
    stopUserSubs.push(api.watchResidents({ status: 'active' }, l => { api._res = Object.fromEntries(l.map(x => [x.id, x])); clearTimeout(t); t = setTimeout(() => syncOcc(api, S, l), 1500); }, () => {}));
  }
  stopUserSubs.push(startNetwork(api, S));
  stopUserSubs.push(startReminders(api, S));
  stopUserSubs.push(api.watchNotifs(list => { S.notifs = list; mountShell(S); dispatchEvent(new Event('sd:notifs')); }));
  if (u.role === 'admin' && !healed) { healed = true; api.adminHeal().catch(e => console.error('adminHeal', e)); }
}

function render() {
  if (S.user === undefined || !S.pub) return;
  stopPage?.(); stopPage = null;
  const r = router.current();
  const u = S.user;

  if (!u) {
    if (!PUBLIC.includes(r.path)) return router.go('/login', true);
    return mount(authPage(r.path, S));
  }
  if (PUBLIC.includes(r.path)) return router.go('/', true);
  if (u.noProfile || u.status !== 'active') return mount(waitScreen(S));
  // TTJga kirish yoki chiqishda rol almashadi: eski manzil endi yopiq boʻlsa, xabarsiz bosh sahifa ochiladi
  const who = `${u.uid}|${u.role}|${u.ttj}`;
  if (S.sys.mode !== 'normal' && !POWER.includes(u.actAs || u.role)) return mount(closedScreen(S));

  if (!r.page) { const f = shell(root, S, r.path); stopPage = () => f.stop(); clear(f.main, notFound(u)); restoreScroll(r.path); return; }
  if ((r.roles && !r.roles.includes(u.role)) || (r.only && !r.only(u))) { if (who === lastWho) toast('Bu sahifa sizning rolingiz uchun ochiq emas.', 'bad'); lastWho = who; return router.go('/', true); }
  if (r.mod && !modOn(r.mod)) { toast('Bu boʻlim tarbiyachi tomonidan vaqtincha oʻchirilgan.', 'bad'); return router.go('/', true); }

  lastWho = who;
  const frame = shell(root, S, r.path);
  const main = frame.main;
  let res;
  try { res = r.page({ S, api, params: r.params, query: r.query, go: router.go }); }
  catch (e) { console.error(e); res = failed(e, render); }
  const el = res instanceof Node ? res : res?.el;
  stopPage = () => { frame.stop(); res?.stop?.(); };
  clear(main, el);
  restoreScroll(r.path);
}
// Ichki sahifadan ortga qaytilganda avvalgi joy saqlanadi (masalan jadvaldagi raqam → roʻyxat → ortga)
// Har tarix yozuvining oʻz belgisi (history.state.k) bor: ortga qaytish yoki oddiy oʻtish ekani shundan bilinadi
let lastPath = '', curK = '', scrolls = {}; try { scrolls = JSON.parse(sessionStorage.sd_scroll || '{}'); } catch { }
function restoreScroll(path) {
  const k = window.history.state?.k, same = path === lastPath; if (k && k === curK) return;
  curK = k || Date.now().toString(36) + Math.random().toString(36).slice(2, 6); lastPath = path;
  if (!k) { window.history.replaceState({ k: curK }, ''); if (same) return; }
  const y = k ? scrolls[k] || 0 : 0, me = curK;
  window.scrollTo(0, y);
  if (y) for (const t of [60, 250]) setTimeout(() => { if (curK === me && Math.abs(scrollY - y) > 4) window.scrollTo(0, y); }, t);
}
addEventListener('scroll', () => { if (!curK || window.history.state?.k !== curK || router.current().path !== lastPath) return; scrolls[curK] = scrollY; const l = Object.keys(scrolls); if (l.length > 40) delete scrolls[l[0]]; }, { passive: true });
addEventListener('pagehide', () => { try { sessionStorage.sd_scroll = JSON.stringify(scrolls); } catch { } });

function notFound(u) {
  setTitle('Sahifa topilmadi');
  const search = allowed('/search', u) ? ['#/search', 'Qidiruv'] : ['#/more', 'Barcha boʻlimlar'];
  return h('section', { class: 'not-found' }, h('h1', null, 'Sahifa topilmadi'), h('p', { class: 'muted' }, 'Bunday manzil yoʻq yoki u oʻzgargan.'),
    h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/' }, 'Bosh sahifa'), h('a', { class: 'btn btn-ghost', href: search[0] }, search[1])));
}

function closedScreen(S) {
  const m = S.sys.mode;
  const title = { maintenance: 'Texnik xizmat ishlari olib borilmoqda', shutdown: 'Platforma vaqtincha toʻxtatilgan', closed: 'Platforma faoliyati yakunlangan' }[m];
  const text = { maintenance: 'Sayt tez orada qayta ishlaydi. Ma’lumotlaringiz saqlanadi.', shutdown: 'Tarbiyachi platformaga kirishni vaqtincha toʻxtatgan. Ma’lumotlar saqlangan.', closed: 'Bu platforma yopilgan. Savollar boʻlsa, TTJ tarbiyachisiga murojaat qiling.' }[m];
  return h('div', { class: 'auth' }, h('div', { class: 'auth-box' }, h('div', { class: 'card card-b auth-card stack' },
    h('h1', null, title), h('p', { class: 'muted' }, text), S.sys.reason ? h('p', { class: 'small' }, 'Izoh: ', S.sys.reason) : null,
    (S.pub?.emergency || []).length ? h('p', { class: 'small' }, 'Favqulodda holatda: ', S.pub.emergency.map((x, i) => [i ? ', ' : '', h('a', { href: 'tel:' + x.phone }, x.phone), ' ', x.name.toLowerCase()])) : null,
    h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: () => api.signOut() }, 'Chiqish'))));
}

// Haqiqiy baza ulanmaguncha asosiy manzilda chiqadigan sahifa
function introScreen() {
  setTitle('');
  return frame({}, 'TTJ boshqaruvi', 'Tizim universitet bazasiga hali ulanmagan, kirish yopiq.', h('a', { class: 'btn btn-primary btn-block btn-lg', href: '?demo' + (lang === 'en' ? '&lang=en' : '') }, 'Namunani koʻrish'));
}

function mount(res) {
  setTitle('');
  stopPage = res?.stop || null;
  clear(root, res instanceof Node ? res : res.el);
}

boot();

// Xatolarni (maxfiy ma’lumotsiz) mudir koʻrishi uchun yozib borish
function setupDiagnostics() {
  const noisy = /ResizeObserver|Script error|Non-Error promise|AbortError|network request failed/i;
  addEventListener('error', e => { const m = e.message || ''; if (!noisy.test(m)) api?.logError?.('js', m); });
  addEventListener('unhandledrejection', e => { const m = String(e.reason?.message || e.reason || ''); if (!noisy.test(m) && !e.reason?.uz) api?.logError?.(/permission|unavailable|network/i.test(m) ? 'db' : 'promise', m); });
}
// Ilova (PWA): oflayn ochilish uchun xizmat ishchisi
function registerSW() {
  if (!('serviceWorker' in navigator) || new URLSearchParams(location.search).has('nosw')) return;
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(e => console.warn('sw', e)));
}
