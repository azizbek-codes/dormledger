// Bosh sahifa: rolga qarab talaba, sardor, usta/tozalik yoki tarbiyachi paneli.
import { h, clear } from '../core/dom.js';
import { isLate, isOut } from './arizalar.js';
import { money } from './kit.js';
import { date as fmtDate, dateText } from '../core/fmt.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, reqItem, card, setTitle, pageHead, statRow } from '../core/ui.js';
import { OPEN, isOverdue, todayStart, reqGroup, checkBy, accountOf, DAY, can, reqNo, dutyDate, dayBase, floorsOf, hm, attWindows, gateSum } from '../data/model.js';
import { tasks } from './requests.js';
import dashboard from './admin-home.js';
import confidential from './confidential.js';
import univHome from './univ-home.js';
import { guardHome, studentGateCard } from './gate.js';
import { isUniv } from '../data/model.js';

export default function home(ctx) {
  const r = ctx.S.user.role;
  if (isUniv(ctx.S.user)) return univHome(ctx);
  if (r === 'ombud') return confidential(ctx);
  if (r === 'admin') return dashboard(ctx);
  if (r === 'binobon') return dashboard(ctx, { binobon: true });
  if (r === 'guard') return guardHome(ctx);
  if (r === 'tech' || r === 'cleaner') return tasks(ctx);
  if (r === 'leader') return leaderHome(ctx);
  return studentHome(ctx);
}

// Favqulodda yordam bloki: har bir rolda koʻrinadi
export function sosCard(S, { staff = true } = {}) {
  if (S.user && S.user.role !== 'student') return null; // faqat talabaga
  const em = S.pub?.emergency || [];
  return h('section', { class: 'card sos' },
    h('div', { class: 'card-h' }, h('h2', null, 'Favqulodda holatda'), icon('phone')),
    h('div', { class: 'card-b stack' },
      h('p', { class: 'small' }, h('b', null, 'Yongʻin, gaz hidi, tok urishi yoki sogʻliq uchun xavf boʻlsa, darhol qoʻngʻiroq qiling.')),
      em.length ? h('div', { class: 'sos-list' }, em.map(x => h('a', { class: 'sos-num', href: 'tel:' + x.phone }, h('b', null, x.phone), h('span', null, x.name))))
        : h('p', { class: 'small muted' }, 'Tarbiyachi hali favqulodda raqamlarni kiritmagan.'),
      staff ? contactsBox(S) : null)); // «Bogʻlanish» sahifasida xodimlar roʻyxatning oʻzida, takrorlanmaydi
}
// TTJ aloqalari: ism va raqam «Bogʻlanish» roʻyxatidan olinadi, shuning uchun hamma joyda bir xil
function contactsBox(S) {
  const box = h('div'), draw = () => { const dir = S.dir || [], ct = (S.pub?.contacts || []).map(c => { const d = dir.find(x => !x.floor && x.title === c.title); return d ? { ...c, name: d.name, phone: d.phone } : c; });
    clear(box, ct.length ? h('div', { class: 'contacts' }, h('div', { class: 'sec-title' }, 'TTJ xodimlari'), ct.map(c => h('div', { class: 'contact' }, h('div', null, h('div', { class: 'small muted' }, c.title), h('div', null, c.name || '—')),
      c.phone ? h('a', { class: 'btn btn-ghost btn-sm nowrap', href: 'tel:' + c.phone.replace(/[^\d+]/g, '') }, c.phone) : null))) : null); };
  draw(); if (!(S.dir || []).length) addEventListener('sd:dir', draw, { once: true });
  return box;
}


