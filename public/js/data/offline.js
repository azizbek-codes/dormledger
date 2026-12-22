// Oflayn rejim: tarmoq holati, davomat navbati va kechikkan soʻrovlar.
// Qoida: oflayn saqlash davomatning vaqt cheklovini chetlab oʻtmaydi. Internet qaytganda yuborilganda baza (request.time) muddatni oʻzi tekshiradi.
// Muddat oʻtgan boʻlsa, ma’lumot «kechikkan soʻrov» (attLate) boʻlib tarbiyachi tekshiruviga tushadi.
import { dateTime } from '../core/fmt.js';
const QK = uid => 'sd_late_q_' + uid;
export const readQ = uid => { try { return JSON.parse(localStorage.getItem(QK(uid)) || '[]'); } catch { return []; } };
const writeQ = (uid, l) => (l.length ? localStorage.setItem(QK(uid), JSON.stringify(l)) : localStorage.removeItem(QK(uid)));

export const isOfflineErr = e => !navigator.onLine || ['unavailable', 'failed-precondition', 'deadline-exceeded', 'cancelled'].includes(e?.code) || /offline|network|Failed to fetch/i.test(e?.message || '');
export function queueAtt(uid, job) {
  const l = readQ(uid).filter(j => !(j.date === job.date && j.floor === job.floor));
  // Bir kecha uchun navbatdagi eski ish bilan birlashtiriladi (oxirgi belgi ustun)
  const old = readQ(uid).find(j => j.date === job.date && j.floor === job.floor);
  if (old) job = { ...job, marks: { ...old.marks, ...job.marks }, notes: { ...old.notes, ...job.notes }, roster: { ...old.roster, ...job.roster }, submit: old.submit || job.submit, queuedAt: old.queuedAt };
  l.push(job); writeQ(uid, l);
}

let busy = false;
export async function processQueue(api, S) {
  const u = S.user; if (!u || busy || !navigator.onLine) return { sent: 0, late: 0 };
  const list = readQ(u.uid); if (!list.length) return { sent: 0, late: 0 };
  busy = true; let sent = 0, late = 0; const keep = [];
  try {
    for (const j of list) {
      try { await api.saveAtt(j.date, j.floor, { marks: j.marks, notes: j.notes, roster: j.roster, submit: j.submit, reason: j.reason || '' }); sent++; }
      catch (e) {
        if (isOfflineErr(e)) { keep.push(j); continue; }
        // Muddat oʻtgan yoki ruxsat yoʻq: kechikkan soʻrov sifatida tekshiruvga
        try {
          await api.gadd('attLate', { date: j.date, floor: j.floor, by: u.uid, byName: u.name, payload: JSON.stringify({ marks: j.marks, notes: j.notes, roster: j.roster, submit: !!j.submit }), queuedAt: j.queuedAt, reason: 'Internet uzilgan, muddat oʻtgandan keyin yuborildi', done: false, at: api.NOW });
          const ids = (S.staff?.admins || []); if (ids.length) await api.notify(ids.map(to => ({ to, text: `${u.name}: ${j.floor}-qavat davomati kechikib yuborildi (${j.date}). Tekshiruv kerak.`, cat: 'att', link: '#/attendance', imp: true })));
          late++;
        } catch (e2) { keep.push(j); }
      }
    }
  } finally { writeQ(u.uid, keep); busy = false; }
  return { sent, late };
}

export function startNetwork(api, S, onChange) {
  const bar = document.createElement('div'), txt = document.createElement('span'), again = document.createElement('button');
  bar.className = 'net-bar'; bar.setAttribute('role', 'status'); bar.hidden = true; again.type = 'button'; again.textContent = 'Qayta urinish'; again.className = 'btn btn-ghost btn-sm'; bar.append(txt, again); document.body.prepend(bar);
  // Oxirgi marta tarmoq bor boʻlgan vaqt: uzilganda ekrandagi ma’lumot qachonniki ekani yoziladi
  let seen = Date.now();
  again.onclick = async () => { again.disabled = true; try { await fetch('/manifest.webmanifest?t=' + Date.now(), { cache: 'no-store' }); if (navigator.onLine) location.reload(); else throw 0; } catch { txt.textContent = `Hali ulanib boʻlmadi. Ekrandagi ma’lumot ${dateTime(seen)} holatiga.`; } finally { again.disabled = false; } };
  const set = async () => {
    again.hidden = navigator.onLine;
    if (!navigator.onLine) { bar.hidden = false; bar.className = 'net-bar off'; txt.textContent = `Internet yoʻq. Ekrandagi ma’lumot ${dateTime(seen)} holatiga.${S.user?.role === 'leader' ? ' Davomat qurilmada saqlanadi va internet qaytganda yuboriladi.' : ''}`; }
    else { seen = Date.now();
      const was = !bar.hidden && bar.classList.contains('off');
      if (was) { bar.className = 'net-bar on'; txt.textContent = 'Internet qaytdi. Sinxronlanmoqda...'; }
      const r = await processQueue(api, S).catch(() => ({ sent: 0, late: 0 }));
      if (was) { txt.textContent = r.late ? `Sinxronlandi. ${r.late} ta davomat muddatdan keyin yuborilgani uchun tarbiyachi tekshiruviga tushdi.` : r.sent ? `Sinxronlandi: ${r.sent} ta davomat yuborildi.` : 'Sinxronlandi.'; setTimeout(() => { bar.hidden = true; }, 5000); }
    }
    onChange?.(navigator.onLine);
  };
  addEventListener('online', set); addEventListener('offline', set); set();
  const iv = setInterval(() => navigator.onLine && (seen = Date.now()) && processQueue(api, S).catch(() => {}), 60000);
  return () => { removeEventListener('online', set); removeEventListener('offline', set); clearInterval(iv); bar.remove(); };
}
