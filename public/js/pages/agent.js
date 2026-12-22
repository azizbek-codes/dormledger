// Tarbiyachi yordamchisi sahifasi: buyruq → koʻrib chiqish → tasdiqlash → bajarish → tarix va ortga qaytarish.
// AI ulangan boʻlsa AI tushunadi; limit tugasa yoki javob bermasa — oddiy rejim (data/agent.js parse) avtomatik ishlaydi.
import { h, clear } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { toast, busy, note, setTitle, field, errMsg, pageHead } from '../core/ui.js';
import { dateTime } from '../core/fmt.js';
import { hm } from '../data/model.js';
import { interpret, review, run, undo, history, saveHistory, aiCooldown, clearCooldown, ACTIONS } from '../data/agent.js';

const EXAMPLES = [
  '305-xonaga Ali Valiyevni qoʻsh',
  'qoʻsh: Ism Familiya; 307; +998901234567',
  'Behruz Sobirovni 410-xonaga koʻchir',
  'Ism Familiya chiqib ketdi',
  'Elektr toifasini vaqtincha oʻchir',
  'toifa qoʻsh: «Lift»',
  'Internet toifasi nomini «Internet va Wi-Fi» ga oʻzgartir',
  '3-qavat sardori uchun taklif kodi',
  'usta uchun kod yarat',
  'davomat ochilish vaqtini 21:30 ga oʻzgartir',
  'bogʻlanishga qoʻsh: Ism Familiya; qorovul; +998901112233',
];

// Toifa yoki sozlama oʻzgarsa, ilova sahifani qayta chizadi. Shuning uchun natija (kodlar) va tarixni
// sahifaning hozirgi nusxasiga (live) chizamiz, kodlarni esa yangi buyruqqacha saqlab turamiz.
let live = null, flashCodes = [];

