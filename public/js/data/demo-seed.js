// Demo uchun namuna ma’lumot: universitet darajasi (admin, prorektor, dekanlar, mas’ul shaxs) va 9 ta TTJ.
// Barcha ism, raqam va HEMIS ma’lumotlari — namuna. Haqiqiy talabalar emas.
import { CATS, HOUR, DAY, MIN, ATT_DEFAULT, dutyDate, tkDate, dayBase, defaultCats, catsDoc, TTJS, FACULTIES, ttjName, UNIVERSITY } from './model.js';
export { EMERGENCY };
import { DEFAULT_PUBLIC } from './api.js';

const EMERGENCY = [{ name: 'Yongʻin xizmati', phone: '101' }, { name: 'Ichki ishlar', phone: '102' }, { name: 'Tez tibbiy yordam', phone: '103' }, { name: 'Gaz xizmati', phone: '104' }];
const FN_M = ['Aziz', 'Bobur', 'Jahongir', 'Sardor', 'Ulugʻbek', 'Doston', 'Shohruh', 'Nodir', 'Islom', 'Temur', 'Akmal', 'Sherzod', 'Rustam', 'Otabek', 'Bekzod', 'Javohir', 'Behruz', 'Jasur', 'Shahzod', 'Sanjar',
  'Farrux', 'Oybek', 'Dilshod', 'Elyor', 'Hasan', 'Husan', 'Ilhom', 'Komil', 'Laziz', 'Mirjalol', 'Murod', 'Nurbek', 'Odil', 'Ravshan', 'Samandar', 'Suhrob', 'Umid', 'Xurshid', 'Zafar', 'Ziyodulla'];
const FN_F = ['Malika', 'Dilnoza', 'Gulnoza', 'Madina', 'Zarina', 'Shahnoza', 'Nigora', 'Feruza', 'Sevara', 'Kamola', 'Umida', 'Lola', 'Nodira', 'Aziza', 'Gulnora', 'Mohira', 'Barno', 'Charos', 'Dildora', 'Fotima',
  'Hulkar', 'Iroda', 'Komila', 'Laylo', 'Mavluda', 'Muhabbat', 'Nafisa', 'Nargiza', 'Oydin', 'Parizoda', 'Ra’no', 'Sabina', 'Saodat', 'Sitora', 'Surayyo', 'Tamara', 'Xurshida', 'Yulduz', 'Zebo', 'Zuhra'];
const LN = ['Abdullayev', 'Rasulov', 'Karimov', 'Toshmatov', 'Yoʻldoshev', 'Ergashev', 'Qodirov', 'Sobirov', 'Rahimov', 'Nazarov', 'Hasanov', 'Mirzayev', 'Ismoilov', 'Xolmatov', 'Joʻrayev', 'Saidov', 'Aliyev', 'Tursunov', 'Umarov', 'Yusupov',
  'Salimov', 'Olimov', 'Sultonov', 'Normatov', 'Haydarov', 'Murodov', 'Usmonov', 'Fayziyev', 'Gʻaniyev', 'Boboyev', 'Shodmonov', 'Turdiyev', 'Ochilov', 'Bekmurodov', 'Ortiqov', 'Eshonqulov', 'Jalilov', 'Nosirov', 'Roziqov', 'Valiyev'];
const fem = ln => ln.replace(/(ov|ev|yev)$/, m => m + 'a');
// Har chaqiriqda yangi, takrorlanmaydigan ism (40 ism × 40 familiya = 1600 erkak va 1600 ayol). Tartib har safar bir xil.
let used = { m: 0, f: 0 };
const nm = (_, f) => { const i = ((f ? used.f++ : used.m++) * 37) % 1600, a = i % 40, b = (a + Math.floor(i / 40) * 7 + 3) % 40; return f ? `${FN_F[a]} ${fem(LN[b])}` : `${FN_M[a]} ${LN[b]}`; };
// Qavat jinsi: juft qavat — qizlar, toq qavat — yigitlar (bitta xonada bir jinsdagilar yashaydi)
const girls = floor => floor % 2 === 0;
const pad = (x, n) => String(x).padStart(n, '0');
let seq = 0;
const rid = () => 'n' + (++seq).toString(36);

// ---- Namuna uchun «tasodif»: matndan hisoblanadi, shuning uchun har safar bir xil chiqadi (Math.random ishlatilmaydi) ----
export function hash(s) { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } x ^= x >>> 15; x = Math.imul(x, 2246822507); x ^= x >>> 13; return x >>> 0; }
// Oʻquv yili boshi (1-sentabr). Yozda ochilsa, oʻtgan oʻquv yili olinadi.
export const yearStart = now => { const [y, m] = tkDate(now).split('-').map(Number); return dayBase(`${m >= 9 ? y : y - 1}-09-01`); };
// Shu kunning ish soatlaridagi tasodifiy vaqt (daqiqa va soniyasi har xil). Bugungi kun uchun hozirdan oldin.
export const timeOn = (t, salt, now, from = 8, to = 20) => { const x = dayBase(tkDate(t)) + from * HOUR + (hash(salt + ':t') % ((to - from) * 3600)) * 1000; return x < now ? x : Math.min(t, now) - (hash(salt + ':u') % 3000) * 1000; };
// Oʻtgan kunlardagi vaqtni 08:00–21:00 oraligʻiga siqadi: tartib saqlanadi, kechasi 03:28 da yozilgan murojaat boʻlmaydi
const human = (t, now) => { const b = dayBase(tkDate(t)); return b < dayBase(tkDate(now)) ? b + 8 * HOUR + (t - b) * 13 / 24 : t; };

// Tunda (22:00–07:00) talaba ichkaridami. Turniket ham, davomat ham SHU qoidadan oʻqiydi, shuning uchun bir-biriga mos.
// Qavatlar har xil: 96, 91, 88, 94, 93 %; shanbaga oʻtar kecha biroz kam; ba’zi talabalar koʻproq qoldiradi.
const NIGHT = [96, 91, 88, 94, 93];
export function nightIn(id, floor, date) {
  const n = parseInt(id.slice(1), 10) || 1, wd = new Date(dayBase(date) + 12 * HOUR).getUTCDay();
  const often = hash(id + ':q') % 12 === 0 ? 22 : -2;
  return hash(id + ':n' + date) % 1000 < (NIGHT[(floor + n - 2) % 5] - often - (wd === 6 ? 3 : 0) + hash(n + 'f' + floor + date) % 3 - 1) * 10;
}

