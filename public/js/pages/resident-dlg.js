// Talaba yozuvi bilan ishlaydigan oynalar: tahrirlash, koʻchirish, chiqarish, sardor soʻrovi, roʻyxatdan qoʻshish. Jadval ham, talaba sahifasi ham shundan oladi.
import { h, clear } from '../core/dom.js';
import { binItem } from './bin.js';
import { loading, failed, toast, busy, field, modal, confirmDlg } from '../core/ui.js';
import { floorsOf, roomsOf, floorOfRoom, capOf, roomInfo, accountOf, modOn } from '../data/model.js';
import { money } from './kit.js';

export function residentDlgs({ S, api }) {
  const me = S.user, fixed = me.role === 'leader' && me.floor ? me.floor : 0;
  // Chiqib ketayotganda: topshirilgan jihozlar va toʻlov qarzi tekshiriladi (toʻxtatmaydi, ogohlantiradi)
  async function leaveChecks(x) {
    const w = [];
    if (modOn('inventory')) { const it = (await api.glist('inventory', [['holderRid', '==', x.id]]).catch(() => [])).filter(i => !i.deleted); if (it.length) w.push(`Topshirilgan jihozlar qaytarilmagan: ${it.map(i => i.name).join(', ')}.`); }
    if (modOn('payments')) { const fees = await api.gget('config', 'fees').catch(() => null);
      if (fees?.total) { const [pays, acc] = await Promise.all([api.glist('payments', [['rid', '==', x.id]]).catch(() => []), api.gget('feeAcc', x.id).catch(() => null)]); const c = accountOf(fees, acc ? [{ ...acc, rid: x.id }] : [], pays, { rid: x.id, uid: x.uid }); if (c.remaining > 0) w.push(`Toʻlov qarzi bor: ${money(c.remaining)}.`); } }
    return w;
  }
  async function leaveAsk(x) {
    const w = await leaveChecks(x);
    if (!await confirmDlg({ title: `${x.name} TTJdan chiqarilsinmi?`, text: w.join('\n'), ok: 'Chiqarish', danger: true })) return;
    try { await leave(x, 'left'); toast('Faol roʻyxatdan chiqarildi'); } catch (e) { toast(e.message, 'bad'); }
  }
  async function leave(x, st, reason = '') {
    await api.updateResident(x.id, { status: st, req: null }, reason || 'TTJdan chiqdi');
    if (x.uid) await api.setUser(x.uid, { status: 'blocked' }).catch(() => {});
  }
  function editDlg(x) {
    const nm = h('input', { class: 'input', value: x.name, maxlength: 80 }), pt = h('input', { class: 'input', value: x.patronymic || '', maxlength: 40 }), ph = h('input', { class: 'input', type: 'tel', value: x.phone || '', maxlength: 20 });
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: 'Talaba ma’lumoti', body: h('div', { class: 'form' }, field('Ism va familiya', nm), h('div', { class: 'form-2' }, field('Otasining ismi', pt), field('Telefon', ph))),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
    btn.onclick = async () => {
      if (nm.value.trim().length < 3) return toast('Ism va familiyani yozing.', 'bad');
      try { await busy(btn, () => api.updateResident(x.id, { name: nm.value.trim(), patronymic: pt.value.trim(), phone: ph.value.trim() })); toast('Saqlandi'); m.close(); } catch { }
    };
  }
  function moveDlg(x) {
    const fs = h('select', { class: 'select' }, floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat`)));
    const rs = h('select', { class: 'select' });
    const all = Object.values(api._res || {}).filter(r => r.status === 'active');
    const free = r => (roomInfo(r)?.state && roomInfo(r).state !== 'ok') ? 0 : Math.max(0, capOf(S.pub, r) - all.filter(a => a.room === r).length);
    const fill = () => { rs.replaceChildren(...roomsOf(S.pub, +fs.value).filter(r => r === x.room || free(r) > 0).map(r => h('option', { value: r }, r === x.room ? `${r}-xona (hozirgi)` : `${r}-xona (${free(r)} joy boʻsh)`))); };
    fs.value = String(x.floor); fill(); rs.value = x.room; fs.onchange = fill;
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Koʻchirish');
    const m = modal({ title: `${x.name}: boshqa xonaga`, body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Qavat', fs), field('Xona', rs))), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
    btn.onclick = async () => {
      try {
        await busy(btn, async () => {
          if (rs.value !== x.room && free(rs.value) <= 0) throw new Error('Bu xonada boʻsh joy yoʻq yoki xona yopiq.');
          await api.updateResident(x.id, { floor: +fs.value, room: rs.value }, `${x.room} → ${rs.value}`);
          if (x.uid) await api.setUser(x.uid, { floor: +fs.value, room: rs.value });
        });
        toast('Koʻchirildi'); m.close();
      } catch { }
    };
  }
  function reqDlg(x) {
    const type = h('select', { class: 'select' }, h('option', { value: 'move' }, 'Boshqa xonaga koʻchirish'), h('option', { value: 'remove' }, 'TTJdan chiqib ketdi'));
    const rs = h('select', { class: 'select' }, floorsOf(S.pub).flatMap(f => roomsOf(S.pub, f)).map(r => h('option', { value: r }, `${r}-xona`)));
    rs.value = x.room;
    const nt = h('input', { class: 'input', maxlength: 200, placeholder: 'Izoh (ixtiyoriy)' });
    const rf = field('Qaysi xonaga', rs);
    type.onchange = () => { rf.hidden = type.value !== 'move'; };
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Tarbiyachiga yuborish');
    const m = modal({ title: x.name, body: h('div', { class: 'form' }, field('Soʻrov', type), rf, field('Izoh', nt)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
    btn.onclick = async () => {
      if (type.value === 'move' && rs.value === x.room) return toast('Boshqa xonani tanlang.', 'bad');
      const req = { type: type.value, toRoom: type.value === 'move' ? rs.value : '', note: nt.value.trim(), by: me.uid, byName: me.name, at: api.now() };
      try { await busy(btn, () => api.updateResident(x.id, { req })); toast('Soʻrov tarbiyachiga yuborildi'); m.close(); } catch { }
    };
  }
  // Excel’dan nusxa: har qatorda «Ism Familiya; xona»
  function bulkDlg() {
    const ta = h('textarea', { class: 'textarea', rows: 8, placeholder: 'Azizbek Ahmadaliyev; 307\nDilshod Rasulov; 307' });
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qoʻshish');
    const m = modal({ title: 'Roʻyxatdan qoʻshish', wide: true, body: h('div', { class: 'form' }, ta),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
    btn.onclick = async () => {
      const valid = new Set(floorsOf(S.pub).flatMap(f => roomsOf(S.pub, f)));
      const rows = ta.value.split(/\r?\n/).map(l => l.split(/[;\t,]/).map(s => s.trim())).filter(r => r[0]);
      const bad = rows.filter(([n, r]) => n.length < 3 || !valid.has(r) || (fixed && floorOfRoom(r) !== fixed));
      if (!rows.length) return toast('Roʻyxat boʻsh.', 'bad');
      if (bad.length) return toast(`${bad.length} ta qator notoʻgʻri (masalan: «${bad[0].join('; ')}»). Xona raqamini tekshiring.`, 'bad');
      try {
        await busy(btn, async () => { for (const [n, r] of rows) await api.addResident({ name: n, floor: floorOfRoom(r), room: r }); });
        toast(`${rows.length} ta talaba qoʻshildi`); m.close();
      } catch { }
    };
  }
  // Bitta talaba uchun «⋯» menyusi: [nom, amal, {danger}]
  function menu(x) {
    if (me.role !== 'admin') return x.status === 'active' && !x.req ? [['Koʻchirish yoki chiqarish soʻrovi', () => reqDlg(x)]] : [];
    const up = (p, label, ok) => async () => { try { await api.updateResident(x.id, p, label); toast(ok); } catch (e) { toast(e.message, 'bad'); } };
    if (x.status === 'active') return [['Tahrirlash', () => editDlg(x)], ['Koʻchirish', () => moveDlg(x)], ['TTJdan chiqarish', () => leaveAsk(x), { danger: true }], binItem(S, api, 'resident', x.id, x.name, () => { if (location.hash.startsWith('#/student/')) location.hash = '#/users'; })].filter(Boolean);
    return [['Tahrirlash', () => editDlg(x)], ['Qayta faollashtirish', up({ status: 'active' }, 'Qayta faollashtirildi', 'Qayta faollashtirildi')], x.status === 'left' ? ['Arxivlash', up({ status: 'archived' }, 'Arxivlandi', 'Arxivlandi')] : null,
      ['Ism va telefonni oʻchirish', async () => { if (await confirmDlg({ title: 'Ism va telefon oʻchirilsinmi?', text: 'Statistika qoladi. Ortga qaytarib boʻlmaydi.', ok: 'Oʻchirish', danger: true })) await up({ name: 'Anonim talaba', patronymic: '', phone: '' }, 'Shaxsiy ma’lumot oʻchirildi', 'Oʻchirildi')(); }, { danger: true }]].filter(Boolean);
  }
  // Sardor soʻrovini tasdiqlash yoki rad etish
  const answerReq = (x, yes) => !yes ? api.updateResident(x.id, { req: null }) : x.req.type === 'move' ? api.updateResident(x.id, { room: x.req.toRoom, floor: floorOfRoom(x.req.toRoom), req: null }, 'Sardor soʻrovi') : leave(x, 'left', 'Sardor soʻrovi');
  return { menu, editDlg, moveDlg, bulkDlg, answerReq };
}

// Tasdiqlashda talabani yashovchi yozuviga bogʻlash (ism bir xilligiga qarab avtomatik bogʻlanmaydi)
export function approveDlg(ctx, u) {
  const { api } = ctx;
  const box = h('div', null, loading(2));
  let pick = 'new';
  const btn = h('button', { class: 'btn btn-ok', type: 'button' }, 'Tasdiqlash');
  const m = modal({ title: `${u.name}, ${u.room}-xona`, body: h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'Shu odamning eski yozuvi boʻlsa, tanlang: davomat tarixi saqlanadi.'), box),
    actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { stop(); m.close(); } }, 'Bekor'), btn] });
  const stop = api.watchResidents({ floor: u.floor }, l => {
    const cands = l.filter(x => x.room === u.room && !x.uid);
    clear(box, h('div', { class: 'stack' },
      cands.map(x => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'link', value: x.id, checked: pick === x.id, onchange: () => { pick = x.id; } }), `Shu odam: ${x.name}`, h('span', { class: 'small muted' }, ` (qoʻshdi: ${x.addedByName || '—'})`))),
      h('label', { class: 'check' }, h('input', { type: 'radio', name: 'link', value: 'new', checked: pick === 'new', onchange: () => { pick = 'new'; } }), 'Yangi yozuv yaratish (roʻyxatda yoʻq)')));
  }, e => clear(box, failed(e)));
  btn.onclick = async () => {
    try {
      await busy(btn, async () => {
        let rid = pick;
        if (pick === 'new') rid = await api.addResident({ name: u.name, floor: u.floor, room: u.room, uid: u.uid });
        else await api.updateResident(pick, { uid: u.uid });
        await api.setUser(u.uid, { status: 'active', approvedBy: ctx.S.user.uid, residentId: rid });
      });
      toast(`${u.name} tasdiqlandi`); stop(); m.close();
    } catch { }
  };
}
