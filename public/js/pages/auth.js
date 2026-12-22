// Kirish, roʻyxatdan oʻtish, parolni tiklash va «tasdiq kutilmoqda» ekrani.
import { h, formData } from '../core/dom.js';
import { BUILDING_PHOTO as PHOTO, VERSION } from '../config.js';
import { icon } from '../core/icons.js';
import { errMsg, note, toast, busy, field, modal } from '../core/ui.js';
import { api } from '../data/api.js';
import { roleLabel } from '../data/model.js';
import { go } from '../core/router.js';
import { logo } from './shell.js';
import T from '../i18n/uz.js';

const uni = S => S.pub?.university || 'Toshkent davlat iqtisodiyot universiteti';
const side = S => { const name = h('div', { class: 'auth-side-t' }, h('span', { class: 'brand-mark' }, logo()), h('b', null, 'Talabalar turar joylari'), h('span', null, uni(S)));
  return h('aside', { class: 'auth-side' + (PHOTO.big ? '' : ' no-photo') }, PHOTO.big ? h('picture', null, h('source', { media: '(max-width: 899px)', srcset: PHOTO.small || PHOTO.big }), h('img', { class: 'auth-photo', src: PHOTO.big, alt: 'TTJ binosi' })) : null, name); };
// Pastda: aloqa (sozlamada kiritilgan boʻlsa), versiya, yangilangan sana
const foot = S => h('footer', { class: 'auth-foot' }, (S.pub?.contacts || []).filter(c => c.phone).slice(0, 1).map(c => h('span', null, `${c.title}: `, h('a', { class: 'nowrap', href: 'tel:' + c.phone.replace(/[^\d+]/g, '') }, c.phone))), h('span', null, `Versiya ${VERSION.n}, yangilangan: ${VERSION.date}`));
export const frame = (S, title, sub, body, after) => h('div', { class: 'auth' }, side(S),
  h('main', { class: 'auth-main' }, h('div', { class: 'auth-box' },
    h('a', { class: 'auth-brand', href: '#/login' }, h('span', { class: 'brand-mark' }, logo()), h('span', { class: 'brand-txt' }, h('b', null, 'TTJ boshqaruvi'), h('small', null, uni(S)))),
    h('div', { class: 'auth-card' }, h('h1', null, title), sub && h('p', { class: 'muted auth-sub' }, sub), body),
    emergencyMini(S), after, foot(S))));
// Parol maydoni: «Koʻrsatish» tugmasi bilan
function passField(label, attrs, hint) {
  const i = h('input', { class: 'input', type: 'password', required: true, ...attrs });
  const b = h('button', { class: 'pass-eye', type: 'button', 'aria-pressed': 'false', onclick: () => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Yashirish' : 'Koʻrsatish'; b.setAttribute('aria-pressed', String(on)); i.focus(); } }, 'Koʻrsatish');
  i.id = 'p_' + attrs.name; return h('div', { class: 'field' }, h('label', { for: i.id }, label), h('div', { class: 'pass' }, i, b), hint ? h('div', { class: 'hint' }, hint) : null);
}
// «Kira olmayapsizmi?»: talabada eng koʻp uchraydigan ikki sabab va kimga murojaat qilish
function cantEnter(S) {
  const ct = (S.pub?.contacts || []).filter(c => c.phone);
  modal({ title: 'Kira olmayapsizmi?', body: h('div', { class: 'stack' },
    h('p', null, h('b', null, 'Parol esdan chiqqan boʻlsa. '), 'Login va parol HEMIS tizimidagi bilan bir xil, uni HEMIS sahifasida tiklang.'),
    h('p', null, h('b', null, '«Roʻyxatda yoʻqsiz» deb chiqsa. '), 'TTJga yoʻllanmangiz hali kiritilmagan. TTJ tarbiyachisiga murojaat qiling.'),
    ct.length ? h('ul', { class: 'plain' }, ct.map(c => h('li', { class: 'row between' }, h('span', null, `${c.title}${c.name ? `: ${c.name}` : ''}`), h('a', { href: 'tel:' + c.phone.replace(/[^\d+]/g, '') }, c.phone)))) : null) });
}

function emergencyMini(S) {
  const list = S.pub?.emergency || [];
  if (!list.length) return null;
  return h('div', { class: 'auth-sos' }, icon('phone'), h('span', null, 'Favqulodda holatda qoʻngʻiroq qiling: '),
    list.map((x, i) => [i ? ', ' : '', h('a', { href: 'tel:' + x.phone }, `${x.phone}`), ` ${x.name.toLowerCase()}`]));
}

const errBox = () => h('div', { class: 'note note-red', role: 'alert', hidden: true });
const showErr = (box, e) => { box.hidden = false; box.replaceChildren(icon('alert'), h('div', null, typeof e === 'string' ? e : errMsg(e))); };

export function authPage(path, S) {
  if (path === '/register') return register(S);
  if (path === '/forgot') return forgot(S);
  return login(S);
}

// Kirish: talaba — HEMIS login va paroli; xodim — email va oʻzi qoʻygan parol.
function login(S) {
  let mode = sessionStorage.getItem('sd_login_mode') || 'student';
  const box = h('div'), DEMO = api.mode === 'demo';
  const seg = h('div', { class: 'seg', role: 'tablist' });
  const draw = () => {
    sessionStorage.setItem('sd_login_mode', mode);
    seg.replaceChildren(
      h('button', { type: 'button', class: mode === 'student' ? 'on' : null, onclick: () => { mode = 'student'; draw(); } }, 'Talaba (HEMIS)'),
      h('button', { type: 'button', class: mode === 'staff' ? 'on' : null, onclick: () => { mode = 'staff'; draw(); } }, 'Xodim'));
    const f = mode === 'student' ? studentForm(S) : staffForm();
    // Demoda birinchi va eng oson yoʻl — namuna hisobni tanlash; login va parol shakli alohida ochiladi
    box.replaceChildren(...(DEMO ? [mode === 'student' ? demoHemis(f) : demoAccounts(f), h('details', { class: 'demo-form' }, h('summary', null, 'Kirish shaklini sinash'), h('p', { class: 'small muted' }, 'Namuna parol: demo1234'), f)] : [f]));
  };
  draw();
  return frame(S, 'Kirish', null, h('div', { class: 'form' }, DEMO ? note('warn', 'alert', h('b', null, 'Namuna hisobni tanlang. '), 'Haqiqiy HEMIS parolingizni kiritmang.') : null, seg, box));
}

function studentForm(S) {
  const err = errBox();
  const form = h('form', { class: 'form', novalidate: true }, err,
    field('HEMIS login', h('input', { class: 'input', name: 'login', autocomplete: 'username', inputmode: 'numeric', required: true, placeholder: 'Masalan: 310000001' })),
    passField('HEMIS parol', { name: 'pass', autocomplete: 'current-password' }),
    h('button', { class: 'btn btn-primary btn-block btn-lg', type: 'submit' }, 'HEMIS orqali kirish'),
    h('div', { class: 'auth-links' }, h('button', { class: 'btn-link', type: 'button', onclick: () => cantEnter(S) }, 'Kira olmayapsizmi?')));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = formData(form);
    if (!d.login || !d.pass) return showErr(err, 'HEMIS login va parolni kiriting.');
    try { await busy(form.querySelector('[type=submit]'), () => api.hemisSignIn(d.login, d.pass)); }
    catch (x) { showErr(err, x); }
  });
  return form;
}

