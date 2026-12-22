// Tarbiyachi yordamchisi: oʻzbekcha buyruq → amallar roʻyxati → koʻrib chiqish → tasdiqlash → bajarish → ortga qaytarish.
// Ikki manba bir xil amal shaklini beradi:
//   1) AI (Cloudflare Worker + Gemini, kalit serverda) — erkin gapni tushunadi;
//   2) oddiy rejim (parse) — shu fayldagi qoidalar, internetdan tashqari hech narsa kerak emas.
// AI faqat matnni amalga aylantiradi. Bajarishni tarbiyachining oʻz huquqi bilan shu fayl qiladi, firestore.rules tekshiradi.
import { allCats, floorOfRoom, roomsOf, floorsOf, ATT_DEFAULT, hm, roomReg, roomInfo } from './model.js';
import { newCode, hashCode } from './api.js';
import { makeForm, ratingSurvey, FTYPES } from '../pages/forms.js';

// ---- Amal turlari (AI uchun ham shu roʻyxat) ----
export const ACTIONS = {
  'resident.add': 'Talaba qoʻshish',
  'resident.move': 'Talabani koʻchirish',
  'resident.left': 'Talaba chiqib ketdi',
  'cat.add': 'Toifa qoʻshish',
  'cat.rename': 'Toifa nomini oʻzgartirish',
  'cat.disable': 'Toifani vaqtincha oʻchirish',
  'cat.enable': 'Toifani qayta yoqish',
  'invite': 'Xodim uchun taklif kodi',
  'att.time': 'Davomat vaqtini oʻzgartirish',
  'contact.add': '«Bogʻlanish»ga xodim qoʻshish',
  'form.create': 'Soʻrovnoma yaratish',
  'room.close': 'Xonani vaqtincha yopish',
  'room.open': 'Xonani qayta faollashtirish',
  'notify.send': 'Xabar yuborish',
};
const ATT_KEYS = { openMin: 'davomat ochilishi', dueMin: 'yuborish muddati', leaderHardMin: 'sardor chegarasi', headHardMin: 'umumiy sardor chegarasi' };
const ROLE_UZ = { tech: 'usta', cleaner: 'tozalik xodimi', leader: 'qavat sardori' };
export const FORBIDDEN_MSG = 'Bu amal yordamchiga yopiq. Platformani yopish, texnik xizmat, parol va tarbiyachi huquqi faqat «Sozlamalar → Xavfli amallar» da qoʻlda qilinadi.';

