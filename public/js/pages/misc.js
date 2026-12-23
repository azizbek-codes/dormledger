// Bildirishnomalar markazi va profil sahifasi.
import { compress } from '../core/image.js';
import { h, clear, initials } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { empty, toast, busy, field, setTitle, errMsg, modal, pageHead, menuBtn } from '../core/ui.js';
import { sel, inp, area } from './kit.js';
import { roleLabel, modOn } from '../data/model.js';
import { safeLink } from '../core/router.js';
import { dateText } from '../core/fmt.js';
import { sosCard } from './home.js';

export const NCAT = { request: 'Murojaatlar', att: 'Davomat', leave: 'Ruxsatnoma', payment: 'Toʻlov', reception: 'Qabul', secret: 'Maxfiy', rooms: 'Xonalar', form: 'Soʻrovnomalar', announce: 'E’lonlar', event: 'Tadbirlar', system: 'Tizim', info: 'Boshqa' };
const MUTE = 'sd_notif_mute';
export const muted = () => { try { return JSON.parse(localStorage.getItem(MUTE) || '[]'); } catch { return []; } };
// Toifa yozilmagan eski xabarlarda havolasiga qarab aniqlanadi
const BY_LINK = [['#/payments', 'payment'], ['#/reception', 'reception'], ['#/leaves', 'leave'], ['#/attendance', 'att'], ['#/activity', 'event']];
export const nCat = n => (n.cat && n.cat !== 'info' ? n.cat : n.rid ? 'request' : BY_LINK.find(([l]) => (n.link || '').startsWith(l))?.[1] || 'info');
// Noma’lum, xavfli yoki shu rolga yopiq manzil '' — xabar oddiy matn boʻlib turadi (tekshiruvchi: router.js safeLink)
export const nHref = (n, u) => { const l = safeLink(n.link || (n.rid ? '#/r/' + n.rid : ''), u, modOn); return l.startsWith('#/notifications') ? '' : l; };
export const unreadCount = list => list.filter(n => !n.read && !n.arch && !muted().includes(nCat(n))).length;

