(function () {
  'use strict';
  var box = document.getElementById('auroraMaintenance');
  if (!box) return;

  var locked = null;
  var admitted = false;
  var busy = false;
  var verification = 0;
  // This exposes the normal sign-in form, not the app. The existing authenticated
  // pack_aurora_status check and database permissions still decide who may enter.
  var adminEntry = /(?:^|[?&])maintenance-admin=1(?:&|$)/.test(window.location.search);

  function paint() {
    box.hidden = locked !== true || admitted || adminEntry;
  }

  window.packAuroraAdmit = function () { admitted = true; paint(); };
  window.packAuroraDeny = function () {
    verification += 1;
    locked = true;
    admitted = false;
    // An authenticated denial always returns this tab to the public gate.
    adminEntry = false;
    paint();
  };
  window.packAuroraReset = function () { admitted = false; paint(); check(); };

  function check() {
    if (busy || !window.CONNECTHUB || (document.documentElement.hasAttribute('data-flip') && document.hidden)) return;
    busy = true;
    var request = new XMLHttpRequest();
    var ticket = verification;
    function unavailable() {
      busy = false;
      // A transport error is not a positive lock or unlock. Keep the last
      // confirmed state; an unknown state never displays a maintenance screen.
    }
    request.onload = function () {
      if (request.status < 200 || request.status >= 300) return unavailable();
      var result;
      try { result = JSON.parse(request.responseText); } catch (e) { return unavailable(); }
      busy = false;
      if (ticket !== verification || !result || typeof result.locked !== 'boolean') return;
      locked = result.locked;
      paint();
    };
    request.onerror = request.ontimeout = request.onabort = unavailable;
    try {
      request.open('POST', window.CONNECTHUB.url + '/rest/v1/rpc/pack_aurora_status', true);
      request.timeout = 12000;
      request.setRequestHeader('apikey', window.CONNECTHUB.key);
      request.setRequestHeader('Content-Type', 'application/json');
      request.send('{}');
    } catch (e) { unavailable(); }
  }
  paint();
  check();
  if (!document.documentElement.hasAttribute('data-flip')) setInterval(check, 15000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();
