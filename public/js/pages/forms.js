// Formalar konstruktori (no-code): tarbiyachi ariza, soʻrovnoma va yigʻish shakllarini saytning oʻzida yaratadi.
// Formalar ma’lumotdir (forms/ hujjati), kod emas: yangi forma uchun dasturchi yoki qayta deploy kerak emas.
// Forma tahrirlansa versiya oshadi; avvalgi javoblar oʻz savol matni (labels) bilan saqlanadi va yoʻqolmaydi.
import { h, clear } from '../core/dom.js';
import { HOLAT } from '../data/holat.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, field, setTitle, modal, dangerBtn, errMsg, pageHead } from '../core/ui.js';
import { compress } from '../core/image.js';
import { floorsOf } from '../data/model.js';
import { tabsBar, inp, sel, area, pill, fmtDT, fmtDate, ymd, pickFile, readDataURL, exportCSV, exportXLS, table, bars, track, dayEnd } from './kit.js';

export const FTYPES = {
  text: 'Qisqa matn', textarea: 'Uzun matn', number: 'Raqam', phone: 'Telefon raqami', email: 'Elektron pochta', date: 'Sana', time: 'Vaqt', daterange: 'Sana oraligʻi',
  radio: 'Bittasini tanlash', checkbox: 'Bir nechtasini tanlash', select: 'Ochiladigan roʻyxat', confirm: 'Tasdiqlash katakchasi', image: 'Rasm yuklash', file: 'Fayl yuklash (PDF)',
  rating: 'Baholash (1–5)', autoName: 'Ism-familiya (avtomatik)', autoRoom: 'Xona raqami (avtomatik)', autoFloor: 'Qavat (avtomatik)',
};
export const FORM_ST = HOLAT.form;
const HAS_OPTS = ['radio', 'checkbox', 'select'], AUTO = ['autoName', 'autoRoom', 'autoFloor'];
// Asossiz maxfiy ma’lumot yigʻishning oldini olish
const SENSITIVE = /parol|password|pasport|passport|jshshir|pinfl|karta\s*raqam|plastik|cvv|cvc|pin\s*kod|sms\s*kod|tasdiqlash\s*kodi/i;

const nextId = fields => 'f' + (Math.max(0, ...fields.map(f => +String(f.id).slice(1) || 0)) + 1);
export const newField = (type, fields, label = '') => ({ id: nextId(fields), type, label: label || FTYPES[type], hint: '', placeholder: '', required: false, max: type === 'textarea' ? 1000 : type === 'text' ? 200 : 0, options: HAS_OPTS.includes(type) ? ['Variant 1', 'Variant 2'] : [], showIf: null });

// AI yoki qoidalar bergan oddiy tavsifni toʻliq formaga aylantirish (maydonlar tekshiriladi)
export function makeForm(spec, user) {
  const fields = [];
  for (const f of (spec.fields || []).slice(0, 30)) {
    if (!FTYPES[f.type]) continue;
    const nf = { ...newField(f.type, fields, String(f.label || '').slice(0, 120)), required: !!f.required, hint: String(f.hint || '').slice(0, 200) };
    if (HAS_OPTS.includes(f.type)) nf.options = (Array.isArray(f.options) && f.options.length ? f.options : nf.options).map(x => String(x).slice(0, 80)).slice(0, 20);
    fields.push(nf);
  }
  return { title: String(spec.title || 'Yangi soʻrovnoma').slice(0, 120), desc: String(spec.desc || '').slice(0, 500), status: 'draft', fields, version: 1, roles: ['student'], floors: [], deadline: 0, maxPer: 1, ownerUid: user?.uid || '', ownerName: user?.name || '', deleted: false };
}
export function ratingSurvey(title) {
  return { title, desc: 'Fikringiz biz uchun muhim.', fields: [{ type: 'autoRoom', label: 'Xona raqami' }, { type: 'rating', label: 'Baholang (1 — yomon, 5 — a’lo)', required: true }, { type: 'textarea', label: 'Qoʻshimcha izoh' }] };
}

