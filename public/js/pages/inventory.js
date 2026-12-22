// Inventarizatsiya: jihozlar roʻyxati, holati, ta’mirlash tarixi. Murojaat bilan bogʻlanadi (usta ishni boshlasa/tugatsa holat yangilanadi).
// Jihoz shikastlanganligi talabaning aybdorligini anglatmaydi: qaror vakolatli shaxs tekshiruvidan keyin qabul qilinadi.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, note, setTitle, modal, dangerBtn, errMsg, pageHead, filterBar, askDlg } from '../core/ui.js';
import { compress } from '../core/image.js';
import { floorsOf, roomsOf } from '../data/model.js';
import { INV_STATE } from './rooms.js';
import { inp, sel, area, fmtDate, pickFile, exportCSV, track, ymd, keepF, saveF, parseLocal, pillOf, money, dataTable } from './kit.js';

export const INV_DEFAULT_CATS = ['Karavat', 'Matras', 'Stol', 'Stul', 'Shkaf', 'Muzlatkich', 'Kir yuvish mashinasi', 'Konditsioner', 'Televizor', 'Elektr jihozlari', 'Oshxona anjomlari', 'Sanitariya jihozlari', 'Boshqa'];

export default function inventory(ctx) {
  const { S, api } = ctx, u = S.user, admin = u.role === 'admin', canFix = admin || u.role === 'tech' || u.role === 'cleaner';
  setTitle('Inventarizatsiya');
  let shown = 50, list = [], cats = INV_DEFAULT_CATS, F = { ...keepF('inv', { q: '', floor: '', room: '', state: '', cat: '' }), ...(ctx.query?.q ? { q: ctx.query.q, floor: '', state: '', cat: '' } : {}) }, trash = false;
  const box = h('div', null, loading(3)), bar = h('div'); let fb = null;
  const wh = u.role === 'leader' && u.floor ? [['floor', '==', u.floor]] : [];
  let people = [];
  const stops = [
    ...(admin ? [api.watchResidents({ status: 'active' }, l => { people = l; }, () => {})] : []),
    api.gwatch('inventory', wh, l => { list = l; drawBar(); draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e)))),
    api.gdoc('config', 'invCats', d => { cats = d?.list?.length ? d.list : INV_DEFAULT_CATS; drawBar(); draw(); }, () => {}),
  ];
  function drawBar() {
    const q = inp({ type: 'search', placeholder: 'Nomi, raqami yoki xona', value: F.q, oninput: e => { F.q = e.target.value; draw(); } });
    const mk = (k, opts, ph) => sel([['', ph], ...opts], F[k], { onchange: e => { F[k] = e.target.value; draw(); } });
    const cnt = k => list.filter(x => !x.deleted && x.state === k).reduce((a, x) => a + (x.qty || 1), 0);
    fb = filterBar({ search: q, onClear: () => { Object.assign(F, { q: '', floor: '', state: '', cat: '' }); drawBar(); draw(); },
      fields: [['Qavat', mk('floor', floorsOf(S.pub).map(f => [f, `${f}-qavat`]), 'Barcha qavatlar')], ['Holat', mk('state', Object.entries(INV_STATE).map(([k, l]) => [k, `${l} (${cnt(k)})`]), 'Barcha holatlar')], ['Tur', mk('cat', cats.map(c => [c, c]), 'Barcha turlar')]] });
    clear(bar, fb.el);
  }
  const visible = () => list.filter(x => !!x.deleted === trash).filter(x => (!F.floor || x.floor === +F.floor) && (!F.state || x.state === F.state) && (!F.cat || x.cat === F.cat)
    && (!F.q || `${x.name} ${x.code} ${x.room} ${x.cat}`.toLowerCase().includes(F.q.toLowerCase()))).sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  function draw() {
    saveF('inv', F);
    const v = visible(); fb?.set(v.length, !!(F.q || F.floor || F.state || F.cat));
    clear(box,
      v.length ? invTable(v) : (list || []).some(x => !x.deleted) || trash ? empty(trash ? 'Savatcha boʻsh' : 'Jihoz topilmadi') : empty('Hali jihoz yoʻq', 'Qoʻshilgan jihozlar xonasi va holati bilan shu yerda turadi.'));
  }
  const invTable = v => dataTable('inv' + (trash ? 't' : ''), [{ h: 'Raqam', v: x => h('span', { class: 'mono nowrap' }, x.code), s: x => x.code }, { h: 'Nomi', t: true, v: x => x.name }, { h: 'Soni', n: true, v: x => x.qty || 1 }, { h: 'Joyi', v: x => (x.room ? h('a', { href: '#/room/' + x.room }, `${x.room}-xona`) : `${x.floor}-qavat, umumiy`), s: x => +x.room || x.floor }, { h: 'Holat', v: x => pillOf('inv', x.state), s: x => INV_STATE[x.state] }, { h: 'Mas’ul', v: x => x.holderName || x.owner || '—' }], v, draw,
    { onRow: detail, menu: x => trash ? [admin && ['Tiklash', () => api.gupdate('inventory', x.id, { deleted: false, deletedAt: api.DEL, updatedAt: api.NOW }).then(() => toast('Tiklandi'))]] : [canFix && ['Holatini oʻzgartirish', () => stateDlg(x)], admin && ['Tahrirlash', () => editDlg(x)]] });
  function detail(x) {
    const m = modal({ title: x.name, wide: true, body: h('div', { class: 'stack' },
      x.photo ? h('img', { class: 'doc-img', src: x.photo, alt: '' }) : null,
      h('div', { class: 'small' }, `Raqam: ${x.code}, Soni: ${x.qty || 1}, Qabul qilingan: ${fmtDate(x.acquired)}, Holati: ${INV_STATE[x.state]}`),
      admin && x.value ? h('div', { class: 'small' }, `Qiymati: ${money(x.value)}`) : null,
      x.note ? h('p', null, x.note) : null,
      h('h3', null, 'Joylashuv tarixi'), (x.moves || []).length ? h('ul', { class: 'plain small' }, x.moves.slice().reverse().map(mv => h('li', null, `${fmtDate(mv.at)} — ${mv.from} → ${mv.to}`, h('span', { class: 'muted' }, ` (${mv.by})`)))) : h('p', { class: 'muted small' }, 'Koʻchirilmagan'),
      h('h3', null, 'Ta’mirlash tarixi'), (x.repairs || []).length ? h('ul', { class: 'plain' }, x.repairs.slice().reverse().map(r => h('li', null, `${fmtDate(r.at)} — ${r.text}`, r.by ? h('span', { class: 'muted' }, ` (${r.by})`) : null))) : h('p', { class: 'muted small' }, 'Yozuv yoʻq.')),
      actions: [admin ? dangerBtn('Savatchaga', async () => { await api.gupdate('inventory', x.id, { deleted: true, deletedAt: api.NOW, updatedAt: api.NOW }); toast('Savatchaga olindi'); m.close(); }, 'btn btn-danger') : null, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')].filter(Boolean) });
  }
  function stateDlg(x) {
    const st = sel(Object.entries(INV_STATE), x.state), tx = area({ maxlength: 300, placeholder: 'Nima qilindi? (ta’mirlash tarixiga yoziladi)' }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: x.name, body: h('div', { class: 'form' }, field('Holati', st), field('Izoh', tx)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      const repairs = [...(x.repairs || [])];
      if (tx.value.trim()) repairs.push({ at: Date.now(), text: tx.value.trim(), by: u.name });
      await api.gupdate('inventory', x.id, { state: st.value, repairs, updatedAt: api.NOW });
      if (admin) await track(api, S, { area: 'Inventar', label: `${x.name}: holat ${INV_STATE[x.state]} → ${INV_STATE[st.value]}`, path: 'inventory', id: x.id, before: { state: x.state }, after: { state: st.value } });
      m.close(); toast('Saqlandi');
    });
  }
  function editDlg(x) {
    const e = x || {};
    const nm = inp({ value: e.name || '', maxlength: 80 }), ct = sel(cats.map(c => [c, c]), e.cat || cats[0]), qty = inp({ type: 'number', min: 1, value: e.qty || 1 });
    const fl = sel(floorsOf(S.pub).map(f => [f, `${f}-qavat`]), e.floor || floorsOf(S.pub)[0]), rm = sel([], '');
    const fill = () => { rm.replaceChildren(...[['', '— xonasiz (umumiy) —'], ...roomsOf(S.pub, +fl.value).map(r => [r, `${r}-xona`])].map(([v, l]) => h('option', { value: v, selected: v === e.room || null }, l))); };
    fl.onchange = fill; fill();
    const acq = inp({ type: 'date', value: ymd(e.acquired || Date.now()) }), val = inp({ type: 'number', min: 0, value: e.value || '', placeholder: 'soʻm (ixtiyoriy)' }), own = inp({ value: e.owner || u.name, maxlength: 60 }), nt = area({ value: e.note || '', maxlength: 400 });
    const st = sel(Object.entries(INV_STATE), e.state || 'ok');
    const hold = sel([], '');
    const fillHold = () => hold.replaceChildren(...[['', '— topshirilmagan —'], ...people.filter(p => p.room === rm.value).map(p => [p.id, p.name])].map(([v, l]) => h('option', { value: v, selected: v === e.holderRid || null }, l)));
    rm.onchange = fillHold; fillHold();
    let photo = e.photo || '';
    const pb = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, icon('image'), photo ? 'Rasmni almashtirish' : 'Rasm qoʻshish');
    pb.onclick = () => pickFile('image/*', async f => { try { photo = await compress(f, { side: 640, limit: 110000 }); pb.textContent = 'Rasm tanlandi'; } catch (er) { toast(er.message || errMsg(er), 'bad'); } });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: x ? 'Jihozni oʻzgartirish' : 'Yangi jihoz', wide: true, body: h('div', { class: 'form' },
      field('Nomi', nm), h('div', { class: 'form-2' }, field('Turi', ct), field('Soni', qty)), h('div', { class: 'form-2' }, field('Qavat', fl), field('Xona', rm)),
      field('Talabaga topshirilgan (ixtiyoriy)', hold, 'Talaba joylashtirilganda jihoz unga topshirilganini qayd etadi. Chiqib ketganda tekshiriladi.'),
      h('div', { class: 'form-2' }, field('Qabul qilingan sana', acq), field('Holati', st)), h('div', { class: 'form-2' }, field('Qiymati', val), field('Mas’ul xodim', own)), field('Izoh', nt), pb,
      h('button', { class: 'btn btn-link btn-sm', type: 'button', onclick: newCat }, '+ Yangi tur yaratish')),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    async function newCat() {
      const n = await askDlg({ title: 'Yangi jihoz turi', label: 'Nomi', ok: 'Qoʻshish' }); if (!n) return;
      api.gset('config', 'invCats', { list: [...new Set([...cats, n.trim()])] }).then(() => { toast('Tur qoʻshildi'); ct.append(h('option', { value: n.trim() }, n.trim())); ct.value = n.trim(); });
    }
    b.onclick = () => busy(b, async () => {
      if (nm.value.trim().length < 2) return toast('Nomini yozing.', 'bad');
      const data = { name: nm.value.trim(), cat: ct.value, qty: Math.max(1, +qty.value || 1), floor: +fl.value, room: rm.value, acquired: (parseLocal(acq.value) || Date.now()), state: st.value, holderRid: hold.value, holderName: people.find(p => p.id === hold.value)?.name || '', value: +val.value || 0, owner: own.value.trim(), note: nt.value.trim(), photo, updatedAt: api.NOW };
      // Koʻchirildi: eski va yangi joy, sana, xodim saqlanadi (buyum bitta yozuv — ikki xonada sanalmaydi)
      const where = (f, r) => `${f || '—'}-qavat, ${r ? r + '-xona' : 'umumiy'}`;
      if (x && (x.room !== data.room || +x.floor !== +data.floor)) data.moves = [...(x.moves || []), { at: Date.now(), from: where(x.floor, x.room), to: where(data.floor, data.room), by: S.user.name }];
      if (x) { await api.gupdate('inventory', x.id, data); await track(api, S, { area: 'Inventar', label: `${data.name} oʻzgartirildi`, path: 'inventory', id: x.id, before: pickKeys(x, data), after: pickKeys(data, data) }); }
      else {
        const max = Math.max(0, ...list.map(i => parseInt(String(i.code || '').replace(/\D/g, ''), 10) || 0));
        await api.gadd('inventory', { ...data, code: 'INV-' + String(max + 1).padStart(4, '0'), repairs: [], deleted: false, holderRid: '', holderName: '', createdAt: api.NOW });
      }
      m.close(); toast('Saqlandi');
    });
  }
  const pickKeys = (o, ref) => Object.fromEntries(Object.keys(ref).filter(k => k !== 'photo' && k !== 'updatedAt').map(k => [k, o[k] ?? null]));
  drawBar();
  const csv = () => exportCSV('inventar', ['Raqam', 'Nomi', 'Turi', 'Soni', 'Qavat', 'Xona', 'Holati', 'Qabul qilingan', 'Mas’ul', 'Qiymati'], list.filter(x => !x.deleted).map(x => [x.code, x.name, x.cat, x.qty, x.floor, x.room, INV_STATE[x.state], fmtDate(x.acquired), x.owner, admin ? x.value : '']));
  return { el: h('div', { class: 'stack' }, pageHead('Inventarizatsiya', h('div', { class: 'row' }, admin ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => editDlg() }, 'Jihoz qoʻshish') : null,
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: csv }, icon('download'), 'CSV'),
      admin ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: e => { trash = !trash; e.currentTarget.textContent = trash ? 'Jihozlar' : 'Savatcha'; draw(); } }, 'Savatcha') : null)),
    bar, box, null),
    stop: () => stops.forEach(s => s?.()) };
}

// Murojaat → inventar: usta ishni boshlasa «ta’mirlanmoqda», bajarsa «yaxshi» + tarixga yozuv
export async function syncInventory(api, S, r, action) {
  if (!r?.invId) return;
  const x = await api.gget('inventory', r.invId).catch(() => null); if (!x) return;
  if (action === 'start' || action === 'accept') return api.gupdate('inventory', x.id, { state: 'fixing', updatedAt: api.NOW }).catch(() => {});
  if (action === 'done') return api.gupdate('inventory', x.id, { state: 'ok', repairs: [...(x.repairs || []), { at: Date.now(), text: `Murojaat SD-${String(r.no).padStart(6, '0')}: ${r.title}`, by: S.user.name }], updatedAt: api.NOW }).catch(() => {});
}
