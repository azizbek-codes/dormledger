// Hisob-kitob qoidalari sinovi (brauzersiz): node tests/mantiq.mjs
// Kompyuter vaqti ataylab Nyu-York qilib qoʻyiladi: natija baribir Toshkent kuni boʻyicha chiqishi kerak.
import './shim.mjs';
const J = '../public/js/';
const M = await import(J + 'data/model.js'), { createDemo } = await import(J + 'data/demo.js'), K = await import(J + 'pages/kit.js'), PRO = await import(J + 'pages/pro.js'), REP = await import(J + 'pages/reports.js'), PAY = await import(J + 'pages/payments.js');
const { dayBase, tkDate, DAY } = M, H = 36e5;
let api = createDemo(), ok = 0, bad = 0;
const t = (name, got, want = true) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { ok++; console.log('  ✓', name); } else { bad++; console.log('  ✗', name, '\n      kutilgan:', b, '\n      chiqdi:  ', a); } };
const part = s => console.log('\n' + s);
const fails = async f => { try { await f(); return false; } catch (e) { return e.message || true; } };
const as = k => api.demoAs(k), once = (fn, ...a) => new Promise(r => { let s; s = fn(...a, v => { r(v); setTimeout(() => s?.()); }); });
const db = () => api.demoState();
const patch = f => { api.demoPatch(f); api = createDemo(); };
const uidOf = (n, role) => `${n}:${Object.entries(db().ttj[n].users).find(([, x]) => x.role === role && x.status === 'active')[0]}`;
const row = (l, n) => l.find(x => x.ttj === n), reps = () => once(api.watchReports);
as('u:u_super');

part('1. Sana: Toshkent kuni 00:00 dan keyingi kun 00:00 gacha');
const [a, z] = [dayBase('2026-12-19'), K.dayEnd('2026-12-19')], inR = s => { const ms = Date.parse(s + '+05:00'); return ms >= a && ms <= z; };
t('19-dekabr 00:00 va 23:59 kiradi', [inR('2026-12-19T00:00:00'), inR('2026-12-19T23:59:59')], [true, true]);
t('18-dekabr 23:59 va 20-dekabr 00:00 kirmaydi', [inR('2026-12-18T23:59:59'), inR('2026-12-20T00:00:00')], [false, false]);
t('Kiritilgan vaqt qurilma mintaqasiga bogʻliq emas', K.parseLocal('2026-12-19T18:00'), Date.parse('2026-12-19T18:00:00+05:00'));
t('Koʻrsatiladigan sana', [K.fmtDT(Date.parse('2026-12-18T20:30:00Z')), K.dmy(a)], ['19.12.2026, 01:30', '19.12.2026']);
const now0 = Date.parse('2026-12-31T21:00:00Z'); // Toshkentda 2027-yil 1-yanvar 02:00
t('Oy va yil chegarasi: «Shu oy» 1-yanvardan', PRO.range('month', now0).map(tkDate), ['2027-01-01', '2027-01-01']);
t('Hisobot davri: semestr yanvarda sentyabrdan', REP.presetRange('term', now0), ['2026-09-01', '2027-01-01']);
t('Hisobot davri: chorak', REP.presetRange('quarter', Date.parse('2026-12-22T07:00:00Z')), ['2026-10-01', '2026-12-22']);
as('u:u_pro'); t('Teskari davr aniq xabar bilan rad etiladi', /tugash sanasi/i.test(await fails(() => api.ttjPeriod(z, a)))); as('u:u_super');

