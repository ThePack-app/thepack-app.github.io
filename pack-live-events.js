(() => {
  'use strict';
  const themes = {glitch:'Glitch Break',aurora:'Aurora',spotlight:'Spotlight',spider:'Spider Horror'};
  const $ = (id) => document.getElementById(id);
  const el = (tag, content, attrs = {}) => {
    const node = document.createElement(tag);
    node.textContent = content;
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  };
  const available = () => !document.hidden && !options?.busy?.();
  const canAutoplay = () => available() && document.hasFocus() && !document.querySelector('dialog[open]');
  let options, timer, pending, observer, skipped = new Set(), current, claimed, version = 0, lastStatus = 0;
  let enabled = false, autoplay = false, owner = false, notices = [], changing = false, ui;
  function build() {
    if (ui) return;
    const access = $('packLiveEvents');
    const settings = el('dialog','',{class:'pack-live-dialog','aria-labelledby':'packLiveTitle'});
    settings.innerHTML = '<h2 id="packLiveTitle">Live Events</h2><p>These choices follow your Pack account on every device. Live Events only display inside The Pack.</p><label class="pack-live-check"><input id="packLiveEnabled" type="checkbox"> Receive Live Event invitations</label><label class="pack-live-check"><input id="packLiveAutoplay" type="checkbox" aria-describedby="packLiveAutoplayNote" disabled> Autoplay Live Events</label><p id="packLiveAutoplayNote" class="pack-live-small">Play without asking each time while The Pack is in front. Themes may include a spider horror effect. Off by default.</p><form id="packLiveForm" hidden><fieldset><legend>Choose up to five contacts</legend><div id="packLiveTargets"></div></fieldset><label for="packLiveTheme">Theme</label><select id="packLiveTheme"></select><label for="packLiveMessage">Your message</label><textarea id="packLiveMessage" maxlength="240" rows="3" required placeholder="Type what appears on their screen"></textarea><p class="pack-live-small">Only selected contacts who opted in can receive this. Invitations expire in 15 minutes.</p><div class="pack-live-actions"><button type="button" id="packLivePreview">Preview on my screen</button><button type="submit" id="packLiveSend">Send event</button></div></form><p id="packLiveStatus" role="status"></p><button type="button" id="packLiveDone">Done</button>';
    const toast = el('aside','',{class:'pack-live-toast','aria-labelledby':'packLiveToastTitle'});
    toast.hidden = true;
    toast.innerHTML = '<div id="packLiveToastTitle" role="status"></div><div class="pack-live-actions"><button type="button" id="packLivePlay">Play reveal</button><button type="button" id="packLiveDismiss">Dismiss</button></div>';
    const reveal = el('dialog','',{class:'pack-live-reveal','aria-labelledby':'packLiveRevealTitle'});
    reveal.innerHTML = '<div class="pack-live-glass" aria-hidden="true"><svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice"><path d="M290 173L194 0M290 173L342 0M290 173L600 66M290 173L600 280M290 173L431 400M290 173L152 400M290 173L0 324M290 173L0 73M211 32L90 76L0 145M365 136L443 169L570 134M334 257L476 265L512 400M183 227L112 208L105 110M249 241L299 321L270 400M145 123L110 12M514 96L544 2"/></svg><svg class="pack-live-spider" viewBox="0 0 220 130" aria-hidden="true"><g fill="none" stroke="#251426" stroke-linecap="round" stroke-linejoin="round" stroke-width="7"><path d="M104 62L74 24 44 17 25 37m76 37L64 45 34 47 14 69m86 8L63 69 33 87 20 109m87-25L77 94 51 109 46 123m71-61l29-38 30-7 19 20m-74 37l36-29 30 2 20 22m-86 8l38-8 30 18 13 22m-86-25l30 10 26 15 5 14"/></g><ellipse cx="110" cy="59" rx="23" ry="29" fill="#100b17" stroke="#402336" stroke-width="2"/><ellipse cx="110" cy="82" rx="16" ry="14" fill="#170d1b"/><path d="M102 92l3 9m10-9-2 9" stroke="#251426" stroke-width="3" stroke-linecap="round"/><circle cx="105" cy="84" r="2" fill="#e4736e"/><circle cx="115" cy="84" r="2" fill="#e4736e"/></svg></div><button type="button" id="packLiveRevealClose" aria-label="Close reveal">Close</button><div class="pack-live-card"><small id="packLiveBy"></small><h2 id="packLiveRevealTitle"></h2><p id="packLiveRevealText"></p></div>';
    // These decorations are purely visual; the same reveal text and controls are used in preview and delivery.
    const burst = el('div','',{class:'pack-live-burst','aria-hidden':'true'});
    const colors = ['#ffd96e','#fff2b6','#ffaaae','#ffa365','#b1fcdf','#a5ecff','#e6baff'];
    const stops = [
      [7,20],[18,10],[36,12],[52,7],[68,12],[84,10],[91,27],[94,43],
      [7,42],[13,56],[5,72],[18,83],[35,89],[47,94],[63,87],[79,90],[92,71],[86,58],
      [23,30],[76,28],[23,69],[73,73],
    ];
    stops.forEach(([x,y],i) => {
      const piece = el('i','',{class:'pack-live-piece'});
      piece.style.setProperty('--x',x+'%');
      piece.style.setProperty('--y',y+'%');
      piece.style.setProperty('--turn',((i*61)%260-130)+'deg');
      piece.style.setProperty('--shade',colors[i%colors.length]);
      piece.style.setProperty('--lag',(i%5)*22+'ms');
      burst.append(piece);
    });
    // A miniature, fictional Pack UI. Never clone the live page, messages, or profile data.
    const stage = el('div','',{class:'pack-live-stage','aria-hidden':'true'});
    stage.innerHTML = `
      <div class="pack-stage-bug"><b>THE PACK</b><span>LIVE EVENT · SIMULATION</span></div>
      <div class="pack-stage-window">
        <aside class="pack-stage-side">
          <div class="pack-stage-caption">WORKSPACE</div>
          <div class="pack-stage-link"><i></i><span>Messages</span></div>
          <div class="pack-stage-link"><i></i><span>Calls</span></div>
          <div class="pack-stage-link"><i></i><span>Friends</span></div>
          <div class="pack-stage-link"><i></i><span>Settings</span></div>
        </aside>
        <section class="pack-stage-convo">
          <div class="pack-stage-header"><i></i><div><strong>Event channel</strong><small>● Connected</small></div><b>‧‧‧</b></div>
          <div class="pack-stage-lines">
            <p class="pack-stage-line">Connection stable.</p>
            <p class="pack-stage-line">Wait... did that just move?</p>
            <p class="pack-stage-line">Someone’s taking over the signal.</p>
          </div>
          <div class="pack-stage-compose">Type a message <b>➜</b></div>
        </section>
      </div>
      <div class="pack-stage-log">
        <span>01 / SIGNAL DRIFT</span><span>02 / LAYOUT LOST</span><span>03 / INCOMING MESSAGE</span>
      </div>
      <div class="pack-stage-progress"></div>
    `;
    const skipIntro = el('button','Skip intro',{type:'button',class:'pack-live-skip'});
    skipIntro.addEventListener('click',() => {
      reveal.dataset.skipIntro = 'true';
      $('packLiveRevealClose').focus();
    });
    const glass = reveal.querySelector('.pack-live-glass');
    glass.append(burst);
    reveal.append(stage,skipIntro);
    reveal.querySelector('.pack-live-card').prepend(el('span','✦ Surprise unlocked!',{class:'pack-live-surprise'}));
    document.body.append(settings,toast,reveal);
    for (const [id,label] of Object.entries(themes)) $('packLiveTheme').append(el('option',label,{value:id}));
    ui = {access,settings,toast,reveal};
    access.addEventListener('click',open);
    $('packLiveDone').addEventListener('click',() => settings.close());
    settings.addEventListener('close',() => tick());
    $('packLiveRevealClose').addEventListener('click',() => reveal.close());
    $('packLiveForm').addEventListener('submit',send);
    $('packLivePreview').addEventListener('click',() => {
      showReveal({theme:$('packLiveTheme').value,message:$('packLiveMessage').value.trim() || 'Your message goes here.',sender_name:'Only you can see this'},true);
    });
    $('packLiveEnabled').addEventListener('change',() => preference('preference'));
    $('packLiveAutoplay').addEventListener('change',() => preference('autoplay'));
    $('packLivePlay').addEventListener('click',() => consume(true));
    $('packLiveDismiss').addEventListener('click',() => consume(false));
    reveal.addEventListener('close',() => { if(!reveal.open) $('packLiveRevealText').textContent = ''; paint(); });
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
    paintPreferences();
    say('');
    ui.settings.showModal();
    tick(true);
  }
  function showReveal(event,preview) {
    if(ui.reveal.open || !Object.prototype.hasOwnProperty.call(themes,event.theme)) return false;
    ui.reveal.dataset.theme = event.theme;
    ui.reveal.dataset.preview = String(preview);
    delete ui.reveal.dataset.skipIntro;
    $('packLiveBy').textContent = preview ? 'PREVIEW • Only you can see this' : 'PACK LIVE EVENT • From '+event.sender_name;
    $('packLiveRevealTitle').textContent = themes[event.theme];
    $('packLiveRevealText').textContent = event.message;
    ui.reveal.showModal();
    $('packLiveRevealClose').focus();
    return true;
  }
  function paintPreferences() {
    $('packLiveEnabled').checked = enabled;
    $('packLiveEnabled').disabled = changing;
    $('packLiveAutoplay').checked = autoplay;
    $('packLiveAutoplay').disabled = !enabled || changing;
  }
  async function preference(action) {
    const own = options;
    if (!own || changing) return;
    const wanted = $(action === 'autoplay' ? 'packLiveAutoplay' : 'packLiveEnabled').checked;
    changing = true;
    ++version;
    notices = [];
    claimed = null;
    paintPreferences();
    paint();
    try {
      const result = await rpc(action,{p_enabled:wanted});
      if(options !== own) return;
      enabled = result?.enabled === true;
      autoplay = enabled && result?.autoplay === true;
      say(action === 'autoplay' ? 'Autoplay is '+(autoplay ? 'on.' : 'off.') : 'Live Event invitations are '+(enabled ? 'on.' : 'off.'));
    } catch {
      if(options === own) say('Could not save that setting. Try again.');
    } finally {
      if(options === own) {
        changing = false;
        paintPreferences();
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
    current = available() && enabled && !autoplay && !changing && !ui.reveal.open &&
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
  // A device that was signed in while disabled still has to notice an account change.
  const recheck = () => tick(true);
  async function tick(forceStatus = false) {
    paint();
    if(!options || changing || document.hidden || pending) return;
    const checkStatus = !enabled || !!forceStatus;
    if(!checkStatus && !available()) return;
    if(!enabled && !forceStatus && Date.now()-lastStatus<30000) return;
    if(checkStatus) lastStatus = Date.now();
    const own = options, generation = version, task = rpc(checkStatus ? 'status' : 'feed');
    pending = task;
    const same = () => options === own && generation === version;
    let becameEnabled = false;
    try {
      const result = await task;
      if(!same() || typeof result?.enabled !== 'boolean') return;
      becameEnabled = checkStatus && !enabled && result.enabled;
      enabled = result.enabled;
      autoplay = enabled && result.autoplay === true;
      paintPreferences();
      if(!enabled || !autoplay || (claimed && Date.parse(claimed.expires_at)<=Date.now())) claimed = null;
      if(!enabled) {
        notices = [];
        skipped.clear();
        if(ui.reveal.open && ui.reveal.dataset.preview !== 'true') ui.reveal.close();
      }
      if(checkStatus || !Array.isArray(result.events)) return;
      notices = result.events;
      skipped = new Set([...skipped].filter(id => notices.some(row => row.id===id)));
      if(!autoplay || !canAutoplay()) return;
      if(!claimed) {
        const next = notices.find(row => !skipped.has(row.id) && Date.parse(row.expires_at)>Date.now());
        if(!next) return;
        const result = await rpc('claim',{p_id:next.id});
        if(!same()) return;
        if(result?.id===next.id) claimed = result;
      }
      if(claimed && canAutoplay() && showReveal(claimed,false)) claimed = null;
    } catch { /* Optional feature: leave chats and calls unaffected. */ }
    finally {
      if(pending === task) pending = null;
      paint();
      if(same() && becameEnabled) tick();
    }
  }
  function stop() {
    options = null; ++version;
    clearInterval(timer);
    observer?.disconnect();
    document.removeEventListener('visibilitychange',recheck);
    window.removeEventListener('focus',recheck);
    pending = current = claimed = null;
    lastStatus = 0;
    enabled = autoplay = owner = changing = false;
    skipped.clear(); notices = [];
    if(ui) {
      if(ui.reveal.open) ui.reveal.close();
      if(ui.settings.open) ui.settings.close();
      ui.access.hidden = ui.toast.hidden = $('packLiveForm').hidden = true;
      paintPreferences();
      $('packLiveSend').disabled = false;
      $('packLiveForm').reset();
      $('packLiveTargets').replaceChildren();
      say('');
    }
  }
  async function start(next) {
    stop(); build(); options = next;
    try {
      lastStatus = Date.now();
      const result = await rpc('status');
      if(options !== next || typeof result?.enabled !== 'boolean') return;
      enabled = result.enabled;
      autoplay = enabled && result.autoplay === true;
      paintPreferences();
      owner = result.owner === true;
      $('packLiveForm').hidden = !owner;
      ui.access.hidden = false;
      document.addEventListener('visibilitychange',recheck);
      window.addEventListener('focus',recheck);
      observer = new MutationObserver(() => tick());
      for(const id of ['callPanel','packWorkspace']) if($(id)) observer.observe($(id),{attributes:true,attributeFilter:['hidden','class']});
      timer = setInterval(tick,7500);
      tick();
    } catch { /* The feature remains hidden until its server is deployed. */ }
  }
  window.PackLiveEvents = {start,stop};
})();
