// Demo backend: localStorage’da ishlaydi, haqiqiy bazaga tegmaydi. Barcha ism va murojaatlar — namuna.
// Ruxsatlar firestore.rules’ga oʻxshatib tekshiriladi, shunda demoda sinash ma’noli boʻladi.
import { NOW, buildRequest, createdNotifs, act as doAct, syncStaff, sameStaff } from './logic.js';
import { ownerText, planError, mergeHemis, leaveLate, GATE_CHECK, checkBy, attRate, checkReport, can, HOUR, DAY, MIN, defaultCats, catsDoc, ATT_DEFAULT, attCan, dutyDate, tkDate, dayBase, tkMinutes, GRANTS, ONE_PER_TTJ, TTJS, ttjName, roleLabel, OPEN, isOverdue, dueOf, TTJ_ROLES, POWER, techCat, setTtjs, ttjActive, housingTotals, normQ, availableCapacity, defaultRooms, REP_KEYS, accountOf, simpleStatus, placeLabel, roomsFromPlan, UNIVERSITY, canGrant, canBlock, canChangeRole, FACULTIES, reqNames } from './model.js';
import { sha, newToken, checkInvite, checkPass, inviteState, INVITE_ERR, INVITE_DAYS } from './access.js';
import { seedAll, LEAVE_TEMPLATE, emptyStore, EMERGENCY, hash, timeOn, yearStart, nightIn } from './demo-seed.js';
import { UzError } from '../core/ui.js';
import { dur, dateText } from '../core/fmt.js';
import T from '../i18n/uz.js';

const KEY = 'sd_demo_v8', KEY_E = 'sd_demo_empty', PH = 'sd_demo_ph_', PASS = 'demo1234';
const subs = new Set();
// R — butun demo bazasi: { univ: universitet darajasi, ttj: {1..9} }. db — hozirgi foydalanuvchining doʻkoni (TTJ yoki univ).
let R, db, me = null, authCbs = new Set();
const storeOf = k => (k === 'u' || !k ? R.univ : R.ttj[k]);
const stores = () => [['u', R.univ], ...Object.entries(R.ttj)];
const allUsers = () => stores().flatMap(([k, st]) => Object.entries(st.users).map(([id, u]) => [k, id, u]));
const findEmail = em => allUsers().find(([, , u]) => (u.email || '').toLowerCase() === em);
function bind() {
  const sess = R.session, st = sess ? storeOf(sess.st) : null, u = st?.users[sess.uid];
  me = u ? withId(u, sess.uid) : null;
  db = u ? st : R.univ;
  // Superadmin/admin TTJ ichiga kirgan: shu TTJ doʻkoni, tarbiyachi va binobonning barcha huquqi bilan
  if (u && sess.asTtj && POWER.includes(u.role) && R.ttj[sess.asTtj]) {
    db = R.ttj[sess.asTtj];
    me = { ...me, role: 'admin', ttj: +sess.asTtj, actAs: u.role, superAs: true, title: `${T.roles[u.role]}, ${ttjName(+sess.asTtj)}` };
  }
  // Talaba berilgan sardorlik vazifasini bajaryapti: hisobi talabaligicha qoladi
  if (u?.duty && u.status === 'active' && sess.duty) me = { ...me, role: 'leader', floor: u.duty.floor, onDuty: true };
}
const userRec = () => storeOf(R.session.st).users[R.session.uid];

// Demo pochta: xatlar shu oynada turadi, bazaga va haqiqiy emailga chiqmaydi
const mailbox = () => { try { return JSON.parse(sessionStorage.getItem('sd_demo_mail') || '[]'); } catch { return []; } };
const mail = (to, subject, text, btn, hash) => { try { sessionStorage.setItem('sd_demo_mail', JSON.stringify([{ to, subject, text, btn, link: hash, at: Date.now() }, ...mailbox()].slice(0, 20))); } catch { } };
const supers = () => Object.values(R.univ.users).filter(x => x.role === 'super' && x.status === 'active').length;
const onePer = (v, self) => { if (ONE_PER_TTJ.includes(v.role) && Object.values(R.univ.grants).some(g => g.role === v.role && g.ttj === v.ttj && g.email !== (self || v.email) && ['waiting', 'joined'].includes(g.status))) throw new UzError(T.errors['one-per-ttj'], 'one-per-ttj'); };
const dropInvites = email => { for (const i of Object.values(R.univ.invites || {})) if (i.email === email && !i.usedAt) i.revokedAt ||= Date.now(); };
async function sendInvite(g) {
  const t = newToken(), now = Date.now(), h = await sha(t); dropInvites(g.email);
  (R.univ.invites ||= {})[h] = { email: g.email, name: g.name, role: g.role, ttj: g.ttj, floor: g.floor, title: g.title, faculty: g.faculty, by: R.session.uid, at: now, exp: now + INVITE_DAYS * DAY };
  mail(g.email, 'TTJ boshqaruvi: saytga taklif', `${g.name}, sizga «${[g.title || T.roles[g.role], g.ttj ? ttjName(g.ttj) : ''].filter(Boolean).join(', ')}» vazifasi uchun kirish ochildi. Tugmani bosib, oʻzingiz parol qoʻying. Havola 7 kun amal qiladi va bir marta ishlaydi.`, 'Saytga kirish', '#/taklif?t=' + t);
}
function addNoLogin(u, d) {
  const v = { name: String(d.name || '').trim(), role: d.role, ttj: ['admin', 'binobon'].includes(u.role) ? u.ttj : +d.ttj || 0, floor: d.role === 'leader' ? +d.floor || 0 : 0, title: String(d.title || '').trim(), faculty: '' };
  if (!canGrant(u, v)) throw deny(); if (v.name.length < 3) throw new UzError('Ism-familiyani toʻliq yozing.', 'name'); if (TTJ_ROLES.includes(v.role) && !TTJS.includes(v.ttj)) throw new UzError('TTJni tanlang.', 'ttj');
  const k = 'emailsiz-' + uid(), g = R.univ.grants[k] = { ...v, email: k, by: R.session.uid, byName: u.name, byRole: u.role, at: Date.now(), status: 'nologin', uid: null }; staffLog('Emailsiz xodim qoʻshildi', g); save();
}
const staffLog = (action, g, more = '') => ulog(action, [g.name, more || [T.roles[g.role], g.ttj ? ttjName(g.ttj) : '', g.role === 'leader' && g.floor ? g.floor + '-qavat' : '', g.faculty].filter(Boolean).join(', '), g.email && !g.email.startsWith('emailsiz') ? g.email : ''].filter(Boolean).join(' — '));

const deny = () => { const e = new Error('permission-denied'); e.code = 'permission-denied'; return e; };
const stamp = o => { const n = Date.now(); for (const k in o) if (o[k] === NOW) o[k] = n; return o; };
const clone = o => structuredClone(o);
const uid = () => Math.random().toString(36).slice(2, 10);

// Brauzer xotirasi cheklangan (Safari ~5 MB), namuna esa katta: 1700 talaba, oʻquv yili davomati, murojaat va toʻlov tarixi.
// Shuning uchun namuna har safar bir xil qoidadan qayta hosil qilinadi (BASE), xotirada esa faqat foydalanuvchi oʻzgartirgan joylar (farq) turadi.
let BASE = null, SIG = 0, T0 = 0;
const clockNow = () => T0 || Date.now(); // namuna tuzilayotganda — uning yaratilgan vaqti
function dropOld() { try { for (const k of Object.keys(localStorage)) if (/^sd_demo_v\d+$/.test(k) && k !== KEY) localStorage.removeItem(k); } catch { } }
function base(at) {
  if (BASE?.at === at) return;
  const keep = R; T0 = at;
  try { R = seedAll(at); R.at = at; migrate(); for (const st of Object.values(R.ttj)) { actsOf(st); gateState(st); } BASE = R; } finally { R = keep; T0 = 0; }
  SIG = hash(JSON.stringify([BASE.univ, BASE.ttj[1].requests, BASE.ttj[2].residents, BASE.ttj[1].g, Object.values(BASE.ttj).map(s => [Object.keys(s.att).length, Object.keys(s.requests).length])]));
}
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
// Farq: s — yangi yoki oʻzgargan qiymat, n — ichki farq, d — oʻchirilgan kalitlar
function diff(a, b) {
  let out = null; const put = (t, k, v) => { ((out ||= {})[t] ||= {})[k] = v; };
  for (const k in b) { const x = a[k], y = b[k];
    if (x === y) continue;
    if (y === undefined) { if (x !== undefined) ((out ||= {}).d ||= []).push(k); continue; }
    if (plain(x) && plain(y)) { const d = diff(x, y); if (d) put('n', k, d); }
    else if (!(Array.isArray(x) && Array.isArray(y) && JSON.stringify(x) === JSON.stringify(y))) put('s', k, y); }
  for (const k in a) if (!(k in b) && a[k] !== undefined) ((out ||= {}).d ||= []).push(k);
  return out;
}
function patchIn(o, d) {
  if (!d) return o;
  for (const k of d.d || []) delete o[k];
  for (const k in d.n || {}) patchIn(o[k] ||= {}, d.n[k]);
  return Object.assign(o, d.s || {});
}
function fresh() { const at = Date.now(); base(at); return structuredClone(BASE); }
// «Boʻsh holatni koʻrish»: namuna yozuvlari vaqtincha yashiriladi, asosiy namuna (KEY) ga umuman yozilmaydi. Bu rejimdagi oʻzgarishlar alohida KEY_E da turadi.
let EMPTY = false, NETFAIL = false;
const offline = () => { const e = new Error('unavailable'); e.code = 'unavailable'; return e; };
function emptyR(src) {
  // Hisoblar faqat rolni almashtirib koʻrish uchun qoladi (viewer): xodimlar soni va roʻyxatlarga kirmaydi
  const v = o => Object.fromEntries(Object.entries(o).filter(([id, u]) => u.status === 'active' && !/_u\d+$/.test(id)).map(([id, u]) => [id, { ...structuredClone(u), viewer: true, lastRequestAt: 0, residentId: undefined }]));
  const univ = { ...emptyStore({ ...structuredClone(src.univ.pub), contacts: [] }), users: v(src.univ.users), ttjs: structuredClone(src.univ.ttjs), template: src.univ.template, leaves: {}, reports: {}, digests: {}, tasks: {}, grants: {}, proReviews: {} }, ttj = {};
  for (const [n, st] of Object.entries(src.ttj)) ttj[n] = { ...emptyStore({ ...structuredClone(st.pub), floors: 0, roomsPerFloor: 0, contacts: [] }), users: v(st.users), acts: {}, achv: {}, g: { config: { rooms: { floors: [], rooms: [], showFree: false, occ: {} } } }, gate: { manual: [], ext: [], guests: {}, blocked: {}, devices: [] } };
  return { v: 8, at: src.at, empty: true, session: src.session ? { uid: src.session.uid, st: src.session.st } : null, clock: src.clock || 0, univ, ttj };
}
const write = () => EMPTY ? localStorage.setItem(KEY_E, JSON.stringify(R)) : localStorage.setItem(KEY, JSON.stringify({ v: 8, at: R.at, sig: SIG, d: diff(BASE, R) }));
function load() {
  dropOld();
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (x?.v !== 8 || !x.at) return null;
    base(x.at); return x.sig === SIG ? patchIn(structuredClone(BASE), x.d) : null; } catch (e) { console.warn('demo', e); return null; }
}
// Oʻchirsa boʻladigan yozuvlar: qayerda turadi va nomi
const BIN = {
  resident: { label: 'Talaba', at: () => db.residents, name: x => x.name }, request: { label: 'Murojaat', at: () => db.requests, name: (x, id) => `SD-${String(id).padStart(6, '0')} ${x.title}` },
  payment: { label: 'Toʻlov', at: () => db.g?.payments, name: x => x.name }, act: { label: 'Tadbir', at: () => actsOf(db), name: x => x.title }, att: { label: 'Davomat', at: () => db.att, name: x => `${x.floor}-qavat, ${x.date.split('-').reverse().join('.')}` }, appt: { label: 'Uchrashuv', at: () => db.g?.appts, name: x => x.name },
  leave: { label: 'Ariza', univ: true, at: () => R.univ.leaves, name: x => x.name }, report: { label: 'Hisobot', univ: true, at: () => R.univ.reports, name: x => `${ttjName(x.ttj)}, ${fmtD(x.from)}–${fmtD(x.to)}` }, task: { label: 'Topshiriq', univ: true, at: () => R.univ.tasks, name: x => x.title || x.text || '' },
};
// ---- Oʻzgarishlar tarixi: har saqlashda oldingi holat bilan farqdan avtomatik yoziladi (amal uni «unutib» qoldira olmaydi) ----
const KEY_H = 'sd_demo_tarix'; let HIST = [], SEEN = null, BE = null;
try { HIST = JSON.parse(localStorage.getItem(KEY_H)) || []; } catch { }
const SKIP = /^(session|clock|at|empty|v)\b|\.(notifs|audit|resets|invites|alertsSent|trash|occ|counter|lastSeenAt|lastRequestAt|lateNotified|updatedAt|rev|routeApplied|ph|lastSync|history|versions|events|usedAt)(\.|$)|\._/;
const AREA = { residents: 'Talabalar', requests: 'Murojaatlar', att: 'Davomat', users: 'Hisoblar', grants: 'Xodimlar', leaves: 'Arizalar', reports: 'Hisobotlar', payments: 'Toʻlovlar', feeAcc: 'Toʻlov imtiyozi', inventory: 'Inventar', config: 'Sozlamalar', acts: 'Tadbirlar', achv: 'Yutuqlar', gate: 'Turniket tuzatishlari', pub: 'TTJ ma’lumotlari', staff: 'Yoʻnaltirish', cats: 'Toifalar', directory: 'Bogʻlanish', system: 'Platforma rejimi', ttjs: 'TTJlar', tasks: 'Topshiriqlar', forms: 'Soʻrovnomalar', attCfg: 'Davomat vaqti' };
function flat(d, p = '', o = new Map()) { if (!d) return o; for (const k in d.s || {}) o.set(p + k, d.s[k]); for (const k of d.d || []) o.set(p + k, undefined); for (const k in d.n || {}) flat(d.n[k], p + k + '.', o); return o; }
const getP = (o, p) => { let x = o; for (const k of p.split('.')) { if (x == null) return undefined; x = x[k]; } return x; };
const brief = v => { if (v === undefined) return null; const s = typeof v === 'string' ? v : JSON.stringify(v, (k, x) => (k === 'ph' ? undefined : typeof x === 'string' && x.startsWith('data:') ? '[rasm]' : x)); return s && s.length > 300 ? s.slice(0, 300) + '…' : s; };
// Bitta qiymatning ichki farqi: obyekt va raqamli roʻyxatlar (xonalar, TTJlar) element boʻyicha ajratiladi
function leaves2(p, a, b, out) {
  if (JSON.stringify(a) === JSON.stringify(b) || SKIP.test('.' + p) || SKIP.test(p)) return;
  if (plain(a) && plain(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) leaves2(p + '.' + k, a[k], b[k], out); return; }
  if (Array.isArray(a) && Array.isArray(b) && [...a, ...b].every(x => x && (x.id ?? x.n) != null)) { const K = x => String(x.id ?? x.n), A = Object.fromEntries(a.map(x => [K(x), x])), B = Object.fromEntries(b.map(x => [K(x), x])); for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) leaves2(p + '.' + k, A[k], B[k], out); return; }
  out.push([p, a, b]);
}
function remember() {
  const base0 = EMPTY ? BE ||= clone(R) : BASE; if (!base0) return; const now = flat(diff(base0, R));
  if (SEEN) { const out = []; for (const p of new Set([...SEEN.keys(), ...now.keys()])) { if (SKIP.test(p)) continue; const has = m => m.has(p), a = has(SEEN) ? SEEN.get(p) : getP(base0, p), b = has(now) ? now.get(p) : getP(base0, p); leaves2(p, a, b, out); }
    if (out.length) { const u = R.session && userRec(), g = new Map(); for (const [p, a, b] of out) { let s = p.split('.'), ttj = 0; if (s[0] === 'ttj') { ttj = +s[1]; s = s.slice(2); } else s = s.slice(1); if (s[0] === 'g') s = s.slice(1); const key = [ttj, s[0], s[1]].join('|'); if (!g.has(key)) g.set(key, { ttj, coll: s[0], id: s[1] || '', ch: [] }); g.get(key).ch.push([s.slice(2).join('.') || '', brief(a), brief(b)]); }
      for (const x of [...g.values()].slice(0, 40)) { const box = x.ttj ? R.ttj[x.ttj] : R.univ, d = (box?.[x.coll] || box?.g?.[x.coll])?.[x.id]; HIST.push({ at: Date.now(), by: R.session?.uid || '', byName: u?.name || 'Tizim', role: u?.role || '', ttj: x.ttj, area: AREA[x.coll] || 'Boshqa', id: x.id, name: d?.name || d?.title || (x.coll === 'requests' ? 'SD-' + x.id.padStart(6, '0') : x.id), changes: x.ch.slice(0, 20), more: Math.max(0, x.ch.length - 20) }); }
      if (HIST.length > 1500) HIST = HIST.slice(-1500); // faqat namunada: brauzer xotirasi cheklangan
      try { localStorage.setItem(KEY_H, JSON.stringify(HIST)); } catch { HIST = HIST.slice(-300); try { localStorage.setItem(KEY_H, JSON.stringify(HIST)); } catch { } } } }
  SEEN = structuredClone(now);
}
function save() {
  remember();
  try { write(); }
  catch { throw new UzError(T.errors.quota, 'quota'); }
  emit();
}
function emit() {
  bind();
  for (const f of authCbs) f(me && clone(me));
  for (const f of subs) { try { f(); } catch (e) { console.error(e); } }
}
const withId = (u, id) => u ? { uid: id, ...u } : null;
function watch(fn) { subs.add(fn); queueMicrotask(fn); return () => subs.delete(fn); }
addEventListener('storage', e => { if (e.key === KEY && !EMPTY) { R = load() || fresh(); migrate(); emit(); } });

// ---- Ruxsat (rules’ga oʻxshash) ----
// Texnik murojaat (elektr, suv, tozalik ...): binobon koʻradi. Qolganlari: tarbiyachi.
const techReq = r => ['tech', 'cleaner'].includes((db.cats?.list || []).find(c => c.id === r.category)?.kind);
function canRead(u, r) {
  if (!u || u.status !== 'active') return false;
  if (u.superAs || r.authorUid === u.uid || (r.assignees || []).includes(u.uid)) return true;
  if (u.role === 'admin') return true; // texnigi — faqat koʻrish (model.js viewOnly)
  if (u.role === 'binobon') return techReq(r) && !r.sensitive;
  return u.role === 'leader' && !r.sensitive && (!u.floor || r.floor === u.floor);
}
const active = () => { if (!me || me.status !== 'active') throw deny(); return me; };
const admin = () => { if (active().role !== 'admin') throw deny(); return me; };
// Tizim rejimi (butun platforma): normal | maintenance | shutdown | closed. Superadmin va admindan boshqa hamma uchun yopiladi.
const sysOpen = () => (R.univ.system?.mode || 'normal') === 'normal', isPower = u => POWER.includes(u?.actAs || u?.role);
const activeOpen = () => { const u = active(); if (!isPower(u) && !sysOpen()) throw deny(); return u; };
const leaderOf = (u, floor) => u.role === 'admin' || (u.role === 'leader' && (!u.floor || u.floor === floor));
const nowMs = () => clockNow() + (R?.clock || 0);
const ATT_KEYS = ['p', 'a', 'e'];
// Jurnalda ichki kalit emas, oʻzbekcha nom yoziladi
const KEYN = { name: 'ism', patronymic: 'otasining ismi', phone: 'telefon', floor: 'qavat', room: 'xona', uid: 'hisob', status: 'holat', req: 'soʻrov', dormName: 'TTJ nomi', university: 'universitet', emergency: 'favqulodda raqamlar', facePlace: 'Face ID joyi', contacts: 'aloqa', floors: 'qavatlar', roomsPerFloor: 'xonalar', bedsPerRoom: 'oʻrinlar', role: 'rol', title: 'lavozim' };
const keyNames = o => Object.keys(o).map(k => KEYN[k] || 'boshqa ma’lumot').filter((x, i, a) => a.indexOf(x) === i).join(', ');

