// Firebase backend: Auth (email + parol) va Firestore. Bepul Spark tarifida ishlaydi:
// Storage va Cloud Functions ishlatilmaydi. Rasmlar siqilib Firestore hujjatida saqlanadi.
// Himoya firestore.rules faylida; bu fayl faqat toʻgʻri soʻrov yuboradi.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, EmailAuthProvider, reauthenticateWithCredential } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  initializeFirestore, doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, orderBy, limit,
  onSnapshot, runTransaction, writeBatch, serverTimestamp, Timestamp, deleteField, deleteDoc, getCountFromServer,
  persistentLocalCache, persistentMultipleTabManager, terminate, clearIndexedDbPersistence,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { NOW, buildRequest, createdNotifs, act as doAct, syncStaff, sameStaff } from './logic.js';
import { CATS, DAY, defaultCats, catsDoc, ATT_DEFAULT, setCats } from './model.js';
import { hashCode, normCode, DEFAULT_PUBLIC } from './api.js';
import { UzError } from '../core/ui.js';
import T from '../i18n/uz.js';

// Timestamp → millisekund (UI hamma joyda raqam bilan ishlaydi)
function norm(snap) {
  const d = snap.data({ serverTimestamps: 'estimate' });
  for (const k in d) if (d[k] instanceof Timestamp) d[k] = d[k].toMillis();
  return { id: snap.id, ...d };
}
const stamp = o => { const r = {}; for (const k in o) if (o[k] !== undefined) r[k] = o[k] === NOW ? serverTimestamp() : o[k]; return r; };

let clockSkew = 0;
async function syncClock() {
  try {
    const t0 = Date.now(), r = await fetch('/?t=' + t0, { method: 'HEAD', cache: 'no-store' }), t1 = Date.now();
    const srv = Date.parse(r.headers.get('date'));
    if (srv) clockSkew = srv + 500 - (t0 + t1) / 2;
  } catch { /* soat farqi 0 qoladi */ }
}
const safeJson = s => { try { return JSON.parse(s || '{}'); } catch { return {}; } };