export function notifications({ S, api, go }) {
  setTitle('Bildirishnomalar');
  let tab = 'new', cat = '';
  const box = h('div'), bar = h('div', { class: 'tabs' }), filt = h('select', { class: 'select', 'aria-label': 'Toifa', onchange: () => { cat = filt.value; draw(); } });
  const all = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, icon('check'), 'Hammasini oʻqildi deb belgilash');
  all.onclick = () => busy(all, () => api.markRead(S.notifs.filter(n => !n.read).map(n => n.id)));
  function vis() {
    const m = muted();
    return S.notifs.filter(n => (tab === 'arch' ? n.arch : !n.arch)).filter(n => !m.includes(nCat(n)) || tab === 'arch').filter(n => (tab === 'new' ? !n.read : tab === 'imp' ? n.imp : true)).filter(n => !cat || nCat(n) === cat);
  }
  function draw() {
    const list = vis(), unread = S.notifs.filter(n => !n.read && !n.arch).length;
    all.hidden = !unread;
    clear(bar, [['new', `Yangi (${unread})`], ['all', 'Barchasi'], ['imp', 'Muhim'], ['arch', 'Arxiv']].map(([k, l]) => h('button', { class: tab === k ? 'on' : null, type: 'button', onclick: () => { tab = k; draw(); } }, l)));
    const cats = [...new Set(S.notifs.map(nCat))];
    filt.hidden = cats.length < 2; clear(filt, [['', 'Barcha toifalar'], ...cats.map(c => [c, NCAT[c] || c])].map(([k, l]) => h('option', { value: k }, l))); filt.value = cat;
    clear(box, list.length ? h('div', { class: 'card list' }, list.map(n => h('div', { class: 'item notif' + (n.read ? '' : ' unread') + (n.imp ? ' imp' : '') },
      h(nHref(n, S.user) ? 'a' : 'div', { class: 'notif-main', href: nHref(n, S.user) || null, onclick: () => { if (!n.read) api.markRead([n.id]).catch(() => {}); } },
        h('div', { class: 'item-top' }, n.read ? null : h('span', { class: 'unread-dot', 'aria-label': 'Oʻqilmagan' }), n.imp ? h('span', { class: 'tag tag-red' }, 'Muhim') : null, h('span', { class: 'tag' }, NCAT[nCat(n)] || 'Boshqa'), h('span', null, n.fromName === 'Tizim' ? null : n.fromName), h('span', { class: 'spacer' }), h('span', null, dateText(n.at))),
        h('div', null, n.text)),
      n.act?.type === 'going' ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.setGoing(n.act.id, true)).then(() => { toast('Roʻyxatga yozildingiz'); if (!n.read) api.markRead([n.id]).catch(() => {}); }) }, icon('check'), 'Qatnashaman') : null,
      h('button', { class: 'icon-btn', type: 'button', title: n.arch ? 'Arxivdan chiqarish' : 'Arxivlash', 'aria-label': n.arch ? 'Arxivdan chiqarish' : 'Arxivlash', onclick: () => api.archiveNotifs([n.id], !n.arch).catch(() => {}) }, icon('archive')))))
      : h('div', { class: 'card' }, empty('Bildirishnoma yoʻq', S.notifs.length ? null : 'Sizga tegishli yangilik boʻlganda shu yerda chiqadi.')));
  }
  draw();
  addEventListener('sd:notifs', draw);
  const settingsBtn = menuBtn(null, [['Bildirishnoma sozlamasi', () => prefs(draw)]], { label: 'Boshqa amallar', cls: 'icon-btn' });
  const send = S.user.role === 'admin' ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => broadcastDlg(S, api) }, 'Xabar yuborish') : null;
  return {
    el: h('div', { class: 'narrow stack' }, pageHead('Bildirishnomalar', all, send, settingsBtn), h('div', { class: 'toolbar notif-bar' }, bar, filt), box),
    stop: () => removeEventListener('sd:notifs', draw),
  };
}
function prefs(done) {
  const cur = new Set(muted()), list = Object.entries(NCAT);
  const m = modal({ title: 'Bildirishnoma sozlamasi', body: h('div', { class: 'form' }, h('p', { class: 'small muted' }, 'Oʻchirilgan turdagi xabarlar arxivda qoladi.'),
    list.map(([k, l]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !cur.has(k), disabled: k === 'secret' || k === 'system', onchange: e => { e.target.checked ? cur.delete(k) : cur.add(k); } }), h('span', null, l)))),
    actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { localStorage.setItem(MUTE, JSON.stringify([...cur])); m.close(); dispatchEvent(new Event('sd:notifs')); done(); } }, 'Saqlash')] });
}
// Tarbiyachi: barcha talabalarga / qavatga / xonaga / xodimlarga xabar
function broadcastDlg(S, api) {
  const aud = sel([['students', 'Barcha talabalar'], ['floor', 'Muayyan qavat'], ['room', 'Muayyan xona'], ['staff', 'Barcha xodimlar'], ['leaders', 'Qavat sardorlari']], 'students');
  const fl = inp({ type: 'number', min: 1, placeholder: 'Qavat', hidden: true }), rm = inp({ placeholder: 'Xona (masalan 305)', hidden: true }), tx = area({ rows: 2, maxlength: 280, placeholder: 'Xabar matni' }), imp = h('input', { type: 'checkbox' });
  aud.onchange = () => { fl.hidden = aud.value !== 'floor'; rm.hidden = aud.value !== 'room'; };
  const b = h('button', { class: 'btn btn-primary', type: 'button' }, icon('send'), 'Yuborish');
  b.onclick = () => busy(b, async () => {
    if (tx.value.trim().length < 3) return toast('Matn yozing.', 'bad');
    const users = await new Promise((res, rej) => { const s = api.watchUsers({ status: 'active' }, l => { res(l); setTimeout(() => s()); }, rej); });
    const pick = users.filter(u => u.uid !== S.user.uid && (aud.value === 'students' ? u.role === 'student' : aud.value === 'floor' ? u.role === 'student' && u.floor === +fl.value : aud.value === 'room' ? u.role === 'student' && u.room === rm.value.trim() : aud.value === 'leaders' ? u.role === 'leader' : u.role !== 'student'));
    if (!pick.length) return toast('Bu guruhda foydalanuvchi topilmadi.', 'bad');
    await api.notify(pick.map(u => ({ to: u.uid, text: tx.value.trim(), cat: 'announce', imp: imp.checked, link: '#/notifications' })));
    await api.audit('Xabar yuborildi', `${pick.length} kishiga: ${tx.value.trim().slice(0, 80)}`).catch(() => {});
    m.close(); toast(`${pick.length} kishiga yuborildi`);
  });
  const m = modal({ title: 'Xabar yuborish', body: h('div', { class: 'form' }, field('Kimga', aud), fl, rm, field('Matn', tx), h('label', { class: 'check' }, imp, h('span', null, 'Muhim'))), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
}

// Talabaning HEMIS dan olingan ma’lumotlari (faqat koʻrish)
function hemisCard(u) {
  const x = u.hemis || {};
  const rows = [['F.I.Sh.', u.name], ['HEMIS ID', u.hemisId], ['Fakultet', x.faculty], ['Kurs', x.course ? `${x.course}-kurs` : ''], ['Guruh', x.group],
    ['Ta’lim shakli', x.form], ['Toʻlov asosi', x.basis], ['TTJ', u.ttj ? `${u.ttj}-TTJ` : ''], ['Xona', u.room ? `${u.room}-xona, ${u.floor}-qavat` : ''], ['Yoʻllanma', x.order]];
  return h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'HEMIS ma’lumotlari'), null),
    h('dl', { class: 'kv card-b' }, rows.filter(r => r[1]).map(([k, v]) => [h('dt', null, k), h('dd', null, v)])));
}

