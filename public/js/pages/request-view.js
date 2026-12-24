// Murojaat sahifasi: holat, 6 qadamli timeline, tavsif va rasmlar, rolga qarab amallar, izohlar lentasi.
import { h, clear } from '../core/dom.js';
import { binBtn } from './bin.js';
import { icon } from '../core/icons.js';
import { loading, failed, statusBadge, dueTag, urgTag, note, toast, busy, setTitle, modal } from '../core/ui.js';
import { syncInventory } from './inventory.js';
import { simpleStatus, staffClosed, can, reqNo, placeLabel, catLabel, roleLabel, dueOf, isOpen, autoClosed, REOPEN_DAYS, DAY, urgencyLabel, ownerText } from '../data/model.js';
import { dateTime, dateText, dur } from '../core/fmt.js';
import { doneDlg, confirmDlg, reopenDlg, rejectDlg, assignDlg, adminBox, cancelBtn, holdDlg, holdPill } from './request-actions.js';
import T from '../i18n/uz.js';

export default function requestView(ctx) {
  const { S, api, params, query } = ctx;
  const u = S.user;
  let r = null, events = [], photos = null, openedDone = false;
  const head = h('div', null, loading(2));
  const steps = h('div');
  const actions = h('div');
  const details = h('div');
  const feed = h('div', { class: 'feed' });
  const side = h('div', { class: 'stack' });
  const stops = [];

  const ctxA = { S, api, get r() { return r; } };

  stops.push(api.watchRequest(params.id, doc => {
    if (!doc) return clear(head, h('div', { class: 'card' }, failed({ message: 'Murojaat topilmadi.', uz: true })));
    r = doc;
    setTitle(reqNo(r));
    draw();
    if (query.done && !openedDone && can(u, 'done', r)) { openedDone = true; doneDlg(ctxA); }
    if ((r.photoCount || r.resultPhotoCount) && (!photos || photos.length < (r.photoCount || 0) + (r.resultPhotoCount || 0))) loadPhotos();
  }, e => clear(head, h('div', { class: 'card' }, failed(e)))));
  stops.push(api.watchEvents(params.id, list => { events = list; if (r) { drawSteps(); drawFeed(); } }, () => {}));

  async function loadPhotos() {
    try { photos = await api.getPhotos(params.id); drawDetails(); } catch (e) { console.error(e); }
  }

  function draw() { drawHead(); drawSteps(); drawActions(); drawDetails(); drawFeed(); drawSide(); }

  function drawHead() {
    clear(head,
      h('div', { class: 'rv-top' }, h('span', { class: 'mono rv-no' }, reqNo(r)), statusBadge(r), urgTag(r), dueTag(r)),
      h('h1', { class: 'rv-title' }, r.title),
      h('dl', { class: 'rv-facts' }, [['Joy', placeLabel(r)], ['Mas’ul', ownerText(r)], ['Yuborgan', u.uid === r.authorUid ? 'Siz' : r.authorName], ['Yuborilgan', dateTime(r.createdAt)]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))));
  }

  function drawSteps() {
    if (r.status === 'rejected') return clear(steps, note('red', 'ban', h('b', null, 'Murojaat rad etildi. '), 'Sabab: ', r.rejectReason || '—'));
    if (r.status === 'cancelled') return clear(steps, h('p', { class: 'muted' }, 'Murojaat bekor qilingan.'));
    // Har qadam vaqti tarixdagi oʻsha hodisaning vaqti. Qayta ochilgan ishda faqat oxirgi sikl (oxirgi «Qayta ochildi»dan keyingisi) olinadi
    const lastReopen = Math.max(0, r.reopenedAt || 0, ...events.filter(e => e.type === 'reopen').map(e => e.at));
    const after = (t, to) => events.filter(e => e.at >= lastReopen && (e.type === t || (to && e.type === 'setStatus' && e.to === to))).pop()?.at, now2 = x => (x >= lastReopen ? x : null);
    const created = events.find(e => e.type === 'created');
    const ss = simpleStatus(r);
    // 3 ta qadam: Yuborildi → Qabul qilindi → Tasdiqlandi. Batafsil harakatlar pastdagi tarixda.
    const st = [
      created?.at || r.createdAt,
      ss === 'check' ? (after('done', 'done') || r.doneAt) : ss === 'work' ? (after('start', 'progress') || now2(r.startedAt) || after('accept', 'queued') || now2(r.acceptedAt) || 'ok') : ss !== 'sent' ? (after('accept', 'queued') || now2(r.acceptedAt) || after('start', 'progress') || now2(r.startedAt) || after('assign') || 'ok') : null,
      ss === 'confirmed' ? (r.confirmed ? (after('confirm') || after('verify') || r.confirmedAt) : r.doneAt + REOPEN_DAYS * DAY) : null,
    ];
    const labels = [...T.steps];
    if (ss === 'work') labels[1] = T.simple.work;
    if (r.status === 'done' && ss !== 'confirmed') labels[1] = 'Bajarildi, tasdiq kutilmoqda';
    if (autoClosed(r) && !r.confirmed) labels[2] = 'Avtomatik tasdiqlandi';
    if (staffClosed(r)) labels[2] = 'Xodim tekshirib yopdi';
    const cur = st.findIndex(x => !x);
    clear(steps, h('ol', { class: 'steps' }, labels.map((l, i) => h('li', { class: st[i] ? 'done' : i === cur ? 'cur' : '' },
      h('span', { class: 'steps-dot' }, st[i] ? icon('check') : i + 1),
      h('span', { class: 'steps-l' }, l), h('span', { class: 'steps-t' }, typeof st[i] === 'number' ? dateTime(st[i]) : '')))));
  }

  function drawActions() {
    const b = [];
    if (can(u, 'accept', r)) b.push(h('button', { class: 'btn btn-primary', onclick: e => busy(e.currentTarget, () => api.act(r, 'accept').then(() => syncInventory(api, S, r, 'accept'))).then(() => toast('Vazifa qabul qilindi')) }, icon('check'), 'Qabul qilish'));
    if (can(u, 'start', r)) b.push(h('button', { class: 'btn btn-dark', onclick: e => busy(e.currentTarget, () => api.act(r, 'start').then(() => syncInventory(api, S, r, 'start'))).then(() => toast('Ish boshlandi deb belgilandi')) }, icon('wrench'), 'Ishni boshladim'));
    if (can(u, 'done', r)) b.push(h('button', { class: 'btn btn-ok', onclick: () => doneDlg(ctxA) }, icon('checkCircle'), 'Bajarildi'));
    if (can(u, 'verify', r)) b.push(h('button', { class: 'btn btn-ok', onclick: e => busy(e.currentTarget, () => api.act(r, 'verify')).then(() => toast('Tekshirildi va yopildi')) }, icon('checkCircle'), 'Tekshirildi va yopildi'));
    if (can(u, 'resume', r)) b.push(h('button', { class: 'btn btn-dark', onclick: e => busy(e.currentTarget, () => api.act(r, 'resume')).then(() => toast('Ish davom ettirildi')) }, icon('wrench'), 'Davom ettirish'));
    if (can(u, 'pause', r)) b.push(h('button', { class: 'btn btn-ghost', onclick: () => holdDlg(ctxA, 'pause') }, icon('clock'), 'Toʻxtatish'));
    if (can(u, 'material', r)) b.push(h('button', { class: 'btn btn-ghost', onclick: () => holdDlg(ctxA, 'material') }, icon('box'), 'Material kerak'));
    if (r.hold) b.unshift(h('div', { class: 'hold-bar' }, holdPill(r)));
    let ask = null;
    if (can(u, 'confirm', r)) {
      const left = r.doneAt + REOPEN_DAYS * DAY - Date.now();
      ask = h('div', { class: 'card card-b ask' },
        h('h2', null, 'Muammo hal boʻldimi?'),
        h('p', { class: 'small muted' }, `Xodim ishni bajarildi deb belgiladi. Tekshirib koʻring. ${dur(left)} ichida javob bermasangiz, murojaat avtomatik yopiladi.`),
        h('div', { class: 'row' },
          h('button', { class: 'btn btn-ok', onclick: () => confirmDlg(ctxA) }, icon('check'), 'Ha, hal boʻldi'),
          h('button', { class: 'btn btn-ghost', onclick: () => reopenDlg(ctxA) }, icon('undo'), 'Yoʻq, qayta ochish')));
    } else if (can(u, 'reopen', r)) {
      b.push(h('button', { class: 'btn btn-ghost', onclick: () => reopenDlg(ctxA) }, icon('undo'), 'Qayta ochish'));
    }
    if (can(u, 'cancel', r)) b.push(cancelBtn(ctxA));
    clear(actions, ask, b.length ? h('div', { class: 'row rv-actions' }, b) : null);
  }

  function drawDetails() {
    const pics = kind => (photos || []).filter(p => p.kind === kind);
    const grid = (list, n) => list.length ? h('div', { class: 'thumbs' }, list.map((p, i) => h('button', { class: 'thumb', type: 'button', 'aria-label': `Rasmni kattalashtirish ${i + 1}`,
      onclick: () => modal({ title: 'Rasm', body: h('div', { class: 'lightbox' }, h('img', { src: p.data, alt: '' })), wide: true }) }, h('img', { src: p.data, alt: '' }))))
      : n ? h('p', { class: 'small muted' }, 'Rasmlar yuklanmoqda…') : null;
    clear(details, h('section', { class: 'card card-b stack' },
      h('div', null, h('div', { class: 'sec-title' }, 'Tavsif'), h('p', { class: 'pre' }, r.desc || 'Tavsif yozilmagan.')),
      r.photoCount ? h('div', null, h('div', { class: 'sec-title' }, 'Talaba yuborgan rasmlar'), grid(pics('problem'), r.photoCount)) : null,
      r.resultPhotoCount ? h('div', null, h('div', { class: 'sec-title' }, 'Bajarilgan ish rasmi'), grid(pics('result'), r.resultPhotoCount)) : null,
      r.rating ? h('div', null, h('div', { class: 'sec-title' }, 'Talaba bahosi'), h('div', { class: 'rating' }, Array.from({ length: 5 }, (_, i) => icon('star', i < r.rating ? 'on' : '')),
        r.ratingText ? h('span', { class: 'muted small' }, ` «${r.ratingText}»`) : null)) : null));
  }

  function drawFeed() {
    const form = can(u, 'comment', r) ? commentForm() : null;
    clear(feed, h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', null, 'Tarix va izohlar'), h('span', { class: 'small muted' }, `${events.length} ta yozuv`)),
      h('ol', { class: 'feed-list' }, events.map(e => feedItem(e, r))),
      form));
  }

  // Forma bir marta yaratiladi: yangi ma’lumot kelganda yozilayotgan matn oʻchib ketmasin.
  let cform = null;
  function commentForm() { return cform ||= buildComment(); }
  function buildComment() {
    const ta = h('textarea', { class: 'textarea', rows: 2, maxlength: 2000, placeholder: u.uid === r.authorUid ? 'Qoʻshimcha ma’lumot yoki savol yozing' : 'Talabaga javob yoki izoh yozing', 'aria-label': 'Izoh' });
    const send = h('button', { class: 'btn btn-primary', type: 'submit' }, icon('send'), 'Yuborish');
    return h('form', { class: 'comment', onsubmit: async e => {
      e.preventDefault();
      if (!ta.value.trim()) return ta.focus();
      await busy(send, () => api.act(r, 'comment', { text: ta.value }));
      ta.value = '';
    } }, ta, send);
  }

  function drawSide() {
    const rows = [
      ['Toifa', catLabel(r.category)], ...(r.invName ? [['Jihoz', r.invName]] : []),
      ...(u.uid !== r.authorUid && r.authorRoom ? [['Talaba xonasi', `${r.authorRoom}-xona`]] : []),
      ['Muhimlik', urgencyLabel(r.urgency)],
      ['Muddat', isOpen(r) ? `${dateTime(dueOf(r))}${Date.now() > dueOf(r) ? `, ${dur(Date.now() - dueOf(r))} kechikdi` : ''}` : r.doneAt && r.doneAt > dueOf(r) ? `Kechikib bajarildi: ${dur(r.doneAt - dueOf(r))}` : '—'],
      r.reopenCount ? ['Qayta ochilgan', `${r.reopenCount} marta`] : null,
    ].filter(Boolean);
    clear(side,
      h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Ma’lumot')),
        h('dl', { class: 'kv card-b' }, rows.map(([k, v]) => [h('dt', null, k), h('dd', null, v)]))),
      can(u, 'assign', r) ? adminBox(ctxA, { assignDlg, rejectDlg }) : null,
      binBtn(S, api, 'request', params.id, r.title, () => { location.hash = '#/requests'; }),
      r.sensitive ? h('p', { class: 'hint-line' }, icon('lock'), 'Maxfiy: yuborgan talaba, mas’ul xodim va tarbiyachi koʻradi.') : null);
  }

  const el = h('div', null,
    h('a', { class: 'back', href: u.role === 'tech' || u.role === 'cleaner' ? '#/' : '#/requests' }, icon('left'), u.role === 'tech' || u.role === 'cleaner' ? 'Vazifalar' : 'Murojaatlar'),
    h('div', { class: 'grid-2' },
      h('div', { class: 'stack' }, h('section', { class: 'card card-b stack' }, head, steps), actions, details, feed),
      side));
  return { el, stop: () => stops.forEach(f => f()) };
}

