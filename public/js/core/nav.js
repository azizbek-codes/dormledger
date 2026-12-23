// Menyu tuzilmasi: bitta joy. Chap menyu, sahifa sarlavhasi, boʻlim tablari, «Bosh sahifa › …» yoʻli va brauzer tabi shundan olinadi.
// Boʻlim: [ikonka, nom, [[manzil, tab nomi], …]]. Yangi sahifa qoʻshish: app.js da marshrut + shu yerda kerakli boʻlimga bitta qator.
import { navigationAllowed } from './router.js';
import { modOn, aiOn } from '../data/model.js';

// Har boʻlimning belgisi bitta joyda: menyuda ham, «Barcha boʻlimlar»da ham shu. Ikki boʻlimda bitta belgi ishlatilmaydi.
const ICONS = { '/requests': 'inbox', '/attendance': 'checklist', '/leaves': 'file', '/live': 'inout', '/my-gate': 'inout', '/secret': 'lock', '/reception': 'clock', '/rooms': 'door', '/users': 'users', '/payments': 'wallet', '/inventory': 'box', '/people': 'userCheck', '/contacts': 'phone',
  '/chain': 'fileCheck', '/reports': 'chart', '/history': 'history', '/activity': 'star', '/achievements': 'award', '/forms': 'edit', '/settings': 'settings', '/agent': 'message', '/health': 'activity', '/ttjs': 'building', '/ulanish': 'refresh', '/tasks': 'flag', '/clean': 'brush' };
// Boʻlim yozuvidagi birinchi qiymat faqat bosh manzil («/») uchun kerak: u rolga qarab har xil ish
const HOME = ['home', 'Bosh sahifa', [['/', 'Bosh sahifa']]];
const EVENTS = tabs => ['star', 'Tadbirlar', tabs];
const CONTACT = ['phone', 'Bogʻlanish', [['/contacts', 'Bogʻlanish']]];
const FORMS = ['list', 'Soʻrovnomalar', [['/forms', 'Soʻrovnomalar']]];
const UNIV = (people, chain) => [HOME, ['building', 'TTJlar', [['/ttjs', 'TTJlar'], ['/ulanish', 'Ulanishlar']]], ['users', people, [['/people', people]]], ['chart', 'Hisobotlar', [['/chain', chain]]], ['flag', 'Topshiriqlar', [['/tasks', 'Topshiriqlar']]]];

