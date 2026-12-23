// Turniket (pilot: 1-TTJ). Qorovul paneli, real vaqt holati (tarbiyachi va sardor), talabaning oʻz holati.
import { h, clear } from '../core/dom.js';
import { dateTime, dateText } from '../core/fmt.js';
import { HOLAT, holat } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, setTitle, modal, card, pageHead, statRow, filterBar, statusPill, taskDone, fitTabs } from '../core/ui.js';
import { setQuery } from '../core/router.js';
import { floorsOf, tkDate, todayStart, hm as clock, GATE_CHECK, normQ } from '../data/model.js';
import { inp, area, sel, paged, dataTable } from './kit.js';

export const GS = HOLAT.gate;
// Turniket qaysi usulda ochilsa ham bir xil ishlaydi
export const METHODS = { card: 'Karta', face: 'Yuz', finger: 'Barmoq izi', qr: 'QR kod', pin: 'PIN kod' };
const mName = e => e.kind === 'pass' || e.kind === 'nocard' ? 'Qoʻlda oʻtkazildi' : e.kind === 'override' ? `Tuzatildi${e.note ? ': ' + e.note : ''}` : METHODS[e.method] || 'Turniket';
export const hm = dateTime;
const chip = st => statusPill('gate', st);
const notOn = () => h('div', { class: 'card' }, empty('Turniket ulanmagan', 'Ulangach, kirish va chiqishlar shu yerda koʻrinadi. Ungacha talabaning holati noma’lum.'));

