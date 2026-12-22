// Ijtimoiy faollik: tadbirlar (tarbiyachi, koordinator, sardor yaratadi), «Qatnashaman», ball va reyting; Yutuqlar (sertifikatlar).
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, setTitle, modal, errMsg, pageHead, confirmDlg } from '../core/ui.js';
import { compress } from '../core/image.js';
import { floorsOf } from '../data/model.js';
import T from '../i18n/uz.js';
import { inp, sel, area, pill, fmtDate, fmtDT, parseLocal, ymd } from './kit.js';

export const COIN_RULE = 'Qatnashish 1 ball, 3-oʻrin 2, 2-oʻrin 4, 1-oʻrin 6 ball';
const KIND = { event: 'Tadbir', contest: 'Musobaqa' };
const AKIND = { cert: 'Sertifikat', diploma: 'Diplom', honor: 'Faxriy yorliq' };

export default function activity(ctx) {
  const { S, api } = ctx, u = S.user;
  setTitle('Ijtimoiy faollik');
  return u.role === 'student' ? studentView(ctx) : staffView(ctx);
}

// ---------------- Talaba ----------------
function studentView({ S, api }) {
  let tab = 'up', acts = null;
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), body = h('div', { class: 'stack' }, loading(3)), head = h('div');
  function draw() {
    const c = api.myCoins() || { total: 0, items: [], rank: 0, of: 0 };
    clear(head, h('section', { class: 'card card-b points-card' },
      h('div', { class: 'points-big' }, h('b', null, c.total), h('span', null, 'ball')),
      h('div', { class: 'stack-s' }, c.rank ? h('div', null, h('b', null, `${c.rank}-oʻrin`), h('span', { class: 'muted' }, ` tadbirda qatnashgan ${c.of} talaba orasida`)) : h('div', { class: 'muted' }, 'Hali ball yoʻq'),
        h('div', { class: 'small muted' }, COIN_RULE))));
    clear(tabs, [['up', 'Tadbirlar'], ['mine', 'Mening faolligim'], ['top', 'Reyting']].map(([k, l]) => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } }, l)));
    if (!acts) return;
    if (tab === 'up') { const open = acts.filter(a => a.status === 'open');
      return clear(body, open.length ? open.map(a => actCard(a, h('div', { class: 'row' }, a.me.going
        ? [pill('Qatnashasiz', 'green'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.setGoing(a.id, false)) }, 'Bekor qilish')]
        : h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.setGoing(a.id, true)).then(() => toast('Roʻyxatga yozildingiz')) }, icon('check'), 'Qatnashaman')))) : h('div', { class: 'card' }, empty('Hozircha tadbir yoʻq', 'Tarbiyachi yoki sardor e’lon qilganda shu yerda chiqadi.'))); }
    if (tab === 'mine') return clear(body, c.items.length ? h('div', { class: 'card list' }, c.items.map(x => h('div', { class: 'item row between' },
      h('div', null, h('b', null, x.title), h('div', { class: 'small muted' }, fmtDate(x.at), x.place ? `, ${x.place}-oʻrin` : ', qatnashdi')),
      h('span', { class: 'points' }, `+${x.coins}`)))) : h('div', { class: 'card' }, empty('Hali tadbirda qatnashmagansiz', 'Qatnashgan tadbiringiz va ball shu yerda yigʻiladi.')));
    return clear(body, ratingCard(api.coinRating(10), S));
  }
  const stop = api.watchActs(l => { acts = l; draw(); });
  draw();
  return { el: h('div', { class: 'stack' }, pageHead('Ijtimoiy faollik'), head, tabs, body), stop };
}

function actCard(a, actions) {
  return h('section', { class: 'card card-b act' },
    h('div', { class: 'row between' }, h('div', { class: 'act-date' }, h('b', null, +ymd(a.at).slice(8)), h('span', null, T.months[+ymd(a.at).slice(5, 7) - 1])),
      h('div', { class: 'grow' }, h('div', { class: 'row', style: { gap: '6px' } }, h('b', null, a.title), pill(KIND[a.kind], 'gray'), a.floor ? pill(`${a.floor}-qavat`, 'gray') : null),
        h('div', { class: 'small muted' }, [fmtDT(a.at), a.place, `${a.nGoing} kishi yozilgan`].filter(Boolean).join(', ')), a.desc ? h('div', { class: 'small' }, a.desc) : null)),
    actions);
}

