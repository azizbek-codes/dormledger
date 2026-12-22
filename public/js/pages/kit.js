// Yangi boʻlimlar uchun umumiy kichik yordamchilar: jadval, tablar, eksport, oʻzgarishlar tarixi, sana.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { menuBtn } from '../core/ui.js';
import { tkDate, dayBase, hm, DAY } from '../data/model.js';
import { date, dateTime, num } from '../core/fmt.js';
import { dateInput } from '../core/date.js';
import { holat } from '../data/holat.js';
export { num };

export const pad = n => String(n).padStart(2, '0');
// Hamma sana Toshkent vaqtida (UTC+5): qurilma qaysi mintaqada boʻlsa ham bir xil kun chiqadi.
export const ymd = tkDate;
export const ymdhm = ms => `${tkDate(ms)}T${hm(ms)}`;
// «2026-12-19» yoki «2026-12-19T18:00» → Toshkent vaqti boʻyicha ms
export const parseLocal = v => { if (!v) return 0; const [d, t = '00:00'] = String(v).split('T'), [hh, mm] = t.split(':').map(Number); return dayBase(d) + (hh * 60 + mm) * 6e4; };
export const dayEnd = v => dayBase(v) + DAY - 1;
export const fmtDate = date;
export const fmtDT = dateTime;
export const dmy = date;
export const money = n => num(Math.round(+n || 0)) + ' soʻm';

export function tabsBar(items, cur, onPick) {
  const el = h('div', { class: 'tabs', role: 'tablist' });
  const draw = c => clear(el, items.map(([k, l]) => h('button', { type: 'button', role: 'tab', class: c === k ? 'on' : null, onclick: () => { draw(k); onPick(k); } }, l)));
  draw(cur);
  return el;
}

// rows: [[...cells]], head: [...]
// Rangli katak: { v, s: 'ok' | 'bad' | 'warn' } — ekranda, Excelda va chop etishda bir xil rang
export const xc = (v, s) => ({ v, s, xc: true });
export const cv = x => (x && x.xc ? x.v : x);
export function table(head, rows, empty = 'Ma’lumot yoʻq') {
  if (!rows.length) return h('p', { class: 'muted' }, empty);
  rows = rows.map(r => r.map(c => (c && c.xc ? h('span', { class: 'xc xc-' + c.s }, c.v) : typeof c === 'number' ? num(c) : c)));
  return h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
    h('thead', null, h('tr', null, head.map(x => h('th', null, x)))),
    h('tbody', null, rows.map(r => h('tr', null, r.map(c => h('td', null, c)))))));
}

export const pill = (text, color) => h('span', { class: 'pill pill-' + color }, text);
export const pillOf = (g, k) => { const [t, c] = holat(g, k); return pill(t, c); };
export const inp = (attrs = {}) => ['date', 'datetime-local', 'time'].includes(attrs.type) ? dateInput(attrs) : h('input', { class: 'input', ...attrs });
export const sel = (opts, value, attrs = {}) => h('select', { class: 'select', ...attrs }, opts.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) || null }, l)));
export const area = (attrs = {}) => h('textarea', { class: 'input', rows: 3, ...attrs });

