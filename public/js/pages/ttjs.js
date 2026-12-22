// «TTJlar»: admin va superadmin TTJni saytdan yaratadi, nomlaydi, faoliyatsiz qiladi. Qavat va xona soni erkin.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { empty, toast, busy, field, setTitle, modal, pageHead, confirmDlg } from '../core/ui.js';
import { inp, sel, pill } from './kit.js';
import { planError, PLAN_MAX } from '../data/model.js';

// Qavatlar rejasi: «andoza» (N qavat × M xona × sigʻim) yoki har qavatga alohida satr. Vergul bilan tez kiritish satrlarni toʻldiradi.
// Boʻsh boʻlak («7,,9») tashlab yuborilmaydi: oʻsha qavat satri boʻsh turadi va tuzatilmaguncha saqlanmaydi.
export function planEditor({ floors = 4, perFloor = 16, cap = 4, startFloor = 1 } = {}) {
  let mode = 'same', rows = [], tried = false;
  const fN = inp({ type: 'number', min: 1, max: PLAN_MAX.floors, value: floors }), rN = inp({ type: 'number', min: 1, max: PLAN_MAX.rooms, value: perFloor }), cN = inp({ type: 'number', min: 1, max: PLAN_MAX.cap, value: cap });
  const list = inp({ placeholder: 'Masalan: 7, 15, 9', value: '' }), sum = h('div', { class: 'plan-sum', role: 'status' }), grid = h('div', { class: 'plan-rows' });
  const modeSel = sel([['same', 'Barcha qavatlarda bir xil'], ['each', 'Har qavatga alohida son']], 'same', { onchange: e => { mode = e.target.value; tried = false; draw(); } });
  const box = h('div', { class: 'stack' }), int = s => { const x = String(s ?? '').trim(); return x === '' ? null : /^\d+$/.test(x) ? +x : NaN; };
  // 7,15,9 yoki 7 15 9. Vergul boʻlsa, faqat vergul ajratadi: ikki vergul orasi — toʻldirilmagan qavat
  const parse = s => (!s.trim() ? [] : /[,;]/.test(s) ? s.split(/[,;]/) : s.trim().split(/\s+/)).map(x => x.trim());
  const plan = () => { const c = int(cN.value);
    return mode === 'same' ? Array.from({ length: Math.min(int(fN.value) || 0, PLAN_MAX.floors + 1) }, (_, i) => ({ floor: startFloor + i, rooms: int(rN.value), cap: c })) : rows.map((r, i) => ({ floor: startFloor + i, rooms: int(r.n), cap: r.cap.trim() === '' ? c : int(r.cap) })); };
  function update() {
    const p = plan(), err = planError(p), count = p.reduce((s, x) => s + (x.rooms || 0), 0);
    grid.querySelectorAll('.plan-row:not(.plan-hd)').forEach((el, i) => { const e = planError([{ ...p[i] }]), show = e && (tried || rows[i].seen); el.querySelector('.err').textContent = show ? e.text : ''; el.querySelectorAll('input').forEach((x, k) => { const bad = !!show && !!e.cap === (k === 1); x.classList.toggle('bad', bad); x.setAttribute('aria-invalid', String(bad)); }); });
    sum.className = 'plan-sum' + (err && (tried || mode === 'same' || p.length) ? ' err' : ''); const bad = mode === 'each' ? p.filter(x => planError([x])).length : 0; sum.textContent = err ? (bad ? `${p.length} qavatdan ${bad} tasi toʻgʻrilanmagan` : p.length || tried || mode === 'same' ? err.text : '') : `${p.length} qavat, ${count} xona, ${p.reduce((s, x) => s + x.rooms * x.cap, 0)} oʻrin`;
    return err;
  }
  const syncList = () => { list.value = rows.map(r => r.n.trim()).join(', '); };
  const row = (r, i) => h('div', { class: 'plan-row' }, h('b', null, `${startFloor + i}-qavat`),
    h('input', { class: 'input', inputmode: 'numeric', value: r.n, 'aria-label': `${startFloor + i}-qavat, xonalar soni`, placeholder: 'Xona', oninput: e => { r.n = e.target.value; r.seen = true; syncList(); update(); } }),
    h('input', { class: 'input', inputmode: 'numeric', value: r.cap, 'aria-label': `${startFloor + i}-qavat, bir xonadagi oʻrin`, placeholder: cN.value, oninput: e => { r.cap = e.target.value; r.seen = true; update(); } }), h('div', { class: 'err', role: 'alert' }));
  const drawRows = () => { clear(grid, rows.length ? h('div', { class: 'plan-row plan-hd' }, h('span', null, 'Qavat'), h('span', null, 'Xonalar soni'), h('span', null, 'Bir xonadagi oʻrin')) : null, rows.map(row)); grid.hidden = !rows.length; };
  const draw = () => {
    clear(box, field('Qavat rejasi', modeSel),
      mode === 'same' ? h('div', { class: 'form-3' }, field('Qavatlar soni', fN), field('Har qavatdagi xonalar', rN), field('Bir xonadagi oʻrinlar', cN))
        : h('div', { class: 'stack' }, h('div', { class: 'form-2' }, field(`Xonalar soni, ${startFloor}-qavatdan boshlab`, list), field('Bir xonadagi oʻrinlar', cN)), grid,
          h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { rows.push({ n: '', cap: '' }); syncList(); drawRows(); update(); grid.lastElementChild.querySelector('input').focus(); } }, 'Qavat qoʻshish'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { rows.pop(); syncList(); drawRows(); update(); } }, 'Oxirgi qavatni olib tashlash'))), sum);
    drawRows(); update();
  };
  for (const x of [fN, rN]) x.oninput = update;
  cN.oninput = () => { grid.querySelectorAll('.plan-row:not(.plan-hd) input:nth-of-type(2)').forEach(x => { x.placeholder = cN.value; }); update(); };
  list.oninput = () => { rows = parse(list.value).slice(0, PLAN_MAX.floors + 1).map((n, i) => ({ n, cap: rows[i]?.cap || '', seen: true })); drawRows(); update(); };
  draw();
  // Saqlashdan oldin: xato boʻlsa null qaytadi, xato joyi koʻrsatiladi
  const check = () => { tried = true; const err = update(); if (!err) return plan(); (mode === 'same' ? [fN, rN, cN][int(fN.value) >= 1 && int(fN.value) <= PLAN_MAX.floors ? (err.cap ? 2 : 1) : 0] : grid.querySelectorAll('.plan-row:not(.plan-hd)')[err.i]?.querySelectorAll('input')[err.cap ? 1 : 0] || list).focus(); return null; };
  return { el: box, plan, check };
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
      : h('div', { class: 'card' }, empty('Hali TTJ yoʻq', 'TTJ yaratilgach, qavat, xona va oʻrinlari bilan shu yerda chiqadi.', h('button', { class: 'btn btn-primary', type: 'button', onclick: newDlg }, 'Yangi TTJ'))));
  }
  function newDlg() {
    const nextN = Math.max(0, ...api.ttjList().map(t => t.n)) + 1;
    const num = inp({ type: 'number', min: 1, value: nextN }), name = inp({ value: `${nextN}-TTJ`, maxlength: 60 });
    num.oninput = () => { if (/^\d+-TTJ$/.test(name.value)) name.value = `${num.value}-TTJ`; };
    const pe = planEditor();
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yaratish');
    const m = modal({ title: 'Yangi TTJ', wide: true, body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, field('Raqami', num), field('Nomi', name)), pe.el),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => { const p = pe.check(); if (!p) return; if (!num.reportValidity() || !Number.isInteger(+num.value) || !+num.value) return toast('TTJ raqamini tekshiring.', 'bad');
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
