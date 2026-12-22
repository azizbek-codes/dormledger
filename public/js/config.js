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

// Kirish sahifasidagi TTJ binosi surati. Rasmni public/img ichiga qoʻying va shu yerga yozing, masalan 'img/bino.jpg'. Boʻsh boʻlsa, oʻrni belgilab koʻrsatiladi.
export const BUILDING_PHOTO = '';
