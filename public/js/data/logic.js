// Ikkala backend (demo va Firebase) uchun umumiy mantiq: murojaat yaratish, yoʻnaltirish va amallar.
// NOW — "server vaqti" belgisi. Demo uni Date.now() ga, Firebase serverTimestamp() ga almashtiradi.
import { allCats, isSensitive, SLA_H, reqNo, catLabel, techCat, fitsCat } from './model.js';

export const NOW = Object.freeze({ __now: true });

// Toifa boʻyicha mas’ul(lar). staff = config/staff hujjati: { routing, leaders, admins }.
// Boʻsh roʻyxat = tarbiyachiga boradi.
export function route(category, floor, staff) {
  const r = staff?.routing?.[category] || [];
  if (r.length === 1 && r[0] === '@floor') return staff?.leaders?.[String(floor)] || [];
  return r;
}

export function buildRequest(form, user, staff, names) {
  const assignees = route(form.category, form.floor, staff);
  return {
    no: 0, // backend toʻldiradi
    authorUid: user.uid, authorName: user.name, authorRoom: user.room || '',
    category: form.category, sensitive: isSensitive(form.category), ...(form.sub ? { sub: String(form.sub).slice(0, 60) } : {}), ...(form.invId ? { invId: String(form.invId).slice(0, 40), invName: String(form.invName || '').slice(0, 80) } : {}),
    floor: form.floor, placeType: form.placeType, place: form.place,
    title: form.title.trim(), desc: form.desc.trim(),
    urgency: form.urgency, slaH: SLA_H[form.urgency],
    status: 'new', accepted: false, confirmed: false,
    assignees, assigneeNames: assignees.map(id => names?.[id] || 'Xodim'),
    photoCount: form.photoCount || 0, reopenCount: 0,
    createdAt: NOW, updatedAt: NOW,
  };
}

// Kimga bildirishnoma boradi: yangi murojaat — mas’ullarga, ular boʻlmasa tarbiyachilarga.
export function createdNotifs(req, staff) {
  // Mas’ul boʻlmasa: texnik murojaat — binobonga, qolgani — tarbiyachiga
  const to = req.assignees.length ? req.assignees : techCat(req.category) && staff?.binobons?.length ? staff.binobons : (staff?.admins || []);
  const text = `Yangi murojaat ${reqNo(req)}: ${catLabel(req.category)} — ${req.title}`;
  return uniq(to).filter(id => id !== req.authorUid).map(id => ({ to: id, text }));
}

