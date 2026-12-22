// Tarbiyachi sozlamalari: yotoqxona, toifalar, bogʻlanish, davomat vaqtlari, jurnal va xavfli amallar.
import { h, clear, initials } from '../core/dom.js';
import { isPower } from './bin.js';
import { dateInput } from '../core/date.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, toast, busy, field, note, setTitle, modal, dangerBtn, errMsg, pageHead } from '../core/ui.js';
import { allCats, roleLabel, floorsOf, CAT_ICONS, ATT_DEFAULT, pickCats, roomReg, defaultRooms, availableCapacity } from '../data/model.js';
import { dateTime } from '../core/fmt.js';
import { compress } from '../core/image.js';
import { MODULES, modOn } from '../data/model.js';
import { track } from './kit.js';

export default function settings(ctx) {
  const { S, query } = ctx;
  setTitle('Sozlamalar');
  let tab = query.tab || 'general', stop = null;
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const body = h('div');
  const T_ = { general: 'TTJ ma’lumotlari', cats: 'Toifalar', contacts: 'Bogʻlanish', att: 'Davomat vaqti', modules: 'Modullar', log: 'Jurnal', ...(isPower(ctx.S.user) ? { danger: 'Xavfli amallar' } : {}) };
  function draw() {
    stop?.(); stop = null;
    clear(tabs, Object.entries(T_).map(([k, l]) => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } }, l)));
    const r = ({ general, cats, contacts, att, modules, log, ...(isPower(ctx.S.user) ? { danger } : {}) }[tab] || general)(ctx);
    stop = r.stop || null;
    clear(body, r.el || r);
  }
  draw();
  return { el: h('div', { class: 'stack' }, pageHead('Sozlamalar'), tabs, body), stop: () => stop?.() };
}

