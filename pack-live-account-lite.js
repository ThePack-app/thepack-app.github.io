/* Settings use the same authenticated Pack account as the full browser app. ES5 for lite browsers. */
(function(){
'use strict';
var active=null;
function add(root,tag,line){var e=document.createElement(tag);e.textContent=line;root.appendChild(e);return e;}
function sync(){if(active&&active.current()&&!document.hidden)active.refresh();}
window.addEventListener('focus',sync);
document.addEventListener('visibilitychange',sync);
window.PackLiveAccountLite={mount:function(root,rpc,isCurrent){
  var section=add(root,'section','');
  add(section,'h2','Live Events');
  add(section,'p','These choices follow your Pack account. Watch animated reveals in the full Pack site.');
  var status=add(section,'p','Checking your account settings…');
  status.setAttribute('role','status');
  var receive=add(section,'button','Receive Live Events');
  var auto=add(section,'button','Autoplay Live Events');
  var retry=add(section,'button','Refresh Live Event settings');
  receive.type=auto.type=retry.type='button';
  var busy=false, known=false, enabled=false, autoplay=false;
  var panel=active={current:current,refresh:refresh};
  function current(){return active===panel&&document.documentElement.contains(section)&&!!isCurrent();}
  function paint(){
    receive.disabled=busy||!known;
    auto.disabled=busy||!known||!enabled;
    retry.disabled=busy;
    receive.setAttribute('aria-pressed',String(enabled));
    auto.setAttribute('aria-pressed',String(autoplay));
    receive.textContent='Receive Live Events: '+(known?(enabled?'On':'Off'):'Unknown');
    auto.textContent='Autoplay Live Events: '+(known?(autoplay?'On':'Off'):'Unknown');
  }
  function request(action,wanted){
    if(busy||!current())return;
    busy=true;paint();
    var payload={p_action:action};
    if(action!=='status')payload.p_enabled=wanted;
    rpc(payload,function(err,result){
      if(!current())return;
      busy=false;
      if(err||!result||typeof result.enabled!=='boolean'){
        known=false;
        status.textContent=action==='status'?'Could not check settings. Try Refresh.':'Could not save. Refresh to check what was saved.';
      }else{
        known=true;
        enabled=result.enabled;
        autoplay=enabled&&result.autoplay===true;
        status.textContent=action==='status'?'Saved to your Pack account.':'Updated for your Pack account.';
      }
      paint();
    });
  }
  function refresh(){request('status');}
  receive.onclick=function(){request('preference',!enabled);};
  auto.onclick=function(){request('autoplay',!autoplay);};
  retry.onclick=refresh;
  paint();refresh();
}};
})();
