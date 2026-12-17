/* The RPC checks the live administrator session on every page. */
(function () {
  'use strict';
  const el = id => document.getElementById(id);
  const box = el('maintenanceHistory'), list = el('historyEvents');
  const more = el('historyMore'), status = el('historyStatus');
  const photos = new Set();
  let version = 0, cursor = null;
  function clear() {
    ++version;
    box.hidden = more.hidden = true;
    list.replaceChildren();
    photos.forEach(url => URL.revokeObjectURL(url));
    photos.clear();
    cursor = null;
    status.textContent = '';
  }
  function text(parent, tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  }
  async function avatar(entry, container, revision) {
    if (!entry.avatar_path || !entry.actor || !entry.avatar_path.startsWith(entry.actor + '/')) return;
    try {
      const {data, error} = await db.storage.from('pack-avatars').download(entry.avatar_path);
      if (error || revision !== version || !data || !/^image\/(jpeg|png|webp|gif)$/.test(data.type)) return;
      const img = document.createElement('img');
      img.alt = '';
      img.src = URL.createObjectURL(data);
      photos.add(img.src);
      container.replaceChildren(img);
    } catch (_) { /* Initials remain if access is denied or a photo was removed. */ }
  }
  function render(entry, revision) {
    const row = document.createElement('li');
    const name = entry.display_name || entry.username || 'Unknown account';
    const badge = text(row, 'span', name.slice(0,1).toUpperCase());
    avatar(entry,badge,revision);
    const detail = document.createElement('div');
    text(detail, 'small', entry.account_id ? 'Account only' : 'Site-wide');
    text(detail, 'strong', name + (entry.username ? ' (@' + entry.username + ')' : ''));
    text(detail, 'small', entry.actor || 'Identity unavailable for pre-existing lock');
    const stamp = time => new Date(time).toLocaleString();
    const n = Number(entry.seconds);
    const duration = Math.floor(n/3600)+'h '+Math.floor((n%3600)/60)+'m '+n%60+'s';
    text(detail, 'p', stamp(entry.locked_at) + ' · ' + duration + (entry.reopened_at ? '' : ' so far'));
    if (entry.reason) text(detail, 'p', entry.reason);
    if (entry.reopened_at) {
      text(detail, 'p', 'Reopened ' + stamp(entry.reopened_at) + ' by ' +
        (entry.admin_name || entry.admin_username) + ' (@' + entry.admin_username + ')');
      text(detail, 'small', entry.reopened_by);
    } else text(detail, 'strong', 'Locked');
    if (entry.baseline) text(detail, 'small', entry.account_id ?
      'Moved from site-wide maintenance to this account only' : 'Lock already active when history began');
    if (entry.account_id && !entry.reopened_at) {
      const unlock = text(detail, 'button', 'Unlock account');
      unlock.type = 'button';
      unlock.onclick = async () => {
        if (revision !== version || !confirm('Unlock only ' + name + ' (@' + entry.username + ')?')) return;
        unlock.disabled = true;
        try {
          const result = await db.rpc('pack_maintenance_release', {
            p_event:entry.id, p_confirmation:'UNLOCK ACCOUNT'
          });
          if (revision !== version) return;
          if (result.error || result.data !== true) throw Error();
          await load();
        } catch (_) {
          if (revision === version) {
            status.textContent = 'Unlock could not be verified. Refresh the history to check.';
            unlock.disabled = false;
          }
        }
      };
    }
    row.append(detail);
    list.append(row);
  }
  async function load(older = false) {
    if (!older) clear();
    const revision = version;
    more.hidden = true;
    try {
      const {data,error} = await db.rpc('pack_maintenance_history',{p_before:cursor});
      if (revision !== version) return;
      if (error || !Array.isArray(data?.events)) { clear(); return; }
      box.hidden = false;
      status.textContent = (data.locked ? 'Site locked' : 'Site open') + ' · Account locks: ' + (data.account_locks || 0) +
        (!older && !data.events.length ? ' · No recorded maintenance events' : '');
      for (const entry of data.events) {
        render(entry, revision);
        cursor = entry.id;
      }
      more.hidden = data.events.length < 25;
    } catch (_) { if (revision === version) clear(); }
  }
  more.onclick = () => load(true);
  el('historyRefresh').onclick = () => load();
  el('auroraRefresh').addEventListener('click', () => load());
  document.addEventListener('pack-maintenance-change', () => load());
  document.addEventListener('visibilitychange', () => document.hidden ? clear() : load());
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',event => { if (event.persisted) load(); });
  db.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') clear();
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      clear();
      setTimeout(() => load(), 0);
    }
  });
  load();
})();