function staffForm() {
  const err = errBox();
  const form = h('form', { class: 'form', novalidate: true }, err,
    field('Email', h('input', { class: 'input', name: 'email', type: 'email', autocomplete: 'username', required: true, inputmode: 'email' })),
    passField('Parol', { name: 'pass', autocomplete: 'current-password' }),
    h('button', { class: 'btn btn-primary btn-block btn-lg', type: 'submit' }, 'Kirish'),
    h('div', { class: 'row auth-links' }, h('a', { href: '#/forgot' }, 'Parolni unutdingizmi?'), h('span', { class: 'spacer' }),
      h('a', { href: '#/register' }, 'Birinchi marta kiryapman')));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = formData(form);
    if (!d.email || !d.pass) return showErr(err, 'Email va parolni kiriting.');
    try { await busy(form.querySelector('[type=submit]'), () => api.signIn(d.email, d.pass)); }
    catch (x) { showErr(err, x); }
  });
  return form;
}

// Namuna hisoblar formadan tashqarida: haqiqiy kirish formasi oʻzgarmaydi
const demoBox = items => h('div', { class: 'demo-acc', role: 'group', 'aria-label': 'Namuna hisoblar' }, h('div', { class: 'demo-acc-list' }, items.map(([t, f]) => h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: f }, t))));
const demoHemis = form => demoBox([...api.demoHemis().map(x => [x.login, `${x.name}, ${x.ttj}-TTJ`]), ['399900001', 'Yoʻllanmasiz talaba (kira olmaydi)']].map(([l, t]) => [t, () => { form.login.value = l; form.pass.value = 'demo1234'; form.requestSubmit(); }]));
const demoAccounts = form => demoBox([['Superadmin', 'superadmin'], ['Admin', 'admin'], ['Prorektor', 'prorektor'], ['Mas’ul shaxs', 'masul'], ['Dekan', 'dekan.it'], ['Tarbiyachi (1-TTJ)', 'tarbiyachi1'], ['Binobon (1-TTJ)', 'binobon1'], ['Koordinator', 'koordinator1'], ['Qavat sardori', 'sardor1.3'], ['Santexnik', 'santexnik1'], ['Farrosh', 'farrosh1']]
  .map(([t, m]) => [t, () => { form.email.value = m + '@demo.uz'; form.pass.value = 'demo1234'; form.requestSubmit(); }]));

