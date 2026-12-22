// «Xodimlar / Kirish berish»: rahbar yangi xodimning ismi, emaili va lavozimini kiritadi.
// Xodim oʻz emaili va oʻzi oʻylagan parol bilan kiradi, emailini tasdiqlaydi. Kod yoʻq.
// Rahbar faqat oʻzi qoʻshgan odamlarni koʻradi, ularning faoliyatini kuzatadi va kirishini yopa oladi.
import { h, clear, formData } from '../core/dom.js';
import { dataTable } from './kit.js';
import { holat } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, toast, busy, field, errMsg, setTitle, modal, pageHead, confirmDlg, filterBar } from '../core/ui.js';
import { TTJS, ttjName, FACULTIES, WORKER_TITLES, floorsOf, grantRoles, canManage, TTJ_ROLES, WORKER_ROLES, POWER, normQ } from '../data/model.js';
import T from '../i18n/uz.js';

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
  const groups = { active: g => g.status === 'joined', waiting: g => g.status === 'waiting', revoked: g => g.status === 'revoked' };
  const names = { active: 'Faol', waiting: 'Kirishi kutilmoqda', revoked: 'Kirishi yopilgan' };
  const stOf = g => (g.status === 'joined' ? holat('user', g.userStatus === 'active' ? 'active' : g.userStatus) : holat('user', g.status === 'waiting' ? 'waiting' : 'revoked'));
  const revoke = g => confirmDlg({ title: g.status === 'waiting' ? 'Kirish bekor qilinsinmi?' : 'Kirish yopilsinmi?', text: `${g.name}, ${posLabel(g)}`, ok: g.status === 'waiting' ? 'Bekor qilish' : 'Kirishni yopish', danger: true }).then(async yes => {
    if (!yes) return; try { await api.revokeGrant(g.email, true); toast(g.status === 'waiting' ? 'Bekor qilindi' : 'Kirish yopildi'); } catch (e) { toast(errMsg(e), 'bad'); } });
  const menu = g => (!canManage(me, g) ? [] : [g.status === 'waiting' ? ['Kirish ma’lumoti', () => loginInfo(g)] : null,
    g.status === 'revoked' ? ['Qayta ochish', () => api.revokeGrant(g.email, false).then(() => toast('Kirish qayta ochildi')).catch(e => toast(errMsg(e), 'bad'))] : [g.status === 'waiting' ? 'Bekor qilish' : 'Kirishni yopish', () => revoke(g), { danger: true }]]);
  function draw() {
    if (!data) return;
    const l = data.filter(g => (fTtj === '' || String(g.ttj || 0) === fTtj) && (!q || normQ(`${g.name} ${g.email} ${posLabel(g)}`).includes(normQ(q)))), shown = l.filter(groups[tab]);
    clear(tabs, Object.keys(groups).map(k => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } }, names[k], h('span', { class: 'cnt' }, l.filter(groups[k]).length))));
    bar.set(shown.length, !!(q || fTtj));
    clear(list, shown.length ? dataTable('people', [{ h: 'F.I.Sh.', t: true, v: g => g.name }, { h: 'Lavozimi', v: posLabel }, me.ttj ? null : { h: 'Joyi', v: g => (g.ttj ? ttjName(g.ttj) : 'Universitet'), s: g => g.ttj || 0 }, { h: 'Email', v: g => g.email, w: false },
      { h: 'Holat', v: g => { const x = stOf(g); return h('span', { class: 'pill pill-' + x[1] }, x[0]); }, s: g => stOf(g)[0] }], shown, draw, { menu })
      : h('div', { class: 'card' }, empty(q || fTtj ? 'Mos xodim topilmadi' : tab === 'active' ? 'Hali faol xodim yoʻq' : tab === 'waiting' ? 'Kutilayotgan kirish yoʻq' : 'Yopilgan kirish yoʻq', q || fTtj ? null : tab === 'active' ? 'Kirish berilgan va emailini tasdiqlagan xodim shu yerda chiqadi.' : null, tab === 'active' && !q && !fTtj ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => grantDlg(S, api) }, 'Yangi xodim') : null)));
  }
  const stop = api.watchGrants(l => { data = l; draw(); }, e => clear(list, failed(e)));
  return { el: h('div', { class: 'stack' }, pageHead(title, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => grantDlg(S, api) }, 'Yangi xodim')), bar.el, tabs, list), stop };
}

// Kirish ma’lumoti: rahbar nusxa olib, xodimga oʻzi yuboradi. Parolni xodim oʻzi qoʻyadi, bu yerda koʻrinmaydi.
function loginInfo(g) {
  const url = location.origin + location.pathname + location.search + '#/register';
  const text = `${g.name}, sizga TTJ boshqaruvi saytiga kirish ochildi (${[posLabel(g), g.ttj ? ttjName(+g.ttj) : ''].filter(Boolean).join(', ')}).\n1. Saytni oching: ${url}\n2. Email: ${g.email}\n3. Oʻzingiz parol oʻylab yozing va emailga kelgan havola bilan tasdiqlang.`;
  const m = modal({ title: 'Kirish ma’lumoti', body: h('div', { class: 'stack' }, h('dl', { class: 'kv' }, h('dt', null, 'Kimga'), h('dd', null, g.name), h('dt', null, 'Lavozim'), h('dd', null, posLabel(g)), h('dt', null, 'Email'), h('dd', null, g.email), h('dt', null, 'Parol'), h('dd', null, 'Xodim birinchi kirishda oʻzi qoʻyadi')),
    h('textarea', { class: 'input', rows: 6, readonly: true, 'aria-label': 'Yuboriladigan matn', value: text })),
    actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish'), h('button', { class: 'btn btn-primary', type: 'button', onclick: e => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Nusxa olindi')).catch(() => { m.el.querySelector('textarea').select(); toast('Matnni belgilab, nusxa oling.', 'bad'); }) }, 'Nusxa olish')] });
}

