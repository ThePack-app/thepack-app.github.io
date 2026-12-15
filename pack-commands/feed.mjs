import { commands, valid } from './registry.mjs?v=2';
import { el, button } from './dom.mjs';

// Separate from message inserts: no push, speech, read receipts or bot triggers.
// Server time and an initial snapshot distinguish arrivals from loading history.
export function feed(ui) {
  const { box, context } = ui;
  let scope,
    rows = new Map(),
    fingerprint,
    watermark = 0,
    sequence = 0,
    timer;
  function reset() {
    clearTimeout(timer);
    ++sequence;
    watermark = 0;
    fingerprint = undefined;
    for (const row of rows.values()) row.node.remove();
    rows.clear();
  }
  function place() {
    const bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 100;
    const messages = [...box.querySelectorAll('[data-pc-time]')];
    for (const { node, created } of rows.values()) {
      if (node.parentNode === box) continue;
      const next = messages.find((m) => Date.parse(m.dataset.pcTime) > created);
      box.insertBefore(node, next || null);
    }
    if (bottom && rows.size) box.scrollTop = box.scrollHeight;
  }
  function sync(ctx) {
    const next = ctx?.shared && !ctx.history && !document.hidden ? ctx.key : null;
    if (scope !== next) {
      reset();
      scope = next;
      if (scope) void refresh();
    }
    if (scope) place();
  }
  async function refresh(op = 'list', data = {}) {
    const ctx = context();
    if (!scope || scope !== ctx?.key || !ctx.shared || ctx.history) {
      if (op === 'list') return;
      throw Error('Chat changed');
    }
    const seq = ++sequence;
    clearTimeout(timer);
    try {
      const { data: result, error } = await ctx.rpc({
        p_owner: ctx.owner,
        p_dest: ctx.dest,
        p_group: ctx.group,
        p_op: op,
        p_data:
          op === 'list' && fingerprint && [...rows.values()].every((r) => r.writable === ctx.writable)
            ? { fingerprint }
            : data,
      });
      if (seq !== sequence || ctx.key !== context()?.key || document.hidden) return;
      if (!error) ui.setAccess(result?.beta);
      if (!error && result?.unchanged && fingerprint && fingerprint === result.fingerprint) {
        watermark = Date.parse(result.now);
        return;
      }
      if (error || !Array.isArray(result?.items)) throw Error('Command unavailable');
      const cards = result.items.length ? await import('./cards.mjs') : null;
      if (seq !== sequence || ctx.key !== context()?.key || document.hidden) return;
      const next = new Map(),
        now = Date.parse(result.now);
      let arrival;
      for (const item of result.items) {
        const c = commands.get(item.command),
          created = Date.parse(item.created_at);
        if (
          item.dest !== ctx.dest ||
          item.group !== ctx.group ||
          !c?.available(ctx) ||
          !Number.isFinite(created) ||
          (!ctx.group && item.author !== ctx.owner && item.author !== ctx.dest) ||
          !['card', 'vote', 'effect', 'invite'].includes(c.kind) ||
          !(c.id === 'scramble' ? /^[a-z]{3,18}$/i.test(item.arg) : valid(c, item.arg))
        )
          continue;
        const old = rows.get(item.id);
        if (old && old.version === item.version && old.writable === ctx.writable) {
          next.set(item.id, old);
          continue;
        }
        const mine = item.author === ctx.owner;
        const node = el('div', (ctx.group ? 'groupLine' : 'bubbleRow') + ' pc-row' + (mine ? ' mine' : ''));
        const b = el('div', 'bubble pc-ui');
        const stamp = el(
          'small',
          'pc-by',
          ctx.label(item.author) +
            ' · ' +
            new Date(created).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
            ' · Beta testing',
        );
        if (c.kind === 'effect') {
          b.append(
            el('strong', '', c.icon + ' Effect · /' + c.id),
            button('Play effect', () => {
              if (node.isConnected && ctx.key === context()?.key) void ui.play(c.id, item.arg, false, true);
            }),
          );
          if (!mine && !old && op === 'list' && watermark && created > watermark && now - created < 6500)
            arrival = item;
        } else {
          const act = async (value) => {
            if (!node.isConnected || ctx.key !== context()?.key || !context().writable) return;
            try {
              await refresh('act', { id: item.id, version: item.version, value });
            } catch {
              if (ctx.key === context()?.key)
                ctx.notice('Update not confirmed. Check the card and try again.');
            }
          };
          b.append(cards.card(item, { ...ui, ctx, act }));
        }
        if (mine)
          b.append(
            button(
              '×',
              async () => {
                if (!node.isConnected || !confirm('Remove this card from the chat?')) return;
                try {
                  await refresh('remove', { id: item.id });
                } catch {
                  ui.fail('Removal not confirmed.');
                }
              },
              'pc-icon',
              'Remove card',
            ),
          );
        node.append(b, stamp);
        if (old) old.node.replaceWith(node);
        next.set(item.id, { node, created, version: item.version, writable: ctx.writable });
      }
      for (const [id, row] of rows) if (!next.has(id)) row.node.remove();
      rows = next;
      watermark = now;
      fingerprint = result.fingerprint;
      place();
      if (arrival && ui.autoplay(context()) && !document.querySelector('.pc-stage,.pc-panel:not([hidden])')) {
        void ui.play(arrival.command, arrival.arg, false, true);
      }
    } catch (e) {
      if (seq === sequence) {
        // A stale version or illegal turn should immediately fetch the current board.
        // A failed read clears the visible cache, including after access is revoked.
        if (op !== 'list' && scope === context()?.key) void refresh();
        else {
          for (const row of rows.values()) row.node.remove();
          rows.clear();
          watermark = 0;
          fingerprint = undefined;
        }
      }
      if (op !== 'list') throw e;
    } finally {
      if (seq === sequence && scope) timer = setTimeout(() => syncAndRefresh(), watermark ? 4000 : 30000);
    }
  }
  function syncAndRefresh() {
    const key = scope;
    sync(context());
    if (scope && key === scope) void refresh();
  }
  return { sync, post: (data) => refresh('post', data) };
}
