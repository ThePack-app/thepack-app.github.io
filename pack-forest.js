/* THE PACK — FOREST ambient layer.
   Adds a few decorative CSS particles only; no app state or network calls. */
(function () {
  'use strict';
  var root = document.documentElement;
  var site = root && root.getAttribute('data-harbor-site');
  if (!root || !document.body || ['app', 'ops', 'page'].indexOf(site) < 0) return;
  root.setAttribute('data-pack-forest', 'true');

  var motionQuery = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var lowPower = !!(motionQuery && motionQuery.matches) ||
    !!(connection && connection.saveData) ||
    /Opera Mini|KaiOS|NetFront|MRE\b/i.test(navigator.userAgent || '');

  if (lowPower) root.setAttribute('data-forest-motion', 'reduced');

  var layer = document.createElement('div');
  layer.className = 'packForestAtmosphere';
  layer.setAttribute('aria-hidden', 'true');

  var mists = [
    ['is-high', ''],
    ['is-mid', ''],
    ['is-low', '']
  ];
  mists.forEach(function (entry) {
    var mist = document.createElement('span');
    mist.className = 'packForestMist ' + entry[0];
    layer.appendChild(mist);
  });

  if (!lowPower) {
    var fireflies = [
      [8, 24, 8.5, -2.1], [22, 48, 11, -7.5], [37, 18, 9.5, -4.3],
      [58, 59, 12, -9], [73, 31, 10.5, -5.2], [89, 53, 13, -11],
      [15, 78, 11.5, -6.1], [48, 82, 9, -3.7], [81, 84, 12.5, -8.4]
    ];
    fireflies.forEach(function (item) {
      var dot = document.createElement('i');
      dot.className = 'packForestFirefly';
      dot.style.setProperty('--forest-x', item[0] + '%');
      dot.style.setProperty('--forest-y', item[1] + '%');
      dot.style.setProperty('--forest-duration', item[2] + 's');
      dot.style.setProperty('--forest-delay', item[3] + 's');
      layer.appendChild(dot);
    });

    var leaves = [[13, 20, 22, -4], [48, 7, 25, -13], [76, 15, 20, -9]];
    leaves.forEach(function (item) {
      var leaf = document.createElement('i');
      leaf.className = 'packForestLeaf';
      leaf.style.setProperty('--forest-x', item[0] + '%');
      leaf.style.setProperty('--forest-duration', item[2] + 's');
      leaf.style.setProperty('--forest-delay', item[3] + 's');
      layer.appendChild(leaf);
    });
  }
  document.body.insertBefore(layer, document.body.firstChild);

  if (motionQuery && typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', function (event) {
      if (event.matches) {
        root.setAttribute('data-forest-motion', 'reduced');
        layer.querySelectorAll('.packForestFirefly, .packForestLeaf, .packForestMist').forEach(function (node) {
          node.style.animation = 'none';
        });
      } else if (!(connection && connection.saveData)) {
        root.removeAttribute('data-forest-motion');
        layer.querySelectorAll('.packForestFirefly, .packForestLeaf, .packForestMist').forEach(function (node) {
          node.style.removeProperty('animation');
        });
      }
    });
  }
  // Direct entry to the notification center from desktop and phone navigation.
  function openNotificationCenter() {
    try { window.location.href = new URL('notifications.html', window.location.href).href; }
    catch (_) { window.location.href = 'notifications.html'; }
  }
  var desktopAlerts = document.getElementById('packForestAlertsBtn');
  if (desktopAlerts) desktopAlerts.addEventListener('click', openNotificationCenter);
  // Reuse the configurable Notifications destination in the existing mobile nav;
  // do not add a duplicate tab or change the user's navigation order.
  var mobileNav = document.querySelector('.packMobileNav');
  if (mobileNav) mobileNav.addEventListener('click', function (event) {
    var button = event.target && event.target.closest ? event.target.closest('button') : null;
    if (button && button.dataset && button.dataset.genesisDestination === 'notifications') {
      event.preventDefault();
      openNotificationCenter();
    }
  });

})();