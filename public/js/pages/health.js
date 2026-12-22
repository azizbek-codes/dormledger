// Tizim salomatligi. MUHIM CHEKLOV: bepul tarifda serverda ishlaydigan monitoring yoʻq. Tekshiruv faqat tarbiyachi sayt ochiq turganda
// (kirganda va shu sahifada) bajariladi; sayt yopiq boʻlsa, hech kim kuzatmaydi. Firestore/Hosting ning haqiqiy kunlik oʻqish-yozish
// hisobini faqat Firebase konsoli koʻrsatadi: bu yerda hujjatlar sonidan taxminiy hisob beriladi.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { loading, toast, busy, note, setTitle, errMsg, pageHead } from '../core/ui.js';
import { aiCooldown } from '../data/agent.js';
import { hm, tkDate } from '../data/model.js';
import { pill, fmtDT, ymd, download } from './kit.js';

const COL = { green: 'Normal', amber: 'E’tibor kerak', red: 'Jiddiy muammo', gray: 'Tekshirib boʻlmadi' };
const GIB = 1024 ** 3;
// Hujjat soni → taxminiy hajm (bayt). Rasmlar alohida hisoblanadi.
const AVG = { users: 1200, residents: 400, requests: 2500, attendance: 6000, payments: 150000, leaves: 1500, inventory: 20000, secret: 60000, forms: 4000, changes: 5000, moves: 300, errlog: 400, cleanChecks: 300, appts: 500, feeAcc: 400 };
const PHOTO = 200000;

