(function () {
  'use strict';
  const area = document.getElementById('personalMaintenance');
  const button = document.getElementById('personalLock');
  const dialog = document.getElementById('ngPrivacyDialog');
  const feedback = document.getElementById('personalLockStatus');
  if (!area || !button || !dialog || !feedback) return;

  let generation = 0, actor = null, pending = null, busy = false;
  const currentUser = () => typeof user !== 'undefined' ? user?.id : null;
  function conceal() {
    actor = null;
    area.hidden = true;
    button.disabled = true;
  }
  async function update() {
    const id = currentUser();
    if (!dialog.open || !id || typeof db === 'undefined' || !db) {
      generation++;
      pending = null;
      conceal();
      return;
    }
    if (busy || document.hidden || pending?.id === id) return;
    if (actor !== id) conceal();
    const request = { id, ticket: ++generation };
    pending = request;
    const isCurrent = () => generation === request.ticket && dialog.open && currentUser() === id && !busy;
    try {
      const result = await db.rpc('pack_member_maintenance', { p_action: 'status' });
      if (!isCurrent()) return;
      if (result.error || result.data?.scope !== 'account' ||
          result.data.allowed !== true || result.data.locked !== false) {
        conceal();
        return;
      }
      actor = id;
      area.hidden = false;
      button.disabled = false;
    } catch (_) {
      if (isCurrent()) conceal();
    } finally {
      if (pending === request) pending = null;
    }
  }
  conceal();
  new MutationObserver(() => {
    feedback.textContent = '';
    update();
  }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('focus', update);
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', update);
  // The owner's unlock happens in another session. Retry only while this
  // settings dialog is open and visible; permission is always server-confirmed.
  setInterval(() => { if (dialog.open && !document.hidden) update(); }, 10000);
  if (dialog.open) update();

  button.onclick = async () => {
    const id = currentUser();
    if (busy || area.hidden || !dialog.open || button.disabled || !id || id !== actor ||
        !confirm('Lock only your account? You will need the site owner to unlock it.')) return;
    generation++;
    pending = null;
    busy = true;
    button.disabled = true;
    feedback.textContent = '';
    let leaving = false;
    try {
      const result = await db.rpc('pack_member_maintenance', { p_action: 'lock', p_confirmation: 'LOCK PACK' });
      if (result.error || result.data?.scope !== 'account' || result.data.locked !== true) throw Error();
      if (currentUser() !== id) return;
      leaving = true;
      conceal();
      try { await db.auth.signOut(); } catch (_) { /* Reload still checks the server lock. */ }
      location.reload();
    } catch (_) {
      if (currentUser() === id && dialog.open) {
        feedback.textContent = 'Could not verify the lock. The Pack will check your account again.';
      }
    } finally {
      if (!leaving) {
        busy = false;
        update();
      }
    }
  };
})();
