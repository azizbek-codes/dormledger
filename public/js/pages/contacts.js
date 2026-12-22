// Bogʻlanish: mas’ul xodimlar roʻyxati. Tarbiyachi «Sozlamalar → Bogʻlanish» da boshqaradi.
// Faqat talabalarga koʻrsatish uchun kiritilgan ma’lumot koʻrinadi. Qavat sardori faqat oʻz qavati talabalariga.
import { h, clear } from '../core/dom.js';
import { loading, empty, failed, setTitle, pageHead } from '../core/ui.js';
import { catOf } from '../data/model.js';
import { sosCard } from './home.js';

export default function contacts({ S, api }) {
  setTitle('Bogʻlanish');
  const u = S.user;
  const box = h('div', null, loading(4));
  const stop = api.watchDirectory(list => {
    const mine = list.filter(x => !x.floor || u.role !== 'student' || x.floor === u.floor);
    clear(box, mine.length ? h('div', { class: 'record-list' }, mine.map(x => person(x, u.role))) :
      empty('Aloqa roʻyxati hali kiritilmagan', 'Tarbiyachi mas’ullarni kiritganda shu yerda chiqadi.'));
  }, e => clear(box, failed(e)));
  const emergency = sosCard(S, { staff: false });
  const el = h('div', { class: 'stack' },
    pageHead('Bogʻlanish', u.role === 'admin' ? h('a', { class: 'btn btn-ghost', href: '#/settings?tab=contacts' }, 'Roʻyxatni tahrirlash') : null),
    h('div', { class: 'directory-layout' + (emergency ? ' has-emergency' : '') }, box, emergency));
  return { el, stop };
}

function person(x, role) {
  const tg = (x.telegram || '').replace(/^@|^https?:\/\/t\.me\//, '').trim();
  const cat = x.cat && catOf(x.cat) && !catOf(x.cat).deleted ? x.cat : '';
  return h('article', { class: 'contact-record' },
    h('div', { class: 'contact-name' }, x.photo ? h('img', { src: x.photo, alt: '' }) : null,
      h('div', null, h('h2', null, x.name), h('p', { class: 'small muted' }, [x.title, x.floor && !(x.title || '').includes(x.floor + '-qavat') ? x.floor + '-qavat' : ''].filter(Boolean).join(', ')))),
    h('div', null, x.duties ? h('p', { class: 'small' }, x.duties) : null,
      x.hours ? h('p', { class: 'small muted' }, 'Ish vaqti: ' + x.hours) : null),
    h('div', { class: 'row' },
      x.phone ? h('a', { class: 'btn btn-ghost btn-sm nowrap', href: 'tel:' + x.phone.replace(/[^\d+]/g, ''), 'aria-label': x.name + 'ga qoʻngʻiroq qilish, ' + x.phone }, x.phone) : null,
      tg ? h('a', { class: 'btn btn-ghost btn-sm', href: 'https://t.me/' + encodeURIComponent(tg), target: '_blank', rel: 'noopener' }, 'Telegram') : null,
      role === 'student' ? h('a', { class: 'btn btn-ghost btn-sm nowrap', href: '#/new' + (cat ? '?cat=' + encodeURIComponent(cat) : '') }, cat ? 'Yoʻnalish boʻyicha murojaat' : 'Umumiy murojaat') : null));
}