const REQ_TEXT = {
  electric: [['Rozetka ishlamayapti', 'Deraza yonidagi rozetka kecha kechqurundan beri ishlamayapti.'], ['Lampa yonmayapti', 'Shiftdagi lampalardan biri kuygan.'], ['Koridorda chiroq oʻchgan', 'Koridor oxirida qorongʻi.', 'corridor']],
  water: [['Kran oqyapti', 'Kran yopilsa ham suv tomib turibdi.'], ['Issiq suv yoʻq', 'Ertalab dushda faqat sovuq suv chiqdi.', 'bath'], ['Suv bosimi past', 'Kechqurun suv juda sekin oqadi.', 'bath']],
  heating: [['Batareya sovuq', 'Batareyaning yarmi isimayapti.'], ['Xona sovuq', 'Kechasi xona juda sovib ketyapti.']],
  doors: [['Eshik qulfi buzilgan', 'Kalit qiyin aylanadi, ba’zida ochilmaydi.'], ['Eshik yopilmayapti', 'Eshik pastga tushib, polga tegib qolgan.']],
  furniture: [['Karavat singan', 'Karavatning bitta oyogʻi qimirlab turibdi.'], ['Shkaf eshigi tushgan', 'Shkafning oʻng eshigi ilgagidan chiqqan.'], ['Stul yetishmaydi', 'Xonada bitta stul kam.']],
  sanitary: [['Hojatxona bachogi oqyapti', 'Suv toʻxtamay oqib turibdi.', 'bath'], ['Rakovina tiqilgan', 'Suv juda sekin ketyapti.', 'bath']],
  cleaning: [['Koridor tozalanmagan', 'Ertalabdan beri koridorda axlat turibdi.', 'corridor'], ['Axlat qutisi toʻlgan', 'Koridordagi quti toʻlib ketgan.', 'corridor'], ['Oshxona iflos', 'Kechki ovqatdan keyin tozalanmagan.', 'kitchen']],
  kitchen: [['Plita ishlamayapti', 'Chap tomondagi plita yonmayapti.', 'kitchen'], ['Muzlatkich sovutmayapti', 'Oshxonadagi muzlatkich ichi iliq.', 'kitchen']],
  internet: [['Wi-Fi uzilib qolyapti', 'Kechqurun 21:00 dan keyin internet tez-tez uziladi.']],
  noise: [['Kechasi shovqin', 'Yarim tundan keyin baland musiqa eshitiladi.']],
  idea: [['Kutubxona burchagi kerak', 'Qavat zaliga kitob javoni qoʻyilsa yaxshi boʻlardi.'], ['Velosiped uchun joy', 'Hovliga velosiped qoʻyadigan joy kerak.']],
  other: [['Deraza yopilmaydi', 'Derazaning ilgagi singan, sovuq kiryapti.']],
};
const DONE_TEXT = { usta: 'Tuzatildi, tekshirib koʻrildi.', elec: 'Almashtirildi, tekshirib koʻrildi.', tech: 'Ta’mirlandi, ishlayapti.', clean: 'Tozalandi.', noise: 'Xona bilan gaplashildi, ogohlantirildi.', internet: 'Router qayta sozlandi.', idea: 'Taklif koʻrib chiqildi va rejaga kiritildi.' };

export function emptyStore(pub) {
  return { counter: 0, g: {}, residents: {}, att: {}, attLog: {}, directory: [], attCfg: { ...ATT_DEFAULT }, system: { mode: 'normal' },
    cats: catsDoc(defaultCats()), users: {}, staff: { routing: {}, admins: [], binobons: [], leaders: {}, names: {}, roles: {} },
    requests: {}, events: {}, notifs: {}, invites: {}, audit: [], pub };
}

export function seedAll(now = Date.now()) {
  seq = 0; used = { m: 0, f: 0 };
  const ttj = {}, grants = {};
  for (const n of TTJS) ttj[n] = seedTtj(n, now, grants);
  const univ = seedUniv(now, grants);
  seedLeaves(univ, ttj, now);
  seedReports(univ, ttj, now);
  return { v: 8, session: null, clock: 0, univ, ttj };
}

// ---- Universitet darajasi ----
function seedUniv(now, grants) {
  const st = emptyStore({ ...DEFAULT_PUBLIC, dormName: 'Talabalar turar joylari', university: UNIVERSITY, emergency: EMERGENCY, contacts: [{ title: 'TTJ boʻyicha admin', name: '', phone: '+998 00 100 00 00' }] });
  const U = (name, role, email, extra = {}) => ({ name, email, role, status: 'active', floor: 0, room: '', ttj: 0, createdAt: timeOn(now - 110 * DAY, email, now), lastRequestAt: 0, lastSeenAt: now - (20 + hash(email) % 400) * MIN, ...extra });
  st.users = {
    u_super: U('Azizbek Ahmadov', 'super', 'superadmin@demo.uz'),
    u_uadmin: U('Anvar Qosimov', 'uadmin', 'admin@demo.uz', { grantedBy: 'u_super', title: 'TTJ boʻyicha admin' }),
    u_pro: U('Botir Yoʻlchiyev', 'prorector', 'prorektor@demo.uz', { grantedBy: 'u_uadmin', title: 'Yoshlar masalalari boʻyicha prorektor' }),
    u_cur: U('Shoira Rahmonova', 'curator', 'masul@demo.uz', { grantedBy: 'u_uadmin', title: 'TTJlar boʻyicha mas’ul shaxs' }),
    u_dean1: U('Abror Tojiyev', 'dean', 'dekan.it@demo.uz', { grantedBy: 'u_uadmin', faculty: FACULTIES[0], title: `${FACULTIES[0]} fakulteti dekani` }),
    u_dean2: U('Iqbol Quvondiqova', 'dean', 'dekan.iqt@demo.uz', { grantedBy: 'u_uadmin', faculty: FACULTIES[1], title: `${FACULTIES[1]} fakulteti dekani` }),
  };
  const G = (uid, by, at) => { const u = st.users[uid]; grants[u.email] = { name: u.name, email: u.email, role: u.role, ttj: 0, floor: 0, title: u.title || '', faculty: u.faculty || '', by, byName: st.users[by].name, byRole: st.users[by].role, at: timeOn(at, 'g' + uid, now, 9, 16), status: 'joined', uid, joinedAt: timeOn(at, 'g' + uid, now, 9, 16) + (20 + hash(uid) % 90) * MIN }; };
  G('u_uadmin', 'u_super', now - 109 * DAY);
  for (const id of ['u_pro', 'u_cur', 'u_dean1', 'u_dean2']) G(id, 'u_uadmin', now - 107 * DAY);
  // Hali roʻyxatdan oʻtmagan (email kutilmoqda) namuna
  grants['dekan.muh@demo.uz'] = { name: 'Mahmud Zokirov', email: 'dekan.muh@demo.uz', role: 'dean', ttj: 0, floor: 0, title: `${FACULTIES[2]} fakulteti dekani`, faculty: FACULTIES[2], by: 'u_uadmin', byName: st.users.u_uadmin.name, byRole: 'uadmin', at: timeOn(now - 2 * DAY, 'muh', now), status: 'waiting', uid: null };
  // TTJ xodimlarini qoʻshgan — mas’ul shaxs
  for (const g of Object.values(grants)) if (g.by === '@cur') { g.by = 'u_cur'; g.byName = st.users.u_cur.name; }
  st.grants = grants;
  // HEMIS da bor, lekin TTJga yoʻllanmasi yoʻq talaba (kira olmasligini sinash uchun)
  st.hemisOther = { '399900001': { name: 'Yoʻllanmasiz talaba', faculty: FACULTIES[3], course: 2 } };
  return st;
}