function ratingCard(list, S) {
  return list.length ? h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Eng faol talabalar'), null),
    h('div', { class: 'list' }, list.map((x, i) => h('div', { class: 'item row between' + (i < 3 ? ' top' + (i + 1) : '') },
      h('div', { class: 'row', style: { gap: '10px' } }, h('span', { class: 'rank' }, i + 1), h('div', null, h('b', null, x.name), h('div', { class: 'small muted' }, `${x.room}-xona`))),
      h('span', { class: 'points' }, x.coins)))))
    : h('div', { class: 'card' }, empty('Reyting hali boʻsh', 'Birinchi tadbir yakunlanganda hisoblanadi.'));
}

// ---------------- Tarbiyachi, koordinator, sardor ----------------
function staffView({ S, api }) {
  const u = S.user;
  let tab = 'open', acts = null, achv = [], residents = [];
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), body = h('div', { class: 'stack' }, loading(3));
  function draw() {
    const n = k => (acts || []).filter(a => a.status === k).length;
    clear(tabs, [['open', `Faol (${n('open')})`], ['closed', 'Yakunlangan'], ['top', 'Reyting'], ['ach', 'Yutuqlar']].map(([k, l]) => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } }, l)));
    if (!acts) return;
    if (tab === 'top') return clear(body, h('div', { class: 'small muted' }, COIN_RULE), ratingCard(api.coinRating(20), S));
    if (tab === 'ach') return clear(body, h('div', null, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => achDlg(api, residents) }, icon('plus'), 'Yutuq qoʻshish')),
      achv.length ? h('div', { class: 'card list' }, achv.map(a => achRow(api, a, true))) : h('div', { class: 'card' }, empty('Hali yutuq yoʻq', 'Qoʻshilgan sertifikat va diplomlar shu yerda chiqadi.')));
    const list = acts.filter(a => tab === 'open' ? a.status === 'open' : a.status !== 'open');
    clear(body, list.length ? list.map(a => actCard(a, h('div', { class: 'row' },
      a.status === 'open' ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => manage(a.id) }, icon('users'), `Qatnashchilar (${a.nGoing})`)
        : [pill(a.status === 'cancelled' ? 'Bekor qilingan' : `Yakunlangan: ${a.nAtt} qatnashdi`, a.status === 'cancelled' ? 'gray' : 'green'),
          a.status === 'closed' ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => manage(a.id) }, 'Natijalar') : null])))
      : h('div', { class: 'card' }, empty(tab === 'open' ? 'Faol tadbir yoʻq' : 'Yakunlangan tadbir yoʻq', tab === 'open' ? 'Yangi tadbir yaratilganda shu yerda chiqadi.' : 'Yakunlangan tadbir natijasi bilan shu yerda qoladi.')));
  }
  // Tadbir: yozilganlar, «qatnashdi» belgisi, oʻrinlar (musobaqada), yakunlash
  function manage(id) {
    const wrap = h('div', { class: 'stack' });
    const m = modal({ title: 'Qatnashchilar', wide: true, body: wrap, actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] });
    let q = '';
    const stopW = api.watchActs(l => { const a = l.find(x => x.id === id); if (!a || !document.body.contains(wrap)) return stopW?.(); drawM(a); });
    function drawM(a) {
      const open = a.status === 'open';
      const byId = Object.fromEntries(residents.map(r => [r.id, r]));
      const ids = [...new Set([...Object.keys(a.going || {}), ...Object.keys(a.attended || {}).filter(r => a.attended[r])])].filter(r => byId[r]);
      const add = q.length >= 2 ? residents.filter(r => !ids.includes(r.id) && (!a.floor || r.floor === a.floor) && `${r.name} ${r.room}`.toLowerCase().includes(q)).slice(0, 6) : [];
      const search = inp({ type: 'search', placeholder: 'Roʻyxatda yoʻq talabani qoʻshish: ism yoki xona', value: q, oninput: e => { q = e.target.value.trim().toLowerCase(); drawM(a); setTimeout(() => wrap.querySelector('input[type=search]')?.focus()); } });
      clear(wrap, h('div', { class: 'row between' }, h('div', null, h('b', null, a.title), h('div', { class: 'small muted' }, `${fmtDT(a.at)}, ${KIND[a.kind]}`)),
        h('div', { class: 'small' }, `Yozilgan: ${Object.keys(a.going || {}).length}, Qatnashdi: ${Object.values(a.attended || {}).filter(Boolean).length}`)),
        open ? search : null,
        add.length ? h('div', { class: 'card list' }, add.map(r => h('div', { class: 'item row between' }, h('span', null, r.name, h('span', { class: 'muted small' }, `, ${r.room}-xona`)),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.markAct(id, r.id, { attended: true })) }, icon('plus'), 'Qatnashdi')))) : null,
        ids.length ? h('div', { class: 'card list' }, ids.sort((x, y) => (a.places?.[x] || 9) - (a.places?.[y] || 9) || byId[x].name.localeCompare(byId[y].name)).map(rid => { const r = byId[rid], att = !!a.attended?.[rid], pl = a.places?.[rid] || 0;
          return h('div', { class: 'item row between act-row' },
            h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: att, disabled: !open, onchange: e => api.markAct(id, rid, { attended: e.target.checked }).catch(er => toast(errMsg(er), 'bad')) }),
              h('span', null, r.name, h('span', { class: 'muted small' }, `, ${r.room}-xona`))),
            a.kind === 'contest' ? (open ? sel([['0', 'Oʻrin yoʻq'], ['1', '1-oʻrin'], ['2', '2-oʻrin'], ['3', '3-oʻrin']], pl, { 'aria-label': 'Oʻrin', style: { maxWidth: '130px' }, onchange: e => api.markAct(id, rid, { place: +e.target.value }).catch(er => toast(errMsg(er), 'bad')) })
              : pl ? pill(`${pl}-oʻrin`, 'gray') : null) : null,
            att ? h('span', { class: 'points' }, `+${({ 1: 6, 2: 4, 3: 2 })[pl] || 1}`) : null); }))
          : h('p', { class: 'muted' }, 'Hali hech kim yozilmagan.'),
        open ? h('div', { class: 'row' },
          h('button', { class: 'btn btn-ok', type: 'button', onclick: async e => { const b = e.currentTarget; if (!await confirmDlg({ title: 'Tadbir yakunlansinmi?', text: 'Qatnashganlarga ball beriladi. Keyin oʻzgartirib boʻlmaydi.', ok: 'Yakunlash' })) return; busy(b, () => api.closeAct(id)).then(() => toast('Yakunlandi, ball berildi')); } }, icon('check'), 'Yakunlash va ball berish'),
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: async e => { const b = e.currentTarget; if (!await confirmDlg({ title: 'Tadbir bekor qilinsinmi?', ok: 'Bekor qilish', danger: true })) return; busy(b, () => api.cancelAct(id)).then(() => { toast('Bekor qilindi'); m.close(); }); } }, 'Bekor qilish')) : null);
    }
  }
  function newDlg() {
    const title = inp({ maxlength: 100, placeholder: 'Masalan: Shaxmat turniri' }), kind = sel([['event', 'Tadbir (qatnashganga 1 ball)'], ['contest', 'Musobaqa (oʻrinlar bilan)']], 'event');
    const at = inp({ type: 'datetime-local', value: `${ymd(Date.now() + 2 * 864e5)}T18:00` }), place = inp({ maxlength: 80, placeholder: 'Joy' }), desc = area({ maxlength: 500, placeholder: 'Qisqacha (ixtiyoriy)' });
    const fixed = u.role === 'leader' && u.floor;
    const floor = fixed ? null : sel([['0', 'Barcha qavatlar'], ...floorsOf(S.pub).map(f => [String(f), `${f}-qavat`])], '0');
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yaratish va xabar yuborish');
    const m = modal({ title: 'Yangi tadbir', body: h('div', { class: 'form' }, field('Nomi', title), field('Turi', kind), h('div', { class: 'form-2' }, field('Sana va vaqt', at), field('Joy', place)),
      fixed ? h('p', { class: 'small muted' }, `${u.floor}-qavat talabalariga`) : field('Kimlar uchun', floor), field('Tavsif', desc)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.createAct({ title: title.value, kind: kind.value, at: parseLocal(at.value), place: place.value, desc: desc.value, floor: floor ? +floor.value : 0 }); m.close(); toast('Tadbir yaratildi, talabalarga xabar ketdi'); });
  }
  const stops = [api.watchActs(l => { acts = l; draw(); }), api.watchAchv(l => { achv = l; if (tab === 'ach') draw(); }), api.watchResidents({ status: 'active' }, l => { residents = l; })];
  draw();
  return { el: h('div', { class: 'stack' }, pageHead('Ijtimoiy faollik', h('button', { class: 'btn btn-primary', type: 'button', onclick: newDlg }, icon('plus'), 'Yangi tadbir')), tabs, body), stop: () => stops.forEach(f => f?.()) };
}