// Talaba uchun «Nima qilishim kerak»: muddati bor ishlar tepada. Hech narsa boʻlmasa, blok bitta qatordan iborat.
function studentTodo({ S, api }, box) {
  let noFace = false; try { noFace = !!api.myGate?.().noFace; } catch { }
  const u = S.user, d = { reqs: null, leaves: null, fees: null, acc: null, pays: null };
  const draw = () => {
    if (!d.reqs || !d.leaves) return; const now = Date.now(), l = [];
    if (d.fees?.total && d.pays) { const c = accountOf(d.fees, d.acc ? [d.acc] : [], d.pays, { rid: u.residentId, uid: u.uid }), wait = d.pays.some(p => p.status === 'pending');
      if (c.overdue) l.push(wait ? [3, `Kvitansiyangiz tekshirilmoqda`, `muddati oʻtgan toʻlov ${money(c.overdue)}`, '#/payments', ['Kutilmoqda', 'gray']] : [1, `Toʻlov muddati oʻtgan: ${money(c.overdue)}`, c.next ? `muddat ${fmtDate(c.next.date)} edi` : '', '#/payments', ['Darhol', 'red']]);
      else if (c.next && c.next.date - now < 14 * DAY) l.push([2, `Keyingi toʻlov: ${money(c.next.amount)}`, `${fmtDate(c.next.date)} gacha`, '#/payments', ['Yaqinda', 'amber']]); }
    for (const x of d.leaves) { if (isLate(x, now)) l.push([0, 'TTJga qaytish muddati oʻtdi', `muddat ${dateText(x.to)} edi`, '#/leaves', ['Darhol', 'red']]); else if (isOut(x, now)) l.push([1, `TTJga qaytish: ${dateText(x.to)} gacha`, x.purpose, '#/leaves', ['Muddat', 'amber']]); else if (x.status === 'info') l.push([1, 'Dekan arizangizni tuzatishga qaytardi', x.deanNote || '', '#/leaves', ['Tuzatish', 'amber']]); }
    // Face ID: qayerda oʻtkazilishini tarbiyachi sozlamada yozadi (S.pub.facePlace); yozilmagan boʻlsa — kimdan soʻrash
    if (noFace) l.push([1, 'Face ID roʻyxatdan oʻtkazilmagan', S.pub?.facePlace ? `Qayerda: ${S.pub.facePlace}` : 'Joyi va vaqtini tarbiyachidan soʻrang', '#/contacts', ['Tarbiyachi bilan bogʻlanish', 'act']]);
    for (const r of d.reqs) if (can(u, 'confirm', r)) l.push([2, `Ish bajarildi, tasdiqlang: ${r.title}`, `${reqNo(r)}, javob ${dateText(checkBy(r))} gacha`, '#/r/' + r.id, ['Tasdiqlash', 'amber']]);
    l.sort((a, b) => a[0] - b[0]);
    clear(box, l.length ? h('div', { class: 'today-list' }, l.map(([, t, sub, href, p]) => h('div', { class: 'today-i' }, h('a', { class: 'today-t', href }, h('b', null, t), sub ? h('span', { class: 'small muted' }, sub) : null), h('span', { class: p[1] === 'act' ? 'btn btn-ghost btn-sm' : 'pill pill-' + p[1] }, p[0])))) : h('p', { class: 'muted card-b' }, 'Hozir bajariladigan ish yoʻq'));
  };
  const off = () => {}, set = (k, f = x => x) => v => { d[k] = f(v); draw(); };
  const stops = [api.watchLeaves(set('leaves')), api.gdoc('config', 'fees', set('fees'), off), api.gwatch('feeAcc', [['uid', '==', u.uid]], set('acc', l => l[0] || null), off), api.gwatch('payments', [['uid', '==', u.uid]], set('pays'), off)];
  return { reqs: set('reqs'), stop: () => stops.forEach(s => s?.()) };
}

function studentHome(ctx) {
  const { S, api } = ctx;
  const u = S.user;
  setTitle('Bosh sahifa');
  const active = h('section', { class: 'card' }, loading(3));
  const todoBox = h('div', null, loading(2)), todo = studentTodo(ctx, todoBox);
  const stop = api.watchRequests({ scope: 'mine', max: 500 }, list => {
    todo.reqs(list);
    const open = list.filter(r => reqGroup(r) === 'open'), more = open.length - 6;
    clear(active, h('div', { class: 'card-h' }, h('h2', null, `Faol murojaatlarim (${open.length})`), list.length ? h('a', { href: '#/requests?tab=all' }, `Barcha murojaatlar (${list.length})`) : null),
      open.length ? h('div', { class: 'list' }, open.slice(0, 6).map(r => reqItem(r))) : empty('Faol murojaatingiz yoʻq', list.length ? null : 'Yuborgan murojaatingiz va uning holati shu yerda koʻrinadi.'),
      more > 0 ? h('div', { class: 'table-caption' }, h('a', { href: '#/requests' }, `Yana ${more} ta faol murojaat`)) : null);
  }, e => clear(active, failed(e)));

  const el = h('div', { class: 'grid-2' },
    h('div', { class: 'stack' },
      h('section', { class: 'hero card' },
        h('div', { class: 'hero-txt' },
          h('h1', null, u.name),
          h('p', { class: 'muted' }, `${u.ttj ? u.ttj + '-TTJ, ' : ''}${u.floor}-qavat, ${u.room}-xona`)),
        h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/new' }, 'Murojaat yuborish'),
          h('a', { class: 'btn btn-ghost', href: '#/leaves' }, 'Ariza yozish'))),
      card('Nima qilishim kerak', null, todoBox),
      studentGateCard(api),
      active),
    h('div', { class: 'stack' }, sosCard(S)));
  return { el, stop: () => { stop(); todo.stop(); } };
}

