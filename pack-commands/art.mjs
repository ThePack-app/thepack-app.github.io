// Original miniatures, created only for the scenes that need them.
const ns = 'http://www.w3.org/2000/svg';
function shape(parent, tag, attrs) {
  const node = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  parent.append(node);
  return node;
}
export function art(name, color) {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  const g = shape(svg, 'g', {
    stroke: '#382e42',
    'stroke-width': 3,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
  });
  const path = (d, fill = 'none', attrs = {}) => shape(g, 'path', { d, fill, ...attrs });
  const dot = (cx, cy, r, fill, stroke = '#382e42') => shape(g, 'circle', { cx, cy, r, fill, stroke });
  const eye = (x, y) => {
    dot(x, y, 4, '#342d44');
    dot(x + 1, y - 1, 1.5, 'white', 'none');
  };
  if (name === 'chameleon') {
    const body = path('M40 64C34 94 5 80 8 62Q13 30 38 34Q60 12 81 34L94 52Q78 70 55 61L47 68Z', color);
    body.animate([{ fill: '#ffcb5b' }, { fill: '#46cad3' }, { fill: color }], { duration: 1800 });
    path('M40 64C45 47 19 44 18 62C16 76 33 72 29 62M54 59L60 76H68M43 62L42 76H49');
    dot(71, 40, 11, '#fffbe7');
    eye(73, 40);
    path('M77 54Q83 58 91 52');
    path('M39 37L46 43M48 32L55 39', 'none', { stroke: '#ffeb82', 'stroke-width': 6 });
  } else if (name === 'rocket') {
    path('M41 74Q31 84 49 98Q63 89 58 74Z', '#ffab41');
    path('M31 44L11 67V89L37 75M69 44L89 67V89L63 75', '#d06b48');
    path('M31 77V30L50 5L69 30V77Z', '#edc790');
    path('M31 30L50 5L69 30ZM31 65H69V75H31Z', '#d65a48');
    dot(50, 45, 12, '#c9f3ef');
    path('M44 43L48 39', 'none', { stroke: 'white' });
    path('M57 56L70 48', 'none', { stroke: '#c39c68', 'stroke-width': 6 });
  } else if (name === 'axolotl') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        path('M' + (50 + side * 24) + ' 50l' + side * 17 + ' ' + (18 * i - 18), 'none', {
          stroke: '#ee6183',
          'stroke-width': 9,
        });
    }
    path('M17 52Q16 25 50 26T83 52Q85 73 50 73T17 52Z', '#ffb6c8');
    eye(33, 47);
    eye(67, 47);
    path('M43 57Q50 64 57 57');
  } else if (name === 'plane') {
    path('M4 43L96 10L64 89L45 62L31 76L28 56Z', '#fffcf0');
    path('M28 56L96 10L45 62L31 76Z', '#b3d9ec');
    path('M45 62L96 10');
  } else if (name === 'rover') {
    path('M8 50H92L83 74H17Z', '#edca8f');
    path('M29 48V26H60L71 48Z', '#b6dbf5');
    path('M76 51V12');
    dot(76, 12, 5, '#ef764d');
    for (const x of [22, 50, 78]) {
      dot(x, 75, 12, '#4f5364');
      dot(x, 75, 4, '#effaff');
    }
  } else if (name === 'flower') {
    path('M50 94V45M50 88Q19 87 16 67Q45 62 50 88M50 77Q57 53 82 59Q78 75 50 77', '#56b379');
    for (let i = 0; i < 6; i++)
      dot(50 + 21 * Math.cos((i * Math.PI) / 3), 39 + 21 * Math.sin((i * Math.PI) / 3), 15, color);
    dot(50, 39, 13, '#fcea85');
  }
  return svg;
}