const SECTIONS = {
  admin: [HOME,
    ['inbox', 'Murojaatlar', [['/requests', 'Oddiy'], ['/secret', 'Maxfiy']]],
    ['calendar', 'Davomat', [['/attendance', 'Davomat']]],
    ['door', 'Kirish-chiqish', [['/live', 'Kirish-chiqish holati'], ['/leaves', 'Kelib-ketish arizalari']]],
    ['users', 'Talabalar', [['/users', 'Roʻyxat'], ['/people', 'Sardorlar'], ['/contacts', 'Bogʻlanish']]],
    ['building', 'Xonalar', [['/rooms', 'Xonalar'], ['/inventory', 'Inventar']]],
    ['wallet', 'Toʻlovlar', [['/payments', 'Toʻlovlar']]],
    ['chart', 'Hisobotlar', [['/reports', 'Tayyorlash'], ['/chain', 'Rahbariyatga yuborish'], ['/history', 'Oʻzgarishlar tarixi']]],
    EVENTS([['/activity', 'Faollik'], ['/forms', 'Soʻrovnomalar'], ['/reception', 'Qabul']]),
    ['settings', 'Sozlamalar', [['/settings', 'Sozlamalar'], ['/agent', 'Yordamchi'], ['/health', 'Tizim holati']]]],
  student: [HOME,
    ['inbox', 'Murojaatlar', [['/requests', 'Murojaatlar']]],
    ['calendar', 'Davomat', [['/attendance', 'Kalendar'], ['/my-gate', 'Kirish-chiqish']]],
    ['file', 'Arizalar', [['/leaves', 'Arizalar']]],
    ['wallet', 'Toʻlovlar', [['/payments', 'Toʻlovlar']]],
    EVENTS([['/activity', 'Faollik'], ['/achievements', 'Yutuqlar'], ['/forms', 'Soʻrovnomalar']]),
    CONTACT],
  leader: [HOME, ['calendar', 'Davomat', [['/attendance', 'Davomat']]], ['door', 'Kirish-chiqish', [['/live', 'Hozirgi holat']]], ['inbox', 'Murojaatlar', [['/requests', 'Murojaatlar']]], EVENTS([['/activity', 'Faollik'], ['/forms', 'Soʻrovnomalar']]), CONTACT],
  binobon: [HOME, ['inbox', 'Murojaatlar', [['/requests', 'Murojaatlar']]], ['box', 'Inventar', [['/inventory', 'Inventar']]], ['users', 'Ishchilar', [['/people', 'Ishchilar']]], CONTACT],
  guard: [['inout', 'Kirish-chiqish', [['/', 'Kirish-chiqish']]], ['inbox', 'Vazifalar', [['/requests', 'Vazifalar']]], FORMS, CONTACT],
  tech: [['inbox', 'Vazifalar', [['/', 'Vazifalar']]], FORMS, CONTACT],
  cleaner: [['inbox', 'Vazifalar', [['/', 'Vazifalar']]], ['brush', 'Tozalik tekshiruvi', [['/clean', 'Tozalik tekshiruvi']]], FORMS, CONTACT],
  ombud: [['lock', 'Maxfiy murojaatlar', [['/', 'Maxfiy murojaatlar']]]],
  dean: [['file', 'Arizalar', [['/', 'Arizalar']]]],
  super: UNIV('Xodimlar', 'Tasdiqlash'), uadmin: UNIV('Xodimlar', 'Tasdiqlash'),
  curator: UNIV('TTJ rahbarlari', 'Tekshirish'), prorector: UNIV('Xodimlar', 'Tasdiqlangan'),
};
// Menyuda yoʻq, lekin ochiladigan sahifalar (header va profil menyusidan)
export const EXTRA = [['/search', 'search', 'Qidiruv'], ['/notifications', 'bell', 'Bildirishnomalar'], ['/profile', 'user', 'Profil'], ['/help', 'info', 'Qoʻllanma'], ['/install', 'smartphone', 'Ilovani oʻrnatish']];
// Menyuda emas, «Barcha boʻlimlar»da turadi: superadmin va admin nazorati
const CONTROL = [['/tarix', 'history', 'Toʻliq tarix'], ['/savatcha', 'trash', 'Oʻchirilgan yozuvlar'], ['/platforma', 'alert', 'Platforma rejimi']];
const ALIAS = { dean: { '/leaves': '/' }, ombud: { '/secret': '/' }, tech: { '/requests': '/' }, cleaner: { '/requests': '/' } };
const PARENT = [[/^\/r\//, '/requests'], [/^\/new$/, '/requests'], [/^\/records$/, '/'], [/^\/ttj\//, '/ttjs'], [/^\/student\//, '/users'], [/^\/room\//, '/rooms']];

export const allowed = (path, u) => navigationAllowed(path, u.role, modOn, u) && (path !== '/agent' || aiOn() || u.actAs === 'super');
export function sections(u) {
  return (SECTIONS[u.role] || [HOME]).map(([ic, name, tabs]) => ({ icon: tabs[0][0] === '/' ? ic : ICONS[tabs[0][0]] || ic, name, tabs: tabs.filter(([p]) => allowed(p, u)).map(([p, l]) => [p, u.superAs && p === '/people' ? 'Xodimlar' : l]) })).filter(s => s.tabs.length);
}
// Joriy manzil qaysi boʻlimda: { section, tab, exact } — exact: aynan menyudagi sahifa (ichki sahifa emas)
export function locate(path, u) {
  const list = sections(u), find = p => { const q = ALIAS[u.role]?.[p] || p; for (const s of list) { const t = s.tabs.find(([x]) => x === q); if (t) return { section: s, tab: t }; } return null; };
  const hit = find(path); if (hit) return { ...hit, exact: true };
  const par = PARENT.find(([rx]) => rx.test(path)), up = par && (find(par[1]) || (par[1] === '/users' && find('/attendance')) || find('/'));
  return up ? { ...up, exact: false } : { section: null, tab: null, exact: false, extra: [...EXTRA, ...CONTROL].find(([p]) => p === path) };
}
// «Barcha boʻlimlar» kataklari: guruh va undagi tartib. Roʻyxatda yoʻq sahifa ikkinchi guruh oxiriga tushadi, yoʻqolib qolmaydi.
const GROUPS = [['Kundalik ishlar', ['/requests', '/attendance', '/leaves', '/live', '/secret', '/reception']], ['TTJ boshqaruvi', ['/rooms', '/users', '/payments', '/inventory', '/people', '/contacts']],
  ['Hisobot va nazorat', ['/chain', '/reports', '/history']], ['Tadbirlar va soʻrovnomalar', ['/activity', '/forms']], ['Tizim', ['/settings', '/agent', '/health']]];
// Tab nomi guruh ichida tushunarli, lekin alohida katakda yetarli emas: toʻliq nomi
const FULL = { Oddiy: 'Murojaatlar', Maxfiy: 'Maxfiy murojaatlar', Roʻyxat: 'Talabalar', Tayyorlash: 'Hisobot tayyorlash', Qabul: 'Tarbiyachi qabuli', Faollik: 'Tadbirlar', Kalendar: 'Davomat', Tasdiqlash: 'Hisobotlarni tasdiqlash', Tekshirish: 'Hisobotlarni tekshirish', Tasdiqlangan: 'Tasdiqlangan hisobotlar' };
// Hamma ochiladigan sahifalar («Barcha boʻlimlar» sahifasi va sinov uchun): [[guruh, [[manzil, ikonka, nom]]]]. Bosh sahifa menyuda.
export function menuGroups(u) {
  const all = sections(u).flatMap(s => s.tabs.map(([p, l]) => [p, ICONS[p] || s.icon, FULL[s.tabs.length > 1 ? l : s.name] || (s.tabs.length > 1 ? l : s.name)])).filter(([p, , l]) => p !== '/' || l !== 'Bosh sahifa');
  // Sahifasi oz rolda guruhlarga boʻlinmaydi: bitta katakli guruh qolmasin
  const at = p => GROUPS.findIndex(([, l]) => l.includes(p)), groups = all.length <= 10 ? [['Ish boʻlimlari', all]]
    : GROUPS.map(([name, l], i) => [name, [...l.map(p => all.find(x => x[0] === p)).filter(Boolean), ...(i === 1 ? all.filter(([p]) => at(p) < 0) : [])]]);
  return [...groups, ['Nazorat', CONTROL.filter(([p]) => allowed(p, u))], ['Qidiruv va profil', EXTRA.filter(([p]) => allowed(p, u))]].filter(([, l]) => l.length);
}
