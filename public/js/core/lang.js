// Inglizcha rejim: ?lang=en. Sahifalar oʻzbekcha yozilgan, bu qatlam ekrandagi matnni lugʻat (i18n/en.js) boʻyicha almashtiradi.
// Kod, saqlangan ma’lumot va foydalanuvchi yozgan matn oʻzgarmaydi: faqat koʻrinish. Lugʻatda yoʻq matn oʻzbekcha qoladi.
// Til hali tanlanmagan boʻlsa: brauzeri oʻzbek yoki rus tilida boʻlganga oʻzbekcha, qolganga inglizcha
const K = 'sd_lang', auto = () => (/^(uz|ru)\b/i.test(navigator.language || '') ? 'uz' : 'en');
export const lang = (() => { const q = new URLSearchParams(location.search).get('lang'); try { if (q) localStorage.setItem(K, q === 'en' ? 'en' : 'uz'); const s = localStorage.getItem(K); return s ? (s === 'en' ? 'en' : 'uz') : auto(); } catch { return q ? (q === 'en' ? 'en' : 'uz') : auto(); } })();
// Tepadagi «UZ | ENG» tugmasi: sahifa va tanlangan filtr joyida qoladi
export function langBtn() {
  const box = document.createElement('div'); box.className = 'lang'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Til / Language'); box.dataset.raw = '';
  for (const [k, t, name] of [['uz', 'UZ', 'Oʻzbekcha'], ['en', 'ENG', 'English']]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.lang = k; b.title = name; b.setAttribute('aria-pressed', String(lang === k)); b.onclick = () => { if (lang === k) return; const u = new URL(location.href); u.searchParams.set('lang', k); location.replace(u.href); }; box.append(b); }
  return box;
}

