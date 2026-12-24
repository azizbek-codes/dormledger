// Domen modeli: toifalar, statuslar, muddatlar, joylar va UI uchun ruxsatlar.
// Haqiqiy himoya firestore.rules faylida. Bu yerdagi can() faqat qaysi tugmani koʻrsatishni hal qiladi.
import T from '../i18n/uz.js';

// route: standart mas’ul. tech = usta, cleaner = tozalik, admin = tarbiyachi, '@floor' = qavat sardori.
export const CATS = [
  { id: 'electric', icon: 'zap', route: 'tech' },
  { id: 'water', icon: 'droplet', route: 'tech' },
  { id: 'heating', icon: 'thermo', route: 'tech' },
  { id: 'doors', icon: 'door', route: 'tech' },
  { id: 'furniture', icon: 'sofa', route: 'tech' },
  { id: 'sanitary', icon: 'bath', route: 'tech' },
  { id: 'cleaning', icon: 'brush', route: 'cleaner' },
  { id: 'kitchen', icon: 'utensils', route: 'tech' },
  { id: 'internet', icon: 'wifi', route: 'admin' },
  { id: 'security', icon: 'shield', route: 'admin' },
  { id: 'noise', icon: 'volume', route: '@floor' },
  { id: 'conflict', icon: 'users', route: 'admin', sensitive: true },
  { id: 'admin_complaint', icon: 'landmark', route: 'admin', sensitive: true },
  { id: 'idea', icon: 'bulb', route: 'admin' },
  { id: 'other', icon: 'dots', route: 'admin' },
];
// Davomat e’tirozi: tizim toifasi, «Nima boʻldi?» roʻyxatida koʻrinmaydi, davomat sahifasidan ochiladi.
CATS.push({ id: 'attendance', icon: 'calendar', route: '@floor', system: true });

// Tarbiyachi boshqaradigan toifalar (config/cats). Boʻlmasa, standart roʻyxat ishlatiladi.
// Element: { id, name, icon, kind, sensitive, active, deleted, system, order, subs:[{id,name}], example }
export function defaultCats() {
  return CATS.map((c, i) => ({ id: c.id, name: T.cats[c.id] || c.id, icon: c.icon, kind: c.route, sensitive: !!c.sensitive,
    active: true, deleted: false, system: !!c.system, order: i, subs: [], example: T.catExample[c.id] || '' }));
}
let REG = defaultCats();
export function setCats(list) { REG = Array.isArray(list) && list.length ? list : defaultCats(); }
export const allCats = () => REG.slice().sort((a, b) => a.order - b.order);
// Talaba tanlay oladigan toifalar: faol, oʻchirilmagan, tizimga oid emas.
export const pickCats = () => allCats().filter(c => c.active && !c.deleted && !c.system);
export const catOf = id => REG.find(c => c.id === id);
export const catIcon = id => catOf(id)?.icon || 'dots';
export const isSensitive = id => !!catOf(id)?.sensitive;
// Qoidalar uchun hisoblanadigan roʻyxatlar (firestore.rules shu maydonlarni oʻqiydi).
export const catsDoc = list => ({ list, active: list.filter(c => c.active && !c.deleted).map(c => c.id), sensitive: list.filter(c => c.sensitive).map(c => c.id) });
export const CAT_ICONS = ['zap', 'droplet', 'thermo', 'wifi', 'door', 'sofa', 'bath', 'brush', 'utensils', 'shield', 'volume', 'users', 'landmark', 'bulb', 'wrench', 'building', 'layers', 'key', 'calendar', 'phone', 'image', 'bell', 'route', 'dots'];

export const OPEN = ['new', 'queued', 'progress'];

export const URGENCY = ['low', 'normal', 'urgent'];
export const SLA_H = { low: 168, normal: 72, urgent: 24 };

export const AREAS = [
  { id: 'corridor', perFloor: true }, { id: 'kitchen', perFloor: true },
  { id: 'bath', perFloor: true }, { id: 'laundry', perFloor: true },
  { id: 'entrance', perFloor: false }, { id: 'hall', perFloor: false },
  { id: 'yard', perFloor: false }, { id: 'other', perFloor: true },
];