function general({ S, api }) {
  const p = S.pub;
  const name = h('input', { class: 'input', value: p.dormName || '', maxlength: 80, placeholder: 'Masalan: 3-son talabalar turar joyi' });
  const canUni = !!S.user.superAs, uni = h('input', { class: 'input', value: p.university || '', maxlength: 120 });
  const face = h('input', { class: 'input', value: p.facePlace || '', maxlength: 120, placeholder: 'Masalan: 1-qavat, navbatchi xonasi, 9:00–17:00' });
  // Qavat, xona va oʻrin bitta joyda boshqariladi: «Xonalar va bandlik». Bu yerda faqat hozirgi holat koʻrinadi.
  const reg = roomReg() || defaultRooms(p), beds = reg.rooms.reduce((s, r) => s + availableCapacity(r), 0);
  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  btn.onclick = async () => {
    if (name.value.trim().length < 2) return toast('TTJ nomini yozing.', 'bad');
    try { await busy(btn, () => api.savePublic({ dormName: name.value.trim(), facePlace: face.value.trim(), ...(canUni ? { university: uni.value.trim() } : {}) })); toast('Saqlandi'); } catch { }
  };
  return h('section', { class: 'card card-b form narrow' }, field('TTJ nomi', name), canUni ? field('Universitet', uni) : null, field('Face ID qayerda oʻtkaziladi (talabaga koʻrinadi)', face),
    h('dl', { class: 'kv' }, [...(canUni ? [] : [['Universitet', p.university || '—']]), ['Qavatlar', reg.floors.length], ['Xonalar', reg.rooms.length], ['Oʻrinlar', beds]].map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    h('div', { class: 'row' }, btn, h('a', { class: 'btn btn-ghost', href: '#/rooms' }, 'Qavat va xonalarni oʻzgartirish')));
}

// Tahrirlanadigan qatorlar roʻyxati
function rows(list, cols, blank) {
  const box = h('div', { class: 'edit-rows' });
  const data = list.map(x => ({ ...x }));
  function draw() {
    clear(box, data.map((row, i) => h('div', { class: 'edit-row' },
      cols.map(([k, ph, type]) => h('input', { class: 'input', value: row[k] || '', placeholder: ph, type: type || 'text', 'aria-label': ph, oninput: e => { row[k] = e.target.value; } })),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Oʻchirish', onclick: () => { data.splice(i, 1); draw(); } }, icon('x')))),
    h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { data.push({ ...blank }); draw(); } }, icon('plus'), 'Qator qoʻshish'));
  }
  draw();
  return { el: box, data, add: x => { data.push(x); draw(); } };
}

// ---------- Toifalar: qoʻshish, nom, ikonka, tartib, vaqtincha oʻchirish, mas’ul, kichik boʻlimlar ----------
function cats({ S, api }) {
  const staff = S.staff || {};
  const names = staff.names || {}, roles = staff.roles || {};
  let list = structuredClone(allCats()), routing = structuredClone(staff.routing || {}), changed = false;
  const box = h('div', { class: 'card' }), delBox = h('div');
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'Oʻzgarishlarni saqlash');
  const who = id => { const r = routing[id] || []; return r[0] === '@floor' ? 'Qavat sardori' : r.length ? r.map(x => names[x] || 'Eski xodim').join(', ') : 'Tarbiyachi'; };
  const mark = () => { changed = true; saveBtn.disabled = false; draw(); };
  function draw() {
    const live = list.filter(c => !c.deleted).sort((a, b) => a.order - b.order);
    live.forEach((c, i) => { c.order = i; });
    clear(box, h('div', { class: 'card-h' }, h('h2', null, `Toifalar (${live.length})`),
      h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => edit(null) }, icon('plus'), 'Yangi toifa')),
      live.map((c, i) => h('div', { class: 'cat-row' + (c.active ? '' : ' off') },
        h('span', { class: 'ic' }, icon(c.icon)),
        h('div', null, h('b', null, c.name), c.system ? h('span', { class: 'small muted' }, ' (tizim)') : null, !c.active ? h('span', { class: 'pill pill-gray' }, 'Vaqtincha oʻchirilgan') : null,
          h('div', { class: 'small muted' }, `Kimga: ${who(c.id)}`, c.sensitive ? ', maxfiy (faqat tarbiyachi)' : '', c.subs?.length ? `, ${c.subs.length} ta kichik boʻlim` : '')),
        h('div', { class: 'cat-act' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Yuqoriga', disabled: i === 0, onclick: () => { [live[i - 1].order, c.order] = [c.order, live[i - 1].order]; mark(); } }, icon('left')),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Pastga', disabled: i === live.length - 1, onclick: () => { [live[i + 1].order, c.order] = [c.order, live[i + 1].order]; mark(); } }, icon('right')),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => edit(c) }, 'Tahrirlash'),
          c.system ? null : h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { c.active = !c.active; mark(); } }, c.active ? 'Oʻchirish (vaqtincha)' : 'Yoqish'),
          c.system ? null : dangerBtn('Oʻchirish', async () => { c.deleted = true; c.active = false; mark(); }, 'btn btn-danger btn-sm')))));
    const dead = list.filter(c => c.deleted);
    clear(delBox, dead.length ? h('details', { class: 'card card-b' }, h('summary', null, `Oʻchirilgan toifalar (${dead.length})`),
      h('p', { class: 'small muted' }, 'Eski murojaatlar va ularning tarixi saqlanadi, faqat yangi murojaatda tanlab boʻlmaydi.'),
      dead.map(c => h('div', { class: 'row mt' }, icon(c.icon), c.name, h('span', { class: 'spacer' }),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { c.deleted = false; c.active = true; c.order = 999; mark(); } }, 'Tiklash')))) : null);
  }
  function edit(c) {
    const isNew = !c;
    const d = c ? structuredClone(c) : { id: 'c_' + Math.random().toString(36).slice(2, 8), name: '', icon: 'dots', kind: 'admin', sensitive: false, active: true, deleted: false, system: false, order: 999, subs: [], example: '' };
    let route = structuredClone(routing[d.id] || []);
    const nm = h('input', { class: 'input', value: d.name, maxlength: 40, placeholder: 'Masalan: Lift' });
    const ex = h('input', { class: 'input', value: d.example, maxlength: 80, placeholder: 'Masalan: lift 3-qavatda toʻxtamayapti' });
    const pick = h('div', { class: 'icon-pick' });
    const drawPick = () => clear(pick, CAT_ICONS.map(ic => h('button', { type: 'button', class: d.icon === ic ? 'on' : null, 'aria-label': ic, onclick: () => { d.icon = ic; drawPick(); } }, icon(ic))));
    drawPick();
    const sens = h('input', { type: 'checkbox', checked: d.sensitive });
    const routeBox = h('div', { class: 'chips' });
    const opts = [['@floor', 'Qavat sardori (murojaat qavatiga qarab)'], ...Object.keys(names).sort((a, b) => names[a].localeCompare(names[b])).map(id => [id, `${names[id]} — ${roleLabel(roles[id] || {})}`])];
    const addSel = h('select', { class: 'select', 'aria-label': 'Mas’ul qoʻshish', onchange: e => { const v = e.target.value; if (!v) return; route = v === '@floor' ? ['@floor'] : [...route.filter(x => x !== '@floor' && x !== v), v]; e.target.value = ''; drawRoute(); } });
    const drawRoute = () => {
      clear(routeBox, route.length ? route.map(id => h('span', { class: 'chip on' }, id === '@floor' ? 'Qavat sardori' : (names[id] || 'Eski xodim'),
        h('button', { type: 'button', 'aria-label': 'Olib tashlash', onclick: () => { route = route.filter(x => x !== id); drawRoute(); } }, icon('x')))) : h('span', { class: 'small muted' }, 'Hech kim tanlanmasa — tarbiyachiga boradi'));
      addSel.replaceChildren(h('option', { value: '' }, '+ Mas’ul qoʻshish'), ...opts.filter(([v]) => !route.includes(v)).map(([v, t]) => h('option', { value: v }, t)));
    };
    drawRoute();
    const subs = rows(d.subs || [], [['name', 'Kichik boʻlim nomi (masalan: rozetka)']], { name: '' });
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, isNew ? 'Qoʻshish' : 'Tayyor');
    const m = modal({ title: isNew ? 'Yangi toifa' : d.name, wide: true, body: h('div', { class: 'form' },
      field('Nomi', nm),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Ikonka'), pick),
      field('Namuna matn', ex),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Kimga boradi'), routeBox, addSel),
      d.system ? null : h('label', { class: 'check' }, sens, 'Maxfiy: faqat tarbiyachi koʻradi (sardorlarga koʻrinmaydi)'),
      h('div', { class: 'field' }, h('div', { class: 'label' }, 'Kichik boʻlimlar (ixtiyoriy)'), subs.el)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
    btn.onclick = () => {
      d.name = nm.value.trim(); d.example = ex.value.trim(); d.sensitive = d.system ? false : sens.checked;
      d.subs = subs.data.map(x => ({ id: x.id || Math.random().toString(36).slice(2, 7), name: (x.name || '').trim() })).filter(x => x.name).slice(0, 20);
      if (d.name.length < 2) return toast('Toifa nomini yozing.', 'bad');
      if (list.some(x => x.id !== d.id && !x.deleted && x.name.toLowerCase() === d.name.toLowerCase())) return toast('Bunday nomli toifa bor.', 'bad');
      if (isNew) list.push(d); else Object.assign(c, d);
      routing[d.id] = route;
      m.close(); mark();
    };
  }
  saveBtn.onclick = async () => {
    try {
      await busy(saveBtn, async () => {
        await api.saveCats(list, `${list.filter(c => !c.deleted).length} ta toifa`);
        await api.saveStaff({ ...staff, routing }, 'Toifalar mas’ullari');
      });
      changed = false; saveBtn.disabled = true; toast('Toifalar saqlandi. Talabalarda darhol koʻrinadi.');
    } catch { }
  };
  draw();
  return h('div', { class: 'stack' },
    null,
    box, delBox, h('div', { class: 'row' }, saveBtn, h('span', { class: 'small muted' }, 'Saqlamaguningizcha talabalar eski roʻyxatni koʻradi.')));
}

// ---------- Bogʻlanish (mas’ul xodimlar) va favqulodda raqamlar ----------
function contacts({ S, api }) {
  const em = rows(S.pub.emergency || [], [['name', 'Xizmat nomi'], ['phone', 'Raqam', 'tel']], { name: '', phone: '' });
  const std = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => {
    for (const x of [['Yongʻin xizmati', '101'], ['Ichki ishlar', '102'], ['Tez tibbiy yordam', '103'], ['Gaz xizmati', '104']]) {
      if (!em.data.some(r => r.phone === x[1])) em.add({ name: x[0], phone: x[1] });
    }
  } }, 'Standart raqamlarni qoʻshish (101–104)');
  const emBtn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Raqamlarni saqlash');
  emBtn.onclick = async () => {
    const emergency = em.data.map(r => ({ name: (r.name || '').trim(), phone: (r.phone || '').trim() })).filter(r => r.name || r.phone);
    if (emergency.some(r => !r.name || !/^[\d+\s()-]{2,20}$/.test(r.phone))) return toast('Favqulodda raqamlarda nom va toʻgʻri raqam boʻlsin.', 'bad');
    try { await busy(emBtn, () => api.savePublic({ emergency })); toast('Saqlandi'); } catch { }
  };
  let list = null;
  const dirBox = h('div', null, loading(3));
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'Roʻyxatni saqlash');
  const stop = api.watchDirectory(l => { if (!list || saveBtn.disabled) { list = structuredClone(l); draw(); } }, e => clear(dirBox, failed(e)));
  const mark = () => { saveBtn.disabled = false; draw(); };
  function draw() {
    clear(dirBox, list.length ? h('div', { class: 'card' }, list.map((x, i) => h('div', { class: 'cat-row' },
      x.photo ? h('img', { class: 'dir-ph av-m', src: x.photo, alt: '' }) : h('span', { class: 'dir-ph av-m' }, initials(x.name)),
      h('div', null, h('b', null, x.name), h('div', { class: 'small muted' }, x.title, x.floor ? `, faqat ${x.floor}-qavat talabalariga` : '', x.phone ? `, ${x.phone}` : '')),
      h('div', { class: 'cat-act' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Yuqoriga', disabled: !i, onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; mark(); } }, icon('left')),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => edit(x) }, 'Tahrirlash'),
        dangerBtn('Olib tashlash', async () => { list.splice(i, 1); mark(); }, 'btn btn-danger btn-sm')))))
      : empty('Roʻyxat boʻsh', 'Tarbiyachi, oʻrinbosar, navbatchi, usta, elektrik, tozalik, xavfsizlik, qavat sardorlarini qoʻshing.'));
  }
  function edit(x) {
    const isNew = !x;
    const d = x ? { ...x } : { id: 'd_' + Math.random().toString(36).slice(2, 8), name: '', title: '', duties: '', phone: '', telegram: '', hours: '', cat: '', floor: 0, photo: '' };
    const inp = (k, ph, extra = {}) => h('input', { class: 'input', value: d[k] || '', placeholder: ph, maxlength: 120, oninput: e => { d[k] = e.target.value; }, ...extra });
    const titles = ['Tarbiyachi', 'Tarbiyachi oʻrinbosari', 'Navbatchi', 'Santexnik', 'Elektrik', 'Texnik xodim', 'IT mutaxassisi', 'Tozalik xizmati', 'Xavfsizlik xizmati', 'Qavat sardori'];
    const tl = h('datalist', { id: 'dir-titles' }, titles.map(t => h('option', { value: t })));
    const catSel = h('select', { class: 'select', onchange: e => { d.cat = e.target.value; } }, h('option', { value: '' }, 'Murojaat tugmasi kerak emas'), pickCats().map(c => h('option', { value: c.id }, c.name)));
    catSel.value = d.cat || '';
    const flSel = h('select', { class: 'select', onchange: e => { d.floor = +e.target.value; } }, h('option', { value: 0 }, 'Barcha talabalarga'), floorsOf(S.pub).map(f => h('option', { value: f }, `Faqat ${f}-qavat talabalariga`)));
    flSel.value = String(d.floor || 0);
    const ph = h('div', { class: 'row' });
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { try { d.photo = await compress(file.files[0], { side: 256, limit: 40000 }); drawPh(); } catch (e) { toast(e.message, 'bad'); } } });
    const drawPh = () => clear(ph, d.photo ? h('img', { class: 'dir-ph', src: d.photo, alt: '' }) : h('span', { class: 'dir-ph' }, initials(d.name || '?')),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => file.click() }, icon('image'), 'Rasm tanlash'),
      d.photo ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { d.photo = ''; drawPh(); } }, 'Olib tashlash') : null, file);
    drawPh();
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, isNew ? 'Qoʻshish' : 'Tayyor');
    const m = modal({ title: isNew ? 'Xodim qoʻshish' : d.name, wide: true, body: h('div', { class: 'form' },
      h('p', { class: 'hint-line' }, 'Talabalar koʻradi: faqat ish telefoni va ochiq Telegram manzilini yozing.'),
      ph, h('div', { class: 'form-2' }, field('Ism va familiya', inp('name', 'Azizbek Ahmadaliyev')), field('Lavozimi', inp('title', 'Masalan: Elektrik', { list: 'dir-titles' }))), tl,
      field('Mas’uliyat doirasi', inp('duties', 'Masalan: chiroq, rozetka, elektr jihozlari')),
      h('div', { class: 'form-2' }, field('Ish telefoni', inp('phone', '+998 …', { type: 'tel' })), field('Telegram (ixtiyoriy)', inp('telegram', '@username'))),
      h('div', { class: 'form-2' }, field('Ish vaqti', inp('hours', 'Du–Ju, 9:00–18:00')), field('Kimlarga koʻrinadi', flSel)),
      field('«Murojaat» tugmasi qaysi toifaga', catSel)),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
    btn.onclick = () => {
      d.name = d.name.trim(); d.title = d.title.trim();
      if (d.name.length < 2 || d.title.length < 2) return toast('Ism va lavozimni yozing.', 'bad');
      if (isNew) list.push(d); else Object.assign(x, d);
      m.close(); mark();
    };
  }
  saveBtn.onclick = async () => { try { await busy(saveBtn, () => api.saveDirectory(list, `${list.length} ta xodim`)); saveBtn.disabled = true; toast('Bogʻlanish roʻyxati saqlandi'); } catch { } };
  return { el: h('div', { class: 'stack narrow' },
    h('section', { class: 'card card-b form' }, h('div', { class: 'row' }, h('h2', null, 'Mas’ul xodimlar (Bogʻlanish sahifasi)'), h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => edit(null) }, icon('plus'), 'Xodim qoʻshish')),
      dirBox, h('div', null, saveBtn)),
    h('section', { class: 'card card-b form' }, h('h2', null, 'Favqulodda raqamlar'),
      em.el, h('div', { class: 'row' }, std, emBtn))), stop };
}

