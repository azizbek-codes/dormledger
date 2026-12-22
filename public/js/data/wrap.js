import { tkDate } from './model.js';
// api ustiga qatlam: oʻzgarishlar tarixi (changes), talabalar harakati (moves) va xatolar jurnali (errlog).
// Mavjud api funksiyalari oʻzgarmaydi; faqat natijani yozib boradi. Tarix yozilmasa ham asosiy amal bajariladi.
const once = (fn, ...args) => new Promise((res, rej) => { let st = null, done = false; st = fn(...args, v => { if (done) return; done = true; res(v); setTimeout(() => st?.()); }, rej); });

export function wrapApi(api) {
  const who = () => api.whoami?.() || null;
  async function change(e) {
    const u = who(); if (!u || u.role !== 'admin') return;
    const s = x => JSON.stringify(x ?? null);
    const before = s(e.before), after = s(e.after);
    if (before === after || before.length + after.length > 200000) return;
    await api.gadd('changes', { area: e.area, label: String(e.label || e.area).slice(0, 200), kind: e.kind, tpath: e.path || '', tid: e.id || '', before, after,
      reason: String(e.reason || '').slice(0, 300), by: u.uid, byName: u.name, at: api.NOW, ...(e.revertOf ? { revertOf: e.revertOf } : {}) }).catch(x => console.warn('changes', x));
  }
  api.logChange = change;

  const sc = api.saveCats, sd = api.saveDirectory, sa = api.saveAttCfg;
  api.saveCats = async (list, note) => { const before = await once(api.watchCats).catch(() => null); await sc(list, note); await change({ area: 'Toifalar', label: note || 'Toifalar oʻzgartirildi', kind: 'cats', before, after: list }); };
  api.saveDirectory = async (list, note) => { const before = await once(api.watchDirectory).catch(() => null); await sd(list, note); await change({ area: 'Bogʻlanish', label: note || 'Bogʻlanish roʻyxati oʻzgartirildi', kind: 'dir', before, after: list }); };
  api.saveAttCfg = async c => { const before = await once(api.watchAttCfg).catch(() => null); await sa(c); await change({ area: 'Davomat vaqtlari', label: 'Davomat vaqtlari oʻzgartirildi', kind: 'att', before, after: c }); };

  // Talabalar harakati: qoʻshildi / koʻchdi / chiqdi / qaytdi
  const ar = api.addResident, ur = api.updateResident;
  const cache = () => api._res || {};
  const move = rec => { const u = who(); if (!u) return Promise.resolve(); return api.gadd('moves', { ...rec, by: u.uid, byName: u.name, at: api.NOW }).catch(x => console.warn('moves', x)); };
  api.addResident = async d => { const id = await ar(d); await move({ type: 'add', rid: id, name: d.name, floor: d.floor, to: d.room, from: '' }); return id; };
  api.updateResident = async (id, patch, reason) => {
    const old = cache()[id];
    await ur(id, patch, reason);
    if (!old || who()?.role !== 'admin') return;
    if (patch.status && patch.status !== old.status) await move({ type: patch.status === 'left' ? 'left' : patch.status === 'active' ? 'return' : 'archive', rid: id, name: old.name, floor: old.floor, from: old.room, to: '' });
    else if (patch.room && patch.room !== old.room) await move({ type: 'move', rid: id, name: old.name, floor: patch.floor ?? old.floor, from: old.room, to: patch.room });
  };

  // Xatolar jurnali: maxfiy ma’lumotsiz, kuniga bir xil xato bir marta
  const seen = new Set(); let count = 0;
  api.logError = (kind, msg) => {
    const u = who(); if (!u || u.status !== 'active' || count >= 6) return;
    const text = sanitize(String(msg)).slice(0, 200), day = tkDate(Date.now());
    const id = (day + '_' + kind + '_' + hash(text)).slice(0, 60);
    if (seen.has(id)) return; seen.add(id); count++;
    api.gset('errlog', id, { kind: String(kind).slice(0, 30), msg: text, page: location.hash.split('?')[0].slice(0, 40), role: u.role, at: api.NOW, day }).catch(() => {});
  };
  return api;
}

export function sanitize(s) {
  return s.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').replace(/\bhttps?:\/\/\S+/g, '[url]').replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[kalit]').replace(/\+?\d[\d\s-]{8,}\d/g, '[raqam]');
}
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
export { once };