export default function agent(ctx) {
  const { S, api } = ctx;
  setTitle('Yordamchi');
  const me = S.user;
  let residents = [], aiUrl = '', plan = null;
  const stops = [
    api.watchResidents({ status: 'active' }, l => { residents = l; }, () => {}),
    api.watchAiCfg(c => { aiUrl = c.url || ''; drawMode(); drawCfg(); }),
  ];
  const env = () => ({ S, api, residents });

  const modeBox = h('div');
  function drawMode() {
    const cool = aiCooldown();
    clear(modeBox, !aiUrl
      ? null
      : cool ? note('warn', 'clock', h('b', null, 'Oddiy rejim. '), `AI kunlik limiti tugagan, ${hm(cool)} da qaytadi. Hozircha buyruqlarni namunalardek yozing.`)
        : note('ok', 'checkCircle', h('b', null, 'AI ulangan. '), 'Erkin yozishingiz mumkin. AI ishlamasa, oddiy rejim oʻzi yoqiladi.'));
  }

  const input = h('textarea', { class: 'input', rows: 3, maxlength: 1500, placeholder: 'Masalan: 305-xonaga Ali Valiyevni qoʻsh\nHar qatorga bitta buyruq.',
    onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go.click(); } });
  const go = h('button', { class: 'btn btn-primary', type: 'button' }, icon('send'), 'Koʻrib chiqish');
  const out = h('div', { class: 'stack' });
  go.onclick = () => busy(go, async () => {
    const text = input.value.trim();
    if (!text) return toast('Buyruq yozing.', 'bad');
    flashCodes = [];
    const r = await interpret(text, { api, S, aiUrl });
    drawMode();
    plan = { text, src: r.src, items: r.actions.map(a => review(a, env())), note: r.note, reply: r.reply };
    drawPlan();
  });

  function drawPlan() {
    if (!plan) return clear(out);
    const ok = plan.items.filter(x => x.ok);
    const checks = new Map();
    const rows = plan.items.map((x, i) => {
      const cb = x.ok ? h('input', { type: 'checkbox', checked: true, 'aria-label': 'Bajarish' }) : null;
      if (cb) checks.set(i, cb);
      return h('li', { class: 'ag-row ' + (x.ok ? 'ok' : 'bad') },
        cb ? h('label', { class: 'ag-chk' }, cb) : h('span', { class: 'ag-chk' }, icon('ban')),
        h('div', null,
          h('b', null, ACTIONS[x.t] || (x.t === 'forbidden' ? 'Taqiqlangan' : 'Tushunilmadi')),
          h('div', { class: 'small' }, x.ok ? x.label : x.error),
          x.warn ? h('div', { class: 'small warn-t' }, x.warn) : null,
          h('div', { class: 'small muted' }, '«', x.src || '', '»')));
    });
    const doBtn = h('button', { class: 'btn btn-ok', type: 'button', disabled: !ok.length }, icon('check'), `Tasdiqlash va bajarish (${ok.length})`);
    doBtn.onclick = () => busy(doBtn, () => execute([...checks].filter(([, c]) => c.checked).map(([i]) => plan.items[i])));
    clear(out,
      plan.note ? note('warn', 'alert', plan.note) : null,
      h('section', { class: 'card card-b' },
        h('div', { class: 'row between' }, h('h2', null, 'Nima qilinadi'), h('span', { class: 'tag' }, plan.src === 'ai' ? 'AI tushundi' : 'Oddiy rejim')),
        plan.items.length ? h('ul', { class: 'ag-list' }, rows) : h('p', { class: 'muted' }, 'Hech qanday amal topilmadi. Namunalarga qarang.'),
        h('p', { class: 'small muted' }, 'Hali hech narsa oʻzgarmadi. Belgilanganlar faqat «Tasdiqlash» dan keyin bajariladi.'),
        h('div', { class: 'row' }, doBtn, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { plan = null; drawPlan(); } }, 'Bekor qilish'))));
  }

  async function execute(items) {
    if (!items.length) return toast('Hech narsa belgilanmagan.', 'bad');
    const entry = { at: Date.now(), text: plan.text, src: plan.src, items: [] };
    const codes = [];
    for (const a of items) {
      try {
        const r = await run(a, env());
        entry.items.push({ t: a.t, label: a.label, undo: r.undo, done: true });
        if (r.result) codes.push([a.label, r.result]);
        await api.audit(`Yordamchi (${plan.src === 'ai' ? 'AI' : 'oddiy rejim'})`, `${ACTIONS[a.t]}: ${a.label}`.slice(0, 280)).catch(() => {});
      } catch (e) { entry.items.push({ t: a.t, label: a.label, error: errMsg(e) }); }
    }
    saveHistory(me.uid, [entry, ...history(me.uid)]);
    const failedN = entry.items.filter(x => x.error).length;
    toast(failedN ? `${entry.items.length - failedN} ta bajarildi, ${failedN} ta xato` : `${entry.items.length} ta amal bajarildi`, failedN ? 'bad' : 'ok');
    plan = null; input.value = '';
    flashCodes = codes;
    live.showCodes(codes); live.drawHist();
  }
  function showCodes(codes) {
    clear(out, codes.length ? h('section', { class: 'card card-b' }, h('h2', null, 'Taklif kodlari'),
      note('warn', 'key', 'Kod faqat hozir koʻrinadi. Yozib oling va odamga shaxsan bering.'),
      codes.map(([l, c]) => h('div', { class: 'row between' }, h('span', null, l), h('code', { class: 'code-big' }, c),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => navigator.clipboard?.writeText(c).then(() => toast('Nusxa olindi')) }, icon('copy'), 'Nusxa')))) : null);
  }

  const histBox = h('div');
  function drawHist() {
    const list = history(me.uid);
    clear(histBox, h('section', { class: 'card card-b' }, h('h2', null, 'Tarix'),
      h('p', { class: 'small muted' }, 'Shu qurilmadagi oxirgi 50 ta buyruq. Har bir amal «Sozlamalar → Jurnal» ga ham yoziladi va u yerdan oʻchmaydi.'),
      list.length ? h('ul', { class: 'ag-list' }, list.map((e, ei) => h('li', { class: 'ag-hist' },
        h('div', { class: 'small muted' }, dateTime(e.at), ', ', e.src === 'ai' ? 'AI' : 'oddiy rejim'),
        h('div', { class: 'small' }, '«', e.text.slice(0, 160), '»'),
        h('ul', null, e.items.map((x, xi) => h('li', { class: 'row between' },
          h('span', { class: 'small' + (x.error ? ' warn-t' : '') }, x.undone ? h('s', null, x.label) : x.label, x.error ? ` — xato: ${x.error}` : '', x.undone ? ' (ortga qaytarildi)' : ''),
          x.done && !x.undone && x.undo ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: ev => busy(ev.currentTarget, async () => {
            await undo(x.undo, env());
            const l2 = history(me.uid); l2[ei].items[xi].undone = true; saveHistory(me.uid, l2);
            await api.audit('Yordamchi: ortga qaytarildi', x.label.slice(0, 280)).catch(() => {});
            toast('Ortga qaytarildi'); live.drawHist();
          }).catch(e2 => toast(errMsg(e2), 'bad')) }, icon('undo'), 'Ortga') : null)))))) : h('p', { class: 'muted' }, 'Hali buyruq yoʻq.')));
  }

  const cfgBox = h('div');
  function drawCfg() {
    if (me.actAs !== 'super') return clear(cfgBox);
    const url = h('input', { class: 'input', value: aiUrl, placeholder: 'https://', inputmode: 'url' });
    const save = h('button', { class: 'btn btn-primary', type: 'button' }, 'Saqlash');
    save.onclick = () => {
      const v = url.value.trim();
      if (v && !/^https:\/\/\S+$/.test(v) && !(api.mode === 'demo' && /^demo:(ok|quota)$/.test(v))) return toast('Manzil https:// bilan boshlanishi kerak.', 'bad');
      busy(save, () => api.saveAiCfg({ url: v })).then(() => { clearCooldown(); toast(v ? 'AI ulandi' : 'AI oʻchirildi'); });
    };
    clear(cfgBox, h('section', { class: 'card card-b form' }, h('h2', null, 'AI ni ulash (ixtiyoriy)'),
      h('p', { class: 'small' }, 'AI kaliti saytda saqlanmaydi, bu yerga faqat server manzili yoziladi.'),
      field('AI server manzili', url, 'Boʻsh qoldirsangiz, faqat oddiy rejim ishlaydi.'),
      h('div', { class: 'row' }, save, aiCooldown() ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { clearCooldown(); drawMode(); drawCfg(); toast('AI qayta sinab koʻriladi'); } }, 'AI ni hozir qayta sinash') : null)));
  }

  const el = h('div', { class: 'stack' },
    pageHead('Yordamchi'),
    h('div', { class: 'grid-2' },
      h('div', { class: 'stack' }, modeBox,
        h('section', { class: 'card card-b form' }, field('Buyruq', input, 'Ctrl+Enter — koʻrib chiqish'), h('div', { class: 'row' }, go)),
        out, histBox),
      h('div', { class: 'stack' },
        h('section', { class: 'card card-b' }, h('h2', null, 'Namunalar'), h('p', { class: 'small muted' }, 'Bosing — maydonga tushadi.'),
          h('div', { class: 'ag-ex' }, EXAMPLES.map(t => h('button', { class: 'chip', type: 'button', onclick: () => { input.value = input.value ? input.value + '\n' + t : t; input.focus(); } }, t)))),
        cfgBox)));
  live = { drawHist, showCodes };
  drawMode(); drawHist(); drawCfg();
  if (flashCodes.length) showCodes(flashCodes);
  return { el, stop: () => stops.forEach(s => s?.()) };
}
