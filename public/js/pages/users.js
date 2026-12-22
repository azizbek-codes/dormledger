// Foydalanuvchilar: tasdiqlash, rollar, bloklash (tarbiyachi) va talabalarni tasdiqlash (sardor). Taklif kodlari (tarbiyachi).
import { h, clear } from '../core/dom.js';
import { dataTable } from './kit.js';
import { icon } from '../core/icons.js';
import { loading, empty, failed, toast, busy, field, modal, dangerBtn, note, errMsg, setTitle, pageHead, statusPill, menuBtn, confirmDlg } from '../core/ui.js';
import { roleLabel, floorsOf, roomsOf, normQ } from '../data/model.js';
import { date, dateTime } from '../core/fmt.js';
import T from '../i18n/uz.js';
import { residentsTab } from './residents.js';
import { approveDlg } from './resident-dlg.js';
import { addDlg } from './attendance.js';

export default function users(ctx) {
  const { S, api, query } = ctx;
  const me = S.user, admin = me.role === 'admin';
  setTitle('Talabalar');
  let tab = query.tab && query.tab !== 'pending' && query.tab !== 'invites' ? query.tab : 'residents', data = null, q = '';
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const body = h('div', null, loading(5));
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Ism, email yoki xona', 'aria-label': 'Qidirish', oninput: e => { q = e.target.value.trim().toLowerCase(); draw(); } });
  // Talabalar HEMIS orqali kiradi: tasdiqlash va taklif kodlari kerak emas
  const T_ = admin ? { residents: 'Yashovchilar', students: 'Hisoblar', staff: 'Xodimlar' } : { residents: 'Yashovchilar', students: 'Hisoblar' };
  let resStop = null, res = null;
  // Eski havola (#/users?tab=residents&rid=…) talaba sahifasini ochadi
  if (query.rid) { ctx.go('/student/' + encodeURIComponent(query.rid), true); return { el: h('div') }; }
  const stops = [];

  const groups = {
    pending: u => u.status === 'pending',
    students: u => u.role === 'student' && u.status !== 'pending',
    staff: u => u.role !== 'student' && u.status !== 'pending',
  };
  function draw() {
    clear(tabs, Object.entries(T_).map(([k, label]) => h('button', { class: tab === k ? 'on' : null, role: 'tab', onclick: () => { tab = k; draw(); } },
      label, data && groups[k] ? h('span', { class: 'cnt' }, data.filter(groups[k]).length) : null)));
    search.parentElement.hidden = tab === 'residents';
    if (tab !== 'residents') { resStop?.(); resStop = null; }
    if (tab === 'residents') { if (!resStop) { res = residentsTab(ctx); resStop = res.stop; clear(body, res.el); } return; }
    if (!data) return;
    const list = data.filter(groups[tab]).filter(u => !q || normQ([u.name, u.email, u.room].join(' ')).includes(normQ(q)))
      .sort((a, b) => (a.floor - b.floor) || String(a.room).localeCompare(String(b.room)) || a.name.localeCompare(b.name));
    if (!list.length) return clear(body, h('div', { class: 'card' }, empty('Hech kim topilmadi')));
    clear(body, dataTable('users-' + tab, [{ h: 'F.I.Sh.', t: true, v: u => u.name + (u.uid === me.uid ? ' (siz)' : '') }, tab === 'staff' ? { h: 'Lavozimi', v: roleLabel } : { h: 'Xona', v: u => u.room || '—', s: u => +u.room || u.room }, { h: 'Email', v: u => u.email, w: false },
      { h: 'Holat', v: u => statusPill('user', u.status), s: u => u.status }, { h: 'Roʻyxatdan oʻtgan', n: true, v: u => date(u.createdAt), s: u => u.createdAt }], list, draw, { href: tab === 'students' ? u => (u.residentId ? '#/student/' + encodeURIComponent(u.residentId) : null) : null, menu }));
  }

  const act = (p, ok) => p.then(() => toast(ok)).catch(e => toast(errMsg(e), 'bad'));
  const block = (u, title, ok) => confirmDlg({ title, text: u.name, ok, danger: true }).then(yes => yes && act(api.setUser(u.uid, { status: 'blocked' }), 'Bloklandi'));
  function menu(u) {
    if (u.status === 'pending') return [['Tasdiqlash', () => (u.role === 'student' ? approveDlg(ctx, u) : act(api.setUser(u.uid, { status: 'active', approvedBy: me.uid }), `${u.name} tasdiqlandi`))], admin ? ['Xonani oʻzgartirish', () => roleDlg(u)] : null, ['Rad etish', () => block(u, 'Ariza rad etilsinmi?', 'Rad etish'), { danger: true }]];
    if (!admin || u.uid === me.uid) return [];
    if (u.role !== 'student') return [['tech', 'cleaner', 'leader'].includes(u.role) && u.status === 'active' ? ['Vazifalarini oʻtkazish', () => transferDlg(u)] : null, ['Kirish va lavozim', '#/people']].filter(Boolean);
    return [['Xonani oʻzgartirish', () => roleDlg(u)], ['tech', 'cleaner', 'leader'].includes(u.role) && u.status === 'active' ? ['Vazifalarini oʻtkazish', () => transferDlg(u)] : null,
      u.status === 'blocked' ? ['Blokdan chiqarish', () => act(api.setUser(u.uid, { status: 'active' }), 'Blokdan chiqarildi')] : ['Bloklash', () => block(u, 'Hisob bloklansinmi?', 'Bloklash'), { danger: true }]];
  }

  function roleDlg(u) {
    const role = { value: 'student' };
    const floor = h('select', { class: 'select' });
    const room = h('select', { class: 'select' });
    const fF = field('Qavat', floor), fR = field('Xona', room);
    const title = h('input', { class: 'input', value: u.title || '', maxlength: 40, placeholder: 'Masalan: Elektrik, Tarbiyachi oʻrinbosari' });
    const fT = field('Lavozimi (ixtiyoriy)', title);
    function sync() {
      const r = role.value;
      floor.replaceChildren(...(r === 'leader' ? [h('option', { value: 0 }, 'Umumiy qavat sardori — barcha qavatlar')] : []), ...floorsOf(S.pub).map(f => h('option', { value: f }, `${f}-qavat`)));
      floor.value = String(u.floor ?? 1); if (!floor.value) floor.selectedIndex = 0;
      room.replaceChildren(...roomsOf(S.pub, +floor.value || 1).map(x => h('option', { value: x }, `${x}-xona`)));
      room.value = u.room || ''; if (!room.value) room.selectedIndex = 0;
      fF.hidden = !(r === 'leader' || r === 'student'); fR.hidden = r !== 'student'; fT.hidden = r === 'student' || r === 'leader';
    }
    floor.onchange = () => { u = { ...u, floor: +floor.value, room: '' }; sync(); };
    sync();
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    const m = modal({
      title: u.name,
      body: h('div', { class: 'form' }, h('div', { class: 'form-2' }, fF, fR), fT,
        null),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn],
    });
    btn.onclick = async () => {
      const patch = { floor: +floor.value, room: room.value };
      try { await busy(btn, () => api.setUser(u.uid, patch)); toast('Saqlandi'); m.close(); } catch { }
    };
  }

  // Xodim ketganda yoki ta’tilda: ochiq vazifalarini boshqa xodimga oʻtkazish
  function transferDlg(u) {
    const names = S.staff?.names || {};
    const to = h('select', { class: 'select' }, h('option', { value: '' }, 'Tarbiyachiga (biriktirilmagan)'), Object.keys(names).filter(id => id !== u.uid).map(id => h('option', { value: id }, names[id])));
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Oʻtkazish');
    const m = modal({ title: `${u.name}: vazifalarni oʻtkazish`, body: h('div', { class: 'form' }, field('Kimga', to),
      null),
      actions: [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => m.close() }, 'Bekor'), btn] });
    btn.onclick = async () => {
      try {
        const n = await busy(btn, () => new Promise((res, rej) => {
          let stop = null;
          stop = api.watchRequests({ scope: 'all', max: 500 }, async list => {
            setTimeout(() => stop?.());
            try {
              const open = list.filter(r => (r.assignees || []).includes(u.uid) && ['new', 'queued', 'progress'].includes(r.status));
              for (const r of open) {
                const uids = [...new Set([...(r.assignees || []).filter(x => x !== u.uid), ...(to.value ? [to.value] : [])])];
                await api.act(r, 'assign', { uids, names: uids.map(id => names[id] || 'Xodim') });
              }
              res(open.length);
            } catch (e) { rej(e); }
          }, rej);
        }));
        toast(`${n} ta murojaat oʻtkazildi`); m.close();
      } catch { }
    };
  }

  stops.push(api.watchUsers({}, list => { data = list; draw(); }, e => clear(body, failed(e))));
  const el = h('div', { class: 'stack' },
    pageHead('Talabalar', h('div', { class: 'search' }, icon('search'), search), admin ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => addDlg(ctx) }, 'Talaba qoʻshish') : null, menuBtn(null, [['Roʻyxatdan qoʻshish', () => { tab = 'residents'; draw(); res.bulk(); }], ['CSV yuklab olish', () => { tab = 'residents'; draw(); setTimeout(() => res.csv(), 60); }]], { label: 'Boshqa amallar', cls: 'icon-btn' })),
    tabs, body);
  draw();
  return { el, stop: () => { stops.forEach(f => f()); } };
}
