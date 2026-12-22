// Davomat: har kuni kechqurun talabalar yotoqxonadami yoki yoʻqmi.
// Sardor → umumiy qavat sardori → tarbiyachi. Vaqt cheklovlari Toshkent vaqti boʻyicha, haqiqiy saytda server tekshiradi.
import { h, clear } from '../core/dom.js';
import { binBtn } from './bin.js';
import { tabsBar } from './kit.js';
import { monthCal } from './calendar.js';
import { attChart } from './chart.js';
import { dateInput } from '../core/date.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, toast, busy, field, note, modal, setTitle, errMsg, pageHead, statRow, statusPill, filterBar } from '../core/ui.js';
import { roomsOf, floorsOf, attCan, attState, attWindows, dutyDate, tkDate, dayBase, hm, HOUR, DAY, capOf, roomInfo as regRoom, attMarks, attCover, normQ, gateSum } from '../data/model.js';
import { dur, attPct } from '../core/fmt.js';
import T from '../i18n/uz.js';
import { isOfflineErr, queueAtt } from '../data/offline.js';

export default function attendance(ctx) {
  const u = ctx.S.user;
  setTitle(u.role === 'student' ? 'Mening davomatim' : 'Davomat');
  if (u.role === 'student') return studentView(ctx);
  if (ctx.query?.rid) { ctx.go('/student/' + encodeURIComponent(ctx.query.rid), true); return { el: h('div') }; }
  if (u.role === 'admin') return adminView(ctx);
  if (u.role === 'leader' && !u.floor) return headView(ctx);
  return leaderView(ctx);
}

// ---------- Umumiy yordamchilar ----------
const M = T.months;
const dLabel = date => date.split('-').reverse().join('.');
const stateBadge = (st, extra) => { const p = statusPill('att', st); if (extra) p.append(`, ${extra}`); return p; };
const shiftDate = (date, days) => tkDate(dayBase(date) + 12 * HOUR + days * DAY);
const sum = attMarks;
const wid = (a, b) => (b ? a * 100 / b : 0) + '%'; // faqat chiziq uzunligi; foiz soni — fmt.js attPct

// Vaqt oynasi haqida bir qator matn
function windowLine(u, doc, date, now, cfg) {
  const w = attWindows(date, cfg), c = attCan(u, doc, date, now, cfg);
  if (u.role === 'admin') return c.late ? h('p', { class: 'hint-line' }, 'Tahrirlash vaqti tugagan: oʻzgartirish uchun sabab yoziladi.') : null;
  if (now < w.open) return note('info keep', 'clock', `Davomat bugun ${hm(w.open)} da ochiladi. Hozir roʻyxatni koʻrishingiz mumkin.`);
  if (!c.ok) return note('info keep', 'clock', c.why);
  const left = c.until - now;
  const due = !u.floor ? '' : doc?.submittedAt ? `Yuborilgan ${hm(doc.submittedAt)}. ` : now < w.due ? `Yuborish muddati: ${hm(w.due)}. ` : 'Yuborish muddati oʻtdi — iloji boricha tezroq yuboring. ';
  return note(left < 10 * 6e4 ? 'warn' : 'info', 'clock', due, h('b', null, `Tahrirlash ${hm(c.until)} gacha`), ` (${dur(left)} qoldi).`);
}