// ---------------- Qorovul ----------------
export function guardHome({ S, api }) {
  setTitle('Kirish-chiqish');
  if (!api.gateEnabled()) return h('div', { class: 'stack' }, pageHead('Kirish-chiqish'), notOn());
  let tab = 'feed', feed = [], guests = [], pres = null, residents = [], fq = '';
  const fqIn = inp({ type: 'search', placeholder: 'Qidirish: ism yoki xona', oninput: e => { fq = e.target.value.trim().toLowerCase(); draw(); } });
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), body = h('div', { class: 'stack' }, loading(4));
  const devBox = h('div', { class: 'row small' });
  const names = { feed: 'Kirish-chiqish lentasi', bad: 'Bugungi qoidabuzarliklar', guests: 'Mehmonlar', nocard: 'Qoʻlda oʻtkazish', inside: 'TTJ binosida' };
  const feedBar = h('div', null, fqIn);
  const draw = () => {
    feedBar.hidden = tab !== 'feed'; const day = todayStart(), bad = feed.filter(e => e.warn?.length && e.at >= day);
    const cnt = k => (k === 'bad' ? h('span', { class: 'cnt' + (bad.length ? ' danger-t' : '') }, bad.length) : k === 'guests' ? h('span', { class: 'cnt' }, guests.filter(g => !g.out).length) : k === 'inside' && pres ? h('span', { class: 'cnt' }, Object.values(pres.map).filter(x => x.in).length) : null);
    clear(tabs, fitTabs(Object.keys(names).map(k => [k, names[k], cnt(k), { feed: 'Lenta', bad: 'Qoidabuzarliklar' }[k]]), tab, k => { tab = k; draw(); }, ['feed', 'bad'], 'Yana'));
    clear(devBox, api.gateDevices().map(d => h('span', { class: 'pill pill-' + (d.online ? 'green' : 'red') }, `${d.name}: ${d.online ? 'onlayn' : 'oflayn'}, ${(d.methods || []).map(m => METHODS[m].toLowerCase()).join(', ')}`)));
    if (tab === 'bad') return clear(body, bad.length ? h('div', { class: 'card list' }, paged('feed-bad', bad, feedRow, draw)) : h('div', { class: 'card' }, empty('Bugun qoidabuzarlik yoʻq', 'Ruxsatsiz chiqish yoki tanilmagan urinish boʻlsa, shu yerda chiqadi.')));
    if (tab === 'feed') { const l = fq ? feed.filter(e => normQ(`${e.name} ${e.room}`).includes(normQ(fq))) : feed;
      return clear(body, l.length ? h('div', { class: 'card list' }, paged('feed', l, feedRow, draw)) : h('div', { class: 'card' }, empty(fq ? 'Topilmadi' : 'Hali hodisa yoʻq', fq ? null : 'Kimdir turniketdan oʻtganda shu yerda chiqadi.'))); }
    if (tab === 'guests') return clear(body, guestForm(), guests.length ? h('div', { class: 'card list' }, guests.map(g => h('div', { class: 'item person' },
      h('div', { class: 'grow' }, h('b', null, g.name), h('div', { class: 'small muted' }, [g.host && `kimga: ${g.host}`, g.room && `${g.room}-xona`, g.doc, `kirdi ${hm(g.in)}`, g.out && `chiqdi ${hm(g.out)}`].filter(Boolean).join(', '))),
      g.out ? h('span', { class: 'pill pill-gray' }, 'Chiqqan') : h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.guestOut(g.id)) }, 'Chiqdi')))) : null);
    if (tab === 'nocard') return clear(body, nocardForm());
    if (tab === 'inside') return clear(body, insideList());
  };
  const feedRow = e => h('div', { class: 'item gate-ev' + (e.warn?.length ? ' warn' : '') + (e.dup ? ' dup' : '') },
    e.unknown ? h('span', { class: 'gate-dir no' }, icon('ban'), 'Rad etildi') : h('span', { class: 'gate-dir ' + e.dir }, icon(e.dir === 'in' ? 'right' : 'left'), e.dir === 'in' ? 'Kirdi' : 'Chiqdi'),
    h('div', { class: 'grow' }, h('b', null, e.name), h('div', { class: 'small muted' }, [e.room && `${e.room}-xona`, mName(e), e.devName].filter(Boolean).join(', '))),
    h('div', { class: 'gate-flags' }, e.leave ? h('span', { class: 'pill pill-blue' }, 'Arizasi bor') : null, e.dup ? h('span', { class: 'pill pill-gray' }, 'Takroriy bosish') : null,
      (e.warn || []).map(w => h('span', { class: 'pill pill-red' }, w)), e.kind === 'pass' ? h('span', { class: 'pill pill-gray' }, 'Qoʻlda') : null,
      e.warn?.length ? (e.flagged ? h('span', { class: 'pill pill-amber' }, 'Tekshiruvda') : h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: ev => busy(ev.currentTarget, () => api.gateFlag(e)).then(() => toast('Tarbiyachiga tekshiruvga yuborildi')).catch(() => {}) }, 'Tekshiruvga yuborish')) : null),
    h('span', { class: 'gate-time' }, hm(e.at)));
  function guestForm() {
    const name = inp({ placeholder: 'Ism-familiya' }), doc = inp({ placeholder: 'Hujjat (pasport/ID)' }), host = inp({ placeholder: 'Kimning oldiga' }), room = inp({ placeholder: 'Xona', maxlength: 6 });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, icon('plus'), 'Mehmonni yozish');
    b.onclick = () => busy(b, async () => { await api.addGuest({ name: name.value, doc: doc.value, host: host.value, room: room.value }); toast('Yozildi'); });
    return h('section', { class: 'card card-b form' }, h('div', { class: 'form-2' }, field('Mehmon', name), field('Hujjat', doc)), h('div', { class: 'form-2' }, field('Kimning oldiga', host), field('Xona', room)), b);
  }
  function pickStudent(onPick) {
    const q = inp({ type: 'search', placeholder: 'Ism yoki xona raqami' }), list = h('div', { class: 'card list' });
    const drawL = () => { const s = q.value.trim().toLowerCase(); clear(list, s.length < 2 ? h('div', { class: 'card-b small muted' }, 'Kamida 2 harf yoki xona raqami') :
      residents.filter(r => normQ(`${r.name} ${r.room}`).includes(normQ(s))).slice(0, 12).map(r => h('div', { class: 'item person' },
        h('div', { class: 'grow' }, h('b', null, r.name), h('div', { class: 'small muted' }, `${r.room}-xona, `, chip(pres?.map[r.id]?.status))), onPick(r)))); };
    q.oninput = drawL; drawL();
    return h('div', { class: 'stack' }, q, list);
  }
  // Qoʻlda oʻtkazish: sabab majburiy (jurnalga yoziladi)
  function nocardForm() {
    const why = sel([['', 'Sababni tanlang'], ['Kartasini unutgan', 'Kartasini unutgan'], ['Yuz tanilmadi', 'Yuz tanilmadi'], ['Barmoq izi tanilmadi', 'Barmoq izi tanilmadi'], ['Karta ishlamadi', 'Karta ishlamadi'], ['Qurilma uzilgan', 'Qurilma uzilgan'], ['other', 'Boshqa…']], '');
    const other = inp({ placeholder: 'Sababni yozing', hidden: true }); why.onchange = () => { other.hidden = why.value !== 'other'; };
    const reason = () => { const v = why.value === 'other' ? other.value.trim() : why.value; if (v.length < 3) { toast('Qoʻlda oʻtkazish sababini tanlang.', 'bad'); throw new Error('reason'); } return v; };
    const go = (r, dir) => e => { let note; try { note = reason(); } catch { return; } busy(e.currentTarget, () => api.gateManual({ rid: r.id, dir, kind: 'pass', note })).then(() => toast(dir === 'in' ? 'Kirish qayd etildi' : 'Chiqish qayd etildi')).catch(() => {}); };
    return h('div', { class: 'stack' }, h('div', { class: 'card card-b form' }, field('Sabab (majburiy)', why), other),
      pickStudent(r => h('div', { class: 'row' }, h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: go(r, 'in') }, 'Kirdi'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: go(r, 'out') }, 'Chiqdi'))));
  }
  // Favqulodda holatda: hozir binoda boʻlganlar roʻyxati (qavatlar boʻyicha), chop etish mumkin
  function insideList() {
    if (!pres) return loading(3);
    const inn = residents.filter(r => pres.map[r.id]?.in), unk = residents.filter(r => pres.map[r.id]?.in == null);
    const byF = {}; for (const r of inn) (byF[r.floor] ||= []).push(r);
    return h('div', { class: 'stack' }, h('div', { class: 'row' }, h('b', null, `TTJ binosida: ${inn.length} talaba`), h('span', { class: 'muted small' }, `Holati noma’lum: ${unk.length}`), h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => window.print() }, icon('printer'), 'Chop etish')),
      Object.keys(byF).sort((a, b) => a - b).map(f => card(`${f}-qavat (${byF[f].length})`, null, h('div', { class: 'card-b inside-grid' },
        byF[f].sort((a, b) => a.room.localeCompare(b.room)).map(r => h('div', null, h('b', null, r.room), ' ', r.name))))),
      unk.length ? card(`Holati noma’lum (${unk.length})`, null, h('div', { class: 'card-b inside-grid' }, unk.map(r => h('div', null, h('b', null, r.room), ' ', r.name, h('span', { class: 'muted small' }, `, ${r.floor}-qavat`))))) : null);
  }
  const stops = [api.watchGateFeed(l => { feed = l; if (tab === 'feed' || tab === 'bad' || !pres) draw(); }, 5000), api.watchGuests(l => { guests = l; if (tab === 'guests') draw(); }),
    api.watchPresence(p => { pres = p; if (tab === 'inside') draw(); }), api.watchResidents({ status: 'active' }, l => { residents = l; })];
  draw();
  return { el: h('div', { class: 'stack' }, pageHead('Kirish-chiqish', devBox), tabs, feedBar, body), stop: () => stops.forEach(f => f?.()) };
}

