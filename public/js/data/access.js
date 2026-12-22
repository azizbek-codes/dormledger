// Xodimlar boʻyicha vakolat: kim kimni qoʻshadi, bloklaydi, rolini oʻzgartiradi. Yagona joy.
// Sayt (people.js, demo.js) ham, server (worker/kirish.js) ham shu fayldan oʻqiydi. Baza qoidalarida rol va taklif yozish mijozga umuman yopiq.
// Kalitlar: super — superadmin, uadmin — admin, curator — mas’ul shaxs, admin — tarbiyachi.
export const TTJ_ROLES = ['admin', 'binobon', 'leader', 'tech', 'cleaner', 'guard'];
export const WORKER_ROLES = ['tech', 'cleaner', 'guard'];
export const UNIV_ROLES = ['super', 'uadmin', 'prorector', 'dean', 'curator'];
export const POWER = ['super', 'uadmin'];
const ALL = [...UNIV_ROLES, ...TTJ_ROLES], BELOW = ALL.filter(r => !POWER.includes(r));
export const GRANTS = { super: ALL, uadmin: BELOW, curator: ['admin', 'binobon'], admin: ['leader'], binobon: WORKER_ROLES };
export const BLOCKS = { super: ALL, uadmin: BELOW, curator: TTJ_ROLES, admin: ['leader'], binobon: WORKER_ROLES };
// Odatdagi tartib: yangi xodim oynasida shu rollar tepada turadi
export const USUAL = { super: ['uadmin'], uadmin: ['curator', 'prorector', 'dean'], curator: ['admin', 'binobon'], admin: ['leader'], binobon: WORKER_ROLES };
export const ONE_SEAT = ['admin', 'binobon']; // TTJda bittadan
export const INVITE_DAYS = 7, MIN_PASS = 8;

// TTJ ichiga kirgan superadmin/admin oʻz (universitet) roli bilan ish tutadi
const roleOf = u => u?.actAs || u?.role, own = u => ['admin', 'binobon'].includes(roleOf(u));
// Doira: tarbiyachi va binobon faqat oʻz TTJsida
const inScope = (u, x) => !own(u) || (+x.ttj > 0 && +x.ttj === +u.ttj);
const same = (u, x) => !!x.uid && x.uid === u.uid;

export function canGrant(u, x) { return !!u && u.status === 'active' && (GRANTS[roleOf(u)] || []).includes(x.role) && inScope(u, x); }
// supers — faol superadminlar soni: oxirgisi bloklanmaydi va roli oʻzgartirilmaydi
export function canBlock(u, x, supers = 2) { return !!u && u.status === 'active' && !same(u, x) && (BLOCKS[roleOf(u)] || []).includes(x.role) && inScope(u, x) && !(x.role === 'super' && supers < 2); }
export function canChangeRole(u, x, to, supers = 2) { return POWER.includes(roleOf(u)) && canBlock(u, x, supers) && canGrant(u, to); }
export const grantRoles = u => { const r = GRANTS[roleOf(u)] || []; return u?.superAs ? r.filter(x => TTJ_ROLES.includes(x)) : r; };

// Taklif maydonlarini tekshirish: { ok, err, code }. ttjs — mavjud TTJ raqamlari, faculties — fakultetlar
export function checkInvite(u, d, { ttjs, faculties }) {
  const bad = (code, err) => ({ code, err }), role = String(d.role || ''), T = TTJ_ROLES.includes(role);
  const v = { name: String(d.name || '').trim().slice(0, 60), email: String(d.email || '').trim().toLowerCase(), role, ttj: T ? (own(u) || u.superAs ? +u.ttj : +d.ttj || 0) : 0, floor: role === 'leader' ? +d.floor || 0 : 0, faculty: role === 'dean' ? String(d.faculty || '') : '', title: String(d.title || '').trim().slice(0, 60) };
  if (!canGrant(u, v)) return T && (GRANTS[roleOf(u)] || []).includes(role) && !v.ttj ? bad('ttj', 'TTJni tanlang.') : bad('permission-denied', 'Bu amalga ruxsatingiz yoʻq.');
  if (v.name.length < 3) return bad('name', 'Ism-familiyani toʻliq yozing.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) return bad('email', 'Email manzili notoʻgʻri yozilgan.');
  if (T && !ttjs.includes(v.ttj)) return bad('ttj', 'TTJni tanlang.');
  if (role === 'dean' && !faculties.includes(v.faculty)) return bad('faculty', 'Fakultetni tanlang.');
  if (role === 'leader' && (!Number.isInteger(v.floor) || v.floor < 0 || v.floor > 200)) return bad('floor', 'Qavatni tanlang.');
  if (role === 'dean' && !v.title) v.title = `${v.faculty} fakulteti dekani`;
  return { ok: v };
}
export const checkPass = (a, b) => (String(a || '').length < MIN_PASS ? 'Parol kamida 8 belgidan iborat boʻlsin.' : a !== b ? 'Parollar bir xil emas.' : '');
// Bir martalik sir: havolada ochiq, bazada faqat xeshi turadi
export const newToken = () => { const b = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
// Taklif holati: ok | used | revoked | expired | bad
export const inviteState = (i, now) => (!i ? 'bad' : i.usedAt ? 'used' : i.revokedAt ? 'revoked' : i.exp <= now ? 'expired' : 'ok');
export const INVITE_ERR = { bad: 'Havola notoʻgʻri. Rahbaringizdan taklifni qayta yuborishni soʻrang.', used: 'Bu havola ishlatilgan. Email va parolingiz bilan kiring.', revoked: 'Bu taklif bekor qilingan. Eng oxirgi xatdagi havolani oching yoki rahbaringizga murojaat qiling.', expired: 'Taklif muddati (7 kun) oʻtgan. Rahbaringizdan qayta yuborishni soʻrang.' };
