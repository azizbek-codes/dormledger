// «Qoʻllanma»: har rol faqat oʻz ishlarini koʻradi. Ish nomi, qadamlari va oʻsha sahifaga havola.
import { h } from '../core/dom.js';
import { setTitle, pageHead } from '../core/ui.js';
import { roleLabel } from '../data/model.js';

// [ish nomi, havola, tugma, qadamlar]
const REPORT_IN = 'Hisobotlar jadvalidan kerakli TTJ qatorini oching.';
const G = {
  prorector: [
    ['TTJlar holatini koʻrish', '/', 'Bosh sahifani ochish', ['Yuqoridan davrni tanlang: bugun, oy, chorak yoki oʻzingiz belgilagan sana.', 'Barcha TTJlar bitta jadvalda, raqam tartibida turadi.', 'Me’yorida: ijro 80% va undan yuqori. E’tibor kerak: 65–80%. Muammoli: 65% dan past yoki 5 va undan koʻp murojaat kechikkan.', 'Jadvalga boshlanishi ham, tugashi ham davrga tushgan, admin tasdiqlagan hisobotlar kiradi. Bir kun ikki marta sanalmaydi.', 'TTJ nomini bosing: muammo, mas’ul, muddat va kerakli qaror ochiladi.', '«Tasdiqlanmagan» TTJ sababi bilan shu jadvalda turadi, raqamlari jamiga qoʻshilmaydi.']],
    ['Topshiriq berish', '/tasks', 'Topshiriqlarni ochish', ['«Yangi topshiriq» tugmasini bosing.', 'Kimga, qaysi TTJ, vazifa va muddatni kiriting.', 'Natija kelgach, «Tekshirish kerak» boʻlimida tasdiqlang yoki qaytaring.']],
    ['Davr boʻyicha xulosa yozish', '/', 'Bosh sahifani ochish', ['Pastdagi «Davr boʻyicha xulosa» qatorini oching.', 'Xulosani yozib, «Xulosani saqlash» tugmasini bosing.']],
  ],
  uadmin: [
    ['Hisobotni tasdiqlash', '/chain', 'Hisobotlarni ochish', ['«Tekshiruvni kutmoqda» boʻlimidagi hisobotni oching.', 'Raqam xato boʻlsa, «Hisobotni tahrirlash»ni bosing: bir nechta raqamni birga oʻzgartirib, asosini yozing.', '«Oldindan koʻrish va tasdiqlash» tugmasini bosing. Shundan keyin prorektor koʻradi.']],
    ['Raqam ortidagi roʻyxatni koʻrish', '/', 'Bosh sahifani ochish', ['Jadvaldagi istalgan sonni bosing.', 'Aynan shu songa kirgan talabalar, xonalar yoki murojaatlar ochiladi.', 'Roʻyxatni CSV faylga yuklab olish mumkin.']],
    ['Yangi xodim yoki dekanga kirish ochish', '/people', 'Xodimlarni ochish', ['«Yangi xodim» tugmasini bosing.', 'Lavozim, ism va emailni kiriting. Dekan uchun fakultetni ham tanlang.', '«Taklif yuborish»ni bosib, tasdiqlang. Xat 7 kun amal qiladi.', 'Xodim xatdagi «Saytga kirish»ni bosib, parolni oʻzi qoʻyadi.', 'Kelmagan boʻlsa: «Kutilmoqda» boʻlimida «Qayta yuborish».']],
    ['Oʻchirilgan yozuvni tiklash', '/', 'Bosh sahifani ochish', ['Sahifa oxirida «Oʻchirilgan yozuvlar»ni oching.', 'Kerakli yozuvda «Tiklash»ni bosing.']],
    ['Yangi TTJ qoʻshish', '/ttjs', 'TTJlarni ochish', ['«Yangi TTJ» tugmasini bosing.', 'Qavatlar, xonalar va oʻrinlar sonini kiriting.', 'Keyin shu TTJga tarbiyachi biriktiring.']],
  ],
  curator: [
    ['Hisobotni tekshirish', '/chain', 'Hisobotlarni ochish', [REPORT_IN, 'Toʻgʻri boʻlsa, «Adminga yuborish» tugmasini bosing.', 'Xato boʻlsa, sababini yozib, tarbiyachiga qaytaring.']],
    ['Yigʻma hisobot tayyorlash', '/chain', 'Hisobotlarni ochish', ['«Yigʻma hisobot tayyorlash» tugmasini bosing.', 'Barcha TTJ raqamlari bitta jadvalda chiqadi. Kelmagan TTJ alohida yoziladi.', 'Umumiy xulosani yozib, adminga yuboring.']],
    ['Tarbiyachi va binobon tayinlash', '/people', 'Rahbarlarni ochish', ['«Yangi xodim» tugmasini bosing.', 'TTJ va lavozimni tanlang, ism va emailni kiriting.', '«Taklif yuborish»ni bosing. Xodim parolni oʻzi qoʻyadi.']],
  ],
  dean: [
    ['Arizani koʻrib chiqish', '/', 'Arizalarni ochish', ['Talaba qatorini bosing: ariza matni, telefon va tarix ochiladi.', '«Tasdiqlash», «Aniqlashtirishga qaytarish» yoki «Rad etish» tugmasini tanlang.', 'Qaytarish va rad etishda sabab yoziladi. Talaba natijani darhol koʻradi.']],
    ['Qaytmagan talabalarni koʻrish', '/', 'Arizalarni ochish', ['«Qaytmaganlar» boʻlimini oching.', 'Telefon raqamini bosib, qoʻngʻiroq qiling.']],
  ],
  admin: [
    ['Kunni boshlash', '/', 'Bugungi ishlarni ochish', ['«Bugungi ishlar» roʻyxatini yuqoridan pastga bajaring.', 'Muddati oʻtgan ishlar birinchi turadi, muddati qizil yozilgan.']],
    ['Davomatni tekshirish', '/attendance', 'Davomatni ochish', ['Qavatni bosing, belgilarni koʻring.', 'Uzrli sababi bor talabani «U» bilan belgilang.', 'Toʻgʻri boʻlsa, «Tasdiqlash» tugmasini bosing yoki sardorga qaytaring.']],
    ['Rahbariyatga hisobot yuborish', '/chain', 'Hisobot yuborish', ['«Yangi hisobot» tugmasini bosib, davrni tanlang. Raqamlar oʻzi hisoblanadi.', 'Muammo va kerakli yordamni yozing.', 'Mas’ul shaxsga yuboring. Qaytarilsa, sababini shu yerda koʻrasiz.']],
    ['Hisobotni fayl qilib olish', '/reports', 'Hisobot tayyorlash', ['Davr va hisobot turini tanlang.', '«Hisobotni tayyorlash» tugmasini bosing.', 'PDF, Word, Excel yoki CSV shaklida oling.']],
    ['Talabani xonaga joylash yoki koʻchirish', '/rooms', 'Xonalarni ochish', ['«Boʻsh oʻrin bor» ni bosing: mos xonalar ajralib turadi.', 'Xonani, keyin «Talaba joylashtirish» ni bosing.', 'Koʻchirish uchun xona sahifasida talaba yonidagi «⋯» → «Koʻchirish».']], ['Bitta talaba haqida hammasi', '/users', 'Talabalarni ochish', ['Talaba qatorini bosing.', 'Davomat, toʻlov, murojaat, kelib-ketish va tarix alohida tablarda.']],
  ],
  binobon: [
    ['Ishni ustaga biriktirish', '/requests', 'Murojaatlarni ochish', ['Murojaat qatorini oching.', '«Biriktirish» orqali ustani tanlang.', 'Usta ishni tugatgach, tekshirib, «Tekshirildi va yopildi» tugmasini bosing.']],
    ['Material soʻrovlarini koʻrish', '/', 'Bosh sahifani ochish', ['«Murojaatlarning ish bosqichlari» qatorini oching.', '«Material kutmoqda» sonini bosing.']],
    ['Ishchi qoʻshish', '/people', 'Ishchilarni ochish', ['«Yangi xodim» tugmasini bosing.', 'Lavozim, ism va emailni kiriting.', '«Taklif yuborish»ni bosing. Emaili yoʻq boʻlsa, boʻsh qoldiring: ishchi roʻyxatda turadi, saytga kirmaydi.']],
  ],
  leader: [
    ['Kechki davomat', '/attendance', 'Davomatni ochish', ['Davomat 22:00 da ochiladi.', 'Xonani bosing. Talaba bor boʻlsa «+», yoʻq boʻlsa «−» belgilang.', '«Davomatni saqlash va yuborish» tugmasini bosing.', 'Qaytarilsa, sababini oʻqib, tuzatib qayta yuboring.']],
    ['Qavatdagi murojaatlar', '/requests', 'Murojaatlarni ochish', ['Roʻyxatdan murojaatni oching.', 'Kim bajarayotgani va muddatini koʻring.']],
  ],
  tech: [
    ['Vazifani bajarish', '/', 'Vazifalarni ochish', ['Yangi vazifada «Qabul qilish» tugmasini bosing.', 'Ish boshlanganda «Ishni boshladim» tugmasini bosing.', 'Tugagach, «Bajarildi» tugmasini bosib, nima qilinganini yozing.']],
    ['Material kerak boʻlsa', '/', 'Vazifalarni ochish', ['Vazifani oching va «Material kerak» tugmasini bosing.', 'Nima va qancha kerakligini yozing. Soʻrov binobonga boradi.']],
  ],
  guard: [
    ['Kirish-chiqishni kuzatish', '/', 'Lentani ochish', ['Qizil belgili yozuvga e’tibor bering.', 'Shubha boʻlsa, «Tekshiruvga yuborish» tugmasini bosing.']],
    ['Mehmonni yozish', '/', 'Mehmonlarni ochish', ['«Mehmonlar» boʻlimini oching.', 'Ism, hujjat va kimga kelganini yozing.', 'Ketganda «Chiqdi» tugmasini bosing.']],
    ['Turniket ishlamasa', '/', 'Qoʻlda oʻtkazish', ['«Qoʻlda oʻtkazish» boʻlimini oching.', 'Sababni tanlang, talabani toping.', '«Kirdi» yoki «Chiqdi» tugmasini bosing.']],
  ],
  student: [
    ['Murojaat yuborish', '/new', 'Murojaat yuborish', ['Nima boʻlganini va joyini tanlang.', 'Qisqa yozing, xohlasangiz rasm qoʻshing.', 'Yuboring. Holati «Murojaatlar» boʻlimida koʻrinadi.', 'Ish tugagach, natijani tasdiqlang yoki qayta oching.']],
    ['Kelib-ketish arizasi', '/leaves', 'Ariza yozish', ['«Ariza yozish» tugmasini bosing.', 'Ketish va qaytish vaqtini, maqsadni kiriting.', 'Tayyor matnni tekshirib, dekanga yuboring.']],
    ['Davomatimni koʻrish', '/attendance', 'Davomatni ochish', ['Kalendarda kunlar belgilangan.', 'Xato koʻrsangiz, davomat boʻyicha murojaat yuboring.']],
    ['Mas’ullar telefoni', '/contacts', 'Bogʻlanishni ochish', ['Kerakli xodimni toping.', 'Raqamini bosib qoʻngʻiroq qiling.']],
  ],
  ombud: [['Maxfiy murojaatga javob berish', '/', 'Murojaatlarni ochish', ['Murojaatni oching.', 'Javob yozib yuboring. Uni faqat murojaat egasi koʻradi.']]],
};
G.super = [...G.uadmin, ['Texnik boshqaruv', '/', 'Bosh sahifani ochish', ['Sahifa pastidagi «Texnik boshqaruv» qatorini oching.', 'Qurilmalar, zaxira nusxa va ulanishlar shu yerda.', 'Kim nimani oʻzgartirgani «Oʻzgarishlar jurnali»da turadi.']]];
G.cleaner = [G.tech[0], ['Xona tozaligini belgilash', '/clean', 'Tozalikni ochish', ['Qavatni tanlang va xonani bosing.', 'Holatini tanlab saqlang.']]];

export default function help({ S }) {
  setTitle('Qoʻllanma');
  const u = S.user, list = G[u.role] || [];
  return h('div', { class: 'stack' }, pageHead('Qoʻllanma', h('span', { class: 'updated' }, roleLabel(u))),
    h('div', { class: 'guide' }, list.map(([name, url, label, steps], i) => h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, name)),
      h('div', { class: 'card-b stack' }, h('ol', { class: 'guide-steps' }, steps.map(s => h('li', null, s))), h('div', null, h('a', { class: 'btn btn-ghost', href: '#' + url }, label)))))));
}