// Hodisalar kunlar boʻyicha guruhlangan (yangisi tepada)
const HOW = { card: 'Karta orqali', face: 'Yuz orqali', finger: 'Barmoq izi orqali', qr: 'QR kod orqali', pin: 'PIN kod orqali' };
export function gateDays(evs) {
  const by = {}; for (const e of evs) (by[tkDate(e.at)] ||= []).push(e); const t = tkDate(Date.now()), y = tkDate(Date.now() - 864e5);
  return h('div', { class: 'stack' }, Object.keys(by).sort().reverse().map(d => h('section', null, h('div', { class: 'sec-title' }, d === t ? 'Bugun' : d === y ? 'Kecha' : d.split('-').reverse().join('.')),
    h('div', { class: 'card list' }, by[d].map(e => h('div', { class: 'item gate-ev' }, h('span', { class: 'gate-time' }, clock(e.at)), h('span', { class: 'gate-dir ' + e.dir }, e.dir === 'in' ? 'Kirdi' : 'Chiqdi'), h('span', { class: 'grow muted' }, HOW[e.method] || mName(e))))))));
}

// ---------------- Real vaqt holati: tarbiyachi (butun TTJ), sardor (oʻz qavati) ----------------
export function livePage({ S, api, query = {} }) {
  setTitle('Kirish-chiqish holati');
  const u = S.user;
  if (!api.gateEnabled()) return h('div', { class: 'stack' }, pageHead('Kirish-chiqish holati'), notOn());
  let pres = null, residents = [], fStatus = query.s === 'all' ? '' : query.s || (u.role === 'leader' ? 'exc' : ''), floor = u.role === 'leader' && u.floor ? String(u.floor) : query.fl || '', q = '', task = query.v === '1';
  const keep = () => { task = false; setQuery('/live', { s: fStatus || (u.role === 'leader' ? 'all' : ''), fl: floorSel ? floor : '' }); };
  const counts = h('div'), body = h('div', null, loading(4));
  const floorSel = u.role === 'leader' && u.floor ? null : h('select', { class: 'select', value: floor, onchange: e => { floor = e.target.value; keep(); draw(); } },
    h('option', { value: '' }, 'Barcha qavatlar'), floorsOf(S.pub).map(f => h('option', { value: f, selected: String(f) === floor || null }, `${f}-qavat`)));
  const EXC = GATE_CHECK, GN = { inn: 'TTJ binosida', outg: 'Tashqarida', exc: 'Tekshirish kerak', noface: 'Face ID kiritmaganlar' };
  const faceBox = h('div');
  const search = inp({ type: 'search', placeholder: 'Ism yoki xona', oninput: e => { q = e.target.value.trim().toLowerCase(); draw(); } });
  const stSel = sel([['', 'Barcha holatlar'], ...Object.entries(GS).map(([k, v]) => [k, v[0]])], '', { onchange: e => { fStatus = e.target.value; keep(); draw(); } });
  const bar = filterBar({ search, fields: [floorSel && ['Qavat', floorSel], ['Holat', stSel]], onClear: () => clearAll() });
  const clearAll = () => { q = fStatus = ''; search.value = ''; if (floorSel) { floor = ''; floorSel.value = ''; } keep(); draw(); };
  function draw() {
    if (!pres) return;
    const base = residents.filter(r => !floor || String(r.floor) === floor);
    // Toʻrtta asosiy guruh tepada, aniq holat — filtrda
    const G = { inn: s => s.in === true, outg: s => ['out', 'out_ok'].includes(s.status), late: s => s.status === 'late', exc: s => EXC.includes(s.status), noface: s => !!s.noFace };
    const hit = (r, k) => { const s = pres.map[r.id] || {}; return !k || (G[k] ? G[k](s) : s.status === k); }, n = k => base.filter(r => hit(r, k)).length;
    clear(counts, statRow([['inn', 'TTJ binosida'], ['outg', 'Tashqarida'], ['late', 'Qaytmagan', 'red'], ['exc', 'Tekshirish kerak', 'amber']].map(([k, t, tone]) => [t, n(k), { tone: n(k) ? tone : null, on: fStatus === k, onclick: () => { fStatus = fStatus === k ? '' : k; keep(); draw(); } }])));
    const fk = base.filter(r => r.face != null).length, nf = n('noface');
    clear(faceBox, base.length ? h('p', { class: 'small face-line' }, fk ? ['Face ID kiritganlar: ', h('b', null, `${base.length - nf - (base.length - fk)} / ${base.length}`), nf ? h('button', { class: 'btn-link', type: 'button', 'aria-pressed': String(fStatus === 'noface'), onclick: () => { fStatus = fStatus === 'noface' ? '' : 'noface'; keep(); draw(); } }, `Kiritmaganlar: ${nf}`) : null] : 'Face ID ma’lumoti hali kelmagan') : null);
    stSel.value = GS[fStatus] ? fStatus : '';
    const list = base.filter(r => { return hit(r, fStatus) && (!q || normQ(`${r.name} ${r.room}`).includes(normQ(q))); })
      .sort((a, b) => a.room.localeCompare(b.room, 'uz', { numeric: true }));
    bar.set(list.length, !!(q || fStatus || (floorSel && floor)), fStatus ? GN[fStatus] || GS[fStatus]?.[0] || '' : '');
    const p = r => pres.map[r.id] || {}, canCard = u.role === 'admin' || u.role === 'leader';
    clear(body, list.length ? dataTable('live', [{ h: 'F.I.Sh.', t: true, v: r => r.name }, { h: 'Xona', v: r => r.room, s: r => +r.room || r.room }, { h: 'Holat', v: r => [chip(p(r).status), p(r).noFace ? h('div', { class: 'small muted' }, 'Face ID kiritilmagan') : null, p(r).blocked ? h('span', { class: 'tag tag-red' }, ' karta bloklangan') : null], s: r => GS[p(r).status]?.[0] }, { h: 'Oxirgi kirish', n: true, v: r => hm(p(r).lastIn), s: r => p(r).lastIn || 0 }, { h: 'Oxirgi chiqish', n: true, v: r => hm(p(r).lastOut), s: r => p(r).lastOut || 0 }], list, draw,
      { href: canCard ? r => '#/student/' + encodeURIComponent(r.id) + '?t=move' : null, menu: r => [['Holatni tuzatish', () => fixDlg(r, p(r))], r.phone ? [`Qoʻngʻiroq: ${r.phone}`, 'tel:' + r.phone.replace(/[^\d+]/g, '')] : null].filter(Boolean) }) : h('div', { class: 'card' }, task && !q ? taskDone(clearAll) : residents.length ? empty('Bu holatda talaba yoʻq', null, h('button', { class: 'btn btn-ghost', type: 'button', onclick: clearAll }, 'Filtrni tozalash')) : empty('Hali talaba yoʻq', 'Talabalar joylashtirilgach, holati shu yerda koʻrinadi.')));
  }
  function fixDlg(r, p) {
    const note = area({ maxlength: 200, placeholder: 'Masalan: tungi tekshiruvda xonada edi' }), dir = h('select', { class: 'select' }, h('option', { value: 'in' }, 'TTJ binosida'), h('option', { value: 'out' }, 'Tashqarida'));
    dir.value = p.in ? 'out' : 'in';
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: `${r.name}: holatni tuzatish`, body: h('div', { class: 'form' }, h('p', { class: 'small' }, 'Hozir: ', chip(p.status)), field('Toʻgʻri holat', dir), field('Izoh (majburiy)', note)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.gateManual({ rid: r.id, dir: dir.value, kind: 'override', note: note.value }); m.close(); toast('Tuzatildi, jurnalga yozildi'); });
  }
  const stops = [api.watchPresence(p => { pres = p; draw(); }), api.watchResidents({ status: 'active' }, l => { residents = l; draw(); })];
  return { el: h('div', { class: 'stack' }, pageHead(u.role === 'leader' && u.floor ? `${u.floor}-qavat: kirish-chiqish holati` : 'Kirish-chiqish holati'),
    counts, faceBox, bar.el, body), stop: () => stops.forEach(f => f?.()) };
}