// ---------- Belgilash paneli (sardor, umumiy sardor, tarbiyachi) ----------
// Bir qavat, bir sana. Belgilar avval telefonning oʻzida saqlanadi (internet uzilsa yoʻqolmaydi), «Saqlash» bosilganda serverga yuboriladi.
function marker(ctx, { date, floor, mode, onBack }) {
  const { S, api } = ctx;
  const u = S.user, cfg = S.attCfg;
  const KEY = `sd_att_draft_${u.uid}_${date}_${floor}`;
  let draft = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || { marks: {}, notes: {} }; } catch { return { marks: {}, notes: {} }; } })();
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch { } };
  let residents = null, doc = null, room = null, q = '';
  const stops = [];

  const head = h('div', { class: 'stack' });
  const roomsBox = h('div', { class: 'att-rooms' });
  const listBox = h('div');
  const bar = h('div', { class: 'att-bar' });

  stops.push(api.watchResidents({ floor }, list => { residents = list; autoFill?.(); draw(); }, e => clear(listBox, failed(e))));
  stops.push(api.watchAtt(date, floor, list => { doc = list.find(d => d.floor === floor) || null; loadNight(); draw(); }, e => clear(listBox, failed(e))));
  const tick = setInterval(() => drawHead(), 30e3); stops.push(() => clearInterval(tick));
  // Turniket (real vaqt): kim hozir binoda. Belgilanmagan talabalar turniket boʻyicha avtomatik toʻldiriladi, sardor tekshirib yuboradi.
  let pres = null, autoDone = false;
  stops.push(api.watchPresence?.(p => { pres = p; autoFill(); draw(); }) || (() => {}));
  function autoFill() {
    if (autoDone || !pres || !residents || mode === 'view') return;
    const c = can(); if (!c.ok) return;
    autoDone = true;
    let n = 0;
    // Aniq holatlar avtomatik: ichida — bor, arizasiz chiqib ketgan — yoʻq. Arizasi bor (kechikkan ham), noma’lum va turniketdan foydalanmaganlar sardor tekshirishi uchun qoladi.
    for (const x of residents) { const p = pres.map[x.id]; if (markOf(x.id) || !p) continue;
      if (p.in) { draft.marks[x.id] = 'p'; n++; } else if (['out_bad', 'out'].includes(p.status)) { draft.marks[x.id] = 'a'; n++; } }
    if (n) { keep(); toast(`${n} ta talaba turniket boʻyicha belgilandi. Tekshirib, yuboring.`); }
  }
  const pOf = id => pres?.map?.[id] || null;
  // Topshirilgan davomat turniketga zid boʻlsa — faqat belgi chiqadi, davomat oʻzi oʻzgarmaydi
  let night = {}; const loadNight = () => { try { night = mode === 'leader' ? {} : api.gateAtNight?.(date, floor) || {}; } catch { night = {}; } };
  const diffOf = id => { const n = night[id], m = doc?.marks?.[id]; return n && m && (m === 'p') !== n.in ? n : null; };
  const hhmm = hm;
  // Ruxsatnomasi bor talabalar (ketishga ruxsat moduli): koʻrsatma sifatida, haqiqiy holatni sardor belgilaydi
  let leaveOf = {};
  // Dekan tasdiqlagan kelib-ketish arizalari: shu kecha tashqarida boʻlishi kerak boʻlgan talabalar
  stops.push(api.watchLeaves?.(l => {
    const night = dayBase(date) + 22 * HOUR; leaveOf = {};
    for (const x of l) if (x.rid && x.floor === floor && x.from <= night && x.to >= night && !(x.returnedAt && x.returnedAt < night)) leaveOf[x.rid] = x;
    draw();
  }) || (() => {}));

  const markOf = id => id in draft.marks ? draft.marks[id] : (doc?.marks?.[id] || null);
  const noteOf = id => id in draft.notes ? draft.notes[id] : (doc?.notes?.[id] || '');
  const dirty = () => Object.keys(draft.marks).some(id => draft.marks[id] !== (doc?.marks?.[id] || null)) || Object.keys(draft.notes).some(id => draft.notes[id] !== (doc?.notes?.[id] || ''));
  const can = () => attCan(u, doc || { floor }, date, api.now(), cfg);
  const rooms = () => roomsOf(S.pub, floor);
  const inRoom = r => (residents || []).filter(x => x.room === r);
  function roomInfo(r) {
    const l = inRoom(r), m = l.map(x => markOf(x.id));
    return { n: l.length, marked: m.filter(Boolean).length, p: m.filter(x => x === 'p').length, a: m.filter(x => x === 'a' || x === 'e').length, inn: l.filter(x => pOf(x.id)?.in).length };
  }
  function totals() {
    const l = residents || [], m = l.map(x => markOf(x.id));
    const un = l.filter(x => !markOf(x.id));
    return { n: l.length, p: m.filter(x => x === 'p').length, a: m.filter(x => x === 'a').length, e: m.filter(x => x === 'e').length, un: un.length,
      unRooms: [...new Set(un.map(x => x.room))] };
  }

  function draw() {
    if (!residents) return clear(listBox, loading(5));
    if (!rooms().length) { clear(roomsBox); clear(bar); drawHead(); return clear(listBox, h('div', { class: 'card' }, empty('Bu qavatda xona yoʻq', 'Tarbiyachi xona va talabalarni kiritgach, davomat shu yerda belgilanadi.'))); }
    if (!room) room = rooms().find(r => { const i = roomInfo(r); return i.n && i.marked < i.n; }) || rooms()[0];
    drawHead(); drawRooms(); drawList(); drawBar();
  }
  function drawHead() {
    const t = totals(), now = api.now(), st0 = attState(doc, date, now, cfg);
    // Belgilar qoʻyilgan, lekin yuborilmagan: «Boshlanmagan» emas, qoralama
    const st = st0 === 'none' && t.n - t.un > 0 ? 'progress' : st0;
    clear(head,
      h('div', { class: 'row att-title' },
        onBack ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: onBack }, icon('left'), 'Qavatlar') : null,
        h('h2', null, `${floor}-qavat, ${dLabel(date)}`), stateBadge(st, t.un && doc?.submittedAt ? `${t.un} ta belgilanmagan` : '')),
      windowLine(u, doc, date, now, cfg),
      pres ? note('info keep', 'activity', h('b', null, 'Turniket: '), `TTJ binosida ${(residents || []).filter(x => pOf(x.id)?.in).length} / ${(residents || []).length}`,
        pres.source === 'demo' ? h('span', { class: 'muted' }, ' (namuna)') : null) : null,
      h('div', { class: 'att-sum' },
        h('span', null, 'Jami ', h('b', null, t.n)), h('span', { class: 'ok' }, 'Mavjud ', h('b', null, t.p)),
        h('span', { class: 'bad' }, 'Mavjud emas ', h('b', null, t.a)), t.e ? h('span', { class: 'ex' }, 'Uzrli ', h('b', null, t.e)) : null,
        h('span', { class: 'un' }, 'Belgilanmagan ', h('b', null, t.un)), t.un && can().ok ? h('button', { class: 'btn-link', type: 'button', onclick: nextUn }, 'Keyingi belgilanmagan') : null),
      h('div', { class: 'search' }, icon('search'), h('input', { class: 'input', type: 'search', value: q, placeholder: 'Talaba ismi yoki xona raqami', 'aria-label': 'Qidirish',
        oninput: e => { q = e.target.value.trim().toLowerCase(); drawList(); } })));
  }
  // Birinchi belgilanmagan talaba bor xonaga oʻtish
  const nextUn = () => { const l = rooms(), k = l.indexOf(room), o = [...l.slice(k + 1), ...l.slice(0, k + 1)].find(r => { const i = roomInfo(r); return i.n && i.marked < i.n; }); if (o) { room = o; q = ''; drawHead(); drawRooms(); drawList(); listBox.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  function drawRooms() {
    clear(roomsBox, rooms().map(r => {
      // Rang va son: bugun — turniket boʻyicha (Xonalar sahifasidagi qoida), oʻtgan kecha yoki turniketsiz — qoʻyilgan belgilar boʻyicha. Hammasi belgilangani — alohida ✓
      const i = roomInfo(r), done = i.n && i.marked === i.n, v = pres && date === dutyDate(api.now()) ? gateSum(inRoom(r), pres.map) : { in: i.p, n: i.n, unk: 0, tone: i.a ? 'amber' : done ? 'green' : '' };
      return h('button', { type: 'button', class: 'att-room' + (r === room && !q ? ' on' : '') + (v.tone ? ' tone-' + v.tone : '') + (!i.n ? ' empty' : ''),
        'aria-label': `${r}-xona: ${i.n} talaba, ${v.in} tasi TTJ binosida${v.unk ? `, ${v.unk} holati noma’lum` : ''}, ${i.marked} belgilangan`, onclick: () => { room = r; q = ''; drawHead(); drawRooms(); drawList(); listBox.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
        h('b', null, r), h('span', null, i.n ? `${v.in}/${v.n}` : 'boʻsh', v.unk ? h('span', { class: 'unk-n' }, ` ?${v.unk}`) : null), done ? h('span', { class: 'att-ok', title: 'Hammasi belgilangan' }, icon('check')) : null);
    }));
  }
  function row(x) {
    const m = markOf(x.id), c = can();
    const set = v => { if (!c.ok) return toast(c.why || 'Hozir tahrirlab boʻlmaydi.', 'bad'); draft.marks[x.id] = m === v ? null : v; keep(); drawHead(); drawRooms(); drawList(); drawBar(); };
    const noteIn = (m === 'a' || m === 'e') ? h('input', { class: 'input input-sm', value: noteOf(x.id), maxlength: 200, placeholder: m === 'e' ? 'Uzrli sabab (ariza, kasallik…)' : 'Izoh (ixtiyoriy): qayerda, nima sabab',
      disabled: !c.ok, oninput: e => { draft.notes[x.id] = e.target.value; keep(); drawBar(); } }) : null;
    const pr = pOf(x.id);
    return h('div', { class: 'att-row att-' + (m || 'u') + (pr ? (pr.in ? ' is-in' : pr.in === false ? ' is-out' : '') : '') },
      h('div', { class: 'att-name' }, h('b', null, x.name),
        pr ? h('span', { class: 'live-chip ' + (pr.in ? 'in' : pr.in === false ? 'out' : 'unk') }, h('i'), pr.in ? `TTJ binosida, kirgan ${hhmm(pr.at)}` : pr.in === false ? `TTJ tashqarisida, chiqqan ${hhmm(pr.at)}` : 'Holati noma’lum')
          : h('span', { class: 'small muted' }, q ? `${x.room}-xona` : ''),
        leaveOf[x.id] ? h('span', { class: 'pill pill-blue' }, `Ariza bor: ${dLabel(tkDate(leaveOf[x.id].to))} gacha`) : null,
        diffOf(x.id) ? h('span', { class: 'pill pill-amber' }, `Farq bor, tekshiring: turniketda ${diffOf(x.id).in ? 'TTJ binosida' : 'tashqarida'} (${hhmm(diffOf(x.id).at)})`) : null,
        mode === 'admin' && leaveOf[x.id] && m !== 'e' && m !== 'p' ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { draft.marks[x.id] = 'e'; draft.notes[x.id] = 'Ruxsatnoma asosida'; keep(); drawHead(); drawRooms(); drawList(); drawBar(); } }, 'Uzrli deb belgilash') : null),
      h('div', { class: 'att-btns', role: 'group', 'aria-label': x.name },
        h('button', { type: 'button', class: 'att-p', 'aria-pressed': String(m === 'p'), 'aria-label': 'Bor', onclick: () => set('p') }, 'Bor'),
        h('button', { type: 'button', class: 'att-a', 'aria-pressed': String(m === 'a'), 'aria-label': 'Yoʻq', onclick: () => set('a') }, 'Yoʻq'),
        mode === 'admin' ? h('button', { type: 'button', class: 'att-e', 'aria-pressed': String(m === 'e'), 'aria-label': 'Uzrli sabab', title: 'Uzrli', onclick: () => set('e') }, 'Uzrli') : null),
      noteIn);
  }
  // Qoʻshib boʻlmasa — sababi. Toʻla yoki yopiq xonada tugma oʻchiq turadi
  const noRoom = (r, n) => { const x = regRoom(r); return x?.type && x.type !== 'live' ? 'Yashash xonasi emas' : x?.state && x.state !== 'ok' ? 'Xona yopiq yoki ta’mirda' : n >= capOf(S.pub, r) ? `Xona toʻla: ${n} / ${capOf(S.pub, r)}` : ''; };
  function drawList() {
    if (!residents) return;
    const list = q ? residents.filter(x => normQ(x.name).includes(normQ(q)) || x.room.includes(q)) : inRoom(room);
    const i = rooms().indexOf(room);
    const go = d => { room = rooms()[i + d]; drawRooms(); drawList(); };
    clear(listBox, h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', null, q ? `Qidiruv: ${list.length} ta` : `${room}-xona`),
        !q ? h('div', { class: 'row' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Oldingi xona', disabled: i <= 0, onclick: () => go(-1) }, icon('left')),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Keyingi xona', disabled: i >= rooms().length - 1, onclick: () => go(1) }, icon('right'))) : null),
      list.length ? h('div', { class: 'att-list' }, list.map(row)) : empty(q ? 'Topilmadi' : 'Bu xonada talaba yoʻq', q ? null : 'Talaba joylashtirilganda shu yerda chiqadi.'),
      !q && mode !== 'view' ? h('div', { class: 'card-b row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', disabled: !!noRoom(room, list.length), onclick: () => addDlg(ctx, floor, room) }, icon('plus'), 'Talaba qoʻshish'), noRoom(room, list.length) ? h('span', { class: 'small muted' }, noRoom(room, list.length)) : null) : null));
  }
  function drawBar() {
    const c = can(), d = dirty(), t = totals();
    const btns = [];
    const reasonIn = c.late ? h('input', { class: 'input', placeholder: 'Oʻzgartirish sababi (majburiy)', maxlength: 300 }) : null;
    const save = async (opts, btn) => {
      const reason = reasonIn?.value.trim() || '';
      if (c.late && reason.length < 3) { reasonIn.focus(); return toast('Eski davomatni oʻzgartirish uchun sababni yozing.', 'bad'); }
      const roster = Object.fromEntries(residents.map(x => [x.id, { n: x.name, r: x.room }]));
      const marks = {}, notes = {};
      for (const [id, v] of Object.entries(draft.marks)) if (v !== (doc?.marks?.[id] || null)) marks[id] = v;
      for (const [id, v] of Object.entries(draft.notes)) if (v !== (doc?.notes?.[id] || '')) notes[id] = v;
      try {
        await busy(btn, () => api.saveAtt(date, floor, { marks, notes, roster, reason, ...opts }));
        draft = { marks: {}, notes: {} }; localStorage.removeItem(KEY);
        toast(opts.approve ? 'Davomat tasdiqlandi va tarbiyachiga yuborildi' : opts.submit ? 'Davomat yuborildi' : 'Saqlandi');
      } catch (e) {
        if (isOfflineErr(e) && mode === 'leader') {
          // Internet yoʻq: ish navbatga qoʻyiladi, internet qaytganda avtomatik yuboriladi. Muddatni baza oʻzi tekshiradi.
          queueAtt(u.uid, { date, floor, marks, notes, roster, submit: !!opts.submit, reason, queuedAt: Date.now() });
          draft = { marks: {}, notes: {} }; localStorage.removeItem(KEY);
          toast('Internet yoʻq. Davomat qurilmada saqlandi va internet qaytganda yuboriladi. Muddat oʻtgan boʻlsa, tarbiyachi tekshiruviga tushadi.', 'bad');
        } else if (!navigator.onLine) toast('Internet yoʻq. Belgilar telefonda saqlandi, internet qaytgach yana bosing.', 'bad');
      }
    };
    if (c.ok) {
      if (mode === 'leader' && !doc?.submittedAt) {
        const b = h('button', { class: 'btn btn-primary btn-lg', type: 'button' }, icon('send'), 'Davomatni saqlash va yuborish');
        b.onclick = () => confirmSend(t, () => save({ submit: true }, b));
        btns.push(b);
      } else {
        const b = h('button', { class: 'btn btn-primary', type: 'button', disabled: !d }, icon('check'), 'Oʻzgarishlarni saqlash');
        b.onclick = () => save({}, b); btns.push(b);
      }
      if (mode === 'admin' && doc) { const x = binBtn(ctx.S, api, 'att', `${date}_${floor}`, `${floor}-qavat, ${dLabel(date)} davomati`); if (x) btns.push(x); }
      if (mode === 'head' || mode === 'admin') {
        const a = h('button', { class: 'btn btn-ok', type: 'button' }, icon('checkCircle'), doc?.status === 'approved' ? 'Qayta tasdiqlash' : 'Tasdiqlash');
        a.onclick = () => confirmSend(t, () => save({ approve: true, submit: !doc?.submittedAt }, a), true);
        btns.push(a);
        // Koordinator/tarbiyachi: xatoni sardorga qaytarish (sabab bilan)
        if (doc?.submittedAt && doc.status !== 'approved') {
          const rb = h('button', { class: 'btn btn-ghost', type: 'button' }, 'Sardorga qaytarish');
          rb.onclick = () => { const ta = h('textarea', { class: 'textarea', maxlength: 300, placeholder: 'Masalan: 305-xonada 2 talaba belgilanmagan' }), ok = h('button', { class: 'btn btn-primary', type: 'button' }, 'Qaytarish');
            const m = modal({ title: 'Sardorga qaytarish', body: h('div', { class: 'form' }, field('Sabab', ta)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), ok] });
            ok.onclick = () => busy(ok, async () => { await api.returnAtt(date, floor, ta.value); m.close(); toast('Sardorga qaytarildi'); }).catch(() => {}); };
          btns.push(rb);
        }
      }
    }
    clear(bar, doc?.status === 'returned' ? h('div', { class: 'small att-returned' }, icon('alert'), ` Qaytarildi (${doc.returnedBy || ''}): ${doc.returnNote || ''}. Tuzatib qayta yuboring.`) : null, d ? h('span', { class: 'small att-unsaved' }, icon('alert'), ' Saqlanmagan oʻzgarishlar bor (telefonda saqlab turibdi)') : null,
      reasonIn, h('div', { class: 'row' }, btns));
  }
  function confirmSend(t, run, approve) {
    const m = modal({
      title: approve ? 'Davomatni tasdiqlash' : 'Davomatni yuborish',
      body: h('div', { class: 'stack' },
        h('div', { class: 'att-sum' }, h('span', null, 'Jami ', h('b', null, t.n)), h('span', { class: 'ok' }, 'Mavjud ', h('b', null, t.p)),
          h('span', { class: 'bad' }, 'Mavjud emas ', h('b', null, t.a)), t.e ? h('span', { class: 'ex' }, 'Uzrli ', h('b', null, t.e)) : null, h('span', { class: 'un' }, 'Belgilanmagan ', h('b', null, t.un))),
        t.un ? note('warn', 'alert', h('b', null, `${t.un} ta talaba belgilanmagan. `), 'Davomat «yakunlanmagan» boʻlib koʻrinadi. Belgilanmagan xonalar: ', t.unRooms.join(', ')) : note('ok', 'checkCircle', 'Hamma talaba belgilangan.'),
        !approve && mode === 'leader' ? h('p', { class: 'small muted' }, `Yuborgandan keyin ${cfg?.leaderEditMin || 30} daqiqa ichida tuzatish kiritishingiz mumkin (eng kechi ${hm(attWindows(date, cfg).leaderHard)}).`) : null),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Ortga'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { m.close(); run(); } }, approve ? 'Tasdiqlash' : 'Yuborish')],
    });
  }

  draw();
  const el = h('div', { class: 'stack att' }, head, h('div', { class: 'card card-b stack' }, roomsBox, h('div', { class: 'keys' }, [['green', 'Hammasi binoda'], ['amber', 'Kimdir tashqarida'], ['red', 'Ruxsatsiz yoki qaytmagan'], ['unk', '? — holati noma’lum']].map(([k, t]) => h('span', { class: 'key-note' }, h('i', { class: 'key tone-' + k }), t)), h('span', { class: 'key-note' }, h('span', { class: 'att-ok' }, icon('check')), 'Hammasi belgilangan'))), listBox, h('div', { class: 'att-bar-wrap' }, bar),
    mode !== 'leader' ? logBox(ctx, `${date}_${floor}`, stops) : null);
  return { el, stop: () => stops.forEach(f => f()) };
}

