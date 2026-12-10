/* Account-scoped, generic tab signal. No notification text, contact names, or IDs are stored. */
(function () {
  'use strict';
  const icon = document.getElementById('packTabIcon');
  if (!icon) return;
  const clean = new URL(icon.getAttribute('href'), location.href).href;
  const alertIcon = new URL('same-room-mark-alert-32.png?v=harbor1', location.href).href;
  const worker = new URL('notify-sw.js', location.href).href;
  const supported = new Set(['message', 'group', 'call', 'missed']);
  const validId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  let active = null, unread = 0, transient = new Set(), pending = new Set();
  function paint() {
    const next = active && (unread > 0 || transient.size) ? alertIcon : clean;
    if (icon.href !== next) icon.href = next;
  }
  function clear() {
    active = null;
    unread = 0;
    transient = new Set();
    pending = new Set();
    paint();
  }
  function clearTabAlerts() {
    transient.clear();
    paint();
  }
  window.PackTabBadge = {
    start(account) { clear(); if (account && typeof account.verify === 'function') active = account; },
    stop: clear,
    clearTabAlerts,
    setUnread(accountId, count) {
      if (!active || active.uid !== accountId) return;
      unread = Number.isFinite(count) && count > 0 ? count : 0;
      transient.delete('message'); // Canonical unread state has replaced the short-lived worker signal.
      paint();
    }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) clearTabAlerts(); });
  try { navigator.serviceWorker?.addEventListener('message', async event => {
    if (!active || window.packPhoneLabPreview || event.source?.scriptURL !== worker) return;
    const {type,kind,source} = event.data || {};
    if (type !== 'pack-push-delivered' || !supported.has(kind) || !validId(source)) return;
    const account = active, inflight = pending, stamp = kind + ':' + source;
    if (inflight.size >= 6 || inflight.has(stamp)) return;
    inflight.add(stamp);
    try {
      // The worker is scoped to the app, not to a specific signed-in account.
      // Only a successful authorized lookup may paint the active account's tab.
      if (!await account.verify(kind, source) || active !== account) return;
      transient.add(kind);
      paint();
      if (kind === 'message' && typeof account.syncDirect === 'function') await account.syncDirect();
    } catch {} finally { inflight.delete(stamp); }
  }); } catch {}
})();
