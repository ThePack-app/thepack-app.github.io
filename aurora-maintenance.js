(function () {
  'use strict';
  var box = document.getElementById('auroraMaintenance');
  if (!box) return;

  var locked = null;
  var admitted = false;
  var busy = false;
  var verification = 0;
  var countdown = document.getElementById('auroraMaintenanceCountdown');
  var clock = document.getElementById('auroraMaintenanceClock');
  var starts = Date.UTC(2026, 11, 10, 15, 0);
  var opens = Date.UTC(2026, 11, 10, 15, 45);
  var confirmedWindow = false, countdownTimer = null, checkedAtZero = false;
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function updateClock() {
    if(countdownTimer !== null) clearTimeout(countdownTimer);
    countdownTimer = null;
    if(!countdown || !clock) return;
    var now = Date.now();
    countdown.hidden = box.hidden || !confirmedWindow || now < starts || now > opens + 600000;
    if(countdown.hidden) return;
    var seconds = Math.ceil((opens - now) / 1000);
    if(seconds <= 0) {
      clock.textContent = 'Waiting for reopening confirmation…';
      if(!document.hidden) {
        if(!checkedAtZero) {
          checkedAtZero = true;
          setTimeout(check, 0);
        } else if(document.documentElement.hasAttribute('data-flip')) {
          // Flip normally does not poll. Check only during this bounded
          // scheduled reopening, in case the database opens after zero.
          countdownTimer = setTimeout(check, 15000);
        }
      }
      return;
    }
    clock.textContent = two(Math.floor(seconds / 60)) + ':' + two(seconds % 60);
    if(!document.hidden)countdownTimer = setTimeout(updateClock, 1000);
  }
  // This exposes the normal sign-in form, not the app. The existing authenticated
  // pack_aurora_status check and database permissions still decide who may enter.
  var adminEntry = /(?:^|[?&])maintenance-admin=1(?:&|$)/.test(window.location.search);

  function paint() {
    box.hidden = locked !== true || admitted || adminEntry;
    updateClock();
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
      if(confirmedWindow && checkedAtZero && !document.hidden && document.documentElement.hasAttribute('data-flip')) updateClock();
    }
    request.onload = function () {
      if (request.status < 200 || request.status >= 300) return unavailable();
      var result;
      try { result = JSON.parse(request.responseText); } catch (e) { return unavailable(); }
      busy = false;
      if (ticket !== verification || !result || typeof result.locked !== 'boolean') return;
      locked = result.locked;
      var changed = Date.parse(typeof result.changed_at === 'string' ? result.changed_at : '');
      confirmedWindow = locked && changed >= starts && changed < opens;
      if(!confirmedWindow)checkedAtZero = false;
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
  document.addEventListener('visibilitychange', function () { updateClock(); if (!document.hidden) check(); });
})();
