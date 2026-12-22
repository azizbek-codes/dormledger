// Firestore REST ning xotiradagi nusxasi: faqat worker/kirish.js ishlatadigan amallar (GET, commit + shartlar, runQuery EQUAL).
// Firestore emulyatori emas: Java boʻlmagan kompyuterda server mantiqini sinash uchun. FIRESTORE_EMULATOR_HOST berilsa, haqiqiy emulyator ishlatiladi.
import http from 'node:http';
export async function fakeFirestore() {
  const D = new Map(); let n = 0; const stamp = () => new Date(Date.UTC(2026, 0, 1) + ++n).toISOString(), J = JSON.stringify;
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => { b += c; }); q.on('end', () => { const url = decodeURIComponent(q.url).replace(/^\/v1\//, ''), out = (s, o) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(J(o)); };
    if (q.headers.authorization !== 'Bearer owner') return out(403, {});
    if (q.method === 'GET') { const d = D.get(url); return d ? out(200, { name: url, ...d }) : out(404, {}); }
    const x = JSON.parse(b);
    if (url.endsWith(':commit')) { for (const w of x.writes) { const d = D.get(w.update.name), c = w.currentDocument; if (c && (c.exists === false ? !!d : c.updateTime && d?.updateTime !== c.updateTime)) return out(c.exists === false ? 409 : 400, { error: { status: 'FAILED_PRECONDITION' } }); }
      return out(200, { writeResults: x.writes.map(w => { const d = D.get(w.update.name), t = stamp(); D.set(w.update.name, { fields: w.updateMask ? { ...d?.fields, ...w.update.fields } : w.update.fields, updateTime: t }); return { updateTime: t }; }) }); }
    if (url.endsWith(':runQuery')) { const s = x.structuredQuery, pre = url.replace(':runQuery', '/') + s.from[0].collectionId + '/', F = s.where.compositeFilter.filters; return out(200, [...D].filter(([k, d]) => k.startsWith(pre) && F.every(({ fieldFilter: f }) => J(d.fields[f.field.fieldPath]) === J(f.value))).map(([k, d]) => ({ document: { name: k, ...d } }))); }
    out(404, {}); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); return { base: `http://127.0.0.1:${srv.address().port}`, D, close: () => srv.close() };
}