// ---------------- Talaba: oʻz holati ----------------
export function studentGateCard(api, here = false) {
  let g; try { g = api.myGate(); } catch { return null; }
  if (!g?.enabled) return null;
  return h('section', { class: 'card card-b gate-me' },
    h('div', { class: 'row between' }, h('div', null, h('div', { class: 'small muted' }, 'Hozirgi holatingiz'), h('div', { class: 'gate-me-st' }, chip(g.status))),
      here ? null : h('a', { class: 'btn btn-ghost btn-sm', href: '#/my-gate' }, 'Tarix')),
    g.noFace ? h('div', { class: 'small' }, 'Face ID kiritilmagan, shuning uchun turniket sizni tanimaydi') : h('div', { class: 'small' }, `Oxirgi kirish: ${dateText(g.lastIn)}; oxirgi chiqish: ${dateText(g.lastOut)}`),
    g.leave ? h('div', { class: 'small' }, `Faol ariza: qaytish muddati ${hm(g.leave.to)}`) : null,
    g.blocked ? h('div', { class: 'small danger-t' }, `Karta ${hm(g.blocked)} da bloklangan`) : null);
}
export function myGatePage({ S, api, go }) {
  setTitle('Kirish-chiqish tarixim');
  let g; try { g = api.myGate(); } catch { g = null; }
  if (!g?.enabled) return h('div', { class: 'stack' }, pageHead('Kirish-chiqish tarixim'), notOn());
  // «Kartani yoʻqotdim» faqat karta yoki QR bilan kiradigan talabada (yuz va barmoq izini yoʻqotib boʻlmaydi)
  const usesCard = (g.methods || []).some(m => m === 'card' || m === 'qr');
  const lost = usesCard ? h('button', { class: 'btn btn-ghost', type: 'button', disabled: !!g.blocked }, icon('lock'), g.blocked ? 'Karta bloklangan' : 'Kartani yoʻqotdim') : null;
  if (lost) lost.onclick = () => { const b = h('button', { class: 'btn btn-danger', type: 'button' }, 'Bloklash');
    const m = modal({ title: 'Kartani bloklash', body: h('p', null, 'Karta bloklanadi, qorovul va tarbiyachiga xabar boradi. Yangi kartani tarbiyachidan olasiz.'), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.reportLostCard(); m.close(); toast('Karta bloklandi'); go('/my-gate'); }); };
  return h('div', { class: 'stack' },
    pageHead('Kirish-chiqish tarixim', h('div', { class: 'row' },
      h('a', { class: 'btn btn-ghost', href: '#/new?cat=attendance' }, icon('flag'), 'E’tiroz bildirish'), lost)),
    studentGateCard(api, true),
    g.events.length ? gateDays(g.events) : h('div', { class: 'card' }, empty('Soʻnggi 48 soatda yozuv yoʻq', 'Turniketdan oʻtganingizda shu yerda chiqadi.')));
}