// ---- 9 ta TTJ: rollar va kim kimga kirish beradi ----
// Universitet darajasi (TTJga bogʻlanmagan): superadmin, admin, prorektor, dekan, mas’ul shaxs.
// TTJ darajasi: admin = Tarbiyachi (eski «tarbiyachi»), binobon, leader (sardor; floor 0 = koordinator), ishchilar, talaba.
export const UNIV_ROLES = ['super', 'uadmin', 'prorector', 'dean', 'curator'];
export const isUniv = u => !!u && UNIV_ROLES.includes(u.role);
export const TTJ_COUNT = 9;
export const TTJS = Array.from({ length: TTJ_COUNT }, (_, i) => i + 1);
// TTJ roʻyxati saytdan boshqariladi (admin/superadmin): nom, faol/faolsiz. TTJS — joyida yangilanadigan massiv.
const TTJ_META = {};
export const ttjName = n => TTJ_META[n]?.name || `${n}-TTJ`;
export const ttjActive = n => TTJ_META[n]?.active !== false;
export function setTtjs(list) {
  TTJS.length = 0;
  for (const t of [...list].sort((a, b) => a.n - b.n)) { TTJS.push(t.n); TTJ_META[t.n] = t; }
}
export const UNIVERSITY = 'Toshkent davlat iqtisodiyot universiteti';
// Kim kimni qoʻshadi va bloklaydi: data/access.js (server ham shundan oʻqiydi)
export { TTJ_ROLES, WORKER_ROLES, POWER, GRANTS, USUAL, canGrant, canBlock, canChangeRole, grantRoles } from './access.js';
// TTJda faqat bitta boʻladigan rollar
export const ONE_PER_TTJ = ['admin', 'binobon'];
// Binobon ishchi qoʻshganda tanlaydigan lavozimlar: [lavozim, rol]
export const WORKER_TITLES = [['Santexnik', 'tech'], ['Usta', 'tech'], ['Elektrik', 'tech'], ['Farrosh', 'cleaner'], ['Qorovul', 'guard']];
// Lavozimga mos toifalar: yangi ishchi faqat oʻz ishiga biriktiriladi (elektrikka suv, santexnikka lampa tushmaydi).
// Roʻyxatda yoʻq lavozim («Boshqa») avtomatik hech narsaga biriktirilmaydi: binobon oʻzi tanlaydi.
export const TITLE_CATS = { Santexnik: ['water', 'heating', 'sanitary'], Elektrik: ['electric', 'kitchen'], Usta: ['doors', 'furniture', 'kitchen'] };
export function fitsCat(role, title, cat) {
  const kind = catOf(cat)?.kind ?? CATS.find(c => c.id === cat)?.route;
  if (role === 'cleaner') return kind === 'cleaner';
  if (role !== 'tech' || kind !== 'tech') return false;
  if (!title) return true;
  return !!TITLE_CATS[title]?.includes(cat) || (title === 'Usta' && !CATS.some(c => c.id === cat)); // tarbiyachi qoʻshgan texnik toifa — ustaga
}
// Fakultetlar roʻyxati (namuna: haqiqiysi HEMIS dan keladi)
export const FACULTIES = ['Axborot texnologiyalari', 'Iqtisodiyot', 'Muhandislik', 'Pedagogika', 'Filologiya', 'Tibbiyot'];
// Texnik murojaat: binobon va uning ishchilariga boradi (elektr, suv, tozalik ...). Qolganlari tarbiyachiga.
export const techCat = id => ['tech', 'cleaner'].includes(catOf(id)?.kind ?? CATS.find(c => c.id === id)?.route);
export const DAY = 864e5, HOUR = 36e5;
export const REOPEN_DAYS = 7;

// ---- Yotoqxona tuzilishi (tarbiyachi sozlamalaridan) ----
// Xonalar: tarbiyachi «Xonalar va bandlik» boʻlimida boshqaradi (config/rooms). Boʻlmasa — yotoqxona sozlamasidagi soni boʻyicha.
// ROOMS = { floors:[1,2,..], rooms:[{ id:'305', floor:3, cap:8, state:'ok'|'closed'|'repair', clean:'', items:'' }] }
let ROOMS = null;
export function setRooms(r) { ROOMS = r && Array.isArray(r.rooms) && Array.isArray(r.floors) ? r : null; }
export const roomReg = () => ROOMS;
export const floorsOf = cfg => ROOMS ? [...ROOMS.floors].sort((a, b) => a - b) : Array.from({ length: cfg?.floors || 4 }, (_, i) => i + 1);
export function roomsOf(cfg, floor) {
  if (ROOMS) return ROOMS.rooms.filter(r => r.floor === floor).map(r => r.id).sort((a, b) => a.localeCompare(b, 'uz', { numeric: true }));
  const n = cfg?.roomsPerFloor || 16;
  return Array.from({ length: n }, (_, i) => `${floor}${String(i + 1).padStart(2, '0')}`);
}
export const roomInfo = id => ROOMS?.rooms.find(r => r.id === id) || null;
// Xona turlari: faqat yashash xonasi oʻrin hisobiga kiradi (ombor, oshxona, xizmat — sigʻim 0)
export const ROOM_TYPES = { live: 'Yashash xonasi', store: 'Ombor', kitchen: 'Oshxona', service: 'Xizmat xonasi' };
export const isLiving = id => (roomInfo(id)?.type || 'live') === 'live';
export const capOf = (cfg, id) => (isLiving(id) ? roomInfo(id)?.cap ?? cfg?.bedsPerRoom ?? 8 : 0);
export const floorOfRoom = room => roomInfo(room)?.floor ?? (parseInt(String(room).slice(0, -2), 10) || 0);
// Standart roʻyxat (birinchi marta «Xonalar» ochilganda shu bilan toʻldiriladi)
export function defaultRooms(cfg) {
  const floors = Array.from({ length: cfg?.floors || 4 }, (_, i) => i + 1);
  return { floors, rooms: floors.flatMap(f => Array.from({ length: cfg?.roomsPerFloor || 16 }, (_, i) => ({ id: `${f}${String(i + 1).padStart(2, '0')}`, floor: f, cap: cfg?.bedsPerRoom || 8, state: 'ok', clean: '', items: '' }))) };
}

