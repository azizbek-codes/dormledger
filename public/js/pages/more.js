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
    clear(results, list.length ? list.map(([name, l]) => h('section', { class: 'index-group' }, l.length > 1 || l[0][2] !== name ? h('h2', null, name) : null, l.map(([url, , label]) => h('a', { href: '#' + url }, label, icon('right'))))) : empty('Mos boʻlim topilmadi'));
  }
  draw();
  return h('div', { class: 'stack' }, pageHead('Barcha boʻlimlar', h('label', { class: 'search' }, icon('search'), search)), results);
}