export function posLabel(g) {
  if (g.role === 'leader') return g.floor ? `${g.floor}-qavat sardori` : 'Koordinator';
  if (g.role === 'dean') return g.title || `${g.faculty} fakulteti dekani`;
  return g.title || T.roles[g.role] || g.role;
}

// Yangi xodim qoʻshish formasi (rolga qarab maydonlar)
function grantDlg(S, api) {
  const me = S.user, roles = grantRoles(me);
  const hasWorkers = roles.some(r => WORKER_ROLES.includes(r)), workersOnly = roles.every(r => WORKER_ROLES.includes(r));
  const opts = [...roles.filter(r => !WORKER_ROLES.includes(r)).map(r => [r, T.roles[r]]), ...(hasWorkers ? [['__worker', 'Ishchi (santexnik, farrosh, qorovul …)']] : [])];
  const pickTtj = !me.ttj; // universitet darajasidagilar TTJni tanlaydi
  const needTtj = r => TTJ_ROLES.includes(r) || r === '__worker';
  const err = h('div', { class: 'note note-red', role: 'alert', hidden: true });
  const extra = h('div', { class: 'stack' });
  const roleSel = h('select', { class: 'select', name: 'role' }, h('option', { value: '' }, 'Lavozimni tanlang'), opts.map(([v, t]) => h('option', { value: v }, t)));
  let titleSel = null, other = null, ttj = '', floorsBy = {};
  if (pickTtj) api.univOverview?.().then(l => { floorsBy = Object.fromEntries(l.map(x => [x.ttj, x.floors])); drawExtra(); }).catch(() => {});
  const curRole = () => (workersOnly ? '__worker' : opts.length === 1 ? opts[0][0] : roleSel.value);
  function drawExtra() {
    const r = curRole();
    const floors = pickTtj ? Array.from({ length: floorsBy[ttj] || 0 }, (_, i) => i + 1) : floorsOf(S.pub);
    clear(extra,
      pickTtj && needTtj(r) ? field('TTJ', h('select', { class: 'select', name: 'ttj', value: ttj, onchange: e => { ttj = e.target.value; drawExtra(); } },
        h('option', { value: '' }, 'TTJni tanlang'), TTJS.map(n => h('option', { value: n, selected: String(n) === String(ttj) || null }, ttjName(n))))) : null,
      r === 'dean' ? field('Fakultet', h('select', { class: 'select', name: 'faculty' }, h('option', { value: '' }, 'Fakultetni tanlang'), FACULTIES.map(f => h('option', { value: f }, f)))) : null,
      r === 'leader' ? field('Lavozim', h('select', { class: 'select', name: 'floor' }, h('option', { value: '' }, 'Lavozimni tanlang'), h('option', { value: '0' }, 'Koordinator (umumiy qavat sardori)'), floors.map(f => h('option', { value: f }, `${f}-qavat sardori`)))) : null);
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
    field('Ism-familiyasi', h('input', { class: 'input', name: 'name', maxlength: 60, autocomplete: 'off', placeholder: 'Familiya Ism Otasining ismi' })),
    field('Emaili', h('input', { class: 'input', name: 'email', type: 'email', inputmode: 'email', autocomplete: 'off', placeholder: 'xodim@gmail.com' })),
    extra,
    h('div', { class: 'row end' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Kirish berish')));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = formData(form);
    let role = curRole(), title = '';
    if (!role || (role === '__worker' && !titleSel.value) || (role === 'leader' && d.floor === '')) { err.hidden = false; return clear(err, icon('alert'), h('div', null, 'Lavozimni tanlang.')); }
    if (role === '__worker') {
      if (titleSel.value === '__other') { title = (other.value || '').trim(); role = 'tech'; if (title.length < 3) { err.hidden = false; return clear(err, icon('alert'), h('div', null, 'Lavozim nomini yozing.')); } }
      else { title = titleSel.value; role = titleSel.selectedOptions[0].dataset.role; }
    }
    try {
      await busy(form.querySelector('[type=submit]'), () => api.grantAccess({ name: d.name, email: d.email, role, ttj: d.ttj, faculty: d.faculty, floor: d.floor, title }));
      m.close();
      toast('Kirish berildi');
      loginInfo({ name: d.name.trim(), email: d.email.trim().toLowerCase(), role, title, ttj: +d.ttj || me.ttj || 0, faculty: d.faculty, floor: +d.floor || 0 });
    } catch (x) { err.hidden = false; clear(err, icon('alert'), h('div', null, errMsg(x))); }
  });
  const m = modal({ title: 'Yangi xodim', body: form });
}
