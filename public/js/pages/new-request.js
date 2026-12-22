// Yangi murojaat formasi: toifa → joy → mavzu → rasm → muhimlik → yuborish.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { field, note, toast, busy, errMsg, setTitle, pageHead } from '../core/ui.js';
import { pickCats, catOf, isSensitive, AREAS, URGENCY, OPEN, floorsOf, roomsOf, placeLabel, reqNo } from '../data/model.js';
import { route } from '../data/logic.js';
import { compress } from '../core/image.js';
import T from '../i18n/uz.js';

const MAX_PHOTOS = 3;

export default function newRequest(ctx) {
  const { S, api, query, go } = ctx;
  const u = S.user;
  setTitle('Yangi murojaat');
  const hasRoom = !!u.room;
  const st = {
    category: catOf(query.cat) && !catOf(query.cat).deleted ? query.cat : '', sub: '', mode: hasRoom ? 'mine' : 'room',
    floor: hasRoom ? u.floor : (u.floor || 1), room: '', area: 'corridor', urgency: 'normal', photos: [],
  };
  let mine = [];
  const stop = u.role === 'student' ? api.watchRequests({ scope: 'mine', max: 30 }, l => { mine = l; dup(); }, () => {}) : null;

  // 1. Toifa
  // Toifalar tarbiyachi sozlamasidan olinadi (Sozlamalar → Toifalar). Tizim toifasi faqat havola orqali ochiladi.
  const list = pickCats();
  if (st.category && !list.some(c => c.id === st.category)) list.unshift(catOf(st.category));
  // 15 toifa 3 guruhda. Tarbiyachi qoʻshgan yangi toifa ham mas’uliga qarab oʻz guruhiga tushadi.
  const groupOf = c => (c.kind === 'tech' || c.id === 'internet' ? 'Ta’mir' : c.kind === 'cleaner' || ['noise', 'security', 'conflict'].includes(c.id) ? 'Tozalik va tartib' : 'Boshqa');
  const tileOf = c => h('button', { type: 'button', class: 'tile' + (st.category === c.id ? ' on' : ''), role: 'radio', 'aria-checked': String(st.category === c.id), 'data-id': c.id,
    onclick: () => { if (st.category !== c.id) st.sub = ''; st.category = c.id; sync(); } }, icon(c.icon), h('span', null, c.name));
  const tiles = h('div', { class: 'tile-groups', role: 'radiogroup', 'aria-label': 'Toifa' }, ['Ta’mir', 'Tozalik va tartib', 'Boshqa'].map(g => { const l = list.filter(c => groupOf(c) === g); return l.length ? h('div', null, h('div', { class: 'sec-title' }, g), h('div', { class: 'tiles' }, l.map(tileOf))) : null; }));
  const subBox = h('div', { class: 'chips sub-chips' });
  const catErr = h('div', { class: 'err', hidden: true }, 'Toifani tanlang.');
  const sensNote = h('p', { class: 'hint-line' }, icon('lock'), 'Bu murojaatni faqat tarbiyachi koʻradi.');

  // 2. Joy
  const modes = [hasRoom && ['mine', `Mening xonam (${u.room})`], ['room', 'Boshqa xona'], ['area', 'Umumiy joy']].filter(Boolean);
  const seg = h('div', { class: 'seg' }, modes.map(([id, label]) => h('button', { type: 'button', 'data-id': id, onclick: () => { st.mode = id; sync(); } }, label)));
  const floorSel = h('select', { class: 'select', onchange: e => { st.floor = +e.target.value; st.room = ''; fillRooms(); sync(); } });
  const roomSel = h('select', { class: 'select', onchange: e => { st.room = e.target.value; sync(); } });
  const areaSel = h('select', { class: 'select', onchange: e => { st.area = e.target.value; sync(); } }, AREAS.map(a => h('option', { value: a.id }, T.areas[a.id])));
  areaSel.value = st.area;
  const floorField = field('Qavat', floorSel), roomField = field('Xona', roomSel), areaField = field('Joy', areaSel);
  function fillFloors() {
    const perFloor = st.mode !== 'area' || AREAS.find(a => a.id === st.area)?.perFloor;
    floorSel.replaceChildren(...(st.mode === 'area' && !perFloor ? [h('option', { value: 0 }, 'Butun bino')] : floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat`))));
    if (st.mode === 'area' && !perFloor) st.floor = 0; else if (!st.floor) st.floor = u.floor || 1;
    floorSel.value = st.floor;
  }
  function fillRooms() {
    roomSel.replaceChildren(h('option', { value: '' }, 'Xonani tanlang'), ...roomsOf(S.pub, st.floor).map(r => h('option', { value: r }, `${r}-xona`)));
    roomSel.value = st.room;
  }

  // 3. Mavzu va tavsif
  const title = h('input', { class: 'input', maxlength: 120, autocomplete: 'off', value: (query.title || '').slice(0, 120) });
  const desc = h('textarea', { class: 'textarea', maxlength: 2000, placeholder: 'Qachondan beri? Aniq qayerda? Nimani sinab koʻrdingiz?' });
  if (query.desc) desc.value = query.desc.slice(0, 2000);
  const titleErr = h('div', { class: 'err', hidden: true }, 'Muammoni qisqa nomlang (kamida 3 belgi).');

  // 4. Rasm
  const thumbs = h('div', { class: 'thumbs' });
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: addPhotos });
  async function addPhotos() {
    const files = [...file.files].slice(0, MAX_PHOTOS - st.photos.length);
    file.value = '';
    for (const f of files) {
      try { st.photos.push(await compress(f)); } catch (e) { toast(e.message || errMsg(e), 'bad'); }
    }
    drawPhotos();
  }
  function drawPhotos() {
    clear(thumbs, st.photos.map((d, i) => h('div', { class: 'thumb' }, h('img', { src: d, alt: `Rasm ${i + 1}` }),
      h('button', { class: 'x', type: 'button', 'aria-label': 'Rasmni olib tashlash', onclick: () => { st.photos.splice(i, 1); drawPhotos(); } }, icon('x')))),
    st.photos.length < MAX_PHOTOS ? h('button', { class: 'add-photo', type: 'button', onclick: () => file.click() }, icon('image'), 'Rasm qoʻshish (3 tagacha)') : null);
  }

  // 5. Muhimlik
  const urg = h('div', { class: 'urg', role: 'radiogroup', 'aria-label': 'Muhimlik' }, URGENCY.map(k => h('button', {
    type: 'button', 'data-id': k, role: 'radio', onclick: () => { st.urgency = k; sync(); },
  }, h('b', null, T.urgency[k]), h('span', null, T.urgencyHint[k]))));

  // Kimga boradi + takror tekshiruvi
  const whoBox = h('div', { class: 'who' });
  const dupBox = h('div');
  function place() {
    if (st.mode === 'mine') return { placeType: 'room', place: u.room, floor: u.floor };
    if (st.mode === 'room') return { placeType: 'room', place: st.room, floor: st.floor };
    return { placeType: 'area', place: st.area, floor: st.floor };
  }
  function dup() {
    const p = place();
    const same = mine.filter(r => OPEN.includes(r.status) && r.category === st.category && r.place === p.place && r.floor === p.floor);
    clear(dupBox, same.length ? note('info keep', 'info', 'Sizda shu joy boʻyicha ochiq murojaat bor: ', same.map((r, i) => [i ? ', ' : '', h('a', { href: '#/r/' + r.id }, reqNo(r))]),
      '. Yangi murojaat oʻrniga oʻsha yerga izoh yozing.') : null);
  }

  // Jihoz bilan bogʻlash (ixtiyoriy): xonadagi inventar roʻyxatidan
  const invSel = h('select', { class: 'select', 'aria-label': 'Jihoz', onchange: e => { st.invId = e.target.value; st.invName = e.target.selectedOptions[0]?.dataset.n || ''; } });
  const invField = field('Qaysi jihoz buzildi? (ixtiyoriy)', invSel);
  invField.hidden = true;
  let invKey = '';
  async function refreshInv() {
    const p = place(), key = p.placeType === 'room' && p.place ? p.place : '';
    if (key === invKey) return; invKey = key; st.invId = ''; st.invName = '';
    if (!key) { invField.hidden = true; return; }
    const items = (await api.glist('inventory', [['room', '==', key]]).catch(() => [])).filter(x => !x.deleted && x.state !== 'written');
    if (key !== invKey) return;
    invSel.replaceChildren(h('option', { value: '' }, '— tanlamayman —'), ...items.map(x => h('option', { value: x.id, 'data-n': x.name }, `${x.name}${x.qty > 1 ? ' × ' + x.qty : ''} (${x.code})`)));
    invField.hidden = !items.length;
  }

  function sync() {
    [...tiles.querySelectorAll('.tile')].forEach(b => { const on = b.dataset.id === st.category; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    sensNote.hidden = !isSensitive(st.category);
    if (st.category) catErr.hidden = true;
    const cat = catOf(st.category);
    title.placeholder = cat?.example || 'Masalan: chiroq yonmayapti';
    const subs = cat?.subs || [];
    subBox.hidden = !subs.length;
    clear(subBox, subs.length ? [h('span', { class: 'small muted' }, 'Aniqroq: '), ...subs.map(x => h('button', { type: 'button', class: 'chip' + (st.sub === x.name ? ' on' : ''),
      onclick: () => { st.sub = st.sub === x.name ? '' : x.name; if (!title.value.trim()) title.value = x.name; sync(); } }, x.name))] : null);
    [...seg.children].forEach(b => b.classList.toggle('on', b.dataset.id === st.mode));
    floorField.hidden = st.mode === 'mine'; roomField.hidden = st.mode !== 'room'; areaField.hidden = st.mode !== 'area';
    fillFloors();
    if (st.mode === 'room') fillRooms();
    [...urg.children].forEach(b => { const on = b.dataset.id === st.urgency; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    const p = place();
    const ids = st.category ? route(st.category, p.floor, S.staff) : [];
    const names = ids.map(id => S.staff?.names?.[id] || 'Xodim');
    clear(whoBox, st.category ? [icon('route'), h('span', null, 'Murojaat avtomatik yuboriladi: ', h('b', null, names.length ? names.join(', ') : 'Tarbiyachi'),
      p.place ? `, ${placeLabel(p)}` : '')] : null);
    dup();
    refreshInv();
  }

  const submit = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'submit' }, icon('send'), 'Murojaatni yuborish');
  const form = h('form', { class: 'stack', novalidate: true },
    section('1', 'Nima boʻldi?', tiles, subBox, catErr, sensNote),
    section('2', 'Qayerda?', seg, h('div', { class: 'form-2' }, floorField, roomField, areaField), invField),
    section('3', 'Muammoni yozing', h('div', { class: 'form' }, field('Qisqa nomi', title), titleErr,
      field('Batafsil (ixtiyoriy)', desc))),
    section('4', 'Rasm va muhimlik', thumbs, file, h('div', { style: { marginTop: '12px' } }, urg)),
    h('div', { class: 'card card-b stack' }, whoBox, dupBox,
      note('red', 'phone', h('b', null, 'Hayot yoki sogʻliq uchun xavf boʻlsa '), '(yongʻin, gaz hidi, tok urishi), darhol ',
        (S.pub?.emergency || []).map((x, i) => [i ? ', ' : '', h('a', { href: 'tel:' + x.phone }, x.phone), ` (${x.name.toLowerCase()})`]), (S.pub?.emergency || []).length ? ' raqamlariga' : ' tegishli xizmatga', ' qoʻngʻiroq qiling.'),
      submit));

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const p = place();
    let bad = null;
    if (!st.category) { catErr.hidden = false; bad = bad || tiles; }
    if (title.value.trim().length < 3) { titleErr.hidden = false; title.classList.add('bad'); bad = bad || title; } else { titleErr.hidden = true; title.classList.remove('bad'); }
    if (p.placeType === 'room' && !p.place) { toast('Xonani tanlang.', 'bad'); bad = bad || roomSel; }
    if (bad) { bad.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    try {
      const id = await busy(submit, () => api.createRequest({ category: st.category, sub: st.sub, invId: st.invId, invName: st.invName, ...p, title: title.value, desc: desc.value, urgency: st.urgency }, st.photos));
      toast(`Murojaat yuborildi: ${reqNo({ no: id })}`);
      go('/r/' + id);
    } catch (x) { if (x.code === 'photo') go('/requests'); }
  });

  drawPhotos(); sync();
  const el = h('div', { class: 'stack' },
    h('a', { class: 'back', href: '#/requests' }, icon('left'), 'Murojaatlar'),
    pageHead('Yangi murojaat'),
    h('div', { class: 'narrow' }, form));
  return { el, stop };
}

const section = (n, title, ...kids) => h('section', { class: 'card card-b' }, h('h2', { class: 'step-h' }, h('span', { class: 'step-n' }, n), title), h('div', { class: 'step-b' }, kids));