// Eski demo ma’lumotini yangilash: TTJ roʻyxati (saytdan boshqariladi), universitet nomi
function migrate() {
  R.univ.ttjs ||= Object.keys(R.ttj).map(Number).sort((a, b) => a - b).map(n => ({ n, name: `${n}-TTJ`, active: true, createdAt: 0 }));
  for (const st of [R.univ, ...Object.values(R.ttj)]) if (st.pub && (!st.pub.university || /namuna/.test(st.pub.university))) st.pub.university = UNIVERSITY;
  setTtjs(R.univ.ttjs);
  for (const t of R.univ.ttjs) if (R.ttj[t.n]?.pub) R.ttj[t.n].pub.dormName = t.name;
  // Har TTJda bitta xonalar roʻyxati boʻlsin: xarita, sozlama va hisobot shundan oʻqiydi
  for (const st of Object.values(R.ttj)) { const c = ((st.g ||= {}).config ||= {}); if (!c.rooms?.rooms) c.rooms = { ...defaultRooms(st.pub), showFree: false, occ: {}, ...(c.rooms || {}) }; }
  if (R.empty) return; // boʻsh holat: hech qanday namuna qoʻshilmaydi
  seedMore();
  // Namuna (bir marta): 1- va 5-TTJning oldingi davrdagi tasdiqlangan hisobotlari — jamlash va taqqoslash koʻrinsin
  if (R.univ.reports && !R.univ._seedRep) {
    R.univ._seedRep = true;
    const d0 = dayBase(tkDate(clockNow())), who = R.univ.users.u_uadmin?.name || 'Admin';
    for (const [n, a, b] of [1, 4, 5, 6, 7, 8, 9].map(k => [k, 40, 26])) {
      const st = R.ttj[n], t = st && Object.entries(st.users).find(([, x]) => x.role === 'admin'); if (!t) continue;
      const from = d0 - a * DAY, to = d0 - b * DAY + DAY - 1, at = to + (15 * 60 + hash('p' + n) % 290) * 6e4;
      R.univ.reports[`P${n}_${a}`] = { ttj: n, from, to, status: 'approved', byUid: t[0], byName: t[1].name, snap: null, corr: {}, versions: [], issues: 'Jiddiy muammo yoʻq.', help: '', curatorNote: '', adminNote: '', createdAt: at - 9 * HOUR, updatedAt: at, approvedAt: at, approvedBy: who,
        history: [{ at: at - 9 * HOUR, by: t[1].name, role: 'admin', text: 'Hisobot yuborildi' }, { at, by: who, role: 'uadmin', text: 'Admin tasdiqladi, prorektorga chiqarildi' }] };
    }
  }
  seedOffice(); alignAtt();
  for (const report of Object.values(R.univ.reports || {})) {
    if (!report.snap && report.status !== 'draft') report.snap = snapOf(report.ttj, report.from, report.to);
  }
}
// Xilma-xil namuna (bir marta): 1-TTJ toʻlovlari (toʻliq, qisman, muddati kelmagan, qarzdor, chek tekshiruvda) va xonalarga mos inventar
function seedMore() {
  for (const [k, st] of Object.entries(R.ttj)) if (st.g?.config?.fees && !st.g._seedP) seedPays(+k, st);
  const st = R.ttj[1]; if (!st || st.g?._seedD) return;
  const g = (st.g ||= {}), now = clockNow(), H = s => hash(s) % 100;
  // Inventar: har yashash xonasiga karavat, shkaf, stol; har qavatga muzlatkich; holatlar turlicha
  g.inventory ||= {};
  let no = Math.max(0, ...Object.values(g.inventory).map(i => parseInt(String(i.code || '').replace(/\D/g, ''), 10) || 0));
  const owner = Object.values(st.users).find(x => x.role === 'binobon')?.name || '';
  const stOf = s => { const k = H(s); return k < 84 ? 'ok' : k < 91 ? 'fix' : k < 95 ? 'fixing' : k < 98 ? 'bad' : 'written'; };
  const add = (name, qty, floor, room) => { const code = 'INV-' + String(++no).padStart(4, '0');
    g.inventory['iv' + no] = { code, name, cat: name, qty, floor, room, state: stOf(code), acquired: timeOn(now - (200 + hash(code) % 600) * DAY, code, now), value: 0, owner, note: '', photo: '', repairs: [], moves: [], deleted: false, holderRid: '', holderName: '', createdAt: timeOn(now - 100 * DAY, code + 'c', now), updatedAt: timeOn(now - (5 + hash(code) % 60) * DAY, code + 'u', now) }; };
  const rooms = g.config?.rooms?.rooms || Array.from({ length: st.pub.floors }, (_, f) => Array.from({ length: st.pub.roomsPerFloor }, (_, i) => ({ id: `${f + 1}${String(i + 1).padStart(2, '0')}`, floor: f + 1, cap: st.pub.bedsPerRoom }))).flat();
  const have = new Set(Object.values(g.inventory).map(i => i.room + ':' + i.name));
  for (const r of rooms) { if ((r.type || 'live') !== 'live') continue;
    if (!have.has(r.id + ':Karavat')) add('Karavat', r.cap, r.floor, r.id);
    if (!have.has(r.id + ':Shkaf')) add('Shkaf', Math.ceil(r.cap / 2), r.floor, r.id);
    if (!have.has(r.id + ':Stol')) add('Stol', 1, r.floor, r.id); }
  for (const f of [...new Set(rooms.map(r => r.floor))]) add('Muzlatkich', 1, f, '');
  g._seedD = true;
}
// Toʻlovlar (har TTJ, bir marta): hamma talabada kamida bitta toʻlov. Toʻliq, jadval boʻyicha, qarzdor, cheki tekshiruvda va muddati uzaytirilganlar.
function seedPays(n, st) {
  const g = st.g, now = clockNow(), fees = g.config.fees, end = dd => dayBase(tkDate(now + dd * DAY)) + DAY - 1, adm = Object.entries(st.users).find(([, x]) => x.role === 'admin')?.[0] || '';
  fees.total = 1200000; fees.dues = [{ date: end(-20), amount: 400000 }, { date: end(10), amount: 400000 }, { date: end(70), amount: 400000 }];
  g.payments ||= {}; g.feeAcc ||= {};
  for (const [rid, r] of Object.entries(st.residents)) {
    if (r.status !== 'active') continue;
    const k = hash(rid + 'pay') % 100, live = Math.max(2, Math.floor((now - r.addedAt) / DAY)); let i = 0;
    // pos: 0 — joylashgan kun, 1 — bugun
    const pay = (amount, pos, status = 'confirmed') => { const id = `P${rid}_${++i}`, date = Math.min(timeOn(r.addedAt + pos * live * DAY, id, now, 9, 17), now - 9e5);
      g.payments[id] = { uid: r.uid || '', rid, name: r.name, floor: r.floor, room: r.room, amount, date, year: fees.year, method: ['Bank oʻtkazmasi', 'Payme', 'Click'][hash(id) % 3], note: '', receipt: '', status, ...(status === 'confirmed' ? { confirmedAt: Math.min(date + (25 + hash(id) % 400) * 6e4, now - 6e4), by: adm } : {}), createdAt: date }; };
    const p = s => hash(rid + s) % 100 / 100;
    if (k < 32) { pay(600000, 0.02 + p('a') * 0.2); pay(600000, 0.4 + p('b') * 0.5); }
    else if (k < 52) pay(400000, 0.02 + p('a') * 0.6);
    else if (k < 68) { pay(200000, 0.02 + p('a') * 0.2); pay(200000, 0.4 + p('b') * 0.35); }
    else if (k < 82) pay(p('c') < 0.5 ? 150000 : 250000, 0.02 + p('a') * 0.4);
    else if (k < 92) { pay(200000, 0.02 + p('a') * 0.3); pay(200000, 0.96 + p('b') * 0.03, 'pending'); }
    else { pay(200000, 0.02 + p('a') * 0.3); g.feeAcc['A' + rid] = { rid, uid: r.uid || '', name: r.name, graceUntil: end(12), note: 'Toʻlov muddati uzaytirilgan' }; }
  }
  // Koʻchishlar: taxminan har oʻn beshinchi talaba yil davomida xonasini almashtirgan
  g.moves ||= {};
  for (const [rid, r] of Object.entries(st.residents)) if (hash(rid + 'mv') % 15 === 0) { const from = `${r.floor}${String(1 + hash(rid + 'fr') % (st.pub.roomsPerFloor || 12)).padStart(2, '0')}`; if (from === r.room) continue;
    g.moves['M' + rid] = { rid, name: r.name, type: 'move', from, to: r.room, note: ['Talabaning iltimosi', 'Kursdoshlari bilan bir xona', 'Xona ta’miri'][hash(rid) % 3], by: adm, byName: st.users[adm]?.name || '', at: timeOn(r.addedAt + (8 + hash(rid + 'dt') % 40) * DAY, rid + 'mv', now) }; }
  g._seedP = true;
}
export function createDemo() {
  try { const x = JSON.parse(localStorage.getItem(KEY_E)); if (x?.empty && x.v === 8) { EMPTY = true; R = x; } } catch { }
  if (!EMPTY) R = load() || fresh();
  migrate();
  bind(); remember();
  const api = {
    mode: 'demo',

    // ---- Kirish ----
    onAuth(cb) { authCbs.add(cb); queueMicrotask(() => cb(me && clone(me))); return () => authCbs.delete(cb); },
    async signIn(email, pass) {
      const f = findEmail(email.trim().toLowerCase()), u = f?.[2];
      if (!u || (u.ph ? u.ph !== await sha(f[1] + pass) : pass !== PASS)) { const e = new Error(); e.code = 'auth/invalid-credential'; throw e; }
      R.session = { uid: f[1], st: f[0] }; u.lastSeenAt = Date.now(); save();
    },
    // ---- Taklif va parol havolalari (server: worker/kirish.js, bu yerda uning namunasi). Sir faqat xatda; bazada xeshi turadi ----
    async inviteInfo(token) { const i = R.univ.invites?.[await sha(token)], s = inviteState(i, Date.now()); return s === 'ok' ? { ok: true, name: i.name, email: i.email, role: i.role, ttj: i.ttj, floor: i.floor, title: i.title, faculty: i.faculty, exp: i.exp } : { ok: false, state: s, err: INVITE_ERR[s] }; },
    async acceptInvite(token, pass, pass2) {
      const h = await sha(token), er = checkPass(pass, pass2); if (er) throw new UzError(er, 'pass');
      const i = R.univ.invites?.[h], s = inviteState(i, Date.now()); if (s !== 'ok') throw new UzError(INVITE_ERR[s], 'invite-' + s);
      const k = i.ttj ? String(i.ttj) : 'u', st = storeOf(k), id = (i.ttj ? `t${i.ttj}_` : 'u_') + uid(), now = Date.now(), ph = await sha(id + pass);
      if (inviteState(R.univ.invites[h], now) !== 'ok') throw new UzError(INVITE_ERR.used, 'invite-used'); // ikkinchi oyna oldin yakunlagan boʻlsa
      i.usedAt = now;
      st.users[id] = { name: i.name, email: i.email, ph, role: i.role, status: 'active', floor: i.floor || 0, room: '', ttj: i.ttj || 0, title: i.title || '', faculty: i.faculty || '', grantedBy: i.by, createdAt: now, lastRequestAt: 0, lastSeenAt: now };
      const g = R.univ.grants[i.email]; Object.assign(g, { status: 'joined', uid: id, joinedAt: now });
      R.session = { uid: id, st: k }; notifyAny(i.by, `${i.name} (${roleLabel(st.users[id])}) taklifni qabul qildi va tizimga kirdi.`, { uid: id, name: i.name });
      staffLog('Taklif qabul qilindi', g); save();
    },
    // Javob email bor-yoʻqligiga qarab oʻzgarmaydi
    async resetPassword(email) {
      const f = findEmail(String(email).trim().toLowerCase());
      if (f && f[2].status === 'active') { const t = newToken(), n = Date.now(); (R.univ.resets ||= {})[await sha(t)] = { uid: f[1], exp: n + 36e5 }; mail(f[2].email, 'Parolni tiklash', 'Yangi parol qoʻyish uchun tugmani bosing. Havola 1 soat amal qiladi.', 'Yangi parol qoʻyish', '#/parol?t=' + t); save(); }
    },
    async resetInfo(token) { const x = R.univ.resets?.[await sha(token)]; return { ok: !!x && !x.usedAt && x.exp > Date.now() }; },
    async finishReset(token, pass, pass2) {
      const er = checkPass(pass, pass2); if (er) throw new UzError(er, 'pass');
      const x = R.univ.resets?.[await sha(token)], f = x && !x.usedAt && x.exp > Date.now() && findUid(x.uid);
      if (!f || f[2].status !== 'active') throw new UzError('Havola eskirgan yoki ishlatilgan. Yangi havola soʻrang.', 'reset-bad');
      const ph = await sha(f[1] + pass); if (x.usedAt) throw new UzError('Havola ishlatilgan.', 'reset-bad');
      x.usedAt = Date.now(); f[2].ph = ph; for (const y of Object.values(R.univ.resets)) if (y.uid === x.uid) y.usedAt ||= Date.now();
      R.session = null; save();
    },
    // Faqat demo: yuborilgan xatlar (haqiqiy email ketmaydi)
    demoMail: () => mailbox(),
    // Talaba: faqat namuna hisobi. Haqiqiy kirish HEMISning oʻz sahifasida boʻladi, bu yerda parol soʻralmaydi va qabul qilinmaydi.
    async demoStudent(login) {
      const L = String(login || '').trim();
      for (const [k, st] of Object.entries(R.ttj)) for (const [rk, r] of Object.entries(st.residents)) {
        if (r.hemisId !== L || r.status !== 'active') continue;
        if (!r.paid) throw new UzError(T.errors['hemis/no-placement'], 'hemis/no-placement');
        let id = r.uid;
        if (!id || !st.users[id]) {
          id = `t${k}_s${uid()}`;
          st.users[id] = { name: r.name, email: '', role: 'student', status: 'active', floor: r.floor, room: r.room, ttj: +k, residentId: rk, hemisId: L, hemis: r.hemis, createdAt: Date.now(), lastRequestAt: 0 };
          r.uid = id;
          // Toʻlov va imtiyoz yozuvlari ham shu hisobga bogʻlanadi: talaba oʻz toʻlovini koʻradi
          for (const x of [...Object.values(st.g?.payments || {}), ...Object.values(st.g?.feeAcc || {})]) if (x.rid === rk && !x.uid) x.uid = id;
        }
        st.users[id].lastSeenAt = Date.now();
        R.session = { uid: id, st: k }; save(); return;
      }
      if (R.univ.hemisOther?.[L]) throw new UzError(T.errors['hemis/no-placement'], 'hemis/no-placement');
      throw new UzError(T.errors['hemis/invalid'], 'hemis/invalid');
    },
    async signOut() { R.session = null; save(); },
    async updateMe(p) {
      if (!me) throw deny();
      const ok = ['name', 'phone', 'patronymic', 'photo', 'telegram', 'hours', 'reception', 'extra'];
      for (const k of Object.keys(p)) if (ok.includes(k)) userRec()[k] = typeof p[k] === 'string' ? p[k].trim() : p[k];
      save();
    },

    // ---- Sozlamalar ----
    watchPublic(cb) { return watch(() => cb(clone(db.pub))); },
    async savePublic(p) { const u = admin(); if ('university' in p && p.university !== db.pub.university && !u.superAs) throw deny(); Object.assign(db.pub, p); log('Sozlamalar oʻzgartirildi', keyNames(p)); save(); },
    async getStaff() { active(); return clone(db.staff); },
    watchStaff(cb) { return watch(() => me?.status === 'active' && cb(clone(db.staff))); },
    async saveStaff(s, note) { admin(); db.staff = clone(s); log('Yoʻnaltirish oʻzgartirildi', note || ''); save(); },
    async adminHeal() {
      admin();
      const list = Object.entries(db.users).map(([k, u]) => withId(u, k)).filter(u => u.role !== 'student' && !u.viewer);
      const { staff, fresh } = syncStaff(db.staff, list);
      if (!sameStaff(staff, db.staff) || fresh.length) { db.staff = staff; fresh.forEach(id => db.users[id].routeApplied = true); save(); }
    },

    // ---- Murojaatlar ----
    async createRequest(form, photos = []) {
      const u = active();
      if (Date.now() - (u.lastRequestAt || 0) < 60e3) throw new UzError(T.errors['too-fast'], 'too-fast');
      const r = stamp(buildRequest({ ...form, photoCount: photos.length }, u, db.staff, db.staff.names));
      const n = ++db.counter; const id = String(n);
      r.no = n; db.requests[id] = r;
      db.events[id] = [stamp({ id: uid(), type: 'created', by: u.uid, byName: u.name, byRole: u.role, at: NOW, text: '' })];
      if (db.users[u.uid]) db.users[u.uid].lastRequestAt = Date.now(); // superadmin va admin TTJ hisoblari ichida emas
      if (photos.length) putPhotos(id, photos.map((d, i) => ({ id: 'p' + (i + 1), data: d, kind: 'problem', by: u.uid, at: Date.now() })));
      for (const x of createdNotifs({ ...r, id }, db.staff)) notify(x.to, x.text, id, u);
      save();
      return id;
    },
    watchRequests({ scope, max = 30 }, cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        let list = Object.entries(db.requests).map(([id, r]) => ({ id, ...r }));
        if (scope === 'mine') list = list.filter(r => r.authorUid === me.uid);
        else if (scope === 'assigned') list = list.filter(r => (r.assignees || []).includes(me.uid));
        else if (scope === 'floor') list = list.filter(r => !r.sensitive && (!me.floor || r.floor === me.floor));
        else if (scope === 'tech' && me.role === 'admin') list = list.filter(techReq);
        else if (me.role === 'admin') list = me.superAs ? list : list.filter(r => !techReq(r));
        else if (me.role === 'binobon') list = list.filter(r => techReq(r) && !r.sensitive);
        else return cb([]);
        cb(clone(list.sort((a, b) => b.createdAt - a.createdAt).slice(0, max)));
      });
    },
    watchRequest(id, cb, err) {
      return watch(() => {
        const r = db.requests[id];
        if (!r) return cb(null);
        if (!canRead(me, r)) return err?.(deny());
        cb(clone({ id, ...r }));
      });
    },
    watchEvents(id, cb) { return watch(() => canRead(me, db.requests[id] || {}) && cb(clone(db.events[id] || []))); },
    async getPhotos(id) { if (!canRead(me, db.requests[id] || {})) throw deny(); return getPhotos(id); },
    async act(req, action, p = {}, photos = []) {
      const u = active();
      const r = db.requests[req.id];
      if (!r || !canRead(u, r)) throw deny();
      if (!can(u, action, { ...r, id: req.id })) throw deny();
      if (photos.length) {
        const prev = getPhotos(req.id).filter(x => x.kind === 'result').length;
        putPhotos(req.id, photos.map((d, i) => ({ id: 'r' + (prev + i + 1), data: d, kind: 'result', by: u.uid, at: Date.now() })));
        p.resultPhotoCount = prev + photos.length;
      }
      const { patch, event, notify: ns } = doAct({ ...r, id: req.id }, action, p, u, db.staff);
      if (patch) Object.assign(r, stamp(patch));
      (db.events[req.id] ||= []).push(stamp({ id: uid(), ...event }));
      for (const x of ns) notify(x.to, x.text, req.id, u);
      if (u.role === 'admin' && ['assign', 'reject', 'setStatus', 'setUrgency'].includes(action)) log(T.events[action], `SD-${String(r.no).padStart(6, '0')}`);
      save();
    },

    // ---- Foydalanuvchilar ----
    watchUsers(f = {}, cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        let list = Object.entries(db.users).filter(([, u]) => !u.viewer).map(([k, u]) => withId(u, k));
        if (f.status) list = list.filter(u => u.status === f.status);
        if (me.role === 'leader') list = list.filter(u => u.role === 'student' && (!me.floor || u.floor === me.floor));
        else if (me.role === 'binobon') list = list.filter(u => ['tech', 'cleaner', 'guard'].includes(u.role));
        else if (me.role !== 'admin') list = [];
        cb(clone(list.map(({ ph, ...u }) => u)));
      });
    },
    async setUser(id, patch) {
      const u = active(), t = db.users[id];
      if (!t) throw deny();
      const leaderOk = u.role === 'leader' && t.role === 'student' && t.status === 'pending' && (!u.floor || t.floor === u.floor)
        && Object.keys(patch).every(k => ['status', 'approvedBy', 'residentId'].includes(k));
      if (u.role !== 'admin' && !leaderOk) throw deny();
      if (!leaderOk && (t.role !== 'student' || Object.keys(patch).some(k => !['status', 'floor', 'room', 'phone', 'name', 'residentId', 'approvedBy'].includes(k)))) throw deny(); // rol va xodim hisobi faqat «Xodimlar» orqali (access.js)
      Object.assign(t, patch);
      if (u.role === 'admin') log('Foydalanuvchi oʻzgartirildi', `${t.name}: ${keyNames(patch)}`);
      save();
    },

    // ---- Bildirishnomalar ----
    watchNotifs(cb) { return watch(() => { if (!me) return; if (db?.requests) sweepAlerts(db, nowMs()); cb(clone((db.notifs[me.uid] || []).slice().sort((a, b) => b.at - a.at).slice(0, 40))); }); },
    async markRead(ids) { if (!me) return; for (const n of db.notifs[me.uid] || []) if (ids.includes(n.id)) n.read = true; save(); },
    async audit(action, details) { admin(); log(action, details); save(); },
    watchAudit(cb) { return watch(() => me?.role === 'admin' && cb(clone(db.audit.slice().reverse().slice(0, 100)))); },

    // ---- Toifalar (tarbiyachi boshqaradi) ----
    watchCats(cb) { return watch(() => cb(clone(db.cats?.list || defaultCats()))); },
    async saveCats(list, note) { admin(); db.cats = catsDoc(clone(list)); log('Toifalar oʻzgartirildi', note || ''); save(); },

    // ---- Bogʻlanish (xodimlar roʻyxati) ----
    watchDirectory(cb) { return watch(() => me?.status === 'active' && cb(clone(db.directory || []))); },
    async saveDirectory(list, note) { admin(); db.directory = clone(list); log('Bogʻlanish roʻyxati oʻzgartirildi', note || ''); save(); },

    // ---- Davomat vaqtlari ----
    watchAttCfg(cb) { return watch(() => cb({ ...ATT_DEFAULT, ...(db.attCfg || {}) })); },
    async saveAttCfg(c) { admin(); db.attCfg = { ...c }; log('Davomat vaqtlari oʻzgartirildi', ''); save(); },
    // ---- Tarbiyachi yordamchisi (AI manzili) ----
    watchAiCfg(cb) { return watch(() => me?.role === 'admin' && cb({ url: '', ...(db.aiCfg || {}) })); },
    async saveAiCfg(c) { admin(); db.aiCfg = { url: String(c.url || '').trim() }; log('Yordamchi sozlamasi oʻzgartirildi', db.aiCfg.url ? 'AI ulangan' : 'AI oʻchirilgan'); save(); },
    async getIdToken() { return 'demo'; },

    // ---- Tizim rejimi (Xavfli amallar) ----
    watchSystem(cb) { return watch(() => cb(clone(R.univ.system || { mode: 'normal' }))); },
    // Texnik xizmat va toʻxtatish — superadmin va admin; butunlay yopish va yopilganini ochish — faqat superadmin. Toʻxtatish va yopishda parol qayta soʻraladi.
    async setSystem(mode, reason = '', pass) {
      const u = active(), p = me.actAs || u.role, was = R.univ.system?.mode || 'normal', rec = userRec(); if (!['normal', 'maintenance', 'shutdown', 'closed'].includes(mode)) throw deny();
      if (!POWER.includes(p) || ((mode === 'closed' || was === 'closed') && p !== 'super')) throw deny();
      if (['shutdown', 'closed'].includes(mode) || was === 'closed') { const ok = rec.ph ? rec.ph === await sha(R.session.uid + String(pass || '')) : pass === PASS; if (!ok) { const e = new Error(); e.code = 'auth/invalid-credential'; throw e; } }
      R.univ.system = { mode, reason: String(reason).slice(0, 300), by: R.session.uid, byName: rec.name, at: Date.now() };
      ulog({ normal: 'Platforma qayta ochildi', maintenance: 'Texnik xizmat rejimi yoqildi', shutdown: 'Favqulodda toʻxtatish', closed: 'Platforma butunlay yopildi' }[mode], reason); save();
    },
    // ---- Oʻzgarishlar tarixi (kim, qachon, eski va yangi qiymat). Faqat oʻqiladi: oʻzgartirish yoki oʻchirish amali yoʻq ----
    watchHist({ ttj = null, q = '' } = {}, cb) { return watch(() => { if (!isPower(me) || me.status !== 'active') return cb([]); const n = me.superAs ? me.ttj : ttj; cb(clone(HIST.filter(x => (n == null || x.ttj === +n) && (!q || normQ(`${x.byName} ${x.area} ${x.name}`).includes(normQ(q)))).slice(-300).reverse())); }); },
    // ---- Savatcha: superadmin va admin istalgan yozuvni oʻchiradi va tiklaydi. Butunlay yoʻqolmaydi ----
    async trashPut(kind, id, reason = '') {
      if (!isPower(active())) throw deny(); const b = BIN[kind], box = b?.at(); if (!box?.[id]) throw deny();
      if (String(reason).trim().length < 3) throw new UzError('Oʻchirish sababini yozing.', 'reason');
      const doc = box[id], T = b.univ ? R.univ : db, x = { kind, id, doc, name: b.name(doc, id), label: b.label, at: Date.now(), by: R.session.uid, byName: userRec().name, reason: String(reason).trim().slice(0, 300) };
      if (kind === 'request') { x.events = db.events[id]; delete db.events[id]; }
      if (kind === 'resident' && db.users[doc.uid]?.status === 'active') { db.users[doc.uid].status = 'blocked'; x.wasUser = true; }
      delete box[id]; (T.trash ||= {})['T' + uid()] = x; (b.univ ? ulog : log)('Oʻchirildi (savatchaga)', `${b.label}: ${x.name}. Sabab: ${x.reason}`); save();
    },
    watchTrash(cb) { return watch(() => cb(!isPower(me) ? [] : clone([...(me.superAs ? Object.entries(db.trash || {}) : []), ...Object.entries(R.univ.trash || {}).filter(([, x]) => !me.superAs || x.doc.ttj === me.ttj)].map(([tid, x]) => ({ tid, kind: x.kind, name: x.name, label: x.label, at: x.at, byName: x.byName, reason: x.reason })).sort((a, b) => b.at - a.at)))); },
    async trashRestore(tid) {
      if (!isPower(active())) throw deny(); const T = db.trash?.[tid] ? db : R.univ, x = T.trash?.[tid]; if (!x) throw deny(); const box = BIN[x.kind].at(); if (box[x.id]) throw new UzError('Shu raqamli yozuv qayta yaratilgan, tiklab boʻlmadi.', 'id');
      box[x.id] = x.doc; if (x.events) db.events[x.id] = x.events; if (x.wasUser && db.users[x.doc.uid]) db.users[x.doc.uid].status = 'active'; delete T.trash[tid]; (BIN[x.kind].univ ? ulog : log)('Savatchadan tiklandi', `${x.label}: ${x.name}`); save();
    },
    now: () => nowMs(),

    // ---- Yashovchilar (talaba yozuvlari; akkaunt boʻlishi shart emas) ----
    watchResidents({ floor, status = 'active' } = {}, cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        let list = Object.entries(db.residents).map(([id, r]) => ({ id, ...r }));
        if (me.role === 'student') list = list.filter(r => r.uid === me.uid);
        else if (me.role === 'leader') list = list.filter(r => !me.floor || r.floor === me.floor);
        else if (me.role !== 'admin' && me.role !== 'guard') list = [];
        if (floor) list = list.filter(r => r.floor === floor);
        if (status) list = list.filter(r => r.status === status);
        cb(clone(list.sort((a, b) => a.room.localeCompare(b.room) || a.name.localeCompare(b.name))));
      });
    },
    async addResident(d) {
      const u = activeOpen();
      if (!leaderOf(u, d.floor) || (u.role === 'leader' && u.floor && d.floor !== u.floor)) throw deny();
      if (d.room) { const reg = db.g?.config?.rooms?.rooms || defaultRooms(db.pub).rooms, room = reg.find(x => x.id === String(d.room)), n = Object.values(db.residents).filter(x => x.status === 'active' && x.room === d.room).length; if (room && n >= availableCapacity(room)) throw new UzError(`${d.room}-xonada boʻsh oʻrin yoʻq.`, 'room'); }
      const id = 'r_' + uid();
      db.residents[id] = { name: d.name, patronymic: d.patronymic || '', phone: d.phone || '', floor: d.floor, room: d.room, uid: d.uid || null,
        status: 'active', addedBy: u.uid, addedByName: u.name, addedAt: Date.now(), updatedAt: Date.now() };
      if (d.uid) db.users[d.uid].residentId = id;
      if (u.role === 'admin') log('Talaba qoʻshildi', `${d.name}, ${d.room}-xona`);
      save(); return id;
    },
    async updateResident(id, patch, reason = '') {
      const u = activeOpen(), r = db.residents[id];
      if (!r) throw deny();
      if (u.role !== 'admin') {
        if (!leaderOf(u, r.floor)) throw deny();
        const ok = ['name', 'patronymic', 'phone', 'req', 'uid'];
        if (Object.keys(patch).some(k => !ok.includes(k))) throw deny();
        if ('uid' in patch && r.uid) throw deny();
      }
      if (patch.room && patch.room !== r.room && r.status === 'active') {
        const reg = db.g?.config?.rooms?.rooms || defaultRooms(db.pub).rooms, room = reg.find(x => x.id === String(patch.room)), used = Object.values(db.residents).filter(x => x.status === 'active' && x.room === patch.room).length;
        if (room && availableCapacity(room) <= used && !/^Xona raqami/.test(reason)) throw new UzError(`${patch.room}-xonada boʻsh oʻrin yoʻq.`, 'room');
      }
      Object.assign(r, patch, { updatedAt: Date.now() });
      if (patch.uid) db.users[patch.uid].residentId = id;
      if (u.role === 'admin') log('Talaba yozuvi oʻzgartirildi', `${r.name}: ${keyNames(patch)}${reason ? ' — ' + reason : ''}`);
      save();
    },

    // ---- Turniket (real vaqt): kim hozir binoda. Haqiqiy tizimda universitet turniketi/Face ID dan keladi.
    // Demoda namuna: har talaba uchun vaqtga bogʻliq tasodifiy, lekin barqaror kirish-chiqish (1 soatlik qadam).
    // Pilot: turniket faqat 1-TTJda. Boshqa TTJlarda null (davomat qoʻlda).
    watchPresence(cb) {
      const run = () => { if (!me || !['admin', 'leader', 'binobon', 'guard'].includes(me.role) || !gateOn(db)) return cb(null); const map = presence(db); if (me.role === 'leader' && me.floor) for (const id of Object.keys(map)) if (db.residents[id]?.floor !== me.floor) delete map[id]; /* sardor faqat oʻz qavatini oladi */ cb({ source: 'demo', at: nowMs(), map }); };
      const stop = watch(run), t = setInterval(run, 60e3);
      return () => { stop(); clearInterval(t); };
    },
    gateEnabled: () => !!me && gateOn(db),
    // Qorovul lentasi: soʻnggi hodisalar, ogohlantirishlar bilan
    watchGateFeed(cb, limit = 40) {
      const run = () => { if (!me || !['admin', 'guard', 'leader'].includes(me.role) || !gateOn(db)) return cb([]); cb(clone(gateFeed(db, limit))); };
      const stop = watch(run), t = setInterval(run, 30e3);
      return () => { stop(); clearInterval(t); };
    },
    // Qorovul: shubhali hodisani tarbiyachiga tekshiruvga yuborish
    async gateFlag(e) {
      const u = active(); if (!['guard', 'admin'].includes(u.role) || !gateOn(db)) throw deny();
      const key = `${e.rid || e.name}:${e.at}`, g = gateState(db);
      if ((g.flags ||= {})[key]) return;
      g.flags[key] = { at: Date.now(), by: u.name };
      for (const [id, x] of Object.entries(db.users)) if (x.role === 'admin' && x.status === 'active') (db.notifs[id] ||= []).push({ id: uid(), from: u.uid, fromName: u.name, text: `Qorovul tekshiruvga yubordi: ${e.name}${e.room ? `, ${e.room}-xona` : ''} — ${(e.warn || []).join(', ')} (${new Date(e.at).toTimeString().slice(0, 5)})`, rid: '', at: Date.now(), read: false, cat: 'att', link: '#/live', imp: true });
      log('Turniket: tekshiruvga yuborildi', `${e.name} — ${(e.warn || []).join(', ')}`); save();
    },
    gateDevices() { return gateOn(db) ? clone(gateState(db).devices) : []; },
    // Turniket tanimadi yoki kartasini unutgan (pass) yoki xodim holatni tuzatdi (override). Har biri jurnalga yoziladi.
    async gateManual({ rid, dir, note = '', kind = 'pass' }) {
      const u = active(); if (!['admin', 'guard', 'leader'].includes(u.role) || !gateOn(db)) throw deny();
      if (!db.residents[rid]) throw deny();
      if (kind === 'override' && String(note).trim().length < 3) throw new UzError('Izoh yozing: nima uchun tuzatildi.', 'note');
      gateState(db).manual.push({ rid, dir, at: nowMs(), by: u.uid, byName: u.name, note: String(note).slice(0, 200), kind });
      log(kind === 'override' ? 'Turniket holati qoʻlda tuzatildi' : 'Qoʻlda oʻtkazildi', `${db.residents[rid].name}: ${dir === 'in' ? 'ichida' : 'tashqarida'}${note ? ' — ' + note : ''}`);
      save();
    },
    // Davomat topshirilgan vaqtda turniket holati (oxirgi 40 soat uchun): { rid: { in, at } }. Davomatni oʻzgartirmaydi, faqat solishtirish uchun.
    gateAtNight(date, floor) {
      const u = active(), d = db.att[`${date}_${floor}`], now = nowMs(); if (!['admin', 'leader'].includes(u.role) || !gateOn(db) || !d?.submittedAt || d.submittedAt < now - 40 * HOUR) return {};
      return clone(Object.fromEntries(Object.keys(d.roster || {}).map(rid => [rid, insideAt(db, rid, Math.min(now, d.submittedAt))]).filter(([, x]) => x)));
    },
    // Turniket tizimidan keladigan hodisalar (ulanish shakli): [{ id, rid, dir: in|out, at, dev, method }]. Takrorlangan id qayta yozilmaydi.
    async gateIngest(list) {
      const u = active(); if (u.role !== 'admin' || !gateOn(db)) throw deny();
      const ext = (gateState(db).ext ||= []), known = new Set(ext.map(e => e.id)); let added = 0;
      for (const e of list || []) { if (!e.id || known.has(e.id) || !db.residents[e.rid] || !['in', 'out'].includes(e.dir) || !(+e.at > 0)) continue; known.add(e.id); ext.push({ id: e.id, rid: e.rid, dir: e.dir, at: +e.at, dev: e.dev || 'd1', method: e.method || 'card', got: Date.now() }); added++; }
      if (added) save(); return added;
    },
    watchGuests(cb) { return watch(() => cb(me && ['admin', 'guard'].includes(me.role) && gateOn(db) ? clone(Object.entries(gateState(db).guests).map(([id, g]) => ({ id, ...g })).sort((a, b) => b.in - a.in)) : [])); },
    async addGuest(d) {
      const u = active(); if (!['admin', 'guard'].includes(u.role)) throw deny();
      if (String(d.name || '').trim().length < 3) throw new UzError('Mehmonning ism-familiyasini yozing.', 'name');
      gateState(db).guests['G' + uid()] = { name: d.name.trim().slice(0, 80), doc: String(d.doc || '').slice(0, 40), host: String(d.host || '').slice(0, 80), room: String(d.room || '').slice(0, 8), in: nowMs(), out: 0, by: u.name };
      save();
    },
    async guestOut(id) { const u = active(), g = gateState(db).guests[id]; if (!g || !['admin', 'guard'].includes(u.role)) throw deny(); g.out = nowMs(); save(); },
    // ---- Ijtimoiy faollik: tadbirlar, coin, yutuqlar ----
    // Coin: qatnashdi — 1, 3-oʻrin — 2, 2-oʻrin — 4, 1-oʻrin — 6. Faqat yakunlangan tadbirdan, tadbirlardan hisoblanadi (alohida saqlanmaydi).
    watchActs(cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        const st = db, A = actsOf(st), rid = me.residentId, myFloor = me.role === 'student' ? st.residents[rid]?.floor : me.role === 'leader' ? me.floor : 0;
        let list = Object.entries(A).map(([id, a]) => ({ id, ...a }));
        if (me.role === 'student' || (me.role === 'leader' && me.floor)) list = list.filter(a => !a.floor || a.floor === myFloor);
        else if (!['admin', 'leader'].includes(me.role)) list = [];
        cb(clone(list.map(a => ({ ...a, nGoing: Object.keys(a.going || {}).length, nAtt: Object.values(a.attended || {}).filter(Boolean).length,
          ...(me.role === 'student' ? { going: undefined, attended: undefined, places: undefined, me: { going: !!a.going?.[rid], attended: !!a.attended?.[rid], place: a.places?.[rid] || 0, coins: a.status === 'closed' ? coinFor(a, rid) : 0 } } : {}) }))
          .sort((x, y) => (x.status === 'open') === (y.status === 'open') ? (x.status === 'open' ? x.at - y.at : y.at - x.at) : x.status === 'open' ? -1 : 1)));
      });
    },
    async createAct(d) {
      const u = active(); if (!['admin', 'leader'].includes(u.role)) throw deny();
      const title = String(d.title || '').trim(); if (title.length < 3) throw new UzError('Tadbir nomini yozing.', 'title');
      const at = +d.at; if (!at) throw new UzError('Sana va vaqtni tanlang.', 'at');
      const floor = u.role === 'leader' && u.floor ? u.floor : +d.floor || 0;
      const id = 'A' + uid();
      actsOf(db)[id] = { title: title.slice(0, 100), kind: d.kind === 'contest' ? 'contest' : 'event', at, place: String(d.place || '').slice(0, 80), desc: String(d.desc || '').slice(0, 500),
        floor, status: 'open', by: u.uid, byName: u.name, createdAt: Date.now(), going: {}, attended: {}, places: {} };
      const fmtAt = `${fmtD(at)} ${String(Math.floor(tkMinutes(at) / 60)).padStart(2, '0')}:${String(tkMinutes(at) % 60).padStart(2, '0')}`;
      for (const [uidS, x] of Object.entries(db.users)) {
        if (x.role !== 'student' || x.status !== 'active') continue;
        if (floor && db.residents[x.residentId]?.floor !== floor) continue;
        (db.notifs[uidS] ||= []).push({ id: uid(), from: u.uid, fromName: u.name, text: `Yangi tadbir: ${title} — ${fmtAt}${d.place ? ', ' + d.place : ''}. Qatnashasizmi?`, rid: '', at: Date.now(), read: false, cat: 'event', link: '#/activity', act: { type: 'going', id } });
      }
      log('Tadbir yaratildi', `${title}${floor ? `, ${floor}-qavat` : ''}`); save(); return id;
    },
    async setGoing(id, yes) {
      const u = active(), a = actsOf(db)[id]; if (u.role !== 'student' || !a) throw deny();
      if (a.status !== 'open') throw new UzError('Tadbir yakunlangan.', 'closed');
      if (a.floor && db.residents[u.residentId]?.floor !== a.floor) throw deny();
      if (yes) a.going[u.residentId] = Date.now(); else delete a.going[u.residentId];
      save();
    },
    async markAct(id, rid, { attended, place } = {}) {
      const u = active(), a = actsOf(db)[id]; if (!['admin', 'leader'].includes(u.role) || !a || !db.residents[rid]) throw deny();
      if (a.status !== 'open') throw new UzError('Tadbir yakunlangan, oʻzgartirib boʻlmaydi.', 'closed');
      if (attended !== undefined) { a.attended[rid] = !!attended; if (!attended) delete a.places[rid]; }
      if (place !== undefined) { if (a.kind !== 'contest') throw deny(); if (place) { for (const [r, p] of Object.entries(a.places)) if (p === +place && r !== rid) delete a.places[r]; a.places[rid] = +place; a.attended[rid] = true; } else delete a.places[rid]; }
      save();
    },
    async closeAct(id) {
      const u = active(), a = actsOf(db)[id]; if (!['admin', 'leader'].includes(u.role) || !a || a.status !== 'open') throw deny();
      a.status = 'closed'; a.closedAt = Date.now(); a.closedBy = u.name;
      for (const rid of Object.keys(a.attended).filter(r => a.attended[r])) {
        const su = db.residents[rid]?.uid, c = coinFor(a, rid); if (!su) continue;
        (db.notifs[su] ||= []).push({ id: uid(), from: u.uid, fromName: u.name, text: `«${a.title}» yakunlandi: +${c} ball${a.places[rid] ? ` (${a.places[rid]}-oʻrin)` : ''}`, rid: '', at: Date.now(), read: false, cat: 'event', link: '#/activity' });
      }
      log('Tadbir yakunlandi', `${a.title}: ${Object.values(a.attended).filter(Boolean).length} qatnashchi`); save();
    },
    async cancelAct(id) {
      const u = active(), a = actsOf(db)[id]; if (!['admin', 'leader'].includes(u.role) || !a || a.status !== 'open') throw deny();
      a.status = 'cancelled'; a.closedAt = Date.now();
      for (const rid of Object.keys(a.going)) { const su = db.residents[rid]?.uid; if (su) (db.notifs[su] ||= []).push({ id: uid(), from: u.uid, fromName: u.name, text: `«${a.title}» tadbiri bekor qilindi`, rid: '', at: Date.now(), read: false, cat: 'event', link: '#/activity' }); }
      log('Tadbir bekor qilindi', a.title); save();
    },
    // Coin: talabaning oʻzi (sync, tepa panel uchun ham)
    myCoins() {
      if (!me || me.role !== 'student') return null;
      const rid = me.residentId, items = Object.entries(actsOf(db)).filter(([, a]) => a.status === 'closed' && a.attended?.[rid]).map(([id, a]) => ({ id, title: a.title, at: a.at, place: a.places?.[rid] || 0, coins: coinFor(a, rid) })).sort((x, y) => y.at - x.at);
      const rate = rating(db), pos = rate.findIndex(x => x.rid === rid);
      return { total: items.reduce((s, x) => s + x.coins, 0), items, rank: pos >= 0 ? pos + 1 : 0, of: rate.length };
    },
    coinRating(limit = 10) {
      if (!me || !['admin', 'leader', 'student'].includes(me.role)) return [];
      let r = rating(db);
      if (me.role === 'leader' && me.floor) r = r.filter(x => x.floor === me.floor);
      return clone(r.slice(0, limit));
    },
    // Yutuqlar: sertifikat, diplom, faxriy yorliq — tarbiyachi yoki sardor/koordinator yuklaydi
    watchAchv(cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        actsOf(db);
        let list = Object.entries(db.achv).map(([id, a]) => ({ id, ...a, name: db.residents[a.rid]?.name || '', room: db.residents[a.rid]?.room || '', hasPhoto: !!a.photo }));
        if (me.role === 'student') list = list.filter(a => a.rid === me.residentId);
        else if (me.role === 'leader' && me.floor) list = list.filter(a => db.residents[a.rid]?.floor === me.floor);
        else if (me.role !== 'admin' && me.role !== 'leader') list = [];
        cb(clone(list.sort((a, b) => b.date - a.date)));
      });
    },
    async addAchv(d) {
      const u = active(); if (!['admin', 'leader'].includes(u.role)) throw deny();
      const r = db.residents[d.rid]; if (!r) throw new UzError('Talabani tanlang.', 'rid');
      if (u.role === 'leader' && u.floor && r.floor !== u.floor) throw deny();
      const title = String(d.title || '').trim(); if (title.length < 3) throw new UzError('Yutuq nomini yozing.', 'title');
      const id = 'Y' + uid();
      if (d.photo) putPhotos('ach_' + id, [{ kind: 'cert', data: d.photo }]);
      actsOf(db); db.achv[id] = { rid: d.rid, title: title.slice(0, 120), kind: ['cert', 'diploma', 'honor'].includes(d.kind) ? d.kind : 'cert', org: String(d.org || '').slice(0, 80), date: +d.date || Date.now(), photo: !!d.photo, by: u.uid, byName: u.name, at: Date.now() };
      if (r.uid) (db.notifs[r.uid] ||= []).push({ id: uid(), from: u.uid, fromName: u.name, text: `Yutuqlaringizga qoʻshildi: ${title}`, rid: '', at: Date.now(), read: false, cat: 'event', link: '#/achievements' });
      log('Yutuq qoʻshildi', `${r.name}: ${title}`); save();
    },
    async delAchv(id) { const u = active(), a = actsOf(db) && db.achv[id]; if (!['admin', 'leader'].includes(u.role) || !a) throw deny(); delete db.achv[id]; try { localStorage.removeItem(PH + 'ach_' + id); } catch { } log('Yutuq oʻchirildi', a.title); save(); },
    achvPhoto(id) { const a = db.achv?.[id]; if (!a || (me.role === 'student' && a.rid !== me.residentId)) throw deny(); return getPhotos('ach_' + id)[0]?.data || ''; },
    // ---- Prorektor: davr boʻyicha TTJlar (ijro, holat, xulosa) ----
    // Davrga TUGASH SANASI shu davrga tushgan tasdiqlangan hisobot kiradi — foydalanuvchi qarori, 22.12.2026. Raqamlar faqat rasmiy nusxadan (tuzatishlari bilan) olinadi.
    // from berilmasa — «Oxirgi tasdiqlangan hisobotlar»: har TTJning eng oxirgi rasmiy hisoboti, taqqoslash undan oldingisi bilan.
    // Murojaat sonlari kunlari ustma-ust tushmaydigan hisobotlar boʻyicha jamlanadi (bir kun ikki marta sanalmaydi); oʻrinlar — eng oxirgi hisobotdan.
    // Holat: tasdiqlanmagan — kulrang (jamiga qoʻshilmaydi); ijro ≥80% — me’yorida; 65–80% — e’tibor kerak; <65% yoki 5+ muddati oʻtgan — muammoli
    ttjPeriod(from, to) {
      const u = userRec(); if (!u || !['prorector', 'uadmin', 'super', 'curator'].includes(u.role)) throw deny();
      const latest = from == null; if (!latest && !(from <= to)) throw new UzError('Davr notoʻgʻri: tugash sanasi boshlanish sanasidan oldin.', 'dates');
      const len = to - from + 1, all = Object.entries(R.univ.reports || {}).map(([id, r]) => ({ id, ...r }));
      return clone(TTJS.filter(ttjActive).map(n => {
        const reports = all.filter(r => r.ttj === n), off = latest ? reports.filter(isOff).sort((a, b) => b.to - a.to || offAt(b) - offAt(a)) : [], top = off[0], before = top && off.find(r => r.to < top.from), one = r => (r ? officialSum([r], r.from, r.to) : null);
        const cur = latest ? one(top) : officialSum(reports, from, to), prev = latest ? one(before) : officialSum(reports, from - len, from - 1);
        const inP = reports.filter(r => (latest ? !top || r.to >= top.to : fits(r, from, to))).sort((a, b) => b.updatedAt - a.updatedAt);
        // Davrdan keyin tugaydigan hisobot olinmaydi, lekin borligi va davri aytiladi («yubormagan» deyilmaydi)
        const near = latest ? null : reports.filter(r => r.status !== 'draft' && r.from <= to && r.to >= from).sort((a, b) => b.to - a.to)[0];
        const wait = inP.find(r => r.status !== 'approved' && r.status !== 'draft');
        const stage = cur ? (wait && wait.official ? 'revising' : 'approved') : wait?.status || (near ? 'partial' : 'none');
        const v = cur?.v || {}, ijro = v.reqTotal ? v.reqDone == null ? null : v.reqDone / v.reqTotal * 100 : null;
        const state = !cur ? (stage === 'partial' ? 'partial' : 'gray') : v.reqTotal == null || (v.reqTotal && v.reqDone == null) ? 'nodata' : (ijro != null && ijro < 65) || v.reqLate >= 5 ? 'bad' : ijro != null && ijro < 80 ? 'warn' : 'ok';
        const s = R.ttj[n], who = role => Object.values(s.users).find(x => x.role === role && x.status === 'active' && !x.viewer)?.name || '';
        // Faqat rasmiy hisobotlar: jonli murojaat, kunlik davomat, xona va shaxsiy roʻyxat bu javobga qoʻshilmaydi
        return { ttj: n, name: ttjName(n), cap: v.cap ?? null, residents: v.residents ?? null, free: v.free ?? null, emptyRooms: v.emptyRooms ?? null, attPct: v.attPct ?? null, absent: v.absent ?? null, total: v.reqTotal ?? null, done: v.reqDone ?? null, open: v.reqOpen ?? null, late: v.reqLate ?? null, ijro,
          attN: cur ? cur.used.reduce((s, x) => s + (x.snap ? (x.snap.attP || 0) + (x.snap.attA || 0) + (x.snap.attE || 0) : 0), 0) : 0, prevTotal: prev?.v.reqTotal ?? null, prevDone: prev?.v.reqDone ?? null, stage, state, fixed: cur?.fixed || [], pending: cur && wait && !wait.official ? wait.status : '', returnNote: cur ? '' : wait?.status === 'returned_t' ? wait.curatorNote || '' : wait?.status === 'returned_c' ? wait.adminNote || '' : '',
          report: cur ? { status: 'approved', from: cur.last.from, to: cur.last.to, approvedAt: Math.max(...cur.used.map(x => x.approvedAt)), issues: cur.last.issues || '', help: cur.last.help || '', note: cur.last.adminNote || '',
            used: cur.used.map(x => ({ id: x.id, from: x.from, to: x.to, approvedAt: x.approvedAt, v: x.v, fixed: x.fixed })), skipped: cur.skipped } : null,
          near: stage === 'partial' ? { from: near.from, to: near.to, stage: near.official ? 'approved' : near.status } : null, tarbiyachi: who('admin'), resp: [who('admin') && `Tarbiyachi: ${who('admin')}`, who('binobon') && `Binobon: ${who('binobon')}`].filter(Boolean).join(', ') };
      }));
    },
    proReview(key) { return clone((R.univ.proReviews ||= {})[key] || null); },
    async saveProReview(key, text) {
      const u = userRec(); if (u?.role !== 'prorector' && u?.role !== 'super') throw deny();
      (R.univ.proReviews ||= {})[key] = { text: String(text || '').slice(0, 2000), at: Date.now(), by: u.name };
      ulog('Prorektor: koʻrib chiqildi', key); save();
    },
    // Kelib-ketish va maxfiy murojaatlar yigʻmasi (shaxsiy matnlarsiz)
    leaveSummary() {
      const u = userRec(); if (!u || !['prorector', 'uadmin', 'super', 'curator'].includes(u.role)) throw deny();
      const now = nowMs(), L = Object.values(R.univ.leaves || {});
      const sec = Object.values(R.ttj).flatMap(st => Object.values(st.g?.secret || {}));
      return { pending: L.filter(l => l.status === 'pending').length, approved: L.filter(l => l.status === 'approved').length, rejected: L.filter(l => l.status === 'rejected').length,
        info: L.filter(l => l.status === 'info').length, late: L.filter(l => leaveLate(l, now)).length,
        secret: { total: sec.length, open: sec.filter(x => !['replied', 'cancelled'].includes(x.status)).length } };
    },
    // ---- Prorektor topshiriqlari: admin yoki mas’ul shaxsga ----
    watchTasks(cb) {
      return watch(() => { const u = userRec(); if (!u || !['prorector', 'uadmin', 'super', 'curator'].includes(u.role)) return cb([]);
        const l = Object.entries(R.univ.tasks ||= {}).map(([id, t]) => ({ id, ...t })).filter(t => u.role === 'prorector' || u.role === 'super' || t.to === R.session.uid);
        cb(clone(l.sort((a, b) => (a.status === 'done') - (b.status === 'done') || a.due - b.due))); });
    },
    taskTargets() { return clone(Object.entries(R.univ.users).filter(([, x]) => ['uadmin', 'curator'].includes(x.role) && x.status === 'active').map(([id, x]) => ({ id, name: x.name, role: x.role }))); },
    async createTask(d) {
      const u = userRec(); if (u?.role !== 'prorector' && u?.role !== 'super') throw deny();
      const to = R.univ.users[d.to]; if (!to || !['uadmin', 'curator'].includes(to.role)) throw new UzError('Kimga berilishini tanlang.', 'to');
      const title = String(d.title || '').trim(); if (title.length < 5) throw new UzError('Vazifani yozing.', 'title');
      if (!+d.due) throw new UzError('Muddatni tanlang.', 'due');
      const id = 'T' + uid();
      R.univ.tasks[id] = { ttj: +d.ttj || 0, to: d.to, toName: to.name, title: title.slice(0, 300), priority: ['high', 'normal', 'low'].includes(d.priority) ? d.priority : 'normal', due: +d.due,
        expected: String(d.expected || '').slice(0, 500), status: 'new', by: R.session.uid, byName: u.name, at: Date.now(), history: [{ at: Date.now(), by: u.name, text: 'Topshiriq berildi' }] };
      (R.univ.notifs[d.to] ||= []).push({ id: uid(), from: R.session.uid, fromName: u.name, text: `Prorektor topshirigʻi: ${title}`, rid: '', at: Date.now(), read: false, cat: 'system', link: '#/tasks', imp: d.priority === 'high' });
      ulog('Topshiriq berildi', `${to.name}: ${title}`); save();
    },
    // Ijrochi: start / submit (natija); prorektor: accept / return (izoh bilan)
    async taskAct(id, action, note = '') {
      const u = userRec(), t = R.univ.tasks?.[id]; if (!u || !t) throw deny();
      const mine = t.to === R.session.uid, boss = u.role === 'prorector' || u.role === 'super';
      const ok = { start: mine && ['new', 'returned'].includes(t.status), submit: mine && ['new', 'progress', 'returned'].includes(t.status), accept: boss && t.status === 'review', ret: boss && t.status === 'review' }[action];
      if (!ok) throw deny();
      if ((action === 'submit' || action === 'ret') && String(note).trim().length < 3) throw new UzError(action === 'submit' ? 'Natijani yozing.' : 'Qaytarish sababini yozing.', 'note');
      t.status = { start: 'progress', submit: 'review', accept: 'done', ret: 'returned' }[action];
      if (action === 'submit') { t.result = note; t.submittedAt = Date.now(); }
      if (action === 'accept') t.doneAt = Date.now();
      t.history.push({ at: Date.now(), by: u.name, text: { start: 'Ijro boshlandi', submit: 'Natija yuborildi', accept: 'Tasdiqlandi', ret: 'Qaytarildi' }[action] + (note ? `: ${note}` : '') });
      const to = mine ? t.by : t.to;
      (R.univ.notifs[to] ||= []).push({ id: uid(), from: R.session.uid, fromName: u.name, text: `Topshiriq «${t.title.slice(0, 60)}»: ${{ start: 'ijro boshlandi', submit: 'natija keldi', accept: 'tasdiqlandi', ret: 'qaytarildi' }[action]}`, rid: '', at: Date.now(), read: false, cat: 'system', link: '#/tasks' });
      ulog('Topshiriq: ' + action, t.title); save();
    },
    // ---- Admin: raqamni bosganda aniq yozuvlar ----
    // kind: p | a | e | u (davomat, oxirgi kecha) yoki open | late (murojaatlar)
    // Raqam ortidagi aniq yozuvlar. n = 0 — hamma faol TTJ. Panel ham, roʻyxat ham bitta manbadan (attRows, housing, requests) sanaydi — sonlar teng.
    // kind: cap | residents | free | open | late | p (bor) | e (ruxsatli yoʻq) | a (sababsiz yoʻq) | u (belgilanmagan). date — davomat kechasi (boʻsh boʻlsa oxirgisi)
    drill(n, kind, date = '') {
      const u = userRec(); if (!u || !['uadmin', 'super', 'curator'].includes(u.role)) throw deny();
      const list = +n ? [+n] : TTJS.filter(ttjActive); if (list.some(k => !R.ttj[k])) throw deny();
      return clone(list.flatMap(k => drillOne(k, kind, date).map(x => ({ ttj: k, ttjName: ttjName(k), ...x }))));
    },
    // Davomat kechalari roʻyxati (sana tanlagichi uchun)
    drillDates(n) {
      const u = userRec(); if (!u || !['uadmin', 'super', 'curator'].includes(u.role)) throw deny();
      return [...new Set((+n ? [+n] : TTJS.filter(ttjActive)).flatMap(k => Object.values(R.ttj[k]?.att || {}).map(d => d.date)))].sort().reverse();
    },
    // ---- Mas’ul shaxs: TTJlar hisobotlarini yagona shaklga birlashtirib adminga yuborish ----
    watchDigests(cb) { return watch(() => { const u = userRec(); if (!u || !['curator', 'uadmin', 'super', 'prorector'].includes(u.role)) return cb([]);
      const hide = x => (u.role !== 'prorector' || x.status === 'approved' ? x : { ttj: x.ttj, name: x.name, status: x.status, issues: '' }); // prorektorga tasdiqlanmagan son chiqmaydi
      cb(clone(Object.entries(R.univ.digests ||= {}).map(([id, d]) => ({ id, ...d, rows: d.rows.map(hide) })).sort((a, b) => b.at - a.at))); }); },
    async sendDigest({ text }) {
      const u = userRec(); if (u?.role !== 'curator' && u?.role !== 'super') throw deny();
      if (String(text || '').trim().length < 10) throw new UzError('Umumiy xulosani yozing (takroriy muammo, tendensiya, tavsiya).', 'text');
      const rows = TTJS.filter(ttjActive).map(n => { const r = Object.values(R.univ.reports || {}).filter(x => x.ttj === n && x.status !== 'draft').sort((a, b) => b.updatedAt - a.updatedAt)[0];
        const v = k => r ? (r.corr?.[k]?.val ?? r.snap?.[k]) : null;
        return { ttj: n, name: ttjName(n), status: r?.status || 'none', residents: v('residents'), attPct: v('attPct'), absent: v('absent'), reqTotal: v('reqTotal'), reqDone: v('reqDone'), reqLate: v('reqLate'), issues: r?.issues || '' }; });
      const id = 'D' + uid(); R.univ.digests[id] = { text: String(text).trim().slice(0, 3000), rows, at: Date.now(), by: u.name, missing: rows.filter(x => x.status === 'none').map(x => x.name) };
      for (const [k, x] of Object.entries(R.univ.users)) if (x.role === 'uadmin' && x.status === 'active') pushNote('u', k, `Mas’ul shaxs yigʻma hisobot yubordi (${rows.length} TTJ)`, '#/chain');
      ulog('Yigʻma hisobot yuborildi', `${rows.length} TTJ`); save();
    },
    // ---- E bosqich ----
    // Koordinator (umumiy sardor) yoki tarbiyachi: yuborilgan qavat davomatini sardorga qaytarish (sabab bilan)
    async returnAtt(date, floor, note) {
      const u = activeOpen(); if (!(u.role === 'admin' || (u.role === 'leader' && !u.floor))) throw deny();
      if (String(note || '').trim().length < 3) throw new UzError('Qaytarish sababini yozing.', 'note');
      const id = `${date}_${floor}`, d = db.att[id]; if (!d?.submittedAt || d.status === 'approved') throw deny();
      Object.assign(d, { status: 'returned', returnNote: String(note).trim().slice(0, 300), returnedAt: nowMs(), returnedBy: u.name, firstSubmittedAt: d.firstSubmittedAt || d.submittedAt, submittedAt: null });
      (db.attLog[id] ||= []).push({ id: uid(), by: u.uid, byName: u.name, role: u.role, at: nowMs(), changes: {}, reason: 'Qaytarildi: ' + note, submit: false, approve: false });
      for (const t of db.staff.leaders?.[String(floor)] || []) notify(t, `${floor}-qavat davomati qaytarildi (${date}): ${note}`, '', u);
      save();
    },
    // Xodim uchun talaba kartasi: hamma ma’lumot bir joyda
    studentCard(rid) {
      const u = active(); if (!['admin', 'leader'].includes(u.role)) throw deny();
      const r = db.residents[rid]; if (!r || (u.role === 'leader' && u.floor && r.floor !== u.floor)) throw deny();
      const now = nowMs(), docs = Object.values(db.att).filter(d => d.roster?.[rid]).sort((a, b) => b.date.localeCompare(a.date));
      const att = docs.map(d => ({ date: d.date, s: d.marks?.[rid] || 'u', note: d.notes?.[rid] || '' }));
      const moves = Object.values(db.g?.moves || {}).filter(m => m.rid === rid).sort((a, b) => b.at - a.at);
      const leaves = Object.values(R.univ.leaves || {}).filter(l => R.ttj[l.st] === db && l.rid === rid).sort((a, b) => b.from - a.from);
      const reqs = r.uid ? Object.values(db.requests).filter(q => q.authorUid === r.uid).sort((a, b) => b.createdAt - a.createdAt).map(q => ({ no: q.no, title: q.sensitive ? 'Maxfiy murojaat' : q.title, status: simpleStatus(q), at: q.createdAt, open: canRead(u, q), late: isOverdue(q, now) })) : [];
      const pays = Object.values(db.g?.payments || {}).filter(p => p.rid === rid);
      const acc = Object.values(db.g?.feeAcc || {}).find(a => a.rid === rid) || null;
      const coins = Object.values(actsOf(db)).filter(a => a.status === 'closed' && a.attended?.[rid]).reduce((s, a) => s + coinFor(a, rid), 0);
      const achv = Object.values(db.achv || {}).filter(a => a.rid === rid).map(a => ({ title: a.title, date: a.date }));
      const p = gateOn(db) ? presence(db)[rid] : null;
      return clone({ id: rid, r, att, moves, leaves: leaves.map(l => ({ from: l.from, to: l.to, status: l.status, returnedAt: l.returnedAt || 0, purpose: l.purpose })), reqs, pays, acc, fees: db.g?.config?.fees || null, coins, achv, gate: p, events: gateOn(db) ? eventsAll(db, rid, now).slice().reverse() : [] });
    },
    // Xonalar boʻyicha ochiq murojaatlar soni (faqat son: kim koʻra olishi oʻzgarmaydi)
    roomReqs() {
      const u = active(); if (!['admin', 'binobon', 'leader'].includes(u.role)) throw deny();
      const out = {}, now = nowMs(); for (const r of Object.values(db.requests)) if (OPEN.includes(r.status) && r.placeType === 'room') { const x = (out[r.place] ||= { open: 0, late: 0 }); x.open++; if (isOverdue(r, now)) x.late++; }
      return out;
    },
    // Davomat chizigʻi uchun: oxirgi kechalar, faqat tasdiqlangan qavatlar yigʻindisi. Tarbiyachi — oʻz TTJsi, universitet rollari — hamma faol TTJ.
    attTrend(days = 30) {
      const u = active(), uni = ['super', 'uadmin', 'curator'].includes(u.role); if (!uni && !['admin', 'leader'].includes(u.role)) throw deny();
      const by = {}, from = tkDate(dayBase(dutyDate(nowMs())) - days * DAY + 12 * HOUR);
      for (const st of uni ? TTJS.filter(ttjActive).map(n => R.ttj[n]) : [db]) for (const d of Object.values(st.att)) { if (d.date < from || d.status !== 'approved' || (u.role === 'leader' && u.floor && d.floor !== u.floor)) continue; const x = (by[d.date] ||= { p: 0, a: 0, e: 0 }); x.p += d.present || 0; x.a += d.absent || 0; x.e += d.excused || 0; }
      return Object.keys(by).sort().map(d => ({ date: d, ...by[d] }));
    },
    // Butun TTJ boʻyicha ochiq va kechikkan murojaatlar soni (faqat son; admin panelidagi bilan bitta manba — ttjStats)
    ttjCounts() {
      const u = active(); if (!['admin', 'binobon'].includes(u.role)) throw deny();
      const s = ttjStats(u.ttj); return { open: s.open, late: s.late, techOpen: s.techOpen, techLate: s.techLate };
    },
    // Tarbiyachining «Bugungi vazifalar»: muhimlik boʻyicha
    todayTasks() {
      const u = active(); if (u.role !== 'admin') throw deny();
      const now = nowMs(), out = [], cfg = { ...ATT_DEFAULT, ...(db.attCfg || {}) }, min = tkMinutes(now), date = dutyDate(now);
      const floors = Object.keys(db.staff?.leaders || {}).filter(f => f !== '0');
      if (min >= cfg.dueMin || min < 12 * 60) { const miss = floors.filter(f => !db.att[`${date}_${f}`]?.submittedAt); if (miss.length) out.push({ p: 1, kind: 'att', text: `Davomat yuborilmagan: ${miss.map(f => f + '-qavat').join(', ')}`, due: [`Muddati oʻtgan, ${String(Math.floor(cfg.dueMin / 60) % 24).padStart(2, '0')}:${String(cfg.dueMin % 60).padStart(2, '0')} gacha edi`, 'red'], act: 'Koʻrish', link: '#/attendance' }); }
      // Har qatordagi son va havola ochadigan roʻyxat bitta qoidadan (model.js): v=1 — vazifadan kelingan, tugasa «Bu vazifa bajarilgan»
      syncLeaves(db, now); const late = Object.values(R.univ.leaves || {}).filter(l => l.ttj === u.ttj && leaveLate(l, now)).sort((a, b) => a.to - b.to);
      const few = (l, n = 2) => l.slice(0, n).join(', ') + (l.length > n ? ` va yana ${l.length - n} ta` : ''), ago = ms => dur(now - ms);
      if (late.length) out.push({ p: 1, kind: 'leave', n: late.length, text: late.length === 1 ? `${late[0].name} TTJga qaytmagan` : `${late.length} talaba TTJga qaytmagan`, sub: late.length === 1 ? `${late[0].room}-xona` : few(late.map(l => `${l.name} (${l.room})`)), due: [`${ago(late[0].to)} kechikdi`, 'red'], act: 'Koʻrish', link: '#/leaves?f=late&v=1', tel: late.length === 1 ? late[0].phone : '' });
      if (gateOn(db)) { const nf = Object.values(db.residents).filter(r => r.status === 'active' && r.face === false).length; if (nf) out.push({ p: 3, kind: 'face', n: nf, text: `${nf} talaba Face ID kiritmagan`, sub: 'Kiritilmaguncha turniketdagi holati noma’lum', act: 'Koʻrish', link: '#/live?s=noface&v=1' }); }
      if (gateOn(db)) { const pr = presence(db), ids = k => Object.keys(pr).filter(id => db.residents[id]?.status === 'active' && k.includes(pr[id].status)), all = ids(GATE_CHECK), bad = ids(['out_bad']);
        if (all.length) out.push({ p: bad.length ? 1 : 2, kind: 'check', n: all.length, text: `Kirish-chiqishni tekshirish: ${all.length} talaba`, due: bad.length ? ['Darhol', 'red'] : ['Bugun', 'amber'], act: 'Tekshirish', sub: [['out_bad', 'ruxsatsiz tashqarida'], ['late', 'qaytmagan'], ['unknown', 'holati noma’lum'], ['never', 'yozuvi yoʻq']].map(([k, t]) => [ids([k]).length, t]).filter(([n]) => n).map(([n, t]) => `${n} tasi ${t}`).join(', '), link: '#/live?s=exc&v=1' }); }
      const mineR = Object.values(db.requests).filter(r => !techCat(r.category)), od = mineR.filter(r => isOverdue(r, now)).sort((a, b) => a.createdAt - b.createdAt);
      if (od.length) out.push({ p: 2, kind: 'req', n: od.length, text: `${od.length} murojaat muddati oʻtgan`, sub: reqNames(od), due: [`${ago(Math.min(...od.map(dueOf)))} kechikdi`, 'red'], act: 'Koʻrish', link: '#/requests?f=overdue&v=1' });
      const chk2 = mineR.filter(r => simpleStatus(r) === 'check').sort((a, b) => a.doneAt - b.doneAt);
      if (chk2.length) out.push({ p: 3, kind: 'verify', n: chk2.length, text: `${chk2.length} bajarilgan ishni tekshirib yopish`, sub: reqNames(chk2), due: [`${dateText(Math.min(...chk2.map(checkBy)))} gacha`, 'amber'], act: 'Tekshirish', link: '#/requests?status=check&v=1' });
      const recs = Object.values(db.g?.payments || {}).filter(p => p.status === 'pending');
      if (recs.length) out.push({ p: 2, kind: 'receipt', n: recs.length, text: `${recs.length} kvitansiya tekshiruvni kutmoqda`, sub: few(recs.map(p => p.name)), due: ['Bugun', 'amber'], act: 'Tekshirish', link: '#/payments?tab=rec&v=1' });
      const rep = Object.values(R.univ.reports || {}).filter(x => x.ttj === u.ttj).sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (Object.keys(db.residents).length) if (!rep || rep.status === 'returned_t' || rep.status === 'draft' || now - rep.to > 7 * DAY) out.push({ p: rep?.status === 'returned_t' ? 1 : 3, kind: 'report', text: !rep ? 'Rahbariyatga hisobot topshirilmagan' : rep.status === 'returned_t' ? 'Hisobot qaytarilgan, tuzatib yuboring' : rep.status === 'draft' ? 'Hisobot qoralamada turibdi' : 'Haftalik hisobot vaqti keldi', sub: rep?.status === 'returned_t' ? rep.curatorNote : rep ? `oxirgisi ${tkDate(rep.to).split('-').reverse().join('.')} gacha` : '', due: rep?.status === 'returned_t' ? ['Bugun', 'amber'] : null, act: rep?.status === 'returned_t' ? 'Tuzatish' : 'Tayyorlash', link: '#/chain' });
      const fees = db.g?.config?.fees;
      if (fees) { const pays = Object.values(db.g.payments || {}), accs = Object.values(db.g.feeAcc || {}); let n = 0, sum = 0; for (const [rid, r] of Object.entries(db.residents)) if (r.status === 'active') { const c = accountOf(fees, accs, pays, { rid, uid: r.uid }, now); if (c.color === 'red') { n++; sum += c.overdue; } }
        if (n) out.push({ p: 3, kind: 'pay', n, text: `${n} talabaning toʻlov muddati oʻtgan`, sub: `jami ${String(Math.round(sum)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')} soʻm`, due: ['Muddati oʻtgan', 'red'], act: 'Koʻrish', link: '#/payments?st=red&v=1' }); }
      return out.sort((a, b) => a.p - b.p);
    },
    // Superadmin: demo qurilma qoʻshish va TTJga biriktirish
    async addDevice({ ttj, name, methods }) {
      const u = userRec(); if (!POWER.includes(u?.role)) throw deny();
      const st = R.ttj[ttj]; if (!st) throw new UzError('TTJni tanlang.', 'ttj');
      if (String(name || '').trim().length < 2) throw new UzError('Kirish nuqtasi nomini yozing.', 'name');
      const g = gateState(st); g.devices.push({ id: 'd' + uid(), name: String(name).trim().slice(0, 40), online: true, lastSync: Date.now(), methods: (methods || ['card']).filter(m => ['card', 'face', 'finger', 'qr', 'pin'].includes(m)) });
      ulog('Qurilma qoʻshildi', `${ttjName(ttj)}, ${name}`); save();
    },
    async moveDevice(from, id, to) {
      const u = userRec(); if (!POWER.includes(u?.role)) throw deny();
      const a = gateState(R.ttj[from]), b = R.ttj[to] && gateState(R.ttj[to]); if (!b) throw deny();
      const i = a.devices.findIndex(d => d.id === id); if (i < 0) throw deny();
      if (a.devices.length === 1) throw new UzError('TTJda kamida bitta qurilma qolsin.', 'dev');
      const [d] = a.devices.splice(i, 1); b.devices.push(d);
      ulog('Qurilma boshqa TTJga biriktirildi', `${d.name}: ${ttjName(from)} → ${ttjName(to)}`); save();
    },
    // ---- TTJlar roʻyxati: admin va superadmin saytdan yaratadi, nomlaydi, faolsiz qiladi ----
    ttjList() {
      if (!me || !POWER.includes(userRec()?.role)) return [];
      return clone(R.univ.ttjs.map(t => {
        const st = R.ttj[t.n], stats = housingTotals(st.g?.config?.rooms, st.pub, Object.values(st.residents));
        const head = Object.values(st.users).find(x => x.role === 'admin' && x.status === 'active' && !x.viewer);
        return { ...t, floors: stats.floors, rooms: stats.rooms, beds: stats.cap, residents: stats.residents, head: head?.name || '' };
      }));
    },
    // plan: [{ floor, rooms, cap }] — har qavatga alohida son; ommaviy: floors × perFloor × cap
    async createTtj({ n, name, plan }) {
      const u = userRec(); if (!u || !POWER.includes(u.role)) throw deny();
      n = +n || Math.max(0, ...R.univ.ttjs.map(t => t.n)) + 1;
      if (R.ttj[n]) throw new UzError(`${n} raqamli TTJ allaqachon bor.`, 'n');
      name = String(name || '').trim() || `${n}-TTJ`;
      if (R.univ.ttjs.some(t => t.name.toLowerCase() === name.toLowerCase())) throw new UzError('Bu nomli TTJ bor.', 'name');
      const pe = planError(plan); if (pe) throw new UzError(pe.text + '.', 'plan');
      const rooms = roomsFromPlan(plan);
      const st = emptyStore({ ...R.univ.pub, dormName: name, university: R.univ.pub.university || UNIVERSITY, floors: plan.length, roomsPerFloor: Math.max(...plan.map(p => p.rooms)), bedsPerRoom: plan[0].cap, emergency: R.univ.pub.emergency || EMERGENCY, contacts: [] });
      st.g = { config: { rooms: { floors: plan.map(p => p.floor), rooms, showFree: false, occ: {} } } };
      R.ttj[n] = st; R.univ.ttjs.push({ n, name, active: true, createdAt: Date.now(), by: u.name });
      setTtjs(R.univ.ttjs);
      ulog('TTJ yaratildi', `${name}: ${plan.length} qavat, ${rooms.length} xona, ${rooms.reduce((s, r) => s + r.cap, 0)} oʻrin`); save(); return n;
    },
    async updateTtj(n, { name, active }) {
      const u = userRec(); if (!u || !POWER.includes(u.role)) throw deny();
      const t = R.univ.ttjs.find(x => x.n === +n); if (!t) throw deny();
      const was = { ...t };
      if (name !== undefined) { name = String(name).trim(); if (name.length < 2) throw new UzError('Nomni yozing.', 'name');
        if (R.univ.ttjs.some(x => x !== t && x.name.toLowerCase() === name.toLowerCase())) throw new UzError('Bu nomli TTJ bor.', 'name'); t.name = name; R.ttj[n].pub.dormName = name; }
      if (active !== undefined) t.active = !!active;
      setTtjs(R.univ.ttjs);
      ulog('TTJ oʻzgartirildi', `${was.name}${name && name !== was.name ? ` → ${name}` : ''}${active !== undefined && active !== (was.active !== false) ? (active ? ', faollashtirildi' : ', faoliyatsiz qilindi') : ''}`); save();
    },
    // Talaba: oʻz holati va tarixi
    myGate() {
      const u = active(); if (u.role !== 'student') throw deny();
      if (!gateOn(db)) return { enabled: false };
      const p = presence(db)[u.residentId] || null, now = nowMs();
      const lv = Object.values(R.univ.leaves || {}).filter(l => l.uid === u.uid && l.status === 'approved' && !l.returnedAt && l.to >= now - 7 * DAY).sort((a, b) => a.from - b.from)[0] || null;
      const evs = eventsAll(db, u.residentId, now);
      return clone({ enabled: true, ...p, leave: lv, events: evs.slice(-30).reverse(), blocked: gateState(db).blocked[u.residentId] || 0, methods: [...new Set(evs.filter(e => e.method).map(e => e.method))] });
    },
    async reportLostCard() {
      const u = active(); if (u.role !== 'student' || !gateOn(db)) throw deny();
      gateState(db).blocked[u.residentId] = nowMs();
      for (const [id, x] of Object.entries(db.users)) if (['guard', 'admin'].includes(x.role) && x.status === 'active') (db.notifs[id] ||= []).push({ id: uid(), from: u.uid, fromName: u.name, text: `${u.name} (${u.room}-xona) kartasini yoʻqotdi: karta bloklandi`, rid: '', at: Date.now(), read: false });
      log('Karta bloklandi', `${u.name}, ${u.room}-xona`); save();
    },
    // ---- Davomat ----
    watchAtt(date, floor, cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        let list = Object.values(db.att).filter(d => d.date === date);
        if (floor) list = list.filter(d => d.floor === floor);
        if (me.role === 'leader' && me.floor) list = list.filter(d => d.floor === me.floor);
        else if (me.role !== 'admin' && me.role !== 'leader') list = [];
        cb(clone(list));
      });
    },
    async attRange(from, to, floor) {
      const u = active();
      if (u.role !== 'admin' && u.role !== 'leader') throw deny();
      let list = Object.values(db.att).filter(d => d.date >= from && d.date <= to);
      if (floor) list = list.filter(d => d.floor === floor);
      if (u.role === 'leader' && u.floor) list = list.filter(d => d.floor === u.floor);
      return clone(list);
    },
    // Bitta saqlash: oʻzgargan belgilar, izohlar, roʻyxat nusxasi. submit — sardor yubordi, approve — umumiy sardor tasdiqladi.
    async saveAtt(date, floor, { marks = {}, notes = {}, roster = {}, submit, approve, reason = '' }) {
      const u = activeOpen();
      const id = `${date}_${floor}`, o = db.att[id], now = nowMs();
      const c = attCan(u, o || { floor }, date, now, db.attCfg);
      if (!c.ok || (u.role === 'leader' && u.floor && u.floor !== floor)) throw deny();
      if (c.late && reason.trim().length < 3) throw new UzError('Eski davomatni oʻzgartirish uchun sababni yozing.', 'reason');
      for (const v of Object.values(marks)) if (v !== null && !ATT_KEYS.includes(v)) throw deny();
      if (u.role !== 'admin' && Object.values(marks).includes('e')) throw deny();
      const d = o ? clone(o) : { date, floor, marks: {}, notes: {}, roster: {}, status: 'draft', createdAt: now };
      const changes = {};
      for (const [rid, v] of Object.entries(marks)) {
        const before = d.marks[rid] || null;
        if (before !== v) changes[rid] = [before, v];
        if (v === null) delete d.marks[rid]; else d.marks[rid] = v;
      }
      for (const [rid, t] of Object.entries(notes)) { if (t) d.notes[rid] = t.slice(0, 200); else delete d.notes[rid]; }
      Object.assign(d.roster, roster);
      if (submit && !d.submittedAt) Object.assign(d, { submittedAt: now, submittedBy: u.uid, submittedByName: u.name, status: d.status === 'approved' ? 'approved' : 'submitted' });
      if (u.role === 'leader' && !u.floor && !d.headAt) d.headAt = now;
      if (approve) Object.assign(d, { status: 'approved', approvedAt: now, approvedBy: u.uid, approvedByName: u.name });
      Object.assign(d, { updatedAt: now, updatedBy: u.uid, updatedByName: u.name });
      const vals = Object.values(d.marks);
      Object.assign(d, { total: Object.keys(d.roster).length, present: vals.filter(v => v === 'p').length, absent: vals.filter(v => v === 'a').length, excused: vals.filter(v => v === 'e').length });
      db.att[id] = d;
      if (Object.keys(changes).length || submit || approve) (db.attLog[id] ||= []).push({ id: uid(), by: u.uid, byName: u.name, role: u.role, at: now, changes, reason, submit: !!submit, approve: !!approve });
      const heads = db.staff.leaders?.['0'] || [];
      if (submit && !o?.submittedAt) for (const t of heads) notify(t, `${floor}-qavat davomati yuborildi (${date})`, '', u);
      if (approve) for (const t of db.staff.admins || []) notify(t, `${floor}-qavat davomati tasdiqlandi (${date})`, '', u);
      if (u.role === 'admin' && c.late) log('Davomat oʻzgartirildi', `${date}, ${floor}-qavat — ${reason}`);
      save();
    },
    watchAttLog(id, cb) { return watch(() => (me?.role === 'admin' || me?.role === 'leader') && cb(clone((db.attLog[id] || []).slice().reverse()))); },
    // Talaba: faqat oʻz yozuvi. month = '2026-12'
    async myAtt(month) {
      const u = active();
      const rid = u.residentId; if (!rid) return { rid: null, days: {} };
      const days = {};
      for (const d of Object.values(db.att)) {
        if (!d.date.startsWith(month) || !(rid in d.roster)) continue;
        days[d.date.slice(8)] = { s: d.marks[rid] || 'u', ok: d.status === 'approved', at: d.updatedAt, note: d.notes?.[rid] || '', room: d.roster[rid].r };
      }
      return { rid, days };
    },
    // Tarbiyachi: bitta talabaning tarixi
    async residentAtt(rid, from, to) {
      admin();
      return Object.values(db.att).filter(d => d.date >= from && d.date <= to && rid in d.roster)
        .map(d => ({ date: d.date, s: d.marks[rid] || 'u', ok: d.status === 'approved', note: d.notes?.[rid] || '', room: d.roster[rid].r }));
    },

    // ---- Faqat demo ----
    demoClock(minutes) {
      if (minutes == null) R.clock = 0;
      else { const real = Date.now(); const base = dayBase(dutyDate(real)); R.clock = base + minutes * MIN - real; }
      save();
    },
    demoClockNow: () => R.clock ? tkMinutes(nowMs()) : null,
    // Rol almashtirgich: barcha doʻkonlardagi foydalanuvchilar. value = 'doʻkon:uid'
    demoUsers() { return allUsers().filter(([, id, u]) => u.status === 'active' && !/_u\d+$/.test(id)).map(([k, id, u]) => ({ ...withId(u, id), key: `${k}:${id}`, st: k })); },
    demoAs(key) { const [st, id] = String(key).split(':'); if (storeOf(st)?.users[id]) { R.session = { uid: id, st }; storeOf(st).users[id].lastSeenAt = Date.now(); save(); } },
    demoKey: () => (R.session ? `${R.session.st}:${R.session.uid}` : ''),
    // Kirish sahifasi uchun namuna HEMIS loginlari
    demoHemis() { return Object.entries(R.ttj).slice(0, 3).flatMap(([k, st]) => Object.values(st.residents).filter(r => r.uid).slice(0, k === '1' ? 2 : 1).map(r => ({ login: r.hemisId, name: r.name, ttj: +k, room: r.room }))); },
    // Boʻsh saytni har rolda koʻrish: yoqilganda namuna yashiriladi, oʻchirilganda oʻz holida qaytadi
    demoIsEmpty: () => EMPTY,
    demoEmpty(on) {
      if (!!on === EMPTY) return; const s = R.session ? { uid: R.session.uid, st: R.session.st } : null;
      SEEN = BE = null; if (on) { write(); R = emptyR(R); EMPTY = true; }
      else { EMPTY = false; localStorage.removeItem(KEY_E); R = load() || fresh(); if (s && storeOf(s.st)?.users[s.uid]) R.session = s; }
      migrate(); save();
    },
    // Sinov: server javob bermayotgan holat (oxirgi ma’lumot ekranda qolishi kerak)
    demoNet(on) { NETFAIL = !on; emit(); }, demoNetOk: () => !NETFAIL,
    demoReset() { EMPTY = false; HIST = []; SEEN = BE = null; for (const k of Object.keys(localStorage)) if (k.startsWith('sd_demo')) localStorage.removeItem(k); R = fresh(); migrate(); save(); },
    // Sinovlar uchun: namuna bazasining nusxasi va uni oʻzgartirish
    demoState: () => clone(R), demoPatch(f) { f(R); migrate(); save(); },

    // ---- Xodimlar: taklif, bloklash, rol. Vakolat data/access.js da ----
    async grantAccess(d) {
      const u = active();
      if (!String(d.email || '').trim()) return addNoLogin(u, d); // emailsiz xodim: roʻyxatda bor, kirish yoʻq
      const c = checkInvite(u, d, { ttjs: TTJS, faculties: FACULTIES }); if (c.err) throw c.code === 'permission-denied' ? deny() : new UzError(c.err, c.code);
      const v = c.ok, g0 = R.univ.grants[v.email];
      if (findEmail(v.email) || (g0 && g0.status === 'waiting')) throw new UzError(T.errors['grant-exists'], 'grant-exists');
      onePer(v);
      const g = R.univ.grants[v.email] = { ...v, by: R.session.uid, byName: u.name, byRole: me.actAs || u.role, at: Date.now(), status: 'waiting', uid: null, past: [...(g0?.past || []), ...(g0 ? [{ role: g0.role, ttj: g0.ttj, status: g0.status, at: g0.at }] : [])] };
      await sendInvite(g); staffLog('Taklif yuborildi', g); save();
    },
    async resendInvite(email) { const u = active(), g = R.univ.grants[email]; if (!g || g.status !== 'waiting' || !canGrant(u, g)) throw deny(); await sendInvite(g); staffLog('Taklif qayta yuborildi', g); save(); },
    async cancelInvite(email) { const u = active(), g = R.univ.grants[email]; if (!g || g.status !== 'waiting' || !canGrant(u, g)) throw deny(); dropInvites(email); g.status = 'cancelled'; g.revokedAt = Date.now(); staffLog('Taklif bekor qilindi', g); save(); },
    async blockUser(email, on = true) {
      const u = active(), g = R.univ.grants[email], f = g?.uid && findUid(g.uid); if (!f || !canBlock({ ...u, uid: R.session.uid }, { ...g, uid: g.uid, role: f[2].role, ttj: f[2].ttj }, supers())) throw deny();
      if (!on) onePer(g, email);
      f[2].status = on ? 'blocked' : 'active'; g.status = on ? 'revoked' : 'joined'; g.revokedAt = on ? Date.now() : null;
      staffLog(on ? 'Hisob bloklandi' : 'Hisob qayta ochildi', g); save();
    },
    // Superadmin va admin: rol yoki hududni oʻzgartirish. Eski sessiya darhol yangi vakolat bilan ishlaydi.
    async changeRole(email, d) {
      const u = { ...active(), uid: R.session.uid }, g = R.univ.grants[email], f = g?.uid && findUid(g.uid); if (!f || g.status !== 'joined') throw deny();
      const c = checkInvite(u, { ...d, name: g.name, email }, { ttjs: TTJS, faculties: FACULTIES }); if (c.err) throw c.code === 'permission-denied' ? deny() : new UzError(c.err, c.code);
      const v = c.ok; if (!canChangeRole(u, { uid: g.uid, role: f[2].role, ttj: f[2].ttj }, v, supers())) throw deny();
      onePer(v, email); const old = { role: g.role, ttj: g.ttj, floor: g.floor, title: g.title, faculty: g.faculty }, [k, id, x] = f, nk = v.ttj ? String(v.ttj) : 'u';
      Object.assign(x, { role: v.role, ttj: v.ttj, floor: v.floor, title: v.title, faculty: v.faculty });
      if (nk !== k) { delete storeOf(k).users[id]; storeOf(nk).users[id] = x; }
      Object.assign(g, { role: v.role, ttj: v.ttj, floor: v.floor, title: v.title, faculty: v.faculty }); (g.past ||= []).push({ ...old, status: 'changed', at: Date.now() });
      staffLog('Rol oʻzgartirildi', g, `${T.roles[old.role]}${old.ttj ? ', ' + ttjName(old.ttj) : ''} → ${T.roles[v.role]}${v.ttj ? ', ' + ttjName(v.ttj) : ''}`); save();
    },
    // Email yoʻqolgan yoki xato: eskisi yopiladi, yangisiga yangidan taklif ketadi
    async replaceEmail(email, next) {
      const u = active(), g = R.univ.grants[email]; if (!g || !['waiting', 'joined', 'nologin'].includes(g.status)) throw deny();
      const v = { name: g.name, email: next, role: g.role, ttj: g.ttj, floor: g.floor, faculty: g.faculty, title: g.title }, c = checkInvite(u, v, { ttjs: TTJS, faculties: FACULTIES }); if (c.err) throw c.code === 'permission-denied' ? deny() : new UzError(c.err, c.code);
      if (findEmail(c.ok.email) || R.univ.grants[c.ok.email]?.status === 'waiting') throw new UzError(T.errors['grant-exists'], 'grant-exists');
      if (g.status === 'joined') await api.blockUser(email, true); else if (g.status === 'waiting') await api.cancelInvite(email); else delete R.univ.grants[email];
      await api.grantAccess(v);
    },
    // Sardor yoki koordinator talaba boʻlsa: hisobi oʻzgarmaydi, unga vazifa qoʻshiladi
    async setDuty(rid, floor) {
      const u = active(); if (!canGrant(u, { role: 'leader', ttj: u.ttj })) throw deny();
      const r = db.residents[rid], x = r?.uid && db.users[r.uid]; if (!x || r.status !== 'active' || x.role !== 'student') throw new UzError('Bu talabaning sayt hisobi hali yoʻq. U avval HEMIS orqali kirsin.', 'uid');
      const off = floor == null, was = x.duty; if (off) delete x.duty; else x.duty = { role: 'leader', floor: +floor, by: R.session.uid, byName: u.name, at: Date.now() };
      if (R.session.uid !== r.uid) notifyAny(r.uid, off ? 'Sardorlik vazifangiz bekor qilindi. Talaba imkoniyatlaringiz oʻzgarmadi.' : `Sizga vazifa berildi: ${roleLabel({ role: 'leader', floor: +floor })}`, u);
      staffLog(off ? 'Vazifa bekor qilindi' : 'Talabaga vazifa berildi', { name: r.name, role: 'leader', ttj: x.ttj, floor: off ? was?.floor : +floor }); save();
    },
    // Talaba oʻz sahifasi va vazifasi orasida almashadi
    async useDuty(on) { const x = userRec(); if (!x?.duty && on) throw deny(); if (on) R.session.duty = true; else delete R.session.duty; save(); },
    watchGrants(cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        const u = { ...me, uid: R.session.uid }, n = supers(), power = POWER.includes(me.actAs || me.role);
        const seen = g => (me.superAs ? g.ttj === me.ttj : power ? g.uid !== R.session.uid : me.role === 'curator' ? g.ttj > 0 : canGrant(me, g) || canBlock(u, g, n));
        const duty = me.role === 'admin' ? Object.entries(db.users).filter(([, x]) => x.duty).map(([id, x]) => ({ name: x.name, email: '', role: 'leader', ttj: x.ttj, floor: x.duty.floor, title: '', status: 'joined', uid: id, rid: x.residentId, duty: true, byName: x.duty.byName, at: x.duty.at, userStatus: x.status })) : [];
        const list = Object.values(R.univ.grants).filter(seen).sort((a, b) => b.at - a.at).map(g => { const i = Object.values(R.univ.invites || {}).find(i => i.email === g.email && !i.usedAt && !i.revokedAt); return { ...g, ...activityOf(g), exp: g.status === 'waiting' ? i?.exp || 0 : 0, may: { invite: canGrant(me, g), block: !!g.uid && canBlock(u, g, n), role: !!g.uid && power && canBlock(u, g, n) } }; });
        cb(clone([...list, ...duty.map(g => ({ ...g, may: { duty: true } }))]));
      });
    },

    // Superadmin/admin: istalgan TTJ ichiga kirib, hamma narsani boshqarish va toʻgʻrilash
    async enterTtj(n) {
      const u = userRec();
      if (!u || !POWER.includes(u.role) || !R.ttj[n]) throw deny();
      R.session.asTtj = +n;
      R.ttj[n].audit.push({ id: uid(), action: `${T.roles[u.role]} TTJga kirdi`, details: u.name, by: R.session.uid, byName: u.name, at: Date.now() });
      save();
    },
    // Hamma TTJ boʻyicha qidiruv (superadmin, admin): faqat ism, HEMIS ID va joy qaytadi. Telefon, toʻlov va maxfiy murojaat bu yerga kirmaydi.
    async searchAll(q) {
      const u = userRec(); if (!u || !POWER.includes(u.role) || u.status !== 'active') throw deny();
      const k = normQ(q).split(' ').filter(Boolean), out = []; if (!k.length) return out; const hit = s => { const t = normQ(s); return k.every(x => t.includes(x)); };
      for (const n of Object.keys(R.ttj)) { const st = R.ttj[n], live = Object.entries(st.residents).filter(([, r]) => r.status !== 'archived');
        for (const [rid, r] of live) if (hit(`${r.name} ${r.patronymic || ''} ${r.hemisId || ''} ${r.room} ${n}-ttj`)) out.push({ kind: 'student', ttj: +n, rid, name: r.name, hemisId: r.hemisId || '', floor: r.floor, room: r.room, left: r.status !== 'active' });
        for (const { id: room, floor } of st.g?.config?.rooms?.rooms || []) { if (hit(`${room}-xona ${n}-ttj`)) out.push({ kind: 'room', ttj: +n, floor, room, n: live.filter(([, r]) => r.room === room && r.status === 'active').length }); } }
      const w = x => (x.room === k[0] || normQ(x.name || '').startsWith(k[0]) || x.hemisId === k[0] ? 0 : 1); return clone(out.sort((a, b) => w(a) - w(b) || (a.kind === 'room' ? 0 : 1) - (b.kind === 'room' ? 0 : 1) || a.ttj - b.ttj).slice(0, 200));
    },
    async leaveTtj() { if (R.session) { delete R.session.asTtj; save(); } },

    // ---- Kelib-ketish arizalari: talaba → fakultet dekani; tasdiqlangach tarbiyachi koʻradi ----
    leaveTemplate() { return R.univ.template || LEAVE_TEMPLATE; },
    deanOf(faculty) { const d = Object.values(R.univ.users).find(x => x.role === 'dean' && x.faculty === faculty && x.status === 'active'); return d ? (d.title ? `${d.title} ${d.name}` : d.name) : `${faculty} fakulteti dekani`; },
    async saveLeaveTemplate(text) { const u = userRec(); if (!POWER.includes(u?.role) || u.role !== 'super') throw deny(); R.univ.template = String(text).slice(0, 4000); save(); },
    watchLeaves(cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        for (const k of Object.keys(R.ttj)) syncLeaves(R.ttj[k], nowMs());
        let l = Object.entries(R.univ.leaves || {}).map(([id, x]) => ({ id, ...x }));
        if (me.role === 'student') l = l.filter(x => x.uid === me.uid);
        else if (me.role === 'dean') l = l.filter(x => x.faculty === me.faculty);
        else if (me.role === 'admin' || me.role === 'leader') l = l.filter(x => x.ttj === me.ttj && (me.superAs || x.status === 'approved') && (me.role === 'admin' || !me.floor || x.floor === me.floor));
        else if (!POWER.includes(me.role) && me.role !== 'curator' && me.role !== 'prorector') l = [];
        cb(clone(l.sort((a, b) => b.createdAt - a.createdAt)));
      });
    },
    async createLeave(d) {
      const u0 = active(), r = d.rid && isPower(u0) && Object.values(R.ttj).map(s => s.residents[d.rid]).find(Boolean), k = r && Object.keys(R.ttj).find(k => R.ttj[k].residents[d.rid]);
      const u = r ? { uid: r.uid || '', ttj: +k, residentId: d.rid, name: r.name, room: r.room, floor: r.floor, hemis: r.hemis } : u0; if (!r && u0.role !== 'student') throw deny();
      if (!(d.from < d.to)) throw new UzError('Qaytish sanasi ketish sanasidan keyin boʻlsin.', 'dates');
      if (String(d.purpose || '').trim().length < 3) throw new UzError('Ketish maqsadini yozing.', 'purpose');
      const id = 'L' + uid(), x = u.hemis || {};
      R.univ.leaves[id] = { uid: u.uid, st: String(u.ttj), ttj: u.ttj, rid: u.residentId, name: u.name, faculty: x.faculty || '', group: x.group || '', course: x.course || '', room: u.room, floor: u.floor,
        from: d.from, to: d.to, purpose: d.purpose.trim().slice(0, 200), phone: String(d.phone || '').slice(0, 30), parentPhone: String(d.parentPhone || '').slice(0, 30), text: String(d.text || '').slice(0, 4000),
        status: 'pending', deanUid: '', deanName: '', deanNote: '', createdAt: Date.now(), decidedAt: 0, returnedAt: 0, history: [{ at: Date.now(), by: u0.name, text: r ? `Ariza ${u0.name} tomonidan kiritildi` : 'Ariza yuborildi' }] };
      const dean = Object.entries(R.univ.users).find(([, y]) => y.role === 'dean' && y.faculty === x.faculty);
      if (dean) notifyAny(dean[0], `Yangi kelib-ketish arizasi: ${u.name} (${ttjName(u.ttj)})`, u);
      save(); return id;
    },
    async resubmitLeave(id, text) {
      const u = active(), l = R.univ.leaves[id]; if (!l || l.uid !== u.uid || l.status !== 'info') throw deny();
      Object.assign(l, { text: String(text).slice(0, 4000), status: 'pending' }); l.history.push({ at: Date.now(), by: u.name, text: 'Aniqlashtirilib qayta yuborildi' }); save();
    },
    async cancelLeave(id) { const u = active(), l = R.univ.leaves[id]; if (!l || l.uid !== u.uid || !['pending', 'info'].includes(l.status)) throw deny(); l.status = 'cancelled'; l.history.push({ at: Date.now(), by: u.name, text: 'Bekor qilindi' }); save(); },
    async returnedLeave(id) {
      const u = active(), l = R.univ.leaves[id]; if (!l || l.status !== 'approved' || !(l.uid === u.uid || (u.role === 'admin' && u.ttj === l.ttj))) throw deny();
      l.returnedAt = Date.now(); l.history.push({ at: Date.now(), by: u.name, text: 'Qaytgani qayd etildi' }); save();
    },
    // Superadmin va admin: sana va maqsadni tuzatadi (sababi bilan)
    async editLeave(id, d, reason) { const u = active(), l = R.univ.leaves[id]; if (!l || !isPower(u)) throw deny(); if (!(d.from < d.to)) throw new UzError('Qaytish sanasi ketish sanasidan keyin boʻlsin.', 'dates'); if (String(reason || '').trim().length < 3) throw new UzError('Oʻzgartirish sababini yozing.', 'reason'); l.from = d.from; l.to = d.to; if (d.purpose) l.purpose = String(d.purpose).slice(0, 200); l.history.push({ at: Date.now(), by: u.name, text: `Tuzatildi. Sabab: ${reason}` }); save(); },
    // Dekan: approve | reject | info (aniqlashtirishga qaytarish)
    async decideLeave(id, action, note = '') {
      const u = active(), l = R.univ.leaves[id];
      if (!l || !(isPower(u) || (u.role === 'dean' && l.faculty === u.faculty && l.status === 'pending'))) throw deny();
      if (action !== 'approve' && String(note).trim().length < 3) throw new UzError('Sababini yozing.', 'note');
      l.status = { approve: 'approved', reject: 'rejected', info: 'info' }[action]; l.deanUid = u.uid; l.deanName = u.name; l.deanNote = String(note).trim(); l.decidedAt = Date.now();
      l.history.push({ at: Date.now(), by: u.name, text: { approve: 'Tasdiqlandi', reject: 'Rad etildi', info: 'Aniqlashtirishga qaytarildi' }[action] + (note ? `: ${note}` : '') });
      ulog('Ariza koʻrib chiqildi', `${l.name}: ${{ approved: 'tasdiqlandi', rejected: 'rad etildi', info: 'qaytarildi' }[l.status]}`);
      notifyAny(l.uid, `Kelib-ketish arizangiz: ${{ approved: 'tasdiqlandi', rejected: 'rad etildi', info: 'aniqlashtirishga qaytarildi' }[l.status]}`, u);
      if (l.status === 'approved') { const t = Object.entries(R.ttj[l.st].users).find(([, y]) => y.role === 'admin' && y.status === 'active'); if (t) notifyAny(t[0], `${l.name} ${fmtD(l.from)} – ${fmtD(l.to)} ketadi (dekan tasdiqladi)`, u); }
      save();
    },

    // ---- Hisobot zanjiri: tarbiyachi → mas’ul shaxs → admin → prorektor ----
    watchReports(cb) {
      return watch(() => {
        if (!me || me.status !== 'active') return cb([]);
        let l = Object.entries(R.univ.reports || {}).map(([id, x]) => ({ id, ...x, snap: x.status === 'draft' ? snapOf(x.ttj, x.from, x.to) : x.snap || snapOf(x.ttj, x.from, x.to) }));
        if (me.role === 'admin') l = l.filter(x => x.ttj === me.ttj);
        // Prorektor faqat rasmiy (tasdiqlangan) nusxani koʻradi; tuzatish tekshiruvda boʻlsa — avvalgi rasmiy nusxa
        else if (me.role === 'prorector') l = l.filter(x => x.status === 'approved' || x.official).map(x => ({ ...x, ...(x.status === 'approved' ? {} : { ...x.official, revising: true }), id: x.id, status: 'approved', official: undefined, versions: undefined, history: undefined }));
        else if (['curator', 'uadmin', 'super'].includes(me.role)) l = l.filter(x => x.status !== 'draft');
        else l = [];
        cb(clone(l.sort((a, b) => b.updatedAt - a.updatedAt)));
      });
    },
    // Tarbiyachi: yangi hisobot yoki qaytarilganini qayta yuborish
    async sendReport(d) {
      const u = active(); if (u.role !== 'admin') throw deny();
      const now = Date.now();
      const st = d.draft ? 'draft' : 'curator';
      if (d.id) {
        const r = R.univ.reports[d.id]; if (!r || r.ttj !== u.ttj || !['returned_t', 'draft'].includes(r.status)) throw deny();
        const was = r.status;
        const snap = snapOf(r.ttj, r.from, r.to); // manba yangilanadi, qoʻlda kiritilgan qiymat saqlanadi va tarixga yoziladi
        for (const [k, c] of Object.entries(r.corr || {})) if (snap[k] !== c.src) { r.history.push({ at: now, by: 'Tizim', role: 'admin', text: `«${REP_KEYS[k]}» manbasi yangilandi: ${c.src ?? '—'} → ${snap[k] ?? '—'}. Qoʻlda kiritilgan ${c.val} saqlandi.` }); c.src = snap[k] ?? null; }
        Object.assign(r, { issues: d.issues, help: d.help, status: st, updatedAt: now, rev: (r.rev || 0) + 1, snap });
        r.history.push({ at: now, by: u.name, role: 'admin', text: d.draft ? 'Qoralama saqlandi' : was === 'draft' ? 'Hisobot yuborildi' : 'Tuzatilib qayta yuborildi' });
        if (!d.draft) repVer(r, u.name, was === 'draft' ? 'Yuborildi' : 'Qayta yuborildi');
      } else {
        if (!(d.from < d.to)) throw new UzError('Davrni toʻgʻri tanlang.', 'dates');
        const r = R.univ.reports['R' + uid()] = { ttj: u.ttj, from: d.from, to: d.to, status: st, byUid: u.uid, byName: u.name, snap: snapOf(u.ttj, d.from, d.to), issues: d.issues || '', help: d.help || '',
          curatorNote: '', adminNote: '', corr: {}, versions: [], createdAt: now, updatedAt: now, history: [{ at: now, by: u.name, role: 'admin', text: d.draft ? 'Qoralama saqlandi' : 'Hisobot yuborildi' }] };
        if (!d.draft) repVer(r, u.name, 'Yuborildi');
      }
      if (d.draft) { save(); return; }
      const c = Object.entries(R.univ.users).find(([, y]) => y.role === 'curator'); if (c) notifyAny(c[0], `${ttjName(u.ttj)}: hisobot tekshiruvga keldi`, u);
      save();
    },
    // Hisobotni tahrirlash: bir nechta raqam bitta saqlashda. Manba (snap) oʻzgarmaydi, tuzatish alohida (corr) va har saqlash yangi versiya.
    // Tarbiyachi — qoralama yoki qaytarilganda; admin va superadmin — qoralamadan boshqa hamma bosqichda. Tasdiqlanganida rasmiy nusxa qoladi, tahrir qayta tasdiqqa ketadi.
    // d: { set: {kalit: son}, restore: [kalit], reason, base }. base — oyna ochilgandagi nusxa raqami: eskirgan boʻlsa saqlanmaydi.
    async editReport(id, { set = {}, restore = [], reason = '', base }) {
      const u = active(), r = R.univ.reports[id], p = me.actAs || u.role, now = Date.now(); if (!r) throw deny();
      const ok = p === 'admin' ? r.ttj === u.ttj && ['draft', 'returned_t'].includes(r.status) : ['uadmin', 'super'].includes(p) && r.status !== 'draft';
      if (!ok) throw deny();
      if ((r.rev || 0) !== (base ?? -1)) throw new UzError('Bu hisobotni hozirgina boshqa xodim oʻzgartirdi. Oynani yoping va yangi raqamlar bilan qayta oching.', 'stale');
      const snap = r.snap ||= snapOf(r.ttj, r.from, r.to), fin = Object.fromEntries(Object.keys(REP_KEYS).map(k => [k, r.corr?.[k]?.val ?? snap[k] ?? null])), was = { ...fin };
      const back = restore.filter(k => r.corr?.[k]), keys = Object.keys(set).filter(k => !back.includes(k)); if ([...keys, ...restore].some(k => !REP_KEYS[k])) throw deny();
      for (const k of back) fin[k] = snap[k] ?? null; for (const k of keys) fin[k] = set[k];
      const ch = keys.filter(k => fin[k] !== was[k]), err = checkReport(fin, [...ch, ...back.filter(k => fin[k] != null)], snap), bad = Object.keys(err)[0];
      if (bad) throw Object.assign(new UzError(`${REP_KEYS[bad]}: ${err[bad]}`, 'val'), { fields: err });
      if (!ch.length && !back.length) throw new UzError('Hech narsa oʻzgarmadi.', 'val');
      if (String(reason).trim().length < 5) throw new UzError('Oʻzgartirish asosini yozing (kamida 5 belgi).', 'reason');
      const why = String(reason).trim().slice(0, 300);
      if (r.status === 'approved') { // rasmiy nusxa arxivda va prorektorda qoladi
        r.official = { snap: clone(r.snap), corr: clone(r.corr || {}), issues: r.issues, help: r.help, adminNote: r.adminNote, approvedAt: r.approvedAt, curatorNote: r.curatorNote };
        r.status = 'admin'; r.revision = (r.revision || 0) + 1;
        r.history.push({ at: now, by: u.name, role: p, text: `Tasdiqlangan hisobotga tuzatish boshlandi (${r.revision}-tahrir). Rasmiy nusxa amalda qoladi.` });
      }
      r.corr ||= {};
      for (const k of ch) { r.corr[k] = { src: snap[k] ?? null, val: fin[k], reason: why, by: u.name, at: now }; r.history.push({ at: now, by: u.name, role: p, text: `«${REP_KEYS[k]}» tuzatildi: ${was[k] ?? '—'} → ${fin[k]} (manba: ${snap[k] ?? '—'}). Asos: ${why}` }); }
      for (const k of back) { delete r.corr[k]; r.history.push({ at: now, by: u.name, role: p, text: `«${REP_KEYS[k]}» manbaga qaytarildi: ${was[k] ?? '—'} → ${fin[k] ?? '—'}. Asos: ${why}` }); }
      r.updatedAt = now; r.rev = (r.rev || 0) + 1; repVer(r, u.name, 'Tahrirlandi');
      ulog('Hisobot tahrirlandi', `${ttjName(r.ttj)}: ${[...ch, ...back].map(k => `${REP_KEYS[k]} ${was[k] ?? '—'} → ${fin[k] ?? '—'}`).join('; ')}`); save();
    },
    // Faqat namunada: admin istalgan TTJ va davr uchun sinov hisoboti ochadi (keyin «Hisobotni tahrirlash» bilan istalgan holatni tuzadi)
    async demoReport({ ttj, from, to }) {
      const u = active(), p = me.actAs || u.role, now = Date.now(); if (!['uadmin', 'super'].includes(p) || !R.ttj[ttj]) throw deny();
      if (!(from < to)) throw new UzError('Davrni toʻgʻri tanlang.', 'dates');
      const id = 'R' + uid(), r = R.univ.reports[id] = { ttj: +ttj, from, to, status: 'admin', sample: true, byUid: R.session.uid, byName: u.name, snap: snapOf(ttj, from, to), issues: '', help: '', curatorNote: '', adminNote: '', corr: {}, versions: [], rev: 1, createdAt: now, updatedAt: now, history: [{ at: now, by: u.name, role: p, text: 'Namuna hisobot yaratildi' }] };
      repVer(r, u.name, 'Namuna yaratildi'); ulog('Namuna hisobot yaratildi', `${ttjName(+ttj)}, ${fmtD(from)}–${fmtD(to)}`); save(); return id;
    },
    // Mas’ul shaxs va admin: tasdiqlash yoki qaytarish. Admin xulosa va izohni oʻzgartira oladi (tarixga yoziladi).
    async reviewReport(id, action, note = '', edits = null, base = null) {
      const u = active(), r = R.univ.reports[id]; if (!r) throw deny();
      if (base != null && (r.rev || 0) !== base) throw new UzError('Bu hisobotni hozirgina boshqa xodim oʻzgartirdi. Yangi raqamlarni koʻrib, qayta tasdiqlang.', 'stale');
      const p = me.actAs || u.role, now = Date.now();
      if (action !== 'approve' && String(note).trim().length < 3) throw new UzError('Qaytarish sababini yozing.', 'note');
      if (p === 'curator' && r.status === 'curator') {
        if (action === 'approve') { r.status = 'admin'; r.curatorNote = note; } else { r.status = 'returned_t'; r.curatorNote = note; }
      } else if (['uadmin', 'super'].includes(p) && r.status === 'admin') {
        if (edits) { const ch = Object.keys(edits).filter(k => ['issues', 'help'].includes(k) && edits[k] !== r[k]); for (const k of ch) r[k] = edits[k]; if (ch.length) r.history.push({ at: now, by: u.name, role: p, text: 'Admin matnni tuzatdi: ' + ch.map(k => ({ issues: 'muammolar', help: 'yordam soʻrovi' })[k]).join(', ') }); }
        const fv = k => r.corr?.[k]?.val ?? r.snap?.[k] ?? null, bad = action === 'approve' ? Object.entries(checkReport(Object.fromEntries(Object.keys(REP_KEYS).map(k => [k, fv(k)])), Object.keys(r.corr || {}), r.snap || {}))[0] : null;
        if (bad) throw new UzError(`${REP_KEYS[bad[0]]}: ${bad[1]}. Hisobotni tahrirlang.`, 'corr');
        if (action === 'approve' && fv('reqTotal') != null && fv('reqDone') > fv('reqTotal')) throw new UzError('Hal etilgan murojaatlar jami murojaatdan koʻp. Raqamlarni tuzating.', 'corr');
        if (action === 'approve') { r.status = 'approved'; r.adminNote = note; r.approvedAt = now; r.approvedBy = u.name; delete r.official; } else { r.status = 'returned_c'; r.adminNote = note; }
      } else if (p === 'curator' && r.status === 'returned_c') {
        if (action === 'approve') { r.status = 'admin'; r.curatorNote = note || r.curatorNote; } else { r.status = 'returned_t'; r.curatorNote = note; }
      } else throw deny();
      r.updatedAt = now; r.rev = (r.rev || 0) + 1;
      if (r.status === 'returned_t') { const t = Object.entries(R.ttj[r.ttj].users).find(([, x]) => x.role === 'admin' && x.status === 'active'); if (t) pushNote(String(r.ttj), t[0], `Hisobotingiz qaytarildi: ${note}`, '#/chain'); }
      if (r.status === 'returned_c') { const c = Object.entries(R.univ.users).find(([, x]) => x.role === 'curator'); if (c) pushNote('u', c[0], `${ttjName(r.ttj)} hisoboti admin tomonidan qaytarildi: ${note}`, '#/chain'); }
      if (r.status === 'admin') { for (const [id, x] of Object.entries(R.univ.users)) if (x.role === 'uadmin' && x.status === 'active') pushNote('u', id, `${ttjName(r.ttj)} hisoboti tasdiqlash uchun keldi`, '#/chain'); }
      ulog(action === 'approve' ? 'Hisobot tasdiqlandi' : 'Hisobot qaytarildi', `${ttjName(r.ttj)}${note ? ' — ' + note : ''}`);
      repVer(r, u.name, action === 'approve' ? (r.status === 'approved' ? 'Tasdiqlandi (rasmiy nusxa)' : 'Tasdiqlandi') : 'Qaytarildi: ' + note);
      r.history.push({ at: now, by: u.name, role: p, text: ({ approve: { curator: 'Mas’ul shaxs tasdiqladi', uadmin: 'Admin tasdiqladi, prorektorga chiqarildi', super: 'Superadmin tasdiqladi, prorektorga chiqarildi' }[p], return: 'Qaytarildi' })[action === 'approve' ? 'approve' : 'return'] + (note && action !== 'approve' ? `: ${note}` : '') });
      save();
    },

    // ---- Superadmin: tizim holati (namuna: turniket va HEMIS hali ulanmagan) ----
    async systemInfo() {
      const u = userRec(); if (!POWER.includes(u?.role)) throw deny();
      const now = Date.now();
      const devices = TTJS.flatMap(n => R.ttj[n] ? gateState(R.ttj[n]).devices.map(d => ({ id: d.id, ttj: n, point: d.name, name: `${ttjName(n)}, ${d.name}`, online: d.online, lastSync: d.lastSync, pilot: true, methods: d.methods.map(m => ({ card: 'karta', face: 'yuz', finger: 'barmoq izi', qr: 'QR', pin: 'PIN' })[m]) }))
        : [{ ttj: n, name: `${ttjName(n)}, ulanmagan`, online: false, lastSync: 0, none: true }]);
      const audit = stores().flatMap(([k, st]) => (st.audit || []).map(a => ({ ...a, where: k === 'u' ? 'Universitet' : ttjName(+k) }))).sort((a, b) => b.at - a.at).slice(0, 300);
      const roles = {}; for (const [, , x] of allUsers()) if (x.status === 'active' && !x.viewer) roles[x.role] = (roles[x.role] || 0) + 1;
      const errs = stores().flatMap(([, st]) => Object.values(st.g?.errlog || {})).length;
      return clone({ hemis: { connected: false, note: 'Ulanmagan' }, turnstile: { connected: false, note: 'Ulanmagan (namuna qurilmalar)' }, devices, audit, roles, errors: errs,
        db: { size: (localStorage.getItem(KEY) || '').length, note: 'Demo: brauzer xotirasi' } });
    },
    // Ishga tushirish holati: har qadam haqiqiy ma’lumotdan sanaladi. ok: true | false | null (tekshirib boʻlmadi)
    setupState() {
      const u = userRec(); if (!POWER.includes(u?.role)) throw deny();
      const L = TTJS.filter(ttjActive), has = f => L.filter(f).length, H = R.univ.hemis || {};
      return clone({ hemis: { ok: false, at: H.at || 0, n: H.n || 0 }, rooms: { done: has(n => R.ttj[n].g?.config?.rooms?.rooms?.length), all: L.length },
        staff: { done: has(n => ['admin', 'binobon'].every(k => Object.values(R.ttj[n].users).some(x => x.role === k && x.status === 'active' && !x.viewer))), all: L.length },
        gate: { ok: false, sample: L.some(n => gateOn(R.ttj[n])) }, face: L.map(n => ({ ttj: n, name: ttjName(n), ...faceOf(R.ttj[n]) })) });
    },
    // HEMIS dan qayta olish: ulanmagan, shuning uchun hech narsa oʻzgarmaydi va avvalgi ma’lumot qoladi
    async hemisPull() { const u = userRec(); if (!POWER.includes(u?.role)) throw deny(); throw new UzError('HEMIS javob bermadi: ulanish hali sozlanmagan.', 'hemis/offline'); },
    // HEMIS dan keladigan roʻyxat shakli: [{ hemisId, name, phone, floor, room, hemis: {…} }]. Qayta yuborilsa talaba takrorlanmaydi.
    async hemisIngest(ttj, list) {
      const u = userRec(), st = R.ttj[ttj]; if (!POWER.includes(u?.role) || !st) throw deny();
      const { residents, ...n } = mergeHemis(st.residents, list, { newId: () => 'h_' + uid(), now: Date.now() });
      st.residents = residents; R.univ.hemis = { at: Date.now(), n: Object.values(R.ttj).reduce((s, x) => s + Object.values(x.residents).filter(r => r.hemisId).length, 0) };
      ulog('HEMIS roʻyxati yuklandi', `${ttjName(+ttj)}: yangi ${n.added}, yangilangan ${n.updated}`); save(); return n;
    },
    backupJson() { const u = userRec(); if (!POWER.includes(u?.role)) throw deny(); return JSON.stringify(R); },

    // ---- Universitet darajasi: 9 ta TTJ ----
    async univOverview() {
      const u = active();
      if (!['super', 'uadmin', 'curator'].includes(u.role)) throw deny();
      return clone(TTJS.filter(ttjActive).map(n => ttjStats(n)));
    },
    // Soʻnggi hodisalar: faqat yigʻma (TTJ boʻyicha sonlar). Talabaning alohida murojaati yoki mayda ish koʻrsatilmaydi.
    async univEvents(limit = 8) {
      const u = active();
      if (!['super', 'uadmin', 'curator'].includes(u.role)) throw deny();
      const now = nowMs(), day = now - DAY, out = [];
      for (const [k, st] of Object.entries(R.ttj)) {
        const t = ttjName(+k), reqs = Object.values(st.requests);
        const fresh = reqs.filter(r => r.createdAt >= day), done = reqs.filter(r => r.doneAt >= day), late = reqs.filter(r => isOverdue(r, now));
        if (fresh.length) out.push({ at: Math.max(...fresh.map(r => r.createdAt)), kind: 'new', text: `${t}: soʻnggi 24 soatda ${fresh.length} ta yangi murojaat` });
        if (done.length) out.push({ at: Math.max(...done.map(r => r.doneAt)), kind: 'done', text: `${t}: ${done.length} ta murojaat bajarildi` });
        if (late.length) out.push({ at: now - 60e3 * (+k), kind: 'alert', text: `${t}: ${late.length} ta murojaat muddati oʻtgan` });
        const s = ttjStats(+k), docs = Object.values(st.att).filter(x => x.date === s.attDate);
        const sent = docs.filter(x => x.submittedAt);
        if (sent.length) out.push({ at: Math.max(...sent.map(x => x.submittedAt)), kind: sent.length >= s.floors ? 'done' : 'alert',
          text: sent.length >= s.floors ? `${t}: davomat toʻliq yuborildi, sababsiz yoʻq — ${s.att.absent} ta` : `${t}: davomat ${s.floors} qavatdan ${sent.length} tasida yuborilgan` });
      }
      for (const g of Object.values(R.univ.grants)) if (g.joinedAt && g.joinedAt >= now - 7 * DAY) out.push({ at: g.joinedAt, kind: 'user', text: `${g.ttj ? ttjName(g.ttj) + ': ' : ''}yangi xodim qoʻshildi (${g.role === 'leader' ? (g.floor ? 'qavat sardori' : 'koordinator') : g.title || T.roles[g.role]})` });
      return clone(out.filter(x => x.at <= now).sort((a, b) => b.at - a.at).slice(0, limit));
    },
    async ttjDetail(n) {
      const u = active();
      if (!['super', 'uadmin', 'curator'].includes(u.role)) throw deny(); // prorektorga jonli ma’lumot berilmaydi: unda faqat ttjPeriod
      const st = R.ttj[n]; if (!st) throw deny();
      const now = nowMs(), d30 = now - 30 * DAY, reqs = Object.entries(st.requests).map(([id, r]) => ({ id, ...r }));
      const staff = Object.entries(st.users).filter(([, x]) => x.role !== 'student' && !x.viewer).map(([id, x]) => {
        const mine = reqs.filter(r => (r.assignees || []).includes(id));
        const subs = Object.values(R.univ.grants).filter(g => g.by === id && g.status !== 'revoked').length;
        return { uid: id, name: x.name, role: x.role, label: roleLabel(x), status: x.status, lastSeenAt: x.lastSeenAt || 0, floor: x.floor || 0,
          open: mine.filter(r => OPEN.includes(r.status)).length, late: mine.filter(r => isOverdue(r, now)).length, done: mine.filter(r => r.status === 'done' && r.doneAt >= d30).length, people: subs };
      });
      // Murojaatlar — faqat statistika (toifalar boʻyicha), alohida murojaat matni yoʻq
      const byCat = {};
      for (const r of reqs) { const c = (byCat[r.category] ||= { cat: r.category, open: 0, late: 0, done: 0 }); if (OPEN.includes(r.status)) c.open++; if (isOverdue(r, now)) c.late++; if (r.status === 'done' && r.doneAt >= d30) c.done++; }
      const cats = Object.values(byCat).filter(c => c.open || c.done).sort((a, b) => b.open - a.open || b.done - a.done);
      const s = ttjStats(n);
      const floors = Object.values(st.att).filter(x => x.date === s.attDate).sort((a, b) => a.floor - b.floor)
        .map(x => ({ floor: x.floor, status: x.status, total: x.total, present: x.present, absent: x.absent, excused: x.excused, by: x.submittedByName || '' }));
      return clone({ stats: s, staff, cats, floors });
    },


    // ---- Umumiy ma’lumot qatlami (fire.js bilan bir xil). Ruxsatlar gRead/gWrite da (rules’ga oʻxshash). ----
    gwatch(path, wh = [], cb, err, opt = {}) {
      return watch(() => { try { cb(gq(path, wh, opt)); } catch (e) { err?.(e); } });
    },
    gdoc(path, id, cb, err) {
      return watch(() => { try { const d = G(path)[id]; if (d && !gRead(path, d)) throw deny(); cb(d ? clone({ id, ...d }) : null); } catch (e) { err?.(e); } });
    },
    async gget(path, id) { const d = G(path)[id]; if (d && !gRead(path, d)) throw deny(); return d ? clone({ id, ...d }) : null; },
    async glist(path, wh = [], opt = {}) { return gq(path, wh, opt); },
    async gadd(path, data) { const [id] = await api.gbatch([{ path, data }]); return id; },
    async gset(path, id, data, merge = false) { await api.gbatch([{ path, id, data, merge }]); },
    async gupdate(path, id, patch) { await api.gbatch([{ op: 'update', path, id, data: patch }]); },
    async gdel(path, id) { await api.gbatch([{ op: 'delete', path, id }]); },
    async gbatch(ops) {
      activeOpen();
      const next = clone(db.g || {}), ids = [];
      const C = p => (next[p] ||= {});
      for (const o of ops) {
        const id = o.id || uid(); ids.push(id);
        const before = C(o.path)[id] || null;
        if (o.op === 'delete') { if (!before || !gWrite('delete', o.path, id, null, before)) throw deny(); delete C(o.path)[id]; continue; }
        if (o.op === 'update' && !before) throw deny();
        const after = o.op === 'update' || o.merge ? { ...(before || {}), ...conv(o.data) } : conv(o.data);
        for (const k of Object.keys(after)) if (after[k] === '__del__') delete after[k];
        if (!gWrite(before ? 'update' : 'create', o.path, id, after, before)) throw deny();
        if (o.path === 'config' && id === 'rooms' && before?.rooms && after.rooms !== before.rooms) checkRooms(before.rooms, after.rooms);
        C(o.path)[id] = after;
      }
      db.g = next; save(); return ids;
    },
    async gcount(path, wh = []) {
      const core = { users: db.users, requests: db.requests, residents: db.residents, attendance: db.att || {} };
      return core[path] ? Object.keys(core[path]).length : gq(path, wh, {}).length;
    },
    async notify(list) {
      const u = activeOpen();
      for (const n of list) {
        const arr = (db.notifs[n.to] ||= []);
        if (n.key && arr.some(x => x.id === n.key)) continue;
        arr.push({ id: n.key || uid(), from: u.uid, fromName: n.fromName === 'Tizim' && n.to === u.uid ? 'Tizim' : u.name, text: String(n.text).slice(0, 300), rid: n.rid || '', at: nowMs(), read: false, cat: n.cat || 'info', link: n.link || '', imp: !!n.imp });
      }
      save();
    },
    async archiveNotifs(ids, arch = true) { for (const n of db.notifs[me.uid] || []) if (ids.includes(n.id)) { n.arch = arch; n.read = true; } save(); },
    NOW, DEL: '__del__',
  };
  // Tarmoq uzilishi sinovi: ma’lumot oqimi oʻrniga xato qaytadi
  for (const k of ['watchRequests', 'watchResidents', 'watchAtt', 'watchGrants', 'gwatch', 'watchLeaves']) { const f = api[k]; api[k] = (...a) => { const i = a.findIndex(x => typeof x === 'function'), cb = a[i], err = a[i + 1]; a[i] = v => { if (!NETFAIL) cb(v); else if (typeof err === 'function') err(offline()); }; return f(...a); }; }
  for (const k of ['univOverview', 'attRange', 'ttjDetail', 'myAtt']) { const f = api[k]; api[k] = async (...a) => { if (NETFAIL) throw offline(); return f(...a); }; }
  return api;
}

