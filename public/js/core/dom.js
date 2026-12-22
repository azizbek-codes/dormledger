// Kichik DOM yordamchilari. Matn doim textContent orqali qoʻyiladi (XSS himoyasi).
// h('div', {class:'x', onclick: fn}, 'matn', h('b', null, 'qalin'))
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  let value;
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'value') value = v;
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'ref') v(el);
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  if (value !== undefined) el.value = value;
  // Faqat ikonkadan iborat tugma — ikonka koʻrinadi; matnli tugmalarda dekorativ ikonka yashiriladi (CSS)
  if (el.classList.contains('btn') && !el.textContent.trim() && el.querySelector('svg')) el.classList.add('btn-icon');
  return el;
}

export function add(el, kids) {
  for (const k of [kids].flat(Infinity)) {
    if (k == null || k === false || k === true) continue;
    el.append(k instanceof Node ? k : String(k));
  }
  return el;
}

export function clear(el, ...kids) { el.replaceChildren(); return add(el, kids); }
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

// Forma qiymatlarini obyektga yigʻish
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}

export const initials = name => (name || '?').split(/\s+/).map(w => w.replace(/[^\p{L}]/gu, '')).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase() || '?';