export function createFire(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  auth.languageCode = 'uz';
  // Oflayn ishlash: faqat QAVAT SARDORI qurilmasida (davomat uchun). Qurilmada saqlanadigan kesh sardor koʻra oladigan ma’lumotdan
  // (talabalar roʻyxati, davomat, murojaat) iborat: toʻlov, maxfiy murojaat va moliyaviy ma’lumot sardorga umuman yuklanmaydi.
  // Boshqa rollarda faqat xotira keshi ishlatiladi (maxfiy ma’lumot diskka yozilmaydi). Hisobdan chiqilganda kesh tozalanadi.
  let db;
  const persist = localStorage.getItem('sd_persist') === '1';
  try { db = initializeFirestore(app, persist ? { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) } : { ignoreUndefinedProperties: true }); }
  catch { db = initializeFirestore(app, { ignoreUndefinedProperties: true }); }
  let me = null, staffCache = null;

  const ref = (...p) => doc(db, ...p);
  const col = (...p) => collection(db, ...p);
  const live = (q, cb, err, many = true) => onSnapshot(q,
    s => cb(many ? s.docs.map(norm) : (s.exists() ? norm(s) : null)),
    e => { console.error(e); err?.(e); });

  async function staff() {
    if (!staffCache) { const s = await getDoc(ref('config', 'staff')); staffCache = s.exists() ? s.data() : { routing: {}, leaders: {}, admins: [], names: {} }; }
    return staffCache;
  }
  function notifyBatch(batch, list, rid) {
    for (const n of list) batch.set(doc(col('users', n.to, 'notifs')), { from: me.uid, fromName: me.name, text: n.text.slice(0, 300), rid, at: serverTimestamp(), read: false });
  }
  async function putPhotos(rid, photos, prefix, start = 0) {
    for (let i = 0; i < photos.length; i++) {
      await setDoc(ref('requests', rid, 'photos', prefix + (start + i + 1)), { data: photos[i], kind: prefix === 'p' ? 'problem' : 'result', by: me.uid, at: serverTimestamp() });
    }
  }

  const api = {
    mode: 'live',

    // ---- Kirish ----
    onAuth(cb) {
      let unProfile = null;
      return onAuthStateChanged(auth, user => {
        unProfile?.(); unProfile = null; staffCache = null;
        if (!user) { me = null; return cb(null); }
        unProfile = onSnapshot(ref('users', user.uid), s => {
          me = s.exists() ? norm(s) : { uid: user.uid, email: user.email, noProfile: true };
          me.uid = user.uid;
          if (me.role === 'leader' && me.status === 'active' && !persist && !sessionStorage.getItem('sd_persist_try')) { sessionStorage.setItem('sd_persist_try', '1'); localStorage.setItem('sd_persist', '1'); location.reload(); return; }
          cb({ ...me });
        }, e => { console.error(e); cb({ uid: user.uid, email: user.email, noProfile: true }); });
      });
    },
    signIn: (email, pass) => signInWithEmailAndPassword(auth, email.trim(), pass),
    resetPassword: email => sendPasswordResetEmail(auth, email.trim()),
    async signOut() {
      await signOut(auth);
      // Qurilmadagi keshni tozalash (umumiy kompyuterda boshqa odam koʻrmasin)
      localStorage.removeItem('sd_persist'); sessionStorage.removeItem('sd_persist_try');
      try { await terminate(db); await clearIndexedDbPersistence(db); } catch (e) { console.warn('kesh', e); }
      try { for (const k of await caches.keys()) if (k.startsWith('sd-data')) await caches.delete(k); } catch { }
      for (const k of Object.keys(localStorage)) if (/^sd_(att_draft|agent_hist|ai_cool|late)/.test(k)) localStorage.removeItem(k);
      location.reload();
    },

    async register({ name, email, pass, floor, room, code }) {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      const uid = cred.user.uid;
      const base = { name: name.trim(), email: cred.user.email, floor: +floor || 0, room: room || '', createdAt: serverTimestamp(), lastRequestAt: serverTimestamp() };
      try {
        if (!normCode(code)) { await setDoc(ref('users', uid), { ...base, role: 'student', status: 'pending' }); return; }
        const h = await hashCode(code);
        const ivRef = ref('invites', h);
        const iv = await getDoc(ivRef);
        const batch = writeBatch(db);
        if (iv.exists()) {
          const d = iv.data();
          if (d.usedBy || d.revoked || d.expiresAt.toMillis() < Date.now()) throw new UzError(T.errors['bad-invite'], 'bad-invite');
          batch.set(ref('users', uid), { ...base, role: d.role, status: 'active', floor: d.floor, room: '', inviteId: h });
          batch.update(ivRef, { usedBy: uid, usedAt: serverTimestamp() });
          await batch.commit();
        } else {
          // Birinchi tarbiyachi: sozlash kodi (xeshi faqat firestore.rules ichida, bir marta ishlaydi)
          batch.set(ref('users', uid), { ...base, role: 'admin', status: 'active', floor: 0, room: '', inviteId: h });
          batch.set(ref('config', 'bootstrap'), { by: uid, at: serverTimestamp() });
          await batch.commit();
        }
      } catch (e) {
        await cred.user.delete().catch(() => {});
        if (e.code === 'permission-denied') throw new UzError(T.errors['bad-invite'], 'bad-invite');
        throw e;
      }
    },
    async updateMe(p) {
      const ok = ['name', 'phone', 'patronymic', 'photo', 'title', 'telegram', 'hours', 'reception', 'extra'];
      const patch = {};
      for (const k of Object.keys(p)) if (ok.includes(k)) patch[k] = typeof p[k] === 'string' ? p[k].trim() : p[k];
      await updateDoc(ref('users', me.uid), patch);
    },

    // ---- Sozlamalar ----
    watchPublic(cb) { return live(ref('config', 'public'), d => cb({ ...DEFAULT_PUBLIC, ...(d || {}) }), () => cb({ ...DEFAULT_PUBLIC }), false); },
    async savePublic(p) {
      await setDoc(ref('config', 'public'), p, { merge: true });
      await api.audit('Sozlamalar oʻzgartirildi', Object.keys(p).join(', '));
    },
    getStaff: staff,
    watchStaff(cb) { return live(ref('config', 'staff'), d => { staffCache = d; cb(d || {}); }, null, false); },
    async saveStaff(s, note) {
      const { id, ...clean } = s;
      await setDoc(ref('config', 'staff'), clean);
      staffCache = clean;
      await api.audit('Yoʻnaltirish oʻzgartirildi', note || '');
    },
    // Tarbiyachi kirganda: sozlamalar boʻlmasa yaratadi, xodimlar xaritasini tekshiradi.
    async adminHeal() {
      const pub = await getDoc(ref('config', 'public'));
      if (!pub.exists()) await setDoc(ref('config', 'public'), DEFAULT_PUBLIC);
      if (!(await getDoc(ref('config', 'cats'))).exists()) await setDoc(ref('config', 'cats'), catsDoc(defaultCats()));
      if (!(await getDoc(ref('config', 'attendance'))).exists()) await setDoc(ref('config', 'attendance'), ATT_DEFAULT);
      const st = await getDoc(ref('config', 'staff'));
      const cur = st.exists() ? st.data() : { routing: {}, leaders: {}, admins: [], names: {} };
      const us = await getDocs(query(col('users'), where('role', 'in', ['admin', 'leader', 'tech', 'cleaner', 'ombud'])));
      const { staff: next, fresh } = syncStaff(cur, us.docs.map(s => ({ ...norm(s), uid: s.id })));
      if (!st.exists() || !sameStaff(next, cur)) { await setDoc(ref('config', 'staff'), next); staffCache = next; }
      for (const id of fresh) await updateDoc(ref('users', id), { routeApplied: true });
    },

    // ---- Murojaatlar ----
    async createRequest(form, photos = []) {
      if (Date.now() - (me.lastRequestAt || 0) < 60e3) throw new UzError(T.errors['too-fast'], 'too-fast');
      const st = await staff();
      const req = buildRequest({ ...form, photoCount: photos.length }, me, st, st.names);
      let id;
      try {
        await runTransaction(db, async tx => {
          const cRef = ref('counters', 'requests');
          const c = await tx.get(cRef);
          const n = (c.exists() ? c.data().n : 0) + 1;
          id = String(n);
          tx.set(cRef, { n });
          tx.set(ref('requests', id), stamp({ ...req, no: n }));
          tx.update(ref('users', me.uid), { lastRequestAt: serverTimestamp() });
          tx.set(doc(col('requests', id, 'events')), stamp({ type: 'created', by: me.uid, byName: me.name, byRole: me.role, at: NOW, text: '' }));
        });
      } catch (e) {
        if (e.code === 'permission-denied') { staffCache = null; }
        throw e;
      }
      try { await putPhotos(id, photos, 'p'); }
      catch (e) { console.error(e); throw new UzError('Murojaat yuborildi, lekin rasm yuklanmadi. Murojaat sahifasida izoh bilan yozib qoʻying.', 'photo'); }
      const batch = writeBatch(db);
      notifyBatch(batch, createdNotifs({ ...req, no: +id }, st), id);
      await batch.commit().catch(console.error);
      return id;
    },
    watchRequests({ scope, max = 30 }, cb, err) {
      const base = col('requests'), ord = [orderBy('createdAt', 'desc'), limit(max)];
      let q;
      if (scope === 'mine') q = query(base, where('authorUid', '==', me.uid), ...ord);
      else if (scope === 'assigned') q = query(base, where('assignees', 'array-contains', me.uid), ...ord);
      else if (scope === 'floor') q = me.floor ? query(base, where('sensitive', '==', false), where('floor', '==', me.floor), ...ord) : query(base, where('sensitive', '==', false), ...ord);
      else q = query(base, ...ord);
      return live(q, cb, err);
    },
    watchRequest(id, cb, err) { return live(ref('requests', id), cb, err, false); },
    watchEvents(id, cb, err) { return live(query(col('requests', id, 'events'), orderBy('at')), cb, err); },
    async getPhotos(id) { return (await getDocs(col('requests', id, 'photos'))).docs.map(norm); },
    async act(req, action, p = {}, photos = []) {
      if (photos.length) {
        const prev = req.resultPhotoCount || 0;
        await putPhotos(req.id, photos, 'r', prev);
        p.resultPhotoCount = prev + photos.length;
      }
      const { patch, event, notify } = doAct(req, action, p, me, await staff());
      const batch = writeBatch(db);
      if (patch) batch.update(ref('requests', req.id), stamp(patch));
      batch.set(doc(col('requests', req.id, 'events')), stamp(event));
      notifyBatch(batch, notify, req.id);
      if (me.role === 'admin' && ['assign', 'reject', 'setStatus', 'setUrgency'].includes(action)) {
        batch.set(doc(col('audit')), { action: T.events[action], details: 'SD-' + String(req.no).padStart(6, '0'), by: me.uid, byName: me.name, at: serverTimestamp() });
      }
      await batch.commit();
    },

    // ---- Foydalanuvchilar ----
    watchUsers(f = {}, cb, err) {
      const w = f.status ? [where('status', '==', f.status)] : [];
      let q;
      if (me.role === 'admin') q = query(col('users'), ...w);
      else q = me.floor ? query(col('users'), where('role', '==', 'student'), where('floor', '==', me.floor), ...w) : query(col('users'), where('role', '==', 'student'), ...w);
      return live(q, list => cb(list.map(u => ({ ...u, uid: u.id }))), err);
    },
    async setUser(uid, patch) {
      await updateDoc(ref('users', uid), patch);
      if (me.role === 'admin') {
        await api.audit('Foydalanuvchi oʻzgartirildi', `${uid}: ${Object.keys(patch).join(', ')}`);
        if ('role' in patch || 'status' in patch || 'floor' in patch) await api.adminHeal();
      }
    },

    // ---- Taklif kodlari (kod oʻzi saqlanmaydi, faqat SHA-256 xeshi) ----
    async createInvite({ role, floor = 0, note = '', days = 7, code }) {
      const h = await hashCode(code);
      await setDoc(ref('invites', h), { role, floor: +floor, note: note.slice(0, 80), by: me.uid, byName: me.name, at: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + days * DAY), revoked: false });
      await api.audit('Taklif kodi yaratildi', `${T.roles[role]}${note ? ' — ' + note : ''}`);
    },
    watchInvites(cb, err) { return live(query(col('invites'), orderBy('at', 'desc'), limit(50)), cb, err); },
    async revokeInvite(id) { await updateDoc(ref('invites', id), { revoked: true }); await api.audit('Taklif kodi bekor qilindi', id.slice(0, 8)); },

    // ---- Bildirishnomalar ----
    watchNotifs(cb, err) { return live(query(col('users', me.uid, 'notifs'), orderBy('at', 'desc'), limit(40)), cb, err); },
    async markRead(ids) {
      const b = writeBatch(db);
      for (const id of ids) b.update(ref('users', me.uid, 'notifs', id), { read: true });
      await b.commit();
    },
    async audit(action, details = '') {
      await setDoc(doc(col('audit')), { action, details: String(details).slice(0, 300), by: me.uid, byName: me.name, at: serverTimestamp() });
    },
    watchAudit(cb, err) { return live(query(col('audit'), orderBy('at', 'desc'), limit(100)), cb, err); },
    // ---- Kategoriyalar ----
    watchCats(cb) { return live(ref('config', 'cats'), d => cb(d?.list || defaultCats()), () => cb(defaultCats()), false); },
    async saveCats(list, note) { await setDoc(ref('config', 'cats'), catsDoc(list)); await api.audit('Kategoriyalar oʻzgartirildi', note || ''); },

    // ---- Bogʻlanish ----
    watchDirectory(cb, err) { return live(ref('config', 'directory'), d => cb(d?.list || []), err, false); },
    async saveDirectory(list, note) { await setDoc(ref('config', 'directory'), { list }); await api.audit('Bogʻlanish roʻyxati oʻzgartirildi', note || ''); },

    // ---- Davomat vaqtlari ----
    watchAttCfg(cb) { return live(ref('config', 'attendance'), d => cb({ ...ATT_DEFAULT, ...(d || {}) }), () => cb({ ...ATT_DEFAULT }), false); },
    async saveAttCfg(c) { await setDoc(ref('config', 'attendance'), c); await api.audit('Davomat vaqtlari oʻzgartirildi', ''); },
    // ---- Tarbiyachi yordamchisi: AI server manzili (maxfiy emas; kalit serverda) ----
    watchAiCfg(cb) { return live(ref('config', 'ai'), d => cb({ url: '', ...(d || {}) }), () => cb({ url: '' }), false); },
    async saveAiCfg(c) { await setDoc(ref('config', 'ai'), { url: String(c.url || '').trim() }); await api.audit('Yordamchi sozlamasi oʻzgartirildi', c.url ? 'AI ulangan' : 'AI oʻchirilgan'); },
    async getIdToken() { return auth.currentUser.getIdToken(); },

    // ---- Tizim rejimi ----
    watchSystem(cb) { return live(ref('config', 'system'), d => cb(d || { mode: 'normal' }), () => cb({ mode: 'normal' }), false); },
    async setSystem(mode, reason = '', pass) {
      if (mode === 'closed') await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pass));
      await setDoc(ref('config', 'system'), { mode, reason: reason.slice(0, 300), by: me.uid, byName: me.name, at: serverTimestamp() });
      await api.audit({ normal: 'Tizim qayta ochildi', maintenance: 'Texnik xizmat rejimi yoqildi', shutdown: 'Favqulodda toʻxtatish', closed: 'Platforma butunlay yopildi' }[mode], reason);
    },
    // Server vaqti: hosting javobidagi Date sarlavhasidan (telefon soati notoʻgʻri boʻlsa ham). Cheklovlarni baribir server tekshiradi.
    now: () => Date.now() + clockSkew,

    // ---- Yashovchilar ----
    watchResidents({ floor, status = 'active' } = {}, cb, err) {
      const w = [];
      if (me.role === 'student') w.push(where('uid', '==', me.uid));
      else if (me.role === 'leader' && me.floor) w.push(where('floor', '==', me.floor));
      else if (floor) w.push(where('floor', '==', floor));
      if (status) w.push(where('status', '==', status));
      return live(query(col('residents'), ...w), list => cb(list.sort((a, b) => a.room.localeCompare(b.room) || a.name.localeCompare(b.name))), err);
    },
    async addResident(d) {
      const r = doc(col('residents'));
      const b = writeBatch(db);
      b.set(r, { name: d.name.trim(), patronymic: (d.patronymic || '').trim(), phone: (d.phone || '').trim(), floor: d.floor, room: d.room, uid: d.uid || null,
        status: 'active', addedBy: me.uid, addedByName: me.name, addedAt: serverTimestamp(), updatedAt: serverTimestamp() });
      await b.commit();
      return r.id; // talaba hisobiga bogʻlash setUser(residentId) orqali
    },
    async updateResident(id, patch, reason = '') {
      const b = writeBatch(db);
      b.update(ref('residents', id), { ...patch, updatedAt: serverTimestamp() });
      await b.commit();
      if (me.role === 'admin') await api.audit('Talaba yozuvi oʻzgartirildi', `${id}: ${Object.keys(patch).join(', ')}${reason ? ' — ' + reason : ''}`);
    },

    // ---- Davomat: har qavatga kuniga bitta hujjat (attendance/{sana}_{qavat}) ----
    watchAtt(date, floor, cb, err) {
      const w = [where('date', '==', date)];
      if (me.role === 'leader' && me.floor) w.push(where('floor', '==', me.floor));
      else if (floor) w.push(where('floor', '==', floor));
      return live(query(col('attendance'), ...w), cb, err);
    },
    async attRange(from, to, floor) {
      const w = [where('date', '>=', from), where('date', '<=', to)];
      if (me.role === 'leader' && me.floor) w.unshift(where('floor', '==', me.floor));
      else if (floor) w.unshift(where('floor', '==', floor));
      return (await getDocs(query(col('attendance'), ...w))).docs.map(norm);
    },
    async saveAtt(date, floor, { marks = {}, notes = {}, roster = {}, submit, approve, reason = '' }) {
      const id = `${date}_${floor}`, dRef = ref('attendance', id);
      await runTransaction(db, async tx => {
        const cur = await tx.get(dRef);
        const o = cur.exists() ? cur.data() : null;
        const all = { ...(o?.marks || {}) }, changes = {};
        for (const [rid, v] of Object.entries(marks)) {
          const before = all[rid] || null;
          if (before !== v) changes[rid] = [before, v];
          if (v === null) delete all[rid]; else all[rid] = v;
        }
        const vals = Object.values(all);
        const top = { updatedAt: serverTimestamp(), updatedBy: me.uid, updatedByName: me.name, lastReason: reason.slice(0, 300),
          total: Object.keys({ ...(o?.roster || {}), ...roster }).length,
          present: vals.filter(v => v === 'p').length, absent: vals.filter(v => v === 'a').length, excused: vals.filter(v => v === 'e').length };
        if (submit && !o?.submittedAt) Object.assign(top, { submittedAt: serverTimestamp(), submittedBy: me.uid, submittedByName: me.name, status: o?.status === 'approved' ? 'approved' : 'submitted' });
        if (me.role === 'leader' && !me.floor && !o?.headAt) top.headAt = serverTimestamp();
        if (approve) Object.assign(top, { status: 'approved', approvedAt: serverTimestamp(), approvedBy: me.uid, approvedByName: me.name });
        if (!o) {
          // Yangi hujjat: belgilar oddiy obyekt sifatida
          const [y, m, dd] = date.split('-').map(Number);
          const clean = o2 => Object.fromEntries(Object.entries(o2).filter(([, v]) => v));
          tx.set(dRef, { date, floor, d0: Timestamp.fromMillis(Date.UTC(y, m - 1, dd)), status: 'draft', createdAt: serverTimestamp(),
            marks: clean(marks), notes: clean(Object.fromEntries(Object.entries(notes).map(([k, t]) => [k, (t || '').slice(0, 200)]))), roster, ...top });
        } else {
          // Mavjud hujjat: faqat oʻzgargan kalitlar (bir vaqtda ikki kishi yozsa ham bir-birini oʻchirmaydi)
          const p = { ...top };
          for (const [rid, v] of Object.entries(marks)) p['marks.' + rid] = v === null ? deleteField() : v;
          for (const [rid, t] of Object.entries(notes)) p['notes.' + rid] = t ? t.slice(0, 200) : deleteField();
          for (const [rid, x] of Object.entries(roster)) p['roster.' + rid] = x;
          tx.update(dRef, p);
        }
        tx.set(doc(col('attendance', id, 'log')), { by: me.uid, byName: me.name, role: me.role, at: serverTimestamp(), changes: JSON.stringify(changes).slice(0, 20000), reason: reason.slice(0, 300), submit: !!submit, approve: !!approve });
        // Talaba oʻz davomatini koʻrishi uchun oylik nusxa (faqat oʻzgarganlar)
        for (const [rid, [, v]] of Object.entries(changes)) {
          tx.set(ref('attMonth', `${rid}_${date.slice(0, 7)}`), { rid, src: id, day: date.slice(8), days: { [date.slice(8)]: v || 'u' } }, { merge: true });
        }
      });
      const st = await staff();
      const b = writeBatch(db);
      if (submit) notifyBatch(b, (st.leaders?.['0'] || []).filter(x => x !== me.uid).map(to => ({ to, text: `${floor}-qavat davomati yuborildi (${date})` })), '');
      if (approve) notifyBatch(b, (st.admins || []).map(to => ({ to, text: `${floor}-qavat davomati tasdiqlandi (${date})` })), '');
      await b.commit().catch(console.error);
    },
    watchAttLog(id, cb, err) { return live(query(col('attendance', id, 'log'), orderBy('at', 'desc'), limit(50)), l => cb(l.map(x => ({ ...x, changes: safeJson(x.changes) }))), err); },
    async myAtt(month) {
      const rid = me.residentId; if (!rid) return { rid: null, days: {} };
      const s = await getDoc(ref('attMonth', `${rid}_${month}`));
      const days = {};
      for (const [d, v] of Object.entries(s.exists() ? s.data().days || {} : {})) days[d] = { s: v, ok: null };
      return { rid, days };
    },
    async residentAtt(rid, from, to) {
      const list = await api.attRange(from, to);
      return list.filter(d => d.roster?.[rid]).map(d => ({ date: d.date, s: d.marks?.[rid] || 'u', ok: d.status === 'approved', note: d.notes?.[rid] || '', room: d.roster[rid].r }));
    },
    normCode,

    // ---- Umumiy ma’lumot qatlami (yangi boʻlimlar uchun). Himoya firestore.rules da. ----
    gwatch(path, wh = [], cb, err, opt = {}) { return live(gq(path, wh, opt), cb, err); },
    gdoc(path, id, cb, err) { return live(ref(path, id), cb, err, false); },
    async gget(path, id) { const s = await getDoc(ref(path, id)); return s.exists() ? norm(s) : null; },
    async glist(path, wh = [], opt = {}) { return (await getDocs(gq(path, wh, opt))).docs.map(norm); },
    async gadd(path, data) { const r = doc(col(path)); await setDoc(r, conv(data)); return r.id; },
    async gset(path, id, data, merge = false) { await setDoc(ref(path, id), conv(data), { merge }); },
    async gupdate(path, id, patch) { await updateDoc(ref(path, id), conv(patch)); },
    async gdel(path, id) { await deleteDoc(ref(path, id)); },
    async gbatch(ops) {
      const b = writeBatch(db), ids = [];
      for (const o of ops) {
        const r = o.id ? ref(o.path, o.id) : doc(col(o.path)); ids.push(r.id);
        if (o.op === 'delete') b.delete(r); else if (o.op === 'update') b.update(r, conv(o.data)); else b.set(r, conv(o.data), { merge: !!o.merge });
      }
      await b.commit(); return ids;
    },
    async gcount(path, wh = []) { return (await getCountFromServer(gq(path, wh, {}))).data().count; },
    // Bildirishnoma: [{to, text, cat, link, imp, key}]. key boʻlsa — bir hodisa uchun bitta xabar (takror yuborilmaydi).
    async notify(list) {
      const plain = list.filter(n => !n.key), keyed = list.filter(n => n.key);
      for (let i = 0; i < plain.length; i += 400) {
        const b = writeBatch(db);
        for (const n of plain.slice(i, i + 400)) b.set(doc(col('users', n.to, 'notifs')), nrec(n));
        await b.commit();
      }
      for (const n of keyed) await setDoc(ref('users', n.to, 'notifs', n.key), nrec(n)).catch(() => {}); // bor boʻlsa — rad, demak takror emas
    },
    async archiveNotifs(ids, arch = true) { const b = writeBatch(db); for (const id of ids) b.update(ref('users', me.uid, 'notifs', id), { arch, read: true }); await b.commit(); },
    NOW, DEL: '__del__',
  };
  function nrec(n) { return { from: me.uid, fromName: n.fromName || me.name, text: String(n.text).slice(0, 300), rid: n.rid || '', at: serverTimestamp(), read: false, cat: n.cat || 'info', link: n.link || '', imp: !!n.imp, arch: false }; }
  function gq(path, wh, opt) {
    return query(col(path), ...wh.map(([f, o, v]) => where(f, o, v)), ...(opt.order ? [orderBy(opt.order[0], opt.order[1] || 'asc')] : []), ...(opt.limit ? [limit(opt.limit)] : []));
  }
  function conv(o) { const r = {}; for (const k in o) { const v = o[k]; if (v === undefined) continue; r[k] = v === NOW ? serverTimestamp() : v === '__del__' ? deleteField() : v; } return r; }
  syncClock();
  return api;
}

export { CATS };