// ---- Eksport (bepul, kutubxonasiz) ----
const csvCell = v => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
// Sahifalash: 25 / 50 / 100 yozuv; oʻlcham va sahifa eslab qolinadi (sahifa yangilansa ham)
const PG = (() => { try { return JSON.parse(sessionStorage.getItem('sd_pg') || '{}'); } catch { return {}; } })();
const pgSave = () => { try { sessionStorage.setItem('sd_pg', JSON.stringify(PG)); } catch { } };
// wrap — qatorlarni oʻrash (masalan jadvalga); berilmasa ketma-ket chiqadi
export function paged(key, list, render, redraw, wrap = x => x) {
  const size = PG._size || 25, pages = Math.max(1, Math.ceil(list.length / size)), p = Math.min(PG[key] || 0, pages - 1);
  const set = (k, v) => { PG[k] = v; pgSave(); redraw(); };
  return h('div', { class: 'stack' }, wrap(list.slice(p * size, p * size + size).map(render)),
    list.length > 25 ? h('div', { class: 'pager' },
      h('span', { class: 'small muted' }, `${p * size + 1}–${Math.min(list.length, p * size + size)} / ${list.length}`),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', disabled: p === 0 || null, onclick: () => set(key, p - 1) }, 'Oldingi'),
        h('span', { class: 'small' }, `${p + 1} / ${pages}`),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', disabled: p >= pages - 1 || null, onclick: () => set(key, p + 1) }, 'Keyingi'),
        h('select', { class: 'select', 'aria-label': 'Sahifadagi yozuvlar', onchange: e => { PG._size = +e.target.value; PG[key] = 0; pgSave(); redraw(); } }, [25, 50, 100].map(n => h('option', { value: n, selected: n === size || null }, `${n} ta`))))) : null);
}
// Umumiy jadval: saralash, sahifalash, qatordan sahifaga oʻtish, «⋯» menyu; telefonda qator ustma-ust chiqadi.
// cols: [{ h: 'Xona', v: r => matn yoki element, s: r => saralash qiymati, n: true (son, oʻngda), t: true (telefonda sarlavha), w: false (telefonda yashirin) }]
const SORT = {};
export function dataTable(key, cols, rows, redraw, { href, onRow, menu, foot, head } = {}) {
  cols = cols.filter(Boolean); const st = SORT[key] ||= { i: -1, d: 1 }, c0 = cols[st.i];
  if (c0) { const f = c0.s || c0.v; rows = [...rows].sort((a, b) => { const x = f(a), y = f(b), e = v => v == null || v === ''; if (e(x) || e(y)) return e(x) - e(y); return st.d * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'uz', { numeric: true })); }); }
  const no = new Map(rows.map((r, i) => [r, i + 1]));
  const th = (c, i) => h('th', { scope: 'col', class: c.n ? 'n' : null, 'aria-sort': st.i === i ? (st.d > 0 ? 'ascending' : 'descending') : null }, c.s === false || !c.h ? c.h : h('button', { type: 'button', class: 'th-sort', onclick: () => { if (st.i === i) { if (st.d > 0) st.d = -1; else { st.i = -1; st.d = 1; } } else { st.i = i; st.d = 1; } redraw(); } }, c.h));
  const tr = r => { const link = href?.(r), go = link ? () => { location.hash = link; } : onRow ? () => onRow(r) : null;
    return h('tr', { class: go ? 'click' : null, onclick: go ? e => { if (!e.target.closest('a, button, select, input, label')) go(); } : null },
      cols.map((c, i) => { const v = c.v(r, no.get(r)); return h('td', { class: [c.n && 'n', c.t && 'td-t', c.w === false && 'td-x', c.cls?.(r)].filter(Boolean).join(' ') || null, 'data-l': c.t ? null : c.h }, c.t && link ? h('a', { class: 'row-link', href: link }, v) : c.t && onRow ? h('button', { class: 'row-link', type: 'button', onclick: () => onRow(r) }, v) : typeof v === 'number' ? num(v) : v ?? '—'); }),
      menu ? h('td', { class: 'td-menu' }, (l => l.length ? menuBtn(null, l, { label: 'Amallar', cls: 'icon-btn' }) : null)(menu(r).filter(Boolean))) : null); };
  return paged(key, rows, tr, redraw, l => h('div', { class: 'tbl-wrap stackable', tabindex: 0 }, head, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, cols.map(th), menu ? h('th', null, h('span', { class: 'vh' }, 'Amallar')) : null)), h('tbody', null, l), foot ? h('tfoot', null, foot) : null)));
}
// Filtrlarni eslab qolish (sahifa yangilanganda yoʻqolmasin)
export const keepF = (key, def) => { try { return { ...def, ...JSON.parse(sessionStorage.getItem('sd_f_' + key) || '{}') }; } catch { return { ...def }; } };
export const saveF = (key, F) => { try { sessionStorage.setItem('sd_f_' + key, JSON.stringify(F)); } catch { } };
export function download(name, text, type) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
// Excel oʻzbek harflarini toʻgʻri ochishi uchun BOM va «;»
// pre — jadvaldan oldingi qatorlar (TTJ, davr, tayyorlangan vaqt)
export const toCSV = (head, rows, pre = []) => '\ufeff' + [...pre, head, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n');
export const exportCSV = (name, head, rows, pre) => download(name + '.csv', toCSV(head, rows.map(r => r.map(cv)), pre), 'text/csv;charset=utf-8');
// Excel fayli (SpreadsheetML 2003 — Excel, LibreOffice va Google Sheets ochadi)
export function exportXLS(name, sheets) {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Bor — yashil, yoʻq — qizil, uzrli — sariq; sarlavha qalin
  const cell = x => { const v = cv(x), st = x && x.xc ? ` ss:StyleID="${x.s}"` : '';
    return typeof v === 'number' ? `<Cell${st}><Data ss:Type="Number">${v}</Data></Cell>` : `<Cell${st}><Data ss:Type="String">${esc(v)}</Data></Cell>`; };
  const styles = '<Styles><Style ss:ID="hd"><Font ss:Bold="1"/><Interior ss:Color="#E7ECF5" ss:Pattern="Solid"/></Style>'
    + '<Style ss:ID="ok"><Font ss:Color="#006100"/><Interior ss:Color="#C6EFCE" ss:Pattern="Solid"/></Style>'
    + '<Style ss:ID="bad"><Font ss:Color="#9C0006"/><Interior ss:Color="#FFC7CE" ss:Pattern="Solid"/></Style>'
    + '<Style ss:ID="warn"><Font ss:Color="#9C5700"/><Interior ss:Color="#FFEB9C" ss:Pattern="Solid"/></Style></Styles>';
  const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${styles}`
    + sheets.map(s => `<Worksheet ss:Name="${esc(s.name).slice(0, 30)}"><Table>${(s.pre || []).map(r => `<Row>${r.map(cell).join('')}</Row>`).join('')}<Row>${s.head.map(x => `<Cell ss:StyleID="hd"><Data ss:Type="String">${esc(x)}</Data></Cell>`).join('')}</Row>${s.rows.map(r => `<Row>${r.map(cell).join('')}</Row>`).join('')}</Table></Worksheet>`).join('') + '</Workbook>';
  download(name + '.xls', xml, 'application/vnd.ms-excel');
}
export function pickFile(accept, cb) {
  const f = h('input', { type: 'file', accept, hidden: true, onchange: () => { if (f.files[0]) cb(f.files[0]); f.remove(); } });
  document.body.append(f); f.click();
}
export const readDataURL = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });

// ---- Oʻzgarishlar tarixi (changes/): oldin/keyin, kim, sabab. Ortga qaytarish health.js da ----
// Bitta katta hujjat boʻlsa (sozlama) toʻliq saqlanadi; maydon soni koʻp boʻlsa — faqat oʻzgarganlari.
export async function track(api, S, { area: a, label, path, id, before, after, reason = '' }) {
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])].filter(k => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]) && k !== 'updatedAt');
  if (!keys.length) return;
  const pick = o => (o ? Object.fromEntries(keys.map(k => [k, o[k] ?? null])) : null);
  const b = JSON.stringify(pick(before)), x = JSON.stringify(pick(after));
  if (b.length + x.length > 200000) return; // juda katta (rasmli) — faqat audit yetadi
  await api.gadd('changes', { area: a, label: String(label).slice(0, 200), kind: 'doc', tpath: path, tid: id, before: b, after: x, reason: String(reason).slice(0, 300), by: S.user.uid, byName: S.user.name, at: api.NOW }).catch(e => console.warn('changes', e));
}


// Oddiy ustunli diagramma (SVG). data: [[label, value]]
export function bars(data, { h: H = 140, color = 'var(--blue)' } = {}) {
  const max = Math.max(1, ...data.map(d => d[1])), w = Math.max(18, Math.min(48, Math.floor(600 / Math.max(1, data.length))));
  const W = data.length * (w + 8) + 8;
  return h('div', { class: 'bars', style: { overflowX: 'auto' } }, svgEl('svg', { viewBox: `0 0 ${W} ${H + 34}`, width: W, height: H + 34, role: 'img' },
    data.map(([l, v], i) => {
      const bh = Math.round((v / max) * H), x = 8 + i * (w + 8);
      return [svgEl('rect', { x, y: H - bh + 14, width: w, height: bh, rx: 3, fill: color }),
        svgEl('text', { x: x + w / 2, y: H - bh + 10, 'text-anchor': 'middle', 'font-size': 11, fill: 'currentColor' }, String(v)),
        svgEl('text', { x: x + w / 2, y: H + 30, 'text-anchor': 'middle', 'font-size': 10, fill: 'currentColor' }, String(l).slice(0, 8))];
    }).flat()));
}
function svgEl(tag, attrs, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  for (const k of kids.flat()) e.append(k instanceof Node ? k : document.createTextNode(k));
  return e;
}