export function profile({ S, api }) {
  const u = S.user, staff = u.role !== 'student';
  setTitle('Profil');
  const d = { photo: u.photo || '' };
  const inp = (k, ph, extra = {}) => h('input', { class: 'input', value: u[k] || '', placeholder: ph, maxlength: 120, ...extra });
  const name = inp('name', 'Sardor Karimov', { maxlength: 60, autocomplete: 'name' });
  const phone = inp('phone', '+998', { type: 'tel', maxlength: 20, autocomplete: 'tel' });
  const f = staff ? { patronymic: inp('patronymic', 'Otasining ismi'), telegram: inp('telegram', '@username'),
    hours: inp('hours', 'Du–Ju, 9:00–18:00'), reception: inp('reception', 'Masalan: seshanba va payshanba, 14:00–16:00'), extra: inp('extra', 'Xona raqami, qoʻshimcha aloqa') } : {};
  const ph = h('div', { class: 'row' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { try { d.photo = await compress(file.files[0], { side: 256, limit: 40000 }); drawPh(); } catch (e) { toast(e.message, 'bad'); } } });
  const drawPh = () => clear(ph, d.photo ? h('img', { class: 'dir-ph', src: d.photo, alt: '' }) : h('span', { class: 'avatar avatar-lg' }, initials(u.name)),
    h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => file.click() }, icon('image'), 'Rasm tanlash'), d.photo ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { d.photo = ''; drawPh(); } }, 'Olib tashlash') : null, file);
  drawPh();
  const values = () => ({ name: name.value, phone: phone.value, ...(staff ? { photo: d.photo, ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) } : {}) });
  const save = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  save.onclick = async () => {
    if (name.value.trim().length < 3) return toast('Ism va familiyani toʻliq yozing.', 'bad');
    try { await busy(save, () => api.updateMe(values())); toast('Saqlandi'); } catch { }
  };
  // Tarbiyachi: oʻz ma’lumotini talabalar koʻradigan «Bogʻlanish» roʻyxatiga qoʻshadi
  const pub = u.role === 'admin' ? h('button', { class: 'btn btn-ghost', type: 'button' }, icon('phone'), 'Bogʻlanish sahifasida koʻrsatish') : null;
  if (pub) pub.onclick = async () => {
    const v = values();
    try {
      await busy(pub, () => new Promise((res, rej) => {
        let stop = null, once = false;
        stop = api.watchDirectory(async list => {
          if (once) return; once = true; setTimeout(() => stop?.()); // saqlash shu kuzatuvchini yana chaqiradi: faqat birinchisi ishlaydi
          const id = 'u_' + u.uid, e = { id, name: v.name.trim(), title: roleLabel(u), duties: v.reception ? `Qabul kunlari: ${v.reception}` : '', phone: v.phone, telegram: v.telegram || '', hours: v.hours || '', cat: 'other', floor: 0, photo: v.photo || '' };
          const next = list.some(x => x.id === id) ? list.map(x => x.id === id ? e : x) : [e, ...list];
          try { await api.updateMe(v); await api.saveDirectory(next, 'Tarbiyachi profili'); res(); } catch (x) { rej(x); }
        }, rej);
      }));
      toast('Bogʻlanish sahifasi yangilandi');
    } catch { }
  };
  const reset = h('button', { class: 'btn btn-ghost', type: 'button' }, icon('key'), 'Parolni almashtirish');
  reset.onclick = async () => {
    try { await busy(reset, () => api.resetPassword(u.email)); toast(`Parol almashtirish havolasi ${u.email} ga yuborildi${api.mode === 'demo' ? ' (namuna pochtaga)' : ''}`); } catch (e) { toast(errMsg(e), 'bad'); }
  };
  return h('div', { class: 'grid-2' },
    h('div', { class: 'stack' },
      h('section', { class: 'card card-b profile-head' }, u.photo ? h('img', { class: 'dir-ph', src: u.photo, alt: '' }) : h('span', { class: 'avatar avatar-lg' }, initials(u.name)),
        h('div', null, h('h1', null, u.name), h('p', { class: 'muted' }, roleLabel(u), u.room ? `, ${u.room}-xona, ${u.floor}-qavat` : ''), h('p', { class: 'small muted' }, u.email))),
      u.role === 'student' && u.hemis ? hemisCard(u) : null,
      h('section', { class: 'card card-b form' }, h('h2', null, 'Ma’lumotlarim'),
        staff ? ph : null,
        staff ? h('div', { class: 'form-2' }, field('Ism va familiya', name), field('Otasining ismi', f.patronymic)) : null,
        // Lavozim faqat koʻrinadi: uni «Xodimlar» sahifasida vakolatli rahbar oʻzgartiradi
        staff ? h('dl', { class: 'kv' }, h('dt', null, 'Lavozimi'), h('dd', null, roleLabel(u))) : null,
        h('div', { class: 'form-2' }, field('Telefon', phone, staff ? null : 'Faqat siz va tarbiyachi koʻrasiz.'), staff ? field('Telegram', f.telegram) : null),
        staff ? h('div', { class: 'form-2' }, field('Ish vaqti', f.hours), field('Qabul kunlari', f.reception)) : null,
        staff ? field('Qoʻshimcha bogʻlanish', f.extra) : null,
        h('div', { class: 'row' }, save, pub)),
      h('section', { class: 'card card-b row' }, staff ? reset : null, h('span', { class: 'spacer' }),
        h('button', { class: 'btn btn-danger', type: 'button', onclick: () => api.signOut() }, icon('logout'), 'Chiqish'))),
    h('div', { class: 'stack' }, sosCard(S)));
}
