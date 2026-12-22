// Avtomatik eslatmalar. Serverda ishlovchi vazifa (cron) bepul tarifda yoʻq, shuning uchun eslatmalar FAQAT sayt/ilova ochiq turganda
// (kirganda va har 5 daqiqada) hisoblanadi va foydalanuvchining oʻziga bildirishnoma sifatida yoziladi. Yopiq telefonga push yuborilmaydi.
// Takrorlanmaslik: har hodisa uchun bitta kalit (bildirishnoma hujjati nomi), qurilmada ham «bajarildi» belgisi saqlanadi.
import { dutyDate, dayBase, MIN, ATT_DEFAULT, tkDate, hm, accountOf } from './model.js';
import { apptStart } from '../pages/reception.js';
import { collect } from '../pages/health.js';
import { fmtDate } from '../pages/kit.js';

const DK = 'sd_rem_done';
const done = () => { try { return JSON.parse(localStorage.getItem(DK) || '{}'); } catch { return {}; } };

export function startReminders(api, S) {
  let stopped = false, limitsDone = false;
  const D = done(), today = tkDate(Date.now());
  for (const k of Object.keys(D)) if (D[k] < today) delete D[k];
  const save = () => localStorage.setItem(DK, JSON.stringify(D));
  const me = () => S.user;
  async function say(key, text, link, imp) {
    if (D[key]) return; D[key] = today; save();
    await api.notify([{ to: me().uid, text, cat: link === '#/attendance' ? 'att' : 'info', link, imp: !!imp, key: key.slice(0, 80), fromName: 'Tizim' }]).catch(() => {});
  }
  async function run() {
    const u = me(); if (stopped || !u || u.status !== 'active' || !navigator.onLine) return;
    const now = api.now(), cfg = { ...ATT_DEFAULT, ...(S.attCfg || {}) }, date = dutyDate(now), min = (now - dayBase(date)) / MIN;
    try {
      if (u.role === 'leader' && u.floor && min >= cfg.openMin - 1 && min < cfg.headHardMin) {
        const doc = (await api.attRange(date, date, u.floor))[0];
        if (!doc?.submittedAt) {
          if (min < cfg.dueMin - 5) await say(`att_open_${date}`, `Davomat boshlandi. ${hm(dayBase(date) + cfg.dueMin * MIN)} gacha yuboring.`, '#/attendance');
          else if (min < cfg.dueMin) await say(`att_soon_${date}`, `Davomatni yuborish vaqti yaqin: ${hm(dayBase(date) + cfg.dueMin * MIN)}.`, '#/attendance', true);
          else if (min < cfg.leaderHardMin) await say(`att_late_${date}`, 'Davomat kechikmoqda. Iltimos, hozir yuboring.', '#/attendance', true);
        } else {
          const until = Math.min(dayBase(date) + cfg.leaderHardMin * MIN, doc.submittedAt + cfg.leaderEditMin * MIN);
          if (until - now < 8 * MIN && until > now) await say(`att_edit_${date}`, `Tahrirlash vaqti ${hm(until)} da tugaydi.`, '#/attendance', true);
        }
      }
      if (u.role === 'admin' && min >= cfg.dueMin + 5 && min < cfg.headHardMin) {
        const docs = await api.attRange(date, date), sub = new Set(docs.filter(d => d.submittedAt).map(d => d.floor)), fl = (S.pub?.floors || 4), miss = [];
        for (let f = 1; f <= fl; f++) if (!sub.has(f)) miss.push(f);
        if (miss.length) await say(`att_miss_${date}`, `${miss.join(', ')}-qavat davomati hali yuborilmagan.`, '#/attendance', true);
      }
      if (u.role === 'student') {
        const leaves = await api.glist('leaves', [['uid', '==', u.uid]]).catch(() => []);
        for (const l of leaves) if (l.status === 'approved' && !l.returnedAt && l.to - now < 864e5 && l.to > now - 6 * 864e5) await say(`leave_${l.id}_${tkDate(now)}`, l.to > now ? `Qaytish sanangiz yaqin: ${fmtDate(l.to)}.` : 'Qaytish muddati oʻtdi. Qaytgan boʻlsangiz «Qaytdim» ni bosing yoki muddatni uzaytiring.', '#/leaves', true);
        const appts = await api.glist('appts', [['uid', '==', u.uid]]).catch(() => []);
        for (const a of appts) if (['booked', 'confirmed'].includes(a.status)) { const st = apptStart(a); if (st > now && st - now < 24 * 36e5) await say(`appt_${a.id}_${tkDate(now)}`, `Tarbiyachi qabuli: ${a.date === tkDate(now) ? 'bugun' : 'ertaga'} ${a.time}.`, '#/reception', true); }
        const fees = await api.gget('config', 'fees').catch(() => null);
        if (fees?.total) {
          const [acc, pays] = await Promise.all([api.glist('feeAcc', [['uid', '==', u.uid]]).catch(() => []), api.glist('payments', [['uid', '==', u.uid]]).catch(() => [])]);
          const c = accountOf(fees, acc, pays, { rid: u.residentId, uid: u.uid }, now);
          if (c.remaining > 0 && c.next && (c.next.date - now < 3 * 864e5)) await say(`pay_${fees.year}_${tkDate(c.next.date)}`, c.next.date < now ? 'Toʻlov muddati oʻtgan. Iltimos, toʻlovni amalga oshiring.' : `Toʻlov muddati yaqin: ${fmtDate(c.next.date)}.`, '#/payments', true);
        }
      }
      if (u.role === 'admin') {
        const lv = await api.glist('leaves', [['status', '==', 'approved']]).catch(() => []), late = lv.filter(l => !l.returnedAt && l.to < now);
        if (late.length) await say(`leave_late_${tkDate(now)}`, `${late.length} talaba ruxsat muddatidan keyin ham qaytmagan.`, '#/leaves?f=late', true);
        if (!limitsDone && u.actAs === 'super') { limitsDone = true;
          const sz = (await collect(api, S).catch(() => [])).find(x => x.key === 'size');
          if (sz?.level) await say(`limit_${[70, 85, 95][sz.level - 1]}_${tkDate(Date.now()).slice(0, 7)}`, `Bepul xotira taxminan ${sz.pct}% band. Zaxira oling va eski ma’lumotni arxivlang.`, '#/health', true);
        }
      }
    } catch (e) { console.warn('eslatma', e); }
  }
  run(); const iv = setInterval(run, 5 * 6e4);
  return () => { stopped = true; clearInterval(iv); };
}
