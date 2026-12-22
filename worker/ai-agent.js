// Smart Dormitory — mudir yordamchisi uchun bepul AI server (Cloudflare Workers, bepul tarif).
// Vazifasi: mudirning o‘zbekcha matnini amallar ro‘yxatiga (JSON) aylantirish. O‘zi hech narsani o‘zgartirmaydi:
// amallarni saytda mudir ko‘rib, tasdiqlaydi va o‘z huquqi bilan bajaradi (firestore.rules tekshiradi).
//
// Sozlamalar (Cloudflare → Worker → Settings → Variables):
//   GEMINI_KEY      — Secret (shifrlangan). Google AI Studio’dan olingan bepul kalit. Hech qayerga yozilmaydi.
//   PROJECT_ID      — smart-dormitory-uz
//   ALLOWED_ORIGINS — https://smart-dormitory-uz.web.app,https://smart-dormitory-uz.firebaseapp.com
//   MODEL           — ixtiyoriy. Bo‘lmasa: gemini-4-hydrogen (AI Studio’da bepul model nomini tekshiring)

const ACTIONS_DOC = `
Amallar (faqat shular, boshqasi yo‘q):
- {"t":"resident.add","name":"Ism Familiya","patronymic":"","room":"305","phone":""}  — talabani xonaga qo‘shish
- {"t":"resident.move","who":"Ism Familiya [xona]","room":"410"}                       — talabani boshqa xonaga ko‘chirish
- {"t":"resident.left","who":"Ism Familiya [xona]"}                                    — talaba yotoqxonadan chiqib ketdi
- {"t":"cat.add","name":"Lift"}                                                        — murojaat kategoriyasi qo‘shish
- {"t":"cat.rename","cat":"eski nom","name":"yangi nom"}
- {"t":"cat.disable","cat":"nom"}  /  {"t":"cat.enable","cat":"nom"}                    — vaqtincha o‘chirish / qayta yoqish
- {"t":"invite","role":"tech|cleaner|leader","floor":3}                                — xodim uchun taklif kodi (leader uchun floor; umumiy sardor = 0)
- {"t":"att.time","key":"openMin|dueMin|leaderHardMin|headHardMin","time":"HH:MM"}     — davomat ochilishi / yuborish muddati / sardor chegarasi / umumiy sardor chegarasi
- {"t":"contact.add","name":"Ism Familiya","title":"lavozim","phone":""}               — «Bog‘lanish» sahifasiga xodim
- {"t":"form.create","title":"Internet sifati so‘rovnomasi","desc":"","fields":[{"type":"autoRoom","label":"Xona raqami"},{"type":"rating","label":"Internet tezligini baholang","required":true},{"type":"textarea","label":"Izoh"}]}
    — forma/so‘rovnoma. Maydon turlari: text, textarea, number, phone, email, date, time, daterange, radio, checkbox, select (radio/checkbox/select uchun "options":[...]), confirm, rating, autoName, autoRoom, autoFloor. Parol, pasport, karta raqami so‘ramang.
- {"t":"room.close","room":"305"}  /  {"t":"room.open","room":"305"}                   — xonani vaqtincha yopish / qayta faollashtirish
- {"t":"notify.send","aud":"students|floor|room|staff|leaders","floor":3,"room":"305","text":"Xabar matni"}   — sayt ichida xabar yuborish
Har amalga "src" maydoni qo‘shing: foydalanuvchi matnining shu amalga tegishli qismi.
Platformani yopish/o‘chirish, texnik xizmat, favqulodda to‘xtatish, parol, mudir huquqi, ma’lumotni o‘chirish so‘ralsa:
  {"t":"forbidden","src":"..."} qaytaring. Bunday amallarni hech qachon boshqa amal bilan almashtirmang.
Tushunmasangiz yoki ma’lumot yetmasa, amal qaytarmang, "reply" da o‘zbekcha qisqa savol bering.
Javob faqat JSON: {"actions":[...],"reply":"..."}. Ism va raqamlarni o‘zingizdan to‘qimang: faqat matnda borini yozing.`;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || '',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const out = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return out({ error: 'method' }, 405);
    if (!allowed.includes(origin)) return out({ error: 'origin' }, 403);
    if (!env.GEMINI_KEY || !env.PROJECT_ID) return out({ error: 'server sozlanmagan' }, 500);

    // 1) Kim so‘rayapti: Firebase ID token tekshiriladi, keyin Firestore’dan rol o‘qiladi (o‘sha token bilan).
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    let uid;
    try { uid = await verifyFirebaseToken(token, env.PROJECT_ID); } catch { return out({ error: 'kirish tasdiqlanmadi' }, 401); }
    const userRes = await fetch(`https://firestore.googleapis.com/v1/projects/${env.PROJECT_ID}/databases/(default)/documents/users/${uid}`, { headers: { Authorization: 'Bearer ' + token } });
    if (!userRes.ok) return out({ error: 'profil o‘qilmadi' }, 403);
    const f = (await userRes.json()).fields || {};
    if (f.role?.stringValue !== 'admin' || f.status?.stringValue !== 'active') return out({ error: 'faqat mudir' }, 403);

    // 2) So‘rov
    let body;
    try { body = await req.json(); } catch { return out({ error: 'json' }, 400); }
    const text = String(body.text || '').slice(0, 1500).trim();
    if (!text) return out({ actions: [], reply: 'Buyruq bo‘sh.' });
    const ctx = body.ctx && typeof body.ctx === 'object' ? JSON.stringify(body.ctx).slice(0, 3000) : '{}';

    // 3) Gemini
    const model = env.MODEL || 'gemini-4-hydrogen';
    const g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Siz yotoqxona mudirining yordamchisisiz. Mudirning o‘zbekcha (lotin yoki kirill) buyrug‘ini amallarga aylantirasiz.\n' + ACTIONS_DOC + '\nYotoqxona ma’lumoti: ' + ctx }] },
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    });
    if (g.status === 429) return out({ error: 'quota' }, 429);       // bepul limit tugadi → sayt oddiy rejimga o‘tadi
    if (!g.ok) return out({ error: 'AI xatosi ' + g.status }, 502);
    const gj = await g.json();
    const raw = gj.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '{}';
    let parsed;
    try { parsed = JSON.parse(raw); } catch { return out({ actions: [], reply: 'AI javobini o‘qib bo‘lmadi. Qayta yozib ko‘ring.' }); }
    const actions = Array.isArray(parsed.actions) ? parsed.actions.slice(0, 20) : [];
    return out({ actions, reply: typeof parsed.reply === 'string' ? parsed.reply.slice(0, 500) : '' });
  },
};

// ---- Firebase ID token (RS256) tekshiruvi, Google ochiq kalitlari bilan ----
let JWKS = null, JWKS_AT = 0;
async function verifyFirebaseToken(token, projectId) {
  const [h64, p64, s64] = token.split('.');
  if (!s64) throw new Error('token');
  const dec = s => JSON.parse(new TextDecoder().decode(b64u(s)));
  const head = dec(h64), pay = dec(p64), now = Math.floor(Date.now() / 1000);
  if (head.alg !== 'RS256') throw new Error('alg');
  if (pay.aud !== projectId || pay.iss !== 'https://securetoken.google.com/' + projectId) throw new Error('aud');
  if (!(pay.exp > now && pay.iat <= now + 60) || !pay.sub) throw new Error('exp');
  if (!JWKS || Date.now() - JWKS_AT > 3600e3) {
    JWKS = (await (await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')).json()).keys;
    JWKS_AT = Date.now();
  }
  const jwk = JWKS.find(k => k.kid === head.kid);
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s64), new TextEncoder().encode(h64 + '.' + p64));
  if (!ok) throw new Error('sig');
  return pay.sub;
}
function b64u(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, c => c.charCodeAt(0));
}
