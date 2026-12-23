// Savatchaga oʻchirish va toʻliq tarix: faqat superadmin va admin. Oʻchirilgan yozuv yoʻqolmaydi, savatchadan tiklanadi.
import { h, clear } from '../core/dom.js';
import { modal, field, toast, busy, empty, confirmDlg, errMsg } from '../core/ui.js';
import { dateTime } from '../core/fmt.js';
import { POWER, ttjName } from '../data/model.js';
import T from '../i18n/uz.js';

export const isPower = u => POWER.includes(u?.actAs || u?.role);
export function binDlg(api, kind, id, name, done) {
  const why = h('input', { class: 'input', maxlength: 300 }), b = h('button', { class: 'btn btn-red', type: 'button' }, 'Oʻchirish');
  const m = modal({ title: 'Savatchaga oʻchirilsinmi?', body: h('div', { class: 'form' }, h('p', null, h('b', null, name)), h('p', { class: 'small muted' }, 'Yozuv savatchada saqlanadi va tiklash mumkin.'), field('Sabab (majburiy)', why)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
  b.onclick = () => busy(b, async () => { await api.trashPut(kind, id, why.value); m.close(); toast('Savatchaga oʻtkazildi'); done?.(); }).catch(() => {});
}
// Menyu bandi va tugma koʻrinishi; ruxsati yoʻq rolda hech narsa qaytmaydi
export const binItem = (S, api, kind, id, name, done) => (isPower(S.user) ? ['Oʻchirish', () => binDlg(api, kind, id, name, done), { danger: true }] : null);
export const binBtn = (S, api, kind, id, name, done) => (isPower(S.user) ? h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => binDlg(api, kind, id, name, done) }, 'Oʻchirish') : null);

export function trashBox(api) {
  const box = h('div'); const stop = api.watchTrash(l => clear(box, l.length ? h('div', { class: 'list' }, l.map(x => h('div', { class: 'item row between' }, h('div', null, h('b', null, `${x.label}: ${x.name}`), h('div', { class: 'small muted' }, `${dateTime(x.at)}, ${x.byName}. Sabab: ${x.reason}`)),
    h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { if (!await confirmDlg({ title: 'Yozuv tiklansinmi?', text: `${x.label}: ${x.name}`, ok: 'Tiklash' })) return; api.trashRestore(x.tid).then(() => toast('Tiklandi')).catch(e => toast(errMsg(e), 'bad')); } }, 'Tiklash')))) : empty('Savatcha boʻsh', 'Oʻchirilgan yozuv shu yerda turadi.')));
  return { el: box, stop };
}
const KEYS = { name: 'Ism', room: 'Xona', floor: 'Qavat', status: 'Holat', role: 'Rol', ttj: 'TTJ', title: 'Nomi', phone: 'Telefon', cap: 'Oʻrin', state: 'Holati', type: 'Turi', amount: 'Summa', from: 'Boshlanishi', to: 'Tugashi', purpose: 'Maqsad', assignees: 'Ijrochilar', marks: 'Belgi', corr: 'Tuzatish', mode: 'Rejim', reason: 'Sabab', faculty: 'Fakultet', uid: 'Hisob', deleted: 'Oʻchirilgan', duty: 'Vazifa', email: 'Email', confirmed: 'Tasdiqlangan', confirmedAt: 'Tasdiqlangan vaqti', doneAt: 'Bajarilgan vaqti', rating: 'Baho', exitAt: 'Chiqqan vaqti', returnedAt: 'Qaytgan vaqti', gate: 'Turniket' };
// Ichki maydonlar tarix jadvalida koʻrsatilmaydi: kim va qachon qilgani sarlavhada bor. Bazadagi yozuv toʻliq qoladi
const ICHKI = ['lastBy', 'lastAction', 'ratingText', 'hold'], HOLAT = { new: 'Yuborildi', queued: 'Qabul qilindi', progress: 'Ish jarayonida', done: 'Bajarildi', rejected: 'Rad etildi', cancelled: 'Bekor qilindi', true: 'Ha', false: 'Yoʻq' };
const kn = k => k.split('.').map(x => KEYS[x] || x).join(' › ') || 'Yozuv';
const short = v => (v == null || v === '' || v === 'null' ? '—' : /^1[5-9]\d{11}$/.test(v) ? dateTime(+v) : HOLAT[v] ? HOLAT[v] : v.length > 90 ? v.slice(0, 90) + '…' : v);
export function histBox(api, opt = {}) {
  const box = h('div'); const stop = api.watchHist(opt, l => clear(box, l.length ? h('div', { class: 'list hist' }, l.slice(0, 100).map(x => h('details', { class: 'item' }, h('summary', null, h('b', null, `${x.area}: ${x.name}`), h('span', { class: 'small muted' }, ` ${dateTime(x.at)}, ${x.byName}${x.role ? ` (${T.roles[x.role] || x.role})` : ''}${x.ttj && !opt.one ? ', ' + ttjName(x.ttj) : ''}`)),
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Maydon', 'Eski qiymat', 'Yangi qiymat'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', null, (x.changes.filter(([k]) => !ICHKI.includes(k)).length ? x.changes.filter(([k]) => !ICHKI.includes(k)) : x.changes).map(([k, a, b]) => h('tr', null, h('td', null, kn(k)), h('td', { class: 'wrap-t' }, short(a)), h('td', { class: 'wrap-t' }, short(b))))))), x.more ? h('p', { class: 'small muted' }, `Yana ${x.more} ta maydon`) : null))) : empty('Hali oʻzgarish yoʻq', 'Kim, qachon va nimani oʻzgartirgani shu yerda yoziladi.')));
  return { el: box, stop };
}
