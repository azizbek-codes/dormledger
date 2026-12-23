// Superadmin va admin: toʻliq tarix, oʻchirilgan yozuvlar, platforma rejimi — har biri alohida sahifa («Barcha boʻlimlar»dan). Bosh sahifadagi bloklar bilan bir xil.
import { h } from '../core/dom.js';
import { setTitle, pageHead } from '../core/ui.js';
import { histBox, trashBox } from './bin.js';
import { danger } from './settings.js';

const NAME = { hist: 'Toʻliq tarix', bin: 'Oʻchirilgan yozuvlar', mode: 'Platforma rejimi' };
export default function controlPage({ S, api }, kind) {
  setTitle(NAME[kind]);
  const b = kind === 'mode' ? { el: danger({ S, api }), stop() {} } : (kind === 'hist' ? histBox : trashBox)(api);
  return { el: h('div', { class: 'stack' }, pageHead(NAME[kind]), kind === 'mode' ? b.el : h('section', { class: 'card' }, b.el)), stop: () => b.stop?.() };
}