// ---- Matnni tozalash ----
export const norm = s => String(s || '').replace(/[ʻʼ‘’`´]/g, "'").replace(/\s+/g, ' ').trim();
const low = s => norm(s).toLowerCase();
const cap = s => s.split(/\s+/).filter(Boolean).map(w => w[0].toLocaleUpperCase('uz') + w.slice(1)).join(' ');
const STOP = new Set(("qo'sh qo'shing qo'shib qo'y yoz yozib joyla joylashtir ko'chir ko'chiring o'tkaz ga xonaga xonasiga xona xonadan " +
  "chiqib ketdi ketgan chiqar chiqaring chiqdi talaba talabani yangi iltimos va dan da ni ning qavat qavatga qavatdagi -xonaga -xona").split(' '));
const ROOM_RE = /(\d{3,4})\s*-?\s*(?:xona\S*)?/;

// Ism: xona, buyruq soʻzlari va «-ni» qoʻshimchasi olib tashlanadi. Natija koʻrib chiqishda koʻrsatiladi, tarbiyachi tekshiradi.
function nameFrom(text) {
  const words = norm(text).replace(/\d{3,4}\s*-?\s*xona\S*/gi, ' ').replace(/\b\d{3,4}\b/g, ' ').replace(/[«»"“”.,!?]/g, ' ')
    .split(' ').filter(Boolean).filter(w => !STOP.has(w.toLowerCase()) && !/^\d/.test(w));
  const out = words.map(w => /^[A-ZА-ЯЎҚҒҲO'G']/.test(w[0]) || words.length <= 3 ? w : null).filter(Boolean);
  const n = out.map((w, i) => (i === out.length - 1 && w.length > 5 && /(ni|ning|ga)$/i.test(w) ? w.replace(/(ni|ning|ga)$/i, '') : w));
  return cap(n.join(' ').toLowerCase());
}
const first = s => s ? s[0].toLocaleUpperCase('uz') + s.slice(1) : '';
let rm0;
const quoted = s => (norm(s).match(/[«"“]([^»"”]+)[»"”]/) || [])[1]?.trim();
const afterColon = s => { const i = s.indexOf(':'); return i >= 0 ? s.slice(i + 1).trim() : ''; };

// ---- Oddiy rejim: har qator — bitta buyruq ----
export function parse(text) {
  return norm(text.replace(/\r/g, '')).length ? text.split(/\n+/).map(norm).filter(Boolean).map(parseLine) : [];
}
export function parseLine(line) {
  const l = low(line);
  const src = line;
  if (/platforma|butunlay|texnik xizmat|favqulodda|parol|tarbiyachi qil|tarbiyachi huquq|admin|hammasini o'chir|bazani/.test(l)) return { t: 'forbidden', src, error: FORBIDDEN_MSG };

  // Toifa
  if (/kategoriya|toifa/.test(l)) {
    const q = quoted(line) || afterColon(line);
    const subj = norm(line.replace(/[«"“][^»"”]+[»"”]/g, ' ').split(':')[0]).replace(/\s*(kategoriya|toifa)\S*.*$/i, '').trim();
    if (/nomini|nomi/.test(l) && /o'zgartir|almashtir|qil/.test(l)) {
      const to = q || (l.match(/nomini (.+?) (?:ga|deb) /) || [])[1];
      return { t: 'cat.rename', cat: subj, name: q ? first(q) : to ? first(to) : '', src };
    }
    if (/qo'sh|yarat|yangi/.test(l)) return { t: 'cat.add', name: first(q || subj), src };
    if (/qayta|yoq|faollashtir|tikla|och/.test(l)) return { t: 'cat.enable', cat: subj || q, src };
    if (/o'chir|yashir|to'xtat|vaqtincha/.test(l)) return { t: 'cat.disable', cat: subj || q, src };
  }
  // Davomat vaqti
  const tm = l.match(/(\d{1,2})[:.](\d{2})/);
  if (/davomat|chegara|ochil|muddat/.test(l) && tm && /vaqt|ochil|muddat|chegara/.test(l)) {
    const key = /umumiy/.test(l) ? 'headHardMin' : /sardor/.test(l) ? 'leaderHardMin' : /ochil/.test(l) ? 'openMin' : /yubor|muddat/.test(l) ? 'dueMin' : '';
    return { t: 'att.time', key, time: `${tm[1].padStart(2, '0')}:${tm[2]}`, src };
  }
  // Taklif kodi
  if (/kod|taklif/.test(l)) {
    const role = /usta|texnik/.test(l) ? 'tech' : /tozal|farrosh/.test(l) ? 'cleaner' : /sardor/.test(l) ? 'leader' : '';
    const fl = l.match(/(\d{1,2})\s*-?\s*qavat/);
    return { t: 'invite', role, floor: role === 'leader' ? (/umumiy|katta/.test(l) ? 0 : fl ? +fl[1] : null) : 0, src };
  }
  // Bogʻlanish
  if (/bog'lanish|kontakt|aloqa/.test(l) && /qo'sh/.test(l)) {
    const [name = '', title = '', phone = ''] = afterColon(line).split(';').map(s => s.trim());
    return { t: 'contact.add', name: cap(name.toLowerCase()), title, phone, src };
  }
  // Forma / so'rovnoma
  if (/so'rovnoma|forma|anketa/.test(l) && /yarat|tuz|qil|och/.test(l)) {
    const title = quoted(line) || first(norm(line.replace(/\b(yarat|tuz|qil|och|iltimos)\S*/gi, '').replace(/[:.]/g, ' ')).trim());
    return { t: 'form.create', title: title || 'Soʻrovnoma', spec: ratingSurvey(title || 'Soʻrovnoma'), src };
  }
  // Xonani yopish / ochish
  if (/xona/.test(l) && (rm0 = l.match(ROOM_RE)) && /yop|ta'mir/.test(l) && !/qayta/.test(l)) return { t: 'room.close', room: rm0[1], src };
  if (/xona/.test(l) && (rm0 = l.match(ROOM_RE)) && /qayta|och|faollashtir/.test(l)) return { t: 'room.open', room: rm0[1], src };
  // Xabar yuborish
  if (/xabar|e'lon/.test(l) && /yubor|ber/.test(l) && line.includes(':')) {
    const aud = /xodim/.test(l) ? 'staff' : /sardor/.test(l) ? 'leaders' : (l.match(/(\d{1,2})\s*-?\s*qavat/) ? 'floor' : /(\d{3,4})\s*-?\s*xona/.test(l) ? 'room' : 'students');
    return { t: 'notify.send', aud, floor: +((l.match(/(\d{1,2})\s*-?\s*qavat/) || [])[1] || 0), room: (l.match(/(\d{3,4})/) || [])[1] || '', text: afterColon(line).slice(0, 280), src };
  }
  // Talabalar
  const rm = l.match(ROOM_RE);
  if (/ko'chir|o'tkaz/.test(l)) return { t: 'resident.move', who: nameFrom(line), room: rm?.[1] || '', src };
  if (/chiqib ket|chiqar|ketdi|chiqdi/.test(l)) return { t: 'resident.left', who: nameFrom(line), src };
  if (/qo'sh|joyla|yoz/.test(l)) {
    if (line.includes(';') || line.includes(':')) {
      const [name = '', room = '', phone = ''] = (afterColon(line) || line).split(';').map(s => s.trim());
      return { t: 'resident.add', name: cap(name.toLowerCase()), room: (room.match(/\d{3,4}/) || [''])[0], phone, src };
    }
    return { t: 'resident.add', name: nameFrom(line), room: rm?.[1] || '', src };
  }
  return { t: 'unknown', src, error: 'Tushunmadim. Pastdagi namunalardan birini ishlating.' };
}

// ---- AI javobini tekshirish: noma’lum maydon va tur tashlanadi ----
const STR = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
export function sanitize(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map(a => {
    const t = STR(a?.t, 30);
    if (t === 'forbidden') return { t, src: STR(a.src, 200), error: FORBIDDEN_MSG };
    if (!ACTIONS[t]) return { t: 'unknown', src: STR(a?.src, 200), error: 'AI noma’lum amal qaytardi, tashlab yuborildi.' };
    const o = { t, src: STR(a.src, 200) };
    if (t === 'form.create') { o.title = STR(a.title, 120); o.desc = STR(a.desc, 300); o.fields = (Array.isArray(a.fields) ? a.fields : []).slice(0, 20).map(f => ({ type: FTYPES[f?.type] ? f.type : 'text', label: STR(f?.label, 120), required: !!f?.required, hint: STR(f?.hint, 150), options: (Array.isArray(f?.options) ? f.options : []).slice(0, 12).map(x => STR(String(x), 60)) })); o.spec = { title: o.title, desc: o.desc, fields: o.fields }; }
    if (t === 'notify.send') { o.aud = ['students', 'floor', 'room', 'staff', 'leaders'].includes(a.aud) ? a.aud : 'students'; o.text = STR(a.text, 280); }
    for (const k of ['name', 'patronymic', 'phone', 'room', 'who', 'cat', 'title', 'role', 'key', 'time', 'reason']) if (a[k] != null) o[k] = STR(String(a[k]), 80);
    if (a.floor != null && Number.isInteger(+a.floor)) o.floor = +a.floor;
    return o;
  });
}

// ---- Koʻrib chiqish: har amalni hozirgi ma’lumotga bogʻlab tekshiradi ----
// env: { S, residents, directory }
function findResident(env, who) {
  const w = low(who), room = (w.match(/\d{3,4}/) || [])[0];
  const parts = w.replace(/\d{3,4}\S*/g, ' ').split(' ').filter(x => x.length > 1);
  if (!parts.length) return { error: 'Talabaning ismini yozing.' };
  let m = env.residents.filter(r => parts.every(p => low(`${r.name} ${r.patronymic || ''}`).includes(p)));
  if (room) m = m.filter(r => r.room === room);
  if (!m.length) return { error: `«${who}» ismli faol talaba topilmadi.` };
  if (m.length > 1) return { error: `«${who}» ismli ${m.length} ta talaba bor (${m.map(r => r.room + '-xona').join(', ')}). Xonasini ham yozing, masalan «${who} ${m[0].room}».` };
  return { r: m[0] };
}
function findCat(q) {
  const w = low(q);
  if (!w) return null;
  const list = allCats().filter(c => !c.deleted);
  return list.find(c => c.id === w || low(c.name) === w) || list.find(c => low(c.name).startsWith(w)) || list.find(c => low(c.name).includes(w)) || null;
}
const validRoom = (S, room) => { const f = floorOfRoom(room); return floorsOf(S.pub).includes(f) && roomsOf(S.pub, f).includes(room) ? f : 0; };
const toMin = (key, t) => { const [h, m] = t.split(':').map(Number); if (h > 23 || m > 59) return null; let v = h * 60 + m; if (key === 'headHardMin' && v < 12 * 60) v += 24 * 60; return v; };

export function review(a, env) {
  const { S } = env;
  if (a.error) return { ...a, ok: false };
  const bad = error => ({ ...a, ok: false, error });
  switch (a.t) {
    case 'resident.add': {
      if (!a.name || a.name.split(' ').length < 2) return bad('Ism va familiyani toʻliq yozing.');
      const f = validRoom(S, a.room); if (!f) return bad(`«${a.room || '?'}» xonasi yotoqxona sozlamasida yoʻq.`);
      const twin = env.residents.filter(r => low(r.name) === low(a.name));
      return { ...a, ok: true, floor: f, label: `${a.name} → ${a.room}-xona (${f}-qavat)${a.phone ? ', tel. ' + a.phone : ''}`, warn: twin.length ? `Diqqat: shu ismli talaba bor (${twin.map(r => r.room).join(', ')}-xona).` : '' };
    }
    case 'resident.move': {
      const x = findResident(env, a.who); if (x.error) return bad(x.error);
      const f = validRoom(S, a.room); if (!f) return bad(`«${a.room || '?'}» xonasi yotoqxona sozlamasida yoʻq.`);
      if (x.r.room === a.room) return bad(`${x.r.name} allaqachon ${a.room}-xonada.`);
      return { ...a, ok: true, rid: x.r.id, floor: f, label: `${x.r.name}: ${x.r.room}-xona → ${a.room}-xona` };
    }
    case 'resident.left': {
      const x = findResident(env, a.who); if (x.error) return bad(x.error);
      return { ...a, ok: true, rid: x.r.id, label: `${x.r.name} (${x.r.room}-xona) yotoqxonadan chiqdi. Kundalik roʻyxatdan olinadi, tarixi qoladi.${x.r.uid ? ' Saytdagi hisobi bloklanadi.' : ''}` };
    }
    case 'cat.add': {
      if (!a.name || a.name.length < 2) return bad('Toifa nomini yozing, masalan: toifa qoʻsh: «Lift»');
      if (findCat(a.name) && low(findCat(a.name).name) === low(a.name)) return bad(`«${a.name}» toifasi allaqachon bor.`);
      return { ...a, ok: true, label: `Yangi toifa «${a.name}». Murojaatlar tarbiyachiga boradi; mas’ulni Sozlamalarda oʻzgartirasiz.` };
    }
    case 'cat.rename': case 'cat.disable': case 'cat.enable': {
      const c = findCat(a.cat); if (!c) return bad(`«${a.cat || '?'}» toifasi topilmadi.`);
      if (c.system) return bad('Bu tizim toifasi (davomat e’tirozi), uni oʻzgartirib boʻlmaydi.');
      if (a.t === 'cat.rename') return a.name ? { ...a, ok: true, cid: c.id, label: `«${c.name}» → «${a.name}»` } : bad('Yangi nomni qoʻshtirnoqda yozing: «Yangi nom»');
      if (a.t === 'cat.disable' && !c.active) return bad(`«${c.name}» allaqachon oʻchirilgan.`);
      if (a.t === 'cat.enable' && c.active) return bad(`«${c.name}» allaqachon yoqilgan.`);
      return { ...a, ok: true, cid: c.id, label: a.t === 'cat.disable' ? `«${c.name}» talabalarga vaqtincha koʻrinmaydi. Eski murojaatlar qoladi.` : `«${c.name}» yana koʻrinadi.` };
    }
    case 'invite': {
      if (!ROLE_UZ[a.role]) return bad('Kim uchun kod: usta, tozalik xodimi yoki qavat sardori? (Tarbiyachi uchun kod yordamchi orqali yaratilmaydi.)');
      if (a.role === 'leader' && (a.floor == null || (a.floor !== 0 && !floorsOf(S.pub).includes(a.floor)))) return bad('Qaysi qavat sardori? Masalan: «3-qavat sardori uchun kod» yoki «umumiy sardor uchun kod».');
      return { ...a, ok: true, label: `${a.role === 'leader' ? (a.floor ? a.floor + '-qavat sardori' : 'Umumiy qavat sardori') : ROLE_UZ[a.role]} uchun 7 kunlik bir martalik kod` };
    }
    case 'att.time': {
      if (!ATT_KEYS[a.key]) return bad('Qaysi vaqt: ochilish, yuborish muddati, sardor chegarasi yoki umumiy sardor chegarasi?');
      const v = a.time && toMin(a.key, a.time); if (v == null || !v) return bad('Vaqtni 22:30 koʻrinishida yozing.');
      const x = { ...ATT_DEFAULT, ...(S.attCfg || {}), [a.key]: v };
      if (!(x.dueMin > x.openMin && x.leaderHardMin >= x.dueMin && x.headHardMin > x.leaderHardMin && x.headHardMin - x.openMin <= 720)) return bad('Vaqtlar tartibi buziladi: ochilish < yuborish < sardor chegarasi < umumiy sardor chegarasi.');
      return { ...a, ok: true, min: v, label: `${ATT_KEYS[a.key]}: ${clock((S.attCfg || ATT_DEFAULT)[a.key] ?? ATT_DEFAULT[a.key])} → ${a.time}` };
    }
    case 'form.create': {
      const sp = a.spec?.fields?.length ? a.spec : null; if (!sp) return bad('Soʻrovnoma uchun savollar topilmadi. «Qoʻshimcha» boʻlimidan qoʻlda yarating yoki AI ni ulang.');
      return { ...a, ok: true, label: `«${sp.title}» — ${sp.fields.length} ta savol: ${sp.fields.map(f => f.label).join('; ').slice(0, 160)}. Talabalarga darhol e’lon qilinadi.` };
    }
    case 'room.close': case 'room.open': {
      const reg = roomReg(); if (!reg) return bad('Avval «Xonalar va bandlik» da xonalar roʻyxatini yarating.');
      const r = roomInfo(a.room); if (!r) return bad(`«${a.room || '?'}» xonasi topilmadi.`);
      if (a.t === 'room.close' && r.state !== 'ok') return bad(`${a.room}-xona allaqachon yopiq.`); if (a.t === 'room.open' && r.state === 'ok') return bad(`${a.room}-xona allaqachon faol.`);
      const n = env.residents.filter(x => x.room === a.room && x.status === 'active').length;
      return { ...a, ok: true, label: a.t === 'room.close' ? `${a.room}-xona vaqtincha yopiladi${n ? ` (hozir ${n} talaba yashaydi: ular oʻz joyida qoladi)` : ''}.` : `${a.room}-xona qayta faollashtiriladi.`, warn: a.t === 'room.close' && n ? 'Yopilgan xonaga yangi talaba joylashtirib boʻlmaydi.' : '' };
    }
    case 'notify.send': {
      if ((a.text || '').length < 3) return bad('Xabar matnini «:» dan keyin yozing.');
      const who = { students: 'barcha talabalarga', floor: `${a.floor || '?'}-qavat talabalariga`, room: `${a.room || '?'}-xona talabalariga`, staff: 'barcha xodimlarga', leaders: 'qavat sardorlariga' }[a.aud];
      if (a.aud === 'floor' && !a.floor) return bad('Qaysi qavat?'); if (a.aud === 'room' && !a.room) return bad('Qaysi xona?');
      return { ...a, ok: true, label: `${who}: «${a.text}»`, warn: 'Yuborilgan xabarni qaytarib boʻlmaydi.' };
    }
    case 'contact.add': {
      if (!a.name || a.name.length < 3) return bad('Shaklda yozing: bogʻlanishga qoʻsh: Ism Familiya; lavozim; telefon');
      return { ...a, ok: true, label: `${a.name}${a.title ? ', ' + a.title : ''}${a.phone ? ', ' + a.phone : ''}` };
    }
  }
  return bad(a.error || 'Tushunmadim.');
}
const clock = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// ---- Bajarish. Qaytaradi: { undo, result? }. undo — ortga qaytarish uchun ma’lumot ----
export async function run(a, env) {
  const { api, S } = env;
  switch (a.t) {
    case 'resident.add': {
      const id = await api.addResident({ name: a.name, patronymic: a.patronymic || '', phone: a.phone || '', floor: a.floor, room: a.room });
      return { undo: { t: 'res.patch', id, patch: { status: 'archived' } } };
    }
    case 'resident.move': {
      const r = env.residents.find(x => x.id === a.rid);
      await api.updateResident(a.rid, { floor: a.floor, room: a.room }, `Yordamchi: ${r.room} → ${a.room}`);
      if (r.uid) await api.setUser(r.uid, { floor: a.floor, room: a.room }).catch(() => {});
      return { undo: { t: 'res.patch', id: a.rid, patch: { floor: r.floor, room: r.room }, uid: r.uid, user: { floor: r.floor, room: r.room } } };
    }
    case 'resident.left': {
      const r = env.residents.find(x => x.id === a.rid);
      await api.updateResident(a.rid, { status: 'left', req: null }, 'Yordamchi: yotoqxonadan chiqdi');
      if (r.uid) await api.setUser(r.uid, { status: 'blocked' }).catch(() => {});
      return { undo: { t: 'res.patch', id: a.rid, patch: { status: 'active' }, uid: r.uid, user: r.uid ? { status: 'active' } : null } };
    }
    case 'cat.add': {
      const list = allCats(), id = 'c' + Date.now().toString(36);
      list.push({ id, name: a.name, icon: 'dots', kind: 'admin', sensitive: false, active: true, deleted: false, system: false, order: list.length, subs: [], example: '' });
      await api.saveCats(list, `Yordamchi: «${a.name}» qoʻshildi`);
      return { undo: { t: 'cat.set', id, prev: null } };
    }
    case 'cat.rename': case 'cat.disable': case 'cat.enable': {
      const list = allCats(), c = list.find(x => x.id === a.cid), prev = { ...c };
      if (a.t === 'cat.rename') c.name = a.name; else c.active = a.t === 'cat.enable';
      await api.saveCats(list, `Yordamchi: ${ACTIONS[a.t]} — ${prev.name}`);
      return { undo: { t: 'cat.set', id: c.id, prev } };
    }
    case 'invite': {
      const code = newCode();
      await api.createInvite({ role: a.role, floor: a.role === 'leader' ? a.floor : 0, note: 'Yordamchi orqali', days: 7, code });
      return { undo: { t: 'invite.revoke', id: await hashCode(code) }, result: code }; // kod faqat shu payt koʻrsatiladi, tarixga yozilmaydi
    }
    case 'att.time': {
      const prev = { ...ATT_DEFAULT, ...(S.attCfg || {}) };
      await api.saveAttCfg({ ...prev, [a.key]: a.min });
      return { undo: { t: 'att.set', prev } };
    }
    case 'form.create': {
      const f = makeForm(a.spec, S.user); f.status = 'open'; f.createdAt = api.NOW; f.updatedAt = api.NOW;
      const id = await api.gadd('forms', f); return { undo: { t: 'form.del', id } };
    }
    case 'room.close': case 'room.open': {
      const reg = roomReg(), prev = structuredClone(reg.rooms), rooms = reg.rooms.map(r => (r.id === a.room ? { ...r, state: a.t === 'room.close' ? 'closed' : 'ok' } : r));
      await api.gset('config', 'rooms', { rooms }, true); await api.logChange?.({ area: 'Xonalar', label: `${a.room}-xona ${a.t === 'room.close' ? 'yopildi' : 'faollashtirildi'}`, kind: 'doc', path: 'config', id: 'rooms', before: { rooms: prev }, after: { rooms } });
      return { undo: { t: 'rooms.set', rooms: prev } };
    }
    case 'notify.send': {
      const users = await once(api.watchUsers.bind(api), { status: 'active' });
      const pick = users.filter(u => u.uid !== S.user.uid && (a.aud === 'students' ? u.role === 'student' : a.aud === 'floor' ? u.role === 'student' && u.floor === a.floor : a.aud === 'room' ? u.role === 'student' && u.room === a.room : a.aud === 'leaders' ? u.role === 'leader' : u.role !== 'student'));
      if (!pick.length) throw new Error('Bu guruhda foydalanuvchi topilmadi.');
      await api.notify(pick.map(u => ({ to: u.uid, text: a.text, cat: 'announce', link: '#/notifications' })));
      return { undo: null };
    }
    case 'contact.add': {
      const list = await once(api.watchDirectory.bind(api)), id = 'a' + Date.now().toString(36);
      await api.saveDirectory([...list, { id, name: a.name, title: a.title || '', phone: a.phone || '', telegram: '', hours: '', duties: '', floor: 0, cat: '', photo: '' }], `Yordamchi: ${a.name} qoʻshildi`);
      return { undo: { t: 'dir.remove', id } };
    }
  }
  throw new Error('Noma’lum amal');
}

export async function undo(u, env) {
  const { api } = env;
  switch (u.t) {
    case 'form.del': return api.gupdate('forms', u.id, { deleted: true, updatedAt: api.NOW });
    case 'rooms.set': return api.gset('config', 'rooms', { rooms: u.rooms }, true);
    case 'res.patch':
      await api.updateResident(u.id, u.patch, 'Yordamchi amali ortga qaytarildi');
      if (u.uid && u.user) await api.setUser(u.uid, u.user).catch(() => {});
      return;
    case 'cat.set': {
      let list = allCats();
      if (u.prev) list = list.map(c => (c.id === u.id ? u.prev : c));
      else list = list.map(c => (c.id === u.id ? { ...c, deleted: true, active: false } : c));
      return api.saveCats(list, 'Yordamchi amali ortga qaytarildi');
    }
    case 'invite.revoke': return api.revokeInvite(u.id);
    case 'att.set': return api.saveAttCfg(u.prev);
    case 'dir.remove': {
      const list = await once(api.watchDirectory.bind(api));
      return api.saveDirectory(list.filter(x => x.id !== u.id), 'Yordamchi amali ortga qaytarildi');
    }
  }
}

// Kuzatuvchidan bir marta qiymat olish
export function once(watchFn, ...args) {
  return new Promise((res, rej) => { let stop = null, done = false; stop = watchFn(...args, v => { if (done) return; done = true; res(v); setTimeout(() => stop?.()); }, rej); if (done) stop?.(); });
}

// ---- AI chaqiruvi va limit tugaganda oddiy rejimga oʻtish ----
const COOL = 'sd_ai_cool';
// Gemini bepul kunlik limiti Tinch okeani (Los-Anjeles) vaqti bilan yarim tunda yangilanadi.
export function nextQuotaReset(now = Date.now()) {
  const pt = new Date(new Date(now).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const off = now - pt.getTime();
  const mid = new Date(pt); mid.setHours(24, 0, 0, 0);
  return mid.getTime() + off;
}
export const aiCooldown = () => { const v = +localStorage.getItem(COOL) || 0; return v > Date.now() ? v : 0; };
export const clearCooldown = () => localStorage.removeItem(COOL);

export function aiContext(S) {
  return { floors: floorsOf(S.pub), roomsExample: roomsOf(S.pub, floorsOf(S.pub)[0] || 1).slice(0, 3), cats: allCats().filter(c => !c.deleted && !c.system).map(c => c.name) };
}

// Qaytaradi: { src: 'ai'|'rules', actions, note?, reply? }
export async function interpret(text, { api, S, aiUrl }) {
  let note = '';
  const cool = aiCooldown();
  if (aiUrl && !cool) {
    try {
      const r = await callAI(aiUrl, text, api, S);
      if (r.actions.length) return { src: 'ai', actions: r.actions, reply: r.reply };
      note = r.reply || '';
    } catch (e) {
      if (e.quota) {
        const until = e.retryAt || nextQuotaReset();
        localStorage.setItem(COOL, String(until));
        note = `AI ning bepul kunlik limiti tugadi. ${hm(until)} gacha (Toshkent vaqti) oddiy rejim ishlaydi, keyin AI oʻzi qaytadi.`;
      } else note = `AI javob bermadi (${e.message}). Bu safar oddiy rejim ishlatildi.`;
    }
  } else if (aiUrl && cool) note = `AI limiti ${hm(cool)} da yangilanadi. Hozir oddiy rejim.`;
  return { src: 'rules', actions: parse(text), note };
}

async function callAI(url, text, api, S) {
  // Demo uchun: «demo:ok» — AI oʻrniga oddiy rejim natijasi, «demo:quota» — limit tugagan holat.
  if (url.startsWith('demo:')) {
    await new Promise(r => setTimeout(r, 400));
    if (url === 'demo:quota') throw Object.assign(new Error('quota'), { quota: true });
    return { actions: parse(text), reply: '' };
  }
  const token = await api.getIdToken();
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ text: text.slice(0, 1500), ctx: aiContext(S) }) });
    const j = await res.json().catch(() => ({}));
    if (res.status === 429 || j.error === 'quota') throw Object.assign(new Error('quota'), { quota: true, retryAt: j.retryAt || 0 });
    if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
    return { actions: sanitize(j.actions), reply: typeof j.reply === 'string' ? j.reply.slice(0, 500) : '' };
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('vaqt tugadi');
    if (e.quota) throw e;
    throw new Error(e.message === 'Failed to fetch' ? 'ulanib boʻlmadi' : e.message);
  } finally { clearTimeout(timer); }
}

// ---- Tarix (shu qurilmada; har amal jurnalga ham yoziladi) ----
const HK = uid => 'sd_agent_hist_' + uid;
export const history = uid => { try { return JSON.parse(localStorage.getItem(HK(uid)) || '[]'); } catch { return []; } };
export const saveHistory = (uid, list) => localStorage.setItem(HK(uid), JSON.stringify(list.slice(0, 50)));
