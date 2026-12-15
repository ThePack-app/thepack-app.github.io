// Classic script beside app.js / groups.js. Only the active workspace supplies a context.
(() => {
  'use strict';
  const group = !!$('groupText'),
    input = $(group ? 'groupText' : 'message'),
    box = $(group ? 'groupMessages' : 'messages');
  const chat = $(group ? 'groupChat' : 'chat'),
    search = $(group ? 'messageSearch' : 'chatSearch');
  const shared = window.CONNECTHUB?.packCommands === true;
  const send = group ? $('groupSendBtn') : $('messageForm').querySelector('button[type=submit]');
  const context = () => {
    const owner = group ? me?.id : user?.id,
      dest = group ? selected?.id : peer?.id;
    if (!owner || !dest || chat.hidden || input.closest('[hidden]')) return null;
    if (group ? !membership.has(dest) : !contacts.some((p) => p.id === dest)) return null;
    const belmont = group && window.PackBelmontNative?.room === dest;
    return {
      owner,
      dest,
      group,
      belmont,
      shared,
      key: [owner, group ? 'group' : 'dm', dest, belmont ? 'club' : 'chat'].join('/'),
      muted: group && membership.get(dest).muted,
      writable: !input.disabled && !(group && selected.announcement_only && !owns()),
      disappearing: () => !group && !!$('packTTL')?.value,
      history: !!search.value || (!group && !!messageHistory.before),
      label: (id) => (id === owner ? 'You' : group ? name(id) : nameFor(id)),
      messages: () => (group ? rows : [...messages.values()]),
      reply: () => (group ? reply : extraReply),
      rpc: (args) => db.rpc('pack_commands', args),
      notice,
    };
  };
  let controller, loading;
  const url = new URL('controller.mjs?v=2', document.currentScript.src);
  function load() {
    return (loading ??= import(url.href)
      .then((mod) => {
        controller = mod.mount({ input, box, send, context });
        return controller;
      })
      .catch(() => {
        loading = null;
        notice('Commands could not load. Your draft is still here.');
      }));
  }
  window.PackCommands = {
    async submit() {
      const key = context()?.key,
        draft = input.value;
      const active = await load();
      if (active && key && key === context()?.key && draft === input.value) await active.submit();
    },
  };
  input.addEventListener('input', () => {
    if (controller) controller.inputChanged();
    else if (/^\s*\/(?!\/|bot(?:\s|$))/i.test(input.value)) void load().then((c) => c?.inputChanged());
  });
  input.addEventListener('keydown', (e) => controller?.keydown(e), true);
  const sync = () => {
    if (controller) controller.sync();
    else if (shared && context()) void load();
  };
  const observer = new MutationObserver(sync);
  observer.observe(box, { childList: true });
  for (const node of [chat, input, $('team-chat'), $('clubRoom'), $('groupApp'), $('app')]) {
    if (node) observer.observe(node, { attributes: true, attributeFilter: ['hidden', 'disabled'] });
  }
  search.addEventListener('input', sync);
  sync();
})();
