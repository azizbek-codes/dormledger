// Har rolning har menyu bandi: konsol xatosi, boʻsh sahifa, gorizontal siljish. node tests/sahifalar.mjs [kenglik,...]
import { openBrowser, sleep } from './cdp.mjs';
const URL0 = process.env.TTJ_URL || 'http://127.0.0.1:8771/?demo&nosw';
const WIDTHS = (process.argv[2] || '390,768,1440').split(',').map(Number);
export const ROLES = ['u:u_super', 'u:u_uadmin', 'u:u_cur', 'u:u_pro', 'u:u_dean1', '1:t1_admin', '1:t1_bino', '1:t1_head', '1:t1_l3', '1:t1_tech', '1:t1_clean', '1:t1_guard', '1:t1_s1'];
const b = await openBrowser(); await b.goto(URL0 + '#/login'); await sleep(800);
const has = await b.ev(async () => { const m = await import('/js/data/api.js'); m.api.demoAs('u:u_super'); return m.api.demoUsers().map(x => x.key); }); await sleep(600);
let bad = 0, pages = 0;
for (const k of ROLES) {
  if (!has.includes(k)) { console.log('hisob yoʻq:', k); continue; }
  await b.ev(async k => { const m = await import('/js/data/api.js'); m.api.demoAs(k); location.hash = '#/'; }, k); await sleep(500);
  const paths = await b.ev(async () => { const m = await import('/js/pages/more.js'), a = (await import('/js/data/api.js')).api; return [...new Set(['/', '/more', ...m.menuGroups(a.whoami()).flatMap(g => g[1].map(x => x[0]))])]; });
  for (const p of paths) {
    await b.ev(p => { location.hash = '#' + p; }, p); await sleep(200);
    for (const w of WIDTHS) {
      await b.size(w); await sleep(WIDTHS.length > 1 ? 80 : 20); const before = b.errors.length;
      const r = await b.ev(() => { const m = document.querySelector('#main'); const over = document.documentElement.scrollWidth - innerWidth;
        const scr = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth + 1) return true; return false; };
        const cut = [...document.querySelectorAll('#main :is(button, a, input, select, h1, h2, b)')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > innerWidth + 1 || q.left < -1) && !scr(e); }).slice(0, 2).map(e => 'kesilgan ' + e.tagName + ' «' + e.textContent.trim().slice(0, 24) + '»');
        const wide = over <= 1 && cut.length ? cut : over > 1 ? [...document.querySelectorAll('#main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.tbl-wrap,.tabs,.bars')).slice(0, 2).map(e => e.tagName + '.' + e.className) : [];
        return { hash: location.hash, len: m?.innerText.trim().length || 0, over, wide, h1: m?.querySelector('h1')?.textContent || '', err: !!m?.querySelector('.state.err'), skel: !!m?.querySelector('.skel'), txt: (m?.innerText.match(/undefined|\bNaN\b|\[object|\b[Mm]udir|\bSalom\b/) || [''])[0] }; });
      pages++;
      const why = [r.hash.split('?')[0] !== '#' + p && 'boshqa sahifa ' + r.hash, r.len < 15 && 'boʻsh', r.over > 1 && `siljish ${r.over}px ${r.wide}`, r.over <= 1 && r.wide.length && r.wide.join(', '), r.err && 'xato holati', r.skel && 'yuklanib qoldi', r.txt && 'matn: ' + r.txt, !r.h1 && 'h1 yoʻq'].filter(Boolean);
      if (why.length) { bad++; console.log(k, p, w, why.join('; ')); }
      if (b.errors.length > before) console.log('konsol', k, p, b.errors.slice(before)[0].slice(0, 300));
    }
  }
}
console.log(`Sahifa × kenglik: ${pages}, muammo: ${bad}, konsol xatosi: ${b.errors.length}`); for (const e of [...new Set(b.errors)].slice(0, 12)) console.log(' -', e.slice(0, 400));
b.close(); setTimeout(() => process.exit(bad || b.errors.length ? 1 : 0), 800);
