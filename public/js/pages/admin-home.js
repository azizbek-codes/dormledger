// Tarbiyachi paneli: asosiy koʻrsatkichlar, diqqat talab qiladiganlar, toifa va qavatlar, takroriy muammolar, xodimlar.
// Hisob brauzerda, oxirgi 500 ta murojaat boʻyicha (bepul tarifda server yoʻq). Toʻliq statistika 4-bosqichda.
import { h, clear } from '../core/dom.js';
import { attChart, reqChart } from './chart.js';
import { icon } from '../core/icons.js';
import { loading, card, fold, reqItem, setTitle, empty, modal, pageHead, statRow, keepLast } from '../core/ui.js';
import { techCat, checkBy, todayStart, OPEN, catIcon, simpleStatus, catLabel, isOverdue, floorsOf, dueOf, ownerText, AREAS, placeLabel, DAY, reqNo, reqNames } from '../data/model.js';
import { dur, dateText } from '../core/fmt.js';

const OPEN_GR = {}; // ochiq guruhlar ortga qaytganda ham saqlanadi
export default function dashboard(ctx, opt = {}) {
  const { S, api } = ctx;
  const B = !!opt.binobon, TITLE = S.user.superAs ? `${S.pub?.dormName || 'TTJ'} boshqaruvi` : B ? 'Binobon paneli' : 'Tarbiyachi paneli';
  setTitle(TITLE);
  const SCOPE = S.user.superAs ? 'TTJ boʻyicha jami' : B ? 'Texnik ishlar' : 'Mening yoʻnalishim', top = h('div', null, loading(2));
  const attention = h('div', null, loading(3)), NOWNER = B || !!S.user.superAs, hasOwner = r => !techCat(r.category) || !!r.assignees?.length;
  const cats = h('div', { class: 'card-b' }, loading(3));
  const flow = h('div'), today = h('div');
  // Har qatorda: chapda vazifa, yonida muddat (qizil — faqat muddati oʻtgan yoki xavf), oʻngda amal. Butun qator bitta havola
  // Tarbiyachida toʻrt guruh, har ish bittasida: shoshilinchi ochiq, qolgani soni bilan yigʻilgan. Binobonning qisqa roʻyxati guruhlanmaydi.
  const GR = [['now', 'Zudlik bilan'], ['day', 'Bugun'], ['check', 'Tasdiq kutmoqda'], ['rest', 'Qolgan']], grOf = t => (['verify', 'receipt'].includes(t.kind) ? 'check' : t.p === 1 || (t.due?.[1] === 'red' && t.kind !== 'pay') ? 'now' : t.p === 2 || t.kind === 'pay' ? 'day' : 'rest');
  const openGr = OPEN_GR[S.user.uid] ||= new Set(['?']);
  const drawToday = l => { if (B || !l.length) return clear(today, rowsOf(l)); const g = GR.map(([k, n]) => [k, n, l.filter(t => grOf(t) === k)]).filter(x => x[2].length); if (openGr.delete('?')) openGr.add(g[0][0]);
    clear(today, g.map(([k, n, x]) => { const el = h('details', { class: 'today-g', 'data-g': k, open: openGr.has(k), ontoggle: () => { if (el.isConnected) el.open ? openGr.add(k) : openGr.delete(k); } }, h('summary', null, h('b', null, n), h('span', { class: 'cnt' + (k === 'now' ? ' danger-t' : '') }, x.length), icon('right')), rowsOf(x)); return el; })); };
  const rowsOf = l => (l.length ? h('div', { class: 'today-list' }, l.map(t => h('div', { class: 'today-i' }, h('a', { class: 'today-t today-3', href: t.link }, h('span', { class: 'today-x' }, h('b', null, t.text), t.sub ? h('span', { class: 'small muted' }, t.sub) : null),
    t.due ? h('span', { class: 'today-d' + (t.due[1] === 'red' ? ' urg-urgent' : t.due[1] === 'amber' ? ' urg-high' : '') }, t.due[0]) : null),
    h('span', { class: 'today-act' }, t.tel ? h('a', { class: 'btn btn-ghost btn-sm nowrap', href: 'tel:' + t.tel.replace(/[^\d+]/g, '') }, 'Qoʻngʻiroq') : null, h('a', { class: 'btn btn-ghost btn-sm nowrap', href: t.link, tabindex: -1, 'aria-hidden': 'true' }, t.act))))) : h('p', { class: 'muted card-b' }, 'Hozir bajariladigan ish yoʻq'));
  // Binobon: ish roʻyxati murojaatlarning oʻzidan chiqadi
  const binoTasks = (list, now) => { const nm = reqNames, late = list.filter(r => isOverdue(r, now)), mat = list.filter(r => r.status === 'progress' && r.hold?.kind === 'material'), free = list.filter(r => simpleStatus(r) === 'sent' && !r.assignees?.length), chk = list.filter(r => simpleStatus(r) === 'check');
    return [late.length && { p: 1, text: `${late.length} ish muddati oʻtgan`, sub: nm(late), due: [`${dur(now - Math.min(...late.map(dueOf)))} kechikdi`, 'red'], act: 'Koʻrish', link: '#/requests?f=overdue&v=1' }, mat.length && { p: 2, text: `${mat.length} ta material soʻrovi`, sub: mat.map(r => r.hold.text).slice(0, 2).join(', '), due: ['Material kutilmoqda', 'amber'], act: 'Koʻrish', link: '#/requests?hold=material&v=1' }, free.length && { p: 2, text: `${free.length} murojaatga usta biriktirish`, sub: nm(free), due: ['Biriktirilmagan', 'amber'], act: 'Biriktirish', link: '#/requests?status=sent&who=none&v=1' }, chk.length && { p: 3, text: `${chk.length} bajarilgan ishni tekshirish`, sub: nm(chk), due: [`${dateText(Math.min(...chk.map(checkBy)))} gacha`, 'amber'], act: 'Tekshirish', link: '#/requests?status=check&v=1' }].filter(Boolean); };
  const floors = h('div', { class: 'card-b' }, loading(3));
  const repeat = h('div', { class: 'card-b' }, loading(2));
  const quality = h('div', { class: 'card-b' }, loading(2));
  const staff = h('div', null, loading(2));
  const stops = [], trend = h('div', { class: 'card-b' }), trendChart = () => { try { return attChart(api.attTrend(30)); } catch { return null; } };

  // Server javob bermasa: oxirgi sonlar vaqti bilan qoladi, «Qayta urinish» shu soʻrovni takrorlaydi
  const live = keepLast(top, 'home-req'); let stopReq = null; stops.push(() => stopReq?.());
  const load = () => { stopReq?.(); stopReq = api.watchRequests({ scope: 'all', max: 5000 }, list => { live.ok();
    const now = api.now(), d30 = now - 30 * DAY;
    const day0 = todayStart(now); // «today» — bugungi ishlar bloki
    const open = list.filter(r => OPEN.includes(r.status));
    const late = open.filter(r => isOverdue(r, now));
    const recent = list.filter(r => r.createdAt >= d30);
    const solved = recent.filter(r => r.status === 'done' && r.doneAt);

    // Har son va u ochadigan roʻyxat bitta doiradan: tarbiyachida oʻz yoʻnalishi, binobonda texnik ishlar. Butun TTJ boʻyicha jami — faqat son, yopiq ishlar ochilmaydi.
    const fresh = list.filter(r => simpleStatus(r) === 'sent').length; let all = null; try { all = api.ttjCounts?.() || null; } catch { }
    clear(top, h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, SCOPE), h('a', { href: '#/requests?status=open' }, `Ochiq ${open.length}, shundan yangi ${fresh}`)),
      statRow([
        ['Yangi, qabul qilinmagan', fresh, { href: '#/requests?status=sent', sub: `bugun kelgan: ${list.filter(r => r.createdAt >= day0).length}` }],
        ['Jarayonda', open.filter(r => simpleStatus(r) === 'accepted').length, { href: '#/requests?status=accepted', sub: 'ishga olingan' }],
        ['Muddati oʻtgan', late.length, { href: '#/requests?f=overdue', tone: late.length ? 'red' : null, sub: late.length ? null : 'shu yoʻnalishda yoʻq' }],
        ['Hal qilingan', list.filter(r => r.status === 'done' && r.doneAt >= d30).length, { href: '#/requests?done=30', sub: 'oxirgi 30 kunda' }]]),
      all && !S.user.superAs ? h('div', { class: 'table-caption' }, `TTJ boʻyicha jami: ochiq ${all.open}, muddati oʻtgan ${all.late}. ` + (B ? `Tarbiyachi yoʻnalishida: ochiq ${all.open - all.techOpen}, muddati oʻtgan ${all.late - all.techLate}.` : `Texnik ishlar binobonda: ochiq ${all.techOpen}, muddati oʻtgan ${all.techLate}.`)) : null));

    // Muddati oʻtganlar, keyin mas’uli yoʻq ishlar. Qoida model.js ownerText bilan bir xil: tarbiyachi yoʻnalishidagi ishning mas’uli doim bor, shuning uchun u yerda faqat kechikkanlar chiqadi
    const free = NOWNER ? open.filter(r => !isOverdue(r, now) && !hasOwner(r)) : [];
    const att = [...late.sort((a, b) => dueOf(a) - dueOf(b)), ...free].slice(0, 8);
    clear(attention, att.length ? h('div', { class: 'list' }, att.map(r => reqItem(r, { showAuthor: true, now })))
      : empty(B ? 'Texnik ishlarda kechikkan murojaat yoʻq' : 'Sizning yoʻnalishingizda kechikkan murojaat yoʻq', NOWNER ? 'Muddati oʻtgan yoki mas’uli biriktirilmagan ish shu yerda chiqadi.' : 'Muddati oʻtgan murojaat shu yerda chiqadi.'));

    clear(cats, bars(count(recent, r => r.category).slice(0, 6).map(([k, n]) => [catLabel(k), n, '#/requests?status=&cat=' + k])) || emptyLine());
    clear(floors, bars([...floorsOf(S.pub).map(f => [`${f}-qavat`, recent.filter(r => r.floor === f).length, '#/requests?status=&floor=' + f]),
      ['Umumiy joylar', recent.filter(r => !r.floor).length, '#/requests?status=&floor=0']]) || emptyLine());

    // Takroriy: 30 kunda bir joyda bir xil toifa 2+ marta
    const rep = count(recent, r => `${r.placeType}|${r.place}|${r.floor}|${r.category}`).filter(([, n]) => n >= 2).slice(0, 6);
    clear(repeat, rep.length ? h('div', { class: 'rep' }, rep.map(([k, n]) => {
      const [placeType, place, floor, cat] = k.split('|');
      return h('div', { class: 'rep-i' }, icon(catIcon(cat)),
        h('div', null, h('div', null, `${placeLabel({ placeType, place, floor: +floor })}: ${catLabel(cat).toLowerCase()}`), h('div', { class: 'small muted' }, `30 kunda ${n} marta`)),
        h('a', { class: 'btn btn-ghost btn-sm', href: `#/requests?status=&cat=${cat}&floor=${floor}` }, 'Koʻrish'));
    })) : h('p', { class: 'muted small' }, 'Oxirgi 30 kunda takrorlangan muammo yoʻq.'));

    const times = solved.map(r => r.doneAt - r.createdAt);
    const rated = recent.filter(r => r.rating);
    const ontime = solved.filter(r => r.doneAt <= dueOf(r)).length;
    clear(quality, h('dl', { class: 'kv kv-big' },
      h('dt', null, 'Oʻrtacha hal qilish vaqti'), h('dd', null, times.length ? dur(avg(times)) : '—'),
      h('dt', null, 'Muddatida bajarilgan'), h('dd', null, solved.length ? `${Math.round(ontime / solved.length * 100)}%` : '—'),
      h('dt', null, 'Talabalar bahosi'), h('dd', null, rated.length ? `${avg(rated.map(r => r.rating)).toFixed(1).replace('.', ',')} / 5 (${rated.length} ta)` : '—')));

    if (B) drawToday(binoTasks(list, now)); else try { drawToday(api.todayTasks()); } catch { clear(today); }
    clear(trend, B ? reqChart(list, now - 84 * DAY, now) : trendChart());
    // Ishlar oqimi: holatlar boʻyicha (bosilsa roʻyxat)
    const FL = [['Yuborilgan', r => simpleStatus(r) === 'sent', 'blue'], ['Qabul qilingan, boshlanmagan', r => r.status === 'queued' && r.accepted, 'blue'], ['Ish boshlangan', r => r.status === 'progress' && !r.hold, 'amber'],
      ['Material kutmoqda', r => r.status === 'progress' && r.hold?.kind === 'material', 'amber'], ['Toʻxtatilgan', r => r.status === 'progress' && r.hold?.kind === 'pause', 'gray'],
      ['Kechikkan', r => isOverdue(r, now), 'red'], ['Tasdiq kutmoqda', r => simpleStatus(r) === 'check', 'amber']];
    clear(flow, h('div', { class: 'choice-list' }, FL.map(([t, f, c]) => { const l = list.filter(f);
      return h('button', { class: 'choice' + (c === 'red' && l.length ? ' t-red' : ''), type: 'button', onclick: () => { const m = modal({ title: `${t} (${l.length})`, wide: true, body: l.length ? h('div', { class: 'list' }, l.map(r => h('a', { class: 'item', href: '#/r/' + r.id, onclick: () => m.close() },
        h('b', null, r.title), h('div', { class: 'small muted' }, [reqNo(r), placeLabel(r), ownerText(r), r.hold ? `${r.hold.kind === 'material' ? 'material' : 'sabab'}: ${r.hold.text}` : null].filter(Boolean).join(', '))))) : empty('Yoʻq'),
        actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Yopish')] }); } }, h('span', null, t), h('b', null, l.length)); })));
    // Xodimlar samaradorligi
    const names = S.staff?.names || {};
    const ids = [...new Set(list.flatMap(r => r.assignees || []))];
    const rows = ids.map(id => {
      const mine = list.filter(r => r.assignees?.includes(id));
      const d = mine.filter(r => r.status === 'done' && r.doneAt >= d30);
      const rt = mine.filter(r => r.rating);
      return { name: names[id] || (mine[0]?.assigneeNames?.[mine[0].assignees.indexOf(id)]) || 'Xodim', open: mine.filter(r => OPEN.includes(r.status)).length,
        prog: mine.filter(r => r.status === 'progress').length, mat: mine.filter(r => r.hold?.kind === 'material').length,
        late: mine.filter(r => isOverdue(r, now)).length, done: d.length, t: d.length ? dur(avg(d.map(r => r.doneAt - r.createdAt))) : '—',
        rate: rt.length ? avg(rt.map(r => r.rating)).toFixed(1).replace('.', ',') : '—', id };
    }).sort((a, b) => b.open - a.open);
    clear(staff, rows.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ['Xodim', 'Faol', 'Ish boshlangan', 'Material kutmoqda', 'Muddati oʻtgan', 'Bajardi (30 kun)', 'Oʻrtacha vaqt', 'Baho'].map(t => h('th', null, t)))),
      h('tbody', null, rows.map(x => h('tr', null, h('td', null, h('a', { href: '#/requests?who=' + x.id }, x.name)), h('td', null, x.open), h('td', null, x.prog), h('td', { class: x.mat ? 'urg-high' : null }, x.mat),
        h('td', { class: x.late ? 'urg-urgent' : null }, x.late), h('td', null, x.done), h('td', null, x.t), h('td', null, x.rate))))))
      : h('div', { class: 'card-b muted small' }, 'Hali hech kimga murojaat biriktirilmagan.'));
  }, e => { if (!live.loaded()) for (const x of [attention, cats, floors, repeat, quality, staff, today, trend]) clear(x, h('p', { class: 'muted card-b' }, 'Yuklanmadi')); live.fail(e, load); }); };
  load();


  const el = h('div', { class: 'stack' },
    pageHead(TITLE, h('a', { class: 'btn btn-ghost', href: '#/requests' }, 'Barcha murojaatlar')),
    card('Bugungi ishlar', null, today),
    top,
    card(B ? 'Murojaatlar, haftalar boʻyicha' : 'Davomat, oxirgi 30 kecha', h('a', { href: B ? '#/requests' : '#/attendance?tab=stat' }, 'Batafsil'), trend),
    card(NOWNER ? 'Kechikkan va biriktirilmagan murojaatlar' : 'Kechikkan murojaatlar', h('a', { href: '#/requests?f=overdue' }, 'Muddati oʻtganlar'), attention),
    fold('Murojaatlarning ish bosqichlari', flow),
    fold(B ? 'Ishchilar faoliyati' : 'Xodimlar faoliyati', h('div', { class: 'stack' }, B ? h('a', { href: '#/people' }, 'Ishchilarni boshqarish') : null, staff)),
    fold('30 kunlik tahlil', h('div', { class: 'grid-halves' },
      card('Murojaat toifalari', null, cats), card('Qavatlar kesimida', null, floors),
      card('Ish sifati', null, quality), card('Takroriy muammolar', null, repeat))));
  return { el, stop: () => stops.forEach(f => f()) };
}

const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
function count(list, key) {
  const m = new Map();
  for (const r of list) m.set(key(r), (m.get(key(r)) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
function bars(rows) {
  if (!rows.length || rows.every(r => !r[1])) return null;
  const max = Math.max(...rows.map(r => r[1]), 1);
  return h('div', { class: 'bars' }, rows.map(([label, n, href]) => h('a', { class: 'bar', href },
    h('span', { class: 'bar-l' }, label), h('span', { class: 'bar-t' }, h('i', { style: { width: (n / max * 100) + '%' } })), h('b', null, n))));
}
const emptyLine = () => h('p', { class: 'muted small' }, 'Oxirgi 30 kunda murojaat yoʻq.');
export { AREAS };