export async function collect(api, S) {
  const out = [], push = (key, title, color, msg, extra = {}) => out.push({ key, title, color, msg, ...extra });
  // 1. Baza bilan aloqa
  const t0 = performance.now();
  try { await api.gget('config', 'public'); const ms = Math.round(performance.now() - t0); push('db', 'Ma’lumotlar bazasi', ms < 1500 ? 'green' : 'amber', ms < 1500 ? `Ulanish normal (${ms} ms).` : `Baza sekin javob bermoqda (${ms} ms). Internetingizni tekshiring yoki birozdan keyin qayta urinib koʻring.`); }
  catch (e) { push('db', 'Ma’lumotlar bazasi', navigator.onLine ? 'red' : 'gray', navigator.onLine ? `Bazaga ulanib boʻlmadi: ${errMsg(e)}. Ma’lumot saqlanmasligi mumkin.` : 'Internet yoʻq, shuning uchun tekshirib boʻlmadi.'); }
  // 2. Vaqt
  const skew = Math.abs(api.now() - Date.now());
  push('clock', 'Qurilma soati', skew < 3e5 ? 'green' : 'amber', skew < 3e5 ? 'Soat toʻgʻri.' : `Qurilma soati serverdan ${Math.round(skew / 6e4)} daqiqa farq qiladi. Davomat vaqtlari server soati boʻyicha hisoblanadi, lekin soatni toʻgʻrilash tavsiya etiladi.`);
  // 3. Xatolar
  try {
    const day = tkDate(Date.now()), errs = await api.glist('errlog', [['day', '==', day]]), by = {};
    errs.forEach(e => { by[e.kind] = (by[e.kind] || 0) + 1; });
    push('err', 'Sahifalardagi xatolar (bugun)', !errs.length ? 'green' : errs.length < 6 ? 'amber' : 'red', !errs.length ? 'Bugun xato qayd etilmagan.' : `${errs.length} ta xato qayd etilgan: ${Object.entries(by).map(([k, v]) => `${KIND[k] || k} — ${v}`).join(', ')}. Pastdagi roʻyxatda tafsilot bor.`, { errs });
  } catch (e) { push('err', 'Sahifalardagi xatolar', 'gray', 'Xatolar jurnalini oʻqib boʻlmadi.'); }
  // 4. Yuborilmagan ma’lumot
  const q = Object.keys(localStorage).filter(k => k.startsWith('sd_late_q_')).length, drafts = Object.keys(localStorage).filter(k => k.startsWith('sd_att_draft_')).length;
  let late = [];
  try { late = (await api.glist('attLate', [])).filter(x => !x.done); } catch { }
  push('unsent', 'Yuborilmagan davomat', late.length || q ? 'amber' : 'green', late.length ? `${late.length} ta kechikkan davomat soʻrovi tekshiruvingizni kutmoqda («Davomat» boʻlimi).` : q ? `Bu qurilmada ${q} ta davomat internet qaytishini kutmoqda.` : drafts ? `Bu qurilmada ${drafts} ta davomat qoralamasi bor (hali yuborilmagan boʻlishi mumkin).` : 'Yuborilmagan davomat yoʻq.');
  // 5. Hajm (taxminiy)
  try {
    const keys = Object.keys(AVG), counts = await Promise.all(keys.map(k => api.gcount(k, []).catch(() => 0)));
    const cnt = Object.fromEntries(keys.map((k, i) => [k, counts[i]]));
    let bytes = keys.reduce((s, k) => s + cnt[k] * AVG[k], 0) + cnt.requests * 0.8 * PHOTO;
    const pct = Math.min(100, Math.round(bytes * 100 / GIB)), level = pct >= 95 ? 3 : pct >= 85 ? 2 : pct >= 70 ? 1 : 0;
    push('size', 'Bepul xotira (taxminiy)', ['green', 'amber', 'amber', 'red'][level], `Taxminan ${pct}% band (1 GiB dan ~${(bytes / 1048576).toFixed(0)} MB). ${level ? (level === 1 ? 'Eski rasmlarni arxivlash va hisobotlarni yuklab olib saqlash vaqti keldi.' : 'Limitga yaqin: zaxira oling va eski ma’lumotni arxivlang.') : 'Hozircha bemalol.'} Aniq raqam faqat Firebase konsolida koʻrinadi.`, { pct, level, cnt });
  } catch (e) { push('size', 'Bepul xotira (taxminiy)', 'gray', 'Hisoblab boʻlmadi.'); }
  // 6. Zaxira
  try {
    const b = await api.gget('config', 'backup'), age = b?.at ? (Date.now() - b.at) / 864e5 : null;
    push('backup', 'Zaxira nusxasi', age == null ? 'red' : age < 31 ? 'green' : 'amber', age == null ? 'Hali zaxira nusxasi olinmagan. Avtomatik zaxira bepul tarifda yoʻq: «Zaxira olish» tugmasi bilan qoʻlda oling.' : `Oxirgi zaxira: ${fmtDT(b.at)}${age >= 31 ? ' — bir oydan oshdi, yangisini oling.' : '.'} Zaxira avtomatik emas, qoʻlda olinadi.`);
  } catch { push('backup', 'Zaxira nusxasi', 'gray', 'Tekshirib boʻlmadi.'); }
  // 7. AI yordamchi
  let ai = {}; try { ai = await api.gget('config', 'ai'); } catch { }
  const cool = aiCooldown();
  push('ai', 'Tarbiyachi yordamchisi (AI)', !ai?.url ? 'gray' : cool ? 'amber' : 'green', !ai?.url ? 'AI ulanmagan: yordamchi oddiy rejimda ishlaydi. Bu normal.' : cool ? `AI ning bepul kunlik limiti tugagan, ${hm(cool)} (Toshkent) da qaytadi. Hozir oddiy rejim ishlayapti.` : 'AI ulangan va ishlayapti (oxirgi soʻrovlarda xato boʻlmagan).');
  // 8. Ilova
  const sw = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => null) : null;
  push('app', 'Ilova (PWA) va tarmoq', navigator.onLine ? (sw ? 'green' : 'amber') : 'amber', !navigator.onLine ? 'Hozir internet yoʻq: oʻzgarishlar qurilmada saqlanadi, internet qaytganda yuboriladi.' : sw ? 'Ilova rejimi tayyor: sayt oflayn ham ochiladi.' : 'Oflayn rejim hali yoqilmagan (sahifani qayta yuklang).');
  return out;
}
const KIND = { js: 'JavaScript xatosi', promise: 'bajarilmagan soʻrov', db: 'baza xatosi', img: 'rasm xatosi', net: 'tarmoq' };

