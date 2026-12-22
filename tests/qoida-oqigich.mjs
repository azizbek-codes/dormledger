// Firestore qoidalari matnini oʻqib, shu matnning oʻzi boʻyicha ruxsatni hisoblaydigan kichik tekshirgich.
// BU FIREBASE EMULYATORI EMAS: Java yoʻq kompyuterda mantiqni sinash uchun. Yakuniy isbot — emulyator (tests/qoidalar.mjs, FIRESTORE_EMULATOR_HOST).
export class TS { constructor(ms) { this.ms = ms; } toJSON() { return { ts: this.ms }; } }
class Dur { constructor(ms) { this.ms = ms; } } class SetV { constructor(a) { this.a = [...new Set(a)]; } } class PathV { constructor(s) { this.s = s; } } class MapDiff { constructor(a, b) { this.a = a; this.b = b; } }
const isMap = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
export const eq = (a, b) => (a === b ? true : a instanceof TS && b instanceof TS ? a.ms === b.ms : Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => eq(x, b[i])) : isMap(a) && isMap(b) ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b, k) && eq(a[k], b[k])) : false);
const fail = m => { throw new Error(m); };
function lex(s) {
  const T = []; let i = 0; const prevVal = () => { const p = T.at(-1); return p && (p.k === 'id' && !['return', 'in', 'is', 'if', 'match'].includes(p.v) || p.k === 'num' || p.k === 'str' || p.v === ')' || p.v === ']'); };
  while (i < s.length) {
    const c = s[i], two = s.slice(i, i + 2);
    if (/\s/.test(c)) { i++; continue; } if (two === '//') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === "'") { let j = i + 1, v = ''; while (s[j] !== "'") { if (s[j] === '\\') j++; v += s[j++]; } T.push({ k: 'str', v }); i = j + 1; continue; }
    let m; if (m = /^\d+/.exec(s.slice(i, i + 20))) { T.push({ k: 'num', v: +m[0] }); i += m[0].length; continue; }
    if (m = /^[A-Za-z_]\w*/.exec(s.slice(i, i + 60))) { T.push({ k: 'id', v: m[0] }); i += m[0].length; continue; }
    if (c === '/' && !prevVal()) { // manzil: /a/$(ifoda)/b
      const seg = []; while (s[i] === '/') { i++; if (s[i] === '$') { let j = i + 2, n = 1; while (n) { if (s[j] === '(') n++; if (s[j] === ')') n--; j++; } seg.push({ e: lex(s.slice(i + 2, j - 1)) }); i = j; } else if (s[i] === '{') { const j = s.indexOf('}', i); seg.push({ w: s.slice(i + 1, j) }); i = j + 1; } else { const x = /^[\w-]+/.exec(s.slice(i, i + 60)) || fail('manzil ' + s.slice(i, i + 30)); seg.push({ s: x[0] }); i += x[0].length; } }
      T.push({ k: 'path', v: seg }); continue; }
    if (['&&', '||', '==', '!=', '<=', '>='].includes(two)) { T.push({ k: 'op', v: two }); i += 2; continue; } if ('(){}[],;:.?<>!+-*/%='.includes(c)) { T.push({ k: 'op', v: c }); i++; continue; } fail('belgi ' + c + ' ' + s.slice(i, i + 30));
  } return T;
}
function parser(T) {
  let p = 0; const pk = () => T[p] || {}, is = v => pk().v === v && pk().k !== 'str', eat = v => (is(v) ? T[p++] : fail(`kutilgan ${v}, chiqdi ${pk().v} (${T.slice(Math.max(0, p - 8), p + 3).map(x => typeof x.v === 'string' ? x.v : '/').join(' ')})`));
  const BP = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, in: 4, is: 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
  const pathN = segs => ({ t: 'path', segs: segs.map(x => (x.e ? { e: parser(x.e).expr() } : x)) });
  function un() { if (is('!')) { p++; return { t: 'not', a: un() }; } if (is('-')) { p++; return { t: 'neg', a: un() }; } return post(prim()); }
  function prim() { const x = T[p++] || fail('tugadi'); if (x.k === 'num' || x.k === 'str') return { t: 'lit', v: x.v }; if (x.k === 'path') return pathN(x.v);
    if (x.v === '(') { const e = expr(); eat(')'); return e; } if (x.v === '[') { const l = []; while (!is(']')) { l.push(expr()); if (is(',')) p++; } p++; return { t: 'list', l }; }
    if (x.v === '{') { const l = []; while (!is('}')) { const k = expr(); eat(':'); l.push([k, expr()]); if (is(',')) p++; } p++; return { t: 'map', l }; }
    if (x.k === 'id') return x.v === 'true' || x.v === 'false' ? { t: 'lit', v: x.v === 'true' } : x.v === 'null' ? { t: 'lit', v: null } : { t: 'id', v: x.v }; fail('ifoda ' + x.v); }
  const args = () => { eat('('); const a = []; while (!is(')')) { a.push(expr()); if (is(',')) p++; } p++; return a; };
  function post(e) { for (;;) { if (is('.')) { p++; const n = T[p++].v; e = is('(') ? { t: 'meth', o: e, n, a: args() } : { t: 'fld', o: e, n }; } else if (is('(')) e = { t: 'call', f: e.v, a: args() }; else if (is('[')) { p++; const i = expr(); eat(']'); e = { t: 'idx', o: e, i }; } else return e; } }
  function bin(min) { let a = un(); for (;;) { const o = pk().k === 'str' ? null : pk().v, b = BP[o]; if (!b || b < min) return a; p++; a = o === 'is' ? { t: 'is', a, v: T[p++].v } : { t: 'bin', o, a, b: bin(b + 1) }; } }
  function expr() { const c = bin(1); if (!is('?')) return c; p++; const a = expr(); eat(':'); return { t: 'if', c, a, b: expr() }; }
  function block() { const B = { fns: {}, allow: [], kids: [] }; while (!is('}')) {
    if (is('function')) { p++; const n = T[p++].v, ps = []; eat('('); while (!is(')')) { ps.push(T[p++].v); if (is(',')) p++; } p++; eat('{'); const lets = []; while (is('let')) { p++; const v = T[p++].v; eat('='); lets.push([v, expr()]); eat(';'); } eat('return'); const e = expr(); if (is(';')) p++; eat('}'); B.fns[n] = { ps, lets, e }; }
    else if (is('allow')) { p++; const ops = [T[p++].v]; while (is(',')) { p++; ops.push(T[p++].v); } let c = { t: 'lit', v: true }; if (is(':')) { p++; eat('if'); c = expr(); } eat(';'); B.allow.push({ ops, c }); }
    else if (is('match')) { p++; const path = T[p++].v; eat('{'); const k = block(); eat('}'); k.path = path; B.kids.push(k); } else fail('blok ' + pk().v); } return B; }
  return { expr, all() { eat('rules_version'); eat('='); p++; eat(';'); eat('service'); while (!is('{')) p++; p++; const B = block(); eat('}'); if (p < T.length) fail('ortiqcha matn'); return B; } };
}
const OPS = { read: ['get', 'list'], write: ['create', 'update', 'delete'] }, ROOT = '/databases/(default)/documents/';
export function rules(text) {
  const R = parser(lex(text)).all();
  // Bitta amalni tekshirish: { op, path, auth, now, db: Map, after: Map, data }
  return function check({ op, path, auth, now, db, after }) {
    const segs = ('databases/(default)/documents/' + path).split('/'), cur = db.get(path), nx = after?.get(path);
    const G = { request: { auth, time: new TS(now), resource: nx ? { data: nx } : null }, resource: cur ? { data: cur, id: segs.at(-1) } : null }; let gets = new Set();
    const rd = (pv, m) => { const k = pv.s.startsWith(ROOT) ? pv.s.slice(ROOT.length) : fail('manzil ' + pv.s); gets.add((m === db ? 'b:' : 'a:') + k); return m.get(k); };
    const FN = { get: x => { const v = rd(x, db); return v ? { data: v } : fail('yoʻq ' + x.s); }, exists: x => !!rd(x, db), getAfter: x => { const v = rd(x, after || db); return v ? { data: v } : fail('yoʻq ' + x.s); }, existsAfter: x => !!rd(x, after || db),
      int: x => (Number.isInteger(+x) && x !== '' ? +x : fail('int')), string: x => (x === null || typeof x === 'object' ? fail('string') : String(x)) };
    const TYPE = { string: v => typeof v === 'string', int: Number.isInteger, bool: v => typeof v === 'boolean', map: isMap, list: Array.isArray, timestamp: v => v instanceof TS };
    const M = { size: o => (typeof o === 'string' || Array.isArray(o) ? o.length : o instanceof SetV ? o.a.length : isMap(o) ? Object.keys(o).length : fail('size')), keys: o => (isMap(o) ? new SetV(Object.keys(o)) : fail('keys')), values: o => (isMap(o) ? new SetV(Object.values(o)) : fail('values')),
      get: (o, k, dv) => (isMap(o) ? (Object.hasOwn(o, k) ? o[k] : dv) : fail('get')), hasOnly: (o, l) => lst(o).every(x => l.some(y => eq(x, y))), hasAll: (o, l) => l.every(x => lst(o).some(y => eq(x, y))), hasAny: (o, l) => l.some(x => lst(o).some(y => eq(x, y))),
      matches: (o, rx) => (typeof o === 'string' ? new RegExp('^(?:' + rx + ')$').test(o) : fail('matches')), split: (o, s) => o.split(s), diff: (a, b) => (isMap(a) && isMap(b) ? new MapDiff(a, b) : fail('diff')),
      affectedKeys: o => new SetV([...Object.keys(o.a), ...Object.keys(o.b)].filter(k => !(Object.hasOwn(o.a, k) && Object.hasOwn(o.b, k) && eq(o.a[k], o.b[k])))), toMillis: o => o.ms };
    const lst = o => (o instanceof SetV ? o.a : Array.isArray(o) ? o : fail('roʻyxat emas')); const UNIT = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 };
    const run = (e, E) => { switch (e.t) {
      case 'lit': return e.v; case 'list': return e.l.map(x => run(x, E)); case 'map': return Object.fromEntries(e.l.map(([k, v]) => [run(k, E), run(v, E)]));
      case 'id': return e.v in E.v ? E.v[e.v] : e.v in G ? G[e.v] : fail('nom ' + e.v);
      case 'path': return new PathV('/' + e.segs.map(x => (x.s ?? (z => (typeof z === 'string' && z !== '' && !z.includes('/') ? z : fail('manzil boʻlagi')))(run(x.e, E)))).join('/'));
      case 'fld': { const o = run(e.o, E); return o !== null && typeof o === 'object' && Object.hasOwn(o, e.n) ? o[e.n] : fail('maydon ' + e.n); }
      case 'idx': { const o = run(e.o, E), i = run(e.i, E); return Object.hasOwn(o, i) ? o[i] : fail('indeks'); }
      case 'not': { const v = run(e.a, E); return typeof v === 'boolean' ? !v : fail('!'); } case 'neg': return -run(e.a, E);
      case 'is': return (TYPE[e.v] || fail('tur ' + e.v))(run(e.a, E)); case 'if': return run(e.c, E) === true ? run(e.a, E) : run(e.b, E);
      case 'call': { if (FN[e.f]) return FN[e.f](...e.a.map(x => run(x, E))); let s = E.s; while (s && !Object.hasOwn(s.fns, e.f)) s = s.up; if (!s) fail('funksiya ' + e.f); const f = s.fns[e.f], v = { ...s.v }; if (f.ps.length !== e.a.length) fail('parametr ' + e.f); f.ps.forEach((n, i) => { v[n] = run(e.a[i], E); }); const E2 = { v, s }; for (const [n, x] of f.lets) v[n] = run(x, E2); return run(f.e, E2); }
      case 'meth': { if (e.o.t === 'id' && e.o.v === 'duration') return new Dur(run(e.a[0], E) * UNIT[run(e.a[1], E)]); if (e.o.t === 'id' && e.o.v === 'timestamp') { const a = e.a.map(x => run(x, E)); return new TS(e.n === 'date' ? Date.UTC(a[0], a[1] - 1, a[2]) : a[0]); } const o = run(e.o, E); return (M[e.n] || fail('usul ' + e.n))(o, ...e.a.map(x => run(x, E))); }
      case 'bin': { if (e.o === '||' || e.o === '&&') { const stop = e.o === '||'; let er, a; try { a = run(e.a, E); if (a === stop) return stop; if (typeof a !== 'boolean') fail('mantiq'); } catch (x) { er = x; } const b = run(e.b, E); if (b === stop) return stop; if (er) throw er; return typeof b === 'boolean' ? b : fail('mantiq'); }
        const a = run(e.a, E), b = run(e.b, E); switch (e.o) { case '==': return eq(a, b); case '!=': return !eq(a, b); case 'in': return isMap(b) ? Object.hasOwn(b, a) : lst(b).some(x => eq(x, a)); }
        if (e.o === '+' || e.o === '-') { const s = e.o === '+' ? 1 : -1; if (a instanceof TS && b instanceof Dur) return new TS(a.ms + s * b.ms); if (typeof a === 'string' && typeof b === 'string' && s > 0) return a + b; if (typeof a === 'number' && typeof b === 'number') return a + s * b; fail('qoʻshish'); }
        const ok = typeof a === typeof b && ['number', 'string'].includes(typeof a) || a instanceof TS && b instanceof TS; if (!ok) fail('taqqoslash'); const x = a instanceof TS ? a.ms : a, y = b instanceof TS ? b.ms : b; return e.o === '<' ? x < y : e.o === '>' ? x > y : e.o === '<=' ? x <= y : e.o === '>=' ? x >= y : x * y; } } };
    const why = []; let maxGets = 0;
    const walk = (B, i, v, up) => { const s = { fns: B.fns, v, up }; if (i === segs.length) for (const a of B.allow) if (a.ops.some(o => o === op || OPS[o]?.includes(op))) { gets = new Set(); try { if (run(a.c, { v, s }) === true) { maxGets = gets.size; return true; } } catch (x) { why.push(x.message); } maxGets = Math.max(maxGets, gets.size); }
      return B.kids.some(k => { const w = { ...v }; if (i + k.path.length > segs.length) return false; for (let j = 0; j < k.path.length; j++) { const x = k.path[j]; if (x.w) w[x.w] = segs[i + j]; else if (x.s !== segs[i + j]) return false; } return walk(k, i + k.path.length, w, s); }); };
    const ok = walk(R, 0, {}, null); return { ok, why, gets: maxGets };
  };
}
