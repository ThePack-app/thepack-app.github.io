/* Register the notification worker without showing an installation or setup dialog. */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  if (!window.CONNECTHUB || !window.isSecureContext || !('serviceWorker' in navigator)) return;
  if (/PlayStation|\bPS[45]\b|Xbox|Smart-TV|SmartTV/i.test(ua)) return;
  try {
    navigator.serviceWorker.register('./notify-sw.js', {
      scope: './',
      updateViaCache: 'none'
    }).catch(function () {});
  } catch (error) {}
})();
