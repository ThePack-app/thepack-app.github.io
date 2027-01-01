/* NOVA RELIABILITY ENGINE
   Small, bounded network helpers shared by messaging and realtime recovery.
   No message contents or call media are sent to a third-party service. */
(function () {
  'use strict';

  const network = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
  let realtime = 'starting';
  const healthEvents = [];
  const errorCounts = Object.create(null);
  const MAX_HEALTH_EVENTS = 80;
  let lastHealthChange = Date.now();

  function recordHealth(type, detail) {
    const safeType = String(type || 'event').slice(0, 32);
    const safeDetail = String(detail || '').slice(0, 48);
    healthEvents.push({ at: Date.now(), type: safeType, detail: safeDetail });
    if (healthEvents.length > MAX_HEALTH_EVENTS) healthEvents.splice(0, healthEvents.length - MAX_HEALTH_EVENTS);
    lastHealthChange = Date.now();
  }

  function reportIssue(area, code) {
    const key = String(area || 'app').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'app';
    const issue = String(code || 'unknown').replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'unknown';
    const id = key + ':' + issue;
    errorCounts[id] = (errorCounts[id] || 0) + 1;
    recordHealth('issue', id);
    return { id, count: errorCounts[id] };
  }

  function recommendations() {
    const info = connectionInfo();
    const out = [];
    if (!info.online) out.push({ level: 'critical', title: 'Device is offline', action: 'Reconnect to Wi-Fi or mobile data. Your unsent text stays in the composer.' });
    if (info.tier === 'conserve') out.push({ level: 'info', title: 'Data saver active', action: 'Keep background media and large uploads paused until the connection improves.' });
    if (info.tier === 'limited') out.push({ level: 'info', title: 'Connection is limited', action: 'Prefer text and compressed media; avoid repeated call retries.' });
    if (realtime !== 'live' && info.online) out.push({ level: 'warning', title: 'Realtime is not confirmed', action: 'Nova will use the existing sync and reconnect path. Refresh only if syncing remains stuck.' });
    if (!out.length) out.push({ level: 'good', title: 'No action needed', action: 'Connection and realtime look healthy in this tab.' });
    return out;
  }

  function runSelfCheck() {
    const info = connectionInfo();
    const checks = [
      { name: 'Network', ok: info.online, detail: info.online ? 'Browser reports online' : 'Browser reports offline' },
      { name: 'Secure context', ok: window.isSecureContext === true, detail: window.isSecureContext ? 'Secure browser context' : 'Some device APIs may be unavailable' },
      { name: 'Realtime', ok: realtime === 'live', detail: realtime === 'live' ? 'Realtime subscription confirmed' : 'Realtime state: ' + realtime },
      { name: 'Service worker support', ok: 'serviceWorker' in navigator, detail: 'serviceWorker' in navigator ? 'Supported by this browser' : 'Not supported by this browser' }
    ];
    recordHealth('self-check', checks.filter(x => !x.ok).length ? 'attention-needed' : 'passed');
    return { at: Date.now(), state: checks.every(x => x.ok) ? 'healthy' : checks.some(x => !x.ok && x.name === 'Network') ? 'offline' : 'attention', checks, recommendations: recommendations() };
  }

  function healthSnapshot() {
    const counts = Object.keys(errorCounts).map(id => ({ id, count: errorCounts[id] })).sort((a, b) => b.count - a.count);
    return {
      state: !navigator.onLine ? 'offline' : realtime === 'live' ? 'healthy' : realtime === 'recovering' ? 'recovering' : 'degraded',
      connection: connectionInfo(),
      realtime,
      issueCounts: counts,
      recentEvents: healthEvents.slice(-20).map(event => ({ ...event })),
      recommendations: recommendations(),
      lastChange: lastHealthChange
    };
  }


  function connectionInfo() {
    const online = navigator.onLine !== false;
    const effectiveType = String(network?.effectiveType || 'unknown').toLowerCase();
    const downlink = Number(network?.downlink);
    const rtt = Number(network?.rtt);
    const saveData = network?.saveData === true;
    let tier = 'normal';
    if (!online) tier = 'offline';
    else if (saveData || ['slow-2g', '2g'].includes(effectiveType) || (Number.isFinite(downlink) && downlink > 0 && downlink < 0.8)) tier = 'conserve';
    else if (effectiveType === '3g' || (Number.isFinite(downlink) && downlink > 0 && downlink < 2) || (Number.isFinite(rtt) && rtt > 450)) tier = 'limited';
    return { online, effectiveType, downlink: Number.isFinite(downlink) ? downlink : null, rtt: Number.isFinite(rtt) ? rtt : null, saveData, tier };
  }

  function isTransient(error) {
    const status = Number(error?.status || error?.statusCode || error?.httpStatus);
    if ([408, 425, 429].includes(status) || status >= 500) return true;
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || error?.name === 'NetworkError') return true;
    if (error instanceof TypeError) return true;
    const code = String(error?.code || '').toUpperCase();
    if (['PGRST000', 'PGRST001', 'PGRST002', 'PT503', '57014'].includes(code)) return true;
    const message = String(error?.message || error || '');
    return /failed to fetch|network error|network request failed|connection (?:lost|closed|reset|interrupted)|timed? ?out|temporarily unavailable|websocket.*(?:closed|error)|load failed/i.test(message);
  }

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function retry(task, options) {
    if (typeof task !== 'function') throw new TypeError('Nova retry requires a request function.');
    const opts = options || {};
    const retries = Math.max(0, Math.min(4, Number.isInteger(opts.retries) ? opts.retries : 3));
    const baseDelay = Math.max(100, Math.min(1500, Number(opts.baseDelay) || 350));
    const maxDelay = Math.max(baseDelay, Math.min(5000, Number(opts.maxDelay) || 1800));
    for (let attempt = 0; ; attempt++) {
      if (navigator.onLine === false) throw new Error('You are offline. Your text remains in the composer; reconnect to send.');
      try {
        return await task(attempt + 1);
      } catch (error) {
        if (attempt >= retries || !isTransient(error)) { reportIssue('request', error?.name || error?.code || 'failed'); throw error; }
        reportIssue('request', 'transient-retry');
        const delay = Math.min(maxDelay, baseDelay * Math.pow(2, attempt));
        if (typeof opts.onRetry === 'function') {
          try { opts.onRetry(attempt + 1, error, delay); } catch (_) {}
        }
        await wait(delay);
      }
    }
  }

  function paintStatus() {
    const el = document.getElementById('status');
    if (!el || realtime === 'starting') return;
    const info = connectionInfo();
    if (!info.online) el.textContent = 'Nova · Offline · drafts stay on this device';
    else if (realtime === 'live') el.textContent = info.tier === 'normal' ? 'Nova · Live connection' : 'Nova · Live · conserving data';
    else if (realtime === 'recovering') el.textContent = 'Nova · Reconnecting · messages syncing';
    else el.textContent = 'Nova · Syncing messages';
  }

  function setRealtime(state) {
    const next = state === true || state === 'live' ? 'live' : state === 'recovering' ? 'recovering' : 'polling';
    if (next !== realtime) recordHealth('realtime', realtime + '->' + next);
    realtime = next;
    paintStatus();
  }

  function refreshStatus() {
    paintStatus();
  }

  // Capture only error categories, never exception messages, URLs, or user content.
  window.addEventListener('error', event => {
    const name = event?.error?.name || 'runtime-error';
    reportIssue('runtime', name);
    refreshStatus();
  });
  window.addEventListener('unhandledrejection', event => {
    const reason = event?.reason;
    const name = reason?.name || reason?.code || 'unhandled-rejection';
    reportIssue('async', name);
    refreshStatus();
  });
  window.addEventListener('online', () => { recordHealth('network', 'online'); refreshStatus(); });
  window.addEventListener('offline', () => { recordHealth('network', 'offline'); refreshStatus(); });
  if (network?.addEventListener) network.addEventListener('change', refreshStatus);
  else if (network?.addListener) network.addListener(refreshStatus);

  window.PackNova = Object.freeze({
    connectionInfo,
    isTransient,
    retry,
    setRealtime,
    refreshStatus,
    reportIssue,
    healthSnapshot,
    recommendations,
    runSelfCheck
  });
})();
