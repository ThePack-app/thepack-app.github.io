// Notification shortcuts resolve the original event through RLS before opening a conversation.
const packUUID = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const packDirectNotificationKinds = ['message', 'call', 'missed'];
let packRouteGeneration = 0;

// Notification replies use the existing signed-in composer. The compact
// view removes navigation and extra tools, while keeping the full Pack one tap away.
function packQuickReplyMode(enabled, group = false) {
  const header = document.querySelector(group ? '#groupChat > header' : '#chat > header');
  const id = group ? 'packQuickReplyGroupExit' : 'packQuickReplyExit';
  if (!enabled) {
    document.body.classList.remove('packQuickReplyMode', 'packQuickReplyGroupMode');
    document.getElementById('packQuickReplyExit')?.remove();
    document.getElementById('packQuickReplyGroupExit')?.remove();
    return;
  }
  document.body.classList.add('packQuickReplyMode');
  document.body.classList.toggle('packQuickReplyGroupMode', group);
  if (header && !document.getElementById(id)) {
    const button = document.createElement('button');
    button.id = id;
    button.type = 'button';
    button.textContent = 'Full Pack';
    button.setAttribute('aria-label', 'Return to the full Pack');
    button.addEventListener('click', () => packQuickReplyMode(false));
    header.append(button);
  }
}

function packRouteParams() {
  const params = new URLSearchParams(location.search);
  return {kind: params.get('notification'), id: params.get('source'), action: params.get('action') || 'open'};
}

function packRouteClean() {
  const url = new URL(location.href);
  for (const key of ['notification', 'source', 'action']) url.searchParams.delete(key);
  history.replaceState(history.state, '', url.href);
}

async function packRouteDirect() {
  if (!user) return;
  const route = packRouteParams();
  if (!packUUID(route.id) || !packDirectNotificationKinds.includes(route.kind)) return;
  const owner = user;
  const session = typeof hubGeneration === 'number' ? hubGeneration : null;
  const request = ++packRouteGeneration;
  const current = () => request === packRouteGeneration && user === owner && (session === null || hubGeneration === session);
  packRouteClean();

  try {
    let other;
    if (route.kind === 'message') {
      const result = await db.from('ch_messages').select('id,sender,recipient,removed,expires_at').eq('id', route.id).maybeSingle();
      if (!current()) return;
      const message = check(result);
      const expired = message?.expires_at && Date.parse(message.expires_at) <= Date.now();
      if (!message || message.removed || expired || message.recipient !== owner.id) throw Error('Message no longer available');
      other = message.sender;
    } else {
      const result = await db.from('ch_calls').select('id,caller,recipient').eq('id', route.id).maybeSingle();
      if (!current()) return;
      const found = check(result);
      if (!found || found.recipient !== owner.id) throw Error('Call no longer available');
      other = found.caller;
    }

    await loadContacts();
    if (!current()) return;
    const contact = contacts.find(candidate => candidate.id === other);
    if (!contact) throw Error('Contact unavailable');
    if (call) {
      if (route.kind === 'call' && call.id === route.id) packCallMinimize(false);
      else notice('You have a call in progress.');
      return;
    }
    if (route.kind === 'call') {
      await findIncoming();
      if (!current()) return;
      if (call?.id === route.id) {
        packCallMinimize(false);
        return;
      }
    }

    await selectPeer(contact);
    if (!current() || peer?.id !== other) return;
    const dialog = $('notificationActionDialog');
    // A normal tap on a direct-message notification should go straight to
    // the focused composer too. Voice and Video actions keep their call dialog.
    if (route.kind === 'message' && ['open', 'reply'].includes(route.action)) {
      if (dialog.open) dialog.close();
      packQuickReplyMode(true);
      $('message').focus();
      return;
    }
    $('notificationActionName').textContent = contact.display_name;
    $('notificationReply').onclick = () => {
      dialog.close();
      if (current() && peer?.id === other) $('message').focus();
    };
    for (const [id, video] of [['notificationVoice', false], ['notificationVideo', true]]) {
      $(id).onclick = () => {
        dialog.close();
        if (current() && peer?.id === other && !call) safe(() => dial(video))();
      };
    }
    $('notificationActionText').textContent = route.action === 'voice' || route.action === 'video'
      ? 'Confirm your ' + route.action + ' call using the button below.'
      : 'Reply or call this contact.';
    if (!dialog.open) dialog.showModal();
  } catch (error) {
    if (current()) notice(error.message || String(error));
  }
}

async function packRouteGroup() {
  const route = packRouteParams();
  if (!me || route.kind !== 'group' || !packUUID(route.id)) return;
  const owner = me;
  const request = ++packRouteGeneration;
  const current = () => request === packRouteGeneration && me === owner;
  packRouteClean();
  try {
    const result = await db.from('ch_group_messages').select('group_id,removed').eq('id', route.id).maybeSingle();
    if (!current()) return;
    const message = check(result);
    if (!message || message.removed || !groups.some(group => group.id === message.group_id)) throw Error('Group message no longer available');
    await openGroup(message.group_id);
    if (current() && selected?.id === message.group_id && ['open', 'reply'].includes(route.action)) {
      packQuickReplyMode(true, true);
      $('groupText').focus();
    }
  } catch (error) {
    if (current()) notice(error.message || String(error));
  }
}

navigator.serviceWorker?.addEventListener?.('message', event => {
  const payload = event.data;
  if (payload?.type !== 'pack-notification-route' || !packUUID(payload.source)) return;
  const group = payload.kind === 'group';
  if (!group && !packDirectNotificationKinds.includes(payload.kind)) return;
  const url = new URL(location.href);
  url.searchParams.set('notification', payload.kind);
  url.searchParams.set('source', payload.source);
  url.searchParams.set('action', ['reply', 'voice', 'video'].includes(payload.action) ? payload.action : 'open');
  history.replaceState(history.state, '', url.href);
  if (group && typeof me !== 'undefined' && me) packRouteGroup();
  else if (!group && typeof user !== 'undefined' && user) packRouteDirect();
});
