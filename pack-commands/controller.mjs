import { commands, parse, valid } from './registry.mjs';
import { el, button, pick } from './dom.mjs';
import { feed } from './feed.mjs';
const all = [...commands.values()];
const effects = all.filter((c) => c.kind === 'effect' && c.id !== 'surprise');
const clean = (v, list) => (Array.isArray(v) ? v.filter((id) => list.has(id)) : []);
function read(key, otherwise) {
  try {
    return JSON.parse(localStorage.getItem('pack.commands.' + key)) ?? otherwise;
  } catch {
    return otherwise;
  }
}
function save(key, value) {
  try {
    localStorage.setItem('pack.commands.' + key, JSON.stringify(value));
  } catch {}
}

export function mount({ input, box, send, context }) {
  const panel = el('section', 'pc-panel pc-ui');
  panel.id = 'pc-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Pack Commands');
  document.body.append(panel);
  const status = el('div', 'pc-error');
  status.setAttribute('role', 'status');
  const state = { input, box, send, context, fail, play, open, hide };
  const stream = feed(state);
  let ctx = null,
    mode = '',
    category = '',
    index = 0,
    matches = [],
    closeEffect,
    lastTime = 0,
    replay = null,
    action = 0,
    busy = false;
  let favorites = [],
    recent = [],
    mascot;
  function sync() {
    const next = context();
    if (ctx?.key !== next?.key) {
      action++;
      closeEffect?.();
      document.querySelector('.pc-clock')?.remove();
      hide();
      replay = null;
      lastTime = 0;
      busy = false;
      ctx = next;
      if (ctx) {
        favorites = clean(read(ctx.owner + '.stars', []), commands);
        recent = clean(read(ctx.owner + '.recent', []), commands);
        mascot = read(ctx.owner + '.mascot', 'bunny');
        if (!pets.includes(mascot)) mascot = 'bunny';
      }
    } else ctx = next;
    stream.sync(next);
  }
  function place() {
    if (panel.hidden) return;
    const a = box.getBoundingClientRect(),
      b = input.getBoundingClientRect();
    if (!b.width) return hide();
    const v = visualViewport,
      top = v?.offsetTop || 0;
    const bottom = Math.min(b.top - 7, top + (v?.height || innerHeight) - 6);
    const width = Math.min(490, a.width - 12, innerWidth - 12);
    Object.assign(panel.style, {
      width: width + 'px',
      left: Math.max(6, Math.min(a.right - width - 6, b.left, innerWidth - width - 6)) + 'px',
      bottom: innerHeight - bottom + 'px',
      maxHeight: Math.min(450, bottom - top - 5) + 'px',
    });
  }
  function hide() {
    mode = '';
    panel.hidden = true;
    panel.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function open(title, body, kind = 'tool', extra) {
    mode = kind;
    const header = el('div', 'pc-head');
    header.append(el('strong', '', title));
    if (extra) header.append(extra);
    header.append(
      button(
        '×',
        () => {
          hide();
          input.focus();
        },
        'pc-icon',
        'Close commands',
      ),
    );
    status.textContent = '';
    panel.replaceChildren(header, body, status);
    panel.hidden = false;
    panel.scrollTop = 0;
    input.setAttribute('aria-controls', panel.id);
    input.setAttribute('aria-expanded', 'true');
    place();
  }
  function fail(message) {
    if (!ctx) return;
    if (panel.hidden) ctx.notice(message);
    else {
      status.textContent = message;
      status.scrollIntoView({ block: 'nearest' });
    }
  }
  function remember(id) {
    recent = [id, ...recent.filter((k) => k !== id)].slice(0, 8);
    save(ctx.owner + '.recent', recent);
  }
  function write(value) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }
  function clear(draft) {
    if (input.value === draft) {
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  function inputChanged() {
    sync();
    if (busy) return;
    ++action;
    category = '';
    index = 0;
    if (ctx?.writable && parse(input.value)) menu();
    else hide();
  }
  function shortlist(q) {
    const visible = all.filter((c) => c.available(ctx));
    const list = category === 'Recent' ? recent : category === 'Starred' ? favorites : null;
    if (list) return list.map((id) => commands.get(id)).filter((c) => c.available(ctx));
    if (category) return visible.filter((c) => c.category === category);
    if (!q) return visible;
    return visible
      .filter((c) => (c.id + ' ' + c.category + ' ' + c.title).toLowerCase().includes(q))
      .sort(
        (a, b) =>
          Number(b.id.startsWith(q)) - Number(a.id.startsWith(q)) || Number(b.id === q) - Number(a.id === q),
      );
  }
  function select(c) {
    const q = parse(input.value);
    const arg = q?.id === c.id ? q.arg : '';
    write('/' + c.id + (arg ? ' ' + arg : c.rule === 'none' ? '' : ' '));
  }
  function highlight() {
    const rows = panel.querySelectorAll('.pc-option');
    rows.forEach((n, i) => n.classList.toggle('pc-current', i === index));
    const row = rows[index];
    if (row) {
      input.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
    }
  }
  function menu() {
    const q = parse(input.value) || { id: '', arg: '' };
    const body = el('div', 'pc-menu');
    const tabs = el('div', 'pc-tabs');
    for (const label of [
      'All',
      'Starred',
      'Recent',
      ...new Set(all.filter((c) => c.available(ctx)).map((c) => c.category)),
    ]) {
      const tab = button(
        label,
        () => {
          category = label === 'All' ? '' : label;
          index = 0;
          menu();
          input.focus();
        },
        'pc-tab',
      );
      tab.setAttribute('aria-pressed', String(label === (category || 'All')));
      tabs.append(tab);
    }
    body.append(tabs);
    const list = el('div', 'pc-list');
    matches = shortlist(q.id);
    const unknown = !matches.length && !category;
    if (unknown) {
      list.append(el('div', 'pc-hint', 'Unknown command. Try one of these or type // for a literal slash.'));
      matches = shortlist(q.id.slice(0, 2)).slice(0, 4);
      if (!matches.length) matches = shortlist('').slice(0, 3);
    }
    if (!matches.length)
      list.append(
        el(
          'div',
          'pc-hint',
          category === 'Recent' ? 'No recent commands yet.' : 'Tap ☆ to pin a command here.',
        ),
      );
    for (const [i, c] of matches.entries()) {
      const row = el('div', 'pc-option');
      row.id = 'pc-option-' + i;
      const star = favorites.includes(c.id);
      const main = button('', () => select(c), 'pc-pick');
      const details = el('span', 'pc-details');
      details.append(el('strong', '', '/' + c.id), el('small', '', c.title));
      if (c.sample) details.append(el('small', 'pc-example', c.example));
      main.append(el('span', 'pc-emoji', c.icon), details);
      row.append(main);
      if (c.preview)
        row.append(
          button(
            'Preview',
            () => {
              const value = q.id === c.id && q.arg ? q.arg : c.sample;
              if (!valid(c, value)) return fail('Try ' + c.example);
              c.preview((id, arg) => play(id, arg, true), value);
            },
            'pc-btn pc-preview',
            'Preview /' + c.id,
          ),
        );
      else if (c.id === q.id)
        row.append(
          button(c.kind === 'local' ? 'Open' : c.kind === 'solo' ? 'Play' : 'Review', submit, 'pc-btn'),
        );
      row.append(
        button(
          star ? '★' : '☆',
          () => {
            favorites = star ? favorites.filter((x) => x !== c.id) : [c.id, ...favorites];
            save(ctx.owner + '.stars', favorites);
            const y = list.scrollTop;
            menu();
            panel.querySelector('.pc-list').scrollTop = y;
          },
          'pc-icon pc-star',
          (star ? 'Unpin ' : 'Pin ') + c.id,
        ),
      );
      list.append(row);
    }
    body.append(list);
    if (!q.editing)
      body.append(el('small', 'pc-foot', '↑ ↓ Browse   ·   Tab complete   ·   Enter run   ·   Esc close'));
    const settings = button('Settings', prefs, 'pc-btn');
    open('Pack Commands', body, 'menu', settings);
    tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    highlight();
  }
  function prefs() {
    const body = el('div', 'pc-content');
    for (const [key, label] of [
      [ctx.owner + '.auto', 'Play new shared effects automatically'],
      [ctx.key + '.mute', 'Mute effects in this chat'],
    ]) {
      const row = el('label', 'pc-toggle'),
        check = el('input');
      check.type = 'checkbox';
      check.checked = read(key, false) === true;
      check.onchange = () => {
        save(key, check.checked);
        if (key.endsWith('.mute') && check.checked) closeEffect?.();
      };
      row.append(check, label);
      body.append(row);
    }
    body.append(
      el('small', '', 'Playback is silent. Shared effects default to tap to play.'),
      button('Back to commands', menu),
    );
    open('Playback', body);
  }
  state.autoplay = (c) =>
    !c.muted && read(c.owner + '.auto', false) === true && read(c.key + '.mute', false) !== true;
  function keydown(e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && (!panel.hidden || closeEffect)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      ++action;
      hide();
      closeEffect?.();
      return;
    }
    if (mode !== 'menu' || e.shiftKey || !['ArrowDown', 'ArrowUp', 'Tab', 'Enter'].includes(e.key)) return;
    const id = parse(input.value)?.id || '',
      selected = matches[index];
    const complete = !id || index > 0 || category || (!commands.has(id) && selected?.id.startsWith(id));
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      index = (index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % (matches.length || 1);
      highlight();
    } else if (e.key === 'Tab' && selected?.id === id) {
      panel.querySelector('.pc-current .pc-btn')?.focus();
    } else if (e.key === 'Tab' || complete) {
      if (selected) select(selected);
    } else void submit();
  }
  async function play(id, arg = '', preview = false, remote = false) {
    sync();
    const c = commands.get(id);
    if (!ctx || c?.kind !== 'effect' || !valid(c, arg)) return;
    if (id === 'surprise') {
      const random = pick(effects.filter((c) => !c.sample));
      id = random.id;
    }
    if (Date.now() - lastTime < 1300) {
      if (!remote) fail('Give it a moment before playing another effect.');
      return;
    }
    const key = ctx.key,
      draft = input.value,
      token = ++action;
    lastTime = Date.now();
    try {
      const { animate } = await import('./effects.mjs');
      if (token !== action || key !== context()?.key) return;
      closeEffect?.();
      closeEffect = animate(id, arg, { input, box, send, mascot }, () => {
        closeEffect = null;
      });
      if (!remote) {
        remember(c.id);
        replay = { id, arg };
        if (!preview) clear(draft);
        hide();
      }
      if (preview && mascot !== 'bunny')
        document.querySelector('.pc-stage')?.append(el('span', 'pc-companion', mascot));
      if (!remote && ctx.shared && !ctx.history && ctx.writable && parse(draft)?.id !== 'packreplay') {
        // Keep the composer lip and the landing spot clear while playing.
        const share = button(
          'Share to chat',
          () => post({ command: id, arg }, draft, share),
          'pc-btn pc-share',
        );
        const stage = document.querySelector('.pc-stage');
        stage?.append(share);
      }
    } catch {
      fail('This effect could not load. Try again.');
    }
  }
  async function post(data, draft, btn) {
    if (busy || !btn.isConnected || !ctx?.shared || !ctx.writable || context()?.key !== ctx.key) return;
    if (ctx.disappearing()) return fail('Turn off disappearing messages before sharing a command card.');
    const key = ctx.key;
    busy = true;
    btn.disabled = true;
    try {
      await stream.post(data);
      if (context()?.key !== key) return;
      remember(data.command);
      clear(draft);
      hide();
      closeEffect?.();
      ctx.notice('Shared to this chat.');
    } catch {
      if (context()?.key === key) {
        btn.disabled = false;
        if (!input.value && draft) write(draft);
        fail('Share not confirmed. Check the chat before retrying.');
      }
    } finally {
      if (context()?.key === key) busy = false;
    }
  }
  const pets = ['bunny', '🐝', '🦊', '🐸', '🦦', '🐧'];
  async function submit() {
    sync();
    const draft = input.value,
      q = parse(draft);
    if (ctx?.group && /^\s*\/bot(?:\s|$)/i.test(draft))
      return fail('Bot commands are available in supported direct chats.');
    if (!ctx?.writable || !q || busy) return;
    if (send.disabled) return fail('Wait for the current message to finish.');
    const c = commands.get(q.id);
    if (!c?.available(ctx)) {
      category = '';
      index = 0;
      menu();
      if (q.id) fail('No available /' + q.id + '. Try Tab to complete a suggestion.');
      return;
    }
    if (!valid(c, q.arg)) {
      const options = {
        shape: 'crane, boat or star',
        drawing: 'star, heart, flower or planet',
        color: 'red, orange, yellow, green, blue, purple, pink or teal',
        topic: 'animals, science or space',
        side: 'pro or con',
        minutes: '1–1440 minutes',
        sides: '2–9999 sides',
      };
      menu();
      fail('Try ' + c.example + (options[c.rule] ? ' · ' + options[c.rule] : ''));
      return;
    }
    if (c.preview) return play(c.id, q.arg);
    if (c.id === 'packreplay') {
      if (!replay) return fail('Play an effect here first.');
      return play(replay.id, replay.arg);
    }
    const token = ++action,
      key = ctx.key;
    try {
      const cards = await import('./cards.mjs');
      if (token !== action || key !== context()?.key) return;
      closeEffect?.();
      if (c.kind === 'local' || c.kind === 'solo') {
        remember(c.id);
        if (['help', 'commandbook'].includes(c.id)) {
          write('/');
          if (c.id === 'help')
            fail('Choose a command or search after /. Review is private. Use // for a literal slash.');
          return;
        }
        if (c.id === 'pet' || c.id === 'packmascot') {
          const choices = el('div', 'pc-content pc-actions');
          for (const pet of pets)
            choices.append(
              button(pet === 'bunny' ? '🐰' : pet, async () => {
                const { animate } = await import('./effects.mjs');
                if (key !== context()?.key || !choices.isConnected) return;
                mascot = pet;
                save(ctx.owner + '.mascot', pet);
                hide();
                closeEffect?.();
                closeEffect = animate(c.id, '', { input, box, send, mascot }, () => {
                  closeEffect = null;
                });
              }),
            );
          clear(draft);
          open('Your preview mascot', choices);
          return;
        }
        await cards.local(c, q.arg, { ...state, ctx, mascot, clear: () => clear(draft) });
        return;
      }
      const data = cards.prepare(c, q.arg);
      const body = el('div', 'pc-content');
      body.append(cards.card(data, { ...state, ctx, review: true }));
      if (ctx.shared && !ctx.history) {
        const share = button(
          c.kind === 'invite' ? 'Send invitation' : 'Share to chat',
          () => post(data, draft, share),
          'pc-btn pc-primary',
        );
        body.append(share);
      } else
        body.append(
          el(
            'small',
            '',
            ctx.history
              ? 'Return to the latest messages to share.'
              : 'Only you can see this. Sharing is disabled on this build.',
          ),
        );
      open('Private preview', body, 'review');
      remember(c.id);
    } catch {
      fail('This command could not open. Your draft is still here.');
    }
  }
  document.addEventListener('pointerdown', (e) => {
    if (!panel.contains(e.target) && e.target !== input && !e.target.closest('.pc-stage') && !panel.hidden)
      hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target !== input && (!panel.hidden || closeEffect)) {
      ++action;
      hide();
      closeEffect?.();
      input.focus();
    }
  });
  for (const source of [window, visualViewport]) source?.addEventListener('resize', place);
  visualViewport?.addEventListener('scroll', place);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) closeEffect?.();
    sync();
  });
  sync();
  return { sync, submit, inputChanged, keydown };
}
