// Murojaat amallari oynalari: bajarildi, tasdiqlash (baho), qayta ochish, rad etish, biriktirish, tarbiyachi boshqaruvi.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { modal, toast, busy, field, dangerBtn, errMsg } from '../core/ui.js';
import T from '../i18n/uz.js';
import { URGENCY, urgencyLabel, roleLabel, simpleStatus, fitsCat } from '../data/model.js';
import { compress } from '../core/image.js';
import { syncInventory } from './inventory.js';

// Matn soʻraydigan umumiy oyna
function textDlg({ title, label, hint, button, cls = 'btn-primary', min = 0, chips = [], extra, run }) {
  const ta = h('textarea', { class: 'textarea', maxlength: 1000 });
  const err = h('div', { class: 'err', hidden: true }, `Kamida ${min} belgi yozing.`);
  const btn = h('button', { class: 'btn ' + cls, type: 'button' }, button);
  const m = modal({
    title,
    body: h('div', { class: 'form' },
      chips.length ? h('div', { class: 'chips' }, chips.map(c => h('button', { type: 'button', class: 'chip', onclick: () => { ta.value = c; ta.focus(); } }, c))) : null,
      field(label, ta, hint), err, extra?.el),
    actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn],
  });
  btn.addEventListener('click', async () => {
    if (ta.value.trim().length < min) { err.hidden = false; ta.classList.add('bad'); return ta.focus(); }
    try { await busy(btn, () => run(ta.value.trim(), extra)); m.close(); } catch { /* toast koʻrsatildi */ }
  });
  return m;
}

// Rasm tanlash bloki (bajarilgan ish rasmi)
function photoPicker(max) {
  const list = [];
  const thumbs = h('div', { class: 'thumbs' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, multiple: true, onchange: async () => {
    for (const f of [...file.files].slice(0, max - list.length)) { try { list.push(await compress(f)); } catch (e) { toast(e.message || errMsg(e), 'bad'); } }
    file.value = ''; draw();
  } });
  function draw() {
    clear(thumbs, list.map((d, i) => h('div', { class: 'thumb' }, h('img', { src: d, alt: '' }),
      h('button', { class: 'x', type: 'button', 'aria-label': 'Olib tashlash', onclick: () => { list.splice(i, 1); draw(); } }, icon('x')))),
    list.length < max ? h('button', { class: 'add-photo', type: 'button', onclick: () => file.click() }, icon('image'), 'Rasm') : null);
  }
  draw();
  return { el: h('div', { class: 'field' }, h('div', { class: 'label' }, 'Bajarilgan ish rasmi (ixtiyoriy)'), thumbs, file), list };
}

export function doneDlg(c) {
  const pick = photoPicker(2), mat = h('input', { class: 'input', maxlength: 200, placeholder: 'Masalan: lampa 1 dona, silikon 1 tuba' });
  const extra = { el: h('div', { class: 'stack' }, pick.el, field('Sarflangan material (ixtiyoriy)', mat)), list: pick.list };
  textDlg({
    title: 'Ish bajarildi', label: 'Nima qilindi? (ixtiyoriy)', hint: 'Masalan: lampa almashtirildi. Talaba shu matnni koʻradi.',
    button: 'Bajarildi deb belgilash', cls: 'btn-ok', extra,
    run: async text => { const m = mat.value.trim(); await c.api.act(c.r, 'done', { text: [text, m && `Sarflangan material: ${m}`].filter(Boolean).join('. ') }, pick.list); await syncInventory(c.api, c.S, c.r, 'done'); toast('Bajarildi. Talabaga tasdiqlash uchun xabar ketdi.'); },
  });
}

