(function () {
  'use strict';
  const area = document.getElementById('personalMaintenance');
  const button = document.getElementById('personalLock');
  const dialog = document.getElementById('ngPrivacyDialog');
  const feedback = document.getElementById('personalLockStatus');
  let generation = 0;
  async function update() {
    const ticket = ++generation;
    area.hidden = true;
    feedback.textContent = '';
    if (!dialog.open || !user || !db) return;
    const id = user.id;
    try {
      const result = await db.rpc('pack_member_maintenance',{p_action:'status'});
      if (ticket === generation && user?.id === id && !result.error &&
          result.data?.scope === 'account' && result.data.allowed && !result.data.locked) {
        area.hidden = false;
      }
    } catch (_) { /* Access stays hidden on error. */ }
  }
  new MutationObserver(update).observe(dialog,{attributes:true,attributeFilter:['open']});
  button.onclick = async () => {
    if (area.hidden || !dialog.open || button.disabled ||
        !confirm('Lock only your account? You will need the site owner to unlock it.')) return;
    button.disabled = true;
    try {
      const result = await db.rpc('pack_member_maintenance',{p_action:'lock',p_confirmation:'LOCK PACK'});
      if (result.error || result.data?.scope !== 'account' || result.data.locked !== true) throw Error();
      area.hidden = true;
      try { await db.auth.signOut(); } finally { location.reload(); }
    } catch (_) {
      feedback.textContent = 'Could not verify the lock. Refresh to check your account.';
      button.disabled = false;
    }
  };
})();
