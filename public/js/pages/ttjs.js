// «TTJlar»: admin va superadmin TTJni saytdan yaratadi, nomlaydi, faoliyatsiz qiladi. Qavat va xona soni erkin.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { empty, toast, busy, field, setTitle, modal, pageHead, confirmDlg } from '../core/ui.js';
import { inp, sel, pill } from './kit.js';

// Qavatlar rejasi: «andoza» (N qavat × M xona × sigʻim) yoki «har qavat alohida» (7, 15, 9)
export function planEditor({ floors = 4, perFloor = 16, cap = 4, startFloor = 1 } = {}) {
  let mode = 'same';
  const fN = inp({ type: 'number', min: 1, max: 200, value: floors }), rN = inp({ type: 'number', min: 1, max: 999, value: perFloor }), cN = inp({ type: 'number', min: 1, max: 30, value: cap });
  const list = inp({ placeholder: 'Masalan: 7, 15, 9', value: '' }), sum = h('div', { class: 'small plan-sum' });
  const modeSel = sel([['same', 'Barcha qavatlarda bir xil'], ['each', 'Har qavatga alohida son']], 'same', { onchange: e => { mode = e.target.value; draw(); } });
  const box = h('div', { class: 'stack' });
  const plan = () => {
    const c = cN.valueAsNumber;
    if (!Number.isInteger(c) || c < 1 || c > 30) return [];
    if (mode === 'same') {
      const n = fN.valueAsNumber, m = rN.valueAsNumber;
      if (!Number.isInteger(n) || n < 1 || n > 200 || !Number.isInteger(m) || m < 1 || m > 999) return [];
      return Array.from({ length: n }, (_, i) => ({ floor: startFloor + i, rooms: m, cap: c }));
    }
    const nums = list.value.trim().split(/[,;\s]+/).map(Number);
    if (nums.length > 200 || nums.some(n => !Number.isInteger(n) || n < 1 || n > 999)) return [];
    return nums.map((rooms, i) => ({ floor: startFloor + i, rooms, cap: c }));
  };
  function updateSum() {
    const p = plan(), count = p.reduce((s, x) => s + x.rooms, 0);
    sum.textContent = p.length ? p.length + ' qavat, ' + count + ' xona, ' + count * p[0].cap + ' oʻrin' : 'Qavat, xona va sigʻim uchun toʻgʻri sonlarni kiriting.';
  }
  function draw() {
    clear(box, field('Qavat rejasi', modeSel),
      mode === 'same' ? h('div', { class: 'form-3' }, field('Qavatlar soni', fN), field('Har qavatdagi xonalar', rN), field('Bir xonadagi oʻrinlar', cN))
        : h('div', { class: 'stack' }, field('Qavatlar boʻyicha xonalar soni', list, startFloor + '-qavatdan boshlab vergul bilan yozing. Masalan, 7, 15, 9.'), field('Bir xonadagi oʻrinlar', cN)), sum);
    updateSum();
  }
  for (const x of [fN, rN, cN, list]) x.oninput = updateSum;
  draw();
  return { el: box, plan };
}

export default function ttjs({ S, api }) {
  setTitle('Talabalar turar joylari');
  const body = h('div', { class: 'stack' });
  function draw() {
    const list = api.ttjList(), on = list.filter(t => t.active !== false), sum = k => on.reduce((s, t) => s + t[k], 0);
    clear(body, list.length ? h('section', { class: 'card' }, h('div', { class: 'tbl-wrap', tabindex: 0 }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ['TTJ', 'Holat', 'Qavat', 'Xona', 'Oʻrin', 'Yashovchi', 'Tarbiyachi', ''].map(x => h('th', { scope: 'col' }, x)))),
      h('tbody', null, list.map(t => h('tr', { class: t.active === false ? 'off' : null }, h('td', null, h('a', { class: 'record-link', href: '#/ttj/' + t.n }, t.name)),
        h('td', null, t.active === false ? pill('Faoliyatsiz', 'gray') : pill('Faol', 'green')), h('td', null, t.floors), h('td', null, t.rooms), h('td', null, t.beds), h('td', null, t.residents),
        h('td', null, t.head || h('a', { href: '#/people' }, 'Tarbiyachi biriktirish')), h('td', { class: 'cell-act' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': t.name + 'ni tahrirlash', onclick: () => editDlg(t) }, 'Tahrirlash'))))),
      h('tfoot', null, h('tr', null, h('td', null, 'Jami'), h('td', null, `${on.length} faol`), h('td', null, ''), h('td', null, sum('rooms')), h('td', null, sum('beds')), h('td', null, sum('residents')), h('td', { colspan: 2 }, ''))))))
      : h('div', { class: 'card' }, empty('TTJ yoʻq', 'Birinchi TTJni yarating.')));
  }
  function newDlg() {
    const nextN = Math.max(0, ...api.ttjList().map(t => t.n)) + 1;
    const num = inp({ type: 'number', min: 1, value: nextN }), name = inp({ value: `${nextN}-TTJ`, maxlength: 60 });
    num.oninput = () => { if (/^\d+-TTJ$/.test(name.value)) name.value = `${num.value}-TTJ`; };
    const pe = planEditor();
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yaratish');
    const m = modal({ title: 'Yangi TTJ', wide: true, body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Raqami', num), field('Nomi', name)), pe.el),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { const p = pe.plan(); if (!num.reportValidity() || !Number.isInteger(+num.value) || !+num.value) return toast('TTJ raqamini tekshiring.', 'bad');
      if (!p.length) return toast('Qavat, xona va sigʻimni tekshiring.', 'bad');
      const n = await api.createTtj({ n: +num.value, name: name.value, plan: p }); m.close(); toast(`${name.value} yaratildi. Endi tarbiyachi biriktiring.`); draw(); return n; }).catch(() => {});
  }
  function editDlg(t) {
    const name = inp({ value: t.name, maxlength: 60 }), act = sel([['1', 'Faol'], ['0', 'Faoliyatsiz (vaqtincha)']], t.active === false ? '0' : '1');
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({ title: `${t.name}: tahrirlash`, body: h('div', { class: 'form' }, field('Nomi', name), field('Holati', act, 'Faoliyatsiz TTJ umumiy jami va hisobotlarga qoʻshilmaydi. Ma’lumotlari oʻchmaydi.'),
      h('p', { class: 'small muted' }, 'Qavat, xona va sigʻim TTJ ichidagi «Xonalar va bandlik» boʻlimida oʻzgartiriladi.')),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { if (act.value === '0' && t.active !== false && !await confirmDlg({ title: `${t.name} faoliyatsiz qilinsinmi?`, ok: 'Faoliyatsiz qilish', danger: true })) return;
      await api.updateTtj(t.n, { name: name.value, active: act.value === '1' }); m.close(); toast('Saqlandi'); draw(); }).catch(() => {});
  }
  draw();
  return h('div', { class: 'stack' }, pageHead('Talabalar turar joylari', h('button', { class: 'btn btn-primary', type: 'button', onclick: newDlg }, icon('plus'), 'Yangi TTJ')), body);
}
