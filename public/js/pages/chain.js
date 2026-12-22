// Rahbariyatga hisobot: tarbiyachi tayyorlaydi (qoralama mumkin) → mas’ul shaxs tekshiradi → admin tekshiradi, tuzatadi va tasdiqlaydi → prorektor.
// Raqam tuzatilsa: manba qiymati, yangi qiymat, asos, muallif va vaqt saqlanadi. Har oʻtishda versiya arxivga tushadi.
// Tasdiqlangan hisobotga tuzatish: avvalgi rasmiy nusxa prorektorda qoladi, yangi tahrir qayta tasdiqqa ketadi.
import { h, clear } from '../core/dom.js';
import { binBtn } from './bin.js';
import { HOLAT } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, setTitle, modal, pageHead, errMsg } from '../core/ui.js';
import { ttjName, TTJS, ttjActive, tkDate, dayBase, DAY, REP_KEYS, checkReport } from '../data/model.js';
import { DEMO } from '../config.js';
import { fmtDT, pill, inp, area, sel, dmy, num } from './kit.js';

export const RST = HOLAT.report;
export { REP_KEYS };
const d2 = dmy;
const fin = (r, k) => r.corr?.[k] ? r.corr[k].val : r.snap?.[k];
const show = (k, v) => (k === 'attPct' && v != null ? `${num(v)}%` : num(v));
export { show as showRep };

// Qaysi bosqich kimda: shu rol uchun «navbatdagi» hisobotlar
const MINE = { curator: ['curator', 'returned_c'], uadmin: ['admin'], super: ['admin'], admin: ['returned_t', 'draft'] };

// Raqamlar bloki. o.edit(k) — katak bosilsa shu raqam tahrirga ochiladi; o.fixed — prorektorga: faqat «Tuzatilgan» belgisi va yakuniy qiymat
export function repNums(r, o = {}) {
  return h('div', { class: 'rep-nums' }, Object.entries(REP_KEYS).map(([k, l]) => { const c = r.corr?.[k], fx = o.fixed ? o.fixed[k] : !!c;
    return h(o.edit ? 'button' : 'div', { class: fx ? 'fixed' : null, type: o.edit ? 'button' : null, 'aria-label': o.edit ? `${l}: ${show(k, fin(r, k))}, tahrirlash` : null, onclick: o.edit ? () => o.edit(k) : null, title: c && !o.fixed ? `Manba: ${show(k, c.src)}, tuzatildi: ${show(k, c.val)}, asos: ${c.reason}, ${c.by}, ${fmtDT(c.at)}` : null },
      h('b', null, show(k, fin(r, k))), h('span', null, l), fx ? h('small', null, o.fixed || !c ? 'Tuzatilgan' : `Tuzatilgan, manba ${show(k, c.src)}`) : null); }));
}