const EV_ICON = { created: 'send', assign: 'route', accept: 'check', start: 'wrench', done: 'checkCircle', confirm: 'star', reopen: 'undo', reject: 'ban', cancel: 'ban', comment: 'message', setStatus: 'refresh', setUrgency: 'zap', verify: 'checkCircle', pause: 'clock', material: 'box', resume: 'wrench' };

function feedItem(e, r) {
  const isComment = e.type === 'comment';
  const who = h('span', { class: 'feed-who' }, e.byName, h('span', { class: 'muted' }, `, ${(roleLabel({ role: e.byRole || 'student', floor: 1 }) || '').replace('1-qavat sardori', 'Sardor')}`));
  let title = T.events[e.type] || e.type;
  if (e.type === 'assign' && e.to) title += `: ${e.to}`;
  if (e.type === 'setStatus') title = `Holat: ${T.status[e.from] || '—'} → ${T.status[e.to] || '—'}`;
  if (e.type === 'setUrgency') title = `Muhimlik: ${T.urgency[e.from] || e.from} → ${T.urgency[e.to] || e.to}`;
  const staffReply = isComment && e.by !== r.authorUid;
  return h('li', { class: 'feed-i' + (isComment ? ' is-comment' : '') + (staffReply ? ' is-staff' : '') },
    h('span', { class: 'feed-ic' }, icon(EV_ICON[e.type] || 'dots')),
    h('div', { class: 'feed-b' },
      h('div', { class: 'feed-h' }, isComment ? who : h('b', null, title), h('span', { class: 'feed-t', title: dateTime(e.at) }, dateText(e.at))),
      !isComment ? who : null,
      e.text ? h('p', { class: 'feed-txt pre' }, e.text) : null));
}