export default function forms(ctx) {
  setTitle('Soʻrovnomalar');
  return ctx.S.user.role === 'admin' ? adminView(ctx) : userView(ctx);
}

// ---------------- Formani chizish va tekshirish (hamma uchun) ----------------
export function renderForm(f, u, preset = {}) {
  const vals = { ...preset }, els = {}, wrap = h('div', { class: 'form' });
  const auto = t => t === 'autoName' ? u.name : t === 'autoRoom' ? u.room || '—' : u.floor ? String(u.floor) : '—';
  function show(fd) { if (!fd.showIf?.field) return true; const v = vals[fd.showIf.field]; return Array.isArray(v) ? v.includes(fd.showIf.eq) : String(v ?? '') === String(fd.showIf.eq); }
  function control(fd) {
    const set = v => { vals[fd.id] = v; relayout(); };
    switch (fd.type) {
      case 'text': case 'phone': case 'email': case 'number': case 'date': case 'time':
        return inp({ type: { text: 'text', phone: 'tel', email: 'email', number: 'number', date: 'date', time: 'time' }[fd.type], placeholder: fd.placeholder || '', maxlength: fd.max || null, value: vals[fd.id] ?? '', oninput: e => { vals[fd.id] = e.target.value; }, onchange: () => relayout() });
      case 'textarea': return area({ placeholder: fd.placeholder || '', maxlength: fd.max || 1000, value: vals[fd.id] ?? '', oninput: e => { vals[fd.id] = e.target.value; } });
      case 'daterange': { const r = vals[fd.id] || (vals[fd.id] = { from: '', to: '' }); return h('div', { class: 'form-2' }, inp({ type: 'date', value: r.from, onchange: e => { r.from = e.target.value; } }), inp({ type: 'date', value: r.to, onchange: e => { r.to = e.target.value; } })); }
      case 'select': return sel([['', 'Tanlang'], ...fd.options.map(o => [o, o])], vals[fd.id] ?? '', { onchange: e => set(e.target.value) });
      case 'radio': return h('div', { class: 'stack-s' }, fd.options.map(o => h('label', { class: 'check' }, h('input', { type: 'radio', name: f.id + fd.id, checked: vals[fd.id] === o, onchange: () => set(o) }), h('span', null, o))));
      case 'checkbox': return h('div', { class: 'stack-s' }, fd.options.map(o => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: (vals[fd.id] || []).includes(o), onchange: e => { const a = new Set(vals[fd.id] || []); e.target.checked ? a.add(o) : a.delete(o); vals[fd.id] = [...a]; relayout(); } }), h('span', null, o))));
      case 'confirm': return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!vals[fd.id], onchange: e => set(e.target.checked) }), h('span', null, fd.hint || fd.label));
      case 'rating': return h('div', { class: 'stars' }, [1, 2, 3, 4, 5].map(n => h('button', { type: 'button', class: n <= (vals[fd.id] || 0) ? 'on' : '', 'aria-label': `${n} baho`, onclick: () => set(n) }, icon('star'))));
      case 'image': case 'file': {
        const info = h('span', { class: 'small muted' }, vals[fd.id] ? 'Yuklangan' : 'Tanlanmagan');
        return h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => pickFile(fd.type === 'image' ? 'image/*' : 'application/pdf', async file => {
          try { if (fd.type === 'image') vals[fd.id] = { name: file.name, data: await compress(file, { side: 900, limit: 160000 }) }; else { if (file.size > (fd.maxKB || 150) * 1000) return toast(`Fayl ${fd.maxKB || 150} KB dan kichik boʻlsin.`, 'bad'); vals[fd.id] = { name: file.name, data: await readDataURL(file) }; } info.textContent = file.name; }
          catch (e) { toast(e.message || errMsg(e), 'bad'); } }) }, icon('upload'), fd.type === 'image' ? 'Rasm tanlash' : 'Fayl tanlash'), info);
      }
      default: return h('div', { class: 'readonly' }, auto(fd.type));
    }
  }
  function relayout() {
    for (const fd of f.fields) if (els[fd.id]) els[fd.id].hidden = !show(fd);
  }
  for (const fd of f.fields) {
    const c = control(fd);
    els[fd.id] = fd.type === 'confirm' ? h('div', { class: 'field' }, c) : field(fd.label + (fd.required ? ' *' : ''), c, fd.hint && fd.type !== 'confirm' ? fd.hint : '');
    wrap.append(els[fd.id]);
  }
  relayout();
  function value() {
    const a = {}, labels = {};
    for (const fd of f.fields) {
      if (!show(fd)) continue;
      let v = AUTO.includes(fd.type) ? auto(fd.type) : vals[fd.id];
      const empty_ = v == null || v === '' || (Array.isArray(v) && !v.length) || (fd.type === 'daterange' && !(v?.from && v?.to)) || (fd.type === 'confirm' && !v);
      if (empty_) { if (fd.required) return { error: `«${fd.label}» toʻldirilishi shart.` }; continue; }
      if (fd.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) return { error: `«${fd.label}»: elektron pochta notoʻgʻri.` };
      if (fd.type === 'phone' && String(v).replace(/\D/g, '').length < 7) return { error: `«${fd.label}»: telefon notoʻgʻri.` };
      if (fd.type === 'daterange' && v.to < v.from) return { error: `«${fd.label}»: oxirgi sana avvalgisidan keyin boʻlsin.` };
      if (fd.type === 'number') { v = +v; if (!isFinite(v)) return { error: `«${fd.label}»: raqam kiriting.` }; }
      a[fd.id] = v; labels[fd.id] = fd.label;
    }
    return { a, labels };
  }
  return { el: wrap, value };
}

