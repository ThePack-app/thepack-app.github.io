(() => {
  'use strict';
  const themes = {glitch:'Glitch Break',aurora:'Aurora',spotlight:'Spotlight'};
  const $ = (id) => document.getElementById(id);
  const el = (tag, content, attrs = {}) => {
    const node = document.createElement(tag);
    node.textContent = content;
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  };
  const button = (label, id) => el('button',label,{id,type:'button'});
  const available = () => !document.hidden && !options?.busy?.();
  let options, timer, pending, observer, skipped = new Set(), current, version = 0;
  let enabled = false, owner = false, notices = [], changing = false, ui;
  function build() {
    if (ui) return;
    const access = button('Live Events','packLiveEvents');
    access.hidden = true;
    $('changePassword').after(access);
    const settings = el('dialog','',{class:'pack-live-dialog','aria-labelledby':'packLiveTitle'});
    settings.innerHTML = '<h2 id="packLiveTitle">Live Events</h2><p>Play themed messages from the Pack owner. Events stay inside The Pack and never play on their own.</p><label class="pack-live-check"><input id="packLiveEnabled" type="checkbox"> Receive Live Event invitations</label><form id="packLiveForm" hidden><fieldset><legend>Choose up to five contacts</legend><div id="packLiveTargets"></div></fieldset><label for="packLiveTheme">Theme</label><select id="packLiveTheme"></select><label for="packLiveMessage">Your message</label><textarea id="packLiveMessage" maxlength="240" rows="3" required placeholder="Type what appears on their screen"></textarea><p class="pack-live-small">Only selected contacts who opted in can receive this. Invitations expire in 15 minutes.</p><div class="pack-live-actions"><button type="button" id="packLivePreview">Preview on my screen</button><button type="submit" id="packLiveSend">Send event</button></div></form><p id="packLiveStatus" role="status"></p><button type="button" id="packLiveDone">Done</button>';
    const toast = el('aside','',{class:'pack-live-toast','aria-labelledby':'packLiveToastTitle'});
    toast.hidden = true;
    toast.innerHTML = '<div id="packLiveToastTitle" role="status"></div><div class="pack-live-actions"><button type="button" id="packLivePlay">Play reveal</button><button type="button" id="packLiveDismiss">Dismiss</button></div>';
    const reveal = el('dialog','',{class:'pack-live-reveal','aria-labelledby':'packLiveRevealTitle'});
    reveal.innerHTML = '<div class="pack-live-glass" aria-hidden="true"><svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice"><path d="M290 173L194 0M290 173L342 0M290 173L600 66M290 173L600 280M290 173L431 400M290 173L152 400M290 173L0 324M290 173L0 73M211 32L90 76L0 145M365 136L443 169L570 134M334 257L476 265L512 400M183 227L112 208L105 110M249 241L299 321L270 400M145 123L110 12M514 96L544 2"/></svg></div><button type="button" id="packLiveRevealClose" aria-label="Close reveal">Close</button><div class="pack-live-card"><small id="packLiveBy"></small><h2 id="packLiveRevealTitle"></h2><p id="packLiveRevealText"></p></div>';
    document.body.append(settings,toast,reveal);
    for (const [id,label] of Object.entries(themes)) $('packLiveTheme').append(el('option',label,{value:id}));
    ui = {access,settings,toast,reveal};
    access.addEventListener('click',open);
    $('packLiveDone').addEventListener('click',() => settings.close());
    $('packLiveRevealClose').addEventListener('click',() => reveal.close());
    $('packLiveForm').addEventListener('submit',send);
    $('packLivePreview').addEventListener('click',() => {
      showReveal({theme:$('packLiveTheme').value,message:$('packLiveMessage').value.trim() || 'Your message goes here.',sender_name:'Only you can see this'},true);
    });
    $('packLiveEnabled').addEventListener('change',preference);
    $('packLivePlay').addEventListener('click',() => consume(true));
    $('packLiveDismiss').addEventListener('click',() => consume(false));
    reveal.addEventListener('close',() => { $('packLiveRevealText').textContent = ''; paint(); });
  }
  function say(msg) { $('packLiveStatus').textContent = msg; }
  async function rpc(action,rest = {}) {
    const result = await options.client.rpc('pack_live_event',{p_action:action,...rest});
    if(result.error) throw result.error;
    return result.data;
  }
  function open() {
    if(!options || !ui.access || ui.access.hidden || ui.settings.open) return;
    const list = $('packLiveTargets');
    list.replaceChildren();
    if(owner) {
      for(const entry of options.contacts()) {
        const line = el('label','',{class:'pack-live-check'});
        line.append(el('input','',{type:'checkbox',name:'pack-live-target',value:entry.id}),el('span',entry.name));
        list.append(line);
      }
      if(!list.children.length) list.textContent = 'No contacts yet.';
    }
    $('packLiveEnabled').checked = enabled;
    say('');
    ui.settings.showModal();
  }
  function showReveal(event,preview) {
    if(ui.reveal.open || !Object.prototype.hasOwnProperty.call(themes,event.theme)) return false;
    ui.reveal.dataset.theme = event.theme;
    $('packLiveBy').textContent = preview ? 'PREVIEW • Only you can see this' : 'PACK LIVE EVENT • From '+event.sender_name;
    $('packLiveRevealTitle').textContent = themes[event.theme];
    $('packLiveRevealText').textContent = event.message;
    ui.reveal.showModal();
    $('packLiveRevealClose').focus();
    return true;
  }
  async function preference() {
    const own = options;
    const input = $('packLiveEnabled');
    input.disabled = true;
    changing = true;
    ++version;
    const wanted = input.checked;
    notices = [];
    if (!wanted && ui.reveal.open) ui.reveal.close();
    paint();
    try {
      const result = await rpc('preference',{p_enabled:wanted});
      if(options !== own) return;
      enabled = result?.enabled === true;
      say(enabled ? 'Live Event invitations are on.' : 'Live Event invitations are off.');
    } catch {
      if(options === own) say('Could not save that setting. Try again.');
    } finally {
      if(options === own) {
        changing = false;
        input.disabled = false;
        input.checked = enabled;
        tick();
      }
    }
  }
  async function send(e) {
    e.preventDefault();
    if(!owner || !options || $('packLiveSend').disabled) return;
    const own = options;
    const targets = Array.from($('packLiveTargets').querySelectorAll('input:checked'),input => input.value);
    const message = $('packLiveMessage').value.trim();
    if(!targets.length || targets.length>5 || !message) { say('Choose 1–5 contacts and write a message.'); return; }
    $('packLiveSend').disabled = true;
    say('Sending…');
    try {
      const result = await rpc('send',{p_targets:targets,p_theme:$('packLiveTheme').value,p_message:message});
      if(options !== own) return;
      say('Sent '+result.sent+' of '+targets.length+' invitations.');
      $('packLiveMessage').value = '';
    } catch(error) {
      if(options === own) {
        const msg = error?.message || '';
        say(/^(Wait 60 seconds|No selected contact)/.test(msg) ? msg : 'Could not send this event. Try again.');
      }
    } finally { if(options === own) $('packLiveSend').disabled = false; }
  }
  function paint() {
    if(!ui) return;
    if(options?.busy?.()) {
      if(ui.reveal.open) ui.reveal.close();
      if(ui.settings.open) ui.settings.close();
    }
    current = available() && enabled && !changing && !ui.reveal.open &&
      notices.find(e => !skipped.has(e.id) && Date.parse(e.expires_at)>Date.now()) || null;
    ui.toast.hidden = !current;
    if(current) $('packLiveToastTitle').textContent = 'Live Event invitation from '+current.sender_name;
  }
  function consume(play) {
    if(!current || !available() || !enabled || changing || Date.parse(current.expires_at)<=Date.now()) { paint(); return; }
    const event = current;
    if(play && !showReveal(event,false)) return;
    skipped.add(event.id);
    paint();
    rpc('dismiss',{p_id:event.id}).catch(() => {});
  }
  async function tick() {
    paint();
    if(!options || !enabled || changing || !available() || pending) return;
    const own = options, generation = version, task = rpc('inbox');
    pending = task;
    try {
      const result = await task;
      if(options === own && generation === version && Array.isArray(result)) {
        notices = result;
        skipped = new Set([...skipped].filter(id => notices.some(row => row.id===id)));
      }
    } catch { /* Optional feature: leave chats and calls unaffected. */ }
    finally { if(pending === task) pending = null; paint(); }
  }
  function stop() {
    options = null; ++version;
    clearInterval(timer);
    observer?.disconnect();
    document.removeEventListener('visibilitychange',tick);
    pending = current = null;
    enabled = owner = changing = false;
    skipped.clear(); notices = [];
    if(ui) {
      if(ui.reveal.open) ui.reveal.close();
      if(ui.settings.open) ui.settings.close();
      ui.access.hidden = ui.toast.hidden = $('packLiveForm').hidden = true;
      $('packLiveEnabled').checked = $('packLiveEnabled').disabled = $('packLiveSend').disabled = false;
      $('packLiveForm').reset();
      $('packLiveTargets').replaceChildren();
      say('');
    }
  }
  async function start(next) {
    stop(); build(); options = next;
    try {
      const result = await rpc('status');
      if(options !== next || typeof result?.enabled !== 'boolean') return;
      enabled = result.enabled;
      owner = result.owner === true;
      $('packLiveForm').hidden = !owner;
      ui.access.hidden = false;
      document.addEventListener('visibilitychange',tick);
      observer = new MutationObserver(tick);
      for(const id of ['callPanel','packWorkspace']) if($(id)) observer.observe($(id),{attributes:true,attributeFilter:['hidden','class']});
      timer = setInterval(tick,7500);
      tick();
    } catch { /* The feature remains hidden until its server is deployed. */ }
  }
  window.PackLiveEvents = {start,stop};
})();
