export const pick = (values) => values[Math.floor(Math.random() * values.length)];
export const reduced = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ||
  document.documentElement.dataset.ngMotion === 'off' ||
  (parent !== window &&
    document.referrer.startsWith(location.origin + '/') &&
    parent.document.documentElement.dataset.ngMotion === 'off');
export function el(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
export function button(label, fn, cls = 'pc-btn', description) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = fn;
  if (description) {
    b.title = description;
    b.setAttribute('aria-label', description);
  }
  return b;
}
export function bunny() {
  const n = el('span', 'pc-rabbit');
  const img = el('img');
  img.src = new URL('bunny.svg', import.meta.url);
  img.alt = 'Bunny';
  n.append(img, el('i', 'pc-nose'));
  return n;
}
