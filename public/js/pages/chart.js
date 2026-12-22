// Vaqt boʻyicha grafiklar (kutubxonasiz SVG): chiziq va ustun. Bitta qator — bitta rang; aniq son kursor yoki barmoq tekkanda chiqadi, ekran oʻquvchi uchun hamma son yozilgan.
import { h } from '../core/dom.js';
import { num, date } from '../core/fmt.js';
import { dayBase, tkDate, DAY } from '../data/model.js';
import T from '../i18n/uz.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]); for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : document.createTextNode(k)); return e; };
const nice = v => { const p = 10 ** Math.floor(Math.log10(v || 1)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };

// data: [{ x: 'yorligʻi', v: son | null, tip: ['…'] }]; kind: 'line' | 'bar'; fmt: qiymat → matn
export function chart(data, { kind = 'line', fmt = num, title = '', H = 190, zero = kind === 'bar', max: cap } = {}) {
  const box = h('div', { class: 'chart' }), tip = h('div', { class: 'chart-tip', hidden: true });
  let W = 0;
  const vals = data.map(d => d.v).filter(v => v != null); if (vals.length < 2) return h('p', { class: 'muted' }, 'Grafik uchun ma’lumot yetarli emas');
  function draw() {
    const w = Math.round(box.clientWidth) || 640; if (w === W) return; W = w;
    let lo = zero ? 0 : Math.min(...vals), hi = Math.max(...vals); const step = nice((hi - lo || hi || 1) / 3); lo = zero ? 0 : Math.max(0, Math.floor(lo / step) * step); hi = Math.ceil(hi / step) * step; if (cap != null) hi = Math.min(cap, hi); if (hi <= lo) hi = lo + step;
    const ticks = []; for (let t = lo; t <= hi + step / 1e3; t += step) ticks.push(t);
    const L = Math.max(...ticks.map(t => fmt(t).length)) * 7 + 10, R = 12, T0 = 10, B = 24, iw = W - L - R, ih = H - T0 - B, n = data.length;
    const slot = iw / n, x = i => (kind === 'bar' ? L + slot * (i + 0.5) : L + (n > 1 ? iw * i / (n - 1) : iw / 2)), y = v => T0 + ih * (1 - (v - lo) / (hi - lo));
    const every = Math.ceil(n / Math.max(2, Math.floor(iw / 64)));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `${title}: ${data.map(d => `${d.x} — ${d.v == null ? 'yoʻq' : fmt(d.v)}`).join('; ')}` },
      ticks.map(t => [el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: 'c-grid' }), el('text', { x: L - 8, y: y(t) + 4, class: 'c-ax', 'text-anchor': 'end' }, fmt(t))]).flat(),
      data.map((d, i) => ((n - 1 - i) % every === 0 ? el('text', { x: x(i), y: H - 6, class: 'c-ax', 'text-anchor': i === n - 1 && kind === 'line' ? 'end' : 'middle' }, d.x) : null)));
    if (kind === 'bar') { const bw = Math.min(36, Math.max(6, slot - 6)); data.forEach((d, i) => { if (d.v) { const t = y(d.v), r = Math.min(3, y(lo) - t); svg.append(el('path', { d: `M${x(i) - bw / 2},${y(lo)}V${t + r}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}V${y(lo)}Z`, class: 'c-bar', 'data-i': i })); } }); }
    else { let d = '', pen = false; data.forEach((p, i) => { if (p.v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`; pen = true; }); svg.append(el('path', { d, class: 'c-line' })); const k = data.map(p => p.v != null).lastIndexOf(true); svg.append(el('circle', { cx: x(k), cy: y(data[k].v), r: 4, class: 'c-dot' })); }
    const cur = el('g', { visibility: 'hidden' }, el('line', { y1: T0, y2: T0 + ih, class: 'c-cross' }), kind === 'line' ? el('circle', { r: 4, class: 'c-dot' }) : null); svg.append(cur);
    const show = ev => { const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width; let i = kind === 'bar' ? Math.floor((px - L) / slot) : Math.round((px - L) / (iw / Math.max(1, n - 1))); i = Math.max(0, Math.min(n - 1, i)); const d = data[i];
      cur.setAttribute('visibility', 'visible'); const [ln, dot] = cur.children; ln.setAttribute('x1', x(i)); ln.setAttribute('x2', x(i)); if (dot) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', d.v == null ? -99 : y(d.v)); }
      tip.hidden = false; tip.replaceChildren(h('b', null, d.tip?.[0] || d.x), h('span', null, d.v == null ? 'ma’lumot yoʻq' : fmt(d.v)), ...(d.tip || []).slice(1).map(t => h('span', { class: 'muted' }, t)));
      tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(W - tip.offsetWidth / 2, x(i))) + 'px'; tip.style.top = (d.v == null ? T0 : Math.max(tip.offsetHeight + 4, y(d.v) - 10)) + 'px'; };
    const hide = () => { cur.setAttribute('visibility', 'hidden'); tip.hidden = true; };
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', hide);
    box.replaceChildren(svg, tip);
  }
  const ro = new ResizeObserver(() => draw()); ro.observe(box); draw();
  return box;
}

const dm = d => `${d.slice(8)}.${d.slice(5, 7)}`;
// Davomat: har kecha TTJda boʻlgan talabalar ulushi. list: [{date, p, n}]
export const attChart = (list, o = {}) => chart(list.map(d => ({ x: dm(d.date), v: d.n ? d.p / d.n * 100 : null, tip: [date(dayBase(d.date)), `${num(d.p)} / ${num(d.n)} talaba`] })), { title: 'TTJda boʻlgan talabalar ulushi', fmt: v => num(v, v % 1 ? 1 : 0) + '%', max: 100, ...o });
// Toʻlov tushumi: oylar boʻyicha tasdiqlangan toʻlovlar yigʻindisi
export function payChart(pays, o = {}) {
  const by = {}; for (const p of pays) if (p.status === 'confirmed') { const k = tkDate(p.date).slice(0, 7); (by[k] ||= [0, 0])[0] += p.amount; by[k][1]++; }
  const ks = Object.keys(by).sort(); if (!ks.length) return chart([]);
  const out = []; for (let k = ks[0]; k <= ks[ks.length - 1];) { const [y, m] = k.split('-').map(Number), v = by[k] || [0, 0]; out.push({ x: T.months[m - 1].slice(0, 3), v: v[0] / 1e6, tip: [`${T.months[m - 1]} ${y}`, `${num(v[1])} ta toʻlov`] }); k = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; }
  return chart(out, { kind: 'bar', title: 'Toʻlov tushumi oylar boʻyicha, mln soʻm', fmt: v => num(v, v % 1 ? 1 : 0) + ' mln', ...o });
}
// Murojaatlar: haftalar boʻyicha (dushanbadan) yuborilgan soni
export function reqChart(reqs, from, to, o = {}) {
  const mon = ms => { const d = dayBase(tkDate(ms)); return d - ((new Date(d + DAY / 2).getUTCDay() + 6) % 7) * DAY; }, by = {}, done = {};
  for (const r of reqs) { const k = mon(r.createdAt); by[k] = (by[k] || 0) + 1; if (r.status === 'done') done[k] = (done[k] || 0) + 1; }
  const out = []; for (let w = mon(from); w <= to; w += 7 * DAY) out.push({ x: dm(tkDate(w)), v: by[w] || 0, tip: [`${date(w)} – ${date(w + 6 * DAY)}`, `hal etilgan: ${num(done[w] || 0)}`] });
  return chart(out, { kind: 'bar', title: 'Haftalar boʻyicha murojaatlar', fmt: v => num(v), ...o });
}