export default function health({ S, api }) {
  setTitle('Tizim salomatligi');
  const box = h('div', null, loading(4));
  async function run() {
    clear(box, loading(4));
    const items = await collect(api, S), worst = items.some(x => x.color === 'red') ? 'red' : items.some(x => x.color === 'amber') ? 'amber' : items.every(x => x.color === 'gray') ? 'gray' : 'green';
    const errs = items.find(x => x.key === 'err')?.errs || [];
    clear(box, h('section', { class: 'card card-b row between health-top health-' + worst }, h('div', null, h('h2', null, { green: 'Tizim normal ishlamoqda', amber: 'E’tibor talab qiladigan masalalar bor', red: 'Jiddiy muammo aniqlandi', gray: 'Holatni tekshirib boʻlmadi' }[worst]), h('div', { class: 'small muted' }, `Tekshirildi: ${fmtDT(Date.now())}`)), pill(COL[worst], worst)),
      h('div', { class: 'stack' }, items.map(x => h('section', { class: 'card card-b row between' }, h('div', null, h('b', null, x.title), h('div', { class: 'small' }, x.msg)), pill(COL[x.color], x.color)))),
      errs.length ? h('section', { class: 'card card-b' }, h('h3', null, 'Bugungi xatolar'), h('ul', { class: 'plain' }, errs.slice(0, 20).map(e => h('li', { class: 'small' }, `${fmtDT(e.at)}, ${e.page || ''}, ${KIND[e.kind] || e.kind}: ${e.msg}`)))) : null,
      backupCard(),
      null);
  }
  function backupCard() {
    const b = h('button', { class: 'btn btn-primary', type: 'button' }, icon('download'), 'Zaxira olish (JSON)');
    b.onclick = () => busy(b, async () => { const n = await makeBackup(api, S); toast(`Zaxira yuklab olindi (${n} ta yozuv)`); run(); });
    return h('section', { class: 'card card-b stack' }, h('h3', null, 'Zaxira nusxasi'), h('p', { class: 'small' }, 'Barcha asosiy ma’lumotlar (talabalar, davomat, murojaatlar, toʻlovlar, jihozlar, formalar, sozlamalar) bitta faylga yigʻiladi. Fayl rasm va kvitansiya rasmlarisiz, shuning uchun hajmi kichik. Faylni kompyuteringizda va flesh-xotirada saqlang. Tiklash qoʻlda amalga oshiriladi (dasturchi yordami kerak boʻlishi mumkin).'), b);
  }
  run();
  return { el: h('div', { class: 'stack' }, pageHead('Tizim salomatligi', h('button', { class: 'btn btn-ghost', type: 'button', onclick: run }, icon('refresh'), 'Qayta tekshirish')), box) };
}

export async function makeBackup(api, S) {
  const w = p => new Promise((res, rej) => { const s = api[p.fn].call(api, ...p.args, v => { res(v); setTimeout(() => s?.()); }, rej); });
  const data = { exportedAt: new Date().toISOString(), project: 'smart-dormitory-uz', by: S.user.name, note: 'Rasm va kvitansiya rasmlari kiritilmagan.' };
  const cfg = {}; for (const id of ['public', 'cats', 'rooms', 'fees', 'reception', 'attendance', 'modules', 'invCats', 'ai']) cfg[id] = await api.gget('config', id).catch(() => null);
  data.config = cfg;
  data.users = (await w({ fn: 'watchUsers', args: [{}] }).catch(() => [])).map(({ photo, ...u }) => u);
  data.residents = await w({ fn: 'watchResidents', args: [{ status: null }] }).catch(() => []);
  data.requests = (await w({ fn: 'watchRequests', args: [{ scope: 'all', max: 5000 }] }).catch(() => []));
  data.attendance = await api.attRange('2000-01-01', '2999-12-31').catch(() => []);
  for (const c of ['leaves', 'inventory', 'payments', 'feeAcc', 'forms', 'moves', 'cleanChecks', 'changes', 'appts']) data[c] = (await api.glist(c, []).catch(() => [])).map(x => { const { receipt, photo, doc, evidence, ...r } = x; return r; });
  data.formAnswers = {};
  for (const f of data.forms) data.formAnswers[f.id] = (await api.glist(`forms/${f.id}/answers`, []).catch(() => [])).map(a => ({ ...a, a: Object.fromEntries(Object.entries(a.a || {}).map(([k, v]) => [k, v && v.data ? '[fayl]' : v])) }));
  const n = Object.values(data).reduce((s, v) => s + (Array.isArray(v) ? v.length : 0), 0);
  download(`zaxira-${ymd(Date.now())}.json`, JSON.stringify(data), 'application/json');
  await api.gset('config', 'backup', { at: Date.now(), by: S.user.name, n }).catch(() => {});
  return n;
}