const NUM = /\d[\d\u00a0 .,:/%–-]*\d|\d/g, SEP = /( — | – |, |: |; |\. | \| |\n| \(|\)|\(| · |«|»|“|”)/;
const norm = s => s.replace(/[‘`']/g, 'ʻ').replace(/ʼ/g, '’').replace(/\s+/g, ' ').toLowerCase();
let D = null, NAMED = [];
function load(text) {
  D = new Map();
  for (const l of text.split('\n')) { const i = l.indexOf(' = '); if (i < 1) continue; const k = l.slice(0, i).trim(), v = l.slice(i + 3).trim(), n = norm(k); D.set(n, v);
    if (k.includes('@')) NAMED.push([new RegExp('^' + n.split(/([@#])/).map(x => (x === '@' ? '(.+?)' : x === '#' ? '(\\d[\\d\\u00a0 .,:/%–-]*\\d|\\d)' : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$', 'i'), [...k].filter(c => c === '@' || c === '#'), v]); }
}
// Bosh harf asl matndagidek; «1 requests» emas, «1 request»
const like = (src, out) => plural(/^[a-zʻ]/.test(src) && /^[A-Z][a-z]/.test(out) ? out[0].toLowerCase() + out.slice(1) : /^[A-ZOʻ]/.test(src) && /^[a-z]/.test(out) ? out[0].toUpperCase() + out.slice(1) : out);
const plural = s => s.replace(/(^|[^\d.,:/ \u00a0-]|[^\d.,:/-] )1 (requests|students|records|residents|rooms|floors|beds|free beds|days|nights|points|jobs|receipts|reports|dorms|times|open requests|technical requests|material requests|finished jobs)\b/g, (_, a, w) => `${a}1 ${w.slice(0, -1)}`);
// Sana: hamma oy «dekabr» qolipi boʻyicha tarjima qilinadi, keyin oy va yil joyiga qoʻyiladi («javob 3-yanvar 2027, 08:05 gacha»)
const MON = { yanvar: 'Jan', fevral: 'Feb', mart: 'Mar', aprel: 'Apr', may: 'May', iyun: 'Jun', iyul: 'Jul', avgust: 'Aug', sentabr: 'Sep', oktabr: 'Oct', noyabr: 'Nov', dekabr: 'Dec' };
const DAYRX = new RegExp(`(\\d+)-(${Object.keys(MON).join('|')})(?: (\\d{4}))?`, 'g');
function dated(s) {
  const L = [], c = s.replace(DAYRX, (_, d, m, y) => { L.push([MON[m], y]); return d + '-dekabr'; }); if (!L.length || c === s) return null;
  const t = plain(c) ?? named(c); let i = 0;
  return t == null ? null : t.replace(/\bDec (\d{1,2})\b/g, (_, d) => { const [m, y] = L[Math.min(i++, L.length - 1)]; return `${m} ${d}${y ? ', ' + y : ''}`; });
}
const one = s => plain(s) ?? dated(s);
// Son yozuvi: «1 316» → «1,316», «89,1%» → «89.1%»
const numEn = s => (/\d/.test(s) ? s.replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2').replace(/\d{1,3}(?:\u00a0\d{3})+(?!\d)/g, m => m.replace(/\u00a0/g, ',')) : s);
function plain(s) {
  const direct = D.get(norm(s)); if (direct != null) return like(s, direct);
  const nums = s.match(NUM);
  if (nums) { const v = D.get(norm(s.replace(NUM, '#'))); if (v != null) { let i = 0; return like(s, /#\d/.test(v) ? v.replace(/#(\d)/g, (_, k) => nums[k - 1] ?? '') : v.replace(/#/g, () => nums[i++] ?? '')); } }
  return null;
}
function named(s) {
  const n = s.replace(/[‘`']/g, 'ʻ').replace(/ʼ/g, '’');
  for (const [rx, order, v] of NAMED) { const m = n.match(rx); if (!m) continue; const N = [], P = []; order.forEach((c, i) => (c === '@' ? P : N).push(m[i + 1])); return v.replace(/@/g, () => (P.shift() ?? '').split(', ').map(x => one(x) ?? x).join(', ')).replace(/#/g, () => N.shift() ?? ''); }
  return null;
}
export function tr(raw) {
  if (!D || !/[A-Za-zʻ’]{2}/.test(raw)) return raw;
  const lead = raw.match(/^\s*/)[0], tail = raw.match(/\s*$/)[0], s = raw.trim().replace(/\s+/g, ' ');
  const whole = one(s) ?? (s.endsWith('.') ? one(s.slice(0, -1)) : null) ?? (/:$/.test(s) && one(s.slice(0, -1)) != null ? one(s.slice(0, -1)) + ':' : null) ?? named(s); if (whole != null) return lead + whole + tail;
  // Boʻlaklab: «3-qavat, koridor: elektr energiyasi»
  const p = s.split(SEP); if (p.length < 2) { globalThis.__miss?.add(s); return raw; }
  // Har joydan eng uzun mos boʻlak olinadi: «javob 28-dekabr, 17:06 gacha» bittada tarjima boʻladi
  let hit = 0; const out = [];
  for (let i = 0; i < p.length; i++) { if (i % 2 || !p[i].trim()) { out.push(p[i]); continue; } let t = null, j = p.length - 1; if (j % 2) j--;
    for (; j >= i; j -= 2) { const q = p.slice(i, j + 1).join('').trim(); t = one(q) ?? named(q); if (t != null) break; }
    if (t == null) { if (/[a-zʻ’]{2}/.test(p[i])) globalThis.__miss?.add(p[i].trim()); out.push(p[i]); continue; } hit++; out.push((p[i].match(/^\s*/)[0]) + t + (p[j].match(/\s*$/)[0])); i = j; }
  return hit ? lead + out.join('') + tail : raw;
}
// Bitta oʻzbekcha soʻz joyiga qarab boshqa tarjima qilinadi: muhimlikdagi «Oddiy» — Normal, tabdagisi — Regular; talaba «Tasdiqlash»i — Confirm
const CTX = [['.index-group', { 'ttj boshqaruvi': 'Dorm management' }], ['.urg, select[aria-label="Priority"], select[aria-label="Muhimlik"], .rv-actions', { oddiy: 'Normal' }], ['.att-btns', { 'yoʻq': 'Absent' }], ['.pill, .ask, dialog:has(.stars) .btn-ok', { tasdiqlash: 'Confirm' }]];
const ATTR = ['placeholder', 'title', 'aria-label', 'alt', 'data-l', 'label'], done = new WeakMap();
function text(n) { const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.closest('[data-raw]')) return; const v = n.nodeValue; if (done.get(n) === v) return; const c = CTX.find(([s, w]) => w[norm(v.trim())] && p.closest(s)), t = c ? c[1][norm(v.trim())] : tr(numEn(v)); done.set(n, t); if (t !== v) n.nodeValue = t; }
function attrs(e) { if (e.closest('[data-raw]')) return; for (const a of ATTR) { const v = e.getAttribute(a); if (!v) continue; const m = done.get(e) || {}; if (m[a] === v) continue; const t = tr(v); m[a] = t; done.set(e, m); if (t !== v) e.setAttribute(a, t); } }
function walk(root) { if (root.nodeType === 3) return text(root); if (root.nodeType !== 1) return; attrs(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); while (w.nextNode()) w.currentNode.nodeType === 3 ? text(w.currentNode) : attrs(w.currentNode); }
export async function startLang() {
  if (lang !== 'en') return;
  load((await import('../i18n/en.js')).EN); document.documentElement.lang = 'en';
  new MutationObserver(l => { for (const m of l) { if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else attrs(m.target); } }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  walk(document.documentElement);
}