export default function chain(ctx) {
  const { S, api } = ctx, u = S.user, role = u.actAs || u.role, power = role === 'uadmin' || role === 'super';
  const TITLE = { admin: 'Rahbariyatga yuborish', prorector: 'Tasdiqlangan hisobotlar', curator: 'Hisobotlarni tekshirish' }[role] || 'Hisobotlarni tasdiqlash';
  setTitle(TITLE);
  let openId = ctx.query?.id || '', firstDraw = true; const opened = new Set(openId ? [openId] : []);
  let tab = role === 'prorector' ? 'approved' : 'queue', data = [];
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), body = h('div', { class: 'stack' }, loading(3)), cover = h('div'), digBox = h('div');
  let digests = [];
  const groups = role === 'prorector' ? { approved: () => true }
    : { queue: r => (MINE[role] || []).includes(r.status), all: () => true, approved: r => r.status === 'approved' };
  const names = { queue: role === 'admin' ? 'Qoralama va qaytarilgan' : 'Tekshiruvni kutmoqda', all: 'Barchasi', approved: 'Tasdiqlangan' };
  function draw() {
    // Havoladan kelgan hisobot: oʻsha yorliq ochiladi va qator yoyiladi
    if (firstDraw && data.length) { firstDraw = false; const r = data.find(x => x.id === openId); if (r && !groups[tab](r)) tab = 'all'; if (!r) { const q = data.filter(groups[tab]); if (q.length === 1 || tab === 'queue' && q.length) opened.add(q[0].id); } }
    clear(tabs, Object.keys(groups).length > 1 ? Object.keys(groups).map(k => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } }, names[k], h('span', { class: 'cnt' }, data.filter(groups[k]).length))) : null);
    // Mas’ul shaxs va admin: har TTJ boʻyicha oxirgi hisobot — qaysi bosqichda, qaysi TTJ yubormagan, qaysi maydon boʻsh
    if (['curator', 'uadmin', 'super'].includes(role)) {
      const last = n => data.filter(r => r.ttj === n).sort((a, b) => b.updatedAt - a.updatedAt)[0];
      clear(cover, h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'TTJlar boʻyicha oxirgi hisobot'),
          h('div', { class: 'row' }, power && DEMO && api.demoReport ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: sampleDlg }, 'Namuna hisobot yaratish') : null,
            role === 'curator' || role === 'super' ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: digestDlg }, icon('send'), 'Yigʻma hisobot tayyorlash') : null)),
        h('div', { class: 'tbl-wrap', tabindex: 0 }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['TTJ', 'Bosqich', 'Davr', 'Oʻzgargan vaqti', 'Toʻldirilishi'].map(x => h('th', { scope: 'col' }, x)))), h('tbody', null, TTJS.filter(ttjActive).map(n => { const r = last(n), [t, c] = r ? RST[r.status] : RST.none;
          const miss = !r ? '—' : [!r.issues && 'muammolar', !r.help && 'yordam soʻrovi'].filter(Boolean).join(', ');
          return h('tr', null, h('td', null, r ? h('button', { class: 'record-link', type: 'button', onclick: () => show1(r) }, ttjName(n)) : h('b', null, ttjName(n))), h('td', null, h('span', { class: 'pill pill-' + c }, t)), h('td', null, r ? `${d2(r.from)}–${d2(r.to)}` : '—'), h('td', null, r ? fmtDT(r.updatedAt) : '—'), h('td', null, !r ? '—' : miss ? `Boʻsh: ${miss}` : 'Toʻliq')); }))))));
    }
    const l = data.filter(groups[tab]);
    clear(body, l.length ? h('div', { class: 'record-list' }, l.map(card)) : h('div', { class: 'card' }, empty(tab === 'queue' ? (role === 'admin' ? 'Tuzatiladigan hisobot yoʻq' : 'Tekshiriladigan hisobot yoʻq') : 'Hisobot yoʻq', data.length ? null : { admin: 'Yuborgan hisobotingiz va uning bosqichi shu yerda turadi.', prorector: 'Admin tasdiqlagan hisobot shu yerda chiqadi.' }[role] || 'Tarbiyachi hisobot yuborganda shu yerda chiqadi.', role === 'admin' && !data.length ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => newDlg() }, 'Yangi hisobot') : null)));
    if (openId) { const el = body.querySelector(`[data-rep="${CSS.escape(openId)}"]`); if (el) { openId = ''; requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })); } }
  }
  // Jadvaldan bitta hisobotni ochish
  function show1(r) { if (!groups[tab](r)) tab = 'all'; opened.add(r.id); openId = r.id; draw(); }
  // Yigʻma shakl: har TTJning oxirgi hisobotidagi raqamlar bitta jadvalda + umumiy xulosa
  const digTable = rows => h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl tbl-clean' }, h('thead', null, h('tr', null, ['TTJ', 'Bosqich', 'Yashovchi', 'Davomat', 'Sababsiz yoʻq', 'Murojaat', 'Bajarilgan', 'Muddati oʻtgan', 'Muammo'].map(t => h('th', null, t)))),
    h('tbody', null, rows.map(x => h('tr', null, h('td', null, h('b', null, x.name)), h('td', null, h('span', { class: 'pill pill-' + RST[x.status][1] }, RST[x.status][0])), h('td', null, num(x.residents)), h('td', null, show('attPct', x.attPct)), h('td', null, num(x.absent)),
      h('td', null, num(x.reqTotal)), h('td', null, num(x.reqDone)), h('td', null, num(x.reqLate)), h('td', { class: 'small' }, x.issues || '—'))))));
  function digestDlg() {
    const last = n => data.filter(r => r.ttj === n).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    const rows = TTJS.filter(ttjActive).map(n => { const r = last(n); const v = k => r ? fin(r, k) : null; return { name: ttjName(n), status: r?.status || 'none', residents: v('residents'), attPct: v('attPct'), absent: v('absent'), reqTotal: v('reqTotal'), reqDone: v('reqDone'), reqLate: v('reqLate'), issues: r?.issues || '' }; });
    const ta = area({ rows: 4, maxlength: 3000, placeholder: 'Bir necha TTJda takrorlangan muammo, umumiy tendensiya va tavsiya etilgan yechim' });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, icon('send'), 'Adminga yuborish');
    const miss = rows.filter(x => x.status === 'none');
    const m = modal({ title: 'Yigʻma hisobot', wide: true, body: h('div', { class: 'form' }, digTable(rows), miss.length ? h('div', { class: 'small danger-t' }, `Hisobot kelmagan: ${miss.map(x => x.name).join(', ')} (nol deb hisoblanmaydi)`) : null, field('Umumiy xulosa', ta)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.sendDigest({ text: ta.value }); m.close(); toast('Yigʻma hisobot adminga yuborildi'); }).catch(() => {});
  }
  function drawDig() {
    clear(digBox, digests.length && role !== 'admin' ? h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, `Mas’ul shaxs yigʻma hisobotlari (${digests.length})`)),
      h('div', { class: 'card-b stack' }, digests.slice(0, 3).map(d => h('details', null, h('summary', null, `${fmtDT(d.at)}, ${d.by}${d.missing?.length ? `, kelmagan: ${d.missing.join(', ')}` : ''}`),
        h('div', { class: 'stack' }, h('p', { class: 'small' }, d.text), digTable(d.rows)))))) : null);
  }
  function card(r) {
    const [st, col] = RST[r.status] || [r.status, 'gray'];
    const acts = [];
    if (role === 'admin' && ['returned_t', 'draft'].includes(r.status)) acts.push(
      h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => newDlg(r) }, r.status === 'draft' ? 'Tahrirlash va yuborish' : 'Tuzatib qayta yuborish'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => editDlg(r) }, 'Hisobotni tahrirlash'));
    if (role === 'curator' && MINE.curator.includes(r.status)) acts.push(
      h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: () => reviewDlg(r, 'approve') }, 'Adminga yuborish'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => reviewDlg(r, 'return') }, role === 'curator' ? 'Tarbiyachiga qaytarish' : 'Mas’ul shaxsga qaytarish'));
    if (power && r.status === 'admin') acts.push(
      h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => preview(r) }, icon('file'), 'Oldindan koʻrish va tasdiqlash'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => editDlg(r) }, 'Hisobotni tahrirlash'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => reviewDlg(r, 'return') }, role === 'curator' ? 'Tarbiyachiga qaytarish' : 'Mas’ul shaxsga qaytarish'));
    if (power && !['admin', 'draft'].includes(r.status)) acts.push(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => editDlg(r) }, 'Hisobotni tahrirlash'));
    if (role !== 'admin' && role !== 'prorector' && r.status !== 'admin') acts.push(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => preview(r) }, 'Koʻrish'));
    const el = h('details', { class: 'rep-row', 'data-rep': r.id, open: opened.has(r.id), ontoggle: () => { if (el.isConnected) el.open ? opened.add(r.id) : opened.delete(r.id); } },
      h('summary', null, h('b', null, ttjName(r.ttj)), h('span', null, `${dmy(r.from)} – ${dmy(r.to)}`), h('span', { class: 'small muted' }, fmtDT(r.approvedAt && r.status === 'approved' ? r.approvedAt : r.updatedAt)),
        h('span', { class: 'row' }, r.sample ? pill('Namuna', 'gray') : null, r.revision && role !== 'prorector' ? pill(`${r.revision}-tahrir`, 'gray') : null, r.revising ? pill(...RST.revising) : null, pill(st, col)), icon('right')),
      h('div', { class: 'card-b stack' },
        r.official && role !== 'prorector' ? h('div', { class: 'small note-line' }, icon('info'), 'Tuzatish tasdiqlanmaguncha prorektorda avvalgi rasmiy nusxa amalda.') : null,
        repNums(r, role === 'prorector' ? { fixed: r.corr || {} } : { edit: canEdit(r) ? k => editDlg(r, k) : null }),
        r.issues ? h('div', { class: 'small' }, h('b', null, 'Muammolar: '), r.issues) : null,
        r.help ? h('div', { class: 'small' }, h('b', null, 'Rahbariyat yordami: '), r.help) : null,
        r.curatorNote ? h('div', { class: 'small' }, h('b', null, 'Mas’ul shaxs: '), r.curatorNote) : null,
        r.adminNote ? h('div', { class: 'small' }, h('b', null, 'Admin: '), r.adminNote) : null,
        r.approvedAt ? h('div', { class: 'small muted' }, `Elektron tasdiq: ${fmtDT(r.approvedAt)}${r.approvedBy ? ', ' + r.approvedBy : ''}`) : null,
        role !== 'prorector' ? h('details', { class: 'small muted' }, h('summary', null, 'Tarix'), h('ul', null, (r.history || []).map(x => h('li', null, `${fmtDT(x.at)}, ${x.by}: ${x.text}`)))) : null,
        role !== 'prorector' && r.versions?.length ? h('details', { class: 'small' }, h('summary', null, `Versiyalar (${r.versions.length})`),
          h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl tbl-clean' }, h('thead', null, h('tr', null, ['№', 'Vaqt', 'Kim', 'Bosqich', 'Tuzatishlar'].map(t => h('th', null, t)))),
            h('tbody', null, r.versions.slice().reverse().map(v => h('tr', null, h('td', null, v.v), h('td', null, fmtDT(v.at)), h('td', null, v.by), h('td', null, v.label),
              h('td', null, Object.keys(v.corr || {}).map(k => `${REP_KEYS[k]}: ${show(k, v.corr[k].src)} → ${show(k, v.corr[k].val)}`).join('; ') || '—'))))))) : null,
        acts.length || power ? h('div', { class: 'row' }, acts, power ? binBtn(S, api, 'report', r.id, `${ttjName(r.ttj)}, ${dmy(r.from)} – ${dmy(r.to)}`) : null) : null));
    return el;
  }
  // Oldindan koʻrish: prorektor oladigan yakuniy koʻrinish (tuzatishlar belgilangan); admin shu yerdan tasdiqlaydi
  function preview(r) {
    const cs = Object.entries(r.corr || {});
    const can = power && r.status === 'admin';
    const m = modal({ title: `Prorektorga boradigan nusxa: ${ttjName(r.ttj)}, ${d2(r.from)}–${d2(r.to)}`, wide: true, body: h('div', { class: 'stack preview-rep' },
      repNums(r),
      cs.length ? h('div', { class: 'small' }, h('b', null, 'Tuzatishlar: '), h('ul', { class: 'plain' }, cs.map(([k, c]) => h('li', null, `${REP_KEYS[k]}: manba ${show(k, c.src)} → ${show(k, c.val)}. Asos: ${c.reason} (${c.by}, ${fmtDT(c.at)})`)))) : h('div', { class: 'small muted' }, 'Tuzatish yoʻq'),
      h('div', { class: 'small' }, h('b', null, 'Muhim muammolar: '), r.issues || '—'), h('div', { class: 'small' }, h('b', null, 'Kerakli qaror / yordam: '), r.help || '—'),
      r.curatorNote ? h('div', { class: 'small' }, h('b', null, 'Mas’ul shaxs izohi: '), r.curatorNote) : null),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish'),
        can ? h('button', { class: 'btn btn-ok', type: 'button', onclick: () => { m.close(); reviewDlg(r, 'approve'); } }, icon('check'), 'Tasdiqlash va prorektorga yuborish') : null] });
  }
  const canEdit = r => (role === 'admin' ? ['draft', 'returned_t'].includes(r.status) : power && r.status !== 'draft');
  // Hisobotni tahrirlash: manba, hozirgi va yangi qiymat yonma-yon. Bir nechta raqam bitta saqlashda, xato aynan oʻsha maydon ostida.
  function editDlg(r, focus) {
    const K = Object.keys(REP_KEYS), F = {}, back = new Set(), src = k => r.snap?.[k] ?? null, cur = k => fin(r, k) ?? null, base = r.rev || 0;
    const parse = v => { const s = v.trim().replace(/[\s\u00a0%]/g, '').replace(',', '.'); return s === '' ? null : Number(s); };
    const reason = area({ rows: 2, maxlength: 300, placeholder: 'Masalan: 2 talaba kecha joylashtirilgan, roʻyxatga kiritilmagan' }), rErr = h('div', { class: 'err', role: 'alert' }), warn = h('div', { class: 'err', role: 'alert' });
    const state = () => { const v = {}, ch = []; for (const k of K) { const n = back.has(k) ? src(k) : parse(F[k].inp.value); v[k] = n == null && !back.has(k) ? cur(k) : n; if (n != null && n !== cur(k) || back.has(k)) ch.push(k); } return { v, ch, err: checkReport(v, ch.filter(k => !(back.has(k) && v[k] == null)), r.snap || {}) }; };
    const draw = () => { const { err } = state(); for (const k of K) { const f = F[k]; f.err.textContent = err[k] || ''; f.inp.setAttribute('aria-invalid', String(!!err[k])); f.inp.classList.toggle('bad', !!err[k]); f.inp.disabled = back.has(k); if (f.back) f.back.textContent = back.has(k) ? 'Bekor qilish' : 'Manbaga qaytarish'; } warn.textContent = ''; return err; };
    const row = k => { const c = r.corr?.[k], e = h('div', { class: 'err', id: 'ed-' + k, role: 'alert' });
      const i = h('input', { class: 'input', type: 'text', inputmode: k === 'attPct' ? 'decimal' : 'numeric', autocomplete: 'off', 'data-k': k, 'aria-label': `${REP_KEYS[k]}, yangi qiymat`, 'aria-describedby': 'ed-' + k, oninput: draw });
      const bk = c ? h('button', { class: 'btn-link', type: 'button', onclick: () => { if (back.has(k)) { back.delete(k); i.value = ''; } else { back.add(k); i.value = src(k) == null ? '' : String(src(k)).replace('.', ','); } draw(); } }, 'Manbaga qaytarish') : null;
      F[k] = { inp: i, err: e, back: bk };
      return h('tr', null, h('td', { class: 'td-t' }, REP_KEYS[k]), h('td', { 'data-l': 'Manba', class: 'n' }, show(k, src(k))), h('td', { 'data-l': 'Hozirgi', class: 'n' }, show(k, cur(k)), c ? h('small', { title: `${c.reason} (${c.by}, ${fmtDT(c.at)})` }, 'Tuzatilgan') : null), h('td', { 'data-l': 'Yangi qiymat', class: 'td-in' }, i, e, bk)); };
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: `Hisobotni tahrirlash: ${ttjName(r.ttj)}, ${d2(r.from)}–${d2(r.to)}`, wide: true, body: h('div', { class: 'form' },
      r.status === 'approved' ? h('p', { class: 'small' }, 'Yangi tahrir qayta tasdiqlanguncha prorektorda hozirgi rasmiy nusxa qoladi.') : null,
      h('div', { class: 'tbl-wrap stackable edit-rep' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Koʻrsatkich'), h('th', { scope: 'col', class: 'n' }, 'Manba'), h('th', { scope: 'col', class: 'n' }, 'Hozirgi'), h('th', { scope: 'col' }, 'Yangi qiymat'))), h('tbody', null, K.map(row)))),
      field('Asos (majburiy)', reason), rErr, warn),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    if (focus) setTimeout(() => { F[focus].inp.focus(); F[focus].inp.scrollIntoView({ block: 'center' }); }, 30);
    b.onclick = () => { const { v, ch } = state(), err = draw(), bad = K.find(k => err[k]); rErr.textContent = '';
      if (bad) return F[bad].inp.focus();
      if (!ch.length) { warn.textContent = 'Yangi qiymat kiritilmagan.'; return; }
      if (reason.value.trim().length < 5) { rErr.textContent = 'Oʻzgartirish asosini yozing (kamida 5 belgi)'; return reason.focus(); }
      busy(b, async () => { try { await api.editReport(r.id, { set: Object.fromEntries(ch.filter(k => !back.has(k)).map(k => [k, v[k]])), restore: [...back], reason: reason.value, base }); m.close(); toast('Saqlandi, tarixga yozildi'); }
        catch (e) { warn.textContent = errMsg(e); } }); };
  }
  // Faqat namunada: istalgan TTJ va davr uchun sinov hisoboti
  function sampleDlg() {
    const now = Date.now(), tt = sel([['', 'Tanlang'], ...TTJS.filter(ttjActive).map(n => [n, ttjName(n)])], ''), from = inp({ type: 'date', value: tkDate(now - 6 * DAY) }), to = inp({ type: 'date', value: tkDate(now) }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yaratish');
    const m = modal({ title: 'Namuna hisobot yaratish', body: h('div', { class: 'form' }, field('TTJ', tt), h('div', { class: 'form-2' }, field('Davr boshi', from), field('Davr oxiri', to))), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { if (!tt.value) throw new Error('TTJni tanlang.'); const id = await api.demoReport({ ttj: +tt.value, from: dayBase(from.value), to: dayBase(to.value) + DAY - 1 }); m.close(); toast('Yaratildi'); setTimeout(() => { const r = data.find(x => x.id === id); if (r) { show1(r); editDlg(r); } }, 60); }).catch(() => {});
  }
  function reviewDlg(r, action) {
    const isAdmin = power;
    const nt = area({ maxlength: 400, placeholder: action === 'approve' ? 'Xulosa (ixtiyoriy)' : 'Qaytarish sababi' });
    const iss = isAdmin ? area({ rows: 3, value: r.issues || '' }) : null, hlp = isAdmin ? area({ rows: 2, value: r.help || '' }) : null;
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, action === 'approve' ? (isAdmin ? 'Tasdiqlash va prorektorga yuborish' : 'Tasdiqlash') : 'Qaytarish');
    const m = modal({ title: action === 'approve' ? 'Tasdiqlash' : 'Qaytarish', body: h('div', { class: 'form' },
      isAdmin ? field('Muammolar (tuzatish mumkin)', iss) : null, isAdmin ? field('Rahbariyat yordami', hlp) : null,
      field(action === 'approve' ? 'Xulosa' : 'Sabab', nt)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      await api.reviewReport(r.id, action, nt.value.trim(), isAdmin ? { issues: iss.value.trim(), help: hlp.value.trim() } : null, r.rev || 0);
      m.close(); toast(action === 'approve' ? 'Tasdiqlandi' : 'Qaytarildi');
    }).catch(() => {});
  }
  function newDlg(r) {
    const now = Date.now();
    const from = inp({ type: 'date', value: tkDate(r?.from || now - 6 * DAY), required: true, disabled: !!r });
    const to = inp({ type: 'date', value: tkDate(r?.to || now), required: true, disabled: !!r });
    const iss = area({ rows: 3, value: r?.issues || '', placeholder: 'Hal etilmagan muammolar' }), hlp = area({ rows: 2, value: r?.help || '', placeholder: 'TTJ oʻzi hal qila olmaydigan masala' });
    const send = draft => busy(draft ? bd : b, async () => {
      if (!r && (!from.reportValidity() || !to.reportValidity())) return;
      if (!r && from.value > to.value) return toast('Tugash sanasi boshlanish sanasidan oldin boʻlishi mumkin emas.', 'bad');
      await api.sendReport(r ? { id: r.id, issues: iss.value.trim(), help: hlp.value.trim(), draft } : { from: dayBase(from.value), to: dayBase(to.value) + DAY - 1, issues: iss.value.trim(), help: hlp.value.trim(), draft });
      m.close(); toast(draft ? 'Qoralama saqlandi' : 'Hisobot mas’ul shaxsga yuborildi');
    }).catch(() => {});
    const b = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => send(false) }, icon('send'), 'Mas’ul shaxsga yuborish');
    const bd = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => send(true) }, 'Qoralama sifatida saqlash');
    const m = modal({ title: r ? (r.status === 'draft' ? 'Qoralama' : 'Hisobotni tuzatish') : 'Rahbariyatga hisobot', body: h('div', { class: 'form' },
      r?.curatorNote && r.status === 'returned_t' ? h('div', { class: 'note note-warn' }, icon('alert'), h('div', null, h('b', null, 'Qaytarish sababi: '), r.curatorNote)) : null,
      h('div', { class: 'form-2' }, field('Davr boshi', from), field('Davr oxiri', to)), field('Muammolar', iss), field('Rahbariyat yordami', hlp),
      null),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), bd, b] });
  }
  const stop0 = api.watchReports(l => { data = l; draw(); }), stopD = api.watchDigests?.(l => { digests = l; drawDig(); }) || (() => {});
  const stop = () => { stop0(); stopD(); };
  const el = h('div', { class: 'stack' },
    pageHead(TITLE, role === 'admin' ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => newDlg() }, 'Yangi hisobot') : null),
    role === 'prorector' ? null : h('ol', { class: 'flow-line', 'aria-label': 'Hisobot yoʻli' }, ['Tarbiyachi', 'Mas’ul shaxs', 'Admin', 'Prorektor'].map((x, i) => h('li', { 'aria-current': { admin: 0, curator: 1, uadmin: 2, super: 2 }[role] === i ? 'step' : null }, x))),
    tabs, body, cover, digBox);
  return { el, stop };
}
