// Firebase veb-ilova sozlamasi (loyiha: smart-dormitory-uz). Bu kalitlar maxfiy emas: himoya firestore.rules faylida.
export const FIREBASE = {
  apiKey: 'AIzaSyCKWrxa_zDykzmrYgSWolEtgyvPdRBfTdM',
  authDomain: 'smart-dormitory-uz.firebaseapp.com',
  projectId: 'smart-dormitory-uz',
  storageBucket: 'smart-dormitory-uz.firebasestorage.app',
  messagingSenderId: '902074055428',
  appId: '1:902074055428:web:b664ed6c703524ec45ae51',
};

// Sinov uchun: manzil oxiriga ?demo qoʻshilsa, haqiqiy bazaga tegmasdan namuna ma’lumot bilan ishlaydi.
export const DEMO = new URLSearchParams(location.search).has('demo') || !FIREBASE;

// 9 ta TTJli yangi tuzilish haqiqiy bazaga hali ulanmagan. Ulangach true qilinadi: shunda kirish sahifasi ochiladi.
// Hozir ?demo siz ochilgan sayt namunaga yoʻnaltiruvchi sahifani koʻrsatadi (ishlamaydigan kirish formasi chiqmasin).
export const LIVE_READY = false;

// Kirish sahifasidagi TTJ binosi surati: public/img ichidagi fayllar. big — kompyuter (chap tomon, tik), small — telefon va planshet (yuqorida, yotiq).
// big boʻsh boʻlsa, surat oʻrnida gerb bilan toza fon chiqadi.
export const BUILDING_PHOTO = { big: '', small: '' };

// Kirish sahifasi pastidagi versiya va yangilangan sana. Har nashrda qoʻlda yangilanadi.
export const VERSION = { n: '0.8.1', date: '23.12.2026' };

// Xodimlar kirishi serveri (worker/kirish.js) manzili. Boʻsh boʻlsa, haqiqiy rejimda taklif va bloklash ishlamaydi.
export const STAFF_API = '';