// Xodim birinchi marta: rahbari kiritgan email va oʻzi oʻylagan parol. Keyin email tasdiqlanadi.
function register(S) {
  const err = errBox();
  const form = h('form', { class: 'form', novalidate: true }, err,
    null,
    field('Email', h('input', { class: 'input', name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true })),
    passField('Parol', { name: 'pass', autocomplete: 'new-password', minlength: 8 }, 'Kamida 8 belgi'),
    passField('Parolni takrorlang', { name: 'pass2', autocomplete: 'new-password', minlength: 8 }),
    h('button', { class: 'btn btn-primary btn-block btn-lg', type: 'submit' }, 'Davom etish'),
    h('p', { class: 'small muted' }, 'Hisobingiz bormi? ', h('a', { href: '#/login' }, 'Kirish')));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = formData(form);
    if (!/^\S+@\S+\.\S+$/.test(d.email)) return showErr(err, T.errors['auth/invalid-email']);
    if (d.pass.length < 8) return showErr(err, T.errors['auth/weak-password']);
    if (d.pass !== d.pass2) return showErr(err, 'Parollar bir xil emas.');
    try { await busy(form.querySelector('[type=submit]'), () => api.register({ email: d.email.trim(), pass: d.pass })); }
    catch (x) { showErr(err, x); }
  });
  return frame(S, 'Birinchi kirish', 'Xodimlar uchun. Talabalar HEMIS orqali kiradi.', form);
}

function forgot(S) {
  const err = errBox();
  const form = h('form', { class: 'form', novalidate: true }, err,
    field('Email', h('input', { class: 'input', name: 'email', type: 'email', inputmode: 'email', autocomplete: 'email', required: true })),
    h('button', { class: 'btn btn-primary btn-block btn-lg', type: 'submit' }, 'Havola yuborish'),
    h('a', { href: '#/login', class: 'small' }, 'Kirish sahifasiga qaytish'));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const { email } = formData(form);
    if (!/^\S+@\S+\.\S+$/.test(email)) return showErr(err, T.errors['auth/invalid-email']);
    try {
      await busy(form.querySelector('[type=submit]'), () => api.resetPassword(email));
      form.replaceChildren(note('ok', 'checkCircle', 'Agar bu email bilan hisob boʻlsa, parolni tiklash havolasi yuborildi. Pochtani va «Spam» papkasini tekshiring.'),
        h('a', { href: '#/login', class: 'btn btn-ghost btn-block' }, 'Kirish sahifasiga qaytish'));
    } catch (x) { showErr(err, x); }
  });
  return frame(S, 'Parolni tiklash', 'Emailingizni yozing, yangi parol qoʻyish havolasini yuboramiz.', form);
}

export function waitScreen(S) {
  const u = S.user;
  const out = h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: () => api.signOut() }, icon('logout'), 'Chiqish');
  if (u.noProfile) return frame(S, 'Profil topilmadi', null,
    [note('warn', 'alert', 'Hisob yaratilgan, lekin profil saqlanmagan. Chiqib, qayta roʻyxatdan oʻting yoki tarbiyachiga yozing.'), h('div', { class: 'mt' }), out]);
  if (u.status === 'blocked') return frame(S, 'Kirish yopilgan', null,
    [note('red', 'ban', 'Sizga kirish bergan rahbaringiz kirishni yopgan. Sababini bilish uchun unga murojaat qiling.'), h('div', { class: 'mt' }), out]);
  if (u.status === 'unverified') {
    const again = h('button', { class: 'btn btn-ghost btn-block', type: 'button' }, 'Xatni qayta yuborish');
    again.onclick = async () => { await busy(again, () => api.resendVerify()); toast('Xat qayta yuborildi'); };
    return frame(S, 'Emailingizni tasdiqlang', null, h('div', { class: 'stack' },
      null,
      h('dl', { class: 'kv' }, h('dt', null, 'Ism'), h('dd', null, u.name), h('dt', null, 'Lavozim'), h('dd', null, roleLabel(u)), u.ttj ? [h('dt', null, 'TTJ'), h('dd', null, `${u.ttj}-TTJ`)] : null),
      h('p', { class: 'small muted' }, 'Xat kelmasa, «Spam» papkasini tekshiring.'),
      api.mode === 'demo' ? h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => api.verifyEmail() }, 'Demo: xatdagi havolani bosish') : null,
      again, out));
  }
  return frame(S, 'Tasdiq kutilmoqda', null,
    h('div', { class: 'stack' },
      null,
      h('dl', { class: 'kv' }, h('dt', null, 'Ism'), h('dd', null, u.name), h('dt', null, 'Rol'), h('dd', null, roleLabel(u)),
        u.room && [h('dt', null, 'Xona'), h('dd', null, `${u.room}-xona, ${u.floor}-qavat`)]),
      h('p', { class: 'small muted' }, 'Xonani notoʻgʻri tanlagan boʻlsangiz, sardor yoki tarbiyachiga ayting: tarbiyachi xonangizni toʻgʻrilab qoʻyadi.'),
      out));
}

export { go };
