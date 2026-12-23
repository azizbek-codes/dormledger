// «Xonalar va bandlik»: tarbiyachi uchun interaktiv xarita. Qavat sardori oʻz qavatini, talaba (tarbiyachi ruxsat bersa) boʻsh joylar sonini koʻradi.
// Xonalar roʻyxati va sigʻimi kodda emas: config/rooms (tarbiyachi boshqaradi). Bandlik talabalar yozuvidan hisoblanadi.
import { h, clear } from '../core/dom.js';
import { names } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, note, setTitle, modal, errMsg, pageHead, confirmDlg, menuBtn, dueTag, statusBadge, keepLast } from '../core/ui.js';
import { floorsOf, roomsOf, roomInfo, capOf, roomReg, defaultRooms, setRooms, floorOfRoom, roomsFromPlan, tkDate, ROOM_TYPES, isLiving, OPEN, gateSum } from '../data/model.js';
import { planEditor } from './ttjs.js';
import { attPct } from '../core/fmt.js';
import { inp, sel, area, fmtDate, pill, track, keepF, saveF, num, pillOf, dataTable } from './kit.js';
import { hm } from './gate.js';

export const STATES = { ok: 'Faol', closed: 'Vaqtincha yopiq', repair: 'Ta’mirlanmoqda' };
// Xonaning holati: ranglar + matn (rang yolgʻiz belgi emas)
export function roomState(S, id, occ) {
  const info = roomInfo(id), cap = capOf(S.pub, id);
  if (!isLiving(id)) return { key: 'svc', color: 'gray', text: ROOM_TYPES[info.type] || 'Xizmat xonasi', free: 0, cap: 0 };
  if (info?.state && info.state !== 'ok') return { key: 'bad', color: 'gray', text: STATES[info.state] || 'Vaqtincha yopiq', free: 0, cap };
  if (occ > cap) return { key: 'full', color: 'red', text: `Sigʻimdan oshgan (+${occ - cap})`, free: 0, cap };
  // Toʻliq band — yashil, boʻsh joyi bor — sariq, butunlay boʻsh — kulrang
  if (occ >= cap) return { key: 'full', color: 'green', text: 'Toʻliq band', free: 0, cap };
  if (occ === 0) return { key: 'empty', color: 'gray', text: 'Boʻsh xona', free: cap, cap };
  return { key: 'free', color: 'amber', text: `Boʻsh oʻrin: ${cap - occ}`, free: cap - occ, cap };
}
export const occOf = (list, room) => list.filter(x => x.room === room && x.status === 'active').length;

// Bandlik sonini config/rooms ga yozib boradi (talabalar oʻqiy olishi uchun; shaxsiy ma’lumotsiz). Tarbiyachi kirganda avtomatik.
let lastOcc = '';
export async function syncOcc(api, S, residents) {
  const reg = roomReg(); if (!reg || S.user?.role !== 'admin') return;
  const occ = {};
  for (const x of residents) if (x.status === 'active') occ[x.room] = (occ[x.room] || 0) + 1;
  const key = JSON.stringify(occ);
  if (key === lastOcc || key === JSON.stringify(reg.occ || {})) { lastOcc = key; return; }
  lastOcc = key;
  await api.gset('config', 'rooms', { occ }, true).catch(e => console.warn('occ', e));
}

// Qavat rejasi: yoʻlak oʻrtada, xonalar ikki tomonda. Taqsimot raqam boʻyicha (toq — bir tomon, juft — ikkinchi tomon), qanot — yoʻlakning yarmi.
export function planOf(ids) {
  const odd = ids.filter((_, i) => i % 2 === 0), even = ids.filter((_, i) => i % 2 === 1), half = Math.ceil(odd.length / 2);
  return { sides: [odd, even], half, cols: Math.max(odd.length, even.length) };
}