// Oʻzgarishlar tarixi
function logBox(ctx, id, stops) {
  const box = h('div', { class: 'card-b small muted' }, 'Yuklanmoqda…');
  stops.push(ctx.api.watchAttLog(id, list => clear(box, list.length ? h('ol', { class: 'att-log' }, list.map(l => {
    const ch = Object.entries(l.changes || {});
    return h('li', null, h('b', null, l.byName), `, ${hm(l.at)}, `, l.approve ? 'tasdiqladi' : l.submit ? 'yubordi' : 'oʻzgartirdi',
      ch.length ? `: ${ch.length} ta belgi` : '', l.reason ? h('span', null, ` — sabab: ${l.reason}`) : null,
      ch.length && ch.length <= 6 ? h('div', null, ch.map(([, [a, b]]) => `${T.att[a || 'u']} → ${T.att[b || 'u']}`).join('; ')) : null);
  })) : 'Hali oʻzgarish yoʻq.'), () => clear(box, 'Tarixni koʻrish uchun ruxsat yoʻq.')));
  return h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Oʻzgarishlar tarixi'), h('span', { class: 'small muted' }, 'Oʻchirib boʻlmaydi')), box);
}

// Talaba qoʻshish (roʻyxatdan oʻtmagan boʻlsa ham)
export function addDlg(ctx, floor, room) {
  const { S, api } = ctx;
  const nm = h('input', { class: 'input', maxlength: 40, placeholder: 'Azizbek', autocomplete: 'off' });
  const ln = h('input', { class: 'input', maxlength: 40, placeholder: 'Ahmadaliyev', autocomplete: 'off' });
  const pt = h('input', { class: 'input', maxlength: 40, placeholder: 'Ixtiyoriy', autocomplete: 'off' });
  const ph = h('input', { class: 'input', type: 'tel', maxlength: 20, placeholder: 'Ixtiyoriy', autocomplete: 'off' });
  const occ = r => Object.values(api._res || {}).filter(x => x.status === 'active' && x.room === r).length, free = r => (regRoom(r)?.state && regRoom(r).state !== 'ok' ? 0 : Math.max(0, capOf(S.pub, r) - occ(r)));
  const fs = h('select', { class: 'select' }, floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat`))), rs = h('select', { class: 'select' });
  const fill = () => rs.replaceChildren(...roomsOf(S.pub, +fs.value).filter(r => r === room || free(r) > 0).map(r => h('option', { value: r }, `${r}-xona, ${free(r)} boʻsh oʻrin`)));
  fs.value = floor || floorsOf(S.pub)[0]; fs.disabled = !!floor; fs.onchange = fill; fill(); if (room) rs.value = room;
  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  const m = modal({ title: 'Talaba qoʻshish', body: h('div', { class: 'form' },
    h('div', { class: 'form-2' }, field('Ismi', nm), field('Familiyasi', ln)), h('div', { class: 'form-2' }, field('Otasining ismi', pt), field('Telefon', ph)),
    h('div', { class: 'form-2' }, field('Qavat', fs), field('Xona', rs))), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
  btn.onclick = async () => {
    const name = `${nm.value.trim()} ${ln.value.trim()}`.trim();
    if (nm.value.trim().length < 2 || ln.value.trim().length < 2) return toast('Ism va familiyani yozing.', 'bad');
    try { await busy(btn, () => api.addResident({ name, patronymic: pt.value, phone: ph.value, floor: +fs.value, room: rs.value })); toast(`${name} qoʻshildi`); m.close(); } catch { }
  };
}

// ---------- Qavat sardori ----------
function leaderView(ctx) {
  const { S, api } = ctx;
  const date = dutyDate(api.now());
  const r = marker(ctx, { date, floor: S.user.floor, mode: 'leader' });
  return { el: h('div', { class: 'stack' }, pageHead('Davomat'), r.el), stop: r.stop };
}

// Qavatlar holati kartalari (umumiy sardor va tarbiyachi uchun)
function floorCards(ctx, date, docs, counts, onOpen) {
  const now = ctx.api.now();
  return h('div', { class: 'att-floors' }, floorsOf(ctx.S.pub).map(f => {
    const d = docs.find(x => x.floor === f), st = attState(d, date, now, ctx.S.attCfg), s = sum(d), n = counts[f] || d?.total || 0;
    return h('button', { type: 'button', class: 'att-floor', onclick: () => onOpen(f) },
      h('div', { class: 'row' }, h('b', null, `${f}-qavat`), h('span', { class: 'spacer' }), stateBadge(st)),
      h('div', { class: 'att-meter' }, h('i', { class: 'p', style: { width: wid(s.p, n) } }), h('i', { class: 'a', style: { width: wid(s.a + s.e, n) } })),
      h('div', { class: 'small muted' }, `Mavjud ${s.p}, yoʻq ${s.a}${s.e ? `, uzrli ${s.e}` : ''}, belgilanmagan ${Math.max(0, n - s.p - s.a - s.e)} / ${n}`),
      (() => { let n = 0; try { const g = ctx.api.gateAtNight?.(date, f) || {}; n = Object.keys(g).filter(id => d?.marks?.[id] && (d.marks[id] === 'p') !== g[id].in).length; } catch { } return n ? h('div', { class: 'small urg-high' }, `Turniket bilan farq bor, tekshiring: ${n} ta`) : null; })(),
      h('div', { class: 'small muted' }, d?.submittedAt ? `Yubordi: ${d.submittedByName}, ${hm(d.submittedAt)}` : 'Hali yuborilmagan',
        d?.approvedAt ? `, tasdiqladi: ${d.approvedByName}, ${hm(d.approvedAt)}` : ''));
  }));
}

// ---------- Umumiy qavat sardori ----------
function headView(ctx) {
  const { S, api } = ctx;
  const date = dutyDate(api.now());
  let docs = [], counts = {}, residents = [], open = null, sub = null;
  const stops = [];
  const top = h('div', { class: 'stack' }), body = h('div');
  stops.push(api.watchResidents({}, l => { residents = l; counts = {}; for (const x of l) counts[x.floor] = (counts[x.floor] || 0) + 1; draw(); }, () => {}));
  stops.push(api.watchAtt(date, null, l => { docs = l; draw(); }, e => clear(top, failed(e))));
  function draw() {
    if (open) return;
    const absent = docs.flatMap(d => Object.entries(d.marks || {}).filter(([, v]) => v !== 'p').map(([id, v]) => ({ id, v, ...(d.roster?.[id] || { n: '?', r: '?' }), note: d.notes?.[id] })));
    clear(top, floorCards(ctx, date, docs, counts, f => { open = f; openFloor(); }),
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, `Mavjud boʻlmaganlar (${absent.length})`)),
        absent.length ? h('div', { class: 'list' }, absent.sort((a, b) => a.r.localeCompare(b.r)).map(x => h('div', { class: 'item' },
          h('div', { class: 'item-title' }, x.n), h('div', { class: 'item-meta small muted' }, `${x.r}-xona, ${T.att[x.v]}`, x.note ? `, ${x.note}` : ''))))
          : h('div', { class: 'card-b small muted' }, 'Hozircha yoʻq.')));
    clear(body);
  }
  function openFloor() {
    sub?.stop();
    sub = marker(ctx, { date, floor: open, mode: 'head', onBack: () => { sub.stop(); sub = null; open = null; clear(body); draw(); } });
    clear(top); clear(body, sub.el); window.scrollTo(0, 0);
  }
  draw();
  return { el: h('div', { class: 'stack' }, pageHead(`Davomat, ${dLabel(date)}`), top, body),
    stop: () => { stops.forEach(f => f()); sub?.stop(); } };
}

// ---------- Tarbiyachi ----------
function adminView(ctx) {
  const { S, api } = ctx;
  // Bugungi davomat hali ochilmagan boʻlsa, oxirgi tugagan kecha koʻrsatiladi
  const night = dutyDate(api.now()), opened = api.now() >= dayBase(night) + (S.attCfg?.openMin ?? 1320) * 6e4;
  let date = ctx.query?.date || (opened ? night : shiftDate(night, -1)), docs = [], counts = {}, total = 0, open = null, sub = null, stopDay = null;
  const stops = [];
  const dateIn = dateInput({ value: date, max: dutyDate(api.now()), 'aria-label': 'Sana', onchange: e => { if (e.target.value) { date = e.target.value; watchDay(); } } });
  const top = h('div', { class: 'stack' }), body = h('div');
  stops.push(api.watchResidents({}, l => { counts = {}; total = l.length; for (const x of l) counts[x.floor] = (counts[x.floor] || 0) + 1; residentsCache = l; draw(); }, () => {}));
  let residentsCache = [];
  function watchDay() { stopDay?.(); open = null; sub?.stop(); sub = null; clear(body); stopDay = api.watchAtt(date, null, l => { docs = l; draw(); }, e => clear(top, failed(e))); }
  function draw() {
    if (open) return;
    const s = docs.reduce((a, d) => { const x = sum(d); a.p += x.p; a.a += x.a; a.e += x.e; return a; }, { p: 0, a: 0, e: 0 });
    const un = Math.max(0, total - s.p - s.a - s.e);
    const now = api.now(), st = floorsOf(S.pub).map(f => attState(docs.find(d => d.floor === f), date, now, S.attCfg));
    const absent = docs.flatMap(d => Object.entries(d.marks || {}).filter(([, v]) => v !== 'p').map(([id, v]) => ({ id, v, f: d.floor, ...(d.roster?.[id] || { n: '?', r: '?' }), note: d.notes?.[id] })));
    if (!floorsOf(S.pub).length) return clear(top, h('div', { class: 'card' }, empty('Davomat uchun xona va talaba yoʻq', 'Xona va talabalar kiritilgach, qavatlar davomati shu yerda koʻrinadi.', h('a', { class: 'btn btn-primary', href: '#/rooms' }, 'Xonalarni kiritish'))));
    clear(top,
      statRow([['Mavjud', s.p, { sub: `${total} talabadan, davomat ${attPct(s)}` }], ['Sababsiz yoʻq', s.a, { tone: s.a ? 'red' : null, sub: s.e ? `uzrli: ${s.e}` : null }], ['Belgilanmagan', un],
        ['Yuborgan qavatlar', `${st.filter(x => x === 'submitted' || x === 'approved').length} / ${st.length}`, { sub: `tasdiqlangan: ${st.filter(x => x === 'approved').length}`, tone: st.includes('late') ? 'red' : null }]]),
      floorCards(ctx, date, docs, counts, f => { open = f; openFloor(); }),
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, `Mavjud boʻlmaganlar (${absent.length})`), null),
        absent.length ? h('div', { class: 'list' }, absent.sort((a, b) => a.r.localeCompare(b.r)).map(x => h('div', { class: 'item' },
          h('div', { class: 'row' }, h('a', { class: 'item-title', href: '#/student/' + encodeURIComponent(x.id) }, x.n), h('span', { class: 'spacer' }), statusPill('mark', x.v)),
          h('div', { class: 'item-meta small muted' }, `${x.r}-xona`, x.note ? `, ${x.note}` : '', null))))
          : h('div', { class: 'card-b small muted' }, docs.length ? 'Hammasi joyida.' : 'Bu sana uchun davomat hali yoʻq.')));
  }
  function openFloor() {
    sub?.stop();
    sub = marker(ctx, { date, floor: open, mode: 'admin', onBack: () => { sub.stop(); sub = null; open = null; clear(body); draw(); } });
    clear(top); clear(body, sub.el); window.scrollTo(0, 0);
  }
  // Oflayn yuborilib, muddatdan keyin kelgan davomat soʻrovlari: tarbiyachi tekshiradi
  const lateBox = h('div');
  async function loadLate() {
    const l = (await api.glist('attLate', []).catch(() => [])).filter(x => !x.done).sort((a, b) => a.at - b.at);
    clear(lateBox, l.length ? h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, `Kechikkan soʻrovlar (${l.length})`)),
      h('div', { class: 'card-b stack' }, 
        l.map(x => { const p = JSON.parse(x.payload || '{}'), n = Object.keys(p.marks || {}).length;
          return h('div', { class: 'row between' }, h('span', null, h('b', null, `${dLabel(x.date)}, ${x.floor}-qavat`), h('span', { class: 'muted small' }, `, ${x.byName}, ${n} ta belgi`)),
            h('span', { class: 'row' }, h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, async () => { await api.saveAtt(x.date, x.floor, { marks: p.marks, notes: p.notes, roster: p.roster, submit: !!p.submit, reason: 'Oflayn yuborilgan kechikkan davomat tasdiqlandi' }); await api.gupdate('attLate', x.id, { done: true, result: 'qabul' }); toast('Davomatga yozildi'); loadLate(); }) }, 'Qabul qilish'),
              h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, async () => { await api.gupdate('attLate', x.id, { done: true, result: 'rad' }); loadLate(); }) }, 'Rad etish'))); }))) : null);
  }
  loadLate();
  watchDay();
  // ---- Statistika (alohida tab) ----
  let tab = ctx.query?.tab === 'stat' ? 'stat' : 'day';
  const period = h('select', { class: 'select', onchange: () => run() }, [['7', 'Oxirgi 7 kun'], ['30', 'Oxirgi 30 kun'], ['90', 'Oxirgi 90 kun']].map(([v, t]) => h('option', { value: v }, t))); period.value = '30';
  const floorSel = h('select', { class: 'select', onchange: () => run() }, h('option', { value: '' }, 'Barcha qavatlar'), floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat`)));
  const csvBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, 'CSV yuklab olish'), stats = h('div', { class: 'stack' });
  const sbar = filterBar({ fields: [['Davr', period], ['Qavat', floorSel]] });
  async function range() { const to = dutyDate(api.now()), from = shiftDate(to, -(+period.value - 1)); return { from, to, list: await api.attRange(from, to, +floorSel.value || null) }; }
  async function run() {
    if (!stats.childElementCount) clear(stats, loading(4));
    let r; try { r = await range(); } catch (e) { return clear(stats, failed(e, run)); }
    const day = {}, fl = {}, st = {};
    for (const d of r.list) { const x = day[d.date] ||= { date: d.date, p: 0, a: 0, e: 0 }, y = fl[d.floor] ||= { p: 0, a: 0, e: 0, n: 0 }, s = sum(d), n = Object.keys(d.roster || {}).length; x.p += s.p; x.a += s.a; x.e += s.e; y.p += s.p; y.a += s.a; y.e += s.e; y.n += n; for (const [id, v] of Object.entries(d.marks || {})) if (v === 'a') (st[id] ||= { id, n: 0, name: d.roster?.[id]?.n || '—', room: d.roster?.[id]?.r || '' }).n++; }
    const days = Object.values(day).sort((x, y) => x.date.localeCompare(y.date)), T = Object.values(fl).reduce((t, x) => ({ p: t.p + x.p, a: t.a + x.a, e: t.e + x.e, n: t.n + x.n }), { p: 0, a: 0, e: 0, n: 0 }), often = Object.values(st).sort((x, y) => y.n - x.n).slice(0, 10);
    const cover = attCover(r.from, r.to, r.list, floorSel.value ? 1 : floorsOf(S.pub).length, api.now());
    if (!days.length) return clear(stats, h('div', { class: 'card' }, empty('Bu davrda davomat yoʻq', 'Sardorlar davomat yuborganda shu yerda hisoblanadi.')));
    clear(stats, h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Davomat'), h('span', { class: 'updated' }, `davomat ${attPct(T)}, ${cover.text}`)), h('div', { class: 'card-b' }, attChart(days))),
      h('div', { class: 'grid-halves' }, h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Qavatlar')), h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl num-table' }, h('thead', null, h('tr', null, ['Qavat', 'Davomat', 'Uzrli', 'Sababsiz yoʻq'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', null, Object.keys(fl).sort((x, y) => x - y).map(f => h('tr', null, h('td', null, `${f}-qavat`), h('td', null, attPct(fl[f])), h('td', null, fl[f].e), h('td', null, fl[f].a))))))),
        h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Sababsiz eng koʻp qoldirganlar')), often.length ? h('div', { class: 'list' }, often.map(x => h('a', { class: 'item row between', href: '#/student/' + encodeURIComponent(x.id) }, h('span', null, x.name, h('span', { class: 'muted small' }, `, ${x.room}-xona`)), h('b', null, `${x.n} kecha`)))) : h('p', { class: 'card-b muted' }, 'Yoʻq'))));
  }
  csvBtn.onclick = async () => {
    try {
      const { from, to, list } = await busy(csvBtn, range);
      const rows = [['Sana', 'Qavat', 'Xona', 'Talaba', 'Holat', 'Izoh', 'Tasdiqlangan']];
      for (const d of list.sort((a, b) => a.date.localeCompare(b.date) || a.floor - b.floor)) {
        for (const [id, x] of Object.entries(d.roster || {}).sort((a, b) => a[1].r.localeCompare(b[1].r))) rows.push([dLabel(d.date), d.floor, x.r, x.n, T.att[d.marks?.[id] || 'u'], d.notes?.[id] || '', d.status === 'approved' ? 'ha' : 'yoʻq']);
      }
      download(`davomat_${from}_${to}.csv`, rows);
    } catch { }
  };
  const dayNav = h('div', { class: 'row' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Oldingi kun', onclick: () => { date = shiftDate(date, -1); dateIn.value = date; watchDay(); } }, icon('left')), dateIn,
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Keyingi kun', onclick: () => { if (date < dutyDate(api.now())) { date = shiftDate(date, 1); dateIn.value = date; watchDay(); } } }, icon('right')));
  const dayBox = h('div', { class: 'stack' }, lateBox, top, body), statBox = h('div', { class: 'stack' }, h('div', { class: 'toolbar' }, sbar.el, csvBtn), stats);
  const show = k => { tab = k; dayNav.hidden = dayBox.hidden = k !== 'day'; statBox.hidden = k !== 'stat'; if (k === 'stat') run(); }; show(tab);
  return { el: h('div', { class: 'stack' }, pageHead('Davomat', dayNav), tabsBar([['day', 'Tungi davomat'], ['stat', 'Statistika']], tab, show), dayBox, statBox),
    stop: () => { stops.forEach(f => f()); stopDay?.(); sub?.stop(); } };
}

// Bitta talabaning tarixi (tarbiyachi)
function download(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// ---------- Talaba: mening davomatim ----------
function studentView(ctx) {
  const { S, api, go } = ctx;
  let month = dutyDate(api.now()).slice(0, 7);
  const body = h('div', null, loading(4));
  async function load() {
    clear(body, loading(4));
    try {
      const { rid, days } = await api.myAtt(month);
      if (!rid) return clear(body, h('div', { class: 'card' }, empty('Hali davomat yozuvi yoʻq', 'Xonaga joylashtirilganingizdan keyin har kechki belgi shu yerda chiqadi.', h('a', { class: 'btn btn-ghost', href: '#/contacts' }, 'Qavat sardori bilan bogʻlanish'))));
      const [y, m] = month.split('-').map(Number);
      const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay() || 7, n = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const today = dutyDate(api.now());
      const c = { p: 0, a: 0, e: 0 }; Object.values(days).forEach(d => { if (c[d.s] != null) c[d.s]++; });
      const marked = c.p + c.a + c.e;
      clear(body, h('div', { class: 'stack' },
        statRow([['Mavjud', c.p, { sub: `${marked} kechadan` }], ['Sababsiz yoʻq', c.a, { tone: c.a ? 'red' : null }], ['Uzrli', c.e], ['Davomat', attPct(c)]]),
        h('section', { class: 'card card-b' }, monthCal(month, d => days[d.slice(8)], { today, onPick: dayDlg }))));
    } catch (e) { clear(body, failed(e, load)); }
  }
  function dayDlg(date, x) {
    const s = x?.s || 'u';
    const m = modal({ title: dLabel(date), body: h('div', { class: 'stack' },
      h('dl', { class: 'kv' }, h('dt', null, 'Holat'), h('dd', null, statusPill('mark', s)),
        x?.at ? [h('dt', null, 'Belgilangan'), h('dd', null, hm(x.at))] : null,
        x?.ok != null ? [h('dt', null, 'Tasdiqlangan'), h('dd', null, x.ok ? 'Ha' : 'Hali yoʻq')] : null,
        x?.note ? [h('dt', null, 'Izoh'), h('dd', null, x.note)] : null),
      h('p', { class: 'small muted' }, 'Xato boʻlsa, e’tiroz yuboring.')),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { m.close(); go(`/new?cat=attendance&title=${encodeURIComponent(`Davomat: ${dLabel(date)}`)}&desc=${encodeURIComponent(`${dLabel(date)} kuni davomatimda «${T.att[s]}» deb belgilangan. Toʻgʻrisi: `)}`); } }, 'Davomat boʻyicha e’tiroz bildirish')] });
  }
  const label = h('b');
  const nav = d => { const [y, m] = month.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + d, 1)); month = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`; setLabel(); load(); };
  const setLabel = () => { const [y, m] = month.split('-').map(Number); label.textContent = `${M[m - 1][0].toUpperCase()}${M[m - 1].slice(1)} ${y}`; };
  setLabel(); load();
  return h('div', { class: 'stack' }, pageHead('Mening davomatim', h('div', { class: 'row' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Oldingi oy', onclick: () => nav(-1) }, icon('left')), label,
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Keyingi oy', onclick: () => nav(1) }, icon('right')))), body);
}

export { errMsg };
