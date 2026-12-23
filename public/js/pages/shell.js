// Sahifa qobigʻi: tepa panel, rol boʻyicha menyu, demo paneli, telefon uchun pastki menyu.
import { langBtn } from '../core/lang.js';
import { h, clear, initials } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { api } from '../data/api.js';
import { roleLabel, isUniv, TTJS, ttjName } from '../data/model.js';
import T from '../i18n/uz.js';
import { unreadCount } from './misc.js';
import { mailDlg } from './auth.js';
import { sections, locate, allowed } from '../core/nav.js';
import { modal, field, menuBtn, confirmDlg } from '../core/ui.js';

let bell;
// Telefon pastki menyusi: eng koʻp ochiladigan uchta boʻlim
const quickPaths = {
  student: ['/', '/requests', '/attendance'], admin: ['/', '/requests', '/attendance'], leader: ['/', '/attendance', '/requests'], binobon: ['/', '/requests', '/inventory'],
  super: ['/', '/ttjs', '/chain'], uadmin: ['/', '/ttjs', '/chain'], curator: ['/', '/chain', '/people'], prorector: ['/', '/chain', '/tasks'],
  dean: ['/'], guard: ['/', '/requests'], tech: ['/'], cleaner: ['/', '/clean'], ombud: ['/'],
};