// Band xonani yashovchilar sonidan kichik qilib boʻlmaydi va turini oʻzgartirib boʻlmaydi (oyna chetlab oʻtilsa ham)
function checkRooms(was, next) {
  const old = Object.fromEntries(was.map(r => [r.id, r]));
  for (const r of next) { const o = old[r.id], n = Object.values(db.residents).filter(x => x.status === 'active' && x.room === r.id).length;
    if (!Number.isInteger(r.cap) || r.cap < 1 || r.cap > 30) throw new UzError(`${r.id}-xona: oʻrinlar soni 1 dan 30 gacha boʻlsin.`, 'cap');
    if (o && n && r.cap < o.cap && r.cap < n) throw new UzError(`${r.id}-xonada ${n} talaba yashaydi, sigʻim undan kam boʻlmaydi.`, 'cap');
    if (o && n && (r.type || 'live') !== 'live' && (o.type || 'live') === 'live') throw new UzError(`${r.id}-xonada ${n} talaba yashaydi. Avval ularni koʻchiring.`, 'type'); }
}
// ---- Umumiy qatlam yordamchilari ----
const G = p => ((db.g ||= {})[p] ||= {});
const conv = o => { const r = {}; for (const k in o) if (o[k] !== undefined) r[k] = o[k] === NOW ? nowMs() : o[k]; return r; };
function gq(path, wh, opt) {
  const u = activeOpen();
  const test = (d, [f, op, v]) => {
    const x = d[f];
    return op === '==' ? x === v : op === 'in' ? v.includes(x) : op === '>=' ? x >= v : op === '<=' ? x <= v : op === '>' ? x > v : op === '<' ? x < v : op === 'array-contains' ? (x || []).includes(v) : op === '!=' ? x !== v : false;
  };
  let l = Object.entries(G(path)).map(([id, d]) => ({ id, ...d })).filter(d => wh.every(w => test(d, w)));
  // Firestore soʻrovi ruxsat etilmagan hujjatni qamrasa — butun soʻrov rad etiladi
  if (l.some(d => !gRead(path, d, u))) throw deny();
  if (opt.order) { const [f, dir] = opt.order; l.sort((a, b) => (a[f] > b[f] ? 1 : a[f] < b[f] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
  if (opt.limit) l = l.slice(0, opt.limit);
  return clone(l);
}
const root = p => p.split('/')[0];
const sub = p => p.split('/')[2] || '';
// Oʻqish huquqi (firestore.rules bilan bir xil mantiq)
function gRead(path, d, u = me) {
  if (!u || u.status !== 'active') return false;
  const A = u.role === 'admin', L = u.role === 'leader', mine = d.uid === u.uid;
  switch (root(path)) {
    case 'config': return true;
    case 'secret': return mine || (A && d.to === 'tarbiyachi') || (u.role === 'ombud' && d.to === 'ombud'); // tarbiyachi ombudga yoʻllanganini koʻrmaydi
    case 'payments': case 'feeAcc': return A || mine;
    case 'leaves': return A || mine || (L && (!u.floor || u.floor === d.floor));
    case 'appts': return A || mine;
    case 'slots': return true;
    case 'inventory': return A || u.role === 'binobon' || ((u.role === 'tech' || u.role === 'cleaner') && !!d.id && Object.values(db.requests).some(r => r.invId === d.id && (r.assignees || []).includes(u.uid))) || (L && (!u.floor || u.floor === d.floor)) || (u.role === 'student' && d.room === u.room);
    case 'forms': return sub(path) === 'answers' ? A || mine || (G('forms')[path.split('/')[1]]?.ownerUid === u.uid) : A || (d.status === 'open' && !d.deleted);
    case 'changes': case 'errlog': case 'moves': return A;
    case 'cleanChecks': return A || L || u.role === 'cleaner';
    case 'attLate': return A || d.by === u.uid;
  }
  return false;
}
function gWrite(op, path, id, d, b) {
  const u = me, A = u.role === 'admin', L = u.role === 'leader', T_ = u.role === 'tech' || u.role === 'cleaner';
  const own = x => x && x.uid === u.uid;
  const onlyKeys = keys => Object.keys({ ...b, ...d }).every(k => keys.includes(k) || JSON.stringify(b?.[k]) === JSON.stringify(d?.[k]));
  switch (root(path)) {
    case 'config': return A;
    case 'secret':
      if (op === 'create') return own(d) && d.status === 'new' && ['tarbiyachi', 'ombud'].includes(d.to);
      if (A && b.to === 'tarbiyachi' || u.role === 'ombud' && b.to === 'ombud') return onlyKeys(['status', 'reply', 'updatedAt']);
      return own(b) && onlyKeys(['status', 'updatedAt']) && d.status === 'cancelled';
    case 'payments': return A || (op === 'create' && own(d) && d.status === 'pending');
    case 'feeAcc': return A;
    case 'leaves':
      if (A) return true;
      if (op === 'create') return own(d) && d.status === 'pending';
      if (own(b)) return onlyKeys(['status', 'returnedAt', 'ext', 'reply', 'updatedAt']) && (d.status === b.status || d.status === 'cancelled' || (b.status === 'info' && d.status === 'pending'));
      return false;
    case 'appts': return A || (op === 'create' ? own(d) && d.status === 'booked' : own(b) && onlyKeys(['status', 'updatedAt']) && d.status === 'cancelled');
    case 'slots': return op === 'create' ? !b : A || own(G('appts')[b.appt || id]);
    case 'inventory': if (op === 'delete') return false; return A || (T_ && op === 'update' && onlyKeys(['state', 'repairs', 'updatedAt']));
    case 'forms': { if (op === 'delete') return false; if (sub(path) !== 'answers') return A; const f = G('forms')[path.split('/')[1]]; const n = +String(id).split('_').pop(); return op === 'create' && own(d) && f?.status === 'open' && n >= 1 && n <= (f.maxPer || 1) && (!f.deadline || nowMs() < f.deadline) && (f.roles || ['student']).includes(u.role); }
    case 'changes': return A && op === 'create';
    case 'errlog': return op === 'create';
    case 'moves': return A || (L && op === 'create');
    case 'cleanChecks': return op === 'create' && (A || L || u.role === 'cleaner');
    case 'attLate': return op === 'create' ? L && d.by === u.uid : A;
  }
  return false;
}

function notify(to, text, rid, from) { (db.notifs[to] ||= []).push({ id: uid(), from: from.uid, fromName: from.name, text, rid, at: Date.now(), read: false }); }
// Universitet darajasidagi jurnal (superadmin koʻradi)
function ulog(action, details) { const u = userRec(); (R.univ.audit ||= []).push({ id: uid(), action, details, by: R.session?.uid, byName: u?.name || '', at: Date.now() }); }
function log(action, details) { db.audit.push({ id: uid(), action, details, by: me?.uid, byName: me?.name, ...(me?.actAs ? { as: me.actAs } : {}), at: Date.now() }); }
function getPhotos(id) { try { return JSON.parse(localStorage.getItem(PH + id)) || []; } catch { return []; } }
function putPhotos(id, list) {
  try { localStorage.setItem(PH + id, JSON.stringify([...getPhotos(id), ...list])); }
  catch { throw new UzError(T.errors.quota, 'quota'); }
}

const fmtD = ms => tkDate(ms).split('-').reverse().join('.');
// Hisobot uchun raqamlar: shu davr boʻyicha (tarbiyachi yuborgan paytdagi holat)
// Har oʻtishda hisobot nusxasi arxivga (versiyalar)
function repVer(r, by, label) {
  (r.versions ||= []).push({ v: r.versions.length + 1, at: Date.now(), by, label, status: r.status, snap: clone(r.snap || {}), corr: clone(r.corr || {}), issues: r.issues || '', help: r.help || '' });
}
// Bitta TTJning davrdagi rasmiy raqamlari. Bir xil davr takrorlansa — eng yangi tasdiq; davrlar kesishsa — kengrogʻi olinadi, qolgani hisobga qoʻshilmaydi.
const REP_FLOW = ['absent', 'reqTotal', 'reqDone', 'reqOpen', 'reqLate'], REP_STOCK = ['cap', 'residents', 'free', 'emptyRooms'];
const fits = (r, from, to) => r.to >= from && r.to <= to;
const isOff = r => r.status === 'approved' || !!r.official, offAt = r => (r.status === 'approved' ? r.approvedAt : r.official?.approvedAt) || r.updatedAt;
function officialSum(reports, from, to) {
  const off = reports.filter(r => fits(r, from, to) && isOff(r)).map(r => {
    const o = r.status === 'approved' ? r : { ...r, ...r.official };
    return { ...o, id: r.id, from: r.from, to: r.to, approvedAt: o.approvedAt || r.updatedAt };
  }).sort((a, b) => (b.to - b.from) - (a.to - a.from) || b.approvedAt - a.approvedAt);
  const used = []; for (const r of off) if (!used.some(x => r.from <= x.to && r.to >= x.from)) used.push(r);
  if (!used.length) return null;
  used.sort((a, b) => b.to - a.to);
  const val = (r, k) => r.corr?.[k]?.val ?? r.snap?.[k] ?? null, v = {};
  for (const r of used) { r.v = Object.fromEntries(Object.keys(REP_KEYS).map(k => [k, val(r, k)])); r.fixed = Object.keys(r.corr || {}); }
  // Davomat: hisobotlar belgilangan talabalar soniga qarab oʻrtachalanadi (bitta hisobotda — oʻsha son)
  const w = used.map(r => (r.snap ? (r.snap.attP || 0) + (r.snap.attA || 0) + (r.snap.attE || 0) : 0)), W = w.reduce((x, y) => x + y, 0);
  v.attPct = used.length === 1 ? val(used[0], 'attPct') : used.some(r => val(r, 'attPct') == null) || !W ? null : Math.round(used.reduce((x, r, i) => x + val(r, 'attPct') * w[i], 0) / W * 100) / 100;
  for (const k of REP_FLOW) v[k] = used.some(r => val(r, k) == null) ? null : used.reduce((s, r) => s + val(r, k), 0);
  for (const k of REP_STOCK) v[k] = val(used[0], k);
  return { v, used, last: used[0], skipped: off.length - used.length, fixed: [...new Set(used.flatMap((r, i) => r.fixed.filter(k => !i || !REP_STOCK.includes(k))))] };
}
// Davomat yozuvlari: kechadagi har bir talaba bir marta. Belgilanmaganlar va davomati yuborilmagan qavatdagilar — «u»
function attRows(st, date) {
  const out = [], seen = new Set();
  for (const d of Object.values(st.att).filter(x => x.date === date)) for (const rid of new Set([...Object.keys(d.roster || {}), ...Object.keys(d.marks || {})])) {
    if (seen.has(rid)) continue; seen.add(rid);
    out.push({ rid, r: st.residents[rid] || {}, d, m: d.marks?.[rid] || 'u', name: d.roster?.[rid]?.n || st.residents[rid]?.name || '—', room: d.roster?.[rid]?.r || st.residents[rid]?.room || '' });
  }
  for (const [rid, r] of Object.entries(st.residents)) if (r.status === 'active' && !seen.has(rid)) out.push({ rid, r, d: null, m: 'u', name: r.name, room: r.room });
  return out;
}
const attLast = (st, now) => { const today = dutyDate(now), dates = [...new Set(Object.values(st.att).map(x => x.date))].filter(d => d <= today).sort(); return dates.includes(today) ? today : dates[dates.length - 1] || today; };
const byRoom = (a, b) => (a.floor || 0) - (b.floor || 0) || String(a.room).localeCompare(String(b.room), 'uz', { numeric: true }) || a.name.localeCompare(b.name);
function drillOne(n, kind, date) {
  const st = R.ttj[n], now = nowMs();
  if (kind === 'open' || kind === 'late') {
    const cats = st.cats?.list || [];
    return Object.values(st.requests).filter(r => OPEN.includes(r.status) && (kind === 'open' || isOverdue(r, now))).map(r => ({
      id: 'SD-' + String(r.no).padStart(6, '0'), cat: r.sensitive ? 'Maxfiy' : cats.find(c => c.id === r.category)?.name || r.category, place: placeLabel(r), room: r.placeType === 'room' ? r.place : '', floor: r.floor || 0,
      status: simpleStatus(r), created: r.createdAt, due: dueOf(r), lateMs: Math.max(0, now - dueOf(r)), who: ownerText(r, st.staff) })).sort((a, b) => a.due - b.due);
  }
  if (kind === 'cap' || kind === 'free') {
    const reg = st.g?.config?.rooms?.rooms || defaultRooms(st.pub).rooms, occ = {};
    for (const r of Object.values(st.residents)) if (r.status === 'active') occ[r.room] = (occ[r.room] || 0) + 1;
    return reg.map(r => { const cap = availableCapacity(r), used = occ[r.id] || 0; return { room: r.id, floor: r.floor, cap, used, free: Math.max(0, cap - used), name: r.id }; })
      .filter(r => (kind === 'free' ? r.free > 0 : r.cap > 0)).sort(byRoom);
  }
  if (kind === 'residents' || kind === 'noface') return Object.entries(st.residents).filter(([, r]) => r.status === 'active' && (kind === 'residents' || r.face === false)).map(([rid, r]) => ({ name: r.name, id: r.hemisId || rid, floor: r.floor, room: r.room, faculty: r.hemis?.faculty || '', group: r.hemis?.group || '' })).sort(byRoom);
  const day = date || attLast(st, now);
  return attRows(st, day).filter(x => x.m === kind).map(x => ({ name: x.name, id: x.r.hemisId || x.rid, floor: x.d?.floor || x.r.floor || 0, room: x.room, date: day, at: x.d?.submittedAt || x.d?.updatedAt || 0, status: x.m,
    note: x.d?.notes?.[x.rid] || (x.d ? '' : 'Qavat davomati yuborilmagan'), by: x.d?.submittedByName || x.d?.updatedByName || '', upd: x.d?.updatedAt || 0 })).sort(byRoom);
}
function snapOf(n, from, to) {
  const st = R.ttj[n]; if (!st) return null;
  const s = ttjStats(n), reqs = Object.values(st.requests).filter(r => r.createdAt >= from && r.createdAt <= to);
  const days = Object.values(st.att).filter(x => { const t = dayBase(x.date); return t >= dayBase(tkDate(from)) && t <= to; });
  const A = days.reduce((s, x) => ({ p: s.p + (x.present || 0), a: s.a + (x.absent || 0), e: s.e + (x.excused || 0) }), { p: 0, a: 0, e: 0 }), rate = attRate(A);
  return { residents: s.residents, cap: s.cap, free: s.free, emptyRooms: s.emptyRooms, reqTotal: reqs.length, reqDone: reqs.filter(r => r.status === 'done').length,
    reqOpen: reqs.filter(r => OPEN.includes(r.status)).length, reqLate: reqs.filter(r => OPEN.includes(r.status) && isOverdue(r, nowMs())).length, attPct: rate == null ? null : Math.round(rate * 100) / 100, absent: A.a, attP: A.p, attA: A.a, attE: A.e, attNights: new Set(days.map(x => x.date)).size };
}

export { roomsFromPlan };

// ---- Ijtimoiy faollik (tadbirlar, coin, yutuqlar) ----
const COIN = { 1: 6, 2: 4, 3: 2 };
const coinFor = (a, rid) => !a.attended?.[rid] ? 0 : COIN[a.places?.[rid]] || 1;
function rating(st) {
  const sum = {};
  for (const a of Object.values(actsOf(st))) if (a.status === 'closed') for (const rid of Object.keys(a.attended || {})) if (a.attended[rid]) sum[rid] = (sum[rid] || 0) + coinFor(a, rid);
  return Object.entries(sum).filter(([rid]) => st.residents[rid]?.status === 'active').map(([rid, coins]) => ({ rid, coins, name: st.residents[rid].name, room: st.residents[rid].room, floor: st.residents[rid].floor }))
    .sort((a, b) => b.coins - a.coins || a.name.localeCompare(b.name));
}
// Namuna tadbirlar (bir marta): 6 ta oʻtgan (yakunlangan; tanishuv kechasida hamma qatnashgan), 2 ta kelgusi
function actsOf(st) {
  if (st.acts) { st.achv ||= {}; return st.acts; }
  st.acts = {}; st.achv = {};
  const res = Object.entries(st.residents).filter(([, r]) => r.status === 'active').map(([id]) => id);
  if (!res.length) return st.acts;
  const now = clockNow(), pick = (seed, n) => res.filter(id => n >= 100 || hash(id + seed) % 100 < n);
  // Demo hisobi bor talabalar (s1–s4) ham oʻtgan tadbirlarda qatnashgan boʻlsin — coin va reyting koʻrinsin
  const regd = res.filter(id => st.residents[id].uid);
  const at18 = dd => dayBase(tkDate(now + dd * DAY)) + 18 * HOUR;
  const admin = Object.entries(st.users).find(([, x]) => x.role === 'admin');
  const by = admin?.[0] || '', byName = admin?.[1].name || 'Tarbiyachi';
  const plan = [['Yangi yashovchilar bilan tanishuv kechasi', 'event', -Math.max(14, Math.round((now - yearStart(now)) / DAY) - 24), 'Faollar zali', 0, 100], ['Zakovat oʻyini', 'contest', -44, 'Faollar zali', 0, 18], ['Tozalik haftaligi', 'event', -29, 'Hamma qavatlar', 0, 38],
    ['Hovlini obodonlashtirish (subbotnik)', 'event', -12, 'TTJ hovlisi', 0, 22], ['Shaxmat turniri', 'contest', -7, '1-qavat zali', 0, 9], ['Kitobxonlik kechasi', 'event', -3, 'Oʻquv xonasi', 0, 14],
    ['Qavatlar oʻrtasida futbol musobaqasi', 'contest', 3, 'Universitet stadioni', 0, 12], ['Yangi yil bayramiga tayyorgarlik', 'event', 8, 'Faollar zali', 0, 10]];
  for (const [title, kind, dd, place, floor, pct] of plan) {
    const id = 'A' + hash(title).toString(36), at = at18(dd), past = dd < 0;
    const going = Object.fromEntries([...(past ? regd : []), ...pick(title, pct + (past ? 4 : 0))].map(r => [r, at - 2 * DAY]));
    const attended = past ? Object.fromEntries(Object.keys(going).filter(r => regd.includes(r) || pct === 100 || hash(r + title + 'a') % 10 < 8).map(r => [r, true])) : {};
    const places = {};
    if (past && kind === 'contest') Object.keys(attended).slice(0, 3).forEach((r, i) => { places[r] = i + 1; });
    st.acts[id] = { title, kind, at, place, desc: '', floor, status: past ? 'closed' : 'open', by, byName, createdAt: at - 5 * DAY, going, attended, places, ...(past ? { closedAt: at + 3 * HOUR, closedBy: byName } : {}) };
  }
  // Namuna yutuqlar: bir nechta talabada
  const titles = [['Universitet olimpiadasi, 2-oʻrin', 'diploma', 'Universitet'], ['«Eng faol talaba» faxriy yorligʻi', 'honor', 'TTJ'], ['IELTS sertifikati', 'cert', 'IDP'], ['Sport musobaqasi gʻolibi', 'diploma', 'Sport klubi']];
  [...regd, ...res.filter(id => !regd.includes(id) && hash(id + 'ach') % 40 === 0)].slice(0, 9).forEach((rid, i) => { const [title, kind, org] = titles[i % titles.length];
    st.achv['Y' + hash(rid + title).toString(36)] = { rid, title, kind, org, date: timeOn(now - (10 + i * 7) * DAY, rid, now), photo: false, by, byName, at: timeOn(now - (10 + i * 7) * DAY, rid, now) }; });
  return st.acts;
}

// ---- Turniket namunasi ----
// Pilot: turniket faqat shu TTJlarda
// Demo: foydalanuvchi koʻrishi uchun hamma TTJda namuna turniket yoqilgan (2026-12-18). Haqiqiy ulashda — faqat turniketi bor TTJlar.
const gateOn = st => !!st && !R.empty && Object.values(R.ttj).includes(st);
// Face ID kiritganlar soni. face: true | false; boʻlmasa — ma’lumot hali kelmagan (none)
const faceOf = st => { const l = Object.values(st.residents).filter(r => r.status === 'active'); return { all: l.length, done: l.filter(r => r.face === true).length, no: l.filter(r => r.face === false).length, none: l.filter(r => r.face == null).length }; };
const curfew = min => min >= 1320 || min < 420; // 22:00–07:00
const pInAt = min => (curfew(min) ? 94 : min < 1020 ? 28 : 62);
// Turniket qaysi usulda ochilishi farq qilmaydi: karta, yuz, barmoq izi, QR yoki PIN. Hodisada faqat `method` yoziladi.
// Har qurilma qaysi usullarni qabul qilishi `methods` da (TTJ oʻz turniketiga qarab).
function gateState(st) {
  const g = (st.gate ||= { manual: [], ext: [], guests: {}, blocked: {},
    devices: [{ id: 'd1', name: 'Asosiy kirish', online: true, lastSync: clockNow() }, { id: 'd2', name: 'Zaxira kirish', online: false, lastSync: clockNow() - 187 * 6e4 }] });
  const M = { d1: ['face', 'card'], d2: ['card', 'finger'] };
  for (const d of g.devices) d.methods ||= M[d.id] || ['card'];
  return g;
}
const cardOf = r => 'ID-' + String(r.hemisId || '').slice(-6);
// Talaba qaysi usuldan foydalanadi (namuna): qurilma qabul qiladigan usullardan biri
const methodOf = (st, id, dev) => { const ms = (gateState(st).devices.find(d => d.id === dev) || {}).methods || ['card']; return ms[hash(id + ':m') % ms.length]; };
// Talabaning soʻnggi 48 soatdagi turniket hodisalari (namuna: soatlik holatdan hosil boʻladi) + qoʻlda kiritilganlar
// Tasdiqlangan ariza davrida talaba tashqarida: ketish vaqtida chiqish, qaytganda kirish (namuna)
const leaveWin = l => { const out = l.from + (hash(l.uid + 'o') % 90) * 6e4, back = l.demoReturn === false ? Infinity : l.to - (30 + hash(l.uid + 'b') % 120) * 6e4; return [out, back, l.from - 30 * 6e4]; };
function eventsAll(st, id, now, dups = false) {
  const evs = [], s0 = Math.floor(now / 36e5);
  let prev = null;
  // Face ID kiritmagan talabani turniket tanimaydi: faqat qoʻlda yozilgan yoki tizimdan kelgan hodisa boʻladi
  const noFace = st.residents[id]?.face === false;
  const wins = Object.values(R.univ.leaves || {}).filter(l => R.ttj[l.st] === st && l.rid === id && l.status === 'approved').map(leaveWin);
  const away = t => wins.some(([, b, s]) => t >= s && t < b);
  // Uzilgan qurilmadan oxirgi aloqadan keyin oʻtish boʻlmaydi: asosiy kirish ishlaydi
  const g0 = gateState(st), via = (at, h) => { const d = g0.devices.find(x => x.id === (h % 5 ? 'd1' : 'd2')); return !d || (!d.online && at > d.lastSync) ? 'd1' : d.id; };
  if (!noFace) for (let sl = s0 - 48; sl <= s0; sl++) {
    const t = sl * 36e5, min = tkMinutes(t), night = curfew(min);
    // Tunda (22:00–07:00) holat bir marta belgilanadi: talaba kechasi har soatda kirib-chiqmaydi
    const inside = night ? nightIn(id, st.residents[id]?.floor || 1, dutyDate(t)) : hash(id + ':' + sl) % 100 < pInAt(min);
    if (prev !== null && inside !== prev) { const at = t + (hash(id + 'm' + sl) % (min >= 1320 && min < 1380 ? 720 : 3500)) * 1000; // 22:00 da eshik yopilishidan oldin qaytishadi
      if (at <= now && !away(at)) { const dev = via(at, hash(id + 'd' + sl)); evs.push({ dir: inside ? 'in' : 'out', at, dev, kind: 'dev', sample: true, method: methodOf(st, id, dev) }); } }
    prev = inside;
  }
  if (!noFace) for (const [a, b] of wins) { if (a <= now && a >= now - 30 * DAY) evs.push({ dir: 'out', at: a, dev: 'd1', kind: 'dev', sample: true, method: methodOf(st, id, 'd1'), leave: true }); if (b <= now) evs.push({ dir: 'in', at: b, dev: 'd1', kind: 'dev', sample: true, method: methodOf(st, id, 'd1'), leave: true }); }
  const g = gateState(st);
  for (const m of g.manual) if (m.rid === id && m.at >= now - 48 * HOUR) evs.push({ dir: m.dir, at: m.at, dev: '', kind: m.kind, by: m.byName, note: m.note });
  for (const m of g.ext || []) if (m.rid === id && m.at >= now - 48 * HOUR && m.at <= now) evs.push({ dir: m.dir, at: m.at, dev: m.dev, kind: 'dev', method: m.method });
  // Tartib — hodisa sodir boʻlgan vaqt boʻyicha (kech yetib kelgan eski hodisa oxirgi holatni almashtirmaydi). 60 soniya ichidagi bir xil yoʻnalish — takroriy bosish.
  evs.sort((a, b) => a.at - b.at);
  // Namuna hodisalar kirdi–chiqdi navbatida boʻladi: ariza bilan chiqishdan oldin talaba ichkarida boʻlgan, ortiqcha takror olib tashlanadi.
  const out = [];
  for (const e of evs) { const p = out[out.length - 1];
    if (p && p.dir === e.dir && e.sample) { if (!e.leave || e.dir === 'in') continue; out.push({ ...e, dir: 'in', at: Math.max(p.at + 6e5, e.at - 40 * 6e4), leave: false }); if (out[out.length - 1].at >= e.at) { out.pop(); out.pop(); } }
    // Turniketdan kelgan hodisa: 60 soniya ichidagi bir xil yoʻnalish — takroriy bosish
    else if (p && p.dir === e.dir && e.kind !== 'override' && e.at - p.at < 6e4) { if (dups) out.push({ ...e, dup: true }); continue; }
    out.push(e); }
  return out;
}
// Berilgan vaqtda talaba ichkaridami: true | false | null (yozuv yoʻq)
const insideAt = (st, id, t, evs = eventsAll(st, id, nowMs())) => { const l = evs.filter(e => e.at <= t).pop(); return l ? { in: l.dir === 'in', at: l.at } : null; };
// Namuna davomatini turniket va arizaga moslashtirish (bir marta): tunda ichkarida boʻlgan — «Mavjud», ariza bilan ketgan — «Uzrli», qaytmagan — «Mavjud emas»
function alignAtt() {
  if (R.univ._alignA) return; R.univ._alignA = true;
  const now = nowMs();
  for (const st of Object.values(R.ttj)) {
    const evs = {}, lv = Object.values(R.univ.leaves || {}).filter(l => R.ttj[l.st] === st && l.status === 'approved').map(l => ({ l, w: leaveWin(l) }));
    for (const d of Object.values(st.att || {})) { const t = d.submittedAt || dayBase(d.date) + 22.5 * HOUR; if (t > now) continue; let ch = false; const set = (rid, m, note = '') => { ch = true; d.marks[rid] = m; if (note) d.notes[rid] = note; else delete d.notes[rid]; };
      for (const rid of Object.keys(d.roster || {})) {
        const x = lv.find(o => o.l.rid === rid && o.w[0] <= t && o.w[1] > t);
        if (x) { t <= x.l.to ? set(rid, 'e', 'Dekan tasdiqlagan arizasi bor') : set(rid, 'a', 'Ariza muddati oʻtgan, qaytmagan'); continue; }
        if (!gateOn(st) || t < now - 40 * HOUR) continue;
        const p = insideAt(st, rid, t, (evs[rid] ||= eventsAll(st, rid, now))); if (p && (d.marks[rid] === 'p') !== p.in) set(rid, p.in ? 'p' : 'a', p.in ? '' : 'Turniket boʻyicha tashqarida');
      }
      if (ch) { const v = Object.values(d.marks); Object.assign(d, { present: v.filter(m => m === 'p').length, absent: v.filter(m => m === 'a').length, excused: v.filter(m => m === 'e').length }); }
    }
  }
}
// Namuna (bir marta): prorektor topshiriqlari, qabul, maxfiy murojaatlar va oʻzgarishlar tarixi boʻsh turmasin
function seedOffice() {
  if (R.univ._office) return; R.univ._office = true;
  const now = clockNow(), U = R.univ.users, d0 = dayBase(tkDate(now)), st = R.ttj[1]; if (!st || !U.u_pro) return;
  const task = (id, to, ttj, title, priority, due, status, ago, expected, extra = []) => { (R.univ.tasks ||= {})[id] = { ttj, to, toName: U[to].name, title, priority, due: d0 + due * DAY + 18 * HOUR, expected, status, by: 'u_pro', byName: U.u_pro.name, at: timeOn(now - ago * DAY, id, now, 9, 17),
    history: [{ at: timeOn(now - ago * DAY, id, now, 9, 17), by: U.u_pro.name, text: 'Topshiriq berildi' }, ...extra.map(([a, by, text]) => ({ at: a < 1 ? now - (a * 1440 + 13) * 6e4 : timeOn(now - a * DAY, id + a, now, 9, 17), by: U[by].name, text }))], ...(status === 'review' || status === 'done' ? { result: 'Ish bajarildi, natija TTJ tarbiyachisi bilan tekshirildi.' } : {}) }; };
  task('T1', 'u_uadmin', 3, '3-TTJda isitish tizimini ta’mirlash rejasini taqdim etish', 'high', 3, 'progress', 2, 'Muddat va xarajat koʻrsatilgan reja', [[1, 'u_uadmin', 'Ijro boshlandi']]);
  task('T2', 'u_cur', 0, 'Barcha TTJlardan dekabr hisobotini yigʻish', 'normal', 5, 'new', 1, 'Yigʻma hisobot');
  task('T3', 'u_uadmin', 6, '6-TTJda suv bosimi muammosini hal qilish', 'high', -1, 'progress', 6, 'Kechikkan murojaatlar yopilsin', [[4, 'u_uadmin', 'Ijro boshlandi']]);
  task('T4', 'u_cur', 4, '4-TTJ davomat raqamlarini qayta tekshirish', 'normal', 2, 'review', 4, 'Tuzatilgan hisobot', [[3, 'u_cur', 'Ijro boshlandi'], [0.2, 'u_cur', 'Natija yuborildi']]);
  const g = (st.g ||= {}), S = k => ({ uid: 't1_' + k, ...st.users['t1_' + k] }), adm = Object.entries(st.users).find(([, x]) => x.role === 'admin');
  const work = []; for (let i = 1; work.length < 3; i++) { const d = tkDate(d0 + i * DAY), w = new Date(dayBase(d) + 5 * HOUR).getUTCDay(); if (w && w < 6) work.push(d); }
  [['s1', 0, '10:00', 'confirmed', 'Xonani almashtirish masalasi'], ['s2', 0, '10:20', 'booked', 'Toʻlov muddatini kechiktirish'], ['s3', 1, '11:00', 'booked', 'Davomatdagi xato'], ['s4', 2, '14:20', 'booked', 'Tadbir oʻtkazish taklifi']].forEach(([k, d, time, status, reason]) => { const u = S(k); if (!u.name) return;
    const sid = `${work[d]}_${time.replace(':', '')}`, id = `${sid}_${u.uid}`; ((g.slots ||= {}))[sid] = { date: work[d], time, taken: true, appt: id };
    ((g.appts ||= {}))[id] = { uid: u.uid, name: u.name, floor: u.floor, room: u.room, date: work[d], time, reason, status, adminNote: '', createdAt: timeOn(now - DAY, id, now), updatedAt: timeOn(now - DAY, id, now) }; });
  [['s2', 'Bezovta qilish', 'Qoʻshni xonadagilar kechasi doimiy bezovta qiladi, ochiq aytishga xavotirdaman.', 'new', '', 0.3], ['s4', 'Shaxsiy muammo', 'Oilaviy sabab bilan alohida gaplashmoqchiman.', 'read', '', 2], ['s1', 'Xavfsizlik muammosi', 'Orqa eshik kechasi ochiq qolyapti.', 'replied', 'Eshik qulfi almashtirildi, rahmat.', 6]].forEach(([k, cat, text, status, reply, ago], i) => { const u = S(k); if (!u.name) return;
    ((g.secret ||= {}))['S' + i] = { uid: u.uid, name: u.name, room: u.room, floor: u.floor, to: 'tarbiyachi', cat, text, evidence: [], status, reply, createdAt: timeOn(now - ago * DAY, 'sc' + i, now), updatedAt: timeOn(now - ago * DAY, 'sc' + i, now) }; });
  const inv = Object.entries(g.inventory || {}), ch = (id, area, label, tpath, tid, before, after, ago, reason = '') => { ((g.changes ||= {}))[id] = { area, label, kind: 'doc', tpath, tid, before: JSON.stringify(before), after: JSON.stringify(after), reason, by: adm?.[0] || '', byName: adm?.[1].name || '', at: timeOn(now - ago * DAY, id, now, 9, 17) }; };
  const fix = inv.find(([, x]) => x.state === 'fix'), bad = inv.find(([, x]) => x.state === 'bad');
  if (fix) ch('C1', 'Inventar', `${fix[1].name} (${fix[1].code}): ta’mirlashga berildi`, 'inventory', fix[0], { state: 'ok' }, { state: 'fix' }, 1, 'Sovutmayapti');
  if (bad) ch('C2', 'Inventar', `${bad[1].name} (${bad[1].code}): yaroqsiz deb belgilandi`, 'inventory', bad[0], { state: 'fix' }, { state: 'bad' }, 3);
  if (g.config?.fees) ch('C3', 'Toʻlovlar', 'Toʻlov jadvali 3 boʻlakka ajratildi', 'config', 'fees', { note: g.config.fees.note || '' }, { note: g.config.fees.note || '' }, 21);
  if (g.config?.rooms) ch('C4', 'Xonalar', 'Boʻsh oʻrinlar soni talabalarga yopildi', 'config', 'rooms', { showFree: true }, { showFree: !!g.config.rooms.showFree }, 9);
}
// Holatlar: in (TTJ ichida), out (tashqarida, kunduzi), out_ok (ruxsatli), out_bad (ruxsatsiz, tunda), late (kechikmoqda),
// in: true — ichida, false — tashqarida, null — holati noma’lum (yozuv yoʻq yoki qurilma uzilgan: «chiqdi» deb olinmaydi).
// never (turniketdan foydalanmagan), unknown (qurilma uzilgan / sinxronlashmagan), manual (qoʻlda tasdiqlangan)
function presence(st) {
  const now = nowMs(), min = tkMinutes(now), out = {}, g = gateState(st);
  const lv = {};
  syncLeaves(st, now);
  for (const l of Object.values(R.univ.leaves || {})) if (R.ttj[l.st] === st && l.status === 'approved' && l.exitAt && !l.returnedAt) lv[l.rid] = l;
  const offline = g.devices.some(d => !d.online);
  for (const [id, r] of Object.entries(st.residents)) {
    if (r.status !== 'active') continue;
    const evs = eventsAll(st, id, now), last = evs[evs.length - 1];
    const lastIn = [...evs].reverse().find(e => e.dir === 'in')?.at || 0, lastOut = [...evs].reverse().find(e => e.dir === 'out')?.at || 0;
    let status, inside;
    const l = lv[id];
    if (r.face === false) { status = last ? 'manual' : 'unknown'; inside = last ? last.dir === 'in' : null; } // faqat qoʻlda yozilgani bor
    else if (l) { status = l.to < now ? 'late' : 'out_ok'; inside = false; }
    else if (!last) { status = 'never'; inside = null; }
    else if (last.kind === 'override') { status = 'manual'; inside = last.dir === 'in'; }
    else if (offline && hash(id + ':sync') % 40 === 3) { status = 'unknown'; inside = null; }
    else if (last.dir === 'in') { status = 'in'; inside = true; }
    else { status = curfew(min) ? 'out_bad' : 'out'; inside = false; }
    out[id] = { in: inside, at: last?.at || 0, status, lastIn, lastOut, leave: l ? { to: l.to } : null, blocked: g.blocked[id] || 0, card: cardOf(r), ...(r.face === false ? { noFace: true } : {}) };
  }
  return out;
}
// Ariza ↔ turniket: chiqishda ariza faollashadi, kirishda yopiladi, kechiksa ogohlantirish (bir marta)
function quietSave() { try { write(); } catch { } }
function pushNote(storeKey, to, text, link) { const st = storeOf(storeKey); (st.notifs[to] ||= []).push({ id: uid(), from: 'gate', fromName: 'Turniket', text, rid: '', at: Date.now(), read: false, cat: 'att', link: link || '', imp: true }); }
function syncLeaves(st, now) {
  let changed = false;
  for (const l of Object.values(R.univ.leaves || {})) {
    if (R.ttj[l.st] !== st || l.status !== 'approved' || l.returnedAt) continue;
    const nf = st.residents[l.rid]?.face === false; if (!!l.noFace !== nf) { l.noFace = nf; changed = true; }
    l.gate = !nf; if (nf) continue; // turniket koʻrmaydi: qaytganini xodim yoki talaba qoʻlda belgilaydi
    const evs = eventsAll(st, l.rid, now);
    // Ariza boshlanishidan 30 daqiqa oldingi chiqishdan boshlab hisoblanadi (oddiy chiqib-kirishlar aralashmasin)
    const ex = evs.find(e => e.dir === 'out' && e.at >= l.from - 30 * 6e4);
    if (ex && !l.exitAt) { l.exitAt = ex.at; l.history.push({ at: ex.at, by: 'Turniket', text: 'Chiqish qayd etildi — ariza faollashdi' }); changed = true; }
    const en = l.exitAt && evs.find(e => e.dir === 'in' && e.at > l.exitAt);
    if (en) { l.returnedAt = en.at; l.history.push({ at: en.at, by: 'Turniket', text: 'Kirish qayd etildi — ariza yopildi' }); changed = true; continue; }
    if (l.exitAt && now > l.to && !l.lateNotified) {
      l.lateNotified = now; changed = true;
      l.history.push({ at: now, by: 'Tizim', text: 'Qaytish vaqti oʻtdi — ogohlantirish yuborildi' });
      const txt = `${l.name} (${ttjName(l.ttj)}, ${l.room}-xona) belgilangan vaqtda qaytmadi`;
      for (const [id, x] of Object.entries(st.users)) if (x.role === 'admin' && x.status === 'active') pushNote(String(l.ttj), id, txt, '#/leaves?f=late');
      const dean = Object.entries(R.univ.users).find(([, x]) => x.role === 'dean' && x.faculty === l.faculty); if (dean) pushNote('u', dean[0], txt, '#/leaves');
      pushNote(String(l.ttj), l.uid, 'Qaytish vaqtingiz oʻtdi. Iltimos, TTJga qayting yoki dekanga murojaat qiling.', '#/leaves');
    }
  }
  if (changed) quietSave();
}

// Avtomatik ogohlantirishlar (har biri bir marta): muddati oʻtgan murojaat, yuborilmagan davomat
function sweepAlerts(st, now) {
  const sent = (st.alertsSent ||= {}); let changed = false;
  const push = (to, text, link, cat) => { (st.notifs[to] ||= []).push({ id: uid(), from: 'system', fromName: 'Tizim', text, rid: '', at: Date.now(), read: false, cat, link, imp: true }); };
  const admins = Object.entries(st.users).filter(([, x]) => x.role === 'admin' && x.status === 'active').map(([k]) => k);
  const binos = st.staff?.binobons || [];
  for (const [id, r] of Object.entries(st.requests || {})) {
    if (sent['od:' + id] || !isOverdue(r, now)) continue;
    sent['od:' + id] = now; changed = true;
    const no = 'SD-' + String(r.no).padStart(6, '0');
    const to = new Set([...(r.assignees || []), ...(techCat(r.category) ? binos : admins)]);
    for (const t of to) push(t, `${no}: bajarish muddati oʻtdi — ${r.title}`, '#/r/' + id, 'request');
  }
  // Davomat: yuborish vaqti (dueMin) oʻtdi, qavat davomati hali yuborilmagan — sardor(lar)ga va tarbiyachiga
  const cfg = { ...ATT_DEFAULT, ...(st.attCfg || {}) }, min = tkMinutes(now), date = dutyDate(now);
  const after = min >= cfg.dueMin || min < 12 * 60;
  if (after) {
    const floors = Object.keys(st.staff?.leaders || {}).filter(f => f !== '0');
    const late = floors.filter(f => !st.att?.[`${date}_${f}`]?.submittedAt && !sent[`att:${date}_${f}`]);
    for (const f of late) { sent[`att:${date}_${f}`] = now; changed = true; for (const t of st.staff.leaders[f] || []) push(t, `${f}-qavat davomati hali yuborilmagan (${date})`, '#/attendance', 'att'); }
    if (late.length) for (const t of admins) push(t, `Davomat yuborilmagan: ${late.map(f => f + '-qavat').join(', ')} (${date})`, '#/attendance', 'att');
  }
  if (changed) quietSave();
}

// Qorovul lentasi: soʻnggi 12 soatdagi hodisalar, ogohlantirishlar bilan
function gateFeed(st, limit) {
  const now = nowMs(), from = Math.min(now - 12 * HOUR, dayBase(tkDate(now))), g = gateState(st), list = [];
  const lvAt = (rid, t) => Object.values(R.univ.leaves || {}).some(l => R.ttj[l.st] === st && l.rid === rid && l.status === 'approved' && l.from - 6 * HOUR <= t && t <= l.to);
  for (const [id, r] of Object.entries(st.residents)) {
    if (r.status !== 'active') continue;
    for (const e of eventsAll(st, id, now, true)) {
      if (e.at < from) continue;
      const warn = [];
      if (e.dir === 'out' && curfew(tkMinutes(e.at)) && !lvAt(id, e.at) && e.kind === 'dev') warn.push('Ruxsatsiz chiqish');
      if (g.blocked[id] && e.at > g.blocked[id] && e.kind === 'dev' && ['card', 'qr'].includes(e.method)) warn.push('Bloklangan karta');
      if (hash(id + ':' + e.at) % 97 === 0 && ['card', 'qr', 'pin'].includes(e.method)) warn.push('Boshqa talaba kartasi shubhasi');
      if (e.dir === 'in' && Object.values(R.univ.leaves || {}).some(l => R.ttj[l.st] === st && l.rid === id && l.status === 'approved' && l.to < e.at && e.at - l.to < 3 * DAY)) warn.push('Kech qaytdi');
      list.push({ ...e, rid: id, name: r.name, room: r.room, floor: r.floor, card: cardOf(r), leave: e.leave || lvAt(id, e.at), warn });
    }
  }
  // Tanilmagan urinish (namuna): har 3 soatda bitta — usulga qarab «Noma’lum karta» yoki «Yuz tanilmadi»
  for (let t = Math.floor(from / (3 * HOUR)) * 3 * HOUR + 47 * 6e4; t < now; t += 3 * HOUR) if (t >= from) {
    const method = methodOf(st, 'u' + t, 'd1'), w = method === 'face' ? 'Yuz tanilmadi' : method === 'finger' ? 'Barmoq izi tanilmadi' : 'Noma’lum karta';
    list.push({ dir: 'in', at: t, dev: 'd1', kind: 'dev', method, rid: '', name: w, room: '', floor: 0, card: '', unknown: true, warn: [w] });
  }
  return list.sort((a, b) => b.at - a.at).slice(0, limit).map(e => ({ ...e, flagged: !!g.flags?.[`${e.rid || e.name}:${e.at}`], devName: (g.devices.find(d => d.id === e.dev) || {}).name || (e.kind === 'pass' ? 'Qoʻlda oʻtkazildi' : e.kind === 'override' ? 'Qoʻlda tuzatish' : '') }));
}


// ---- 9 TTJ yordamchilari ----
const findUid = id => allUsers().find(([, k]) => k === id);
// Boshqa doʻkondagi odamga bildirishnoma (masalan, mas’ul shaxsga TTJ xodimi haqida)
function notifyAny(to, text, from) {
  const f = findUid(to); if (!f) return;
  const st = storeOf(f[0]);
  (st.notifs[to] ||= []).push({ id: uid(), from: from.uid, fromName: from.name, text, rid: '', at: Date.now(), read: false, cat: 'info', link: '#/people' });
}
// Qoʻshilgan odamning holati va faoliyati (rahbar koʻrishi uchun)
function activityOf(g) {
  const f = g.uid && findUid(g.uid);
  if (!f) return { userStatus: g.status === 'revoked' ? 'revoked' : 'waiting', lastSeenAt: 0, act: '' };
  const [k, id, u] = f, st = storeOf(k), now = nowMs();
  let act = '';
  if (['tech', 'cleaner', 'guard'].includes(u.role)) {
    const mine = Object.values(st.requests).filter(r => (r.assignees || []).includes(id));
    act = `Faol vazifa: ${mine.filter(r => OPEN.includes(r.status)).length}, muddati oʻtgan: ${mine.filter(r => isOverdue(r, now)).length}, bajargan (30 kun): ${mine.filter(r => r.status === 'done' && r.doneAt >= now - 30 * DAY).length}`;
  } else if (u.role === 'leader') {
    const sent = Object.values(st.att).filter(x => x.submittedBy === id && x.updatedAt >= now - 7 * DAY).length;
    act = u.floor ? `Oxirgi 7 kunda davomat yubordi: ${sent} marta` : `Oxirgi 7 kunda tasdiqladi: ${Object.values(st.att).filter(x => x.approvedBy === id && x.updatedAt >= now - 7 * DAY).length} marta`;
  } else if (GRANTS[u.role]) {
    const people = Object.values(R.univ.grants).filter(x => x.by === id && x.status !== 'revoked');
    act = people.length ? `Qoʻshgan xodimlari: ${people.length} (faol: ${people.filter(x => x.status === 'joined').length})` : 'Hali hech kimni qoʻshmagan';
  }
  return { userStatus: u.status, lastSeenAt: u.lastSeenAt || 0, act };
}
// Bitta TTJ boʻyicha yigʻma raqamlar (admin, mas’ul shaxs, prorektor uchun)
function ttjStats(n) {
  const st = R.ttj[n], now = nowMs(), pub = st.pub;
  const res = Object.values(st.residents).filter(r => r.status === 'active');
  const housing = housingTotals(st.g?.config?.rooms, pub, res);
  const reqs = Object.values(st.requests), open = reqs.filter(r => OPEN.includes(r.status));
  const techIds = new Set((st.cats?.list || []).filter(c => ['tech', 'cleaner'].includes(c.kind)).map(c => c.id));
  // Davomat: bugungi kecha, hali boʻlmasa — oxirgi kecha
  const today = dutyDate(now);
  const dates = [...new Set(Object.values(st.att).map(x => x.date))].filter(d => d <= today).sort();
  const attDate = attLast(st, now), docs = Object.values(st.att).filter(x => x.date === attDate);
  const marks = { p: 0, a: 0, e: 0, u: 0 }; for (const x of attRows(st, attDate)) marks[x.m]++;
  const who = role => Object.values(st.users).find(x => x.role === role && x.status === 'active' && !x.viewer)?.name || '';
  const late = open.filter(r => isOverdue(r, now)).length;
  return { ttj: n, name: ttjName(n), ...housing, open: open.length, late,
    req: { total: reqs.length, done: reqs.filter(r => r.status === 'done').length, open: open.length, late, rejected: reqs.filter(r => r.status === 'rejected' || r.status === 'cancelled').length }, techOpen: open.filter(r => techIds.has(r.category)).length, techLate: open.filter(r => techIds.has(r.category) && isOverdue(r, now)).length,
    // Oxirgi 7 kecha: TTJda bor talabalar (grafik uchun) va toʻlov asosi (HEMIS)
    hist: dates.slice(-14).map(d => { const dd = Object.values(st.att).filter(x => x.date === d); return { date: d, present: dd.reduce((a, x) => a + (x.present || 0), 0), total: dd.reduce((a, x) => a + (x.total || 0), 0) }; }),
    basis: { grant: res.filter(r => r.hemis?.basis === 'Grant').length, contract: res.filter(r => r.hemis?.basis === 'Kontrakt').length },
    attDate, att: { total: res.length, present: marks.p, absent: marks.a, excused: marks.e, unmarked: marks.u, floorsSent: docs.filter(x => x.submittedAt).length, at: Math.max(0, ...docs.map(x => x.submittedAt || 0)) },
    tarbiyachi: who('admin'), binobon: who('binobon'), staff: Object.values(st.users).filter(x => x.role !== 'student' && x.status === 'active' && !x.viewer).length, face: faceOf(st),
    state: late >= 3 ? 'bad' : late || open.length > 6 ? 'warn' : 'ok',
    reason: late ? `${late} ta murojaat muddati oʻtgan` : open.length > 6 ? `${open.length} ta ochiq murojaat` : 'Muammo yoʻq',
    report: (() => { const r = Object.values(R.univ.reports || {}).filter(x => x.ttj === n).sort((a, b) => b.updatedAt - a.updatedAt)[0]; return r ? { status: r.status, at: r.updatedAt } : null; })() };
}