// Amal: { patch, event, notify }. patch = null boʻlsa murojaat oʻzgarmaydi (faqat izoh).
export function act(req, action, p = {}, actor, staff) {
  const patch = { updatedAt: NOW, lastBy: actor.uid, lastAction: action };
  const event = { type: action, by: actor.uid, byName: actor.name, byRole: actor.role, at: NOW, text: (p.text || '').trim() };
  const assg = req.assignees || [];
  const admins = staff?.admins || [];
  const no = reqNo(req);
  let to = [], text = '';

  switch (action) {
    case 'assign':
      patch.assignees = p.uids; patch.assigneeNames = p.names; patch.accepted = false;
      if (req.status === 'new' || req.status === 'progress') patch.status = 'queued';
      event.to = p.names.join(', ') || 'Tarbiyachi';
      to = [...p.uids, req.authorUid];
      text = `${no} murojaati mas’ul xodimga biriktirildi: ${event.to}`;
      break;
    case 'accept':
      patch.accepted = true; patch.acceptedAt = NOW; patch.status = 'queued';
      to = [req.authorUid]; text = `${no}: ${actor.name} murojaatingizni qabul qildi`;
      break;
    case 'start':
      patch.status = 'progress'; patch.startedAt = NOW;
      if (!req.accepted) { patch.accepted = true; patch.acceptedAt = NOW; }
      to = [req.authorUid]; text = `${no}: ish boshlandi`;
      break;
    // Ishchi: toʻxtatish (sabab bilan), material kerak (nima va qancha), davom ettirish
    case 'pause': case 'material':
      patch.hold = { kind: action, text: (p.text || '').trim().slice(0, 300) }; patch.holdAt = NOW;
      to = action === 'material' ? [...(staff?.binobons || []), ...admins] : [req.authorUid, ...(staff?.binobons || []), ...admins];
      text = action === 'material' ? `${no}: material kerak — ${patch.hold.text}` : `${no}: ish vaqtincha toʻxtatildi — ${patch.hold.text}`;
      break;
    // Mas’ul xodim bajarilgan ishni tekshirib yopadi (ijro statistikasiga qoʻshiladi)
    case 'verify':
      patch.confirmed = true; patch.confirmedAt = NOW; patch.verifiedBy = actor.name; patch.verifiedAt = NOW;
      to = [req.authorUid, ...assg]; text = `${no}: bajarilgan ish tekshirildi va murojaat yopildi`;
      break;
    case 'resume':
      patch.hold = null; patch.holdAt = null;
      to = [req.authorUid]; text = `${no}: ish davom ettirildi`;
      break;
    case 'done':
      patch.status = 'done'; patch.doneAt = NOW; patch.confirmed = false; patch.hold = null;
      if (p.resultPhotoCount) patch.resultPhotoCount = p.resultPhotoCount;
      to = [req.authorUid]; text = `${no}: muammo hal qilindi. Natijani tasdiqlang yoki qayta oching`;
      break;
    case 'confirm':
      patch.confirmed = true; patch.confirmedAt = NOW;
      if (p.rating) { patch.rating = p.rating; patch.ratingText = event.text; }
      to = [...assg]; text = `${no}: talaba natijani tasdiqladi${p.rating ? `, baho ${p.rating}/5` : ''}`;
      break;
    case 'reopen':
      patch.status = assg.length ? 'queued' : 'new'; patch.accepted = false; patch.confirmed = false;
      patch.reopenCount = (req.reopenCount || 0) + 1; patch.reopenedAt = NOW; // muddat qaytadan hisoblanadi
      to = [...assg, ...admins]; text = `${no} qayta ochildi: ${event.text}`;
      break;
    case 'reject':
      patch.status = 'rejected'; patch.rejectReason = event.text;
      to = [req.authorUid]; text = `${no} rad etildi. Sabab: ${event.text}`;
      break;
    case 'cancel':
      patch.status = 'cancelled';
      to = [...assg]; text = `${no} talaba tomonidan bekor qilindi`;
      break;
    case 'setStatus':
      event.from = req.status; event.to = p.status; patch.status = p.status;
      if (p.status === 'new') patch.accepted = false;
      if (['queued', 'progress'].includes(p.status) && !req.accepted) { patch.accepted = true; patch.acceptedAt = NOW; }
      if (p.status === 'progress' && req.status !== 'progress') patch.startedAt = NOW;
      if (p.status === 'done') { if (req.status !== 'done') patch.doneAt = NOW; patch.confirmed = !!p.confirm; if (p.confirm) patch.confirmedAt = NOW; }
      to = [req.authorUid, ...assg]; text = `${no}: holat «${p.statusLabel}»`;
      break;
    case 'setUrgency':
      event.from = req.urgency; event.to = p.urgency; patch.urgency = p.urgency; patch.slaH = SLA_H[p.urgency];
      to = [...assg]; text = `${no}: muhimlik oʻzgardi`;
      break;
    case 'comment': {
      const fromStaff = actor.uid !== req.authorUid;
      to = fromStaff ? [req.authorUid, ...assg] : (assg.length ? assg : admins);
      text = `${no}: ${actor.name} izoh yozdi`;
      return { patch: null, event, notify: pack(to, text, actor) };
    }
    default: throw new Error('Noma’lum amal: ' + action);
  }
  return { patch, event, notify: pack(to, text, actor) };
}

const uniq = a => [...new Set(a.filter(Boolean))];
const pack = (to, text, actor) => uniq(to).filter(id => id !== actor.uid).map(id => ({ to: id, text }));

// Tarbiyachi: rol oʻzgarganda config/staff xaritasini yangilash (tarbiyachilar, sardorlar, yoʻnaltirish).
export function syncStaff(staff, users) {
  const s = structuredClone(staff || {});
  s.routing = s.routing || {}; s.leaders = {}; s.admins = []; s.binobons = []; s.names = {}; s.roles = {};
  const active = users.filter(u => u.status === 'active');
  for (const u of active) {
    if (u.role !== 'student') { s.names[u.uid] = u.name; s.roles[u.uid] = { role: u.role, floor: u.floor || 0, ...(u.title ? { title: u.title } : {}) }; }
    if (u.role === 'admin') s.admins.push(u.uid);
    if (u.role === 'binobon') s.binobons.push(u.uid);
    if (u.role === 'leader') (s.leaders[String(u.floor || 0)] ||= []).push(u.uid);
  }
  const ids = new Set(active.filter(u => u.role === 'tech' || u.role === 'cleaner' || u.role === 'admin' || u.role === 'leader').map(u => u.uid));
  for (const k of Object.keys(s.routing)) {
    if (s.routing[k][0] === '@floor') continue;
    s.routing[k] = s.routing[k].filter(id => ids.has(id));
  }
  // Yangi usta/tozalik xodimi: faqat lavozimiga mos toifalarga avtomatik biriktiriladi (model.js fitsCat).
  const fresh = [];
  for (const u of active) {
    if ((u.role === 'tech' || u.role === 'cleaner') && !u.routeApplied) {
      for (const c of allCats()) if (!c.deleted && fitsCat(u.role, u.title, c.id) && !(s.routing[c.id] || []).includes(u.uid)) (s.routing[c.id] ||= []).push(u.uid);
      fresh.push(u.uid);
    }
  }
  for (const c of allCats()) if (c.kind === '@floor' && !(c.id in s.routing)) s.routing[c.id] = ['@floor'];
  return { staff: s, fresh };
}

export const sameStaff = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
function sortKeys(o) {
  if (Array.isArray(o)) return o.map(sortKeys);
  if (o && typeof o === 'object') return Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])]));
  return o;
}
