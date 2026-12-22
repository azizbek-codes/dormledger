// «Barcha boʻlimlar» (#/more): ochiladigan hamma sahifalar bitta roʻyxatda. Tuzilma core/nav.js da.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { empty, setTitle, pageHead } from '../core/ui.js';
import { menuGroups } from '../core/nav.js';
import { normQ } from '../data/model.js';
export { menuGroups };

export default function more({ S }) {
  setTitle('Barcha boʻlimlar');
  const groups = menuGroups(S.user), results = h('div', { class: 'index' });
  const search = h('input', { type: 'search', class: 'input', placeholder: 'Boʻlim nomi', 'aria-label': 'Boʻlimni qidirish', oninput: draw });
  function draw() {
    const q = normQ(search.value);
    const list = groups.map(([name, items]) => [name, items.filter(([, , label]) => normQ(label + ' ' + name).includes(q))]).filter(([, l]) => l.length);
    clear(results, list.length ? list.map(([name, l]) => h('section', { class: 'index-group' }, h('h2', null, name), h('div', { class: 'tiles' }, l.map(([url, ic, label]) => h('a', { class: 'tile', href: '#' + url }, icon(ic), h('span', null, label)))))) : empty('Mos boʻlim topilmadi'));
  }
  draw();
  return h('div', { class: 'stack' }, pageHead('Barcha boʻlimlar', h('label', { class: 'search' }, icon('search'), search)), results);
}