// ---------------- Foydalanuvchi: ochiq formalar ----------------
function userView({ S, api }) {
  const u = S.user, box = h('div', null, loading(2));
  let list = [], mine = {};
  const stop = api.gwatch('forms', [['status', '==', 'open']], async l => {
    list = l.filter(f => !f.deleted && (f.roles || ['student']).includes(u.role) && (!(f.floors || []).length || f.floors.includes(u.floor)) && (!f.deadline || f.deadline > Date.now()));
    for (const f of list) mine[f.id] = (await api.glist(`forms/${f.id}/answers`, [['uid', '==', u.uid]]).catch(() => [])).length;
    draw();
  }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))));
  function draw() {
    clear(box, list.length ? h('div', { class: 'stack' }, list.map(f => { const done = mine[f.id] || 0, left = (f.maxPer || 1) - done;
      return h('section', { class: 'card card-b row between' }, h('div', null, h('b', null, f.title), f.desc ? h('div', { class: 'small muted' }, f.desc) : null, f.deadline ? h('div', { class: 'small muted' }, `Muddat: ${fmtDT(f.deadline)}`) : null),
        left > 0 ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => fill(f) }, 'Toʻldirish') : pill('Javob berilgan', 'green')); })) : empty('Hozir toʻldiriladigan soʻrovnoma yoʻq', 'Tarbiyachi yangisini ochganda shu yerda chiqadi.'));
  }
  function fill(f) {
    const r = renderForm(f, u), b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Yuborish');
    const m = modal({ title: f.title, wide: true, body: h('div', { class: 'stack' }, f.desc ? h('p', null, f.desc) : null, r.el), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
    b.onclick = () => busy(b, async () => {
      const v = r.value(); if (v.error) return toast(v.error, 'bad');
      const n = (mine[f.id] || 0) + 1;
      try { await api.gset(`forms/${f.id}/answers`, `${u.uid}_${n}`, { uid: u.uid, name: u.name, room: u.room || '', floor: u.floor || 0, v: f.version || 1, a: v.a, labels: v.labels, at: api.NOW }); }
      catch (e) { throw e.code === 'permission-denied' ? new Error('Soʻrovnoma yopilgan yoki javob limiti tugagan.') : e; }
      mine[f.id] = n; m.close(); toast('Javobingiz qabul qilindi'); draw();
    });
  }
  return { el: h('div', { class: 'narrow stack' }, pageHead('Soʻrovnomalar va arizalar'), box), stop };
}

// ---------------- Tarbiyachi ----------------
function adminView({ S, api }) {
  let list = [], tab = 'open', staffNames = S.staff?.names || {};
  const box = h('div', null, loading(2)), bar = h('div');
  const stop = api.gwatch('forms', [], l => { list = l.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))));
  function draw() {
    const g = { open: list.filter(f => !f.deleted && f.status === 'open'), draft: list.filter(f => !f.deleted && (f.status === 'draft' || f.status === 'closed')), archived: list.filter(f => !f.deleted && f.status === 'archived'), trash: list.filter(f => f.deleted) };
    clear(bar, tabsBar([['open', `Ochiq (${g.open.length})`], ['draft', `Qoralama/yopiq (${g.draft.length})`], ['archived', 'Arxiv'], ['trash', 'Savatcha']], tab, k => { tab = k; draw(); }));
    clear(box, g[tab].length ? h('div', { class: 'stack' }, g[tab].map(card)) : h('div', { class: 'card' }, empty('Soʻrovnoma yoʻq', tab === 'open' ? 'Yangisini yaratish uchun yuqoridagi «Yangi forma» tugmasini bosing.' : 'Bu boʻlimda yozuv yoʻq.')));
  }
  async function patch(f, p, label) { const before = Object.fromEntries(Object.keys(p).map(k => [k, f[k] ?? null])); await api.gupdate('forms', f.id, { ...p, updatedAt: api.NOW }); await track(api, S, { area: 'Soʻrovnomalar', label: `${f.title}: ${label}`, path: 'forms', id: f.id, before, after: p }); }
  function card(f) {
    const [txt, col] = FORM_ST[f.status] || ['', 'gray'];
    return h('section', { class: 'card card-b stack' }, h('div', { class: 'row between' }, h('b', null, f.title), pill(txt, col)), h('div', { class: 'small muted' }, `${f.fields?.length || 0} savol, v${f.version || 1}${f.ownerName ? ', mas’ul: ' + f.ownerName : ''}${f.deadline ? ', muddat: ' + fmtDate(f.deadline) : ''}`),
      h('div', { class: 'row' }, f.deleted ? h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.gupdate('forms', f.id, { deleted: false, updatedAt: api.NOW })).then(() => toast('Tiklandi')) }, 'Tiklash') : [
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => builder(f) }, icon('edit'), 'Tahrirlash'),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => answers(f) }, icon('list'), 'Javoblar'),
        f.status !== 'open' && f.status !== 'archived' ? h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => patch(f, { status: 'open' }, 'e’lon qilindi')).then(() => toast('E’lon qilindi')) }, 'E’lon qilish') : null,
        f.status === 'open' ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => patch(f, { status: 'closed' }, 'yopildi')) }, 'Vaqtincha yopish') : null,
        f.status !== 'archived' ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => patch(f, { status: 'archived' }, 'arxivlandi')) }, 'Arxivlash') : h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => patch(f, { status: 'draft' }, 'arxivdan chiqarildi')) }, 'Qaytarish'),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: e => busy(e.currentTarget, () => api.gadd('forms', { ...f, id: undefined, title: f.title + ' (nusxa)', status: 'draft', version: 1, createdAt: api.NOW, updatedAt: api.NOW }).then(() => toast('Nusxa yaratildi'))) }, icon('copy')),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => preview(f) }, 'Koʻrish'),
        dangerBtn('Savatchaga', () => api.gupdate('forms', f.id, { deleted: true, status: 'closed', updatedAt: api.NOW }).then(() => toast('Savatchaga olindi')), 'btn btn-danger btn-sm')]));
  }
  function preview(f) { const r = renderForm(f, S.user); const m = modal({ title: `${f.title} (koʻrinishi)`, wide: true, body: h('div', { class: 'stack' }, null, r.el), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] }); }

  // ----- Konstruktor -----
  function builder(f0) {
    const f = f0 ? structuredClone(f0) : makeForm({ title: '', fields: [] }, S.user);
    const isNew = !f0, box2 = h('div', { class: 'stack' });
    const title = inp({ value: f.title, placeholder: 'Soʻrovnoma nomi', maxlength: 120 }), desc = area({ value: f.desc, maxlength: 500, placeholder: 'Tushuntirish (ixtiyoriy)', rows: 2 });
    const roles = new Set(f.roles || ['student']), floors = new Set(f.floors || []);
    const dl = inp({ type: 'date', value: f.deadline ? ymd(f.deadline) : '' }), mp = inp({ type: 'number', min: 1, max: 20, value: f.maxPer || 1 });
    const owner = sel([['', '— mas’ulsiz —'], ...Object.entries(staffNames).map(([id, n]) => [id, n])], f.ownerUid || '');
    const list2 = h('div', { class: 'stack' });
    function drawFields() {
      clear(list2, f.fields.length ? f.fields.map((fd, i) => h('div', { class: 'card card-b row between fb-row' },
        h('div', null, h('b', null, fd.label), fd.required ? ' *' : '', h('div', { class: 'small muted' }, FTYPES[fd.type], fd.showIf?.field ? ' (shartli)' : '')),
        h('div', { class: 'row' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Yuqoriga', disabled: !i, onclick: () => { [f.fields[i - 1], f.fields[i]] = [f.fields[i], f.fields[i - 1]]; drawFields(); } }, icon('left')),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Pastga', disabled: i === f.fields.length - 1, onclick: () => { [f.fields[i + 1], f.fields[i]] = [f.fields[i], f.fields[i + 1]]; drawFields(); } }, icon('right')),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => fieldDlg(fd) }, icon('edit')), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { f.fields.splice(i, 1); drawFields(); } }, icon('trash')))))
        : h('p', { class: 'muted' }, 'Savol yoʻq. Pastdan maydon qoʻshing.'));
    }
    const add = sel([['', '+ Maydon qoʻshish...'], ...Object.entries(FTYPES)], '', { onchange: e => { if (!e.target.value) return; const nf = newField(e.target.value, f.fields); f.fields.push(nf); e.target.value = ''; drawFields(); fieldDlg(nf); } });
    function fieldDlg(fd) {
      const lb = inp({ value: fd.label, maxlength: 120 }), hn = inp({ value: fd.hint || '', maxlength: 200 }), ph = inp({ value: fd.placeholder || '', maxlength: 80 }), rq = h('input', { type: 'checkbox', checked: !!fd.required });
      const mx = inp({ type: 'number', min: 0, value: fd.max || 0 }), op = area({ rows: 4, value: (fd.options || []).join('\n'), placeholder: 'Har qatorga bitta variant' }), kb = inp({ type: 'number', min: 10, max: 180, value: fd.maxKB || 150 });
      const others = f.fields.filter(x => x.id !== fd.id && HAS_OPTS.concat(['confirm', 'rating']).includes(x.type));
      const cf = sel([['', 'Doim koʻrinsin'], ...others.map(x => [x.id, `«${x.label}» ga qarab`])], fd.showIf?.field || ''), cv = inp({ value: fd.showIf?.eq ?? '', placeholder: 'qiymat (masalan: Ha)' });
      const b = h('button', { class: 'btn btn-primary', type: 'button' }, 'Tayyor');
      const m = modal({ title: FTYPES[fd.type], body: h('div', { class: 'form' }, field('Maydon nomi', lb), field('Tushuntirish', hn), !AUTO.includes(fd.type) && !HAS_OPTS.includes(fd.type) ? field('Namunaviy matn', ph) : null,
        HAS_OPTS.includes(fd.type) ? field('Variantlar', op) : null, ['text', 'textarea'].includes(fd.type) ? field('Belgilar soni (eng koʻpi)', mx) : null, ['file'].includes(fd.type) ? field('Fayl hajmi (KB, eng koʻpi 180)', kb) : null,
        !AUTO.includes(fd.type) ? h('label', { class: 'check' }, rq, h('span', null, 'Majburiy')) : null, others.length ? h('div', { class: 'form-2' }, field('Koʻrinish sharti', cf), field('Qiymat', cv)) : null),
        actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), b] });
      b.onclick = () => {
        if (SENSITIVE.test(lb.value)) return toast('Bunday maxfiy ma’lumot (parol, pasport, karta raqami va h.k.) soʻrovnoma orqali soʻralmaydi.', 'bad');
        Object.assign(fd, { label: lb.value.trim() || FTYPES[fd.type], hint: hn.value.trim(), placeholder: ph.value.trim(), required: rq.checked, max: +mx.value || 0, maxKB: +kb.value || 150 });
        if (HAS_OPTS.includes(fd.type)) { fd.options = op.value.split('\n').map(x => x.trim()).filter(Boolean); if (fd.options.length < 2) return toast('Kamida 2 ta variant yozing.', 'bad'); }
        fd.showIf = cf.value ? { field: cf.value, eq: cv.value.trim() } : null; m.close(); drawFields();
      };
    }
    drawFields();
    const roleBtns = h('div', { class: 'chips' }, [['student', 'Talabalar'], ['leader', 'Sardorlar'], ['tech', 'Ustalar'], ['cleaner', 'Tozalik']].map(([k, l]) => h('button', { class: 'chip' + (roles.has(k) ? ' on' : ''), type: 'button', onclick: e => { roles.has(k) ? roles.delete(k) : roles.add(k); e.currentTarget.classList.toggle('on'); } }, l)));
    const floorBtns = h('div', { class: 'chips' }, floorsOf(S.pub).map(n => h('button', { class: 'chip' + (floors.has(n) ? ' on' : ''), type: 'button', onclick: e => { floors.has(n) ? floors.delete(n) : floors.add(n); e.currentTarget.classList.toggle('on'); } }, `${n}-qavat`)));
    const save = async publish => {
      if (title.value.trim().length < 3) return toast('Forma nomini yozing.', 'bad'); if (!f.fields.length) return toast('Kamida bitta savol qoʻshing.', 'bad'); if (!roles.size) return toast('Kimga yuborilishini tanlang.', 'bad');
      const bad = f.fields.find(x => SENSITIVE.test(x.label)); if (bad) return toast(`«${bad.label}»: bunday maxfiy ma’lumot soʻralmaydi.`, 'bad');
      const data = { title: title.value.trim(), desc: desc.value.trim(), fields: f.fields, roles: [...roles], floors: [...floors], deadline: dl.value ? dayEnd(dl.value) : 0, maxPer: +mp.value || 1, ownerUid: owner.value, ownerName: staffNames[owner.value] || '' };
      if (isNew) { await api.gadd('forms', { ...data, status: publish ? 'open' : 'draft', version: 1, deleted: false, createdAt: api.NOW, updatedAt: api.NOW }); }
      else { const changed = JSON.stringify(f0.fields) !== JSON.stringify(data.fields); const next = { ...data, version: (f0.version || 1) + (changed ? 1 : 0), updatedAt: api.NOW, ...(publish ? { status: 'open' } : {}) };
        await api.gupdate('forms', f0.id, next); await track(api, S, { area: 'Soʻrovnomalar', label: `${data.title} tahrirlandi`, path: 'forms', id: f0.id, before: { title: f0.title, desc: f0.desc, fields: f0.fields, roles: f0.roles, floors: f0.floors, deadline: f0.deadline, maxPer: f0.maxPer, version: f0.version }, after: { title: next.title, desc: next.desc, fields: next.fields, roles: next.roles, floors: next.floors, deadline: next.deadline, maxPer: next.maxPer, version: next.version } }); }
      m.close(); toast(publish ? 'E’lon qilindi' : 'Saqlandi');
    };
    const b1 = h('button', { class: 'btn btn-ghost', type: 'button' }, 'Saqlash'), b2 = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash va e’lon qilish');
    b1.onclick = () => busy(b1, () => save(false)); b2.onclick = () => busy(b2, () => save(true));
    const prev = h('button', { class: 'btn btn-ghost', type: 'button' }, 'Koʻrinishi'); prev.onclick = () => preview({ ...f, title: title.value || 'Forma' });
    const m = modal({ title: isNew ? 'Yangi forma' : 'Formani tahrirlash', wide: true, body: h('div', { class: 'form' }, field('Nomi', title), field('Tushuntirish', desc),
      h('h3', null, 'Savollar'), list2, add, h('h3', null, 'Kimga va qachongacha'), field('Kimlarga koʻrinadi', roleBtns), field('Qavatlar (boʻsh qolsa, hammasi)', floorBtns), h('div', { class: 'form-2' }, field('Muddat (oxirgi kun)', dl), field('Bitta odam necha marta yubora oladi', mp)), field('Javoblarni koʻruvchi mas’ul xodim', owner, 'Tarbiyachidan tashqari faqat shu xodim javoblarni koʻradi (eksport faqat tarbiyachida).')), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish'), prev, b1, b2] });
  }

  // ----- Javoblar va statistika -----
  async function answers(f) {
    const wrap = h('div', { class: 'stack' }, loading(3)), m = modal({ title: `${f.title}: javoblar`, wide: true, body: wrap, actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] });
    let list3;
    try { list3 = (await api.glist(`forms/${f.id}/answers`, [])).sort((a, b) => b.at - a.at); } catch (e) { return clear(wrap, empty('Yuklab boʻlmadi', errMsg(e))); }
    const flds = f.fields, val = (a, fd) => { const v = a.a?.[fd.id]; return v == null ? '' : fd.type === 'daterange' ? `${v.from} – ${v.to}` : Array.isArray(v) ? v.join(', ') : (fd.type === 'image' || fd.type === 'file') ? '[fayl]' : fd.type === 'confirm' ? 'Ha' : String(v); };
    const head = ['Sana', 'Ism', 'Xona', ...flds.map(x => x.label)], rows = list3.map(a => [fmtDT(a.at), a.name, a.room, ...flds.map(fd => val(a, fd))]);
    const stats = flds.filter(fd => [...HAS_OPTS, 'rating'].includes(fd.type)).map(fd => {
      if (fd.type === 'rating') { const vs = list3.map(a => a.a?.[fd.id]).filter(Boolean); const cnt = [1, 2, 3, 4, 5].map(n => [String(n), vs.filter(x => x === n).length]); return h('div', { class: 'stack-s' }, h('b', null, fd.label), h('div', { class: 'small' }, `Oʻrtacha: ${vs.length ? (vs.reduce((s, x) => s + x, 0) / vs.length).toFixed(2) : '—'} (${vs.length} ta)`), bars(cnt)); }
      const cnt = fd.options.map(o => [o, list3.filter(a => { const v = a.a?.[fd.id]; return Array.isArray(v) ? v.includes(o) : v === o; }).length]); return h('div', { class: 'stack-s' }, h('b', null, fd.label), bars(cnt));
    });
    clear(wrap, h('div', { class: 'row between' }, h('b', null, `${list3.length} ta javob`), h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => exportCSV('forma-javoblari', head, rows) }, icon('download'), 'CSV'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => exportXLS('forma-javoblari', [{ name: 'Javoblar', head, rows }]) }, icon('download'), 'Excel'))),
      stats.length ? h('div', { class: 'stack' }, stats) : null, table(head, rows.slice(0, 60), 'Javob yoʻq'), rows.length > 60 ? h('p', { class: 'muted small' }, `Koʻrsatilgan 60 / ${rows.length}. Eksport hammasini oladi.`) : null);
  }
  const newBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => builder() }, icon('plus'), 'Yangi forma');
  return { el: h('div', { class: 'stack' }, pageHead('Soʻrovnomalar', newBtn), bar, box), stop };
}