// ---- Bitta TTJ ----
function seedTtj(n, now, grants) {
  const rich = n === 1;
  const F = rich ? 4 : 4 + (n % 2), RPF = rich ? 16 : 12 + (n % 3) * 2, CAP = rich ? 8 : 4;
  const Y0 = yearStart(now), sinceY = Math.max(1, Math.floor((now - Y0) / DAY));
  const P = `t${n}_`, k0 = n * 13;
  const st = emptyStore({ ...DEFAULT_PUBLIC, dormName: ttjName(n), university: UNIVERSITY, floors: F, roomsPerFloor: RPF, bedsPerRoom: CAP, emergency: EMERGENCY, contacts: [] });
  const U = (name, role, email, extra = {}) => ({ name, email, role, status: 'active', floor: 0, room: '', ttj: n, title: '', createdAt: timeOn(now - 100 * DAY, email, now), lastRequestAt: 0, lastSeenAt: now - (3 + hash(email) % 1700) * MIN, ...extra });
  const users = {
    [P + 'admin']: U(nm(k0 + 1, true), 'admin', `tarbiyachi${n}@demo.uz`, { title: 'Tarbiyachi', grantedBy: 'u_cur' }),
    [P + 'bino']: U(nm(k0 + 2), 'binobon', `binobon${n}@demo.uz`, { title: 'Binobon', grantedBy: 'u_cur' }),
    [P + 'head']: U(nm(k0 + 3), 'leader', `koordinator${n}@demo.uz`, { grantedBy: P + 'admin' }),
    [P + 'tech']: U(nm(k0 + 4), 'tech', `santexnik${n}@demo.uz`, { title: 'Santexnik', routeApplied: true, grantedBy: P + 'bino' }),
    [P + 'elec']: U(nm(k0 + 5), 'tech', `elektrik${n}@demo.uz`, { title: 'Elektrik', routeApplied: true, grantedBy: P + 'bino' }),
    [P + 'clean']: U(nm(k0 + 6, true), 'cleaner', `farrosh${n}@demo.uz`, { title: 'Farrosh', routeApplied: true, grantedBy: P + 'bino' }),
    [P + 'guard']: U(nm(k0 + 7), 'guard', `qorovul${n}@demo.uz`, { title: 'Qorovul', grantedBy: P + 'bino' }),
  };
  for (let f = 1; f <= F; f++) users[P + 'l' + f] = U(nm(k0 + 8 + f, girls(f)), 'leader', `sardor${n}.${f}@demo.uz`, { floor: f, grantedBy: P + 'admin' });
  users[P + 'usta'] = U(nm(k0 + 9 + F), 'tech', `usta${n}@demo.uz`, { title: 'Usta', routeApplied: true, grantedBy: P + 'bino' });
  // Ruxsatlar (grants) — kim kimni qoʻshgan
  for (const [id, u] of Object.entries(users)) {
    const by = u.grantedBy, byU = users[by];
    grants[u.email] = { name: u.name, email: u.email, role: u.role, ttj: n, floor: u.floor || 0, title: u.title || '', faculty: '', by: by === 'u_cur' ? '@cur' : by, byName: byU?.name || '', byRole: byU?.role || 'curator', at: timeOn(now - 99 * DAY, 'g' + id, now, 9, 16), status: 'joined', uid: id, joinedAt: timeOn(now - 99 * DAY, 'g' + id, now, 9, 16) + (15 + hash(id) % 180) * MIN };
  }
  if (rich) grants['elektrik1.yangi@demo.uz'] = { name: nm(0), email: 'elektrik1.yangi@demo.uz', role: 'tech', ttj: 1, floor: 0, title: 'Elektrik', faculty: '', by: P + 'bino', byName: users[P + 'bino'].name, byRole: 'binobon', at: now - 317 * MIN, status: 'waiting', uid: null };

  // Yashovchilar (yoʻllanma olgan, toʻlov qilgan talabalar; ma’lumot HEMIS dan — namuna)
  const residents = {};
  let k = 0;
  for (let f = 1; f <= F; f++) for (let i = 1; i <= RPF; i++) {
    const room = `${f}${pad(i, 2)}`;
    const cnt = (f * 7 + i * 5 + n) % (rich ? 6 : 3) + (rich ? 3 : 2) - ((i + n) % 9 === 0 ? 9 : 0); // ba’zi xonalar boʻsh
    for (let j = 0; j < Math.max(0, Math.min(cnt, CAP)); j++, k++) {
      const female = girls(f), hemisId = `3${n}${pad(k + 1, 7)}`;
      const fac = FACULTIES[(k + n) % FACULTIES.length], course = (k % 4) + 1;
      const id = P + 'r' + k, h0 = hash(id + ':add') % 100;
      // Joylashgan sana: 25-avgustdan 20-sentabrgacha (koʻpchiligi 28-avgust – 6-sentabr); har beshinchisini tarbiyachi qoʻshgan
      const byT = hash(id + ':by') % 5 === 0, day = h0 < 65 ? -4 + h0 % 10 : h0 < 80 ? -7 + h0 % 3 : 6 + h0 % 14, added = timeOn(Math.min(Y0 + day * DAY, now - DAY), id + 'add', now, 9, 18);
      residents[id] = { name: nm(k * 3 + n, female), patronymic: '', phone: `+998 00 2${n}${pad(k + 1, 5).replace(/(.)(..)(..)/, '$1 $2 $3')}`, floor: f, room, uid: null, status: 'active',
        addedBy: byT ? P + 'admin' : 'hemis', addedByName: byT ? users[P + 'admin'].name : 'HEMIS', addedAt: added, updatedAt: added,
        // Face ID: faqat «kiritilgan / kiritilmagan». Surat yoki yuz shabloni bu saytda hech qayerda saqlanmaydi
        face: !(hash(id + ':never') % 60 === 1 || hash(id + ':face') % 40 === 0),
        hemisId, paid: true, hemis: { faculty: fac, course, group: `${fac.slice(0, 2).toUpperCase()}-${course}${pad((k % 12) + 1, 2)}`, form: 'Kunduzgi', basis: k % 3 ? 'Kontrakt' : 'Grant', order: `Yoʻllanma №${n}${pad(k + 1, 4)}` } };
    }
  }
  // HEMIS orqali kirgan namuna talabalar (hisobi bor)
  const STU = [['s1', 3, '305'], ['s2', 2, '212'], ['s3', 1, '108'], ['s4', 4, '401']];
  for (const [s, f, room] of STU) {
    const r = Object.entries(residents).find(([, x]) => x.room === room && !x.uid) || Object.entries(residents).find(([, x]) => x.floor === f && !x.uid);
    if (!r) continue;
    const [rk, x] = r;
    // Namuna: dekanlar arizani koʻrishi uchun s1 — 1-fakultet, s2 — 2-fakultet
    if (s === 's1' || s === 's3') x.hemis = { ...x.hemis, faculty: FACULTIES[0], group: `AT-${x.hemis.course}01` };
    if (s === 's2' || s === 's4') x.hemis = { ...x.hemis, faculty: FACULTIES[1], group: `IQ-${x.hemis.course}02` };
    users[P + s] = { name: x.name, email: '', role: 'student', status: 'active', floor: x.floor, room: x.room, ttj: n, residentId: rk, hemisId: x.hemisId, hemis: x.hemis, phone: x.phone, createdAt: x.addedAt + 2 * DAY, lastRequestAt: 0, lastSeenAt: now - (30 + hash(P + s) % 500) * MIN };
    x.uid = P + s; x.face = !(n === 2 && s === 's3'); // namuna: 2-TTJdagi bitta talaba hali kiritmagan
  }
  // Talabalarning taxminan toʻrtdan uchi saytda roʻyxatdan oʻtgan
  const freeRes = Object.entries(residents).filter(([, x]) => !x.uid).sort(([a], [b]) => hash(a + ':reg') - hash(b + ':reg'));
  for (const [rk, x] of freeRes.slice(0, Math.round(freeRes.length * (71 + n * 4 % 9) / 100))) {
    const id = P + 'u' + rk.split('r').pop();
    users[id] = { name: x.name, email: '', role: 'student', status: 'active', floor: x.floor, room: x.room, ttj: n, residentId: rk, hemisId: x.hemisId, hemis: x.hemis, phone: x.phone, createdAt: Math.min(timeOn(x.addedAt + (1 + hash(rk) % 25) * DAY, id, now), now - HOUR), lastRequestAt: 0, lastSeenAt: now - (5 + hash(id + 'seen') % 9000) * MIN };
    x.uid = id;
  }

  // Yoʻnaltirish va xodimlar xaritasi
  const routing = {};
  for (const c of CATS) routing[c.id] = c.route === 'tech' ? [P + (['electric', 'kitchen'].includes(c.id) ? 'elec' : ['doors', 'furniture'].includes(c.id) ? 'usta' : 'tech')] : c.route === 'cleaner' ? [P + 'clean'] : c.route === '@floor' ? ['@floor'] : [];
  const staffIds = Object.keys(users).filter(id => users[id].role !== 'student');
  st.staff = {
    routing, admins: [P + 'admin'], binobons: [P + 'bino'],
    leaders: { 0: [P + 'head'], ...Object.fromEntries(Array.from({ length: F }, (_, i) => [i + 1, [P + 'l' + (i + 1)]])) },
    names: Object.fromEntries(staffIds.map(id => [id, users[id].name])),
    roles: Object.fromEntries(staffIds.map(id => [id, { role: users[id].role, floor: users[id].floor || 0, ...(users[id].title ? { title: users[id].title } : {}) }])),
  };

  // Murojaatlar
  const requests = {}, events = {}, raw = [];
  const shift = (hash('sh' + n) % 23) * MIN, ago = x => human(now - x * HOUR - shift, now);
  const R = (author, o, evs) => {
    const a = users[P + author]; if (!a) return;
    const r = { no: 0, authorUid: P + author, authorName: a.name, authorRoom: a.room, sensitive: false, floor: a.floor, placeType: 'room', place: a.room,
      desc: '', urgency: 'normal', status: 'new', accepted: false, confirmed: false, assignees: [], assigneeNames: [], photoCount: 0, reopenCount: 0, ...o };
    r.slaH = { low: 168, normal: 72, urgent: 24 }[r.urgency];
    r.updatedAt = evs[evs.length - 1][1];
    if (r.placeType === 'area') r.floor = a.floor;
    for (const k in r) if (r[k] === undefined) delete r[k];
    raw.push([r, evs.map(([type, at, by, text = '']) => ({ id: rid(), type, at, by: P + by, byName: users[P + by].name, byRole: users[P + by].role, text }))]);
    return r;
  };
  const as = id => ({ assignees: [P + id], assigneeNames: [users[P + id].name] });
  const sh = (n % 4) * 3; // TTJlar orasida vaqt farqi
  // Har TTJda boshqacha namuna matnlar
  const pick = a => a[n % a.length];
  const CLEAN = ['1-qavat koridori tozalanmagan', 'Oshxonada axlat qutisi toʻlib ketgan', 'Zinapoyada pol yuvilmagan', 'Dushxonada mogʻor paydo boʻlgan', 'Kir yuvish xonasi iflos'];
  const WATER = ['Dushda issiq suv yoʻq', 'Rakovina tiqilib qolgan', 'Kran tomchilab turibdi', 'Suv bosimi juda past'];
  const ELEC = ['Xonada chiroq yonmayapti', 'Rozetka ishlamayapti', 'Koridorda yorugʻlik yoʻq', 'Avtomat tez-tez oʻchib qolyapti'];
  R('s3', { category: 'heating', title: 'Batareya sovuq', desc: 'Xonadagi batareya ikki kundan beri isimayapti.', ...as('tech'), status: 'done', accepted: true, createdAt: ago(240), acceptedAt: ago(238), startedAt: ago(220), doneAt: ago(200) },
    [['created', ago(240), 's3'], ['accept', ago(238), 'tech'], ['start', ago(220), 'tech'], ['done', ago(200), 'tech', 'Batareyadagi havo chiqarildi, endi isiyapti.']]);
  R('s1', { category: 'furniture', title: 'Shkaf eshigi chiqib ketgan', desc: 'Kiyim shkafining chap eshigi ilgagidan chiqib ketgan.', ...as('usta'), status: 'done', accepted: true, createdAt: ago(76), acceptedAt: ago(70), startedAt: ago(52), doneAt: ago(48) },
    [['created', ago(76), 's1'], ['accept', ago(70), 'usta'], ['start', ago(52), 'usta'], ['done', ago(48), 'usta', 'Ilgak almashtirildi.']]);
  const rWater = R('s2', { category: 'water', title: pick(WATER), desc: 'Ikkinchi qavat dushxonasida ertalabdan beri faqat sovuq suv.', placeType: 'area', place: 'bath', ...as('tech'), status: 'queued', createdAt: ago(30 + sh) },
    [['created', ago(30 + sh), 's2']]);
  const wifiAt = n % 3 === 0 ? 88 + sh : 20 + sh; // ba’zi TTJlarda muddati oʻtgan
  R('s4', { category: 'internet', title: 'Wi‑Fi 4-qavatda juda sekin', desc: 'Kechqurun sahifalar ochilmaydi, video umuman yuklanmaydi.', createdAt: ago(wifiAt) },
    [['created', ago(wifiAt), 's4']]);
  if (n === 3) for (const [c, t, h0] of [['heating', 'Butun 2-qavatda isitish ishlamayapti', 110], ['water', 'Yertoʻlada quvur yorilgan', 99], ['doors', 'Kirish eshigi qulfi buzilgan', 91]])
    R('s2', { category: c, title: t, desc: 'Kecha kechqurundan beri davom etmoqda.', urgency: 'normal', ...as(c === 'doors' ? 'usta' : 'tech'), status: 'queued', accepted: true, createdAt: ago(h0), acceptedAt: ago(h0 - 2) }, [['created', ago(h0), 's2'], ['accept', ago(h0 - 2), c === 'doors' ? 'usta' : 'tech']]);
  R('s2', { category: 'noise', title: 'Kechasi qoʻshni xonada shovqin', desc: 'Soat 00:00 dan keyin ham baland musiqa.', ...as('l2'), status: 'queued', accepted: true, createdAt: ago(14), acceptedAt: ago(12) },
    [['created', ago(14), 's2'], ['accept', ago(12), 'l2'], ['comment', ago(11.5), 'l2', 'Bugun kechqurun xona bilan gaplashaman.']]);
  const rElec = R('s1', { category: 'electric', title: pick(ELEC), desc: 'Shiftdagi asosiy chiroq oʻchib qoldi, kalit ishlayapti.', urgency: 'urgent', ...as('elec'), status: 'progress', accepted: true, createdAt: ago(5), acceptedAt: ago(4), startedAt: ago(1) },
    [['created', ago(5), 's1'], ['accept', ago(4), 'elec'], ['start', ago(1), 'elec'], ['comment', ago(0.9), 'elec', 'Lampa olib keldim, 20 daqiqada tugataman.']]);
  R('s3', { category: 'cleaning', title: pick(CLEAN), desc: 'Kecha kechqurundan beri axlat qutilari toʻlib turibdi.', placeType: 'area', place: 'corridor', ...as('clean'), status: n % 3 ? 'queued' : 'done', doneAt: n % 3 ? undefined : ago(0.2), createdAt: ago(0.4 + sh) },
    [['created', ago(0.4 + sh), 's3']]);
  let rBath = null;
  if (rich) {
    R('s1', { category: 'idea', title: 'Oshxonaga ikkinchi choynak kerak', desc: 'Ertalab navbat boʻladi, bitta choynak yetmayapti.', status: 'done', confirmed: true, rating: 5, ratingText: 'Rahmat!', createdAt: ago(120), doneAt: ago(96), confirmedAt: ago(95), lastAction: 'confirm' },
      [['created', ago(120), 's1'], ['done', ago(96), 'admin', 'Ikkinchi choynak sotib olindi.'], ['confirm', ago(95), 's1', 'Rahmat!']]);
    rBath = R('s2', { category: 'sanitary', title: 'Hojatxona bachogi oqyapti', desc: 'Suv toʻxtamay oqib turibdi.', placeType: 'area', place: 'bath', ...as('tech'), status: 'queued', createdAt: ago(90) },
      [['created', ago(90), 's2']]);
  }
  // Qolgan talabalar: har birida 0–3 murojaat, oʻquv yili boʻylab. Eskilari yopilgan, soʻnggilarining bir qismi ochiq (ijro darajasi TTJga qarab har xil).
  const doneRate = [0.9, 0.8, 0.5, 0.7, 0.85, 0.55, 0.75, 0.95, 0.65][n - 1] ?? 0.8, CN = Object.keys(REQ_TEXT);
  for (const [rk, x] of Object.entries(residents)) {
    if (!x.uid || /_s\d$/.test(x.uid)) continue;
    const c0 = hash(rk + ':rq') % 100, cnt = c0 < 42 ? 0 : c0 < 74 ? 1 : c0 < 92 ? 2 : 3;
    for (let i = 0; i < cnt; i++) {
      const H = k => hash(`${rk}:${i}:${k}`), cat = CN[H('cat') % CN.length], [title, desc, area] = REQ_TEXT[cat][H('txt') % REQ_TEXT[cat].length];
      const span = Math.max(2 * DAY, now - x.addedAt - 2 * DAY), t0 = now - 40 * MIN - H('when') % 1e6 / 1e6 * span, age = (now - t0) / DAY;
      const w = { electric: 'elec', water: 'tech', heating: 'tech', doors: 'usta', furniture: 'usta', sanitary: 'tech', cleaning: 'clean', kitchen: 'elec', noise: 'l' + x.floor }[cat] || 'admin';
      const urg = ['low', 'normal', 'normal', 'normal', 'urgent'][H('urg') % 5], roll = H('roll') % 1000 / 1000;
      const done = age > 21 || roll < (age > 9 ? Math.min(0.97, doneRate + 0.25) : age > 1 ? doneRate : 0.2), step = done ? 3 : age < 0.2 ? 0 : H('st') % 3;
      const T = h => Math.round(human(Math.min(t0 + h * HOUR, now - 5 * MIN), now)), tc = T(0), ta = T(1 + H('a') % 9), ts = T(10 + H('s') % 14), td = T(25 + H('d') % 60);
      const evs = [{ type: 'created', at: tc, by: x.uid, text: '' }];
      if (step > 0) evs.push({ type: 'accept', at: ta, by: P + w, text: '' });
      if (step > 1) evs.push({ type: 'start', at: ts, by: P + w, text: '' });
      if (done) evs.push({ type: 'done', at: td, by: P + w, text: DONE_TEXT[w] || DONE_TEXT[cat] || 'Masala hal qilindi.' });
      const ok = done && (age > 14 ? roll < 0.8 : roll < doneRate * 0.6), tk = ok ? Math.round(Math.min(td + (2 + H('k') % 20) * HOUR, now - 2 * MIN)) : 0;
      if (ok) evs.push({ type: 'confirm', at: tk, by: x.uid, text: H('th') % 3 ? '' : 'Rahmat!' });
      raw.push([{ no: 0, authorUid: x.uid, authorName: x.name, authorRoom: x.room, sensitive: false, floor: x.floor, placeType: area ? 'area' : 'room', place: area || x.room, desc, urgency: urg,
        status: ['new', 'queued', 'progress', 'done'][step], accepted: step > 0, confirmed: ok, assignees: w === 'admin' ? [] : [P + w], assigneeNames: w === 'admin' ? [] : [users[P + w].name], photoCount: 0, reopenCount: 0, category: cat, title,
        createdAt: tc, ...(step > 0 ? { acceptedAt: ta } : {}), ...(step > 1 ? { startedAt: ts } : {}), ...(done ? { doneAt: td } : {}), ...(ok ? { confirmedAt: tk, rating: 3 + H('star') % 3, lastAction: 'confirm' } : {}),
        slaH: urg === 'urgent' ? 24 : urg === 'low' ? 168 : 72, updatedAt: evs[evs.length - 1].at }, evs.map(e => ({ id: rid(), ...e, byName: users[e.by].name, byRole: users[e.by].role }))]);
    }
  }
  // Raqam yuborilgan vaqt tartibida beriladi
  let no = 0;
  for (const [r, evs] of raw.sort((a, b) => a[0].createdAt - b[0].createdAt)) { r.no = ++no; requests[no] = r; events[no] = evs; }
  const numOf = r => 'SD-' + pad(r.no, 6);

  // Bildirishnomalar (faqat 1-TTJ)
  const notifs = {};
  if (rich) {
    notifs[P + 's1'] = [{ id: rid(), from: P + 'elec', fromName: users[P + 'elec'].name, text: `${numOf(rElec)}: ish boshlandi`, rid: String(rElec.no), at: ago(1), read: false }];
    notifs[P + 'tech'] = [{ id: rid(), from: P + 's2', fromName: users[P + 's2']?.name || '', text: `Yangi murojaat ${numOf(rWater)}: ${rWater.title}`, rid: String(rWater.no), at: ago(30), read: false }];
    notifs[P + 'bino'] = [{ id: rid(), from: P + 's2', fromName: users[P + 's2']?.name || '', text: `${numOf(rBath)}: ${rBath.title} — muddati oʻtdi`, rid: String(rBath.no), at: ago(18), read: false }];
  }

  // Davomat: 1-TTJda oʻquv yili boshidan, qolganlarida oxirgi 60 kecha (hammasi tasdiqlangan). Bugungisi boʻsh.
  // Belgi turniket bilan bir xil qoidadan (`nightIn`) chiqadi.
  const att = {}, today = dutyDate(now), t0 = dayBase(today), D = Math.max(14, Math.min(rich ? 200 : 60, Math.round((t0 - Y0) / DAY)));
  const byFloor = Array.from({ length: F + 1 }, () => []), who = {}; for (const [id, r] of Object.entries(residents)) { byFloor[r.floor].push(id); who[id] = { n: r.name, r: r.room }; }
  const WHY = ['Tibbiy ma’lumotnoma bor', 'Oilaviy sabab, ota-onasi xabar bergan', 'Universitet tadbirida', 'Shifokor qabulida'];
  for (let back = D; back >= 1; back--) {
    const date = tkDate(t0 + 12 * HOUR - back * DAY), b = dayBase(date);
    for (let f = 1; f <= F; f++) {
      const marks = {}, roster = {}, notes = {}, J = hash(P + date + f);
      for (const id of byFloor[f]) if (residents[id].addedAt < b + 20 * HOUR) {
        roster[id] = who[id];
        if (nightIn(id, f, date)) { marks[id] = 'p'; continue; }
        const z = hash(id + ':e' + date); marks[id] = z % 5 < 2 ? 'e' : 'a'; if (marks[id] === 'e') notes[id] = WHY[z % 7 % 4];
      }
      if (!Object.keys(marks).length) continue;
      const vals = Object.values(marks), lid = P + 'l' + f;
      att[`${date}_${f}`] = { date, floor: f, marks, notes, roster, status: 'approved', createdAt: b + 1322 * MIN + J % 240 * 1000,
        submittedAt: b + 1334 * MIN + J % 900 * 1000, submittedBy: lid, submittedByName: users[lid].name,
        headAt: b + 1356 * MIN + J % 1800 * 1000, approvedAt: b + 1390 * MIN + J % 1500 * 1000, approvedBy: P + 'head', approvedByName: users[P + 'head'].name,
        updatedAt: b + 1390 * MIN + J % 1500 * 1000, updatedBy: P + 'head', updatedByName: users[P + 'head'].name,
        total: vals.length, present: vals.filter(v => v === 'p').length, absent: vals.filter(v => v === 'a').length, excused: vals.filter(v => v === 'e').length };
    }
  }

  // Bogʻlanish
  // Telefon raqami faqat shu roʻyxatda turadi: boshqa joylar shundan oʻqiydi. 00 kodi ataylab: haqiqiy raqam emas.
  let tel = 0; const phoneOf = {};
  const dir = (id, title, duties, cat = '', floor = 0) => ({ id: 'd_' + id, name: users[P + id].name, title, duties, phone: (phoneOf[id] = `+998 00 10${n} 00 ${pad(++tel, 2)}`), telegram: '', hours: '', cat, floor, photo: '' });
  const directory = [dir('admin', 'Tarbiyachi', 'Talabalar, davomat, tartib', 'other'), dir('bino', 'Binobon', 'Bino, texnik ishlar va ishchilar', 'other'),
    dir('tech', 'Santexnik', 'Suv, isitish, sanuzel', 'water'), dir('elec', 'Elektrik', 'Elektr, chiroq, rozetka', 'electric'), dir('usta', 'Usta', 'Eshik, deraza, mebel', 'doors'), dir('clean', 'Farrosh', 'Koridor, oshxona, umumiy joylar', 'cleaning'),
    dir('guard', 'Qorovul', 'Kirish-chiqish, xavfsizlik'),
    ...Array.from({ length: F }, (_, i) => dir('l' + (i + 1), `${i + 1}-qavat sardori`, 'Qavatdagi tartib, davomat, shovqin', 'noise', i + 1))];

  // Qoʻshimcha boʻlimlar (faqat 1-TTJ da toʻliq namuna)
  const g = {};
  if (rich) {
    const inv = (code, name, qty, floor, room, state, extra = {}) => ({ code, name, cat: name, qty, floor, room, state, acquired: timeOn(now - 400 * DAY, code, now), value: 0, owner: users[P + 'bino'].name, note: '', photo: '', repairs: [], deleted: false, holderRid: '', holderName: '', createdAt: timeOn(now - 90 * DAY, code, now), updatedAt: timeOn(now - 30 * DAY, code, now), ...extra });
    g.inventory = { i1: inv('INV-0001', 'Karavat', 8, 3, '305', 'ok'), i2: inv('INV-0002', 'Muzlatkich', 1, 3, '305', 'fix', { value: 3200000 }),
      i3: inv('INV-0003', 'Shkaf', 4, 3, '305', 'ok'), i4: inv('INV-0004', 'Kir yuvish mashinasi', 1, 2, '', 'ok'), i5: inv('INV-0005', 'Stol', 2, 2, '212', 'bad') };
  }
  {
    const y = +tkDate(Y0).slice(0, 4); g.config = { fees: { year: `${y}-${y + 1}`, total: 1200000, dues: [{ date: now - 20 * DAY, amount: 600000 }, { date: now + 40 * DAY, amount: 600000 }], requisites: 'Oluvchi: TDIU talabalar turar joyi\nHisob raqami: 0000 0000 0000 0000 0000\nBank kodi: 00000', note: '' } };
  }

  st.users = users; st.residents = residents; st.requests = requests; st.events = events; st.counter = no;
  st.notifs = notifs; st.att = att; st.directory = directory; st.g = g;
  st.pub.contacts = [{ title: 'Tarbiyachi', name: users[P + 'admin'].name, phone: phoneOf.admin }, { title: 'Binobon', name: users[P + 'bino'].name, phone: phoneOf.bino }];
  return st;
}

