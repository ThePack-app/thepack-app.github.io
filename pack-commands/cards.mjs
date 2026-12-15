import { art } from './art.mjs';
import { commands } from './registry.mjs';
import { button, el, pick, reduced, bunny } from './dom.mjs';
import { game, solo } from './games.mjs';

const split = (text) => text.split('|').map((p) => p.trim());
const faces = ['😀', '😌', '😐', '😟', '💜'];
const labels = {
  film: 'Now showing',
  pixel: 'Player one',
  breaking: 'Pack News',
  receipt: 'The Pack • Receipt',
  quote: 'Entered text • Unverified',
  ticket: 'Admit one • Pretend event',
  timestamps: 'Your local time',
  countdown: 'Time remaining',
  postcard: 'Postcard',
  levelup: 'Achievement unlocked',
  plan: 'Plan',
  round: 'Practice round',
  mixcard: 'Now recommending',
  evidence: 'Evidence • Check the source',
};
const reveal = {
  bunnydelivery: '💌 Read the note',
  paperplane: '✈️ Unfold',
  treasure: '🧰 Open chest',
  spoiler: 'Reveal spoiler',
  capsule: 'Open capsule',
  reveal: 'Reveal note',
  stargift: '⭐ Open star',
  riddle: 'Show answer',
  fortune: '🥠 Crack open',
  gachapod: 'Open sticker pod',
};
const fortunes = [
  'Tiny pancakes need tiny spatulas.',
  'A group of bunnies is a committee of ears.',
  'Every great snack deserves a sequel.',
  'Socks are just sleeping bags for toes.',
];
const stickers = ['🪩', '🐌', '🐳', '🌈', '🐲', '🍄'];
export function prepare(c, arg) {
  const parts = split(arg);
  let result = '';
  switch (c.id) {
    case 'roll':
      result = String(1 + Math.floor(Math.random() * (Number(arg) || 6)));
      break;
    case 'flip':
      result = pick(['Heads', 'Tails']);
      break;
    case 'choose':
    case 'snackpick':
      result = pick(parts);
      break;
    case 'drawcard':
      result = pick('A23456789TJQK'.split('')).replace('T', '10') + pick(['♠', '♥', '♦', '♣']);
      break;
    case 'fortune':
      result = pick(fortunes);
      break;
    case 'gachapod':
      result = pick(stickers);
      break;
    case 'timestamps': {
      const d = new Date();
      d.setHours(...arg.split(':').map(Number), 0, 0);
      result = d.toISOString();
      break;
    }
  }
  return { command: c.id, arg, result };
}