// ---------- Davomat vaqtlari ----------
function att({ S, api }) {
  const c = { ...ATT_DEFAULT, ...(S.attCfg || {}) };
  const t = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const tin = m => dateInput({ type: 'time', value: t(m) });
  const nin = (v, max) => h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: 5, max, value: v });
  const open = tin(c.openMin), due = tin(c.dueMin), lh = tin(c.leaderHardMin), hh = tin(c.headHardMin), le = nin(c.leaderEditMin, 120), he = nin(c.headEditMin, 240);
  const toMin = (v, after) => { const [a, b] = v.split(':').map(Number); let m = a * 60 + b; if (m < after) m += 1440; return m; };
  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  btn.onclick = async () => {
    const o = toMin(open.value, 12 * 60), x = { openMin: o, dueMin: toMin(due.value, o), leaderHardMin: toMin(lh.value, o), headHardMin: toMin(hh.value, o), leaderEditMin: +le.value, headEditMin: +he.value };
    if (!(x.dueMin > x.openMin && x.leaderHardMin >= x.dueMin && x.headHardMin > x.leaderHardMin && x.headHardMin - x.openMin <= 12 * 60)) return toast('Vaqtlar tartibi: ochilish < yuborish < sardor chegarasi < umumiy sardor chegarasi.', 'bad');
    if (!(x.leaderEditMin >= 5 && x.headEditMin >= 5)) return toast('Tahrirlash muddati kamida 5 daqiqa.', 'bad');
    try { await busy(btn, () => api.saveAttCfg(x)); toast('Davomat vaqtlari saqlandi'); } catch { }
  };
  return h('section', { class: 'card card-b form narrow' },
    null,
    h('div', { class: 'form-2' }, field('Davomat ochiladi', open), field('Sardor yuborishi kerak', due, 'Shundan keyin «Kechikmoqda»')),
    h('div', { class: 'form-2' }, field('Sardor tahrirlashi (daqiqa)', le, 'Birinchi saqlashdan keyin'), field('Sardor uchun oxirgi chegara', lh)),
    h('div', { class: 'form-2' }, field('Umumiy sardor tahrirlashi (daqiqa)', he, 'Birinchi saqlashdan keyin'), field('Umumiy sardor uchun oxirgi chegara', hh, 'Ertasi kuni boʻlishi mumkin')),
    h('p', { class: 'small muted' }, 'Undan keyin davomatni faqat tarbiyachi oʻzgartiradi va sababini yozadi.'), h('div', null, btn));
}