part('2. Bino tuzilmasi va sigʻim');
const n1 = await api.createTtj({ n: 11, name: 'Sinov-A', plan: [7, 15, 9].map((rooms, i) => ({ floor: i + 1, rooms, cap: 4 })) });
const n2 = await api.createTtj({ n: 12, name: 'Sinov-B', plan: [1, 2, 3, 4].map(floor => ({ floor, rooms: 16, cap: 4 })) });
const n3 = await api.createTtj({ n: 13, name: 'Sinov-C', plan: Array.from({ length: 12 }, (_, i) => ({ floor: i + 1, rooms: 20, cap: 3 })) });
await api.createTtj({ n: 14, name: 'Sinov-D', plan: [{ floor: 1, rooms: 5, cap: 2 }] });
const L = n => api.ttjList().find(x => x.n === n);
t('7 + 15 + 9 = 31 xona', L(n1).rooms, 31);
t('4 × 16 × 4 = 64 xona, 256 oʻrin', [L(n2).rooms, L(n2).beds], [64, 256]);
t('12 × 20 × 3 = 240 xona, 720 oʻrin', [L(n3).rooms, L(n3).beds], [240, 720]);
t('1 qavatli bino ishlaydi', [L(14).floors, L(14).rooms, L(14).beds], [1, 5, 10]);
t('Xona raqamlari takrorlanmaydi', new Set(db().ttj[13].g.config.rooms.rooms.map(r => r.id)).size, 240);
patch(R => { R.ttj[13].g.config.rooms.rooms[0].cap = 5; });
t('Bitta xona 3 → 5: 722 oʻrin, boshqa bino 256 da qoladi', [L(13).beds, L(12).beds], [722, 256]);
patch(R => { R.ttj[13].g.config.rooms.rooms[1].state = 'repair'; R.ttj[13].g.config.rooms.rooms[2].type = 'store'; });
t('Ta’mirdagi va ombor xonalar oʻrin bermaydi', L(13).beds, 716);
const T1 = () => api.ttjList().find(x => x.n === 1);
t('Yashovchi va sayt hisobi alohida sanaladi', [T1().residents, Object.values(db().ttj[1].users).filter(u => u.role === 'student').length === Object.values(db().ttj[1].residents).filter(r => r.uid).length], [328, true]);
for (const n of [11, 12, 13, 14]) await api.updateTtj(n, { active: false });
as(uidOf(1, 'admin'));
const res1 = () => Object.entries(db().ttj[1].residents).filter(([, r]) => r.status === 'active'), occ = room => res1().filter(([, r]) => r.room === room).length;
const [rid, r0] = res1().find(([, r]) => r.room === '101'), full = [...new Set(res1().map(([, r]) => r.room))].find(x => occ(x) >= 8);
const before = [occ('101'), occ('102'), res1().length]; await api.updateResident(rid, { room: '102', floor: 1 }, 'sinov');
t('Koʻchirish: eski −1, yangi +1, jami oʻzgarmaydi', [occ('101'), occ('102'), res1().length], [before[0] - 1, before[1] + 1, before[2]]);
t('Toʻla xonaga koʻchirib boʻlmaydi', /boʻsh oʻrin yoʻq/.test(await fails(() => api.updateResident(rid, { room: full, floor: +full[0] }))));

part('3. Panel raqami = roʻyxatdagi yozuvlar');
as('u:u_uadmin'); const ov = await api.univOverview(), S = f => ov.reduce((s, x) => s + f(x), 0);
const F = { cap: x => x.cap, residents: x => x.residents, free: x => x.free, p: x => x.att.present, e: x => x.att.excused, a: x => x.att.absent, u: x => x.att.unmarked, open: x => x.open, late: x => x.late };
const size = (n, k) => { const l = api.drill(n, k); return k === 'cap' ? l.reduce((s, x) => s + x.cap, 0) : k === 'free' ? l.reduce((s, x) => s + x.free, 0) : l.length; };
for (const [k, f] of Object.entries(F)) t(`${k}: har TTJ va jami teng`, [ov.every(x => size(x.ttj, k) === f(x)), size(0, k) === S(f)], [true, true]);
t('1 000 dan katta son ham ochiladi', size(0, 'residents') > 1000 && api.drill(0, 'residents').length === S(F.residents));
as('u:u_pro'); t('Prorektorga talabalar roʻyxati ochilmaydi', !!(await fails(() => api.drill(1, 'a'))));

