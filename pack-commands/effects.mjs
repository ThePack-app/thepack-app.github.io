import { art } from './art.mjs';
import { commands, colors } from './registry.mjs';
import { button, bunny, el, pick, reduced } from './dom.mjs';

const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const guests = ['🐸', '🦄', '🐥', '🥸', '🐙', '🦖'];
let previous;
function guest() {
  previous = pick(guests.filter((g) => g !== previous));
  return previous;
}
// A single clipped stage. Paths are [horizontal center, baseline, rotation, scale].
// Movement uses transforms only. All actors, animations and listeners die with the stage.
export function animate(id, arg, { input, box, send, mascot }, onEnd) {
  const c = commands.get(id),
    field = input.getBoundingClientRect(),
    area = box.getBoundingClientRect();
  const top = Math.max(0, area.top),
    lip = field.top + Math.min(9, field.height / 4);
  const W = area.width,
    H = Math.max(1, lip - top);
  const layer = el('div', 'pc-stage pc-ui');
  Object.assign(layer.style, { left: area.left + 'px', top: top + 'px', width: W + 'px', height: H + 'px' });
  let timer;
  function close() {
    clearTimeout(timer);
    layer.remove();
    onEnd?.();
  }
  const quit = button('×', close, 'pc-close', 'Dismiss effect');
  layer.append(quit);
  document.body.append(layer);
  const size = clamp(Math.min(W * 0.18, H * 0.34), 42, 82);
  const x = clamp(field.left + field.width * 0.48 - area.left, size / 2, W - size / 2);
  const sx = clamp(send.getBoundingClientRect().left + send.offsetWidth / 2 - area.left, 22, W - 22);
  const last = [...box.querySelectorAll('.mine .bubble:not(.removed)')].at(-1)?.getBoundingClientRect();
  const visible = last && last.bottom > top + 24 && last.top < lip;
  const X = visible ? clamp(last.left - area.left - size * 0.43, size * 0.52, W - size * 0.52) : W * 0.63;
  const Y = visible ? clamp(last.bottom - top, size + 8, H - 6) : H * 0.8;
  const mid = W * 0.5,
    ground = H - 5,
    base = Math.max(54, H * 0.76),
    travel = clamp(W * 0.23, 55, 145);
  const random = Math.random;
  timer = setTimeout(close, 5000);
  if (reduced() || H < 90) {
    const card = el('div', 'pc-still', c.icon + '  ' + c.title + (arg ? ' · ' + arg : ''));
    layer.append(card);
    return close;
  }
  function actor(sprite, px = 40) {
    const n = el('span', 'pc-actor');
    n.style.fontSize = px + 'px';
    n.setAttribute('aria-hidden', 'true');
    if (sprite === 'bunny') n.append(bunny());
    else if (sprite instanceof Node) n.append(sprite);
    else n.textContent = sprite;
    layer.append(n);
    return n;
  }
  function move(sprite, path, px = 40, duration = 3000, delay = 0, easing = 'ease-in-out') {
    const n = actor(sprite, px);
    const frames = path.map(([a, b, r = 0, s = 1, opacity = 1, offset]) => ({
      transform:
        'translate(' + a + 'px,' + b + 'px) translate(-50%,-100%) rotate(' + r + 'deg) scale(' + s + ')',
      opacity,
      ...(offset === undefined ? {} : { offset }),
    }));
    if (delay) n.style.opacity = 0;
    n.animate(frames, { duration, delay, easing, fill: 'forwards' });
    return n;
  }
  const pop = (sprite, a = mid, b = base, px = 42, delay = 0) =>
    move(
      sprite,
      [
        [a, b, 0, 0],
        [a, b - 5, -6, 1.09],
        [a, b],
      ],
      px,
      500,
      delay,
    );
  const run = (sprite, dy = 0, delay = 0, px = 43, ms = 3200) =>
    move(
      sprite,
      Array.from({ length: 11 }, (_, i) => [
        W + 65 - (i * (W + 130)) / 10,
        ground - dy - (i % 2) * 9,
        i % 2 ? 7 : -5,
      ]),
      px,
      ms,
      delay,
      'linear',
    );
  function burst(a, b, sprites, count = 12, delay = 0, span = 100) {
    for (let i = 0; i < count; i++) {
      const theta = (i * 2 * Math.PI) / count,
        dx = Math.cos(theta) * span,
        dy = Math.sin(theta) * span;
      move(
        pick(sprites),
        [
          [a, b, 0, 0.3],
          [a + dx * 0.8, b + dy * 0.8 - 20, 80],
          [a + dx, b + dy + 28, 140, 0.8, 0],
        ],
        13 + random() * 9,
        1500,
        delay,
      );
    }
  }
  function weather(sprites, rise = false, count = 19) {
    for (let i = 0; i < count; i++) {
      const a = random() * W;
      move(
        pick(sprites),
        [
          [a, rise ? H + 26 : 0],
          [a + 18, H / 2, 20],
          [a - 12, rise ? 0 : H + 26, -15],
        ],
        12 + random() * 15,
        2200 + random() * 1200,
        random() * 1350,
        'linear',
      );
    }
  }
  function trail(sprite) {
    for (let i = 0; i < 7; i++) pop(sprite, W * (0.11 + i * 0.125), ground - 10 - (i % 2) * 16, 17, i * 240);
  }
  function hop(prop) {
    const h = size;
    const peek = id === 'bunnypeek';
    const path = [
      [x, H + h, 0, 1, 1, 0],
      [x, H + h * 0.7, 0, 1, 1, 0.11],
      [x, H + h * 0.72, -5, 1, 1, 0.18],
      [x, H + h * 0.46, 4, 1, 1, 0.26],
      [x, H + h * 0.46, -4, 1, 1, 0.34],
    ];
    if (peek) path.push([x, H + h * 0.46, 0, 1, 1, 0.74], [x, H + h * 1.2]);
    else
      path.push(
        [x, H + h * 0.55, 0, 0.94, 1, 0.38],
        [(x + X) / 2, Math.max(h, Math.min(Y, H) - h * 0.9), -10, 1, 1, 0.49],
        [X, Y, 0, 0.9, 1, 0.59],
        [X, Y, 0, 1, 1, 0.63],
        [X, Y, 3, 1, 1, 0.78],
        [(X + W) / 2, Math.max(h, Y - 85), 12, 1, 1, 0.9],
        [W + h, H],
      );
    const n = move('bunny', path, h, 4100);
    n.querySelector('.pc-nose').animate(
      [{ transform: 'translateY(-1px)' }, { transform: 'translateY(1px) scaleX(1.3)' }],
      { delay: 2500, duration: 105, direction: 'alternate', iterations: 8 },
    );
    if (prop) n.append(el('span', 'pc-prop', prop));
  }
  const weatherMap = {
    snow: ['❄', '❅'],
    rain: ['💧', '╱'],
    stars: ['⭐', '✦'],
    confetti: ['🟪', '🎉', '🟧', '🟨'],
    hearts: ['💕', '💗'],
    balloons: ['🎈'],
    bubble: ['🫧'],
    fireflies: ['•', '✧'],
    sparkle: ['✨', '✦'],
  };
  if (Object.hasOwn(weatherMap, id))
    weather(weatherMap[id], ['hearts', 'balloons', 'bubble', 'fireflies', 'sparkle'].includes(id));
  else
    switch (id) {
      case 'bunny':
      case 'bunnypeek':
      case 'bunnygift':
        hop(id === 'bunnygift' ? '🎁' : '');
        break;
      case 'bunnyrain':
        weather(['bunny'], false, 8);
        break;
      case 'bunnyband':
      case 'duck':
        ['🎺', '🥁', '🎷'].forEach((p, i) => {
          const n = run(id === 'duck' ? '🦆' : 'bunny', 5, i * 540);
          if (id === 'bunnyband') n.append(el('span', 'pc-prop', p));
        });
        break;
      case 'bunnythief':
        move(
          '🥕',
          [
            [sx, ground],
            [sx, ground],
            [sx, ground - 20],
            [mid, ground - 45],
            [-50, H],
          ],
          29,
          3100,
        );
        move(
          'bunny',
          [
            [-42, H],
            [sx - 23, ground],
            [sx - 23, ground],
            [mid - 22, ground - 24],
            [-85, H],
          ],
          55,
          3100,
        );
        break;
      case 'bunnynap':
        move(
          'bunny',
          [
            [X, Y],
            [X, Y, 65, 0.84],
            [X, Y, 65, 0.86],
          ],
          size,
        );
        move(
          'Zzz',
          [
            [X, Y - 30, 0, 0.3],
            [X + 20, Y - 80, 10, 1, 0],
          ],
          20,
          2200,
          900,
        );
        break;
      case 'bunnyrace': {
        pop('🏁', W - 28, ground - 25, 36);
        const winner = pick([0, 1]);
        for (let j = 0; j < 2; j++) {
          const n = move(
            'bunny',
            Array.from({ length: 13 }, (_, i) => [
              22 + ((W - 64) * i) / 12,
              ground - j * 40 - (i % 2) * 18,
              i % 2 ? 12 : 0,
            ]),
            38,
            j === winner ? 2600 : 3250,
          );
          n.style.filter = j ? 'sepia(.6)' : 'none';
        }
        pop('🏅', W - 55, ground - 22 - winner * 40, 24, 2640);
        break;
      }
      case 'bunnyhat':
        move(
          '🎩',
          [
            [mid, base],
            [mid - 28, base, -100],
          ],
          55,
          850,
        );
        move(
          'bunny',
          [
            [mid, base, 0, 0],
            [mid + 32, base - 90, 160],
            [mid + 78, base, 360],
          ],
          50,
          1500,
          600,
        );
        break;
      case 'lion':
      case 'bunnytrail':
        trail('🐾');
        move(
          id === 'lion' ? '🦁' : 'bunny',
          [
            [W + 44, ground],
            [W - 15, ground, -24],
            [W - 15, ground, -14],
          ],
          64,
          1500,
          1700,
        );
        break;
      case 'fox':
        run('🦊');
        break;
      case 'cat':
        move(
          '⭐',
          [
            [45, ground - 40],
            [45, ground - 40],
            [-32, H, 180],
          ],
          34,
          3100,
        );
        move(
          '🐈',
          [
            [W + 20, ground],
            [76, ground - 22],
            [80, ground],
          ],
          56,
          3100,
        );
        break;
      case 'penguin':
        move(
          '🐧',
          [
            [W + 25, ground, -60],
            [-55, ground, -90],
          ],
          58,
          2600,
        );
        break;
      case 'butterfly':
      case 'bee':
        move(
          c.icon,
          Array.from({ length: 17 }, (_, i) => [
            X + Math.cos((i * Math.PI) / 4) * 46,
            Y - 40 + Math.sin((i * Math.PI) / 4) * 34,
            Math.sin(i) * 24,
          ]),
          32,
          3900,
          0,
          'linear',
        );
        break;
      case 'fireworks':
        for (let i = 0; i < 3; i++)
          burst(W * (0.24 + i * 0.25), H * (i === 1 ? 0.4 : 0.6), ['✨', '✦', '💛'], 10, i * 810, 76);
        break;
      case 'birthday':
        pop('🎂', mid, base, 70);
        pop('🕯️', mid, base - 54, 30, 550);
        break;
      case 'highfive':
        for (const sign of [-1, 1])
          move(
            '🖐️',
            [
              [mid + sign * travel, base],
              [mid + sign * 14, base - 20, sign * 15],
              [mid + sign * 80, base],
            ],
            47,
            1800,
          );
        burst(mid, base - 54, ['✨'], 6, 850, 54);
        break;
      case 'trophy':
      case 'gg':
        pop(id === 'gg' ? 'GG!' : '🏆', mid, base, 55);
        burst(mid, base - 26, ['✨', '🌟'], 10, 450);
        break;
      case 'aurora':
        move(
          '',
          [
            [mid, base, -14, 0.4, 0],
            [mid, base, 9, 1, 0.72],
            [mid, base, -9, 1, 0],
          ],
          50,
          4400,
        ).classList.add('pc-aurora');
        break;
      case 'meteor':
        move(
          '💫',
          [
            [W, 14, -25],
            [-10, H, -45],
          ],
          52,
          1450,
        );
        break;
      case 'ufo':
        move(
          '🛸',
          [
            [0, base - 72],
            [mid, base - 72],
            [mid, base - 72],
            [W + 65, 0],
          ],
          63,
          3900,
        );
        move(
          '🙂',
          [
            [mid, ground],
            [mid, ground],
            [mid, base - 72, 0, 0],
          ],
          36,
          2600,
        );
        break;
      case 'portal':
        move(
          '🌀',
          [
            [mid, base, 0, 0.2],
            [mid, base, 360],
          ],
          72,
          1600,
        );
        pop(guest(), mid, base - 13, 44, 1100);
        break;
      case 'ghost':
        pop('👻');
        move(
          '👋',
          Array.from({ length: 8 }, (_, i) => [mid + 30, base - 16, i % 2 ? 30 : -22]),
          30,
          2300,
          420,
        );
        break;
      case 'boop':
      case 'stamp':
        move(
          id === 'stamp' ? arg : '🐾',
          [
            [X, Y - 85, 14],
            [X, Y, -10],
            [X, Y - 30, 0, 0.9],
            [X, Y, 0, 1.1],
          ],
          52,
          1800,
        );
        break;
      case 'rocket':
        move(
          art('rocket'),
          [
            [sx, H + 44],
            [sx, H - 8, 4],
            [sx - 50, -38, -10],
          ],
          64,
          2600,
          0,
          'ease-in',
        );
        break;
      case 'monster':
        pop('👾');
        move(
          '🎩',
          [
            [mid, base - 34],
            [mid, base - 34],
            [mid + 95, base - 86, 210],
            [mid + 125, H, 320],
          ],
          32,
          3300,
        );
        burst(mid, base - 16, ['💨'], 5, 1100, 46);
        break;
      case 'bison':
        run('🦬 🚩', 0, 0, 42).append(el('small', 'pc-flag', 'Belmont'));
        break;
      case 'dino':
        move(
          '🦕',
          [
            [W + 60, base],
            [W - 32, base, -14],
            [W - 30, base, 12],
            [W + 60, base],
          ],
          80,
          3500,
        );
        break;
      case 'train':
        run('🚂', 0, 0, 44);
        for (let i = 1; i <= 2; i++) {
          const car = run('🚃', 0, i * 390, 42);
          if (i === 1) car.append(el('span', 'pc-cargo', arg));
        }
        break;
      case 'canoe':
        {
          const bottom = Math.min(innerHeight, field.bottom + 8);
          layer.style.height = bottom - top + 'px';
          const stream = actor('');
          stream.classList.add('pc-stream');
          move(
            '🛶',
            [
              [W + 26, bottom - top],
              [mid, bottom - top - 3, -5],
              [-27, bottom - top],
            ],
            32,
            4200,
          );
        }
        break;
      case 'tinydoor':
        pop('🚪', X, Y, 60);
        pop(guest(), X, Y - 10, 32, 740);
        break;
      case 'slowclap':
        for (let i = -1; i < 2; i++) pop('👏', X + i * 30, Y, 32, 640 * (i + 1));
        break;
      case 'micdrop':
        move(
          '🎤',
          [
            [X, 0],
            [X, Y, 130],
            [X, Y - 20, 150],
            [X, Y, 160],
          ],
          39,
          1600,
        );
        break;
      case 'bunnychef':
        pop('bunny', mid, base, 62);
        move(
          '🥞',
          [
            [mid - 45, base],
            [mid - 12, base - 120, 180],
            [mid, base - 50, 360],
          ],
          30,
          1900,
          300,
        );
        break;
      case 'bunnyastronaut':
        move(
          'bunny',
          [
            [40, H + 70, -12],
            [mid, base - 40, 18],
            [W - 50, base, -12],
          ],
          65,
          4300,
        ).classList.add('pc-helmet');
        break;
      case 'bunnybuilder':
        pop('bunny', mid - 36, base, 55);
        for (let i = 0; i < 3; i++) pop('🧱', mid + 18, base - i * 24, 31, i * 650);
        break;
      case 'bunnydetective':
        trail('🍪');
        run('bunny', 15, 650, 54).append(el('span', 'pc-prop', '🔍'));
        break;
      case 'bunnyumbrella':
        pop('🌧️', mid, base - 100);
        pop('bunny', mid, base, 56);
        pop('☂️', mid + 8, base - 41, 57, 760);
        break;
      case 'bunnypaint':
        pop('bunny', mid - 30, base, 58);
        pop('🖌️', mid, base - 20, 31);
        pop('🪐', mid + 40, base - 37, 51, 900);
        break;
      case 'bunnyknock':
        pop('🪟', mid, base, 80);
        for (const d of [-1, 1])
          move(
            '🐾',
            Array.from({ length: 6 }, (_, i) => [mid + d * 16, base - 20, d * 30, i % 2 ? 1 : 0.5]),
            22,
            1600,
            550,
          );
        break;
      case 'bunnyphotos':
        for (let i = -1; i < 2; i++) {
          const n = pop('bunny', mid + i * 62, base + i * 7, 44, 700 * (i + 1));
          n.classList.add('pc-photo');
          n.append(el('span', 'pc-prop', ['💗', '🌸', '✨'][i + 1]));
        }
        break;
      case 'bunnybook':
        pop('bunny', mid, base - 17, 62);
        pop('📖', mid, base, 44, 520);
        burst(mid, base - 18, ['⭐'], 10, 950);
        break;
      case 'bunnysnow':
        pop('bunny', mid - 35, base, 54);
        pop('⛄', mid + 26, base, 55, 500);
        pop('🥕🥕', mid + 26, base - 48, 17, 1100);
        break;
      case 'raccoon':
        run('🛒🍪🦝');
        break;
      case 'frog': {
        const pads = [0.2, 0.5, 0.8].map((t) => W * t);
        for (const a of pads) pop('🍃', a, ground, 34);
        move(
          '🐸',
          pads.flatMap((a) => [
            [a - W * 0.15, ground - 74],
            [a, ground - 17],
          ]),
          36,
          2400,
          420,
        );
        break;
      }
      case 'otter':
        run('🦦🤝🦦', 18);
        break;
      case 'axolotl':
        pop('🫙', mid, base, 65);
        pop(art('axolotl'), mid, base - 21, 57, 440);
        move(
          '🫧',
          [
            [mid, base - 60],
            [mid + 24, base - 122, 30, 1, 0],
          ],
          24,
          2500,
          740,
        );
        break;
      case 'snail':
        run('🌻🐌', 0, 0, 52, 4600);
        break;
      case 'owl':
        run('🦉', 90);
        move(
          '📜',
          [
            [mid, ground - 90],
            [mid, ground, 35],
          ],
          30,
          1150,
          1500,
        );
        break;
      case 'seal':
        pop('🦭');
        move(
          '🏐',
          Array.from({ length: 7 }, (_, i) => [mid - 9, base - 34 - (i % 2) * 62, i * 40]),
          28,
          2900,
          500,
        );
        break;
      case 'dragon':
        pop('🐲');
        burst(mid - 12, base - 6, ['🟣', '🟡', '🟩'], 10, 680);
        break;
      case 'chameleon':
      case 'flower': {
        pop(art(id, colors[arg]), X, Y, 72);
        break;
      }
      case 'campfire':
        pop('⛺🔥');
        burst(mid + 25, base - 24, ['🔸'], 8, 640, 42);
        break;
      case 'snowglobe': {
        const town = button(
          '🏘️',
          () => {
            town.animate([{ rotate: '-9deg' }, { rotate: '9deg' }, { rotate: '0deg' }], { duration: 390 });
            burst(mid, base - 42, ['❄️'], 9, 0, 46);
          },
          'pc-globe',
          'Shake the snow globe',
        );
        pop(town, mid, base, 36).removeAttribute('aria-hidden');
        burst(mid, base - 42, ['❄️'], 8, 580, 43);
        break;
      }
      case 'aquarium':
        pop('🪸  🌱', mid, base, 40).classList.add('pc-tank');
        for (let i = 0; i < 3; i++)
          move(
            ['🐠', '🐡', '🐟'][i],
            [
              [mid + 60, base - i * 20 - 12],
              [mid - 60, base - i * 20 - 10],
              [mid + 45, base - i * 20 - 12],
            ],
            22,
            4200,
          );
        break;
      case 'skatepark':
        pop('◢', mid, ground, 47);
        move(
          '⛹️',
          [
            [0, ground],
            [mid, ground - 30, -30],
            [mid + 55, ground - 94, 20],
            [W - 25, ground - 13],
          ],
          34,
          2700,
        );
        move(
          '🛹',
          [
            [0, ground],
            [mid, ground - 17, -30],
            [mid + 55, ground - 81, 20],
            [W - 25, ground],
          ],
          34,
          2700,
        );
        break;
      case 'cloudcastle':
        for (let i = 0; i < 3; i++) pop('☁️', mid + (i - 1) * 29, base, 40, 300 * i);
        pop('🏰', mid, base - 20, 56, 950);
        pop('🚩', mid, base - 72, 22, 1500);
        break;
      case 'moonbase':
        pop('🌕', mid, base, 88);
        move(
          art('rover'),
          [
            [mid - 42, base - 44, -36],
            [mid, base - 74, 0],
            [mid + 47, base - 45, 36],
          ],
          37,
          2800,
          600,
        );
        break;
      case 'volcano':
        pop('🌋');
        burst(mid, base - 34, ['🌸', '🌺'], 14, 630);
        break;
      case 'nightdrive':
        {
          const windowView = el('span', 'pc-window');
          const lights = el('span', '', '✧ 💡 ✦ 🌃 ✧ 💡 ✦ 🌃 ✧');
          windowView.append(lights);
          pop(windowView, mid, base, 22);
          lights.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-58%)' }], {
            duration: 3600,
            fill: 'forwards',
          });
          pop('🚙', mid, base + 16, 40, 270);
        }
        break;
      case 'island':
        pop('🏖️');
        pop('🌴', mid + 10, base - 20, 49, 700);
        break;
      case 'observatory':
        move(
          '🔭',
          [
            [mid, base, -24],
            [mid, base, 14],
          ],
          44,
          2200,
        );
        draw('planet', true);
        break;
      case 'vending':
        pop('🎰', mid, base - 40, 63);
        move(
          arg,
          [
            [mid, base - 42, 0, 0],
            [mid, base],
          ],
          16,
          810,
          930,
        ).classList.add('pc-label');
        break;
      case 'flipbook':
      case 'doodle':
        draw(arg || 'heart');
        break;
      case 'origami':
        move(
          '📄',
          [
            [mid, base],
            [mid, base, 45, 0.6],
            [mid, base, 140, 0],
          ],
          55,
          1350,
        );
        pop({ star: '⭐', crane: '🕊️', boat: '⛵' }[arg], mid, base, 55, 1150);
        break;
      case 'banner':
        move(
          arg,
          [
            [X, Y, 0, 0.1],
            [clamp(X, 116, W - 116), Y],
          ],
          18,
          980,
        ).classList.add('pc-label');
        break;
      case 'goodnight':
        pop('🪟', X, Y, 72);
        pop('🌙', X, Y - 15, 38, 550);
        break;
      case 'sunrise':
        move(
          '☀️',
          [
            [X, Y, 0, 0.3],
            [X, Y - 58, 45],
          ],
          47,
          2800,
        );
        break;
      case 'pet':
      case 'packmascot':
        pop(mascot);
        break;
    }
  function draw(shape, constellation = false) {
    const ns = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(ns, 'svg'),
      line = document.createElementNS(ns, 'path');
    const paths = {
      heart: 'M50 88 Q-15 42 18 19 Q34 9 50 32 Q67 8 84 20 Q113 42 50 88Z',
      star: 'M50 6 L61 36 94 38 68 58 78 91 50 71 21 91 31 58 6 38 39 36Z',
      flower:
        'M50 50 C-10 10 110 10 50 50 C90 -10 90 110 50 50 C110 90 -10 90 50 50 C10 110 10 -10 50 50 L50 95',
      planet: 'M50 22a28 28 0 1 1-1 0 M22 46 Q-18 91 63 54 Q124 21 78 37',
    };
    svg.setAttribute('viewBox', '0 0 100 100');
    line.setAttribute('d', constellation ? 'M10 68 L22 48 42 64 65 22 94 36' : paths[shape]);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', '#f49a53');
    line.setAttribute('stroke-width', '4');
    line.setAttribute('pathLength', '1');
    svg.append(line);
    if (constellation)
      for (const [x, y] of [
        [10, 68],
        [22, 48],
        [42, 64],
        [65, 22],
        [94, 36],
      ]) {
        const star = document.createElementNS(ns, 'circle');
        star.setAttribute('cx', x);
        star.setAttribute('cy', y);
        star.setAttribute('r', 4);
        star.setAttribute('fill', '#ffc435');
        svg.append(star);
      }
    const n = pop(svg, mid, base - (constellation ? 38 : 0), 88);
    if (id === 'flipbook') n.classList.add('pc-photo');
    line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: id === 'flipbook' ? 1000 : 2100,
      iterations: id === 'flipbook' ? 4 : 1,
      fill: 'both',
      easing: id === 'flipbook' ? 'steps(8)' : 'linear',
    });
    line.style.strokeDasharray = '1';
  }
  return close;
}