// ---------- Platforma boshqaruvi: superadmin va admin. Butunlay yopish — faqat superadmin ----------
// Parol soʻraydigan tasdiq: toʻxtatish, yopish va yopilganini ochishda
function passDlg(title, text, ok, run) {
  const p = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' }), b = h('button', { class: 'btn btn-red', type: 'button' }, ok);
  const m = modal({ title, body: h('div', { class: 'form' }, h('p', null, text), field('Parolingizni qayta kiriting', p)), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor qilish'), b] });
  b.onclick = () => { if (!p.value) return toast('Parolni yozing.', 'bad'); busy(b, async () => { await run(p.value); m.close(); toast('Bajarildi'); }).catch(() => {}); };
}
export function danger({ S, api }) {
  const mode = S.sys?.mode || 'normal', sup = (S.user.actAs || S.user.role) === 'super';
  const reason = h('input', { class: 'input', maxlength: 300, placeholder: 'Sabab (foydalanuvchilar koʻradi)' });
  const set = (m, label) => dangerBtn(label, async () => { try { await api.setSystem(m, reason.value.trim()); toast('Bajarildi'); } catch (e) { toast(errMsg(e), 'bad'); } });
  const withPass = (m, label, text) => h('button', { class: 'btn btn-danger', type: 'button', onclick: () => passDlg(`${label}?`, text, label, p => api.setSystem(m, reason.value.trim(), p)) }, label);
  const stateTxt = { normal: 'Platforma odatdagidek ishlayapti.', maintenance: 'Texnik xizmat rejimi yoqilgan: talaba va xodimlar kira olmaydi.', shutdown: 'Favqulodda toʻxtatish yoqilgan: superadmin va admindan boshqa hech kim ma’lumotga kira olmaydi.', closed: 'Platforma butunlay yopilgan.' }[mode];
  if (mode === 'closed') return h('section', { class: 'card card-b danger stack narrow' }, h('h2', null, 'Platforma yopilgan'), h('p', null, stateTxt), sup ? h('div', null, withPass('normal', 'Platformani qayta ochish', 'Hamma foydalanuvchi yana kira oladi.')) : h('p', { class: 'small' }, 'Qayta ochishni faqat superadmin bajaradi.'));
  return h('div', { class: 'stack narrow' },
    note(mode === 'normal' ? 'ok' : 'red', mode === 'normal' ? 'checkCircle' : 'alert', h('b', null, 'Hozirgi holat: '), stateTxt),
    field('Sabab', reason),
    h('section', { class: 'card card-b danger stack' }, h('h2', null, 'Texnik xizmat rejimi'),
      h('p', { class: 'small' }, 'Hamma TTJda talaba va xodimlar «Texnik xizmat ishlari olib borilmoqda» xabarini koʻradi. Superadmin va admin ishlashda davom etadi. Ma’lumot oʻchmaydi.'),
      h('div', null, mode === 'maintenance' ? set('normal', 'Saytni qayta ochish') : set('maintenance', 'Texnik xizmat rejimini yoqish'))),
    h('section', { class: 'card card-b danger stack' }, h('h2', null, 'Favqulodda toʻxtatish'),
      h('p', { class: 'small' }, 'Jiddiy xavfsizlik muammosida: talaba va xodimlarning oʻqish va yozishi toʻxtaydi. Ma’lumotlar saqlanadi.'),
      h('div', null, mode === 'shutdown' ? set('normal', 'Toʻxtatishni bekor qilish') : withPass('shutdown', 'Platformani darhol toʻxtatish', 'Hamma TTJda talaba va xodimlarning ishi darhol toʻxtaydi.'))),
    sup ? h('section', { class: 'card card-b danger stack' }, h('h2', null, 'Platformani butunlay yopish'),
      h('p', { class: 'small' }, 'Faqat boshqa yoʻl qolmaganda. 5 bosqichli tasdiq. Bu tugmani hech kim sizning oʻrningizga bosa olmaydi.'),
      h('div', null, h('button', { class: 'btn btn-danger', type: 'button', onclick: () => closeWizard(api) }, icon('alert'), 'Platformani butunlay yopish…'))) : null);
}

function closeWizard(api) {
  const PHRASE = 'PLATFORMANI BUTUNLAY OʻCHIRISHNI TASDIQLAYMAN';
  let step = 1;
  const body = h('div', { class: 'stack' }), next = h('button', { class: 'btn btn-danger', type: 'button' }, 'Davom etish');
  const m = modal({ title: 'Platformani butunlay yopish', body, actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor qilish'), next] });
  const sure = h('input', { type: 'checkbox' }), saved = h('input', { type: 'checkbox' });
  const phrase = h('input', { class: 'input', autocomplete: 'off', placeholder: PHRASE });
  const pass = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
  function draw() {
    const bars = h('div', { class: 'wizard-steps' }, [1, 2, 3, 4, 5].map(i => h('i', { class: i <= step ? 'on' : null })));
    const pages = {
      1: [h('b', null, '1/5. Bu amal nima qiladi'), h('ul', { class: 'small' },
        h('li', null, 'Talabalar platformadan foydalana olmaydi.'), h('li', null, 'Xodimlarning kirish huquqi bekor qilinadi (server qoidalari darajasida, darhol).'),
        h('li', null, 'Faol murojaatlar jarayoni toʻxtaydi.'), h('li', null, 'Platformadagi barcha xizmatlar yakunlanadi.'),
        h('li', null, 'Ma’lumotlar keyinchalik oʻchirilsa, ularni qayta tiklash imkonsiz boʻlishi mumkin.'))],
      2: [h('b', null, '2/5. Rostdan ham yopmoqchimisiz?'), h('label', { class: 'check' }, sure, 'Ha, platformani butunlay yopmoqchiman. Vaqtinchalik toʻxtatish menga yetmaydi.')],
      3: [h('b', null, '3/5. Zaxira nusxa'), note('warn', 'alert', 'Yopishdan oldin Davomat va Murojaatlar boʻlimidan CSV eksport qiling va zaxira nusxasini oling. Yopilganini faqat superadmin qayta ochadi.'),
        h('label', { class: 'check' }, saved, 'Zaxira nusxa haqida ogohlantirishni oʻqidim.')],
      4: [h('b', null, '4/5. Tasdiqlash matnini qoʻlda yozing'), h('p', { class: 'small mono' }, PHRASE), phrase],
      5: [h('b', null, '5/5. Parolingiz bilan tasdiqlang'), field('Parol', pass),
        h('p', { class: 'small muted' }, 'Davom etish uchun parolingizni qayta kiriting.')],
    };
    clear(body, bars, pages[step]);
    next.textContent = step === 5 ? 'Platformani yopish' : 'Davom etish';
  }
  next.onclick = async () => {
    if (step === 2 && !sure.checked) return toast('Belgilang yoki bekor qiling.', 'bad');
    if (step === 3 && !saved.checked) return toast('Belgilang yoki bekor qiling.', 'bad');
    if (step === 4 && phrase.value.trim() !== PHRASE) return toast('Matn aynan bir xil boʻlishi kerak.', 'bad');
    if (step < 5) { step++; return draw(); }
    if (!pass.value) return toast('Parolni yozing.', 'bad');
    try { await busy(next, () => api.setSystem('closed', 'Superadmin platformani yopdi', pass.value)); m.close(); toast('Platforma yopildi'); } catch { }
  };
  draw();
}
function log({ api }) {
  const box = h('div', null, loading(5));
  const stop = api.watchAudit(list => clear(box, list.length ? h('div', { class: 'list' }, list.map(a => h('div', { class: 'item' },
    h('div', { class: 'item-top' }, h('span', null, dateTime(a.at)), '·', h('span', null, a.byName)),
    h('div', null, h('b', null, a.action), a.details ? h('span', { class: 'muted' }, ` — ${a.details}`) : null))))
    : empty('Jurnal boʻsh', 'Tarbiyachi harakatlari (rol, status, sozlama oʻzgarishlari) shu yerga yoziladi.')), e => clear(box, failed(e)));
  return { el: h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Tarbiyachi harakatlari'), h('span', { class: 'small muted' }, 'Oxirgi 100 ta. Oʻchirib boʻlmaydi.')), box), stop };
}

// Modullar: tarbiyachi keraksiz boʻlimni yashiradi. Ma’lumot oʻchmaydi, qayta yoqsangiz hammasi joyida.
function modules({ S, api }) {
  const cur = Object.fromEntries(Object.keys(MODULES).map(k => [k, modOn(k)]));
  const rows = Object.entries(MODULES).map(([k, l]) => { const c = h('input', { type: 'checkbox', checked: cur[k], onchange: e => { cur[k] = e.target.checked; } }); return h('label', { class: 'check' }, c, h('span', null, l)); });
  const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
  b.onclick = () => busy(b, async () => {
    const before = Object.fromEntries(Object.keys(MODULES).map(k => [k, modOn(k)]));
    await api.gset('config', 'modules', cur);
    await track(api, S, { area: 'Modullar', label: 'Modullar yoqildi/oʻchirildi', path: 'config', id: 'modules', before, after: { ...cur } });
    toast('Saqlandi');
  });
  return h('section', { class: 'card card-b form narrow' }, h('h2', null, 'Modullar'), h('p', { class: 'small muted' }, 'Yashirilgan boʻlimning ma’lumoti oʻchmaydi.'), rows, b);
}
