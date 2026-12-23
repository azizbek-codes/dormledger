// «Xodimlar»: rahbar xodimning ismi, emaili va lavozimini kiritadi, xodimga bir martalik havola ketadi va u parolini oʻzi qoʻyadi.
// Kim kimni qoʻshishi, bloklashi va rolini oʻzgartirishi — data/access.js. Har qatordagi ruxsat (g.may) serverdan keladi.
import { h, clear, formData } from '../core/dom.js';
import { dataTable } from './kit.js';
import { holat } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, toast, busy, field, errMsg, setTitle, modal, pageHead, confirmDlg, filterBar } from '../core/ui.js';
import { TTJS, ttjName, FACULTIES, WORKER_TITLES, floorsOf, grantRoles, TTJ_ROLES, WORKER_ROLES, POWER, USUAL, normQ } from '../data/model.js';
import T from '../i18n/uz.js';

// Boʻsh roʻyxatda: shu rol bajaradigan keyingi qadam
const NEXT = { super: 'Birinchi qadam: adminni qoʻshing.', uadmin: 'Birinchi qadam: mas’ul shaxs, prorektor va dekanlarni qoʻshing.', curator: 'Birinchi qadam: har TTJga tarbiyachi va binobon qoʻshing.', admin: 'Birinchi qadam: har qavatga sardor qoʻshing.', binobon: 'Birinchi qadam: usta, farrosh va qorovul qoʻshing.' };
const HEAD = { super: 'Xodimlar va kirish', uadmin: 'Xodimlar va kirish', curator: 'TTJ rahbarlari', admin: 'Sardorlar', binobon: 'Ishchilar' };