part('4. Hisobot yoʻli: yuborish, qaytarish, tasdiqlash, tuzatish');
const today = tkDate(Date.now()), from = dayBase(today) - 3 * DAY, to = dayBase(today) + DAY - 1, P = () => { as('u:u_pro'); return row(api.ttjPeriod(from, to), 6); };
patch(R => { for (const [k, r] of Object.entries(R.univ.reports)) if (r.ttj === 6) delete R.univ.reports[k]; });
t('Yuborilmagan: raqamlar yoʻq', [P().state, P().stage, P().total, P().cap], ['gray', 'none', null, null]);
as(uidOf(6, 'admin')); await api.sendReport({ from, to, issues: 'Sinov muammo', help: 'Sinov qaror' });
const rep = async () => (await reps()).find(r => r.ttj === 6); let id = (await rep()).id;
t('Bosqich: mas’ul shaxsda', P().stage, 'curator');
as('u:u_cur'); t('Sababsiz qaytarib boʻlmaydi', !!(await fails(() => api.reviewReport(id, 'return', '')))); await api.reviewReport(id, 'return', 'Raqam xato');
t('Bosqich: tarbiyachiga qaytarilgan', P().stage, 'returned_t');
as(uidOf(6, 'admin')); t('Tarbiyachi sababni koʻradi', (await rep()).curatorNote, 'Raqam xato'); await api.sendReport({ id, issues: 'Sinov muammo', help: 'Sinov qaror' });
as('u:u_cur'); await api.reviewReport(id, 'approve', ''); t('Bosqich: adminda, hali rasmiy emas', [P().stage, P().total], ['admin', null]);
as('u:u_uadmin'); const edit = async (set, reason, restore = []) => { const r = await rep(); return api.editReport(id, { set, restore, reason, base: r.rev || 0 }); }, s0 = (await rep()).snap;
await edit({ reqTotal: 20, reqDone: 17, reqLate: 0, cap: 200, free: 200 - s0.residents, reqOpen: 3 }, 'Kechikkan yoʻq, yangi xona');
const pre = await rep(); t('Tuzatish: manba, qiymat, asos, muallif, vaqt saqlanadi', ['src', 'val', 'reason', 'by', 'at'].every(k => pre.corr.reqLate[k] !== undefined));
await api.reviewReport(id, 'approve', 'Koʻrildi'); const o1 = P();
t('Tasdiqdan keyin prorektor koʻradi (0 — nol boʻlib)', [o1.total, o1.done, o1.open, o1.late, o1.cap, o1.ijro, o1.state], [20, 17, 3, 0, 200, 85, 'ok']);
t('Tafsilot: muammo va kerakli qaror', [o1.report.issues, o1.report.help], ['Sinov muammo', 'Sinov qaror']);
as('u:u_uadmin'); await edit({ reqDone: 0 }, 'Qayta tekshirildi'); const o2 = P();
t('Qayta tasdiqlanmaguncha eski rasmiy son qoladi', [o2.done, o2.stage], [17, 'revising']);
as('u:u_pro'); const seen = (await reps()).find(r => r.id === id); t('Prorektor roʻyxatida ham eski nusxa', seen.corr.reqDone.val, 17);
as('u:u_uadmin'); await api.reviewReport(id, 'approve', ''); const o3 = P(); t('Qayta tasdiq: 0 rasmiy boʻladi', [o3.done, o3.ijro, o3.state, o3.stage], [0, 0, 'bad', 'approved']);
as('u:u_uadmin'); t('Hal etilgan > jami boʻlsa saqlanmaydi', /koʻp/.test(await fails(() => edit({ reqDone: 25 }, 'Xato son')))); await edit({ reqDone: 17 }, 'Tuzatildi'); await api.reviewReport(id, 'approve', '');

part('5. Davr qoidasi: bir necha hisobot, takror, eski nusxalar');
const mk = (n, a, b, at, snap, x = {}) => ({ ttj: n, from: dayBase(a), to: K.dayEnd(b), status: 'approved', byName: 'S', snap, corr: {}, versions: [], history: [], issues: '', help: '', createdAt: at, updatedAt: at, approvedAt: at, ...x });
const sn = (t, d, c = 100) => ({ cap: c, residents: 50, free: 50, emptyRooms: 1, reqTotal: t, reqDone: d, reqOpen: t - d, reqLate: 0 }), D = s => Date.parse(s + 'T12:00:00+05:00');
patch(R => { R.univ.reports = {
  a: mk(1, '2026-10-01', '2026-10-07', D('2026-10-08'), sn(1, 1)), b: mk(1, '2026-10-08', '2026-10-14', D('2026-10-15'), sn(4, 2, 120)), // ikki hafta
  c: mk(1, '2026-10-08', '2026-10-14', D('2026-10-16'), sn(9, 5, 130)), // shu haftaning yangi tasdigʻi
  d: mk(2, '2026-10-01', '2026-10-19', D('2026-10-20'), sn(9, 1)), e: mk(3, '2026-10-01', '2026-10-31', D('2026-11-01'), { residents: 50 }), // eski nusxa: sonlar yetishmaydi
  f: mk(1, '2026-09-10', '2026-09-20', D('2026-09-21'), sn(10, 6)), g: mk(4, '2026-10-20', '2026-11-02', D('2026-11-03'), sn(3, 3)) }; });
