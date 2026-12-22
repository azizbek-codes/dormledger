// Tarbiyachi qabuliga elektron yozilish. Vaqt Toshkent boʻyicha. Bitta vaqtni ikki talaba band qila olmaydi:
// slots/{sana_vaqt} hujjati faqat bir marta yaratiladi (ikkinchi urinish baza tomonidan rad etiladi).
// Uchrashuv sababi alohida appts/ hujjatida: uni faqat talabaning oʻzi va tarbiyachi koʻradi.
import { h, clear } from '../core/dom.js';
import { HOLAT } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, setTitle, modal, errMsg, pageHead } from '../core/ui.js';
import { dayBase, tkDate, MIN } from '../data/model.js';
import { tabsBar, inp, sel, area, pill, pad, track } from './kit.js';

export const REC_DEFAULT = { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', len: 20, breaks: [{ from: '13:00', to: '14:00' }], max: 12, off: [], busy: [], horizon: 14 };
export const APPT_ST = HOLAT.appt;
const DAYS = [[1, 'Du'], [2, 'Se'], [3, 'Chor'], [4, 'Pa'], [5, 'Ju'], [6, 'Sha'], [0, 'Yak']];
const mins = t => { const [a, b] = String(t).split(':').map(Number); return a * 60 + (b || 0); };
const hhmm = m => `${pad(Math.floor(m / 60))}${pad(m % 60)}`, label = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const dateOf = ms => tkDate(ms);
export const slotOf = a => `${a.date}_${a.time.replace(':', '')}`;
export const apptStart = a => dayBase(a.date) + mins(a.time) * MIN;
const wd = date => new Date(dayBase(date) + 5 * 36e5).getUTCDay();
const WD = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const dlabel = date => { const d = new Date(dayBase(date) + 5 * 36e5); return `${date.split('-').reverse().join('.')}, ${WD[d.getUTCDay()]}`; };

// Berilgan kun uchun barcha vaqtlar (band yoki boʻshligidan qat’i nazar), tarbiyachi sozlamasiga koʻra
export function daySlots(cfg, date, now = Date.now()) {
  const c = { ...REC_DEFAULT, ...(cfg || {}) };
  if (!c.days.includes(wd(date)) || (c.off || []).includes(date)) return [];
  const out = [];
  for (let m = mins(c.start); m + c.len <= mins(c.end); m += c.len) {
    if ((c.breaks || []).some(b => m < mins(b.to) && m + c.len > mins(b.from))) continue;
    if ((c.busy || []).some(b => b.date === date && m < mins(b.to) && m + c.len > mins(b.from))) continue;
    out.push(m);
  }
  return out.slice(0, c.max).filter(m => dayBase(date) + m * MIN > now + 30 * MIN);
}

export default function reception(ctx) {
  setTitle('Tarbiyachi qabuli');
  return ctx.S.user.role === 'admin' ? adminView(ctx) : studentView(ctx);
}

// ---------------- Talaba ----------------
function studentView({ S, api }) {
  const u = S.user, box = h('div', null, loading(3));
  let cfg = REC_DEFAULT, taken = new Set(), mine = [], pick = null;
  const today = dateOf(Date.now());
  const stops = [
    api.gdoc('config', 'reception', d => { cfg = { ...REC_DEFAULT, ...(d || {}) }; draw(); }, () => {}),
    api.gwatch('slots', [['date', '>=', today]], l => { taken = new Set(l.map(x => x.id)); draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e)))),
    api.gwatch('appts', [['uid', '==', u.uid]], l => { mine = l.sort((a, b) => apptStart(a) - apptStart(b)); draw(); }, () => {}),
  ];
  function draw() {
    const upcoming = mine.filter(a => ['booked', 'confirmed', 'proposed'].includes(a.status) && apptStart(a) > Date.now() - 36e5);
    const days = [];
    for (let i = 0; i <= cfg.horizon; i++) { const d = dateOf(Date.now() + i * 864e5), s = daySlots(cfg, d).filter(m => !taken.has(`${d}_${hhmm(m)}`)); if (s.length) days.push([d, s]); }
    clear(box,
      upcoming.length ? h('section', { class: 'card card-b stack' }, h('h3', null, 'Mening uchrashuvlarim'), upcoming.map(a => h('div', { class: 'stack-s' },
        h('div', { class: 'row between' }, h('b', null, `${dlabel(a.date)}, ${a.time}`), pill(APPT_ST[a.status][0], APPT_ST[a.status][1])), h('div', { class: 'small' }, a.reason),
        a.status === 'declined' || a.status === 'proposed' ? h('p', { class: 'quote' }, a.adminNote || '') : null,
        a.status === 'proposed' ? h('div', { class: 'small' }, h('b', null, 'Taklif: '), `${dlabel(a.proposal.date)}, ${a.proposal.time}`) : null,
        h('div', { class: 'row' }, a.status === 'proposed' ? h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => rebook(a, a.proposal.date, mins(a.proposal.time))).then(() => toast('Yangi vaqt qabul qilindi')) }, 'Taklifni qabul qilish') : null,
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { pick = { move: a }; draw(); window.scrollTo(0, 0); } }, 'Boshqa vaqtga koʻchirish'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => cancel(a)).then(() => toast('Bekor qilindi')) }, 'Bekor qilish'))))) : null,
      h('section', { class: 'card card-b stack' }, h('h3', null, pick?.move ? 'Yangi vaqt' : 'Boʻsh vaqtlar'),
        days.length ? days.map(([d, ss]) => h('div', { class: 'stack-s' }, h('b', null, dlabel(d)), h('div', { class: 'chips' }, ss.map(m => h('button', { class: 'chip', type: 'button', onclick: () => pick?.move ? move(d, m) : reasonDlg(d, m) }, label(m)))))) : empty('Boʻsh vaqt yoʻq', 'Tarbiyachi qabul vaqtlarini hali belgilamagan yoki barcha vaqtlar band.')),
      null);
  }
  const ids = (d, m) => `${d}_${hhmm(m)}`, aid = (d, m) => `${d}_${hhmm(m)}_${u.uid}`;
  const doc = (d, m, reason) => ({ uid: u.uid, name: u.name, floor: u.floor, room: u.room, date: d, time: label(m), reason, status: 'booked', adminNote: '', createdAt: api.NOW, updatedAt: api.NOW });
  async function book(d, m, reason, old) {
    const ops = [];
    if (old) ops.push({ op: 'update', path: 'appts', id: old.id, data: { status: 'cancelled', updatedAt: api.NOW } }, { op: 'delete', path: 'slots', id: slotOf(old) });
    ops.push({ path: 'slots', id: ids(d, m), data: { date: d, time: label(m), taken: true, appt: aid(d, m) } }, { path: 'appts', id: aid(d, m), data: doc(d, m, reason || old?.reason || '') });
    await api.gbatch(ops);
    const adm = S.staff?.admins || []; if (adm.length) await api.notify(adm.map(to => ({ to, text: `${u.name} qabulga yozildi: ${dlabel(d)}, ${label(m)}`, cat: 'reception', link: '#/reception', key: `appt_${aid(d, m)}_${to}`.slice(0, 70) }))).catch(() => {});
  }
  const rebook = (a, d, m) => book(d, m, '', a);
  async function move(d, m) { const a = pick.move; pick = null; try { await book(d, m, '', a); toast('Vaqt oʻzgartirildi'); } catch (e) { toast(clash(e), 'bad'); } }
  const clash = e => (e.code === 'permission-denied' ? 'Bu vaqt hozirgina band qilindi. Boshqasini tanlang.' : errMsg(e));
  async function cancel(a) { await api.gbatch([{ op: 'update', path: 'appts', id: a.id, data: { status: 'cancelled', updatedAt: api.NOW } }, { op: 'delete', path: 'slots', id: slotOf(a) }]); }
  function reasonDlg(d, m) {
    const t = area({ maxlength: 300, placeholder: 'Nima haqida gaplashmoqchisiz?' }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yozilish');
    const md = modal({ title: `${dlabel(d)}, ${label(m)}`, body: h('div', { class: 'form' }, field('Uchrashuv sababi', t), null), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => md.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { if (t.value.trim().length < 3) return toast('Sababni yozing.', 'bad'); try { await book(d, m, t.value.trim()); md.close(); toast('Yozildingiz. Tarbiyachi tasdiqlaydi.'); } catch (e) { toast(clash(e), 'bad'); } });
  }
  return { el: h('div', { class: 'narrow stack' }, pageHead('Tarbiyachi qabuliga yozilish'), box), stop: () => stops.forEach(s => s?.()) };
}

// ---------------- Tarbiyachi ----------------
function adminView({ S, api }) {
  let tab = 'cal', cfg = REC_DEFAULT, appts = [], span = 'week';
  const box = h('div', null, loading(3)), bar = h('div');
  const today = dateOf(Date.now());
  const stops = [
    api.gdoc('config', 'reception', d => { cfg = { ...REC_DEFAULT, ...(d || {}) }; draw(); }, () => {}),
    api.gwatch('appts', [['date', '>=', dateOf(Date.now() - 7 * 864e5)]], l => { appts = l.sort((a, b) => apptStart(a) - apptStart(b)); draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e)))),
  ];
  function draw() {
    clear(bar, tabsBar([['cal', 'Kalendar'], ['cfg', 'Sozlama']], tab, k => { tab = k; draw(); }));
    clear(box, tab === 'cal' ? calView() : cfgView());
  }
  function calView() {
    const live = appts.filter(a => !['cancelled', 'declined'].includes(a.status));
    const end = dateOf(Date.now() + (span === 'day' ? 0 : 7) * 864e5);
    const shown = live.filter(a => a.date >= today && a.date <= end), wait = live.filter(a => a.status === 'booked');
    const byDay = {}; shown.forEach(a => (byDay[a.date] ||= []).push(a));
    return h('div', { class: 'stack' }, h('div', { class: 'row' }, h('button', { class: 'chip' + (span === 'day' ? ' on' : ''), type: 'button', onclick: () => { span = 'day'; draw(); } }, 'Bugun'), h('button', { class: 'chip' + (span === 'week' ? ' on' : ''), type: 'button', onclick: () => { span = 'week'; draw(); } }, 'Hafta'),
      h('span', { class: 'muted small' }, `Tasdiq kutayotgan: ${wait.length}`)),
      Object.keys(byDay).length ? Object.entries(byDay).map(([d, l]) => h('section', { class: 'card card-b stack' }, h('h3', null, dlabel(d)), l.map(item))) : empty('Uchrashuv yoʻq', 'Talaba qabulga yozilganda shu yerda chiqadi.'));
  }
  function item(a) {
    const [txt, col] = APPT_ST[a.status];
    return h('div', { class: 'stack-s appt' }, h('div', { class: 'row between' }, h('b', null, `${a.time}, ${a.name}`, h('span', { class: 'muted small' }, ` ${a.room}-xona`)), pill(txt, col)), h('div', { class: 'small' }, a.reason),
      h('div', { class: 'row' }, a.status === 'booked' || a.status === 'proposed' ? h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => setSt(a, 'confirmed', '')) }, 'Tasdiqlash') : null,
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => propose(a) }, 'Boshqa vaqt'), h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => decline(a) }, 'Bekor qilish')));
  }
  async function setSt(a, status, adminNote, extra = {}) {
    const ops = [{ op: 'update', path: 'appts', id: a.id, data: { status, adminNote, updatedAt: api.NOW, ...extra } }];
    if (status === 'declined') ops.push({ op: 'delete', path: 'slots', id: slotOf(a) });
    await api.gbatch(ops);
    await api.notify([{ to: a.uid, text: status === 'confirmed' ? `Tarbiyachi qabuli tasdiqlandi: ${dlabel(a.date)}, ${a.time}` : status === 'declined' ? `Qabul bekor qilindi: ${adminNote}` : `Tarbiyachi boshqa vaqt taklif qildi: ${adminNote}`, cat: 'reception', link: '#/reception', imp: status !== 'confirmed' }]).catch(() => {});
    toast('Saqlandi');
  }
  function decline(a) {
    const t = area({ maxlength: 200, placeholder: 'Sabab (majburiy)' }), b = h('button', { class: 'btn btn-danger', type: 'button' }, 'Bekor qilish');
    const m = modal({ title: `${a.name}: uchrashuvni bekor qilish`, body: h('div', { class: 'form' }, field('Sabab', t)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish'), b] });
    b.onclick = () => busy(b, async () => { if (t.value.trim().length < 3) return toast('Sababni yozing.', 'bad'); await setSt(a, 'declined', t.value.trim()); m.close(); });
  }
  function propose(a) {
    const opts = [];
    for (let i = 0; i <= cfg.horizon; i++) { const d = dateOf(Date.now() + i * 864e5); for (const m of daySlots(cfg, d)) opts.push([`${d}|${label(m)}`, `${dlabel(d)}, ${label(m)}`]); }
    const s = sel(opts, opts[0]?.[0]), t = inp({ maxlength: 150, placeholder: 'Izoh (ixtiyoriy)' }), b = h('button', { class: 'btn btn-primary', type: 'button', disabled: !opts.length }, 'Taklif yuborish');
    const m = modal({ title: 'Boshqa vaqt taklif qilish', body: h('div', { class: 'form' }, opts.length ? field('Vaqt', s) : h('p', null, 'Boʻsh vaqt yoʻq.'), field('Izoh', t), null), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { const [d, tm] = s.value.split('|'); await setSt(a, 'proposed', t.value.trim() || `${dlabel(d)}, ${tm}`, { proposal: { date: d, time: tm } }); m.close(); });
  }
  function cfgView() {
    const c = { ...REC_DEFAULT, ...cfg };
    const days = new Set(c.days), st = inp({ type: 'time', value: c.start }), en = inp({ type: 'time', value: c.end }), len = inp({ type: 'number', min: 5, max: 120, value: c.len }), mx = inp({ type: 'number', min: 1, max: 60, value: c.max }), hz = inp({ type: 'number', min: 1, max: 60, value: c.horizon });
    let breaks = c.breaks.map(x => ({ ...x })), off = [...c.off], busyL = c.busy.map(x => ({ ...x }));
    const dayBtns = h('div', { class: 'chips' }, DAYS.map(([n, l]) => h('button', { class: 'chip' + (days.has(n) ? ' on' : ''), type: 'button', onclick: e => { days.has(n) ? days.delete(n) : days.add(n); e.currentTarget.classList.toggle('on'); } }, l)));
    const bl = h('div', { class: 'stack' }), ol = h('div', { class: 'stack' }), ul = h('div', { class: 'stack' });
    const drawB = () => clear(bl, breaks.map((x, i) => h('div', { class: 'row' }, inp({ type: 'time', value: x.from, onchange: e => { x.from = e.target.value; } }), '–', inp({ type: 'time', value: x.to, onchange: e => { x.to = e.target.value; } }), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { breaks.splice(i, 1); drawB(); } }, icon('x')))));
    const drawO = () => clear(ol, off.map((d, i) => h('div', { class: 'row' }, inp({ type: 'date', value: d, onchange: e => { off[i] = e.target.value; } }), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { off.splice(i, 1); drawO(); } }, icon('x')))));
    const drawU = () => clear(ul, busyL.map((x, i) => h('div', { class: 'row' }, inp({ type: 'date', value: x.date, onchange: e => { x.date = e.target.value; } }), inp({ type: 'time', value: x.from, onchange: e => { x.from = e.target.value; } }), '–', inp({ type: 'time', value: x.to, onchange: e => { x.to = e.target.value; } }), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { busyL.splice(i, 1); drawU(); } }, icon('x')))));
    drawB(); drawO(); drawU();
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    b.onclick = () => busy(b, async () => {
      if (!days.size) return toast('Kamida bitta qabul kunini tanlang.', 'bad'); if (mins(en.value) <= mins(st.value)) return toast('Tugash vaqti boshlanishdan keyin boʻlsin.', 'bad');
      const next = { days: [...days], start: st.value, end: en.value, len: +len.value || 20, breaks: breaks.filter(x => x.from && x.to), max: +mx.value || 12, off: off.filter(Boolean), busy: busyL.filter(x => x.date && x.from && x.to), horizon: +hz.value || 14 };
      await track(api, S, { area: 'Tarbiyachi qabuli', label: 'Qabul sozlamasi oʻzgartirildi', path: 'config', id: 'reception', before: c, after: next });
      await api.gset('config', 'reception', next); toast('Saqlandi');
    });
    return h('section', { class: 'card card-b form narrow' }, field('Qabul kunlari', dayBtns), h('div', { class: 'form-2' }, field('Boshlanishi', st), field('Tugashi', en)),
      h('div', { class: 'form-2' }, field('Bitta uchrashuv (daqiqa)', len), field('Kuniga koʻpi bilan', mx)), field('Necha kun oldindan yozilish mumkin', hz),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Tanaffuslar'), bl, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { breaks.push({ from: '13:00', to: '14:00' }); drawB(); } }, icon('plus'), 'Tanaffus')),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Qabul qilinmaydigan kunlar'), ol, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { off.push(today); drawO(); } }, icon('plus'), 'Kun')),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Vaqtincha band vaqtlar'), ul, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { busyL.push({ date: today, from: '10:00', to: '11:00' }); drawU(); } }, icon('plus'), 'Band vaqt')), b);
  }
  draw();
  return { el: h('div', { class: 'stack' }, pageHead('Tarbiyachi qabuli'), bar, box), stop: () => stops.forEach(s => s?.()) };
}
