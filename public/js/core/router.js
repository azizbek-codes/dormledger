// Hash router: #/r/12?tab=done → { path:'/r/:id', params:{id:'12'}, query:{tab:'done'} }
const routes = [];
let handler = null;

export function on(pattern, page, opts = {}) {
  const keys = [];
  const rx = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ pattern, rx, keys, page, ...opts });
}

const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };
export function current() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  for (const r of routes) {
    const m = path.match(r.rx);
    if (m) return { ...r, params: Object.fromEntries(r.keys.map((k, i) => [k, decode(m[i + 1])])), query, path };
  }
  return { page: null, params: {}, query, path };
}

export const go = (path, replace) => {
  const url = '#' + path;
  if (replace) history.replaceState(null, '', url); else location.hash = path;
  if (replace) handler?.();
};
// Tanlangan filtr manzilda turadi: sahifa yangilansa ham, havola yuborilsa ham saqlanadi. Boshqa sahifaga oʻtib ketilgan boʻlsa tegilmaydi.
export function setQuery(path, q) {
  if (current().path !== path) return;
  const s = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '' && v != null && v !== false)).toString();
  history.replaceState(history.state, '', '#' + path + (s ? '?' + s : ''));
}
export function start(fn) { handler = fn; addEventListener('hashchange', fn); fn(); }

// Menyu ham marshrut bilan bir xil rol va modul shartlaridan foydalanadi.
export function navigationAllowed(path, role, enabled, user) {
  const route = routes.find(r => r.pattern === path);
  return !!route && (!route.only || route.only(user)) && (!route.roles || route.roles.includes(role)) && (!route.mod || enabled(route.mod));
}
