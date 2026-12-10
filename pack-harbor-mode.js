/* Harbor appearance. Approximate civil twilight is computed on this device. */
(function (root) {
  'use strict';
  var key='pack-harbor-appearance-v1', modes=['auto','light','dark'];
  var rad=Math.PI/180, fallback={mode:'auto',position:null};
  function cleanPosition(value) {
    if(!value || !Number.isFinite(value.latitude) || !Number.isFinite(value.longitude) ||
       Math.abs(value.latitude)>90 || Math.abs(value.longitude)>180) return null;
    return {latitude:Math.round(value.latitude*10)/10,longitude:Math.round(value.longitude*10)/10};
  }
  function clean(value) {
    value=value&&typeof value==='object'?value:fallback;
    return {mode:modes.indexOf(value.mode)>=0?value.mode:'auto',position:cleanPosition(value.position)};
  }
  function solarAltitude(date,latitude,longitude) {
    // NOAA fractional-year approximation using UTC, with east-positive longitude.
    var y=date.getUTCFullYear(), days=(Date.UTC(y+1,0,1)-Date.UTC(y,0,1))/86400000;
    var elapsed=(date.getTime()-Date.UTC(y,0,1))/86400000;
    var g=2*Math.PI/days*(elapsed-.5);
    var s=Math.sin, c=Math.cos;
    var eq=229.18*(.000075+.001868*c(g)-.032077*s(g)-.014615*c(2*g)-.040849*s(2*g));
    var decl=.006918-.399912*c(g)+.070257*s(g)-.006758*c(2*g)+.000907*s(2*g)-.002697*c(3*g)+.00148*s(3*g);
    var minutes=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60;
    var hourAngle=((((minutes+eq+4*longitude)%1440)+1440)%1440/4-180)*rad;
    var lat=latitude*rad, z=s(lat)*s(decl)+c(lat)*c(decl)*c(hourAngle);
    return Math.asin(Math.max(-1,Math.min(1,z)))/rad;
  }
  function tone(value,date) {
    var opts=clean(value);
    if(opts.mode!=='auto')return opts.mode;
    if(opts.position)return solarAltitude(date,opts.position.latitude,opts.position.longitude)>=-6?'light':'dark';
    var hour=date.getHours();
    return hour>=6&&hour<18?'light':'dark';
  }
  if (typeof module==='object' && module.exports) module.exports={clean:clean,tone:tone,solarAltitude:solarAltitude};
  if (!root||!root.document)return;

  var doc=root.document, mode=null, text=null, locate=null, clear=null, message='', memory=fallback, busy=false, request=0;
  function read(){
    try{var raw=root.localStorage.getItem(key);if(raw)memory=clean(JSON.parse(raw));}
    catch(e){}
    return memory;
  }
  function save(v){memory=clean(v);try{root.localStorage.setItem(key,JSON.stringify(memory));}catch(e){} paint();}
  function paint(){
    var v=read(), palette=tone(v,new Date());
    doc.documentElement.setAttribute('data-harbor-tone',palette);
    if(mode&&mode.value!==v.mode)mode.value=v.mode;
    if(locate)locate.disabled=busy;
    if(clear)clear.hidden=!v.position;
    if(text){
      var method=v.mode==='auto'?(v.position?'Auto follows local civil dawn and dusk.':'Auto uses 6 a.m. and 6 p.m. on this device unless you enable local dawn and dusk.'):'Harbor '+(v.mode==='light'?'Light':'Dark')+' stays on.';
      var full=message||method;if(text.textContent!==full)text.textContent=full;
    }
  }
  function useLocation(){
    if(busy)return;
    if(!root.navigator||!root.navigator.geolocation){message='Location isn’t available. Auto still uses your device clock.';paint();return;}
    busy=true;message='Waiting for location permission…';var generation=++request;paint();
    root.navigator.geolocation.getCurrentPosition(function(result){
      if(generation!==request)return;
      busy=false;var position=cleanPosition(result&&result.coords);
      if(!position){message='Couldn’t calculate dawn and dusk. Auto still works by device time.';paint();return;}
      message='Approximate location stays in this browser and isn’t sent to The Pack.';
      save({mode:'auto',position:position});
    },function(){
      if(generation!==request)return;
      busy=false;message='Location wasn’t available. You can still use Auto with your device clock.';paint();
    },{timeout:9000,maximumAge:3600000,enableHighAccuracy:false});
  }
  function node(tag,label) {var n=doc.createElement(tag);if(label)n.textContent=label;return n;}
  function mount(){
    var dialog=doc.getElementById('auroraTheme');
    if(!dialog||doc.getElementById('harborAppearanceControls'))return;
    var section=node('fieldset'), legend=node('legend','Harbor appearance'), label=node('label','Color mode'), buttons=node('div');
    section.id='harborAppearanceControls';
    mode=node('select');mode.id='harborThemeMode';label.htmlFor=mode.id;
    [['auto','Auto (morning / dusk)'],['light','Harbor Light'],['dark','Harbor Dark']].forEach(function(entry){var o=node('option',entry[1]);o.value=entry[0];mode.appendChild(o);});
    mode.onchange=function(){request++;busy=false;message='';save({mode:mode.value,position:read().position});};
    text=node('p');text.setAttribute('role','status');text.id='harborThemeStatus';mode.setAttribute('aria-describedby',text.id);
    locate=node('button','Use local dawn and dusk');locate.type='button';locate.onclick=useLocation;
    clear=node('button','Forget this device’s location');clear.type='button';clear.onclick=function(){request++;busy=false;message='Location removed. Auto uses your device clock.';save({mode:read().mode,position:null});};
    buttons.className='harborAppearanceButtons';buttons.append(locate,clear);
    section.append(legend,label,mode,text,buttons);
    var head=dialog.querySelector('.auroraDashTitle')||dialog.firstElementChild;
    if(head)head.after(section);else dialog.prepend(section);
    paint();
  }
  paint();
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  root.addEventListener('storage',function(e){if(e.key===key||e.key===null){memory=fallback;message='';paint();}});
  root.addEventListener('pageshow',paint,false);
  doc.addEventListener('visibilitychange',function(){if(!doc.hidden)paint();});
  setInterval(function(){if(!doc.hidden)paint();},30000);
})(typeof window==='object'?window:null);
