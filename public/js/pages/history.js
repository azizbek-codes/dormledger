// Oʻzgarishlar tarixi, ortga qaytarish (rollback) va oʻchirilganlar savatchasi.
// Ortga qaytarish tarixni oʻchirmaydi: u yangi yozuv sifatida qoʻshiladi. Faqat oʻzgargan maydonlar qaytariladi,
// shuning uchun undan keyin kiritilgan boshqa foydali oʻzgarishlar yoʻqolmaydi. Keyinroq oʻzgargan maydon boʻlsa, tarbiyachidan soʻraladi.
import { h, clear } from '../core/dom.js';
import { histBox, trashBox, isPower } from './bin.js';
import { icon } from '../core/icons.js';
import { loading, empty, toast, busy, note, setTitle, modal, dangerBtn, errMsg, pageHead } from '../core/ui.js';
import { tabsBar, pill, fmtDT, sel } from './kit.js';
import { INV_STATE, STATES } from './rooms.js';

const KEYS = { state: 'Holati', status: 'Holati', note: 'Izoh', showFree: 'Talabalarga koʻrinadi', floors: 'Qavatlar', rooms: 'Xonalar', name: 'Nomi', title: 'Nomi', cat: 'Turi', qty: 'Soni', floor: 'Qavat', room: 'Xona', owner: 'Mas’ul', value: 'Qiymati', photo: 'Rasm', repairs: 'Ta’mirlar', moves: 'Koʻchirishlar', deleted: 'Savatchada', holderName: 'Kimda', holderRid: 'Kimda', acquired: 'Qabul qilingan', code: 'Raqam',
  year: 'Oʻquv yili', total: 'Jami summa', dues: 'Toʻlov muddatlari', requisites: 'Rekvizitlar', discount: 'Imtiyoz', discountNote: 'Imtiyoz sababi', fields: 'Savollar', roles: 'Kimlarga', deadline: 'Muddat', desc: 'Tavsif', version: 'Nusxa', maxPer: 'Bir kishidan', days: 'Kunlar', start: 'Boshlanishi', end: 'Tugashi', len: 'Davomiyligi, daqiqa', breaks: 'Tanaffus', max: 'Kuniga', off: 'Dam olish kunlari', busy: 'Band vaqtlar', horizon: 'Necha kun oldin' };
