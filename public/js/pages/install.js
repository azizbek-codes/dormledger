// Ilovani oʻrnatish yoʻriqnomasi (PWA).
import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { setTitle, note, toast, pageHead } from '../core/ui.js';

export function platform() {
  const ua = navigator.userAgent, p = navigator.platform || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (p === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua), mac = !ios && /Mac/.test(p), win = /Win/.test(p);
  const browser = /EdgA?\//.test(ua) ? 'edge' : /CriOS|Chrome\//.test(ua) ? 'chrome' : /FxiOS|Firefox\//.test(ua) ? 'firefox' : /Safari\//.test(ua) ? 'safari' : 'other';
  return { ios, android, mac, win, browser, standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true };
}
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; dispatchEvent(new Event('sd:installable')); });
export async function promptInstall() { if (!deferred) return false; deferred.prompt(); const r = await deferred.userChoice.catch(() => ({})); deferred = null; return r.outcome === 'accepted'; }

export default function install() {
  setTitle('Ilovani oʻrnatish');
  const P = platform();
  const step = (...x) => h('li', null, ...x);
  const guide = (title, steps, on) => h('section', { class: 'card card-b stack' + (on ? ' hl' : '') }, h('h3', null, title, on ? h('span', { class: 'tag' }, 'Sizning qurilmangiz') : null), h('ol', null, steps));
  const btn = h('button', { class: 'btn btn-primary btn-lg', type: 'button', hidden: !deferred, onclick: async () => { if (await promptInstall()) toast('Ilova oʻrnatildi'); } }, icon('download'), 'Ilovani oʻrnatish');
  addEventListener('sd:installable', () => { btn.hidden = false; });
  return h('div', { class: 'narrow stack' }, pageHead('Ilovani oʻrnatish'),
    P.standalone ? note('ok', 'checkCircle', 'Siz allaqachon ilova rejimida foydalanyapsiz.') : btn,
    guide('iPhone / iPad (Safari)', [step('Saytni ', h('b', null, 'Safari'), ' da oching (boshqa brauzerda emas, iOS 16.4 dan keyin Chrome ham boʻladi).'), step('Pastdagi ', h('b', null, 'Ulashish'), ' tugmasini bosing.'), step(h('b', null, '«Bosh ekranga qoʻshish»'), ' ni tanlang.'), step(h('b', null, 'Qoʻshish'), ' ni bosing.')], P.ios),
    guide('Android (Chrome)', [step('Saytni ', h('b', null, 'Chrome'), ' da oching.'), step('Yuqoridagi ', h('b', null, '⋮'), ' menyuni bosing.'), step(h('b', null, '«Ilovani oʻrnatish»'), ' yoki «Bosh ekranga qoʻshish» ni tanlang.')], P.android),
    guide('MacBook (Safari yoki Chrome)', [step('Safari: ', h('b', null, 'Fayl → Dok-ga qoʻshish'), '. Chrome: manzil qatoridagi oʻrnatish belgisi yoki ', h('b', null, '⋮ → Smart Dormitory ni oʻrnatish'), '.')], P.mac),
    guide('Windows / noutbuk (Chrome yoki Edge)', [step('Manzil qatorining oʻng tomonidagi ', h('b', null, 'oʻrnatish'), ' belgisini bosing yoki ', h('b', null, '⋮ → Ilovalar → Bu saytni ilova sifatida oʻrnatish'), '.')], P.win),
    note('warn', 'info', h('div', null, h('b', null, 'Bilib qoʻying: '), 'Firefox kompyuterda saytni ilova qilib oʻrnatmaydi. iPhone’da bildirishnomalar faqat ilova ochiq paytda keladi. Internet yoʻq paytda oldin ochilgan sahifalar va davomat qoralamasi ishlaydi, yangi ma’lumot internet qaytgach yuklanadi.')));
}
