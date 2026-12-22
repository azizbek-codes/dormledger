// Xodimlar kirishi serveri (Cloudflare Worker, faqat fetch ishlatadi). Hali hech qayerga joylanmagan.
// Rol, TTJ va taklifni faqat shu server yozadi: baza qoidalarida ular mijozga yopiq. Vakolat qoidasi sayt bilan bitta: public/js/data/access.js
// Muhit: PROJECT_ID, SITE_URL, TTJS ("1,2,…"), FACULTIES ("a|b"), SERVICE_ACCOUNT (maxfiy JSON), MAIL_URL, MAIL_KEY (maxfiy), MAIL_FROM, ALLOWED_ORIGINS.
// Mahalliy sinovda: EMULATOR=1, AUTH_BASE, FS_BASE, sendMail(xat) beriladi (tests/kirish.mjs). Parol, taklif siri va havola jurnalga yozilmaydi.
import { POWER, ONE_SEAT, checkInvite, canGrant, canBlock, canChangeRole, checkPass, newToken, sha, inviteState, INVITE_ERR, INVITE_DAYS } from '../public/js/data/access.js';

const DAY = 864e5;
class Err extends Error { constructor(code, msg, http = 400) { super(msg); this.code = code; this.http = http; } }
const deny = () => new Err('permission-denied', 'Bu amalga ruxsatingiz yoʻq.', 403);

// ---- Firestore REST ----
const enc = v => (v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: encO(v) } } : { stringValue: String(v) });
const encO = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const dec = v => ('integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'timestampValue' in v ? Date.parse(v.timestampValue) : 'stringValue' in v ? v.stringValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'mapValue' in v ? decO(v.mapValue.fields) : null);
const decO = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));

