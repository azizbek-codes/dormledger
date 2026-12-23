// Holatlar lugʻati: har holatning nomi va rangi FAQAT shu yerda. Sahifalar `holat(guruh, kalit)` yoki `pillOf(guruh, kalit)` orqali oladi.
// Ranglar ma’nosi: gray — yangi, yuborilgan, neytral; blue — jarayonda; amber — kimdir harakat qilishi kerak; green — yakunlangan, joyida; red — faqat muddati oʻtgan yoki xavf.
export const HOLAT = {
  // Murojaat (talaba va xodim koʻradigan yagona koʻrinish)
  req: { sent: ['Yuborildi', 'gray'], accepted: ['Qabul qilindi', 'blue'], work: ['Ish jarayonida', 'blue'], check: ['Tasdiq kutilmoqda', 'amber'], confirmed: ['Tasdiqlandi', 'green'], rejected: ['Rad etildi', 'gray'], cancelled: ['Bekor qilindi', 'gray'] },
  // Bir kechalik davomat belgisi va qavat davomatining holati
  mark: { p: ['Mavjud', 'green'], a: ['Mavjud emas', 'red'], e: ['Uzrli', 'blue'], u: ['Belgilanmagan', 'gray'] },
  att: { none: ['Boshlanmagan', 'gray'], progress: ['Qoralama, yuborilmagan', 'gray'], submitted: ['Yuborilgan', 'blue'], approved: ['Tasdiqlangan', 'green'], late: ['Muddati oʻtgan', 'red'], returned: ['Sardorga qaytarilgan', 'amber'] },
  // Turniket
  gate: { in: ['TTJ binosida', 'green'], out: ['Tashqarida', 'gray'], out_ok: ['Tashqarida, ruxsatli', 'blue'], out_bad: ['Ruxsatsiz tashqarida', 'red'], late: ['Qaytmagan', 'red'], never: ['Yozuv yoʻq', 'amber'], unknown: ['Holati noma’lum', 'amber'], manual: ['Qoʻlda tasdiqlangan', 'gray'] },
  // Kelib-ketish arizasi
  leave: { pending: ['Kutilmoqda', 'amber'], approved: ['Tasdiqlangan', 'green'], rejected: ['Rad etilgan', 'gray'], info: ['Aniqlashtirish kerak', 'amber'], cancelled: ['Bekor qilingan', 'gray'], back: ['Qaytgan', 'green'], late: ['Qaytmagan', 'red'], away: ['Tashqarida, ruxsatli', 'blue'], wait: ['Hali chiqmagan', 'gray'], unknown: ['Holati noma’lum', 'amber'] },
  // Toʻlov hisobi va kvitansiya
  pay: { green: ['Toʻliq toʻlangan', 'green'], amber: ['Qisman toʻlangan', 'amber'], red: ['Toʻlov muddati oʻtgan', 'red'], gray: ['Muddati hali kelmagan', 'gray'] },
  receipt: { pending: ['Tekshiruvda', 'amber'], confirmed: ['Tasdiqlangan', 'green'], rejected: ['Rad etilgan', 'amber'], cancelled: ['Bekor qilingan', 'gray'] },
  // Hisobot bosqichi
  report: { none: ['Yuborilmagan', 'gray'], draft: ['Qoralama', 'gray'], curator: ['Mas’ul shaxsda', 'blue'], admin: ['Adminda', 'blue'], returned_t: ['Tarbiyachiga qaytarilgan', 'amber'], returned_c: ['Mas’ul shaxsga qaytarilgan', 'amber'], approved: ['Tasdiqlangan', 'green'], revising: ['Tuzatish koʻrilmoqda', 'blue'] },
  // Prorektor panelida TTJ holati
  ttj: { ok: ['Me’yorida', 'green'], warn: ['E’tibor kerak', 'amber'], bad: ['Muammoli', 'red'], none: ['Tasdiqlanmagan', 'gray'], partial: ['Davrdan keyin', 'gray'] },
  task: { new: ['Yangi', 'gray'], progress: ['Ijroda', 'blue'], review: ['Tekshirish kerak', 'amber'], returned: ['Qaytarilgan', 'amber'], done: ['Bajarildi', 'green'] },
  priority: { high: ['Muhim', 'amber'], normal: ['Oddiy', 'gray'], low: ['Past', 'gray'] },
  inv: { ok: ['Yaxshi', 'green'], fix: ['Ta’mirlash kerak', 'amber'], fixing: ['Ta’mirlanmoqda', 'blue'], bad: ['Yaroqsiz', 'amber'], written: ['Hisobdan chiqarilgan', 'gray'] },
  appt: { booked: ['Kutilmoqda', 'amber'], confirmed: ['Tasdiqlangan', 'green'], proposed: ['Boshqa vaqt taklif qilingan', 'amber'], declined: ['Tarbiyachi bekor qilgan', 'gray'], cancelled: ['Bekor qilingan', 'gray'] },
  secret: { new: ['Yuborildi', 'gray'], read: ['Koʻrildi', 'blue'], replied: ['Javob berildi', 'green'], cancelled: ['Bekor qilingan', 'gray'] },
  form: { draft: ['Qoralama', 'gray'], open: ['Ochiq', 'blue'], closed: ['Yopilgan', 'gray'], archived: ['Arxivda', 'gray'] },
  user: { active: ['Faol', 'green'], pending: ['Tasdiq kutilmoqda', 'amber'], unverified: ['Email tasdiqlanmagan', 'amber'], blocked: ['Bloklangan', 'gray'], waiting: ['Kutilmoqda', 'amber'], expired: ['Taklif muddati oʻtgan', 'amber'], cancelled: ['Taklif bekor qilingan', 'gray'], nologin: ['Kirish berilmagan', 'gray'], revoked: ['Kirishi yopilgan', 'gray'], left: ['Chiqib ketgan', 'gray'], archived: ['Arxivda', 'gray'] },
};
export const holat = (g, k) => HOLAT[g]?.[k] || [String(k ?? '—'), 'gray'];
export const names = g => Object.fromEntries(Object.entries(HOLAT[g]).map(([k, v]) => [k, v[0]]));