const ST_ALL = { open: 'Ochiq', closed: 'Yopilgan', draft: 'Qoralama', archived: 'Arxivda', active: 'Faol', left: 'Chiqib ketgan', confirmed: 'Tasdiqlangan', pending: 'Tekshiruvda', rejected: 'Rad etilgan' };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export default function history({ S, api }) {
  setTitle('Oʻzgarishlar tarixi');
  let tab = 'log', list = [], trash = [], area = '', extra = null;
  const box = h('div', null, loading(3)), bar = h('div');
  const stops = [api.gwatch('changes', [], l => { list = l.sort((a, b) => b.at - a.at); const done = new Set(l.map(x => x.revertOf).filter(Boolean)); for (const x of list) x.reverted ||= done.has(x.id); if (!extra) draw(); }, e => clear(box, empty('Yuklab boʻlmadi', errMsg(e))), { order: ['at', 'desc'], limit: 150 })];
  async function loadTrash() {
    const [inv, frm] = await Promise.all([api.glist('inventory', [['deleted', '==', true]]).catch(() => []), api.glist('forms', [['deleted', '==', true]]).catch(() => [])]);
    trash = [...inv.map(x => ({ ...x, kind: 'inventory', title: `${x.name} (${x.code || ''})`, label: 'Jihoz' })), ...frm.map(x => ({ ...x, kind: 'forms', title: x.title, label: 'Soʻrovnoma' }))];
    draw();
  }
  loadTrash();
  function draw() {
    clear(bar, tabsBar([['log', 'Oʻzgarishlar'], ...(isPower(S.user) ? [['full', 'Toʻliq tarix'], ['bin', 'Oʻchirilgan yozuvlar']] : []), ['trash', `Savatcha (${trash.length})`]], tab, k => { tab = k; if (k === 'trash') loadTrash(); draw(); }));
    extra?.stop(); extra = tab === 'full' ? histBox(api, { one: true }) : tab === 'bin' ? trashBox(api) : null;
    clear(box, extra ? h('div', { class: 'card' }, extra.el) : tab === 'log' ? logView() : trashView());
  }
  function logView() {
    const areas = [...new Set(list.map(x => x.area))];
    const rows = list.filter(x => !area || x.area === area).slice(0, 150);
    return h('div', { class: 'stack' }, h('div', { class: 'filters' }, sel([['', 'Barcha boʻlimlar'], ...areas.map(a => [a, a])], area, { onchange: e => { area = e.target.value; draw(); } })),
      rows.length ? rows.map(x => h('section', { class: 'card card-b row between' },
        h('div', null, h('b', null, x.label), h('div', { class: 'small muted' }, `${x.area}, ${x.byName || ''}, ${fmtDT(x.at)}`), x.reason ? h('div', { class: 'small' }, 'Sabab: ', x.reason) : null, x.reverted ? pill('ortga qaytarilgan', 'gray') : null),
        h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => detail(x) }, 'Farqi'), !x.reverted ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => revert(x) }, icon('undo'), 'Ortga') : null))) : empty('Hali oʻzgarish yozilmagan', 'Sozlama, xona yoki jihoz oʻzgartirilganda kim va qachon qilgani shu yerda qoladi.'));
  }
  // Oldin/keyin: ichki kalit va kodlar oʻzbekcha nomga oʻgiriladi, katta roʻyxatlar soni bilan koʻrsatiladi
  const val = (k, v) => v == null || v === '' ? '—' : typeof v === 'boolean' ? (v ? 'ha' : 'yoʻq') : Array.isArray(v) ? `${v.length} ta` : typeof v === 'object' ? `${Object.keys(v).length} ta` : k === 'state' ? INV_STATE[v] || STATES[v] || v : ['date', 'deadline', 'at', 'acquired'].includes(k) && +v > 1e11 ? fmtDT(+v) : k === 'status' ? ST_ALL[v] || v : String(v);
  const pretty = s => { let v; try { v = JSON.parse(s); } catch { return String(s); } if (v == null) return '—'; if (Array.isArray(v)) return `${v.length} ta yozuv`; if (typeof v !== 'object') return String(v); return Object.entries(v).map(([k, x]) => `${KEYS[k] || 'Boshqa ma’lumot'}: ${val(k, x)}`).join('\n') || '—'; };
  function detail(x) {
    const m = modal({ title: x.label, wide: true, body: h('div', { class: 'form-2' }, h('div', null, h('b', null, 'Oldin'), h('pre', { class: 'req' }, pretty(x.before))), h('div', null, h('b', null, 'Keyin'), h('pre', { class: 'req' }, pretty(x.after)))), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] });
  }
  async function current(x) {
    if (x.kind === 'cats') return new Promise(r => { const s = api.watchCats(v => { r(v); setTimeout(() => s()); }); });
    if (x.kind === 'dir') return new Promise(r => { const s = api.watchDirectory(v => { r(v); setTimeout(() => s()); }); });
    if (x.kind === 'att') return new Promise(r => { const s = api.watchAttCfg(v => { r(v); setTimeout(() => s()); }); });
    const d = await api.gget(x.tpath, x.tid); const keys = Object.keys(JSON.parse(x.before || '{}') || {}); return Object.fromEntries(keys.map(k => [k, d?.[k] ?? null]));
  }
  async function revert(x) {
    let cur; try { cur = await current(x); } catch (e) { return toast(errMsg(e), 'bad'); }
    const after = JSON.parse(x.after), before = JSON.parse(x.before);
    const changedSince = !same(cur, after) && !(x.kind === 'cats' && same(cur.map?.(c => c.id), after?.map?.(c => c.id)) && same(cur, after));
    const go = async () => {
      if (x.kind === 'cats') await api.saveCats(before, `Ortga qaytarildi: ${x.label}`);
      else if (x.kind === 'dir') await api.saveDirectory(before, `Ortga qaytarildi: ${x.label}`);
      else if (x.kind === 'att') await api.saveAttCfg(before);
      else {
        const vals = Object.fromEntries(Object.entries(before).map(([k, v]) => [k, v === null ? api.DEL : v]));
        if (x.tpath === 'config') await api.gset(x.tpath, x.tid, vals, true); else await api.gupdate(x.tpath, x.tid, { ...vals, updatedAt: api.NOW });
        await api.logChange({ area: x.area, label: `Ortga qaytarildi: ${x.label}`, kind: x.kind || 'doc', path: x.tpath, id: x.tid, before: cur, after: before, revertOf: x.id });
      }
      toast('Ortga qaytarildi');
    };
    const m = modal({ title: 'Ortga qaytarish', body: h('div', { class: 'stack' }, h('p', null, h('b', null, x.label)),
      changedSince ? note('warn', 'alert', 'Bu oʻzgarishdan keyin shu maydonlar yana oʻzgartirilgan. Qaytarsangiz, keyingi oʻzgarish ham bekor boʻladi.') : note('ok', 'info', 'Faqat shu oʻzgarish qaytariladi. Boshqa maydonlarga tegilmaydi.'),
      h('p', { class: 'small muted' }, 'Tarixda qoladi.')), actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), h('button', { class: 'btn btn-primary', type: 'button', onclick: e => busy(e.currentTarget, async () => { await go(); m.close(); }) }, 'Qaytarish')] });
  }
  function trashView() {
    return trash.length ? h('div', { class: 'stack' }, trash.map(x => h('section', { class: 'card card-b row between' }, h('div', null, h('b', null, x.title), h('div', { class: 'small muted' }, `${x.label}, oʻchirilgan: ${fmtDT(x.deletedAt || x.updatedAt)}`)),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-ok btn-sm', type: 'button', onclick: e => busy(e.currentTarget, async () => { await api.gupdate(x.kind, x.id, { deleted: false, updatedAt: api.NOW }); await loadTrash(); toast('Tiklandi'); }) }, 'Tiklash'),
        isPower(S.user) ? dangerBtn('Butunlay oʻchirish', async () => { await api.gdel(x.kind, x.id); await loadTrash(); toast('Butunlay oʻchirildi'); }, 'btn btn-danger btn-sm') : null)))) : empty('Savatcha boʻsh', 'Oʻchirilgan jihozlar va formalar shu yerda 30 kun saqlanadi, kerak boʻlsa tiklaysiz.');
  }
  return { el: h('div', { class: 'stack' }, pageHead('Oʻzgarishlar tarixi'), bar, box,
    null), stop: () => { extra?.stop(); stops.forEach(s => s?.()); } };
}
