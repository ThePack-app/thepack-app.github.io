// Peer-to-peer call effects rendered on each participant's device.
const funCallEmoji = ['❤️', '😂', '👏', '🐺', '🎉', '💚', '⭐', '🙌'];
const funCallSounds = ['moon', 'silver', 'double', 'howl'];
const funCallTimers = new Set();
const funCallSpookyCooldown = 4000;
const funCallElement = id => document.getElementById(id);
let funCallLast = 0;
let funCallAllow = false;

function funCallReset() {
  funCallAllow = false;
  funCallLast = 0;
  for (const timer of funCallTimers) clearTimeout(timer);
  funCallTimers.clear();
  funCallElement('callEffects').hidden = true;
  funCallElement('callEffectOverlay').replaceChildren();
  funCallElement('callAllowSounds').checked = false;
  packSpookyClear(funCallElement('callSpookyOverlay'));
  funCallUpdate(null);
}

function funCallUpdate(c, disconnected = false) {
  const open = c?.funChannel?.readyState === 'open';
  funCallElement('callEffectStatus').textContent = open ? 'Connected. Send a reaction or sound.'
    : disconnected ? 'Effects disconnected.' : 'Waiting for both devices to connect.';
  funCallElement('callSpookyEffects').hidden = !c?.video;
  for (const button of funCallElement('callSpookyButtons').children) button.disabled = !open;
}

function funCallIncoming() {
  const scares = packSpookyEffects.filter(effect => effect.jumpScare);
  const effect = scares[Math.floor(Math.random() * scares.length)];
  packSpookyShow(funCallElement('callSpookyOverlay'), effect.id);
}

function funCallSendMessage(c, type, value) {
  if (c?.funChannel?.readyState !== 'open') return false;
  try {
    c.funChannel.send(JSON.stringify({type, value}));
    return true;
  } catch {
    return false;
  }
}

function funCallReceive(c, {data}) {
  if (call !== c || typeof data !== 'string' || data.length > 128) return;
  let message;
  try { message = JSON.parse(data); } catch { return; }
  const {type, value} = message ?? {};

  const now = performance.now();
  if (type === 'spooky') {
    if (c.video && packSpookyEffect(value) &&
        now - (c.funLastSpookyReceived ?? -Infinity) >= funCallSpookyCooldown) {
      c.funLastSpookyReceived = now;
      packSpookyShow(funCallElement('callSpookyOverlay'), value);
    }
    return;
  }

  if (now - (c.funLastReceived ?? -Infinity) < 700) return;
  if (type === 'emoji' && funCallEmoji.includes(value)) {
    c.funLastReceived = now;
    funCallFloat(value);
  } else if (type === 'sound' && funCallSounds.includes(value)) {
    c.funLastReceived = now;
    funCallFloat('🎵');
    if (funCallAllow) packPing(true, value);
  }
}

function funCallReady(c, channel) {
  if (call !== c || channel.label !== 'pack-fun-v1' || c.funChannel) {
    channel.close();
    return;
  }
  c.funChannel = channel;
  channel.onopen = () => {
    if (call === c) funCallUpdate(c);
  };
  channel.onclose = () => {
    if (call !== c) return;
    funCallUpdate(c, true);
    packSpookyClear(funCallElement('callSpookyOverlay'));
  };
  channel.onmessage = event => funCallReceive(c, event);
}

function funCallAttach(c, pc) {
  if (c.direction === 'out') {
    try { funCallReady(c, pc.createDataChannel('pack-fun-v1', {ordered: true})); } catch {}
  } else pc.ondatachannel = event => funCallReady(c, event.channel);
}

function funCallFloat(emoji) {
  const host = funCallElement('callEffectOverlay');
  if (host.childElementCount >= 8) host.firstChild.remove();
  const reaction = document.createElement('span');
  reaction.textContent = emoji;
  reaction.style.left = (15 + Math.random() * 70) + '%';
  host.append(reaction);
  const timer = setTimeout(() => {
    reaction.remove();
    funCallTimers.delete(timer);
  }, 1600);
  funCallTimers.add(timer);
}

function funCallSend(type, value) {
  const now = Date.now();
  if (now - funCallLast < 700) return;
  if (!funCallSendMessage(call, type, value)) {
    notice('Call effects are unavailable until both devices connect.');
    return;
  }
  funCallLast = now;
  if (type === 'emoji') funCallFloat(value);
  else {
    funCallFloat('🎵');
    if (funCallAllow) packPing(true, value);
  }
}

function funCallSendSpooky(value) {
  const c = call;
  if (!c?.video) return;
  const now = performance.now();
  if (now - (c.funLastSpookySent ?? -Infinity) < funCallSpookyCooldown) return;
  if (!funCallSendMessage(c, 'spooky', value)) return;
  c.funLastSpookySent = now;
  packSpookyShow(funCallElement('callSpookyOverlay'), value);
}

function funCallWire() {
  const $ = funCallElement;
  $('callEffectsOpen').onclick = () => {
    $('callEffects').hidden = !$('callEffects').hidden;
    funCallUpdate(call, call?.funChannel?.readyState === 'closed');
  };
  $('callAllowSounds').onchange = () => {
    funCallAllow = $('callAllowSounds').checked;
    if (funCallAllow) packUnlock();
  };
  for (const [type, values, row] of [
    ['emoji', funCallEmoji, $('callEmojis')],
    ['sound', funCallSounds, $('callSounds')]
  ]) {
    for (const value of values) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = value;
      button.onclick = () => funCallSend(type, value);
      row.append(button);
    }
  }
  for (const effect of packSpookyEffects) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = effect.name;
    button.onclick = () => funCallSendSpooky(effect.id);
    $('callSpookyButtons').append(button);
  }
  funCallUpdate(null);
}