as('u:u_pro'); const oct = api.ttjPeriod(dayBase('2026-10-01'), K.dayEnd('2026-10-31')), q = n => row(oct, n);
t('Bir oyda bir necha hisobot jamlanadi, takror davr bir marta (yangi tasdiq)', [q(1).total, q(1).done, q(1).report.skipped], [10, 6, 1]);
t('Oʻrinlar oxirgi hisobotdan', q(1).cap, 130);
t('Eski hisobotda yoʻq son «0» emas, boʻsh', [q(3).total, q(3).state, q(3).residents], [null, 'nodata', 50]);
t('Ikki oyga boʻlingan hisobot tugagan oyiga kiradi, boshlangan oyida «davrdan keyin»', [q(4).state, row(api.ttjPeriod(dayBase('2026-11-01'), K.dayEnd('2026-11-30')), 4).state, row(api.ttjPeriod(dayBase('2026-10-01'), K.dayEnd('2026-11-30')), 4).total], ['partial', 'ok', 3]);
t('Oldingi teng davr shu qoida bilan', [q(1).prevTotal, q(1).prevDone, q(2).prevTotal], [10, 6, null]);
t('Bir kunlik davr: shu kuni tugagan hisobot olinadi', [row(api.ttjPeriod(dayBase('2026-10-14'), K.dayEnd('2026-10-14')), 1).total, row(api.ttjPeriod(dayBase('2026-10-14'), K.dayEnd('2026-10-14')), 1).state], [9, 'bad']);
const oxirgi = api.ttjPeriod(null, null); t('Oxirgi tasdiqlangan hisobotlar: har TTJning eng oxirgisi, taqqoslash undan oldingisi bilan', [row(oxirgi, 1).total, row(oxirgi, 1).prevTotal, row(oxirgi, 2).total, row(oxirgi, 4).total, row(oxirgi, 1).report.used.length, row(oxirgi, 5).stage], [9, 1, 9, 3, 1, 'none']);
patch(R => { R.univ.reports = { a: mk(1, '2026-10-01', '2026-10-07', D('2026-10-08'), sn(1, 1)), b: mk(2, '2026-10-01', '2026-10-07', D('2026-10-08'), sn(9, 1)) }; });
as('u:u_pro'); const two = api.ttjPeriod(dayBase('2026-10-01'), K.dayEnd('2026-10-31')).filter(x => x.report);
t('Ijro: 1/1 va 1/9 → 2/10 = 20%', two.reduce((s, x) => s + x.done, 0) / two.reduce((s, x) => s + x.total, 0) * 100, 20);

part('6. Talaba, dekan, kelib-ketish');
const F1 = db().univ.users.u_dean1.faculty, st = Object.entries(db().ttj[1].users).find(([, x]) => x.role === 'student' && x.hemis?.faculty === F1)[0];
as('1:' + st); const lid = await api.createLeave({ from: Date.now() + DAY, to: Date.now() + 3 * DAY, purpose: 'Sinov ariza', phone: '+998900000000', parentPhone: '+998900000000', text: 'Matn' });
as('u:u_dean2'); t('Boshqa fakultet dekani koʻrmaydi va qaror qila olmaydi', [(await once(api.watchLeaves)).some(l => l.id === lid), !!(await fails(() => api.decideLeave(lid, 'approve')))], [false, true]);
t('Dekan faqat oʻz fakultetini koʻradi', new Set((await once(api.watchLeaves)).map(l => l.faculty)).size <= 1);
as('u:u_dean1'); const rest = () => { const R = db(); return JSON.stringify([R.ttj[1].residents, R.ttj[1].att, R.ttj[1].requests]); }, was = rest();
t('Rad etish sababsiz boʻlmaydi', !!(await fails(() => api.decideLeave(lid, 'reject', '')))); await api.decideLeave(lid, 'approve');
t('Qaror faqat arizani oʻzgartiradi', rest() === was); as('1:' + st); t('Talaba natijani koʻradi', (await once(api.watchLeaves)).find(l => l.id === lid).status, 'approved');
const lv = (await once(api.watchLeaves)).find(l => l.id === lid); t('Tasdiq oʻzi «chiqdi» bermaydi', [lv.exitAt || 0, lv.returnedAt || 0], [0, 0]);