// ---- Kelib-ketish arizasi shabloni (superadmin oʻzgartiradi) ----
export const LEAVE_TEMPLATE = `{dekan}ga
{fakultet} fakulteti {kurs}-kurs {guruh} guruh talabasi
{fio} tomonidan

ARIZA

Men {sana_dan} dan {sana_gacha} gacha {maqsad} sababli talabalar turar joyidan ({ttj}, {xona}-xona) vaqtincha ketishimga ruxsat berishingizni soʻrayman.

Aloqa uchun telefonim: {telefon}
Ota-onamning telefoni: {ota_ona_tel}

{bugun}                                Imzo: __________`;

function seedLeaves(univ, ttj, now) {
  univ.template = LEAVE_TEMPLATE;
  univ.leaves = {};
  const plan = [['1', 's1', 'pending', 1, 4, 'Oilaviy tadbir'], ['1', 's2', 'approved', -1.5, 2, 'Uyga ketish'], ['1', 's3', 'approved', -1.2, -0.3, 'Davolanish', false], ['1', 's4', 'approved', -1.6, -0.9, 'Oilaviy sabab'],
    ['2', 's1', 'approved', -5, -1, 'Davolanish'],
    ['2', 's2', 'info', 2, 5, 'Boshqa shaharga'], ['3', 's1', 'rejected', 1, 3, 'Sayohat'], ['3', 's3', 'pending', 2, 6, 'Uyga ketish'], ['4', 's4', 'approved', -1, 3, 'Oilaviy sabab']];
  let i = 0;
  for (const [k, s, status, a, b, purpose, demoReturn] of plan) {
    const st = ttj[k], uid = `t${k}_${s}`, u = st.users[uid]; if (!u) continue;
    const dean = Object.entries(univ.users).find(([, x]) => x.role === 'dean' && x.faculty === u.hemis.faculty);
    const S = k + s, from = a < 0 ? timeOn(now + a * DAY, S + 'a', now, 13, 18) : dayBase(tkDate(now + a * DAY)) + (13 + hash(S) % 5) * HOUR, to = b < 0 ? timeOn(now + b * DAY, S + 'b', now, 16, 20) : dayBase(tkDate(now + b * DAY)) + 20 * HOUR;
    const sent = a < 0 ? timeOn(from - (1 + hash(S) % 3) * DAY, S + 'c', now, 9, 15) : now - ((3 + i) * 60 + hash(S) % 50) * MIN, dec = Math.min(sent + (70 + hash(S + 'd') % 160) * MIN, now - 7 * MIN);
    univ.leaves['L' + (++i)] = { uid, st: k, ttj: +k, rid: u.residentId, name: u.name, faculty: u.hemis.faculty, group: u.hemis.group, course: u.hemis.course, room: u.room, floor: u.floor,
      from, to, purpose, phone: u.phone, parentPhone: u.phone.replace('+998 00 2', '+998 00 3'), text: `${u.name}: ${purpose} sababli TTJdan vaqtincha ketishga ruxsat soʻrayman.`,
      ...(demoReturn === false ? { demoReturn: false } : {}),
      status, deanUid: dean?.[0] || '', deanName: dean?.[1].name || '', deanNote: status === 'rejected' ? 'Imtihon davri, ruxsat berilmaydi.' : status === 'info' ? 'Ota-onaning roziligini ilova qiling.' : '',
      createdAt: sent, decidedAt: ['approved', 'rejected', 'info'].includes(status) ? dec : 0, returnedAt: 0,
      history: [{ at: sent, by: u.name, text: 'Ariza yuborildi' }, ...(['approved', 'rejected', 'info'].includes(status) ? [{ at: dec, by: dean?.[1].name || 'Dekan', text: { approved: 'Tasdiqlandi', rejected: 'Rad etildi', info: 'Aniqlashtirishga qaytarildi' }[status] }] : [])] };
  }
  // Oʻtgan oylardagi yopilgan arizalar: har TTJda uchtadan
  for (const [k, st] of Object.entries(ttj)) Object.entries(st.users).filter(([id, u]) => /_u\d+$/.test(id)).sort(([a], [b]) => hash(a + 'lv') - hash(b + 'lv')).slice(0, 3).forEach(([uid, u], q) => {
    const dean = Object.values(univ.users).find(x => x.role === 'dean' && x.faculty === u.hemis.faculty), D0 = now - (12 + q * 17 + hash(uid) % 6) * DAY;
    const from = timeOn(D0, uid + 'a', now, 13, 18), to = dayBase(tkDate(D0 + (2 + hash(uid) % 2) * DAY)) + 20 * HOUR, out = from + (hash(uid + 'o') % 90) * MIN, back = to - (30 + hash(uid + 'b') % 120) * MIN, sent = timeOn(from - 2 * DAY, uid + 'c', now, 9, 15), dec = sent + (70 + hash(uid) % 200) * MIN;
    if (from < st.residents[u.residentId].addedAt + 3 * DAY) return;
    st.residents[u.residentId].face = true;
    univ.leaves['L' + (++i)] = { uid, st: k, ttj: +k, rid: u.residentId, name: u.name, faculty: u.hemis.faculty, group: u.hemis.group, course: u.hemis.course, room: u.room, floor: u.floor, from, to, purpose: ['Uyga ketish', 'Oilaviy tadbir', 'Davolanish'][hash(uid) % 3], phone: u.phone, parentPhone: u.phone.replace('+998 00 2', '+998 00 3'),
      text: `${u.name}: TTJdan vaqtincha ketishga ruxsat soʻrayman.`, status: 'approved', deanUid: '', deanName: dean?.name || 'Fakultet dekani', deanNote: '', createdAt: sent, decidedAt: dec, gate: true, exitAt: out, returnedAt: back,
      history: [{ at: sent, by: u.name, text: 'Ariza yuborildi' }, { at: dec, by: dean?.name || 'Fakultet dekani', text: 'Tasdiqlandi' }, { at: out, by: 'Turniket', text: 'Chiqish qayd etildi' }, { at: back, by: 'Turniket', text: 'Kirish qayd etildi, ariza yopildi' }] };
  });
}