// Ishchi: «Toʻxtatish» (sabab majburiy) yoki «Material kerak» (nima va qancha)
export function holdDlg(c, kind) {
  const pause = kind === 'pause';
  textDlg({
    title: pause ? 'Ishni vaqtincha toʻxtatish' : 'Material kerak', label: pause ? 'Sabab' : 'Qanday material va qancha?', min: 3,
    chips: pause ? ['Xonada hech kim yoʻq', 'Ehtiyot qism kutilmoqda', 'Boshqa mutaxassis kerak', 'Ish vaqti tugadi'] : ['Lampa — 1 dona', 'Kran — 1 dona', 'Rozetka — 1 dona', 'Silikon — 1 tuba'],
    button: pause ? 'Toʻxtatish' : 'Soʻrov yuborish', cls: pause ? 'btn-dark' : 'btn-primary',
    run: async text => { await c.api.act(c.r, kind, { text }); toast(pause ? 'Toʻxtatildi, talaba va binobonga xabar ketdi' : 'Binobonga material soʻrovi ketdi'); },
  });
}
export const holdPill = r => r.hold ? h('span', { class: 'pill pill-' + (r.hold.kind === 'material' ? 'amber' : 'gray'), title: r.hold.text }, `${r.hold.kind === 'material' ? 'Material kerak' : 'Toʻxtatilgan'}: ${r.hold.text}`) : null;

export function confirmDlg(c) {
  let rating = 0;
  const stars = h('div', { class: 'stars', role: 'radiogroup', 'aria-label': 'Baho' });
  const draw = () => clear(stars, [1, 2, 3, 4, 5].map(n => h('button', { type: 'button', class: n <= rating ? 'on' : '', 'aria-label': `${n} baho`, onclick: () => { rating = n; draw(); } }, icon('star'))));
  draw();
  textDlg({
    title: 'Natijani tasdiqlash', label: 'Izoh (ixtiyoriy)', button: 'Tasdiqlash', cls: 'btn-ok',
    extra: { el: h('div', { class: 'field' }, h('div', { class: 'label' }, 'Xizmat sifatini baholang (ixtiyoriy)'), stars) },
    run: async text => { await c.api.act(c.r, 'confirm', { text, rating: rating || undefined }); toast('Rahmat! Murojaat yopildi.'); },
  });
}

export function reopenDlg(c) {
  textDlg({
    title: 'Murojaatni qayta ochish', label: 'Nima hal boʻlmadi?', min: 5, button: 'Qayta ochish',
    hint: 'Aniq yozing: xodim nimani qayta tekshirishi kerak.',
    run: async text => { await c.api.act(c.r, 'reopen', { text }); toast('Murojaat qayta ochildi'); },
  });
}

export function rejectDlg(c) {
  textDlg({
    title: 'Murojaatni rad etish', label: 'Rad etish sababi (majburiy)', min: 5, button: 'Rad etish', cls: 'btn-danger armed',
    hint: 'Talaba bu sababni koʻradi. Hurmat bilan va aniq yozing.',
    chips: ['Takroriy murojaat: avvalgi murojaat koʻrib chiqilmoqda.', 'Bu masala TTJ vakolatiga kirmaydi.', 'Ma’lumot yetarli emas. Batafsil yozib, qayta yuboring.'],
    run: async text => { await c.api.act(c.r, 'reject', { text }); toast('Murojaat rad etildi'); },
  });
}

