// Maxfiy murojaat. Talaba murojaatni kim koʻrishini avval biladi. Faqat belgilangan qabul qiluvchi oʻqiydi:
//   to='tarbiyachi'  → shu TTJ tarbiyachisi, admin va superadmin; to='ombud' → universitet tasdiqlagan mustaqil mas’ul shaxs (tarbiyachi koʻrmaydi).
// Tarbiyachi ustidan shikoyat avtomatik 'ombud' ga ketadi. Qavat sardori, usta, boshqa talabalar, qidiruv, hisobot va AI koʻrmaydi.
// Bu ANONIM emas: murojaat egasi ma’lum (qoidalar uchun kerak). Anonim rejim yaratilmagan.
import { h, clear } from '../core/dom.js';
import { HOLAT } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, note, setTitle, modal, errMsg, pageHead } from '../core/ui.js';
import { compress } from '../core/image.js';
import { tabsBar, sel, area, pill, fmtDT, pickFile } from './kit.js';

export const SECRET_CATS = ['Talabalar oʻrtasidagi jiddiy muammo', 'Bosim oʻtkazish', 'Kamsitish', 'Haqorat', 'Bezovta qilish', 'Xavfsizlik muammosi', 'Xodimning nooʻrin xatti-harakati', 'Shaxsiy muammo', 'Boshqa nozik masala'];
export const SEC_ST = HOLAT.secret;
export const ombudIds = S => Object.entries(S.staff?.roles || {}).filter(([, r]) => r.role === 'ombud').map(([id]) => id);

export default function confidential(ctx) {
  setTitle('Maxfiy murojaat');
  return ctx.S.user.role === 'student' ? studentView(ctx) : inbox(ctx);
}

function studentView({ S, api }) {
  const u = S.user, box = h('div', null, loading(2));
  let list = [];
  const stop = api.gwatch('secret', [['uid', '==', u.uid]], l => { list = l.sort((a, b) => b.createdAt - a.createdAt); draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))));
  function draw() {
    clear(box, list.length ? h('div', { class: 'stack' }, list.map(x => h('section', { class: 'card card-b stack' },
      h('div', { class: 'row between' }, h('b', null, x.cat), pill(SEC_ST[x.status][0], SEC_ST[x.status][1])),
      h('div', { class: 'small muted' }, `${fmtDT(x.createdAt)}, koʻruvchi: ${x.to === 'ombud' ? 'universitet mas’ul shaxsi' : 'tarbiyachi, admin va superadmin'}`),
      x.reply ? note('ok', 'message', h('b', null, 'Javob: '), x.reply) : null,
      x.status === 'new' ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.gupdate('secret', x.id, { status: 'cancelled', updatedAt: api.NOW })).then(() => toast('Bekor qilindi')) }, 'Bekor qilish') : null)))
      : h('p', { class: 'muted' }, 'Hali maxfiy murojaat yubormagansiz.'));
  }
  function form() {
    const ombud = ombudIds(S).length > 0;
    const cat = sel(SECRET_CATS.map(c => [c, c]), SECRET_CATS[0]), tx = area({ rows: 6, maxlength: 3000, placeholder: 'Nima boʻldi? Oʻzingizga qulay darajada yozing.' });
    const lvl = sel([['tarbiyachi', 'TTJ tarbiyachisi va universitet admini koʻradi'], ['ombud', 'Universitetning vakolatli shaxsi koʻradi']], 'tarbiyachi');
    const about = h('input', { type: 'checkbox' });
    let ev = [];
    const thumbs = h('div', { class: 'thumbs' }), drawEv = () => clear(thumbs, ev.map((d, i) => h('div', { class: 'thumb' }, h('img', { src: d, alt: '' }), h('button', { class: 'x', type: 'button', onclick: () => { ev.splice(i, 1); drawEv(); } }, icon('x')))), ev.length < 2 ? h('button', { class: 'add-photo', type: 'button', onclick: () => pickFile('image/*', async f => { try { ev.push(await compress(f, { side: 900, limit: 160000 })); drawEv(); } catch (e) { toast(e.message || errMsg(e), 'bad'); } }) }, icon('image'), 'Dalil') : null);
    drawEv();
    const who = h('div'), b = h('button', { class: 'btn btn-primary', type: 'button' }, icon('lock'), 'Maxfiy yuborish');
    const target = () => (about.checked ? 'ombud' : lvl.value);
    const upd = () => clear(who, note(target() === 'ombud' && !ombud ? 'red' : 'warn', 'lock', h('div', null, h('b', null, 'Murojaatingizni kim koʻradi: '), target() === 'ombud' ? 'faqat universitet tomonidan tasdiqlangan mustaqil mas’ul shaxs. Tarbiyachi, admin va superadmin koʻrmaydi.' : 'TTJ tarbiyachisi, universitet admini va superadmin.', ' ',
      'Qavat sardorlari, ustalar, boshqa talabalar va sayt yordamchisi (AI) koʻrmaydi. ', h('b', null, 'Murojaat anonim emas'), ': kim yuborgani qabul qiluvchiga ma’lum.', target() === 'ombud' && !ombud ? h('div', { class: 'warn-t' }, 'Universitet mas’ul shaxsi hali tayinlanmagan, shuning uchun bu variantni hozir yuborib boʻlmaydi. Tarbiyachiga murojaat qiling.') : null)));
    lvl.onchange = about.onchange = upd; upd();
    const m = modal({ title: 'Maxfiy murojaat', wide: true, body: h('div', { class: 'form' }, field('Mavzu', cat), field('Tavsif', tx), field('Kimga', lvl), h('label', { class: 'check' }, about, h('span', null, 'Shikoyat tarbiyachi ustidan')), who, h('div', { class: 'field' }, h('div', { class: 'label' }, 'Dalillar (ixtiyoriy, 2 tagacha rasm)'), thumbs)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      if (tx.value.trim().length < 10) return toast('Kamida 10 belgi yozing.', 'bad'); const to = target(); if (to === 'ombud' && !ombud) return toast('Mas’ul shaxs tayinlanmagan.', 'bad');
      await api.gadd('secret', { uid: u.uid, name: u.name, room: u.room, floor: u.floor, to, cat: cat.value, text: tx.value.trim(), evidence: ev, status: 'new', reply: '', createdAt: api.NOW, updatedAt: api.NOW });
      const rec = to === 'ombud' ? ombudIds(S) : (S.staff?.admins || []);
      if (rec.length) await api.notify(rec.map(r => ({ to: r, text: 'Yangi maxfiy murojaat keldi', cat: 'secret', link: '#/secret', imp: true }))).catch(() => {});
      m.close(); toast('Maxfiy murojaat yuborildi');
    });
  }
  return { el: h('div', { class: 'narrow stack' }, pageHead('Maxfiy murojaat', h('button', { class: 'btn btn-primary', type: 'button', onclick: form }, icon('lock'), 'Yangi maxfiy murojaat')),
    null, box), stop };
}