export function staffServer(env) {
  const P = env.PROJECT_ID, root = `projects/${P}/databases/(default)/documents`, FS = (env.FS_BASE || 'https://firestore.googleapis.com') + '/v1/', AU = (env.AUTH_BASE || 'https://identitytoolkit.googleapis.com') + `/v1/projects/${P}`;
  const now = () => (env.now ? env.now() : Date.now()), ttjs = String(env.TTJS || '1,2,3,4,5,6,7,8,9').split(',').map(Number), faculties = String(env.FACULTIES || '').split('|').filter(Boolean);
  const call = async (url, body, method = 'POST') => { const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await adminToken(env) }, body: body ? JSON.stringify(body) : undefined }), j = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, j }; };
  const get = async path => { const r = await call(FS + root + '/' + path, null, 'GET'); if (r.status === 404) return null; if (!r.ok) throw new Err('server', 'Baza javob bermadi.', 502); return { path, t: r.j.updateTime, ...decO(r.j.fields) }; };
  const find = async (coll, eq) => { const r = await call(FS + root + ':runQuery', { structuredQuery: { from: [{ collectionId: coll }], where: { compositeFilter: { op: 'AND', filters: Object.entries(eq).map(([k, v]) => ({ fieldFilter: { field: { fieldPath: k }, op: 'EQUAL', value: enc(v) } })) } } } }); if (!r.ok) throw new Err('server', 'Baza javob bermadi.', 502); return r.j.filter(x => x.document).map(x => ({ path: x.document.name.slice(root.length + 1), t: x.document.updateTime, ...decO(x.document.fields) })); };
  // Yozuvlar bitta commit ichida: yo hammasi, yo hech biri. pre: 'new' — hujjat boʻlmasligi, vaqt — oxirgi oʻqilgandan beri oʻzgarmaganligi shart
  const W = (path, data, pre, mask) => ({ update: { name: `${root}/${path}`, fields: encO(data) }, ...(mask ? { updateMask: { fieldPaths: Object.keys(data) } } : {}), ...(pre ? { currentDocument: pre === 'new' ? { exists: false } : { updateTime: pre } } : {}) });
  const commit = async writes => { const r = await call(FS + root + ':commit', { writes }); if (r.ok) return r.j.writeResults; if ([400, 409, 412].includes(r.status)) throw new Err('conflict', 'Ma’lumot hozirgina oʻzgardi. Sahifani yangilab, qayta urinib koʻring.', 409); throw new Err('server', 'Baza javob bermadi.', 502); };
  // Oʻzgarmas tarix: kim, kimga, qachon, eski va yangi qiymat. Oʻzgartirish va oʻchirish hech kimga ochiq emas (firestore.rules)
  const audit = (u, action, target, before, after) => W('audit/' + newToken().slice(0, 24), { action, target, by: u.uid, byName: u.name, byRole: u.role, ttj: +(after?.ttj ?? before?.ttj ?? 0), path: 'staff', before: before || {}, after: after || {}, at: new Date(now()) }, 'new');
  const gid = async email => 'grants/' + (await sha(email)).slice(0, 40);
  const pick = g => ({ email: g.email, role: g.role, ttj: g.ttj, floor: g.floor, faculty: g.faculty, title: g.title, status: g.status });

  async function caller(req) {
    const raw = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''); if (!raw) throw new Err('unauthenticated', 'Avval tizimga kiring.', 401);
    let p; try { p = await verify(raw, env); } catch { throw new Err('unauthenticated', 'Kirish tasdiqlanmadi. Qayta kiring.', 401); }
    const u = await get('users/' + p.sub); if (!u || u.status !== 'active' || (u.validSince || 0) > p.auth_time * 1000) throw deny();
    return { ...u, uid: p.sub, authTime: p.auth_time * 1000 };
  }
  const supers = async () => (await find('users', { role: 'super', status: 'active' })).length;
  // TTJda bitta tarbiyachi va bitta binobon: oʻrin hujjati orqali, bir vaqtda ikki soʻrov kelsa ham
  async function seat(v, email) { if (!ONE_SEAT.includes(v.role)) return []; const path = `seats/${v.role}_${v.ttj}`, s = await get(path); if (s?.email && s.email !== email) { const g = await get(await gid(s.email)); if (g && ['waiting', 'joined'].includes(g.status) && g.role === v.role && g.ttj === v.ttj) throw new Err('one-per-ttj', 'Bu TTJda bu lavozimda xodim allaqachon bor.'); } return [W(path, { email }, s ? s.t : 'new')]; }
  const authUser = async q => (await call(AU + '/accounts:lookup', q)).j.users?.[0] || null;
  const mail = async (g, token) => { const link = `${env.SITE_URL}#/taklif?t=${token}`, where = [g.title || g.role, g.ttj ? g.ttj + '-TTJ' : ''].filter(Boolean).join(', '), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const x = { to: g.email, subject: 'TTJ boshqaruvi: saytga taklif', link, html: `<p>${esc(g.name)}, sizga «${esc(where)}» vazifasi uchun kirish ochildi.</p><p><a href="${esc(link)}" style="display:inline-block;padding:10px 18px;background:#1f4fbf;color:#fff;text-decoration:none">Saytga kirish</a></p><p>Havola 7 kun amal qiladi va bir marta ishlaydi. Parolni oʻzingiz qoʻyasiz.</p>` };
    if (env.sendMail) return env.sendMail(x); if (!env.MAIL_URL) throw new Err('mail', 'Email xizmati ulanmagan.', 503);
    const r = await fetch(env.MAIL_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.MAIL_KEY }, body: JSON.stringify({ from: env.MAIL_FROM, to: x.to, subject: x.subject, html: x.html }) }); if (!r.ok) throw new Err('mail', 'Xat yuborilmadi. «Qayta yuborish»ni bosing.', 502); };
  // Yangi bir martalik havola; shu emailga oldingi ishlatilmaganlari bekor boʻladi
  async function issue(u, g, more, action, before) {
    const token = newToken(), h = await sha(token), old = (await find('invites', { email: g.email })).filter(i => !i.usedAt && !i.revokedAt), at = now();
    await commit([...more, ...old.map(i => W(i.path, { revokedAt: at }, i.t, true)), W('invites/' + h, { email: g.email, name: g.name, role: g.role, ttj: g.ttj, floor: g.floor, faculty: g.faculty, title: g.title, by: u.uid, at, exp: at + INVITE_DAYS * DAY, usedAt: 0, revokedAt: 0, claimAt: 0 }, 'new'), audit(u, action, g.email, before, pick(g))]);
    await mail(g, token); return { ok: true };
  }
  const A = {
    async invite(u, d) {
      const c = checkInvite(u, d, { ttjs, faculties }); if (c.err) throw c.code === 'permission-denied' ? deny() : new Err(c.code, c.err);
      const v = c.ok, path = await gid(v.email), g0 = await get(path); if (g0?.status === 'waiting' || await authUser({ email: [v.email] })) throw new Err('grant-exists', 'Bu emailga allaqachon kirish berilgan.');
      const g = { ...v, by: u.uid, byName: u.name, byRole: u.role, at: now(), status: 'waiting', uid: '' };
      return issue(u, g, [W(path, g, g0 ? g0.t : 'new'), ...await seat(v, v.email)], 'Taklif yuborildi', g0 && pick(g0));
    },
    async resend(u, { email }) { const g = await get(await gid(email)); if (!g || g.status !== 'waiting' || !canGrant(u, g)) throw deny(); return issue(u, g, [], 'Taklif qayta yuborildi', pick(g)); },
    async cancel(u, { email }) {
      const g = await get(await gid(email)); if (!g || g.status !== 'waiting' || !canGrant(u, g)) throw deny(); const at = now(), old = (await find('invites', { email })).filter(i => !i.usedAt && !i.revokedAt);
      await commit([W(g.path, { status: 'cancelled', revokedAt: at }, g.t, true), ...old.map(i => W(i.path, { revokedAt: at }, i.t, true)), audit(u, 'Taklif bekor qilindi', email, pick(g), { ...pick(g), status: 'cancelled' })]); return { ok: true };
    },
    async block(u, { email, on = true }) {
      const g = await get(await gid(email)), x = g?.uid && await get('users/' + g.uid); if (!x || !canBlock(u, { uid: g.uid, role: x.role, ttj: x.ttj }, await supers())) throw deny(); const at = now(), st = on ? 'blocked' : 'active';
      // supers hujjati: ikki superadmin bir vaqtda bir-birini bloklab, ikkalasi ham oʻchib qolmasin
      const lock = x.role === 'super' ? await get('seats/supers') : null;
      await commit([W('users/' + g.uid, { status: st, validSince: at }, x.t, true), W(g.path, { status: on ? 'revoked' : 'joined' }, g.t, true), ...(x.role === 'super' ? [W('seats/supers', { at }, lock ? lock.t : 'new')] : []), ...(on ? [] : await seat(x, email)), audit(u, on ? 'Hisob bloklandi' : 'Hisob qayta ochildi', email, { ...pick(g), status: x.status }, { ...pick(g), status: st })]);
      await call(AU + '/accounts:update', { localId: g.uid, disableUser: !!on, validSince: String(Math.floor(at / 1000)) }); return { ok: true };
    },
    async role(u, d) {
      const g = await get(await gid(d.email)), x = g?.uid && g.status === 'joined' && await get('users/' + g.uid); if (!x) throw deny();
      const c = checkInvite(u, { ...d, name: g.name }, { ttjs, faculties }); if (c.err) throw c.code === 'permission-denied' ? deny() : new Err(c.code, c.err); const v = c.ok;
      if (!canChangeRole(u, { uid: g.uid, role: x.role, ttj: x.ttj }, v, await supers())) throw deny(); const f = { role: v.role, ttj: v.ttj, floor: v.floor, faculty: v.faculty, title: v.title };
      await commit([W('users/' + g.uid, f, x.t, true), W(g.path, f, g.t, true), ...await seat(v, d.email), audit(u, 'Rol oʻzgartirildi', d.email, pick(g), { ...pick(g), ...f })]); return { ok: true };
    },
    async 'replace-email'(u, { email, next }) {
      const g = await get(await gid(email)); if (!g || !['waiting', 'joined'].includes(g.status)) throw deny(); const v = { name: g.name, email: next, role: g.role, ttj: g.ttj, floor: g.floor, faculty: g.faculty, title: g.title };
      const c = checkInvite(u, v, { ttjs, faculties }); if (c.err) throw c.code === 'permission-denied' ? deny() : new Err(c.code, c.err); if (await authUser({ email: [c.ok.email] })) throw new Err('grant-exists', 'Bu emailga allaqachon kirish berilgan.');
      await (g.status === 'joined' ? A.block(u, { email, on: true }) : A.cancel(u, { email })); return A.invite(u, v);
    },
    // Talabaga sardorlik vazifasi: hisobi va talabaligi oʻzgarmaydi
    async duty(u, { uid, floor }) { const x = await get('users/' + uid); if (!x || x.role !== 'student' || x.status !== 'active' || !canGrant(u, { role: 'leader', ttj: x.ttj }) || (floor != null && (!Number.isInteger(floor) || floor < 0))) throw deny(); const d = floor == null ? null : { role: 'leader', floor, by: u.uid, at: now() }; await commit([W('users/' + uid, { duty: d }, x.t, true), audit(u, d ? 'Talabaga vazifa berildi' : 'Vazifa bekor qilindi', uid, { ttj: x.ttj, duty: x.duty || null }, { ttj: x.ttj, duty: d })]); return { ok: true }; },
    // Platforma rejimi. Toʻxtatish, yopish va yopilganini ochishda oxirgi 5 daqiqada parol qayta kiritilgan boʻlishi shart
    async system(u, { mode, reason = '' }) {
      const s = await get('config/system'), was = s?.mode || 'normal'; if (!['normal', 'maintenance', 'shutdown', 'closed'].includes(mode) || !POWER.includes(u.role) || ((mode === 'closed' || was === 'closed') && u.role !== 'super')) throw deny();
      if ((['shutdown', 'closed'].includes(mode) || was === 'closed') && u.authTime < now() - 3e5) throw new Err('reauth', 'Parolingizni qayta kiriting.', 401);
      const x = { mode, reason: String(reason).slice(0, 300), by: u.uid, byName: u.name, at: new Date(now()) }; await commit([W('config/system', x, s ? s.t : 'new'), audit(u, 'Platforma rejimi', 'config/system', { mode: was }, { mode, reason: x.reason })]); return { ok: true };
    },
  };
  // Kirmagan odam uchun: faqat xatdagi sir bilan
  const open = {
    async 'invite-info'({ token }) { const i = await get('invites/' + await sha(token)), s = inviteState(i, now()); return s === 'ok' ? { ok: true, name: i.name, email: i.email, role: i.role, ttj: i.ttj, floor: i.floor, faculty: i.faculty, title: i.title, exp: i.exp } : { ok: false, state: s, err: INVITE_ERR[s] }; },
    async 'invite-accept'({ token, pass, pass2 }) {
      const er = checkPass(pass, pass2); if (er) throw new Err('pass', er); const h = 'invites/' + await sha(token), i = await get(h), s = inviteState(i, now()); if (s !== 'ok') throw new Err('invite-' + s, INVITE_ERR[s]);
      if (i.claimAt > now() - 12e4) throw new Err('invite-used', INVITE_ERR.used, 409);
      let t; try { t = (await commit([W(h, { claimAt: now() }, i.t, true)]))[0].updateTime; } catch { throw new Err('invite-used', INVITE_ERR.used, 409); } // ikkinchi urinish shu yerda toʻxtaydi
      const free = () => commit([W(h, { claimAt: 0 }, t, true)]).catch(() => {}), uid = newToken().replace(/[-_]/g, '').slice(0, 24), g = await get(await gid(i.email));
      if (!g || g.status !== 'waiting') { await free(); throw new Err('invite-revoked', INVITE_ERR.revoked); }
      const a = await call(AU + '/accounts', { localId: uid, email: i.email, password: pass, emailVerified: true, displayName: i.name }); if (!a.ok) { await free(); throw new Err('auth', /EMAIL_EXISTS/.test(a.j.error?.message) ? 'Bu email bilan hisob allaqachon bor.' : 'Hisob ochilmadi. Birozdan keyin qayta urinib koʻring.'); }
      const at = now(), x = { name: i.name, email: i.email, role: i.role, status: 'active', ttj: i.ttj, floor: i.floor, faculty: i.faculty, title: i.title, grantedBy: i.by, createdAt: at, validSince: 0 };
      try { await commit([W('users/' + uid, x, 'new'), W(h, { usedAt: at, uid }, t, true), W(g.path, { status: 'joined', uid, joinedAt: at }, g.t, true), audit({ uid, name: i.name, role: i.role }, 'Taklif qabul qilindi', i.email, pick(g), { ...pick(g), status: 'joined' })]); }
      catch (e) { await call(AU + '/accounts:delete', { localId: uid }); await free(); throw e; }
      return { ok: true, email: i.email };
    },
  };
  // Birinchi superadmin: Console’da oldindan yozilgan setup/owner {uid, email, expiresAt, used:false} hujjati, tasdiqlangan email va aynan shu UID. Bir marta.
  async function owner(req) {
    const raw = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''); let p; try { p = await verify(raw, env); } catch { throw new Err('unauthenticated', 'Avval tizimga kiring.', 401); }
    const o = await get('setup/owner'), a = await authUser({ localId: [p.sub] }), em = String(a?.email || '').toLowerCase();
    if (!o || o.used || !(o.expiresAt > now()) || o.uid !== p.sub || String(o.email).toLowerCase() !== em || !p.email_verified || !a?.emailVerified || a.disabled || await supers()) throw deny();
    const at = now(), x = { name: a.displayName || 'Superadmin', email: em, role: 'super', status: 'active', ttj: 0, floor: 0, faculty: '', title: '', grantedBy: 'console', createdAt: at, validSince: 0 }, g = { name: x.name, email: em, role: 'super', ttj: 0, floor: 0, faculty: '', title: '', by: 'console', byName: 'Console', byRole: '', at, status: 'joined', uid: p.sub, joinedAt: at };
    await commit([W('setup/owner', { used: true, usedAt: at }, o.t, true), W('users/' + p.sub, x, 'new'), W(await gid(em), g, 'new'), audit({ uid: p.sub, name: x.name, role: 'super' }, 'Birinchi superadmin faollashtirildi', em, null, pick(g))]); return { ok: true };
  }
  return {
    async fetch(req) {
      const origin = req.headers.get('Origin') || '', allow = String(env.ALLOWED_ORIGINS || '').split(',').includes(origin), H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin', ...(allow ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST' } : {}) };
      const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H }); if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H }); if (req.method !== 'POST') return out({ code: 'method' }, 405); if (origin && !allow) return out({ code: 'origin' }, 403);
      const name = new URL(req.url).pathname.split('/').pop();
      try { const d = await req.json().catch(() => ({})); if (name === 'owner-activate') return out(await owner(req)); if (Object.hasOwn(open, name)) return out(await open[name](d)); if (!Object.hasOwn(A, name)) return out({ code: 'not-found' }, 404); return out(await A[name](await caller(req), d)); }
      catch (e) { return e instanceof Err ? out({ code: e.code, err: e.message }, e.http) : out({ code: 'server', err: 'Server xatosi. Qayta urinib koʻring.' }, 500); }
    },
  };
}
export default { fetch: (req, env) => staffServer(env).fetch(req) };