function clock(node, deadline) {
  const tick = () => {
    const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    node.textContent = s ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'Time’s up';
    if (s)
      setTimeout(() => {
        if (node.isConnected) tick();
      }, 500);
  };
  tick();
}
function choices(data, ui, body) {
  const { command: id, arg, state = {}, mine } = data;
  const parts = split(arg);
  const check = id === 'checklist';
  let options = parts;
  if (id === 'poll') body.append(el('b', '', options.shift()));
  if (id === 'plan') {
    body.append(el('b', '', parts.join(' · ')));
    options = ['Accept', 'Pass'];
  }
  if (id === 'checkin') options = faces;
  for (const [i, label] of options.entries()) {
    const active = check ? state.marks?.includes(i) : mine === i;
    const votes = state.counts?.[i] || 0;
    const b = button(
      (check ? (active ? '☑ ' : '☐ ') : '') + label + (check || ui.review ? '' : ' · ' + votes),
      () => ui.act(String(i)),
      active ? 'pc-selected' : 'pc-btn',
    );
    b.setAttribute('aria-pressed', String(!!active));
    b.disabled = !!ui.review || !ui.ctx.writable;
    body.append(b);
  }
}
export function card(data, ui) {
  const { command: id, arg, result } = data,
    c = commands.get(id);
  const body = el('div', 'pc-card pc-' + id);
  body.append(el('strong', 'pc-caption', c.icon + '  ' + (labels[id] || c.title)));
  const parts = split(arg),
    text = (t) => body.append(el('div', 'pc-copy', t));
  if (c.kind === 'invite') {
    game(data, ui, body);
    return body;
  }
  if (c.kind === 'vote') {
    choices(data, ui, body);
    return body;
  }
  if (Object.hasOwn(reveal, id)) {
    if (id === 'riddle') text(parts[0]);
    if (id === 'bunnydelivery' || id === 'paperplane') {
      const carrier = id === 'bunnydelivery' ? bunny() : el('span', 'pc-plane');
      if (id === 'paperplane') carrier.append(art('plane'));
      if (id === 'bunnydelivery') carrier.append(el('span', 'pc-prop', '💌'));
      body.append(carrier);
      if (ui.review && !reduced())
        carrier.animate(
          [
            { transform: 'translate(-80px,10px) rotate(-12deg)' },
            { transform: 'translate(-46px,-10px)' },
            { transform: 'translate(0,0)' },
          ],
          { duration: 1050, easing: 'ease-out' },
        );
    }
    const show = button(reveal[id], () => {
      const note = el('div', 'pc-copy', id === 'riddle' ? parts[1] : result || arg);
      show.replaceWith(note);
      if (!reduced())
        note.animate([{ transform: 'scaleY(.1)' }, { transform: 'scaleY(1)' }], { duration: 240 });
    });
    body.append(show);
    return body;
  }
  switch (id) {
    case 'roll':
      text(result + ' of ' + (arg || 6));
      break;
    case 'flip':
    case 'drawcard':
      text(result);
      break;
    case 'choose':
    case 'snackpick':
      body.append(el('small', '', parts.join(' · ')));
      text(result);
      break;
    case 'shrug':
      text('¯\\_(ツ)_/¯');
      break;
    case 'tableflip':
      text('(╯°□°)╯︵ ┻━┻');
      break;
    case 'timestamps':
      text(
        new Date(result).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) +
          ' · ' +
          Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      break;
    case 'countdown': {
      const time = el('strong', 'pc-digits', arg + ' min · starts when shared');
      if (!ui.review) clock(time, Date.parse(data.created_at) + Number(arg) * 60000);
      body.append(time);
      break;
    }
    case 'copycode': {
      const copy = button('Copy', async () => {
        try {
          await navigator.clipboard.writeText(arg);
          copy.textContent = 'Copied';
        } catch {
          copy.textContent = 'Select the code to copy';
        }
      });
      body.append(el('pre', '', arg), copy);
      break;
    }
    case 'linkcard': {
      const url = new URL(arg),
        a = el('a', '', url.href);
      a.href = url.href;
      a.rel = 'noopener noreferrer nofollow';
      a.target = '_blank';
      a.referrerPolicy = 'no-referrer';
      body.append(el('b', '', url.host), a);
      break;
    }
    case 'agenda':
      parts.forEach((p, i) => text(i + 1 + '. ' + p));
      break;
    case 'ticket':
      text(arg);
      body.append(
        button('Tear stub', (e) => {
          e.currentTarget.replaceWith(el('small', '', 'Stub torn ✓'));
        }),
      );
      break;
    case 'receipt':
      text(arg);
      body.append(el('b', '', 'Total · Priceless'));
      break;
    case 'evidence':
    case 'round':
    case 'mixcard':
      text((id === 'round' ? 'Room · ' : '') + parts[0]);
      body.append(el('small', '', (id === 'evidence' ? 'Source · ' : '') + parts[1]));
      break;
    case 'bingo': {
      const grid = el('div', 'pc-grid');
      for (const word of ['Hi', 'Meme', 'Pet', 'LOL', 'Free', 'GIF', 'Food', 'Music', 'Bye']) {
        const b = button(word, () => b.classList.toggle('pc-selected'));
        b.disabled = !!ui.review;
        grid.append(b);
      }
      body.append(grid, el('small', '', 'Marks are private on this card.'));
      break;
    }
    default:
      text(arg);
  }
  return body;
}
function bookmark({ ctx, open, clear, context }) {
  const key = 'pack.saved.' + ctx.key;
  let ids = [];
  try {
    const list = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(list)) ids = list.slice(0, 100);
  } catch {}
  const target = ctx.reply();
  const items = ctx
    .messages()
    .filter((m) => !m.removed && (!m.expires_at || Date.parse(m.expires_at) > Date.now()));
  function save() {
    localStorage.setItem(key, JSON.stringify(ids.slice(0, 100)));
  }
  if (target && items.some((m) => m.id === target.id) && !ids.includes(target.id)) {
    ids.unshift(target.id);
    save();
  }
  const body = el('div', 'pc-content');
  body.append(el('small', '', 'Private on this device · Tap to save or unpin a loaded message.'));
  for (const m of [...items]
    .reverse()
    .sort((a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id)))) {
    const b = button('', () => {
      if (!body.isConnected || ctx.key !== context()?.key) return;
      if (ids.includes(m.id)) ids = ids.filter((x) => x !== m.id);
      else ids.unshift(m.id);
      save();
      paint();
    });
    const paint = () => {
      b.textContent = (ids.includes(m.id) ? '★ ' : '☆ ') + ctx.label(m.sender) + ' · ' + m.body.slice(0, 100);
    };
    paint();
    body.append(b);
  }
  clear();
  open('Bookmarks', body);
}
export function local(c, arg, ui) {
  const { ctx, clear, open, box } = ui,
    id = c.id;
  if (id === 'bookmark') return bookmark(ui);
  if (c.kind === 'solo') {
    const body = el('div', 'pc-content');
    clear();
    open(c.title, body);
    solo(id, arg, body, ui.mascot);
    return;
  }
  if (['prepclock', 'timer', 'focus'].includes(id)) {
    const timer = el('aside', 'pc-clock pc-ui'),
      digits = el('b', '');
    timer.append(
      c.icon + ' ' + (id === 'prepclock' ? 'Team prep' : id === 'focus' ? 'Focus' : 'Timer'),
      digits,
      button('×', () => timer.remove(), 'pc-icon', 'Stop timer'),
    );
    document.querySelector('.pc-clock')?.remove();
    document.body.append(timer);
    const rect = box.getBoundingClientRect();
    timer.style.left = rect.left + 8 + 'px';
    timer.style.top = rect.top + 6 + 'px';
    clock(digits, Date.now() + Number(arg) * 60000);
    clear();
    return;
  }
  if (!ctx.belmont) return;
  const get = (id) => document.getElementById(id);
  const pane = (name) => document.querySelector('.bison-nav a[href="#' + name + '"]').click();
  clear();
  if (id === 'pair') {
    pane('belmont-teams');
    get('team-search').focus();
    return;
  }
  if (id === 'crossfire' || id === 'pfstart') {
    pane('practice');
    if (id === 'crossfire') {
      get('round-phase').value = '2';
      get('round-phase').dispatchEvent(new Event('change'));
      get('round-start').click();
    }
    get('round-clock').scrollIntoView({ block: 'center' });
    return;
  }
  pane('toolkit');
  const panel = { case: 'kit-case-panel', flow: 'kit-flow-panel', ballot: 'kit-ballot' }[id];
  document.querySelector('[data-bison-tool="' + panel + '"]').click();
  const fields = [...get(panel).querySelectorAll('input,textarea,select')];
  if (
    id !== 'flow' &&
    (!fields.some((f) => f.value) || confirm('Clear the current ' + id + ' fields for a blank sheet?'))
  ) {
    fields.forEach((f) => {
      f.value = '';
      f.dispatchEvent(new Event('input', { bubbles: true }));
    });
    if (id === 'case') get('kit-side').value = arg === 'pro' ? 'Pro' : 'Con';
  }
  fields[0]?.focus();
}
