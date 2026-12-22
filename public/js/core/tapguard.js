// Bosish faqat katak (tugma, havola) chegarasi ichida ishlaydi.
// Telefon brauzerlari barmoq tugmaga yetmay tegsa ham bosishni eng yaqin tugmaga «tortib» beradi (touch adjustment).
// Barmoq tekkan haqiqiy nuqta (pointerdown) bosilgan elementning ichida boʻlmasa, bosish bekor qilinadi.
const CLICKABLE = 'a[href],button,select,input,textarea,label,summary,[role=button],[role=tab],[role=link],[data-click]';
const ownerOf = el => {
  for (let x = el; x && x !== document.documentElement; x = x.parentElement) {
    if (x.matches?.(CLICKABLE) || typeof x.onclick === 'function') return x;
  }
  return null;
};
const inside = (el, x, y) => { const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };

export function installTapGuard() {
  let down = null;
  addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: Date.now(), owner: ownerOf(e.target), hit: ownerOf(document.elementFromPoint(e.clientX, e.clientY)), type: e.pointerType }; }, true);
  addEventListener('click', e => {
    // Klaviatura (Enter/Space) va dasturiy bosishlar tekshirilmaydi
    if (!e.isTrusted || !down || e.detail === 0 || Date.now() - down.t > 1500) return;
    const co = ownerOf(e.target);
    if (!co) return;
    const d = down; down = null;
    // Label bosilsa, unga bogʻlangan input ham «bosiladi» — bu toʻgʻri holat
    const same = d.owner === co || (d.owner?.tagName === 'LABEL' && (d.owner.control === co || d.owner.contains(co))) || co.contains(d.owner);
    // Butun qatorni qoplagan havola (::after) oʻz chegarasidan katta: barmoq ostidagi haqiqiy element ham hisobga olinadi
    if (same && (inside(d.owner || co, d.x, d.y) || (d.owner && d.hit === d.owner))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