export function shell(root, S, path) {
  const user = S.user, list = sections(user), at = locate(path, user);
  const link = s => h('a', { href: '#' + s.tabs[0][0], class: 'menu-link', title: s.name, 'aria-current': at.section?.name === s.name ? 'page' : null }, icon(s.icon), h('span', null, s.name));
  const navigation = () => h('nav', { class: 'side-nav', 'aria-label': 'Asosiy menyu' }, list.map(link));
  const allLink = () => h('a', { href: '#/more', class: 'menu-link menu-all', title: 'Barcha boʻlimlar', 'aria-current': path === '/more' ? 'page' : null }, icon('grid'), h('span', null, 'Barcha boʻlimlar'));
  const place = isUniv(user) ? (S.pub?.university || 'Toshkent davlat iqtisodiyot universiteti') : (S.pub?.dormName || T.app.sub);
  const brand = () => h('a', { class: 'side-brand', href: '#/' }, logo(), h('span', null, h('b', null, T.app.name), h('small', null, 'TDIU')));
  const side = h('aside', { id: 'side', class: 'side' }, brand(), navigation(), allLink());
  const drawer = h('dialog', { class: 'menu-drawer', 'aria-label': 'Menyu', onclick: e => { if (e.target === drawer || e.target.closest('a[href]')) drawer.close(); } },
    h('div', { class: 'drawer-h' }, brand(), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Menyuni yopish', onclick: () => drawer.close() }, icon('x'))), navigation(), allLink());

  // 1280 px dan keng: toʻliq menyu. 1040–1279: faqat belgilar (jadvallar sigʻishi uchun), nomlari bilan tugma orqali ochiladi
  const isWide = () => matchMedia('(min-width: 1280px)').matches;
  document.body.classList.toggle('side-min', localStorage.getItem('sd_side_min') === '1');
  const toggle = h('button', { class: 'icon-btn menu-toggle', type: 'button', 'aria-label': 'Menyu', onclick: () => {
    if (!isWide()) { drawer.showModal(); syncToggle(); return; }
    const minimized = document.body.classList.toggle('side-min');
    localStorage.setItem('sd_side_min', minimized ? '1' : '0');
    syncToggle();
  } }, icon('list'));
  function syncToggle() {
    const open = isWide() ? !document.body.classList.contains('side-min') : drawer.open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? 'Menyuni yigʻish' : 'Menyuni ochish';
  }
  syncToggle();
  const viewport = matchMedia('(min-width: 1280px)');
  const resize = () => { if (viewport.matches && drawer.open) drawer.close(); syncToggle(); };
  viewport.addEventListener('change', resize);
  drawer.addEventListener('close', syncToggle);
  const main = h('main', { id: 'main', class: 'wrap page', tabindex: -1 });
  bell = h('a', { class: 'icon-btn', href: '#/notifications', title: 'Bildirishnomalar', 'aria-label': 'Bildirishnomalar' }, icon('bell'));
  const search = allowed('/search', user);
  const top = h('header', { class: 'top' }, h('div', { class: 'wrap top-row' }, toggle, h('span', { class: 'top-place' }, place),
    h('div', { class: 'top-actions' }, langBtn(),
      search ? h('a', { class: 'top-search', href: '#/search', 'aria-label': 'Qidiruv', 'aria-keyshortcuts': '/' }, icon('search'), h('span', null, 'Qidirish'), h('kbd', { 'aria-hidden': 'true' }, '/')) : null, bell,
      menuBtn([h('span', { class: 'avatar' }, initials(user.name)), h('span', { class: 'user-t' }, h('b', null, user.name), h('small', null, roleLabel(user)))],
        [['Profil', '#/profile'], ['Qoʻllanma', '#/help'], ['Ilovani oʻrnatish', '#/install'], ['Chiqish', () => api.signOut()]], { label: 'Profil menyusi', cls: 'user-chip', head: h('div', { class: 'menu-pop-h' }, h('b', null, user.name), h('small', null, roleLabel(user))) }))));
  // Yoʻl: Bosh sahifa › boʻlim › sahifa. Ichki sahifa nomini setTitle toʻldiradi.
  const crumbs = path === '/' ? null : h('nav', { class: 'wrap crumbs' + (at.exact ? ' crumbs-same' : ''), 'aria-label': 'Sahifa joylashuvi' }, h('a', { href: '#/' }, 'Bosh sahifa'),
    at.section && at.section.tabs[0][0] !== '/' ? (!at.exact || (at.section.tabs.length > 1 && at.tab[1] !== at.section.name) ? [icon('right'), h('a', { href: '#' + at.section.tabs[0][0] }, at.section.name)] : null) : null,
    icon('right'), h('span', { class: 'crumb-cur', 'aria-current': 'page' }, at.exact ? (at.section.tabs.length > 1 ? at.tab[1] : at.section.name) : at.extra?.[2] || ''));
  const bar = (cls, ...kids) => h('div', { class: 'strip ' + cls }, h('div', { class: 'wrap' }, kids));
  clear(root, h('a', { class: 'skip-main', href: '#main', onclick: e => { e.preventDefault(); main.focus(); } }, 'Asosiy qismga oʻtish'),
    api.mode === 'demo' ? bar('strip-demo', h('span', null, h('b', null, 'Demo:'), api.demoIsEmpty() ? ' boʻsh holat ' : ' namuna ma’lumotlar', api.demoIsEmpty() ? h('button', { class: 'demo-back', type: 'button', onclick: () => emptyMode(false) }, 'Namunaga qaytish') : null), h('button', { class: 'demo-switch', type: 'button', onclick: demoSettings }, h('span', null, `${roleLabel(user)}${user.ttj && !roleLabel(user).includes(ttjName(user.ttj)) ? `, ${ttjName(user.ttj)}` : ''}`), h('u', null, 'Rolni almashtirish'))) : null,
    side, drawer,
    h('div', { class: 'main-col' }, top,
      S.sys?.mode && S.sys.mode !== 'normal' ? bar('strip-red', h('b', null, { maintenance: 'Texnik xizmat rejimi', shutdown: 'Favqulodda toʻxtatish', closed: 'Platforma yopilgan' }[S.sys.mode]), h('a', { href: '#/settings?tab=danger' }, 'Tizimni boshqarish')) : null,
      user.superAs ? bar('strip-as', h('span', null, `${T.roles[user.actAs]}, ${place} ichida`), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => api.leaveTtj().then(() => { location.hash = '#/'; }) }, 'TTJdan chiqish')) : null,
      user.onDuty ? bar('strip-as', h('span', null, `${roleLabel({ role: 'leader', floor: user.floor })} vazifasi`), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { location.hash = '#/'; api.useDuty(false); } }, 'Talaba sahifamga qaytish'))
        : user.duty ? bar('strip-as', h('span', null, `Vazifangiz: ${roleLabel({ role: 'leader', floor: user.duty.floor }).toLowerCase()}`), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { location.hash = '#/'; api.useDuty(true); } }, 'Vazifaga oʻtish')) : null,
      crumbs, main,
      h('nav', { class: 'tabbar', 'aria-label': 'Tezkor menyu' },
        (quickPaths[user.role] || ['/']).map(p => list.find(s => s.tabs.some(([x]) => x === p))).filter(Boolean).map(s => h('a', { href: '#' + s.tabs[0][0], 'aria-current': at.section?.name === s.name ? 'page' : null }, icon(s.icon), s.name)),
        h('button', { type: 'button', onclick: () => { drawer.showModal(); } }, icon('list'), 'Menyu'))));
  mountShell(S);
  return { main, stop: () => { viewport.removeEventListener('change', resize); if (drawer.open) drawer.close(); } };
}

export function mountShell(S) {
  if (!bell) return;
  bell.querySelector('.dot')?.remove();
  const n = unreadCount(S.notifs);
  if (n) bell.append(h('span', { class: 'dot' }, n > 9 ? '9+' : n));
}