// Yopiq va xizmat xonalari joylashtirish uchun mavjud oʻrin bermaydi.
export const availableCapacity = room => (!room.type || room.type === 'live') && (!room.state || room.state === 'ok') ? Number(room.cap) || 0 : 0;

export function housingTotals(registry, config, residents) {
  const layout = Array.isArray(registry?.rooms) && Array.isArray(registry?.floors) ? registry : defaultRooms(config);
  const occupied = new Map();
  let active = 0;
  for (const person of residents) {
    if (person.status !== 'active') continue;
    active++;
    occupied.set(person.room, (occupied.get(person.room) || 0) + 1);
  }
  let cap = 0, free = 0, emptyRooms = 0;
  for (const room of layout.rooms) {
    const beds = availableCapacity(room), used = occupied.get(room.id) || 0;
    cap += beds;
    free += Math.max(0, beds - used);
    if (beds && !used) emptyRooms++;
  }
  return { floors: layout.floors.length, rooms: layout.rooms.length, cap, free, emptyRooms, residents: active };
}

// Qavat rejasi chegaralari (oyna ham, saqlash qatlami ham shuni tekshiradi). Xato boʻlsa: { i: qator, text }
export const PLAN_MAX = { floors: 200, rooms: 999, cap: 30 };
export function planError(plan) {
  const int = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
  if (!Array.isArray(plan) || !plan.length) return { i: 0, text: 'Kamida bitta qavat kiriting' };
  if (plan.length > PLAN_MAX.floors) return { i: PLAN_MAX.floors, text: `Bir martada ${PLAN_MAX.floors} tagacha qavat kiritiladi` };
  for (const [i, p] of plan.entries()) {
    if (p.rooms == null) return { i, text: `${p.floor}-qavatdagi xonalar sonini kiriting` };
    if (!int(p.rooms, PLAN_MAX.rooms)) return { i, text: `${p.floor}-qavat: xonalar soni 1 dan ${PLAN_MAX.rooms} gacha butun son boʻlsin` };
    if (!int(p.cap, PLAN_MAX.cap)) return { i, cap: true, text: `${p.floor}-qavat: bir xonadagi oʻrin 1 dan ${PLAN_MAX.cap} gacha boʻlsin` };
  }
  return null;
}
// Bir rejada barcha qavatlarning xona raqamlari noyob boʻlsin. Eski xonalarning raqami saqlanadi.
export function roomsFromPlan(plan, existing = []) {
  const ids = new Set(existing.map(room => room.id));
  const width = Math.max(2, ...plan.map(p => String(p.rooms).length));
  const rooms = [];
  for (const { floor, rooms: count, cap } of plan) {
    for (let i = 1; i <= count; i++) {
      let suffix = String(i).padStart(width, '0');
      while (ids.has(String(floor) + suffix)) suffix = '0' + suffix;
      const id = String(floor) + suffix;
      ids.add(id);
      rooms.push({ id, floor, cap, type: 'live', state: 'ok', clean: '', items: '' });
    }
  }
  return rooms;
}

// Hisobotdagi rasmiy koʻrsatkichlar (tuzatish, koʻrish va prorektor jadvali uchun bitta roʻyxat)
export const REP_KEYS = { cap: 'Sigʻim', residents: 'Band oʻrin', free: 'Boʻsh oʻrin', emptyRooms: 'Boʻsh xona', attPct: 'Davomat, %', absent: 'Sababsiz yoʻq', reqTotal: 'Jami murojaat', reqDone: 'Hal etilgan', reqOpen: 'Ochiq', reqLate: 'Muddati oʻtgan' };