export default function rooms(ctx, { single = '' } = {}) {
  const { S, api, query } = ctx, u = S.user;
  if (query?.room && !single) { ctx.go('/room/' + query.room, true); return { el: h('div') }; }
  setTitle(single ? `${single}-xona` : 'Xonalar');
  const isAdmin = u.role === 'admin', RF = keepF('rooms', {});
  let view = RF.view === 'now' ? 'now' : 'beds', tone = ''; // Koʻrinish: bandlik yoki hozir ichida
  let residents = null, reqs = {}, floor = RF.floor ?? floorsOf(S.pub)[0] ?? 1, filter = ['', 'free', 'full', 'bad', 'req'].includes(RF.filter) ? RF.filter : '', picked = '';
  const stops = [], body = h('div', { class: 'stack' }, loading(6)), panel = h('aside', { class: 'room-panel card', 'aria-live': 'polite' });
  const reg = () => roomReg();
  if (u.role === 'student') return studentView(ctx);
  const live = keepLast(body, 'rooms'); let stopRes = null; stops.push(() => stopRes?.());
  const load = () => { stopRes?.(); stopRes = api.watchResidents({ status: 'active' }, l => { live.ok(); residents = l; api._res = Object.fromEntries(l.map(x => [x.id, x])); draw(); }, e => live.fail(e, load)); };
  queueMicrotask(load);
  stops.push(api.gdoc('config', 'rooms', d => { setRooms(d); draw(); }, () => {}));
  // Tarbiyachida texnik murojaatlar alohida keladi: xonada hammasi koʻrinadi, texnigi faqat koʻrish uchun
  const RQ = { all: [], tech: [] }; for (const k of isAdmin && !S.user.superAs ? ['all', 'tech'] : ['all']) stops.push(api.watchRequests({ scope: k, max: 5000 }, l => { RQ[k] = l; reqList = [...RQ.all, ...RQ.tech]; draw(); }, () => {}));
  let pres = null, reqList = [];
  stops.push(api.watchPresence?.(p => { pres = p; draw(); }) || (() => {}));
  // Uch holat: ichida, tashqarida, noma’lum. Xarita ham, xona sahifasi ham shu hisobdan foydalanadi.
  const P = x => pres?.map?.[x.id], liveOf = l => gateSum(l, pres?.map), isNow = () => view === 'now' && !!pres;
  const hereOf = room => (residents || []).filter(x => x.room === room);
  const infoOf = id => { const n = hereOf(id).length, st = roomState(S, id, n), q = reqs[id] || { open: 0, late: 0 }; return { id, n, st, q, live: st.key !== 'svc' }; };
  const hit = (o, k) => !k || (k === 'free' ? o.st.free > 0 : k === 'full' ? o.st.key === 'full' : k === 'bad' ? o.st.key === 'bad' : o.q.open > 0);

  // ---- Xarita ----
  const label = o => `${o.id}-xona. ${o.st.text}. ${o.n} yashovchi${o.q.open ? `, ${o.q.open} ta ochiq murojaat${o.q.late ? `, ${o.q.late} tasi kechikkan` : ''}` : ''}`;
  const mark = o => (o.q.open ? h('span', { class: 'rm-req' + (o.q.late ? ' late' : ''), title: `Ochiq murojaat: ${o.q.open}` }, icon('wrench'), o.q.open) : null);
  // «Hozir ichida» katagi: ichidagilar / yashovchilar. Holati noma’lumlar «?» bilan alohida
  const FILT = [['free', 'Boʻsh oʻrin bor', ''], ['full', 'Toʻliq band', 'is-full'], ['bad', 'Yopiq', 'is-bad'], ['req', 'Murojaati bor', 'is-req']];
  const TONES = [['green', 'Hammasi binoda'], ['amber', 'Kimdir tashqarida'], ['red', 'Ruxsatsiz yoki qaytmagan'], ['unk', 'Holati noma’lum']];
  // Oʻrin belgilari: bitta kvadrat — bitta oʻrin. Bandlikda band / boʻsh, «Hozir ichida»da har yashovchi: binoda / tashqarida / ruxsatsiz / noma’lum
  const seats = l => h('span', { class: 'seats' + (l.length > 12 ? ' many' : ''), style: { '--c': l.length > 12 ? 8 : l.length > 4 ? Math.ceil(l.length / 2) : l.length || 1 }, 'aria-hidden': 'true' }, l.map(k => h('i', { class: 's-' + k })));
  const seatsNow = here => { const v = liveOf(here), n = (k, c) => Array(c).fill(k); return seats([...n('on', v.in), ...n('off', v.out - v.bad), ...n('bad', v.bad), ...n('unk', v.unk)]); };
  const seatKeys = () => h('div', { class: 'keys' }, h('span', { class: 'key-note' }, isNow() ? 'Katakdagi son: TTJ binosida / yashovchilar' : 'Katakdagi son: band / sigʻim'), (isNow() ? [['on', 'TTJ binosida'], ['off', 'Tashqarida'], ['bad', 'Ruxsatsiz yoki qaytmagan'], ['unk', 'Holati noma’lum']] : [['on', 'Band oʻrin'], ['off', 'Boʻsh oʻrin']]).map(([k, t]) => h('span', { class: 'key-note' }, h('i', { class: 'seat s-' + k }), t)), isNow() ? h('span', { class: 'key-note' }, 'Turniket faqat binoga kirganini bildiradi, xonada ekanini emas') : null);
  // Filtrlar kesishadi: ruxsatsiz tashqaridagi talabasi bor xona «Kimdir tashqarida»da ham, «Ruxsatsiz»da ham chiqadi. Noma’lum — tashqarida emas
  const toneHit = (v, k) => !k || (k === 'unk' ? v.unk > 0 : k === 'amber' ? v.out > 0 : k === 'red' ? v.bad > 0 : v.tone === k), nowText = v => `${num(v.in)} / ${num(v.n)}`;
  function nowCell(id) {
    const o = infoOf(id), v = liveOf(hereOf(id)), empty = !v.n;
    return h('button', { class: ['rm', 'now', v.tone && 'tone-' + v.tone, o.st.key === 'bad' && 'is-bad', !o.live && 'is-svc', (tone && (empty || !toneHit(v, tone))) && 'dim', picked === id && 'on'].filter(Boolean).join(' '), type: 'button', 'data-room': id, 'aria-pressed': String(picked === id), onclick: () => open(id),
      'aria-label': `${id}-xona. ${empty ? 'Yashovchi yoʻq' : `TTJ binosida ${v.in}, yashovchi ${v.n}${v.bad ? `, ruxsatsiz yoki qaytmagan ${v.bad}` : ''}${v.unk ? `, holati noma’lum ${v.unk}` : ''}`}` },
      h('span', { class: 'rm-t' }, h('b', null, id), h('span', null, empty ? (o.live && o.st.key !== 'bad' ? 'Boʻsh' : o.st.key === 'bad' ? 'Yopiq' : o.st.text) : `${v.in}/${v.n}`)), empty ? null : seatsNow(hereOf(id)), v.unk ? h('span', { class: 'rm-unk', title: `Holati noma’lum: ${v.unk}` }, `? ${v.unk}`) : null);
  }
  function cell(id) {
    if (isNow()) return nowCell(id);
    const o = infoOf(id), s = o.st, cls = ['rm', s.key === 'full' && 'is-full', s.key === 'bad' && 'is-bad', !o.live && 'is-svc', !hit(o, filter) && 'dim', picked === id && 'on'].filter(Boolean).join(' ');
    const at = { class: cls, type: 'button', 'data-room': id, title: s.text, 'aria-label': label(o), 'aria-pressed': String(picked === id), onclick: () => open(id) };
    const text = !o.live ? s.text : s.key === 'bad' ? 'Yopiq' : `${o.n}/${s.cap}`;
    return h('button', at, h('span', { class: 'rm-t' }, h('b', null, id), h('span', null, text)), o.live && s.key !== 'bad' ? seats([...Array(Math.min(o.n, s.cap)).fill('on'), ...Array(Math.max(0, o.n - s.cap)).fill('bad'), ...Array(Math.max(0, s.cap - o.n)).fill('off')]) : null, mark(o));
  }
  function plan(f, title) {
    const ids = roomsOf(S.pub, f), p = planOf(ids), l = ids.map(infoOf), side = (list, k) => [h('div', { class: 'wing wl ' + k }, list.slice(0, p.half).map(cell)), h('div', { class: 'wing wr ' + k }, list.slice(p.half).map(cell))];
    const used = l.reduce((a, o) => a + o.n, 0), free = l.reduce((a, o) => a + o.st.free, 0);
    return h('section', { class: 'floor-plan' }, isNow() ? (v => h('div', { class: 'plan-h' }, h('h2', null, `${f}-qavat`), h('span', null, 'TTJ binosida ', h('b', { class: 'now-sum' }, nowText(v)), v.unk ? h('span', { class: 'muted' }, `, holati noma’lum ${v.unk}`) : null)))(liveOf(residents.filter(x => x.floor === f)))
      : title ? h('div', { class: 'plan-h' }, h('h2', null, `${f}-qavat`), h('span', { class: 'muted' }, `${num(used)} yashovchi, ${num(free)} boʻsh oʻrin`)) : null,
      h('div', { class: 'plan', style: { '--n': p.half, '--m': Math.max(1, p.cols - p.half) } }, ...side(p.sides[0], 'top'), h('div', { class: 'hall hl' }, h('span', null, 'Chap qanot')), h('div', { class: 'hall hs' }, h('span', null, 'Zina')), h('div', { class: 'hall hr' }, h('span', null, 'Oʻng qanot')), ...side(p.sides[1], 'bot')));
  }
  // Telefonda qavat — bitta roʻyxat, filtrlar yigʻilgan; tanlangan filtr nomi va bekor qilish tugmasi doim koʻrinadi
  const slim = matchMedia('(max-width: 599px)'), reslim = () => draw(); slim.addEventListener('change', reslim); stops.push(() => slim.removeEventListener('change', reslim)); let fOpen = false;
  const slimBar = (floors, chips, cur, off) => h('div', { class: 'slim-bar' }, h('select', { class: 'select', 'aria-label': 'Qavat', onchange: e => { floor = e.target.value === 'all' ? 'all' : +e.target.value; picked = ''; more = false; draw(); } }, [...floors, 'all'].map(f => h('option', { value: f, selected: f === floor || null }, f === 'all' ? 'Butun bino' : `${f}-qavat`))),
    h('button', { class: 'btn btn-ghost', type: 'button', 'aria-expanded': String(fOpen), onclick: () => { fOpen = !fOpen; draw(); } }, 'Filtrlar'), cur ? h('button', { class: 'chip on', type: 'button', 'aria-label': `${cur}: filtrni bekor qilish`, onclick: off }, cur, icon('x')) : null, fOpen ? chips : null);
  function draw() {
    if (!residents) return;
    try { reqs = api.roomReqs?.() || {}; } catch { reqs = {}; }
    if (single) return drawSingle();
    saveF('rooms', { floor, filter, view });
    const floors = floorsOf(S.pub); if (floor !== 'all' && !floors.includes(floor)) floor = floors[0] || 'all';
    const shown = floor === 'all' ? floors : [floor], all = shown.flatMap(f => roomsOf(S.pub, f)).map(infoOf), n = k => all.filter(o => o.live && hit(o, k)).length;
    if (reg() && !all.length && !floors.length) return clear(body, h('div', { class: 'card' }, empty('Hali xona kiritilmagan', 'Qavat va xonalar qoʻshilgach, bino rejasi shu yerda chiqadi.', isAdmin ? h('button', { class: 'btn btn-primary', type: 'button', onclick: bulkDlg }, 'Qavat va xona qoʻshish') : null)));
    const now = isNow(), rv = now ? all.filter(o => o.n).map(o => liveOf(hereOf(o.id))) : [];
    const chipsEl = now ? h('div', { class: 'chips', role: 'group', 'aria-label': 'Ajratib koʻrsatish' }, TONES.map(([k, t]) => h('button', { type: 'button', class: 'chip' + (tone === k ? ' on' : ''), 'aria-pressed': String(tone === k), onclick: () => { tone = tone === k ? '' : k; draw(); } }, h('i', { class: 'key tone-' + k }), t, h('span', { class: 'cnt' }, rv.filter(v => toneHit(v, k)).length))), h('span', { class: 'key-note' }, 'Xonalar soni. Bitta xona ikki filtrga tushishi mumkin'))
        : h('div', { class: 'chips', role: 'group', 'aria-label': 'Ajratib koʻrsatish' }, FILT.map(([k, t, c]) => h('button', { type: 'button', class: 'chip' + (filter === k ? ' on' : ''), 'aria-pressed': String(filter === k), onclick: () => { filter = filter === k ? '' : k; draw(); } }, h('i', { class: 'key ' + c }), t, h('span', { class: 'cnt' }, n(k)))), h('span', { class: 'key-note' }, h('i', { class: 'key is-late' }), 'Kechikkan murojaat'));
    clear(body,
      pres ? h('div', { class: 'row view-row' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Koʻrinish' }, [['beds', 'Bandlik'], ['now', 'Hozir ichida']].map(([k, t]) => h('button', { type: 'button', class: view === k ? 'on' : null, 'aria-pressed': String(view === k), onclick: () => { view = k; more = false; draw(); } }, t))), now ? h('span', { class: 'updated' }, `Yangilandi: ${hm(pres.at)}`) : null) : null,
      !reg() && isAdmin ? h('div', { class: 'card' }, empty('Xonalar roʻyxati hali yaratilmagan', null, h('button', { class: 'btn btn-primary', type: 'button', onclick: e => busy(e.currentTarget, async () => { await api.gset('config', 'rooms', { ...defaultRooms(S.pub), showFree: false, occ: {} }); toast('Xonalar roʻyxati yaratildi'); }) }, 'Roʻyxatni yaratish'))) : null,
      slim.matches ? slimBar(floors, chipsEl, now ? TONES.find(([k]) => k === tone)?.[1] : FILT.find(([k]) => k === filter)?.[1], () => { if (now) tone = ''; else filter = ''; draw(); }) : h('div', { class: 'toolbar' }, h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Qavat' }, [...floors, 'all'].map(f => h('button', { type: 'button', role: 'tab', 'aria-selected': String(floor === f), class: floor === f ? 'on' : null, onclick: () => { floor = f; picked = ''; more = false; draw(); } }, f === 'all' ? 'Butun bino' : `${f}-qavat`))),
        chipsEl),
      h('div', { class: 'rooms-layout' + (floor === 'all' ? '' : ' one-floor') }, h('div', { class: 'stack' }, shown.map(f => plan(f, floor === 'all')), seatKeys()), panel));
    drawPanel(all);
  }
  const wide = () => matchMedia('(min-width: 900px)').matches;
  function open(id) { if (!wide()) return ctx.go('/room/' + id); picked = picked === id ? '' : id; for (const b of body.querySelectorAll('.rm')) { const on = b.dataset.room === picked; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } drawPanel(); }
  const summaryOf = (o, here) => { const v = pres ? liveOf(here) : null; return `${here.length} yashovchi, ${o.st.free} boʻsh oʻrin${v ? `, ${v.in} TTJ binosida, ${v.out} tashqarida${v.unk ? `, ${v.unk} holati noma’lum` : ''}` : ''}`; };
  const reqRows = id => { const mine = reqList.filter(r => r.placeType === 'room' && r.place === id && OPEN.includes(r.status)), hidden = Math.max(0, (reqs[id]?.open || 0) - mine.length);
    return mine.length || hidden ? h('ul', { class: 'plain' }, mine.map(r => h('li', { class: 'row between' }, h('a', { href: '#/r/' + r.id }, r.title), dueTag(r) || statusBadge(r))), hidden ? h('li', { class: 'muted' }, `${hidden} ta texnik murojaat, binobonda`) : null) : h('p', { class: 'muted' }, 'Ochiq murojaat yoʻq'); };
  // Oʻng panel: xona tanlanmagan boʻlsa — qavatdagi e’tibor talab qiladigan xonalar
  // Kim ichida, kim yoʻq — ismi bilan
  const byGate = here => [['Ruxsatsiz yoki qaytmagan', x => ['out_bad', 'late'].includes(P(x)?.status)], ['Tashqarida', x => P(x)?.in === false && !['out_bad', 'late'].includes(P(x)?.status)], ['Holati noma’lum', x => P(x)?.in == null], ['TTJ binosida', x => P(x)?.in === true]].map(([t, f]) => [t, here.filter(f).sort((a, b) => a.name.localeCompare(b.name))]).filter(([, l]) => l.length);
  const personRow = x => h('a', { href: '#/student/' + encodeURIComponent(x.id) }, h('span', null, x.name), P(x) ? pillOf('gate', P(x).status) : null);
  let more = false; // roʻyxat toʻliq ochilganmi
  const moreBtn = n => (n > 8 ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-expanded': String(more), onclick: () => { more = !more; drawPanel(); } }, more ? 'Qisqartirish' : 'Hammasini koʻrish') : null);
  function drawPanel(all) { const y = panel.scrollTop; paintPanel(all); panel.scrollTop = y; }
  function paintPanel(all) {
    if (!picked && isNow()) {
      const ids = (floor === 'all' ? floorsOf(S.pub) : [floor]).flatMap(f => roomsOf(S.pub, f)), v = liveOf(residents.filter(x => floor === 'all' || x.floor === floor)), att = ids.map(id => ({ id, v: liveOf(hereOf(id)) })).filter(o => o.v.bad || o.v.unk).sort((a, b) => b.v.bad - a.v.bad || b.v.unk - a.v.unk);
      return clear(panel, h('div', { class: 'card-h' }, h('h2', null, floor === 'all' ? 'Butun bino' : `${floor}-qavat`)), h('div', { class: 'card-b stack' }, h('dl', { class: 'kv' }, [['TTJ binosida', nowText(v)], ['Tashqarida', num(v.out)], ['Shundan ruxsatsiz yoki qaytmagan', num(v.bad)], ['Holati noma’lum', num(v.unk)]].map(([a, b]) => [h('dt', null, a), h('dd', null, h('b', null, b))])),
        h('h3', null, att.length ? `Tekshirish kerak (${att.length})` : 'Tekshiriladigan xona yoʻq'), att.length ? h('div', { class: 'panel-list' }, att.slice(0, more ? att.length : 8).map(o => h('button', { type: 'button', onclick: () => open(o.id) }, h('b', null, o.id), h('span', { class: o.v.bad ? 'danger-t' : null }, [o.v.bad && `${o.v.bad} ruxsatsiz yoki qaytmagan`, o.v.unk && `${o.v.unk} noma’lum`].filter(Boolean).join(', ')), icon('right')))) : null, moreBtn(att.length)));
    }
    if (!picked) { all ||= (floor === 'all' ? floorsOf(S.pub) : [floor]).flatMap(f => roomsOf(S.pub, f)).map(infoOf);
      const live = all.filter(o => o.live), used = all.reduce((a, o) => a + o.n, 0), free = all.reduce((a, o) => a + o.st.free, 0), att = live.filter(o => o.q.open || o.st.key === 'bad').sort((a, b) => b.q.late - a.q.late || b.q.open - a.q.open);
      return clear(panel, h('div', { class: 'card-h' }, h('h2', null, floor === 'all' ? 'Butun bino' : `${floor}-qavat`)), h('div', { class: 'card-b stack' }, h('dl', { class: 'kv' }, h('dt', null, 'Yashovchilar'), h('dd', null, h('b', null, `${num(used)} / ${num(used + free)}`)), h('dt', null, 'Boʻsh oʻrinlar'), h('dd', null, h('b', null, num(free))), pres ? [h('dt', null, 'Hozir TTJ binosida'), h('dd', null, h('b', null, num(liveOf(residents.filter(x => floor === 'all' || x.floor === floor)).in)))] : null),
        h('h3', null, att.length ? `E’tibor kerak (${att.length})` : 'E’tibor kerak boʻlgan xona yoʻq'), att.length ? h('div', { class: 'panel-list' }, att.slice(0, more ? att.length : 8).map(o => h('button', { type: 'button', onclick: () => open(o.id) }, h('b', null, o.id), h('span', { class: o.q.late ? 'danger-t' : null }, o.st.key === 'bad' ? o.st.text : `${o.q.open} murojaat${o.q.late ? `, ${o.q.late} kechikkan` : ''}`), icon('right')))) : null, moreBtn(att.length))); }
    const o = infoOf(picked), here = hereOf(picked), v = o.st;
    clear(panel, h('div', { class: 'card-h' }, h('h2', null, `${picked}-xona`), h('div', { class: 'row' }, pill(v.text, v.key === 'bad' ? 'gray' : v.key === 'full' ? 'blue' : 'gray'), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Panelni yopish', onclick: () => open(picked) }, icon('x')))),
      h('div', { class: 'card-b stack' }, h('p', { class: 'small muted room-line' }, summaryOf(o, here)),
        here.length ? isNow() ? byGate(here).map(([t, l]) => [h('h3', null, `${t} (${l.length})`), h('div', { class: 'panel-list' }, l.map(personRow))]) : h('div', { class: 'panel-list' }, [...here].sort((a, b) => a.name.localeCompare(b.name)).map(personRow)) : null,
        v.free > 0 && isAdmin ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => placeDlg(picked) }, `Talaba joylashtirish (${v.free} boʻsh oʻrin)`) : null,
        h('h3', null, 'Ochiq murojaatlar'), reqRows(picked), h('a', { class: 'btn btn-primary', href: '#/room/' + picked }, 'Xona sahifasi')));
  }

  // ---- Xona sahifasi (#/room/<raqam>) ----
  const boxes = {}; let extra = null;
  function drawSingle() {
    const id = single, exists = floorsOf(S.pub).some(f => roomsOf(S.pub, f).includes(id));
    if (!exists) return clear(body, h('div', { class: 'card' }, empty('Bunday xona yoʻq', null, h('a', { class: 'btn btn-ghost', href: '#/rooms' }, 'Xonalar xaritasi'))));
    const o = infoOf(id), here = hereOf(id), info = roomInfo(id), t = info?.type || 'live';
    clear(body, h('section', { class: 'card person-head' }, h('span', { class: 'room-no' }, id), h('div', { class: 'grow' }, h('h1', null, `${id}-xona`), h('p', { class: 'muted room-line' }, `${floorOfRoom(id)}-qavat, ${summaryOf(o, here)}`), h('div', { class: 'row' }, pill(o.st.text, o.st.key === 'bad' ? 'gray' : o.st.key === 'full' ? 'blue' : 'gray'), o.q.open ? pill(`Ochiq murojaat: ${o.q.open}`, o.q.late ? 'red' : 'amber') : null)),
        isAdmin ? h('div', { class: 'row' }, o.st.free > 0 ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => placeDlg(id) }, 'Talaba joylashtirish') : null,
          menuBtn(null, [['Tozalikni tekshirish', () => cleanDlg(api, S, id, loadExtra)], reg() ? ['Xona sozlamasi', () => roomDlg(id)] : null, reg() && t === 'live' ? (info?.state === 'ok' || !info?.state ? ['Vaqtincha yopish', () => toggle(id, 'closed'), { danger: true }] : ['Qayta faollashtirish', () => toggle(id, 'ok')]) : null], { label: 'Amallar', cls: 'icon-btn' })) : null),
      h('h2', null, `Yashovchilar (${here.length}/${o.st.cap})`),
      here.length ? dataTable('room', [{ h: 'F.I.Sh.', t: true, v: x => x.name }, { h: 'Guruh', v: x => x.hemis?.group || '—' }, { h: 'Holat', v: x => (P(x) ? pillOf('gate', P(x).status) : '—') }, { h: 'Oxirgi kirish', n: true, v: x => hm(P(x)?.lastIn), s: x => P(x)?.lastIn || 0 }, { h: 'Telefon', v: x => (x.phone ? h('a', { class: 'nowrap', href: 'tel:' + x.phone.replace(/[^\d+]/g, '') }, x.phone) : '—'), s: false }], here, drawSingle, { href: x => '#/student/' + encodeURIComponent(x.id), menu: isAdmin ? x => [['Koʻchirish', () => moveDlg(x)]] : null }) : h('div', { class: 'card' }, empty('Xonada hech kim yashamaydi', 'Talaba joylashtirilganda shu yerda chiqadi.')),
      h('div', { class: 'grid-halves' }, h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Ochiq murojaatlar')), h('div', { class: 'card-b' }, reqRows(id))), boxes.att ||= h('section', { class: 'card' }), boxes.inv ||= h('section', { class: 'card' }), boxes.log ||= h('section', { class: 'card' })));
    if (extra !== id) { extra = id; loadExtra(); }
  }
  async function loadExtra() {
    const id = single, safe = f => f().catch(() => []), here = hereOf(id), sec = (box, t, ...k) => clear(box, h('div', { class: 'card-h' }, h('h2', null, t)), h('div', { class: 'card-b' }, k));
    const [inv, checks, docs] = await Promise.all([safe(() => api.glist('inventory', [['room', '==', id]])), safe(() => api.glist('cleanChecks', [['room', '==', id]])), isAdmin ? safe(() => api.attRange(tkDate(Date.now() - 29 * 864e5), tkDate(Date.now()))) : []]);
    const items = inv.filter(x => !x.deleted), last = checks.sort((a, b) => b.at - a.at)[0], cnt = { p: 0, a: 0, e: 0 };
    for (const d of docs) for (const x of here) { const m = d.marks?.[x.id]; if (m in cnt) cnt[m]++; }
    const tot = cnt.p + cnt.a + cnt.e;
    sec(boxes.att, 'Davomat, 30 kun', tot ? h('dl', { class: 'kv' }, [['Davomat', attPct(cnt)], ['Bor', num(cnt.p)], ['Sababsiz yoʻq', num(cnt.a)], ['Uzrli', num(cnt.e)]].map(([k, x]) => [h('dt', null, k), h('dd', null, x)])) : h('p', { class: 'muted' }, 'Yozuv yoʻq'));
    sec(boxes.inv, 'Jihozlar va tozalik', items.length ? h('ul', { class: 'plain' }, items.map(x => h('li', { class: 'row between' }, h('a', { href: '#/inventory?q=' + encodeURIComponent(x.code) }, `${x.name}${x.qty > 1 ? ` × ${x.qty}` : ''}`), pillOf('inv', x.state)))) : h('p', { class: 'muted' }, 'Jihoz yozilmagan'),
      h('p', { class: 'small muted mt' }, last ? `Tozalik: ${CLEAN[last.level].toLowerCase()}, ${fmtDate(last.at)}${last.note ? `. ${last.note}` : ''}` : 'Tozalik hali tekshirilmagan'));
    const L = [...items.flatMap(x => (x.repairs || []).map(r => [r.at, `${x.name}: ${r.text}`])), ...reqList.filter(r => r.placeType === 'room' && r.place === id && r.status === 'done').map(r => [r.doneAt || r.updatedAt, r.title])].sort((a, b) => b[0] - a[0]);
    sec(boxes.log, 'Bajarilgan ishlar', L.length ? h('ul', { class: 'log-list' }, L.slice(0, 10).map(x => h('li', null, h('span', null, x[1]), h('time', null, fmtDate(x[0]))))) : h('p', { class: 'muted' }, 'Yozuv yoʻq'));
  }

  // ---- Tarbiyachi: tuzilma oʻzgarishlari (hammasi tarixga yoziladi va ortga qaytariladi) ----
  async function saveReg(next, label) {
    const before = reg();
    await api.gset('config', 'rooms', { floors: next.floors, rooms: next.rooms }, true);
    await track(api, S, { area: 'Xonalar', label, path: 'config', id: 'rooms', before: { floors: before.floors, rooms: before.rooms }, after: { floors: next.floors, rooms: next.rooms } });
  }
  const clone = () => structuredClone({ floors: reg().floors, rooms: reg().rooms });
  function addFloor() {
    const n = Math.max(0, ...reg().floors) + 1;
    const cnt = inp({ type: 'number', min: 0, max: 999, required: true, value: S.pub.roomsPerFloor || 16 }), cap = inp({ type: 'number', min: 1, max: 30, value: S.pub.bedsPerRoom || 8 });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qoʻshish');
    const m = modal({ title: `${n}-qavat qoʻshish`, body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Xonalar soni', cnt), field('Bitta xonaning sigʻimi', cap)), null),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      if (!cnt.reportValidity() || !cap.reportValidity() || !Number.isInteger(cap.valueAsNumber)) return;
      const c = clone(); c.floors.push(n);
      c.rooms.push(...roomsFromPlan([{ floor: n, rooms: +cnt.value, cap: +cap.value }], c.rooms));
      await saveReg(c, `${n}-qavat qoʻshildi`); floor = n; m.close(); toast('Qavat qoʻshildi');
    });
  }
  function roomDlg(id) {
    const cur = id ? roomInfo(id) : null;
    const roomFloor = sel(floorsOf(S.pub).map(f => [f, f + '-qavat']), cur?.floor ?? (floor === 'all' ? floorsOf(S.pub)[0] : floor));
    const num = inp({ value: cur?.id || '', maxlength: Math.max(8, cur?.id?.length || 0), inputmode: 'numeric', placeholder: 'Masalan, 317' }), cap = inp({ type: 'number', min: 1, max: 30, value: cur?.cap || S.pub.bedsPerRoom || 8 });
    const type = sel(Object.entries(ROOM_TYPES), cur?.type || 'live');
    const state = sel(Object.entries(STATES), cur?.state || 'ok'), items = area({ value: cur?.items || '', placeholder: 'Masalan: 4 karavat, 2 shkaf, muzlatkich', maxlength: 300 });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: id ? `${id}-xonani oʻzgartirish` : 'Yangi xona', body: h('div', { class: 'form' },
      field('Qavat', roomFloor), field('Xona raqami', num, id ? 'Raqam oʻzgarsa, shu xonadagi talabalar ham yangi raqamga oʻtadi. Eski davomat va murojaatlarda avvalgi raqam saqlanadi.' : 'Faqat raqam, masalan 317'),
      h('div', { class: 'form-3' }, field('Turi', type), field('Sigʻimi (oʻrin)', cap), field('Holati', state)), field('Jihozlar (qisqa)', items)),
      actions: [id ? h('button', { class: 'btn btn-danger', type: 'button', 'data-side': 'left', onclick: () => delRoom(id, m) }, icon('trash'), 'Oʻchirish') : null,
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      const nid = num.value.trim();
      if (!/^\d+$/.test(nid) || !roomFloor.value) return toast('Qavatni tanlang va xona raqamini yozing.', 'bad');
      if (!cap.reportValidity() || !Number.isInteger(cap.valueAsNumber)) return;
      const c = clone(), exists = c.rooms.find(r => r.id === nid);
      if (exists && nid !== id) return toast(`${nid}-xona allaqachon bor.`, 'bad');
      const fl = +roomFloor.value;
      const here = occOf(residents || [], id || nid);
      if (type.value !== 'live' && here) return toast(`Bu xonada ${here} talaba yashaydi. Avval ularni koʻchiring.`, 'bad');
      if (+cap.value < here) return toast(`Bu xonada hozir ${here} talaba bor, sigʻim undan kam boʻlmasin.`, 'bad');
      const rec = { id: nid, floor: fl, cap: +cap.value, type: type.value, state: state.value, clean: cur?.clean || '', items: items.value.trim() };
      if (id) c.rooms = c.rooms.map(r => (r.id === id ? rec : r)); else c.rooms.push(rec);
      if (!c.floors.includes(fl)) c.floors.push(fl);
      await saveReg(c, id ? (nid !== id ? `${id}-xona ${nid} ga oʻzgartirildi` : `${id}-xona oʻzgartirildi`) : `${nid}-xona qoʻshildi`);
      if (id && (nid !== id || cur.floor !== fl)) for (const x of residents.filter(r => r.room === id && r.status === 'active')) { await api.updateResident(x.id, { room: nid, floor: fl }, `Xona raqami ${id} → ${nid}`); if (x.uid) await api.setUser(x.uid, { room: nid, floor: fl }).catch(() => {}); }
      m.close(); toast('Saqlandi');
    });
  }
  // Yashovchisi bor xona oʻchirilmaydi: avval koʻchirish kerak
  async function delRoom(id, parent) {
    const here = occOf(residents || [], id);
    if (here) return toast(`${id}-xonada ${here} talaba yashaydi. Avval ularni koʻchiring.`, 'bad');
    if (!await confirmDlg({ title: `${id}-xona oʻchirilsinmi?`, text: 'Keyin tarixdan qaytarish mumkin.', ok: 'Oʻchirish', danger: true })) return;
    const c = clone(); c.rooms = c.rooms.filter(r => r.id !== id);
    saveReg(c, `${id}-xona oʻchirildi`).then(() => { parent.close(); toast('Oʻchirildi'); }).catch(e => toast(errMsg(e), 'bad'));
  }
  // Ommaviy: bir nechta qavatni andoza yoki har qavatga alohida son bilan qoʻshish
  function bulkDlg() {
    const start = Math.max(0, ...reg().floors) + 1, pe = planEditor({ floors: 1, perFloor: S.pub.roomsPerFloor || 16, cap: S.pub.bedsPerRoom || 4, startFloor: start });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qoʻshish');
    const m = modal({ title: `Qavatlar qoʻshish (${start}-qavatdan)`, wide: true, body: h('div', { class: 'form' }, pe.el), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      const p = pe.check(); if (!p) return;
      const total = p.reduce((s, q) => s + q.rooms, 0); if (!await confirmDlg({ title: 'Qavatlar qoʻshilsinmi?', text: `${p.length} qavat, ${total} xona.`, ok: 'Qoʻshish' })) return;
      const c = clone();
      c.floors.push(...p.map(q => q.floor));
      c.rooms = c.rooms.concat(roomsFromPlan(p, c.rooms));
      await saveReg(c, `${p.length} qavat qoʻshildi (${p.reduce((s, q) => s + q.rooms, 0)} xona)`); floor = 'all'; m.close(); toast('Qoʻshildi');
    });
  }
  // Qavatni guruhlab tahrirlash: sigʻim, tur, holat (yopish/ta’mir) — tanlangan qavatning hamma xonasiga
  function floorDlg() {
    const fl = sel(floorsOf(S.pub).map(f => [f, `${f}-qavat`]), floor === 'all' ? floorsOf(S.pub)[0] : floor);
    const cap = inp({ type: 'number', min: 1, max: 30, placeholder: 'Oʻzgartirmaslik' }), state = sel([['', 'Oʻzgartirmaslik'], ...Object.entries(STATES)], '');
    const delF = h('label', { class: 'check' }, h('input', { type: 'checkbox' }), h('span', null, 'Qavatni butunlay oʻchirish (faqat boʻsh boʻlsa)'));
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qoʻllash');
    const m = modal({ title: 'Qavatni tahrirlash', body: h('div', { class: 'form' }, field('Qavat', fl), h('div', { class: 'form-2' }, field('Yashash xonalari sigʻimi', cap), field('Hamma xonalar holati', state)), delF),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      const f = +fl.value, c = clone(), ids = c.rooms.filter(r => r.floor === f).map(r => r.id);
      if (delF.querySelector('input').checked) {
        const busyN = ids.reduce((s, id) => s + occOf(residents || [], id), 0);
        if (busyN) return toast(`${f}-qavatda ${busyN} talaba yashaydi. Avval ularni koʻchiring.`, 'bad');
        if (!await confirmDlg({ title: `${f}-qavat oʻchirilsinmi?`, text: `Undagi ${ids.length} xona ham oʻchadi.`, ok: 'Oʻchirish', danger: true })) return;
        c.rooms = c.rooms.filter(r => r.floor !== f); c.floors = c.floors.filter(x => x !== f);
        await saveReg(c, `${f}-qavat oʻchirildi`); floor = 'all'; m.close(); return toast('Oʻchirildi');
      }
      if (!cap.reportValidity()) return;
      const nc = +cap.value || 0;
      if (nc) { const bad = ids.filter(id => isLiving(id) && occOf(residents || [], id) > nc); if (bad.length) return toast(`Bu xonalarda ${nc} dan koʻp talaba bor: ${bad.join(', ')}. Avval koʻchiring.`, 'bad'); }
      if (!nc && !state.value) return toast('Nimani oʻzgartirishni tanlang.', 'bad');
      const what = [nc && `sigʻim ${nc}`, state.value && STATES[state.value].toLowerCase()].filter(Boolean).join(', '); if (!await confirmDlg({ title: `${f}-qavat oʻzgartirilsinmi?`, text: `${ids.length} xonaga qoʻllanadi: ${what}.`, ok: 'Qoʻllash' })) return;
      c.rooms = c.rooms.map(r => r.floor !== f ? r : { ...r, ...(nc && (r.type || 'live') === 'live' ? { cap: nc } : {}), ...(state.value ? { state: state.value } : {}) });
      await saveReg(c, `${f}-qavat: ${[nc && `sigʻim ${nc}`, state.value && STATES[state.value]].filter(Boolean).join(', ')}`); m.close(); toast('Qoʻllandi');
    });
  }
  function settingsDlg() {
    const chk = h('input', { type: 'checkbox', checked: !!reg().showFree });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: 'Talabalarga koʻrinishi', body: h('div', { class: 'form' },
      h('label', { class: 'check' }, chk, h('span', null, 'Talabalar boʻsh joylar sonini koʻrsin (ism va boshqa shaxsiy ma’lumotsiz)'))),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.gset('config', 'rooms', { showFree: chk.checked }, true); m.close(); toast('Saqlandi'); });
  }

  async function toggle(id, state) {
    if (state === 'closed' && !await confirmDlg({ title: `${id}-xona vaqtincha yopilsinmi?`, text: 'Yangi talaba joylashtirib boʻlmaydi.', ok: 'Yopish', danger: true })) return;
    const c = clone(); c.rooms = c.rooms.map(r => (r.id === id ? { ...r, state } : r));
    try { await saveReg(c, state === 'ok' ? `${id}-xona qayta faollashtirildi` : `${id}-xona vaqtincha yopildi`); toast('Saqlandi'); } catch (e) { toast(errMsg(e), 'bad'); }
  }
  function placeDlg(id) {
    const nm = inp({ placeholder: 'Ism Familiya', maxlength: 80 }), ph = inp({ type: 'tel', placeholder: 'Telefon (ixtiyoriy)' });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Joylashtirish');
    const m = modal({ title: `${id}-xonaga talaba`, body: h('div', { class: 'form' }, field('Ism va familiya', nm), field('Telefon', ph)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      if (nm.value.trim().split(/\s+/).length < 2) return toast('Ism va familiyani yozing.', 'bad');
      if (occOf(residents || [], id) >= capOf(S.pub, id)) return toast('Xona toʻlgan.', 'bad');
      await api.addResident({ name: nm.value.trim(), phone: ph.value.trim(), floor: floorOfRoom(id), room: id });
      m.close(); toast('Joylashtirildi');
    });
  }
  function moveDlg(x) {
    const ro = floorsOf(S.pub).flatMap(f => roomsOf(S.pub, f)).filter(r => r !== x.room).map(r => ({ r, st: roomState(S, r, occOf(residents || [], r)) })).filter(o => o.st.free > 0);
    const rs = sel(ro.map(o => [o.r, `${o.r}-xona (${o.st.free} oʻrin boʻsh)`]), ro[0]?.r);
    const b = h('button', { class: 'btn btn-primary', type: 'button', disabled: !ro.length }, 'Koʻchirish');
    const m = modal({ title: `${x.name}: boshqa xonaga`, body: h('div', { class: 'form' }, ro.length ? field('Yangi xona', rs) : h('p', null, 'Boʻsh oʻrinli xona yoʻq.')),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      const to = rs.value, fl = floorOfRoom(to);
      await api.updateResident(x.id, { floor: fl, room: to }, `${x.room} → ${to}`);
      if (x.uid) await api.setUser(x.uid, { floor: fl, room: to }).catch(() => {});
      await api.notify(await leadersOf(fl, x.floor, x.name, `${x.room} → ${to}`)).catch(() => {});
      m.close(); toast('Koʻchirildi');
    });
  }
  async function leadersOf(newFloor, oldFloor, name, what) {
    const st = S.staff || {}, ids = new Set([...(st.leaders?.[String(newFloor)] || []), ...(st.leaders?.[String(oldFloor)] || []), ...(st.leaders?.['0'] || [])]);
    return [...ids].filter(i => i !== u.uid).map(to => ({ to, text: `${name} koʻchirildi: ${what}. Roʻyxatingiz yangilandi.`, cat: 'rooms', link: '#/attendance' }));
  }
  const tools = isAdmin && !single ? menuBtn(null, [['Xona qoʻshish', () => roomDlg()], ['Qavat qoʻshish', addFloor], ['Bir nechta qavat qoʻshish', bulkDlg], ['Qavatni tahrirlash', floorDlg], ['Talabalarga koʻrinishi', settingsDlg]], { label: 'Qavat va xonalarni boshqarish', cls: 'icon-btn' }) : null;
  draw();
  return { el: h('div', { class: 'stack' }, single ? h('a', { class: 'back', href: '#/rooms' }, icon('left'), 'Xonalar') : pageHead('Xonalar', tools), body), stop: () => stops.forEach(s => s?.()) };
}
export const roomPage = ctx => rooms(ctx, { single: ctx.params.id });

export const INV_STATE = names('inv');
export const CLEAN = { good: 'Toza', ok: 'Qoniqarli', bad: 'Iflos' };

export function cleanDlg(api, S, room, done) {
  const lvl = sel(Object.entries(CLEAN), 'good'), nt = area({ placeholder: 'Izoh (ixtiyoriy)', maxlength: 300 });
  const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  const m = modal({ title: `${room}-xona tozaligi`, body: h('div', { class: 'form' }, field('Holati', lvl), field('Izoh', nt)),
    actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
  b.onclick = async () => {
    try { await busy(b, () => api.gadd('cleanChecks', { room, floor: floorOfRoom(room), level: lvl.value, note: nt.value.trim(), by: S.user.uid, byName: S.user.name, at: api.NOW })); toast('Saqlandi'); m.close(); done?.(); } catch { }
  };
}

// ---- Talaba: faqat tarbiyachi ruxsat bergan umumiy ma’lumot (boʻsh joylar soni) ----
function studentView({ S, api }) {
  const box = h('div', null, loading(2));
  const stop = api.gdoc('config', 'rooms', d => {
    if (!d?.showFree) return clear(box, empty('Hozircha koʻrsatilmaydi', 'Tarbiyachi boʻsh joylar ma’lumotini talabalarga ochmagan.'));
    setRooms(d);
    const occ = d.occ || {};
    clear(box, floorsOf(S.pub).map(f => {
      const list = roomsOf(S.pub, f).map(r => ({ r, st: roomState(S, r, occ[r] || 0) })), free = list.reduce((s, o) => s + o.st.free, 0);
      return h('section', { class: 'card card-b' }, h('div', { class: 'row between' }, h('h3', null, `${f}-qavat`), h('span', { class: 'muted' }, `boʻsh joy: ${free}`)),
        h('div', { class: 'rooms' }, list.map(o => h('div', { class: 'room room-' + o.st.color }, h('b', null, o.r), h('span', { class: 'room-t' }, o.st.free ? `${o.st.free} joy boʻsh` : o.st.text)))));
    }));
  }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))));
  return { el: h('div', { class: 'stack' }, pageHead('Boʻsh joylar'), box), stop };
}