function emptyMode(on) { api.demoEmpty(on); location.hash = '#/'; location.reload(); }
function demoSettings() {
  const roles = roleSel(api.demoUsers());
  const clock = clockSel();
  const reset = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => {
    if (await confirmDlg({ title: 'Namuna ma’lumotlar tiklansinmi?', text: 'Shu brauzerda kiritilgan sinov yozuvlari oʻchadi.', ok: 'Tiklash', danger: true })) { dialog.close(); api.demoReset(); location.hash = '#/'; }
  } }, 'Namuna ma’lumotlarni tiklash');
  // Bosh holat: namuna yozuvlari yashiriladi, oʻchirilmaydi. Tarmoq: server javob bermagan holat koʻrinishi
  const empty = h('input', { type: 'checkbox', checked: api.demoIsEmpty(), onchange: e => emptyMode(e.target.checked) });
  const net = h('input', { type: 'checkbox', checked: !api.demoNetOk(), onchange: e => { api.demoNet(!e.target.checked); dialog.close(); } });
  const dialog = modal({ title: 'Rolni almashtirish', body: h('div', { class: 'form' },
    roles, field('Davomatni tekshirish vaqti', clock),
    h('label', { class: 'check' }, empty, h('span', null, 'Boʻsh holatni koʻrish', h('span', { class: 'small muted' }, '. Namuna yashiriladi, oʻchmaydi'))),
    h('label', { class: 'check' }, net, 'Server javob bermayotgan holatni koʻrish'), h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { dialog.close(); mailDlg(); } }, 'Namuna pochta'), reset)),
    actions: [h('button', { class: 'btn btn-primary', type: 'button', onclick: () => dialog.close() }, 'Yopish')] });
  roles.addEventListener('change', e => { if (e.target.id === 'demo-role') dialog.close(); });
}

// Rol almashtirgich: universitet va har bir TTJ alohida guruhda
function roleSel(list) {
  const opt = x => h('option', { value: x.key }, `${roleLabel(x)} — ${x.name}${x.room ? ` (${x.room})` : ''}`);
  const s = h('select', { id: 'demo-role', class: 'select', onchange: e => { location.hash = '#/'; api.demoAs(e.target.value); } },
    h('optgroup', { label: 'Universitet' }, list.filter(x => x.st === 'u').map(opt)),
    TTJS.map(n => h('optgroup', { label: ttjName(n) }, list.filter(x => x.st === String(n)).map(opt))));
  s.value = api.demoKey();
  // Qidiruv: ism yoki rol yozib tanlash
  const opts = [...s.querySelectorAll('option')], dl = h('datalist', { id: 'demo-users' }, opts.map(o => h('option', { value: o.textContent })));
  const q = h('input', { class: 'input', type: 'search', list: 'demo-users', placeholder: 'Rol yoki ism…', 'aria-label': 'Rolni qidirish', onchange: e => { const o = opts.find(x => x.textContent === e.target.value); if (o) { s.value = o.value; s.dispatchEvent(new Event('change')); } } });
  return h('div', { class: 'form' }, field('Ism yoki rolni qidirish', q), dl, field('Rol', s));
}

// Demo soati: davomat vaqt cheklovlarini sinash uchun (faqat demoda; haqiqiy saytda server vaqti).
function clockSel() {
  const opts = [['', 'Soat: hozir'], [1290, '21:30'], [1330, '22:10'], [1345, '22:25'], [1360, '22:40'], [1383, '23:03'], [1390, '23:10'], [1440 + 30, '00:30'], [1440 + 70, '01:10'], [1440 + 600, 'ertasi 10:00']];
  const cur = api.demoClockNow();
  const s = h('select', { class: 'select', 'aria-label': 'Demo soati', title: 'Demo soati (davomat sinovi uchun)', onchange: e => api.demoClock(e.target.value === '' ? null : +e.target.value) },
    opts.map(([v, t]) => h('option', { value: v }, t)));
  if (cur != null) { const m = cur < 720 ? cur + 1440 : cur; const best = opts.filter(o => o[0] !== '').reduce((a, o) => Math.abs(o[0] - m) < Math.abs(a[0] - m) ? o : a); s.value = String(best[0]); }
  return s;
}

// Universitet logotipi (TDIU). Rasm yuklanmasa — eski uy belgisi.
export function logo() {
  return h('img', { class: 'logo-img', src: 'img/tsue-logo.png', alt: 'TDIU', width: 34, height: 34, onerror: e => e.target.replaceWith(h('span', { class: 'logo-fb' }, 'TDIU')) });
}
