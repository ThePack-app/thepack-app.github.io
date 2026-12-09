(function () {
  var box = document.getElementById('auroraMaintenance');
  var btn = document.getElementById('auroraMaintenanceLogin');
  var msg = document.getElementById('auroraMaintenanceStatus');
  var admitted = false, publicOpen = false, login = false, busy = false;

  function paint() {
    box.hidden = admitted || publicOpen || login;
  }

  function deny(text) {
    admitted = false;
    publicOpen = false;
    login = false;
    msg.textContent = text || 'Member access is temporarily paused. Only the administrator can sign in.';
    paint();
  }

  window.packAuroraAdmit = function () { admitted = true; paint(); };
  window.packAuroraDeny = deny;
  window.packAuroraReset = function () {
    admitted = false;
    login = false;
    paint();
    check();
  };
  btn.onclick = function () {
    login = true;
    paint();
    if (typeof packBootHide === 'function') packBootHide();
    var target = document.getElementById('email') || document.getElementById('username');
    if (target) target.focus();
  };

  function check() {
    if (busy || !window.CONNECTHUB || (document.documentElement.hasAttribute('data-flip') && document.hidden)) return;
    busy = true;
    var request = new XMLHttpRequest();

    function unavailable() {
      busy = false;
      publicOpen = false;
      if (!admitted && !login) deny('Checking the maintenance status. Administrator sign-in remains available.');
    }

    request.onload = function () {
      if (request.status < 200 || request.status >= 300) return unavailable();
      var result;
      try {
        result = JSON.parse(request.responseText);
      } catch (e) {
        return unavailable();
      }
      busy = false;
      publicOpen = !!(result && result.locked === false);
      if (publicOpen) paint();
      else if (!admitted && !login) deny();
    };
    request.onerror = request.ontimeout = request.onabort = unavailable;
    try {
      request.open('POST', CONNECTHUB.url + '/rest/v1/rpc/pack_aurora_status', true);
      request.timeout = 20000;
      request.setRequestHeader('apikey', CONNECTHUB.key);
      request.setRequestHeader('Content-Type', 'application/json');
      request.send('{}');
    } catch (e) {
      unavailable();
    }
  }

  check();
  if (!document.documentElement.hasAttribute('data-flip')) setInterval(check, 15000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !document.documentElement.hasAttribute('data-flip')) check();
  });
})();