// ---- Hisobot zanjiri: tarbiyachi → mas’ul shaxs → admin → prorektor ----
function seedReports(univ, ttj, now) {
  univ.reports = {};
  // 9 TTJdan 7 tasi tasdiqlangan; 2-TTJ adminda, 3-TTJ mas’ul shaxsda. 4-TTJning yangi hisoboti qaytarilgan (avvalgisi rasmiy).
  const d0 = dayBase(tkDate(now)), first = dayBase(tkDate(now).slice(0, 8) + '01'), day = back => Math.max(first, d0 - back * DAY);
  const plan = [[1, 'approved', 2], [2, 'admin', 1], [3, 'curator', 1], [4, 'approved', 5], [5, 'approved', 2], [6, 'approved', 3], [7, 'approved', 2], [8, 'approved', 1], [9, 'approved', 3], [4, 'returned_t', 1, 'b']];
  for (const [n, status, back, tag = ''] of plan) {
    const st = ttj[n], tid = `t${n}_admin`, t = st.users[tid], to = day(back) + DAY - 1, from = tag ? to - 3 * DAY + 1 : to - 14 * DAY + 1, jit = (hash('rep' + n + tag) % 47) * MIN, at = Math.min(now - 5 * HOUR, to + 9 * HOUR) - jit;
    const hist = [{ at, by: t.name, role: 'admin', text: 'Hisobot yuborildi' }];
    if (['admin', 'approved'].includes(status)) hist.push({ at: at + HOUR + jit / 2, by: univ.users.u_cur.name, role: 'curator', text: 'Mas’ul shaxs tasdiqladi' });
    if (status === 'approved') hist.push({ at: at + 3 * HOUR + jit / 3, by: univ.users.u_uadmin.name, role: 'uadmin', text: 'Admin tasdiqladi, prorektorga chiqarildi' });
    if (status === 'returned_t') hist.push({ at: at + 2 * HOUR + jit / 2, by: univ.users.u_cur.name, role: 'curator', text: 'Qaytarildi: davomat raqamlari jadvaldagi bilan mos emas' });
    const last = hist[hist.length - 1].at;
    univ.reports['R' + n + tag] = { ttj: n, from, to, status, byUid: tid, byName: t.name, snap: null, corr: {}, versions: [],
      issues: n === 3 ? 'Isitish tizimida uzilishlar, 3 ta murojaat muddati oʻtgan.' : n === 6 ? 'Suv bosimi past, 2 ta murojaat kechikkan.' : 'Jiddiy muammo yoʻq.', help: n === 3 ? 'Qozonxonani ta’mirlash uchun mablagʻ kerak.' : n === 6 ? 'Suv nasosini almashtirish.' : '',
      curatorNote: ['admin', 'approved'].includes(status) ? 'Raqamlar tekshirildi.' : status === 'returned_t' ? 'Davomat raqamlari jadvaldagi bilan mos emas' : '',
      adminNote: '', createdAt: at, updatedAt: last, ...(status === 'approved' ? { approvedAt: last, approvedBy: univ.users.u_uadmin.name } : {}), history: hist };
  }
}