export default function people({ S, api }) {
  const me = S.user, title = me.superAs ? `${ttjName(me.ttj)} xodimlari` : HEAD[me.role] || 'Xodimlar';
  // Superadmin/admin: hamma xodim, TTJ va ism boʻyicha saralash
  const power = POWER.includes(me.role) && !me.superAs;
  let fTtj = '', q = '', data = null, tab = 'active';
  setTitle(title);
  const list = h('div', null, loading(6)), tabs = h('div', { class: 'tabs', role: 'tablist' });
  const ttjSel = power ? h('select', { class: 'select', onchange: e => { fTtj = e.target.value; draw(); } }, h('option', { value: '' }, 'Barcha joylar'), h('option', { value: '0' }, 'Universitet'), TTJS.map(n => h('option', { value: n }, ttjName(n)))) : null;
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Ism yoki email', oninput: e => { q = e.target.value.trim().toLowerCase(); draw(); } });
  const bar = filterBar({ search, fields: [ttjSel && ['TTJ', ttjSel]], onClear: () => { q = fTtj = search.value = ''; if (ttjSel) ttjSel.value = ''; draw(); } });
  // Tartib: joyi (universitet, keyin TTJ raqami), lavozimi, qavati, ismi
  const byPlace = (a, b) => (a.ttj || 0) - (b.ttj || 0) || ORDER.indexOf(a.role) - ORDER.indexOf(b.role) || (a.floor || 0) - (b.floor || 0) || posLabel(a).localeCompare(posLabel(b)) || a.name.localeCompare(b.name);
  const groups = { active: g => g.status === 'joined', waiting: g => ['waiting', 'nologin'].includes(g.status), revoked: g => ['revoked', 'cancelled'].includes(g.status) };
  const names = { active: 'Faol', waiting: 'Kutilmoqda', revoked: 'Bloklangan' };
  const stOf = g => holat('user', g.status === 'joined' ? (g.userStatus === 'blocked' ? 'blocked' : 'active') : g.status === 'waiting' ? (g.exp && g.exp < Date.now() ? 'expired' : 'waiting') : g.status === 'nologin' ? 'nologin' : g.status === 'cancelled' ? 'cancelled' : 'blocked');
  const run = (p, ok) => p.then(() => toast(ok)).catch(e => toast(errMsg(e), 'bad'));
  const ask = (title, g, ok, f, done, danger = true) => confirmDlg({ title, text: `${g.name}, ${posLabel(g)}${g.ttj ? ', ' + ttjName(g.ttj) : ''}`, ok, danger }).then(y => y && run(f(), done));
  const menu = g => [
    g.status === 'waiting' && g.may.invite ? ['Qayta yuborish', () => ask('Taklif qayta yuborilsinmi? Eski havola ishlamay qoladi.', g, 'Qayta yuborish', () => api.resendInvite(g.email), 'Yangi havola yuborildi', false)] : null,
    ['waiting', 'joined', 'nologin'].includes(g.status) && g.may.invite && !g.duty && (g.status !== 'joined' || g.may.block) ? [g.status === 'nologin' ? 'Email qoʻshish' : 'Emailni almashtirish', () => mailDlg2(g)] : null,
    g.status === 'joined' && g.may.role ? ['Rolni oʻzgartirish', () => grantDlg(S, api, g)] : null,
    g.status === 'waiting' && g.may.invite ? ['Bekor qilish', () => ask('Taklif bekor qilinsinmi?', g, 'Bekor qilish', () => api.cancelInvite(g.email), 'Bekor qilindi'), { danger: true }] : null,
    g.may.duty ? ['Vazifani bekor qilish', () => ask('Vazifa bekor qilinsinmi? Talaba hisobi saqlanadi.', g, 'Bekor qilish', () => api.setDuty(g.rid, null), 'Vazifa bekor qilindi'), { danger: true }] : null,
    g.status === 'joined' && g.may.block ? ['Bloklash', () => ask('Hisob bloklansinmi?', g, 'Bloklash', () => api.blockUser(g.email, true), 'Bloklandi'), { danger: true }] : null,
    g.status === 'revoked' && g.may.block ? ['Blokdan chiqarish', () => run(api.blockUser(g.email, false), 'Hisob qayta ochildi')] : null].filter(Boolean);
  function mailDlg2(g) {
    const i = h('input', { class: 'input', type: 'email', inputmode: 'email', autocomplete: 'off' }), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Taklif yuborish');
    const m = modal({ title: g.status === 'nologin' ? 'Email qoʻshish' : 'Emailni almashtirish', body: h('div', { class: 'form' }, h('p', null, g.status === 'joined' ? `${g.name}ning eski hisobi bloklanadi, yangi emailga taklif ketadi.` : g.status === 'waiting' ? 'Eski taklif bekor qilinadi, yangi emailga taklif ketadi.' : `${g.name}ga kirish uchun taklif ketadi.`), field('Yangi email', i)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { await api.replaceEmail(g.email, i.value); m.close(); toast('Taklif yuborildi'); }).catch(() => {});
  }
  function draw() {
    if (!data) return;
    const l = data.filter(g => (fTtj === '' || String(g.ttj || 0) === fTtj) && (!q || normQ(`${g.name} ${g.email} ${posLabel(g)}`).includes(normQ(q)))), shown = l.filter(groups[tab]).sort(byPlace);
    clear(tabs, Object.keys(groups).map(k => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } }, names[k], h('span', { class: 'cnt' }, l.filter(groups[k]).length))));
    bar.set(shown.length, !!(q || fTtj));
    clear(list, shown.length ? dataTable('people', [{ h: 'F.I.Sh.', t: true, v: g => g.name }, { h: 'Lavozimi', v: posLabel }, me.ttj ? null : { h: 'Joyi', v: g => (g.ttj ? ttjName(g.ttj) : 'Universitet'), s: g => g.ttj || 0 }, { h: 'Email', v: g => (g.duty ? 'Talaba hisobi' : g.status === 'nologin' ? 'Kirish berilmagan' : g.email), w: false },
      { h: 'Holat', v: g => { const x = stOf(g); return h('span', { class: 'pill pill-' + x[1] }, x[0]); }, s: g => stOf(g)[0] }], shown, draw, { menu })
      : h('div', { class: 'card' }, empty(q || fTtj ? 'Mos xodim topilmadi' : tab === 'active' ? 'Hali faol xodim yoʻq' : tab === 'waiting' ? 'Kutilayotgan taklif yoʻq' : 'Bloklangan xodim yoʻq', q || fTtj ? null : tab === 'active' ? NEXT[me.superAs ? 'admin' : me.role] : null, tab === 'active' && !q && !fTtj ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => grantDlg(S, api) }, 'Yangi xodim') : null)));
  }
  const stop = api.watchGrants(l => { data = l; draw(); }, e => clear(list, failed(e)));
  return { el: h('div', { class: 'stack one-scroll' }, pageHead(title, me.role === 'admin' ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dutyDlg(S, api) }, 'Talabaga vazifa berish') : null, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => grantDlg(S, api) }, 'Yangi xodim')), bar.el, tabs, list), stop };
}