export function assignDlg(c) {
  const { S } = c;
  const names = S.staff?.names || {}, roles = S.staff?.roles || {};
  const order = { tech: 0, cleaner: 1, guard: 2, leader: 3, admin: 4 };
  // Binobon — faqat oʻz ishchilari; tarbiyachi — sardorlar va oʻzi
  const allow = S.user.superAs ? ['tech', 'cleaner', 'guard', 'leader', 'admin', 'binobon'] : S.user.role === 'binobon' ? ['tech', 'cleaner', 'guard'] : ['leader', 'admin'];
  // Lavozimi shu toifaga mos ishchilar tepada
  const fits = id => +fitsCat(roles[id]?.role, roles[id]?.title, c.r.category);
  const ids = Object.keys(names).filter(id => allow.includes(roles[id]?.role)).sort((a, b) => fits(b) - fits(a) || (order[roles[a]?.role] ?? 9) - (order[roles[b]?.role] ?? 9) || names[a].localeCompare(names[b]));
  const cur = new Set(c.r.assignees || []);
  const boxes = ids.map(id => h('label', { class: 'check pick' }, h('input', { type: 'checkbox', value: id, checked: cur.has(id) }),
    h('span', null, names[id], h('span', { class: 'muted small' }, `, ${roleLabel(roles[id] || {})}`), fits(id) ? h('span', { class: 'pill pill-gray' }, 'Lavozimi mos') : null)));
  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  const m = modal({
    title: 'Mas’ul xodimni biriktirish',
    body: h('div', { class: 'stack' },
      ids.length ? h('div', { class: 'picks' }, boxes) : h('p', null, 'Hali xodim qoʻshilmagan. ', h('a', { href: '#/people' }, 'Xodim qoʻshish')),
      h('p', { class: 'small muted' }, `Hech kim belgilanmasa, murojaat ${S.user.role === 'binobon' ? 'binobonda' : 'tarbiyachida'} qoladi. Bir nechta xodimni tanlash mumkin.`)),
    actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn],
  });
  btn.addEventListener('click', async () => {
    const uids = boxes.map(b => b.querySelector('input')).filter(i => i.checked).map(i => i.value);
    try { await busy(btn, () => c.api.act(c.r, 'assign', { uids, names: uids.map(id => names[id]) })); toast('Biriktirildi'); m.close(); } catch { }
  });
}

export function cancelBtn(c) {
  return dangerBtn('Bekor qilish', async () => {
    try { await c.api.act(c.r, 'cancel'); toast('Murojaat bekor qilindi'); } catch (e) { toast(errMsg(e), 'bad'); }
  });
}

// Tarbiyachi uchun boshqaruv kartasi (yon panelda)
export function adminBox(c, dlg) {
  const r = c.r;
  // Tarbiyachi ham 3 ta asosiy statusdan birini tanlaydi. «Tasdiqlandi» = tarbiyachi natijani tasdiqladi.
  const MAP = { sent: { status: 'new' }, accepted: { status: 'progress' }, confirmed: { status: 'done', confirm: true } };
  const stSel = h('select', { class: 'select', 'aria-label': 'Status' }, ['sent', 'accepted', ...(simpleStatus(r) === 'check' ? ['check'] : []), 'confirmed', 'rejected'].map(s => h('option', { value: s }, T.simple[s])));
  const cur = simpleStatus(r);
  stSel.value = cur === 'cancelled' ? 'rejected' : cur;
  const urSel = h('select', { class: 'select', 'aria-label': 'Muhimlik' }, URGENCY.map(s => h('option', { value: s }, urgencyLabel(s))));
  urSel.value = r.urgency;
  const save = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Saqlash');
  save.addEventListener('click', async () => {
    const s = stSel.value;
    if (s === simpleStatus(c.r)) return;
    if (s === 'rejected') return dlg.rejectDlg(c);
    try { await busy(save, () => c.api.act(c.r, 'setStatus', { ...MAP[s], statusLabel: T.simple[s] })); toast('Status oʻzgartirildi'); } catch { }
  });
  urSel.addEventListener('change', async () => {
    try { await c.api.act(c.r, 'setUrgency', { urgency: urSel.value }); toast('Muhimlik oʻzgartirildi'); } catch (e) { toast(errMsg(e), 'bad'); urSel.value = c.r.urgency; }
  });
  return h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', null, 'Boshqaruv'), icon('settings')),
    h('div', { class: 'card-b stack' },
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Mas’ul'),
        h('div', { class: 'row' }, h('span', null, r.assigneeNames?.length ? r.assigneeNames.join(', ') : 'Biriktirilmagan'), h('span', { class: 'spacer' }),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => dlg.assignDlg(c) }, icon('route'), 'Biriktirish'))),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Status'), h('div', { class: 'row nowrap-row' }, stSel, save)),
      field('Muhimlik', urSel),
      r.status !== 'rejected' ? h('button', { class: 'btn btn-danger btn-block', type: 'button', onclick: () => dlg.rejectDlg(c) }, icon('ban'), 'Rad etish') : null));
}