// ---- Tozalik xodimi: xonalar tozaligini belgilash ----
export function cleanPage({ S, api }) {
  setTitle('Tozalik tekshiruvi');
  let floor = floorsOf(S.pub)[0] || 1, checks = [];
  const box = h('div', null, loading(2)), bar = h('div', { class: 'chips' });
  const stop = api.gwatch('cleanChecks', [], l => { checks = l; draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))));
  function draw() {
    clear(bar, floorsOf(S.pub).map(f => h('button', { class: 'chip' + (f === floor ? ' on' : ''), type: 'button', onclick: () => { floor = f; draw(); } }, `${f}-qavat`)));
    const last = {}; for (const c of checks.sort((a, b) => a.at - b.at)) last[c.room] = c;
    clear(box, h('div', { class: 'rooms' }, roomsOf(S.pub, floor).map(r => { const c = last[r]; const col = !c ? 'gray' : c.level === 'good' ? 'green' : c.level === 'ok' ? 'amber' : 'red';
      return h('button', { class: 'room room-' + col, type: 'button', onclick: () => cleanDlg(api, S, r) }, h('b', null, r), h('span', { class: 'room-t' }, c ? CLEAN[c.level] : 'tekshirilmagan'), h('span', { class: 'room-n small' }, c ? fmtDate(c.at) : '')); })));
  }
  draw();
  return { el: h('div', { class: 'stack' }, pageHead('Tozalik tekshiruvi'), bar, box), stop };
}