function inbox({ S, api }) {
  const u = S.user, to = u.role === 'ombud' ? 'ombud' : 'tarbiyachi';
  let list = [], tab = 'new';
  const box = h('div', null, loading(2)), bar = h('div');
  const stop = api.gwatch('secret', [['to', '==', to]], l => { list = l.sort((a, b) => b.createdAt - a.createdAt); draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))));
  function draw() {
    const n = list.filter(x => x.status === 'new').length;
    clear(bar, tabsBar([['new', `Yangi (${n})`], ['all', 'Barchasi']], tab, k => { tab = k; draw(); }));
    const rows = list.filter(x => tab === 'all' || x.status === 'new' || x.status === 'read');
    clear(box, rows.length ? h('div', { class: 'stack' }, rows.map(item)) : empty('Maxfiy murojaat yoʻq', 'Talaba yuborganda faqat sizga shu yerda koʻrinadi.'));
  }
  function item(x) {
    return h('section', { class: 'card card-b stack' }, h('div', { class: 'row between' }, h('b', null, x.cat), pill(SEC_ST[x.status][0], SEC_ST[x.status][1])),
      h('div', { class: 'small muted' }, `${x.name}${x.room ? ', ' + x.room + '-xona' : ''}, ${fmtDT(x.createdAt)}`), h('p', { class: 'wrap-t' }, x.text),
      (x.evidence || []).length ? h('div', { class: 'thumbs' }, x.evidence.map(d => h('div', { class: 'thumb' }, h('img', { src: d, alt: 'Dalil', onclick: () => window.open(d) })))) : null,
      x.reply ? note('ok', 'message', h('b', null, 'Javobingiz: '), x.reply) : null,
      h('div', { class: 'row' }, x.status === 'new' ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.gupdate('secret', x.id, { status: 'read', updatedAt: api.NOW })) }, 'Koʻrildi') : null,
        x.status !== 'cancelled' ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => reply(x) }, icon('message'), x.reply ? 'Javobni oʻzgartirish' : 'Javob yozish') : null));
  }
  function reply(x) {
    const t = area({ rows: 4, value: x.reply || '', maxlength: 1500, placeholder: 'Javob (talaba koʻradi)' }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yuborish');
    const m = modal({ title: 'Javob', body: h('div', { class: 'form' }, field('Javob', t)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      if (t.value.trim().length < 3) return toast('Javob yozing.', 'bad');
      await api.gupdate('secret', x.id, { reply: t.value.trim(), status: 'replied', updatedAt: api.NOW });
      await api.notify([{ to: x.uid, text: 'Maxfiy murojaatingizga javob berildi', cat: 'secret', link: '#/secret', imp: true }]).catch(() => {}); m.close(); toast('Yuborildi');
    });
  }
  return { el: h('div', { class: 'stack' }, pageHead('Maxfiy murojaatlar'), bar, box), stop };
}