function leaderHome(ctx) {
  const { S, api } = ctx;
  const u = S.user;
  setTitle('Qavat');
  const kpis = h('div', null, loading(2));
  const recent = h('div', null, loading(3));
  const stops = [], att = h('section', { class: 'card card-b lead' }, loading(1));
  let docs = null, n = {}, people = [], pres = null, reqs = null;
  const drawKpi = () => { if (!reqs) return; const open = reqs.filter(r => OPEN.includes(r.status)), lt = open.filter(r => isOverdue(r)).length, v = pres && gateSum(people, pres.map);
    clear(kpis, statRow([v ? ['Hozir ichida', `${v.in} / ${v.n}`, { href: '#/live?s=all', sub: `${v.unk ? `holati noma’lum: ${v.unk}, ` : ''}yangilandi ${hm(pres.at)}` }] : null, ['Faol murojaatlar', open.length, { href: '#/requests' }], ['Muddati oʻtgan', lt, { href: '#/requests', tone: lt ? 'red' : null }], ['Bugun kelgan', reqs.filter(r => r.createdAt > todayStart()).length, { href: '#/requests?tab=all' }]])); };
  const drawAtt = () => {
    if (!docs) return; const now = api.now(), date = dutyDate(now), t = attWindows(date, S.attCfg), fl = u.floor ? [u.floor] : floorsOf(S.pub);
    const got = f => docs.find(d => d.floor === f), sent = fl.filter(f => ['submitted', 'approved'].includes(got(f)?.status)), marked = f => Object.values(got(f)?.marks || {}).filter(Boolean).length;
    const total = fl.reduce((a, f) => a + (n[f] || 0), 0), done = fl.reduce((a, f) => a + marked(f), 0), all = sent.length === fl.length, back = fl.some(f => got(f)?.status === 'returned');
    const big = now < t.open ? `${hm(t.open)} da ochiladi` : all ? 'Yuborildi' : u.floor ? `${done} / ${total} belgilandi` : `${sent.length} / ${fl.length} qavat yuborgan`;
    clear(att, h('div', { class: 'grow' }, h('div', { class: 'muted' }, `Davomat, ${fmtDate(dayBase(date))} kechasi`), h('b', { class: 'lead-n' }, big),
      back && u.floor ? h('div', { class: 'small danger-t' }, 'Koordinator qaytargan') : null,
      !all && now >= t.open ? h('div', { class: 'small ' + (now > t.due ? 'danger-t' : 'muted') }, now > t.due ? `Yuborish muddati oʻtdi (${hm(t.due)} gacha edi)` : `${hm(t.due)} gacha yuborilishi kerak`) : null), h('a', { class: 'btn btn-primary', href: '#/attendance' }, 'Davomatni ochish'));
  };
  stops.push(api.watchResidents(u.floor ? { floor: u.floor } : {}, l => { people = l.filter(r => r.status === 'active'); drawKpi(); n = {}; for (const r of l) if (r.status === 'active') n[r.floor] = (n[r.floor] || 0) + 1; drawAtt(); }), api.watchAtt(dutyDate(api.now()), u.floor || null, l => { docs = l; drawAtt(); }));
  stops.push(api.watchRequests({ scope: 'floor', max: 100 }, list => {
    reqs = list; drawKpi();
    clear(recent, list.length ? h('div', { class: 'list' }, list.slice(0, 8).map(r => reqItem(r, { showAuthor: true }))) : empty('Hali murojaat yoʻq', 'Talaba yuborganda shu yerda koʻrinadi.'));
  }, e => clear(recent, failed(e))));
  stops.push(api.watchPresence?.(p => { pres = p; drawKpi(); }) || (() => {}));
  const el = h('div', { class: 'stack' },
    pageHead(u.floor ? `${u.floor}-qavat` : 'Barcha qavatlar'),
    att, kpis, card('Oxirgi murojaatlar', h('a', { href: '#/requests' }, 'Barcha murojaatlar'), recent));
  return { el, stop: () => stops.forEach(f => f()) };
}