// ---- Kalitlar: Firebase ID token tekshiruvi va xizmat akkaunti tokeni ----
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0)), json = s => JSON.parse(new TextDecoder().decode(b64(s)));
let KEYS = null, KEYS_AT = 0, TOK = null, TOK_EXP = 0;
async function verify(token, env) {
  const [h, p, s] = token.split('.'), head = json(h), pay = json(p), t = Math.floor(Date.now() / 1000);
  if (pay.aud !== env.PROJECT_ID || pay.iss !== 'https://securetoken.google.com/' + env.PROJECT_ID || !(pay.exp > t) || !pay.sub) throw new Error('token');
  if (env.EMULATOR) return pay; // emulyator tokeni imzosiz; ishlab turgan serverda bu bayroq qoʻyilmaydi
  if (head.alg !== 'RS256' || !s) throw new Error('alg');
  if (!KEYS || Date.now() - KEYS_AT > 36e5) { KEYS = (await (await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')).json()).keys; KEYS_AT = Date.now(); }
  const k = KEYS.find(x => x.kid === head.kid); if (!k) throw new Error('kid'); const key = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(h + '.' + p))) throw new Error('sig'); return pay;
}
async function adminToken(env) {
  if (env.EMULATOR) return 'owner'; if (TOK && TOK_EXP > Date.now() + 6e4) return TOK;
  const a = JSON.parse(env.SERVICE_ACCOUNT), t = Math.floor(Date.now() / 1000), u = o => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), body = `${u({ alg: 'RS256', typ: 'JWT' })}.${u({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit', aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 })}`;
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(a.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']), sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const r = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${body}.${sig}` })).json(); if (!r.access_token) throw new Error('admin'); TOK = r.access_token; TOK_EXP = Date.now() + r.expires_in * 1000; return TOK;
}
