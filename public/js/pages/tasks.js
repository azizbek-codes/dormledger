// Prorektor topshiriqlari: prorektor beradi (admin yoki mas’ul shaxsga), ijrochi boshlaydi va natija yuboradi, prorektor tasdiqlaydi yoki qaytaradi.
import { h, clear } from '../core/dom.js';
import { binBtn, isPower } from './bin.js';
import { HOLAT } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, setTitle, modal, pageHead } from '../core/ui.js';
import { TTJS, ttjName } from '../data/model.js';
import { inp, sel, area, pill, fmtDate, fmtDT, parseLocal, ymd } from './kit.js';

const TST = HOLAT.task, PRI = HOLAT.priority;

export default function tasks({ S, api, query }) {
  setTitle('Topshiriqlar');
  const u = S.user, boss = u.role === 'prorector' || u.role === 'super';
  let list = null, tab = 'active';
  const tabs = h('div', { class: 'tabs', role: 'tablist' }), body = h('div', { class: 'stack' }, loading(3));
  const late = t => t.status !== 'done' && t.due < Date.now();
  function draw() {
    if (!list) return;
    const groups = { active: t => t.status !== 'done' && !late(t), late, review: t => t.status === 'review', done: t => t.status === 'done' };
    clear(tabs, [['active', 'Ijroda'], ['late', 'Kechikkan'], ['review', 'Tekshirish kerak'], ['done', 'Bajarilgan']].map(([k, l]) =>
      h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } }, l, h('span', { class: 'cnt' }, list.filter(groups[k]).length))));
    const l = list.filter(groups[tab]);
    clear(body, l.length ? l.map(card) : h('div', { class: 'card' }, empty(tab === 'late' ? 'Kechikkan topshiriq yoʻq' : 'Topshiriq yoʻq', 'Prorektor topshiriq berganda shu yerda chiqadi.')));
  }
  function card(t) {
    const acts = [];
    const ask = (action, title, label, cls) => h('button', { class: `btn ${cls} btn-sm`, type: 'button', onclick: () => {
      const ta = area({ rows: 3, maxlength: 600 }), b = h('button', { class: 'btn btn-primary', type: 'button' }, title);
      const m = modal({ title, body: h('div', { class: 'form' }, field(label, ta)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
      b.onclick = () => busy(b, async () => { await api.taskAct(t.id, action, ta.value); m.close(); toast('Saqlandi'); }).catch(() => {}); } }, title);
    if (!boss && ['new', 'returned'].includes(t.status)) acts.push(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.taskAct(t.id, 'start')).then(() => toast('Ijro boshlandi')).catch(() => {}) }, 'Ijroni boshlash'));
    if (!boss && ['new', 'progress', 'returned'].includes(t.status)) acts.push(ask('submit', 'Natijani yuborish', 'Nima qilindi', 'btn-primary'));
    if (boss && t.status === 'review') acts.push(h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.taskAct(t.id, 'accept')).then(() => toast('Tasdiqlandi')).catch(() => {}) }, icon('check'), 'Tasdiqlash'), ask('ret', 'Qaytarish', 'Sabab', 'btn-ghost'));
    return h('section', { class: 'card card-b stack-s task-card' + (late(t) ? ' task-late' : '') },
      h('div', { class: 'row between' }, h('b', null, t.title), h('div', { class: 'row' }, pill(PRI[t.priority][0], PRI[t.priority][1]), pill(TST[t.status][0], TST[t.status][1]), late(t) ? pill('Muddati oʻtgan', 'red') : null)),
      h('div', { class: 'small muted' }, [t.ttj ? ttjName(t.ttj) : 'Barcha TTJ', `ijrochi: ${t.toName}`, `muddat: ${fmtDate(t.due)}`, `berdi: ${t.byName}`].join(', ')),
      t.expected ? h('div', { class: 'small' }, h('b', null, 'Kutilgan natija: '), t.expected) : null,
      t.result ? h('div', { class: 'small' }, h('b', null, 'Natija: '), t.result) : null,
      h('details', null, h('summary', { class: 'small' }, 'Tarix'), h('ul', { class: 'plain small' }, t.history.map(x => h('li', null, `${fmtDT(x.at)}, ${x.by}: ${x.text}`)))),
      acts.length || isPower(S.user) ? h('div', { class: 'row' }, acts, binBtn(S, api, 'task', t.id, t.title)) : null);
  }
  function newDlg() {
    const tg = api.taskTargets();
    const to = sel(tg.map(x => [x.id, `${x.name} (${x.role === 'uadmin' ? 'admin' : 'mas’ul shaxs'})`]), tg[0]?.id);
    const ttj = sel([['0', 'Barcha TTJ'], ...TTJS.map(n => [String(n), ttjName(n)])], query?.ttj || '0');
    const title = area({ rows: 2, maxlength: 300, placeholder: 'Masalan: 3-TTJdagi muddati oʻtgan santexnika ishlarini yopish' }), pri = sel(Object.entries(PRI).map(([k, v]) => [k, v[0]]), 'normal');
    const due = inp({ type: 'date', value: ymd(Date.now() + 7 * 864e5) }), exp = area({ rows: 2, maxlength: 500, placeholder: 'Qanday natija kutiladi' });
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Topshiriq berish');
    const m = modal({ title: 'Yangi topshiriq', body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Kimga', to), field('TTJ', ttj)), field('Vazifa', title), h('div', { class: 'form-2' }, field('Ustuvorlik', pri), field('Muddat', due)), field('Kutilgan natija', exp)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.createTask({ to: to.value, ttj: +ttj.value, title: title.value, priority: pri.value, due: parseLocal(due.value) + 18 * 36e5, expected: exp.value }); m.close(); toast('Topshiriq berildi'); }).catch(() => {});
  }
  const stop = api.watchTasks(l => { list = l; draw(); });
  draw();
  if (boss && query?.ttj) setTimeout(newDlg);
  return { el: h('div', { class: 'stack' }, pageHead('Topshiriqlar', boss ? h('button', { class: 'btn btn-primary', type: 'button', onclick: newDlg }, icon('plus'), 'Yangi topshiriq') : null), tabs, body), stop };
}