function achRow(api, a, staff) {
  return h('div', { class: 'item row between ach' },
    h('div', { class: 'row', style: { gap: '12px' } }, h('span', { class: 'ach-i' }, icon('star')),
      h('div', null, h('b', null, a.title), h('div', { class: 'small muted' }, [staff ? `${a.name}, ${a.room}-xona` : null, AKIND[a.kind], a.org, fmtDate(a.date)].filter(Boolean).join(', ')))),
    h('div', { class: 'row' }, a.hasPhoto ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { const src = api.achvPhoto(a.id); const m = modal({ title: a.title, wide: true, body: h('img', { src, alt: a.title, style: { maxWidth: '100%', borderRadius: '8px' } }), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] }); } }, icon('image'), 'Koʻrish') : null,
      staff ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Oʻchirish', title: 'Oʻchirish', onclick: async e => { const b = e.currentTarget; if (await confirmDlg({ title: 'Yutuq oʻchirilsinmi?', ok: 'Oʻchirish', danger: true })) busy(b, () => api.delAchv(a.id)); } }, icon('trash')) : null));
}

function achDlg(api, residents) {
  let pick = null, photo = '';
  const q = inp({ type: 'search', placeholder: 'Talaba: ism yoki xona' }), found = h('div', { class: 'list' });
  const title = inp({ maxlength: 120, placeholder: 'Masalan: Olimpiada, 2-oʻrin' }), kind = sel(Object.entries(AKIND), 'cert'), org = inp({ maxlength: 80, placeholder: 'Kim bergan' });
  const date = inp({ type: 'date', value: ymd(Date.now()) }), file = inp({ type: 'file', accept: 'image/*' }), prev = h('div');
  const drawF = () => { const s = q.value.trim().toLowerCase();
    clear(found, pick ? h('div', { class: 'item row between' }, h('b', null, `${pick.name}, ${pick.room}-xona`), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { pick = null; drawF(); } }, 'Oʻzgartirish'))
      : s.length < 2 ? null : residents.filter(r => `${r.name} ${r.room}`.toLowerCase().includes(s)).slice(0, 6).map(r => h('button', { class: 'item row between pick', type: 'button', onclick: () => { pick = r; drawF(); } }, h('span', null, r.name), h('span', { class: 'muted small' }, `${r.room}-xona`)))); q.hidden = !!pick; };
  q.oninput = drawF;
  file.onchange = async () => { try { photo = file.files[0] ? await compress(file.files[0], { side: 1000, limit: 160000 }) : ''; clear(prev, photo ? h('img', { src: photo, alt: '', style: { maxHeight: '120px', borderRadius: '6px' } }) : null); } catch (e) { toast(errMsg(e), 'bad'); file.value = ''; } };
  const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  const m = modal({ title: 'Yutuq qoʻshish', body: h('div', { class: 'form' }, field('Talaba', h('div', { class: 'stack' }, q, found)), field('Nomi', title), h('div', { class: 'form-2' }, field('Turi', kind), field('Sana', date)), field('Kim bergan', org), field('Sertifikat rasmi (ixtiyoriy)', file), prev),
    actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
  b.onclick = () => busy(b, async () => { await api.addAchv({ rid: pick?.id, title: title.value, kind: kind.value, org: org.value, date: parseLocal(date.value), photo }); m.close(); toast('Yutuq qoʻshildi'); });
}

// ---------------- Talaba: Yutuqlarim ----------------
export function achievements({ S, api }) {
  setTitle('Yutuqlarim');
  const box = h('div', { class: 'stack' }, loading(2));
  const stop = api.watchAchv(l => {
    clear(box,
      l.length ? h('div', { class: 'card list' }, l.map(a => achRow(api, a, false))) : h('div', { class: 'card' }, empty('Hali yutuq yoʻq', 'Sertifikat yoki diplomingizni tarbiyachiga koʻrsating, u shu yerga qoʻshadi.')));
  });
  return { el: h('div', { class: 'stack' }, pageHead('Yutuqlarim'), box), stop };
}
