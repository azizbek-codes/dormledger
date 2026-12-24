// Kutubxonasiz brauzer boshqaruvi: kompyuterdagi Chrome’ni yashirin rejimda ochadi (alohida vaqtinchalik profil).
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
// Internetdagi sayt (TTJ_URL=https://…) mahalliydan sekin: kutishlar uzaytiriladi, kesh yoqiladi
const UZOQ = /^https:/.test(process.env.TTJ_URL || '');
export const sleep = ms => new Promise(r => setTimeout(r, UZOQ ? ms * 3 : ms));

export async function openBrowser(extra = []) {
  if (!CHROME) throw new Error('Google Chrome topilmadi. CHROME=/yoʻl/chrome deb koʻrsating.');
  const dir = mkdtempSync(join(tmpdir(), 'ttj-test-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--disable-gpu', ...(extra.length ? extra : ['--hide-scrollbars']), '--window-size=1440,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => proc.kill());
  const url = await new Promise((ok, no) => { let s = ''; proc.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error('Chrome ochilmadi')), 20000); });
  const port = new URL(url).port;
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let id = 0; const wait = new Map(), errors = [];
  ws.onmessage = e => { const m = JSON.parse(e.data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' '));
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
  };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
  // Sinovda yuklangan fayllar kompyuterning Downloads papkasiga emas, loyiha ichidagi vaqtincha/ ga tushadi (git va deployga kirmaydi)
  const tushum = join(dirname(fileURLToPath(import.meta.url)), '../vaqtincha/yuklangan'); mkdirSync(tushum, { recursive: true }); await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: tushum });
  await send('Emulation.setUserAgentOverride', { userAgent: (await send('Browser.getVersion')).userAgent, acceptLanguage: process.env.TIL || 'uz' }); // sayt tili brauzer tiliga qaraydi: sinovlar oʻzbekcha
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: !UZOQ });
  const b = {
    errors, send,
    async size(w, h = w < 600 ? 844 : w < 1000 ? 1024 : 900) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }); },
    // Sahifani toʻliq qayta yuklaydi (faqat # oʻzgarsa ham) va api tayyor boʻlguncha kutadi (faqat ?demo uchun)
    async goto(u) { await send('Page.navigate', { url: 'about:blank' }); await sleep(120); await send('Page.navigate', { url: u }); await sleep(300); for (let i = 0; i < 140; i++) { try { if (await b.ev(async () => location.protocol.startsWith('http') && document.readyState !== 'loading' && !!(await import('/js/data/api.js')).api?.whoami && !document.querySelector('.boot'))) return; } catch { } await sleep(150); } throw new Error('Sayt ochilmadi: ' + u); },
    async as(k, path = '/') { await b.ev(async (k, p) => { const m = await import('/js/data/api.js'); m.api.demoAs(k); location.hash = '#' + p; }, k, path); await sleep(350); },
    async ev(fn, ...args) { const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    // Qayta yuklaydi va yangi sahifa chizilguncha kutadi (internetdagi saytda ham ishlaydi)
    async reload() { await b.ev(() => { window.__eski = 1; setTimeout(() => location.reload(), 0); }); for (let i = 0; i < 150; i++) { await sleep(100); try { if (await b.ev(() => !window.__eski && document.readyState === 'complete' && !!document.querySelector('#main h1'))) break; } catch { } } await sleep(700); },
    // Haqiqiy sichqoncha bosishi: brauzer tarixida yangi yozuv faqat shunda aniq paydo boʻladi. js — elementni beradigan ifoda
    async tap(js) { const [x, y] = await b.ev(js => { const e = (0, eval)(js); const c = e.getBoundingClientRect(); if (c.top < 60 || c.bottom > innerHeight - 80) e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(); return [q.x + Math.min(8, q.width / 2), q.y + Math.min(8, q.height / 2)]; }, js); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await sleep(500); },
    async shot(file, full) { const o = { format: 'png' };
      if (full) { const { cssContentSize: c } = await send('Page.getLayoutMetrics'); o.captureBeyondViewport = true; o.clip = { x: 0, y: 0, width: c.width, height: Math.min(c.height, 4000), scale: 1 }; }
      const { data } = await send('Page.captureScreenshot', o); writeFileSync(file, Buffer.from(data, 'base64')); },
    async key(k, mod = 0) { const M = { Escape: 27, Enter: 13, Tab: 9, Backspace: 8 }; const p = { key: k, code: k, windowsVirtualKeyCode: M[k], modifiers: mod, ...(k === 'Enter' ? { text: '\r' } : {}) }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); },
    async type(t) { for (const c of t) { await send('Input.dispatchKeyEvent', { type: 'keyDown', text: c, key: c }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: c }); } },
    async click(x, y) { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); },
    close() { try { ws.close(); } catch { } proc.kill(); setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch { } }, 500); },
  };
  return b;
}