// Modullar: tarbiyachi keraksizini yashiradi (ma’lumot oʻchmaydi). config/modules
export const MODULES = { rooms: 'Xonalar va bandlik', leave: 'Kelib-ketish arizalari', inventory: 'Inventar', payments: 'Toʻlovlar', reports: 'Hisobotlar', confidential: 'Maxfiy murojaat', reception: 'Tarbiyachi qabuli', forms: 'Formalar', search: 'Qidiruv', agent: 'Yordamchi' };
let MODS = {}, AI_ON = false;
export const setAi = v => { AI_ON = !!v; };
export const aiOn = () => AI_ON;
export const setModules = m => { MODS = m || {}; };
export const modOn = k => MODS[k] !== false;
// Qidiruv uchun: oʻ, o‘, o', o` va o bir xil (gʻ ham), «tolov» — «Toʻlovlar»ni, «boglanish» — «Bogʻlanish»ni topadi
export const normQ = s => String(s || '').toLowerCase().replace(/[ʻʼ‘’`´'ʹ′]/g, '').replace(/\s+/g, ' ').trim();

// ---- Matnlar ----
export const catLabel = id => catOf(id)?.name || T.cats[id] || id;
export const statusLabel = s => T.status[s] || s;
export const urgencyLabel = u => T.urgency[u] || u;
export function roleLabel(u) {
  if (!u) return '';
  if (u.role === 'leader') return u.floor ? `${u.floor}-qavat sardori` : T.roles.head;
  return u.title || T.roles[u.role] || u.role;
}
export function placeLabel(r) {
  if (r.placeType === 'room') return `${r.place}-xona`;
  const a = T.areas[r.place] || (/^[a-z][a-z_-]*$/.test(r.place || '') ? T.areas.other : r.place) || T.areas.other; // ichki kalit hech qachon ekranga chiqmaydi
  return r.floor ? `${r.floor}-qavat, ${a.toLowerCase()}` : a;
}
// Murojaat uchun hozir kim mas’ul — ROʻYXAT, MUROJAAT ICHI, YOZUVLAR va FAYLDA shu bitta qoidadan. Tarix yozuvlari oʻzgarmaydi.
// Biriktirilgan xodim(lar) → oʻsha. Biriktirilmagan texnik ish → hech kim («Biriktirilmagan»). Qolgani → tarbiyachining oʻzi (logic.js route bilan bir xil).
let STAFF = null;
export const setStaff = s => { STAFF = s; };
export function ownerIds(r, staff = STAFF) { return r.assignees?.length ? r.assignees : techCat(r.category) ? [] : (staff?.admins || []).slice(0, 1); }
export function ownerText(r, staff = STAFF) {
  if (r.assignees?.length) return r.assignees.map((id, i) => staff?.names?.[id] || r.assigneeNames?.[i] || 'Xodim').join(', ');
  if (techCat(r.category)) return 'Biriktirilmagan';
  const n = staff?.names?.[staff?.admins?.[0]]; return n ? `${n}, tarbiyachi` : 'Tarbiyachi';
}
export const reqNo = r => 'SD-' + String(r.no ?? r.id).padStart(6, '0');

// ---- Muddat ----
export const dueOf = r => (r.reopenedAt || r.createdAt || 0) + (r.slaH || SLA_H[r.urgency] || 72) * HOUR;
export const isOpen = r => OPEN.includes(r.status);
export const isOverdue = (r, now = Date.now()) => isOpen(r) && now > dueOf(r);
export function dueSoon(r, now = Date.now()) {
  if (!isOpen(r)) return false;
  const left = dueOf(r) - now, total = (r.slaH || 72) * HOUR;
  return left > 0 && (left < total * 0.25 || left < 2 * HOUR);
}
// Talaba 7 kun ichida tasdiqlamasa, murojaat yopilgan hisoblanadi (server yoʻq, koʻrsatishda hisoblanadi).
export const autoClosed = (r, now = Date.now()) => r.status === 'done' && !r.confirmed && r.doneAt && now - r.doneAt > REOPEN_DAYS * DAY;
// Talaba emas, xodim tekshirib yopgan (talaba 7 kun ichida qayta ochishi mumkin)
export const staffClosed = r => r.status === 'done' && !!r.confirmed && !!r.verifiedBy && r.verifiedAt === r.confirmedAt;
export const closedOk = (r, now = Date.now()) => r.status === 'done' && (r.confirmed || autoClosed(r, now));

// ---- Kim nimani koʻradi ----
export function scopeOf(u) {
  if (!u) return null;
  if (u.role === 'admin') return 'all';
  if (u.role === 'leader') return 'floor';
  if (u.role === 'binobon') return 'all';
  if (u.role === 'tech' || u.role === 'cleaner' || u.role === 'guard') return 'assigned';
  return 'mine';
}

// ---- Tugmalar uchun ruxsat (UI). Himoya rules’da takrorlanadi. ----
// Tarbiyachi oʻz TTJsidagi texnik murojaatni ochib koʻradi, lekin unga hech narsa yozmaydi: uni binobon boshqaradi
export const viewOnly = (u, r) => u?.role === 'admin' && !u.superAs && techCat(r.category);
export function can(u, action, r, now = Date.now()) {
  if (!u || u.status !== 'active' || !r) return false;
  const admin = u.role === 'admin';
  const author = r.authorUid === u.uid;
  const assignee = (r.assignees || []).includes(u.uid);
  const st = r.status;
  switch (action) {
    case 'assign': case 'reject': case 'setStatus': case 'setUrgency': return u.superAs ? true : u.role === 'binobon' ? techCat(r.category) : admin && !techCat(r.category);
    case 'accept': return assignee && ['new', 'queued'].includes(st) && !r.accepted;
    case 'start': return assignee && (st === 'queued' || st === 'new') && !!r.accepted;
    case 'done': return assignee && st === 'progress';
    case 'pause': case 'material': return assignee && st === 'progress' && !r.hold;
    case 'resume': return assignee && st === 'progress' && !!r.hold;
    case 'verify': return st === 'done' && !r.confirmed && (u.superAs || (u.role === 'binobon' ? techCat(r.category) : u.role === 'admin' && !techCat(r.category)));
    case 'cancel': return author && ['new', 'queued'].includes(st);
    case 'confirm': return author && st === 'done' && !r.confirmed && !autoClosed(r, now);
    case 'reopen': return author && st === 'done' && r.doneAt && now - r.doneAt < REOPEN_DAYS * DAY;
    case 'comment': return st !== 'cancelled' && !viewOnly(u, r);
    default: return false;
  }
}

// ---- Talabaga koʻrinadigan 3 ta status (ichki tarix toʻliq saqlanadi) ----
// sent — qizil «Yuborildi», accepted — sariq «Qabul qilindi», confirmed — yashil «Tasdiqlandi»,
// rejected / cancelled — kulrang, sababi bilan.
export function simpleStatus(r, now = Date.now()) {
  if (r.status === 'rejected' || r.status === 'cancelled') return r.status;
  if (r.status === 'done') return closedOk(r, now) ? 'confirmed' : 'check';
  if (r.status === 'new' || (r.status === 'queued' && !r.accepted)) return 'sent';
  return r.status === 'progress' ? 'work' : 'accepted';
}
export const SIMPLE = ['sent', 'accepted', 'work', 'check', 'confirmed', 'rejected', 'cancelled'];

// ---- Davomat vaqti: Toshkent (UTC+5, yozgi vaqt yoʻq) ----
export const TZ_MS = 5 * HOUR, MIN = 6e4;
export const ATT_DEFAULT = { openMin: 22 * 60, dueMin: 22 * 60 + 30, leaderHardMin: 23 * 60 + 5, leaderEditMin: 30, headHardMin: 25 * 60, headEditMin: 60 };
const pad = n => String(n).padStart(2, '0');
// Toshkent boʻyicha sana kaliti: 2026-12-06
export function tkDate(ms) { const d = new Date(ms + TZ_MS); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
export const tkMinutes = ms => { const d = new Date(ms + TZ_MS); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
// Davomat kuni: tushgacha boʻlgan vaqt (00:00–11:59) oldingi kechaga tegishli.
export function dutyDate(ms) { return tkMinutes(ms) < 12 * 60 ? tkDate(ms - DAY) : tkDate(ms); }
// Shu sananing Toshkent boʻyicha 00:00 i (UTC millisekundda)
export function dayBase(date) { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d) - TZ_MS; }
export function attWindows(date, cfg = ATT_DEFAULT) {
  const b = dayBase(date), c = { ...ATT_DEFAULT, ...cfg };
  return { open: b + c.openMin * MIN, due: b + c.dueMin * MIN, leaderHard: b + c.leaderHardMin * MIN, headHard: b + c.headHardMin * MIN, leaderEdit: c.leaderEditMin * MIN, headEdit: c.headEditMin * MIN };
}
// Kim hozir tahrir qila oladi. doc — attendance hujjati (yoki null).
export function attCan(u, doc, date, now, cfg) {
  const w = attWindows(date, cfg);
  if (!u) return { ok: false, why: '' };
  if (u.role === 'admin') return { ok: true, admin: true, late: now >= w.headHard };
  if (u.role !== 'leader') return { ok: false, why: '' };
  if (now < w.open) return { ok: false, why: `Davomat ${hm(w.open)} da ochiladi.` };
  if (u.floor) {
    if (doc?.floor && doc.floor !== u.floor) return { ok: false, why: 'Bu sizning qavatingiz emas.' };
    const until = Math.min(w.leaderHard, doc?.submittedAt ? doc.submittedAt + w.leaderEdit : Infinity);
    return now < until ? { ok: true, until } : { ok: false, why: `Sizning tahrirlash vaqtingiz ${hm(until)} da tugagan. Tuzatish kerak boʻlsa, umumiy qavat sardoriga ayting.` };
  }
  const until = Math.min(w.headHard, doc?.headAt ? doc.headAt + w.headEdit : Infinity);
  return now < until ? { ok: true, until, head: true } : { ok: false, why: `Tahrirlash vaqti ${hm(until)} da tugagan. Endi faqat tarbiyachi oʻzgartira oladi.` };
}
export const todayStart = (ms = Date.now()) => dayBase(tkDate(ms));
export const hm = ms => { const m = tkMinutes(ms); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
// Qavat davomati holati: none | progress | submitted | approved | late
export function attState(doc, date, now, cfg) {
  const w = attWindows(date, cfg);
  if (doc?.status === 'approved') return 'approved';
  if (doc?.status === 'returned') return 'returned';
  if (doc?.submittedAt) return 'submitted';
  if (now >= w.due) return 'late';
  if (doc && Object.keys(doc.marks || {}).length) return 'progress';
  return 'none';
}

// ---- Toʻlov: yagona hisob (talaba, tarbiyachi, karta, hisobot, eslatma shundan oladi) ----
export const FEE_DEFAULT = { year: '', total: 0, dues: [], requisites: '', note: '' };

// Hisob: jami, chegirma, toʻlangan (faqat tasdiqlangan), qolgan, holat rangi, keyingi toʻlov sanasi
export function calcAccount(fees, acc, pays, now = Date.now()) {
  const f = { ...FEE_DEFAULT, ...(fees || {}) };
  const total = acc?.total != null && acc.total !== '' ? +acc.total : +f.total || 0, discount = Math.min(total, +acc?.discount || 0), due = Math.max(0, total - discount);
  const paid = pays.filter(p => p.status === 'confirmed').reduce((s, p) => s + (+p.amount || 0), 0);
  const remaining = Math.max(0, due - paid), pending = pays.filter(p => p.status === 'pending').reduce((s, p) => s + (+p.amount || 0), 0);
  // Yangi kelgan talaba: imtiyozli muddatgacha toʻlov sanalari suriladi (acc.graceUntil)
  const ratio = f.total > 0 ? due / f.total : 1, dues = (f.dues || []).map(d => (acc?.graceUntil ? { ...d, date: Math.max(d.date, acc.graceUntil) } : d)).sort((a, b) => a.date - b.date);
  let cum = 0, next = null, schedDue = 0;
  for (const d of dues) { cum += (+d.amount || 0) * ratio; if (d.date <= now) schedDue = cum; if (!next && cum > paid + 0.5) next = { date: d.date, amount: Math.round(cum - paid) }; }
  schedDue = Math.min(due, schedDue);
  const color = due <= 0 || remaining <= 0 ? 'green' : paid + 0.5 < schedDue ? 'red' : paid > 0 ? 'amber' : 'gray';
  return { total, discount, due, paid, remaining, pending, color, next: remaining > 0 ? next : null, overdue: Math.max(0, Math.round(schedDue - paid)) };
}
// Bitta talabaning hisobi: toʻlovlari (akademik yil boʻyicha) va imtiyozi umumiy roʻyxatdan tanlanadi
export function accountOf(fees, accs, pays, who, now = Date.now()) {
  const mine = p => p.rid === who.rid || (!!who.uid && p.uid === who.uid);
  return calcAccount(fees, (accs || []).find(mine) || null, (pays || []).filter(p => mine(p) && (!fees?.year || p.year === fees.year)), now);
}

// ---- Murojaat: yagona status nomi va «faol» tushunchasi (hamma rol va hisobotda bir xil) ----
export const reqStatus = r => T.simple[simpleStatus(r)];
// Roʻyxat guruhi — bitta qoida: open — ish davom etyapti; wait — bajarildi, talaba javobi yoki tekshiruv kutilmoqda; closed — tasdiqlangan, 7 kundan keyin oʻzi yopilgan yoki bekor qilingan; rejected — rad etilgan.
// Bosh sahifa, tablar va sonlar shundan olinadi. Avtomatik yopilgan ish faolga qaytmaydi, faqat «Qayta ochish» qaytaradi.
const GROUP = { sent: 'open', accepted: 'open', work: 'open', check: 'wait', confirmed: 'closed', cancelled: 'closed', rejected: 'rejected' };
export const reqGroup = (r, now = Date.now()) => GROUP[simpleStatus(r, now)];
export const isActiveReq = r => ['open', 'wait'].includes(reqGroup(r));
// Bajarilgan ishni tekshirib yopish muddati (oʻtsa murojaat oʻzi yopiladi)
export const checkBy = r => (r.doneAt || 0) + REOPEN_DAYS * DAY;

// ---- Vazifa va roʻyxat uchun bitta filtr qoidasi: «Bugungi ishlar» soni ham, ochilgan sahifa ham shundan sanaydi ----
// l.noFace — talaba Face ID kiritmagan: turniket uni koʻrmaydi, shuning uchun «tashqarida» ham, «kechikdi» ham deyilmaydi
export const leaveLate = (l, now = Date.now()) => l.status === 'approved' && !l.returnedAt && !l.noFace && l.to < now && (!l.gate || !!l.exitAt);
export const leaveUnknown = (l, now = Date.now()) => l.status === 'approved' && !l.returnedAt && !!l.noFace && l.from <= now;
export const leaveOut = (l, now = Date.now()) => l.status === 'approved' && !l.returnedAt && !l.noFace && (l.gate ? !!l.exitAt && now <= l.to : l.from <= now && now <= l.to);
export const GATE_CHECK = ['out_bad', 'late', 'unknown', 'never'];
// Roʻyxatdagi talabalar hozir qayerda (turniket holatidan). Holati noma’lum — alohida, «yoʻq» emas.
// tone: green — hamma ichida, amber — kimdir yoʻq, red — ruxsatsiz tashqarida yoki qaytmagan bor, unk — yoʻgʻi yoʻq, lekin holati noma’lum bor
export function gateSum(list, map) {
  const s = { n: list.length, in: 0, out: 0, unk: 0, bad: 0 };
  for (const r of list) { const p = map?.[r.id]; s[p?.in === true ? 'in' : p?.in === false ? 'out' : 'unk']++; if (['out_bad', 'late'].includes(p?.status)) s.bad++; }
  return { ...s, tone: !s.n ? '' : s.bad ? 'red' : s.out ? 'amber' : s.unk ? 'unk' : 'green' };
}

// ---- Davomat foizi: sahifa, hisobot, grafik va fayllarda yagona hisob ----
// bor ÷ (bor + sababsiz yoʻq + uzrli) × 100. Belgilanmaganlar kirmaydi; belgi boʻlmasa null («—»).
export const attRate = ({ p = 0, a = 0, e = 0 }) => (p + a + e ? p / (p + a + e) * 100 : null);
export const attSum = l => l.reduce((s, x) => ({ p: s.p + (x.p || 0), a: s.a + (x.a || 0), e: s.e + (x.e || 0), u: s.u + (x.u || 0) }), { p: 0, a: 0, e: 0, u: 0 });
export const attMarks = d => { const v = Object.values(d?.marks || {}), n = k => v.filter(x => x === k).length, tot = new Set([...Object.keys(d?.roster || {}), ...Object.keys(d?.marks || {})]).size, r = { p: n('p'), a: n('a'), e: n('e') }; return { ...r, u: Math.max(0, tot - r.p - r.a - r.e) }; };
// Qamrov: davrda nechta kecha bor, nechtasida davomat hujjati bor
export function attCover(from, to, docs, floors, now = Date.now()) {
  const last = [to, dutyDate(now)].sort()[0], nights = last < from ? 0 : Math.round((dayBase(last) - dayBase(from)) / DAY) + 1, have = new Set(docs.map(d => d.date)).size;
  return { nights, have, docs: docs.length, need: nights * floors, text: `${nights} kechadan ${have} tasida davomat bor, ${docs.length} / ${nights * floors} qavat hujjati` };
}

// ---- Hisobot raqamlarini tekshirish (oyna ham, saqlash qatlami ham shuni ishlatadi) ----
// v — yakuniy qiymatlar, touched — oʻzgartirilgan kalitlar. Javob: { kalit: xato matni }
// src — manba qiymatlari: guruhdagi hamma son manbaning oʻzi boʻlsa, tenglik tekshirilmaydi (manbaga qaytarish har doim mumkin)
export function checkReport(v, touched, src = null) {
  const err = {}, T_ = k => touched.includes(k), has = (...k) => k.every(x => v[x] != null) && (!src || k.some(x => v[x] !== (src[x] ?? null))), put = (keys, text) => { const k = [...keys].reverse().find(T_); if (k && !err[k]) err[k] = text; };
  for (const k of touched) { const x = v[k];
    if (typeof x !== 'number' || !Number.isFinite(x)) err[k] = 'Son kiriting';
    else if (k === 'attPct') { if (x < 0 || x > 100) err[k] = '0 dan 100 gacha boʻlsin'; }
    else if (x < 0 || !Number.isInteger(x)) err[k] = 'Manfiy yoki kasr son boʻlmaydi'; }
  if (Object.keys(err).length) return err;
  if (has('cap', 'residents', 'free') && v.cap !== v.residents + v.free) put(['cap', 'residents', 'free'], `Band va boʻsh oʻrin yigʻindisi sigʻimga teng emas: ${v.residents} + ${v.free} = ${v.residents + v.free}, sigʻim ${v.cap}`);
  // Boʻsh xona — hech kim joylashtirilmagan yashash xonasi: har birida kamida bitta boʻsh oʻrin bor
  if (has('free', 'emptyRooms') && v.emptyRooms > v.free) put(['free', 'emptyRooms'], `Boʻsh xonalar boʻsh oʻrinlardan koʻp boʻlmaydi (boʻsh oʻrin ${v.free})`);
  if (has('reqTotal', 'reqDone') && v.reqDone > v.reqTotal) put(['reqTotal', 'reqDone'], `Hal etilgan jami murojaatdan koʻp (${v.reqTotal})`);
  if (has('reqTotal', 'reqDone', 'reqOpen') && v.reqDone <= v.reqTotal && v.reqDone + v.reqOpen > v.reqTotal) put(['reqTotal', 'reqDone', 'reqOpen'], `Hal etilgan va ochiq birga jami murojaatdan koʻp (${v.reqTotal})`);
  if (has('reqOpen', 'reqLate') && v.reqLate > v.reqOpen) put(['reqOpen', 'reqLate'], `Muddati oʻtgan ochiq murojaatdan koʻp (${v.reqOpen})`);
  return err;
}

// ---- HEMIS roʻyxatini qoʻshish: kalit — HEMIS ID. Qayta yuklansa talaba takrorlanmaydi, qoʻlda kiritilgan joylashuv va hisob saqlanadi ----
// Roʻyxatda koʻrinmagan talaba oʻchirilmaydi, faqat soni qaytariladi (qaror xodimniki). Javob: { residents, added, updated, same, missing, bad }
export function mergeHemis(residents, list, { newId, now = Date.now() }) {
  const out = { ...residents }, by = new Map(Object.entries(out).filter(([, r]) => r.hemisId).map(([id, r]) => [String(r.hemisId), id])), seen = new Set(), n = { added: 0, updated: 0, same: 0, missing: 0, bad: 0 };
  for (const x of list || []) {
    const key = String(x?.hemisId || '').trim(), name = String(x?.name || '').trim();
    if (!key || name.length < 3) { n.bad++; continue; }
    if (seen.has(key)) continue; seen.add(key);
    const next = { name, hemisId: key, hemis: { ...(x.hemis || {}) }, ...(x.phone ? { phone: x.phone } : {}) }, id = by.get(key);
    if (!id) { out[newId()] = { patronymic: '', phone: '', uid: null, status: 'active', floor: +x.floor || 0, room: String(x.room || ''), paid: true, addedBy: 'hemis', addedByName: 'HEMIS', addedAt: now, updatedAt: now, ...next }; n.added++; continue; }
    const old = out[id], merged = { ...old, ...next, hemis: { ...(old.hemis || {}), ...next.hemis } };
    if (JSON.stringify(old) === JSON.stringify(merged)) n.same++; else { out[id] = { ...merged, updatedAt: now }; n.updated++; }
  }
  n.missing = [...by.keys()].filter(k => !seen.has(k)).length;
  return { residents: out, ...n };
}

// Roʻyxatdagi ish nomlari: bir xil nom ikki marta kelsa joyi, joyi ham bir xil boʻlsa SD raqami qoʻshiladi
export function reqNames(l, n = 2) {
  const same = (a, f) => l.filter(b => f(b) === f(a)).length > 1, full = r => `${r.title}, ${placeLabel(r)}`;
  return l.slice(0, n).map(r => (!same(r, x => x.title) ? r.title : `${r.title} (${same(r, full) ? reqNo(r) : placeLabel(r)})`)).join(', ') + (l.length > n ? ` va yana ${l.length - n} ta` : '');
}