// Sardor yoki koordinator talaba boʻlsa: uning talaba hisobiga vazifa qoʻshiladi, yangi login ochilmaydi
function dutyDlg(S, api) {
  let pick = null, all = []; const box = h('div', { class: 'picks' }), q = h('input', { class: 'input', type: 'search', placeholder: 'Ism yoki xona', oninput: () => draw() });
  const fl = h('select', { class: 'select' }, h('option', { value: '' }, 'Vazifani tanlang'), h('option', { value: '0' }, 'Koordinator (barcha qavatlar)'), floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat sardori`)));
  const draw = () => { const s = normQ(q.value); clear(box, s.length < 2 ? h('p', { class: 'small muted' }, 'Kamida 2 harf yozing') : all.filter(r => normQ(`${r.name} ${r.room}`).includes(s)).slice(0, 8).map(r => h('label', { class: 'check pick' }, h('input', { type: 'radio', name: 'duty', checked: pick === r.id, onchange: () => { pick = r.id; } }), h('span', null, `${r.name}, ${r.room}-xona`, r.uid ? null : h('span', { class: 'small muted' }, ' (hisobi yoʻq)'))))); };
  const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Vazifa berish'), stop = api.watchResidents({ status: 'active' }, l => { all = l; draw(); });
  const m = modal({ title: 'Talabaga vazifa berish', onClose: () => stop?.(), body: h('div', { class: 'form' }, field('Talaba', q), box, field('Vazifa', fl)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
  b.onclick = () => { if (!pick || fl.value === '') return toast('Talaba va vazifani tanlang.', 'bad'); const r = all.find(x => x.id === pick);
    confirmDlg({ title: 'Vazifa berilsinmi?', text: `${r.name}, ${r.room}-xona: ${fl.selectedOptions[0].textContent}`, ok: 'Berish' }).then(y => y && busy(b, async () => { await api.setDuty(pick, +fl.value); m.close(); toast('Vazifa berildi'); }).catch(() => {})); };
}

const ORDER = ['super', 'uadmin', 'prorector', 'curator', 'dean', 'admin', 'binobon', 'leader', 'tech', 'cleaner', 'guard'];
export function posLabel(g) {
  if (g.role === 'leader') return g.floor ? `${g.floor}-qavat sardori` : 'Koordinator';
  if (g.role === 'dean') return g.title || `${g.faculty} fakulteti dekani`;
  return g.title || T.roles[g.role] || g.role;
}

// Yangi xodim qoʻshish formasi (rolga qarab maydonlar)
function grantDlg(S, api, edit = null) {
  const me = S.user, all = grantRoles(me), usual = me.superAs ? [] : USUAL[me.role] || [], roles = [...usual.filter(r => all.includes(r)), ...all.filter(r => !usual.includes(r))];
  const hasWorkers = roles.some(r => WORKER_ROLES.includes(r)), workersOnly = roles.every(r => WORKER_ROLES.includes(r));
  const opts = [...roles.filter(r => !WORKER_ROLES.includes(r)).flatMap(r => (r === 'leader' && roles.length > 1 ? [['__coord', 'Koordinator'], ['leader', 'Qavat sardori']] : [[r, T.roles[r]]])), ...(hasWorkers ? [['__worker', 'Ishchi (santexnik, farrosh, qorovul …)']] : [])];
  const pickTtj = !me.ttj; // universitet darajasidagilar TTJni tanlaydi
  const needTtj = r => TTJ_ROLES.includes(r) || r === '__worker' || r === '__coord';
  const err = h('div', { class: 'note note-red', role: 'alert', hidden: true });
  const extra = h('div', { class: 'stack' });
  const roleSel = h('select', { class: 'select', name: 'role' }, h('option', { value: '' }, 'Lavozimni tanlang'), opts.map(([v, t]) => h('option', { value: v }, t)));
  let titleSel = null, other = null, ttj = edit?.ttj || '', floorsBy = {};
  if (pickTtj) api.univOverview?.().then(l => { floorsBy = Object.fromEntries(l.map(x => [x.ttj, x.floors])); drawExtra(); }).catch(() => {});
  const curRole = () => (workersOnly ? '__worker' : opts.length === 1 ? opts[0][0] : roleSel.value);
  function drawExtra() {
    const r = curRole();
    const floors = pickTtj ? Array.from({ length: floorsBy[ttj] || 0 }, (_, i) => i + 1) : floorsOf(S.pub);
    clear(extra,
      pickTtj && needTtj(r) ? field('TTJ', h('select', { class: 'select', name: 'ttj', value: ttj, onchange: e => { ttj = e.target.value; drawExtra(); } },
        h('option', { value: '' }, 'TTJni tanlang'), TTJS.map(n => h('option', { value: n, selected: String(n) === String(ttj) || null }, ttjName(n))))) : null,
      r === 'dean' ? field('Fakultet', h('select', { class: 'select', name: 'faculty' }, h('option', { value: '' }, 'Fakultetni tanlang'), FACULTIES.map(f => h('option', { value: f }, f)))) : null,
      r === 'leader' ? field('Lavozim', h('select', { class: 'select', name: 'floor' }, h('option', { value: '' }, 'Lavozimni tanlang'), roles.length > 1 ? null : h('option', { value: '0' }, 'Koordinator (umumiy qavat sardori)'), floors.map(f => h('option', { value: f }, `${f}-qavat sardori`)))) : null);
    if (r === '__worker') {
      titleSel = h('select', { class: 'select', name: 'title' }, h('option', { value: '' }, 'Lavozimni tanlang'), WORKER_TITLES.map(([t, rr]) => h('option', { value: t, 'data-role': rr }, t)), h('option', { value: '__other' }, 'Boshqa'));
      other = h('input', { class: 'input', name: 'otherTitle', maxlength: 60, placeholder: 'Masalan: Lift ustasi' });
      const otherBox = field('Lavozim nomi', other); otherBox.hidden = true;
      titleSel.onchange = () => { otherBox.hidden = titleSel.value !== '__other'; };
      extra.append(field('Lavozim', titleSel), otherBox);
    }
  }
  roleSel.onchange = drawExtra;
  drawExtra();
  const form = h('form', { class: 'form', novalidate: true }, err,
    !workersOnly && opts.length > 1 ? field('Lavozimi', roleSel) : null,
    edit ? h('p', null, h('b', null, edit.name), `, hozir: ${posLabel(edit)}`) : null,
    edit ? null : field('Ism-familiyasi', h('input', { class: 'input', name: 'name', maxlength: 60, autocomplete: 'off', placeholder: 'Familiya Ism Otasining ismi' })),
    edit ? null : field('Emaili', h('input', { class: 'input', name: 'email', type: 'email', inputmode: 'email', autocomplete: 'off', placeholder: 'xodim@example.uz' }), 'Boʻsh qoldirsangiz, xodim roʻyxatda «Kirish berilmagan» boʻlib turadi'),
    extra,
    h('div', { class: 'row end' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), h('button', { class: 'btn btn-primary', type: 'submit' }, edit ? 'Saqlash' : 'Taklif yuborish')));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = formData(form);
    let role = curRole(), title = ''; if (role === '__coord') { role = 'leader'; d.floor = '0'; }
    if (!role || (role === '__worker' && !titleSel.value) || (role === 'leader' && d.floor === '')) { err.hidden = false; return clear(err, icon('alert'), h('div', null, 'Lavozimni tanlang.')); }
    if (role === '__worker') {
      if (titleSel.value === '__other') { title = (other.value || '').trim(); role = 'tech'; if (title.length < 3) { err.hidden = false; return clear(err, icon('alert'), h('div', null, 'Lavozim nomini yozing.')); } }
      else { title = titleSel.value; role = titleSel.selectedOptions[0].dataset.role; }
    }
    const v = { name: edit?.name || d.name, email: edit?.email || d.email, role, ttj: d.ttj, faculty: d.faculty, floor: d.floor, title }, where = [posLabel({ ...v, floor: +d.floor || 0 }), +d.ttj || me.ttj ? ttjName(+d.ttj || me.ttj) : 'Universitet'].join(', ');
    if (!await confirmDlg({ title: edit ? 'Rol oʻzgartirilsinmi?' : d.email ? 'Taklif yuborilsinmi?' : 'Xodim emailsiz qoʻshilsinmi?', text: `${String(v.name).trim()}: ${where}${edit || !d.email ? '' : `\n${String(d.email).trim()}`}`, ok: edit ? 'Oʻzgartirish' : d.email ? 'Yuborish' : 'Qoʻshish' })) return;
    try {
      await busy(form.querySelector('[type=submit]'), () => (edit ? api.changeRole(edit.email, v) : api.grantAccess(v)));
      m.close(); toast(edit ? 'Rol oʻzgartirildi' : d.email ? 'Taklif yuborildi' : 'Xodim qoʻshildi');
    } catch (x) { err.hidden = false; clear(err, icon('alert'), h('div', null, errMsg(x))); }
  });
  const m = modal({ title: edit ? 'Rolni oʻzgartirish' : 'Yangi xodim', body: form });
}
