// Brauzersiz ishga tushirish uchun eng kerakli oʻrinbosarlar. Vaqt mintaqasi ataylab Nyu-York.
process.env.TZ = 'America/New_York';
const mem = () => { const m = new Map(); return new Proxy({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }, {
  ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (t, k) => m.has(k) ? { enumerable: true, configurable: true, value: m.get(k) } : undefined }); };
globalThis.localStorage = mem(); globalThis.sessionStorage = mem(); globalThis.location = { search: '?demo', origin: 'http://test', pathname: '/', hash: '' };
const node = { append() {}, setAttribute() {}, addEventListener() {}, replaceChildren() {}, classList: { contains: () => false, add() {} }, style: {}, querySelector: () => null, textContent: '' };
globalThis.document = { createElement: () => ({ ...node }), createElementNS: () => ({ ...node }), querySelector: () => null, querySelectorAll: () => [], body: node, addEventListener() {} };
globalThis.addEventListener = () => {}; globalThis.dispatchEvent = () => {}; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