part('7. Turniket: ichida, tashqarida, noma’lum');
as(uidOf(1, 'admin')); const pres = async () => (await once(api.watchPresence)).map;
const m0 = await pres(), un = Object.values(m0).filter(x => ['never', 'unknown'].includes(x.status));
t('Yozuvi yoʻq yoki qurilma uzilgan: «chiqdi» emas, noma’lum', [un.length > 0, un.every(x => x.in === null)], [true, true]);
t('Uch holat yigʻindisi = yashovchilar', Object.values(m0).length, res1().length);
const who = Object.keys(m0).find(k => m0[k].status === 'out' || m0[k].status === 'out_bad' || m0[k].status === 'in'), N = Date.now(), base = (await api.studentCard(who)) && N;
const only = id => patch(R => { R.ttj[1].gate.ext = (R.ttj[1].gate.ext || []).filter(e => e.rid !== id); }); only(who); as(uidOf(1, 'admin'));
await api.gateIngest([{ id: 'x1', rid: who, dir: 'in', at: N - 5000 }]); const p1 = (await pres())[who];
t('Yangi kirish hodisasi holatni yangilaydi', [p1.in, p1.at], [true, N - 5000]);
t('Bir xil hodisa ikki marta yozilmaydi', await api.gateIngest([{ id: 'x1', rid: who, dir: 'in', at: N - 5000 }]), 0);
await api.gateIngest([{ id: 'x2', rid: who, dir: 'in', at: N - 3000 }]); t('60 soniya ichidagi takroriy bosish hisobga olinmaydi', (await pres())[who].at, N - 5000);
await api.gateIngest([{ id: 'x3', rid: who, dir: 'out', at: N - 6 * H }]); t('Kech kelgan eski hodisa oxirgi holatni almashtirmaydi', (await pres())[who].in, true);
t('Tungi davomat oʻzgarmaydi (alohida hisob)', JSON.stringify(db().ttj[1].att).length > 0 && ov.find(x => x.ttj === 1).att.present, (as('u:u_uadmin'), (await api.univOverview()).find(x => x.ttj === 1).att.present));

part('8. Takror sanalmaslik: murojaat, toʻlov, inventar, coin');
const R0 = db(), [qid, rq] = Object.entries(R0.ttj[1].requests).find(([, r]) => r.status === 'done' && r.authorUid && Date.now() - (r.doneAt || 0) < 6 * DAY) || Object.entries(R0.ttj[1].requests).find(([, r]) => r.status === 'done' && r.authorUid);
patch(R => { R.ttj[1].requests[qid].doneAt = Date.now() - H; R.ttj[1].requests[qid].confirmed = false; }); as('1:' + rq.authorUid);
const tot = () => { const l = Object.values(db().ttj[1].requests); return l.length; }, t0 = tot();
const one = (await once((cb) => api.watchRequests({ scope: 'mine', max: 200 }, cb))).find(x => x.id === qid); const err = await fails(() => api.act(one, 'reopen', { text: 'Yana buzildi', reason: 'Yana buzildi' }));
t('Qayta ochilgan murojaat yangi yozuv boʻlmaydi', [err, tot(), db().ttj[1].requests[qid].status !== 'done'], [false, t0, true]);
const acc = PAY.calcAccount({ total: 1000, dues: [] }, null, [{ amount: 400, status: 'confirmed' }, { amount: 400, status: 'pending' }, { amount: 100, status: 'rejected' }]); t('Faqat tasdiqlangan toʻlov hisoblanadi', [acc.paid, acc.remaining], [400, 600]);
as(uidOf(1, 'admin')); const inv = await api.glist('inventory', []), i0 = inv.find(x => !x.deleted && x.room); await api.gupdate('inventory', i0.id, { room: '102', floor: 1 });
t('Koʻchirilgan jihoz soni oʻzgarmaydi', (await api.glist('inventory', [])).length, inv.length);
const coins = () => api.coinRating(9999).find(x => x.rid === who)?.coins || 0, aid = await api.createAct({ title: 'Sinov tadbir', kind: 'event', at: Date.now() - H, floor: 0 });
await api.markAct(aid, who, { attended: true }); await api.markAct(aid, who, { attended: true }); const c0 = coins(); await api.closeAct(aid);
t('Coin bir marta beriladi, tadbir ikki marta yakunlanmaydi', [coins() - c0, !!(await fails(() => api.closeAct(aid)))], [1, true]);

console.log(`\nJami: ${ok} oʻtdi, ${bad} xato`); process.exit(bad ? 1 : 0);
