// Oʻzbekcha (lotin) lugʻat. Rus va ingliz tili qoʻshilganda shu tuzilishda ru.js va en.js yoziladi.
// Harflar: oʻ gʻ (U+2018), tutuq belgisi ’ (U+2019), qoʻshtirnoq «».
import { names } from '../data/holat.js';
export default {
  app: { name: 'TTJ boshqaruvi', sub: 'TTJ boshqaruvi' },

  roles: {
    student: 'Talaba', leader: 'Qavat sardori', head: 'Koordinator (umumiy qavat sardori)',
    admin: 'Tarbiyachi', binobon: 'Binobon', tech: 'Usta', cleaner: 'Farrosh', guard: 'Qorovul', ombud: 'Mustaqil mas’ul shaxs',
    super: 'Superadmin', uadmin: 'Admin', prorector: 'Prorektor', dean: 'Dekan', curator: 'Mas’ul shaxs',
  },
  userStatus: names('user'),

  status: {
    new: 'Yuborildi', queued: 'Qabul qilindi', progress: 'Qabul qilindi',
    done: 'Bajarildi', rejected: 'Rad etildi', cancelled: 'Bekor qilindi',
  },

  // Talaba koʻradigan 3 ta asosiy status (+ rad etilgan / bekor qilingan)
  simple: names('req'),
  simpleHint: {
    sent: 'Mas’ul xodim hali qabul qilmagan', accepted: 'Xodim qabul qilgan, ish hali boshlanmagan', work: 'Xodim ishni boshlagan', check: 'Xodim bajarildi deb belgiladi, natijani tekshirib yopish kerak',
    confirmed: 'Muammo hal qilingan va tasdiqlangan', rejected: 'Sababi izohda yozilgan', cancelled: 'Talaba bekor qilgan',
  },
  att: names('mark'),
  attState: names('att'),

  urgency: { low: 'Kutsa boʻladi', normal: 'Oddiy', urgent: 'Shoshilinch' },
  urgencyHint: { low: '7 kun ichida', normal: '3 kun ichida', urgent: '24 soat ichida' },

  cats: {
    electric: 'Elektr energiyasi', water: 'Suv ta’minoti', heating: 'Isitish tizimi',
    internet: 'Internet va Wi‑Fi', doors: 'Eshik va derazalar', furniture: 'Mebel va jihozlar',
    sanitary: 'Sanitariya', cleaning: 'Tozalik', kitchen: 'Oshxona jihozi', security: 'Xavfsizlik',
    noise: 'Shovqin va tartib', conflict: 'Talabalar oʻrtasidagi muammo',
    admin_complaint: 'Ma’muriyatga shikoyat', idea: 'Taklif va tashabbus', other: 'Boshqa murojaat', attendance: 'Davomat boʻyicha e’tiroz',
  },
  catExample: {
    electric: 'Masalan: chiroq yonmayapti', water: 'Masalan: kran oqyapti', heating: 'Masalan: batareya sovuq',
    internet: 'Masalan: Wi‑Fi ulanmayapti', doors: 'Masalan: eshik qulfi buzilgan', furniture: 'Masalan: karavot singan',
    sanitary: 'Masalan: hojatxona ishlamayapti', cleaning: 'Masalan: koridor tozalanmagan', kitchen: 'Masalan: plita ishlamayapti',
    security: 'Masalan: kirish eshigi ochiq qolmoqda', noise: 'Masalan: kechasi shovqin', conflict: 'Vaziyatni qisqa yozing',
    admin_complaint: 'Shikoyat mavzusi', idea: 'Taklifingiz mavzusi', other: 'Murojaat mavzusi', attendance: 'Qaysi sana va nima xato',
  },

  areas: {
    corridor: 'Koridor', kitchen: 'Oshxona', bath: 'Hojatxona va dush', laundry: 'Kir yuvish xonasi',
    entrance: 'Kirish va vestibyul', hall: 'Zal yoki oʻquv xonasi', yard: 'Hovli', other: 'Boshqa joy',
  },

  // Timeline va lenta matnlari (event.type boʻyicha)
  events: {
    created: 'Murojaat yuborildi', assign: 'Mas’ul xodimga biriktirildi', accept: 'Xodim murojaatni qabul qildi',
    start: 'Ish boshlandi', done: 'Muammo hal qilindi', pause: 'Ish vaqtincha toʻxtatildi', verify: 'Tekshirildi va yopildi', material: 'Material kerak', resume: 'Ish davom ettirildi', confirm: 'Talaba natijani tasdiqladi',
    reopen: 'Murojaat qayta ochildi', reject: 'Murojaat rad etildi', cancel: 'Murojaat bekor qilindi',
    comment: 'Izoh', setStatus: 'Holat oʻzgartirildi', setUrgency: 'Muhimlik oʻzgartirildi',
  },
  steps: ['Yuborildi', 'Qabul qilindi', 'Tasdiqlandi'],

  months: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],

  errors: {
    'auth/invalid-credential': 'Email yoki parol notoʻgʻri.',
    'auth/wrong-password': 'Email yoki parol notoʻgʻri.',
    'auth/user-not-found': 'Bu email bilan hisob topilmadi.',
    'auth/email-already-in-use': 'Bu email bilan hisob allaqachon bor. «Kirish» sahifasidan kiring.',
    'auth/weak-password': 'Parol kamida 8 belgidan iborat boʻlsin.',
    'auth/invalid-email': 'Email manzili notoʻgʻri yozilgan.',
    'auth/too-many-requests': 'Juda koʻp urinish boʻldi. Bir necha daqiqadan keyin qayta urinib koʻring.',
    'auth/network-request-failed': 'Internet aloqasi yoʻq. Ulanishni tekshirib, qayta urinib koʻring.',
    'permission-denied': 'Bu amalga ruxsatingiz yoʻq yoki ma’lumot notoʻgʻri.',
    'unavailable': 'Server bilan aloqa yoʻq. Internetni tekshiring.',
    'quota': 'Qurilma xotirasi toʻldi. Rasmlar sonini kamaytiring.',
    'too-fast': 'Murojaatlar orasida kamida 1 daqiqa boʻlsin. Birozdan keyin yuboring.',
    'bad-invite': 'Taklif kodi notoʻgʻri, muddati oʻtgan yoki allaqachon ishlatilgan.',
    'not-invited': 'Bu emailga hali kirish berilmagan. Sizni qoʻshadigan rahbaringizdan emailingizni tizimga kiritishini soʻrang.',
    'grant-exists': 'Bu emailga allaqachon kirish berilgan.',
    'one-per-ttj': 'Bu TTJda bu lavozimda xodim allaqachon bor.',
    'hemis/invalid': 'HEMIS login yoki parol notoʻgʻri.',
    'hemis/no-placement': 'Siz TTJ bazasida yoʻqsiz: yoʻllanma yoki toʻlov topilmadi. TTJ boʻyicha admin bilan bogʻlaning.',
    'default': 'Xatolik yuz berdi. Sahifani yangilab, qayta urinib koʻring.',
  },
};
