// Rasmni brauzerda kichraytirish: uzun tomoni 1280px, JPEG. Natija ~450 KB dan oshmaydi
// (bepul Spark tarifida rasm Firestore hujjatida saqlanadi, hujjat chegarasi 1 MB).
const MAX_IN = 15 * 1024 * 1024;
const LIMIT = 450_000; // base64 belgilar soni

// opts: { side, limit } — profil rasmi uchun kichikroq (256px, ~40 ming belgi).
export async function compress(file, opts = {}) {
  if (!file || !/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || '')) {
    throw new Error('Faqat rasm fayllarini yuklash mumkin (JPG, PNG, WEBP).');
  }
  if (file.size > MAX_IN) throw new Error('Rasm juda katta (15 MB dan ortiq).');
  const img = await load(file);
  const LIM = opts.limit || LIMIT;
  let side = opts.side || 1280, q = 0.75, out = '';
  for (let i = 0; i < 6; i++) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q);
    if (out.length <= LIM) return out;
    side = Math.round(side * 0.8); q = Math.max(0.5, q - 0.07);
  }
  if (out.length > LIM) throw new Error('Rasmni siqib boʻlmadi. Boshqa rasm tanlang.');
  return out;
}

function load(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Rasmni oʻqib boʻlmadi. Boshqa formatdagi rasmni tanlang.')); };
    img.src = url;
  });
}
