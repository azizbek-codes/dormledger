// Qoidalarni ataylab buzish: har safar firestore.rules ning bitta sharti olib tashlanadi va qoidalar.mjs buni sezishi kerak.
// Faqat mahalliy emulyatorda: bash tests/emulyator.sh buzish. Fayl oʻzgarmaydi, buzilgan nusxa vaqtinchalik faylga yoziladi.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const HOST = process.env.FIRESTORE_EMULATOR_HOST, asl = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
if (!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(HOST || '')) throw new Error('Faqat mahalliy emulyator: bash tests/emulyator.sh buzish');
const B = [
  ['Tarix yozuvini oʻzgartirish va oʻchirish mumkin', 'allow update, delete: if false;', 'allow update, delete: if power();'],
  ['Tarixdagi eski qiymat tekshirilmaydi', '&& ((!exists(p) && d().before == null) || (exists(p) && d().before == get(p).data))', ''],
  ['Tarixdagi yangi qiymat tekshirilmaydi', ' && d().after == getAfter(p).data', ''],
  ['Tarix yozuvisiz saqlash (yuqori rol)', 'keepsTtj(t) && binOk() && logged()', 'keepsTtj(t) && binOk()'],
  ['Tarix yozuvisiz saqlash (TTJ xodimi)', 'keepsTtj(t) && notBin() && logged()', 'keepsTtj(t) && notBin()'],
  ['Eski tarix yozuvini qayta ishlatish', ' && !exists(p) && existsAfter(p)', ' && existsAfter(p)'],
  ['Tarixga boshqa odam nomini yozish', 'd().by == uid() && d().byName == me().name', 'd().byName == me().name'],
  ['Sardor maxfiy murojaatni oʻqiydi', '(r.sensitive == false && leaderOf(t, r.floor))', 'leaderOf(t, r.floor)'],
  ['Sardor boshqa qavatni koʻradi', '(myFloor() == 0 || myFloor() == fl)', 'true'],
  ['Hisobni mijoz oʻzi ochadi', 'allow create, delete: if false;', 'allow create, delete: if active();'],
  ['Xodim murojaatni oʻzi tasdiqlaydi', "d().status in ['queued', 'progress', 'done'] && d().confirmed == false", "d().status in ['queued', 'progress', 'done']"],
  ['Tarbiyachi texnik ishni boshqaradi', '((tarb(t) && o().tech == false) || (bino(t) && o().tech == true))', '(tarb(t) || bino(t))'],
  ['Savatchadagi yozuvni oddiy rol oʻzgartiradi', 'd().deleted == null && (resource == null || resource.data.deleted == null)', 'true'],
  ['60 soniyalik cheklov yoʻq', "me().get('lastRequestAt', timestamp.value(0)) < request.time - duration.value(60, 's') && ", ''],
];
const dir = mkdtempSync(join(tmpdir(), 'ttj-qoida-')), F = join(dir, 'firestore.rules');
const sina = text => new Promise(ok => { let s = ''; writeFileSync(F, text); const p = spawn(process.execPath, [new URL('./qoidalar.mjs', import.meta.url).pathname.replace(/%20/g, ' ')], { env: { ...process.env, QOIDA: F } }); p.stdout.on('data', d => { s += d; }); p.stderr.on('data', d => { s += d; }); p.on('close', c => ok([c, (s.match(/✗ .*/) || [''])[0].slice(0, 90)])); });
let ushlandi = 0; const [c0] = await sina(asl); if (c0) { console.log('Asl qoidalarda sinov yiqildi, avval shuni tuzating'); process.exit(1); }
for (const [nom, eski, yangi] of B) { if (!asl.includes(eski)) throw new Error('Qoidada topilmadi: ' + nom); const [c, x] = await sina(asl.replace(eski, () => yangi)); if (c) ushlandi++; console.log(c ? '  ✓ ushlandi:' : '  – ushlanmadi:', nom, x); }
const [c1] = await sina(asl); rmSync(dir, { recursive: true }); console.log(`\n${B.length} joyda buzildi, ${ushlandi} tasi ushlandi. Asl qoidalar: ${c1 ? 'YIQILDI' : 'toza'}`); process.exit(c1 ? 1 : 0);
