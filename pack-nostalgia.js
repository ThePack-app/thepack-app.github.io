/* Nostalgia Mode — an email-client view over the existing Pack direct-message thread. */
(function(root){
'use strict';
if(!root||!root.document)return;
var doc=root.document,$=function(id){return doc.getElementById(id)};
var MODE_KEY='pack-nostalgia-mode-v1',FILTER_KEY='pack-nostalgia-filter-v1';
var modes={},filters={},lastPeer='';
var app,chat,thread,compose,toggleChat,toggleSide,subjectTitle,fromLine,toLine,composeFrom,composeTo,composeSubject,searchInput,folderButtons=[];
var original={sideTitle:'Chats',searchPlaceholder:'Find a chat',searchLabel:'Search conversations',messagePlaceholder:'Message',sendLabel:'Send',presence:'Private conversation'};
function read(key){try{var v=JSON.parse(root.localStorage.getItem(key)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch(e){return {}}}
function write(key,v){try{root.localStorage.setItem(key,JSON.stringify(v))}catch(e){}}
modes=read(MODE_KEY);filters=read(FILTER_KEY);
function peerId(){return $('messages')?.dataset.peer||''}
function peerName(){return $('peerName')?.textContent?.trim()||'Your person'}
function myName(){return $('me')?.textContent?.trim()||'Me'}
function active(){var id=peerId();return !!id&&modes[id]===true}
function make(tag,text,cls){var n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function makeButton(text,label,cls,fn){var b=make('button',text,cls);b.type='button';b.setAttribute('aria-label',label);b.title=label;b.addEventListener('click',fn);return b}
function cloneAvatar(source,name){
 var node=source?source.cloneNode(true):make('div',String(name||'?').trim().charAt(0).toUpperCase());
 node.removeAttribute('id');node.classList.add('packNostalgiaAvatar');node.setAttribute('aria-hidden','true');
 return node;
}
function setText(node,value){if(node&&node.textContent!==value)node.textContent=value}
function build(){
 app=$('app');chat=$('chat');
 var contacts=$('contacts'),sideTitle=doc.querySelector('.ngContactTitle'),nativeHeader=chat?.querySelector('header');
 if(!app||!chat||!contacts||!sideTitle||!nativeHeader||$('packNostalgiaThread'))return false;
 var sideHeading=sideTitle.querySelector('h1'),sideSearch=$('search'),message=$('message'),send=$('messageForm')?.querySelector('.genesisSendLabel');
 if(sideHeading)original.sideTitle=sideHeading.textContent;
 if(sideSearch){original.searchPlaceholder=sideSearch.placeholder;original.searchLabel=sideSearch.getAttribute('aria-label')||original.searchLabel}
 if(message)original.messagePlaceholder=message.placeholder;
 if(send)original.sendLabel=send.textContent;
 
 toggleSide=makeButton('✉ Mail mode','Turn the email-style view on or off for this conversation','packNostalgiaToggle packNostalgiaSideToggle',toggle);
 sideTitle.append(toggleSide);
 toggleChat=makeButton('✉','Toggle Nostalgia Mode','packNostalgiaToggle packNostalgiaChatToggle',toggle);
 var contactButton=$('ngContactOpen');
 if(contactButton)nativeHeader.insertBefore(toggleChat,contactButton);else nativeHeader.append(toggleChat);

 thread=make('section',undefined,'packNostalgiaThread');thread.id='packNostalgiaThread';thread.hidden=true;
 thread.setAttribute('aria-label','Pack Mail conversation');

 var toolbar=make('div',undefined,'packMailToolbar');
 var back=makeButton('‹','Back to inbox','packMailBack',function(){$('back')?.click()});
 var brand=make('div',undefined,'packMailBrand');brand.append(make('span','✉','packMailBrandIcon'),make('strong','PACK MAIL'),make('small','PERSONAL CORRESPONDENCE'));
 var print=makeButton('Print','Print this email thread','packMailIconButton',function(){root.print?.()});
 var exit=makeButton('Exit mail view','Return to the regular Pack chat','packMailExit',toggle);
 toolbar.append(back,brand,print,exit);

 var heading=make('div',undefined,'packMailHeading');
 var eyebrow=make('div','CONVERSATION','packMailEyebrow');
 subjectTitle=make('h1','Our first hello','packMailSubject');
 var sub=make('p','A little mailbox for the messages that started your story. Each letter keeps its own headers.','packMailSubtitle');
 heading.append(eyebrow,subjectTitle,sub);

 var meta=make('div',undefined,'packMailThreadMeta');
 var metaIcon=make('span','✉','packMailMetaIcon');
 var metaText=make('div',undefined,'packMailMetaText');
 fromLine=make('strong','Between: '+myName()+' and '+peerName());
 toLine=make('span','Shared private Pack thread');
 metaText.append(fromLine,toLine);
 meta.append(metaIcon,metaText,make('span','Private thread','packMailPrivate'));

 var utility=make('div',undefined,'packMailUtility');
 var folders=make('nav',undefined,'packMailFolders');folders.setAttribute('aria-label','Mail folders');
 [['all','All mail'],['received','Inbox'],['sent','Sent']].forEach(function(item){
  var b=makeButton(item[1],item[1],'packMailFolder',function(){setFilter(item[0])});
  b.dataset.mailFilter=item[0];folders.append(b);folderButtons.push(b);
 });
 searchInput=make('input');searchInput.type='search';searchInput.id='packNostalgiaSearch';
 searchInput.placeholder='Search this conversation';searchInput.setAttribute('aria-label','Search this conversation');
 searchInput.addEventListener('input',function(){
  var hiddenSearch=$('chatSearch');if(!hiddenSearch)return;
  hiddenSearch.value=searchInput.value;
  hiddenSearch.dispatchEvent(new Event('input',{bubbles:true}));
 });
 utility.append(folders,searchInput);

 var count=make('div','Your messages, kept together in one thread.','packMailThreadNote');
 thread.append(toolbar,heading,meta,utility,count);
 chat.insertBefore(thread,nativeHeader);

 compose=make('section',undefined,'packNostalgiaCompose');compose.id='packNostalgiaCompose';compose.hidden=true;
 var composeHead=make('div',undefined,'packMailComposeHead');
 composeHead.append(make('strong','Reply'),make('span','PACK MAIL'));
 var fields=make('div',undefined,'packMailComposeFields');
 function field(label,cls){
  var wrap=make('div',undefined,'packMailField');
  wrap.append(make('span',label),make('strong','',cls));fields.append(wrap);
  return wrap.lastElementChild;
 }
 composeFrom=field('From','packMailFieldValue');
 composeTo=field('To','packMailFieldValue');
 composeSubject=field('Subject','packMailFieldValue');
 compose.append(composeHead,fields,make('p','Your message will be sent as a reply in this private conversation.','packMailComposeHint'));
 var form=$('messageForm');if(form)form.before(compose);

 var messageBox=$('messages');
 if(messageBox&&typeof root.MutationObserver==='function'){
  var observer=new root.MutationObserver(function(){
   var id=peerId();
   if(id!==lastPeer){lastPeer=id;paint()}
   if(active())decorateMessages();
  });
  observer.observe(messageBox,{childList:true,subtree:true,attributes:true,attributeFilter:['data-peer']});
 }
 var peerLabel=$('peerName');
 if(peerLabel&&typeof root.MutationObserver==='function'){
  new root.MutationObserver(function(){if(active())paint()}).observe(peerLabel,{childList:true,characterData:true,subtree:true});
 }
 paint();return true;
}
function setFilter(next){
 var id=peerId();if(!id)return;
 filters[id]=next;write(FILTER_KEY,filters);applyFilter(next);
}
function applyFilter(next){
 var box=$('messages');if(!box)return;
 box.dataset.packNostalgiaFilter=next;
 folderButtons.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.mailFilter===next))});
}
function formatMailDate(value){
 var date=new Date(value);
 if(Number.isNaN(date.getTime()))return 'Date unavailable';
 return date.toLocaleString([],{weekday:'long',month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
}
function addDetailRow(list,label,value){
 var item=make('div',undefined,'packMailDetailRow');
 item.append(make('dt',label),make('dd',value||'Unavailable'));
 list.append(item);
}
function decorateMessages(){
 if(!active())return;
 var rows=Array.from($('messages')?.querySelectorAll('.bubbleRow')||[]);
 var me=myName(),other=peerName();
 rows.forEach(function(row,index){
  var mine=row.classList.contains('mine'),from=mine?me:other,to=mine?other:me;
  var rawDate=row.dataset.pcTime||'';
  var date=new Date(rawDate);
  var head=row.querySelector('.packNostalgiaMailHead');
  if(!head){
   head=make('div',undefined,'packNostalgiaMailHead');
   var avatarSource=$(mine?'myAvatar':'peerAvatar');
   var avatar=cloneAvatar(avatarSource,from);
   var sender=make('div',undefined,'packMailSender');
   var names=make('div',undefined,'packMailSenderNames');
   names.append(make('strong',from),make('span','to '+to));
   sender.append(avatar,names);
   var actions=make('div',undefined,'packMailMessageDetails');
   var time=make('time','');
   var reply=makeButton('Reply','Write a reply to this conversation','packMailReply',function(){
    $('message')?.focus();$('message')?.scrollIntoView({block:'nearest',behavior:'smooth'});
   });
   actions.append(time,reply);head.append(sender,actions);row.insertBefore(head,row.firstChild);

   var disclosure=make('details',undefined,'packMailExpandedDetails');
   var summary=make('summary','Show details');
   var list=make('dl',undefined,'packMailDetailList');
   addDetailRow(list,'From',from+' (Pack account)');
   addDetailRow(list,'To',to+' (Pack account)');
   addDetailRow(list,'Date',formatMailDate(rawDate));
   addDetailRow(list,'Subject',index===0?'Our first hello':'Re: Our first hello');
   disclosure.append(summary,list,make('p','This is a private Pack message, displayed in email format.','packMailHeaderNote'));
   var body=row.querySelector('.bubble');
   if(body)body.before(disclosure);else head.after(disclosure);
  }
  var nameNode=head.querySelector('.packMailSenderNames strong');
  var toNode=head.querySelector('.packMailSenderNames span');
  var timeNode=head.querySelector('time');
  if(nameNode)setText(nameNode,from);
  if(toNode)setText(toNode,'to '+to);
  if(timeNode&&date&&!Number.isNaN(date.getTime())){
   timeNode.dateTime=date.toISOString();
   setText(timeNode,date.toLocaleString([],{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}));
  }
  var list=row.querySelector('.packMailDetailList');
  if(list){
   var dds=list.querySelectorAll('dd');
   if(dds[0])setText(dds[0],from+' (Pack account)');
   if(dds[1])setText(dds[1],to+' (Pack account)');
   if(dds[2])setText(dds[2],formatMailDate(rawDate));
   if(dds[3])setText(dds[3],index===0?'Our first hello':'Re: Our first hello');
  }
  var stamp=row.querySelector('.ngStampRow .stamp');
  if(stamp)stamp.classList.add('packMailDeliveryStatus');
 });
}
function paint(){
 if(!app)return;
 var id=peerId(),enabled=!!id&&modes[id]===true;
 app.classList.toggle('packNostalgiaMode',enabled);
 doc.documentElement.toggleAttribute('data-pack-nostalgia',enabled);
 if(toggleSide){toggleSide.disabled=!id;toggleSide.setAttribute('aria-pressed',String(enabled));toggleSide.textContent=enabled?'✉ Mail mode on':'✉ Mail mode'}
 if(toggleChat){toggleChat.disabled=!id;toggleChat.setAttribute('aria-pressed',String(enabled));toggleChat.textContent='✉';toggleChat.title=enabled?'Turn Mail mode off':'Turn Mail mode on'}
 if(thread)thread.hidden=!enabled;
 if(compose)compose.hidden=!enabled;
 var message=$('message'),send=$('messageForm')?.querySelector('.genesisSendLabel');
 var sideHeading=doc.querySelector('.ngContactTitle h1'),sideSearch=$('search');
 if(sideHeading)setText(sideHeading,enabled?'Mail':original.sideTitle);
 if(sideSearch){sideSearch.placeholder=enabled?'Search mail':original.searchPlaceholder;sideSearch.setAttribute('aria-label',enabled?'Search mail':original.searchLabel)}
 if(message)message.placeholder=enabled?'Write your message…':original.messagePlaceholder;
 if(send)setText(send,enabled?'Send':original.sendLabel);
 if(enabled){
  var me=myName(),other=peerName();
  setText(fromLine,'Between: '+me+' and '+other);setText(toLine,'Shared private Pack thread');
  setText(composeFrom,me);setText(composeTo,other);setText(composeSubject,'Re: Our first hello');
  applyFilter(filters[id]||'all');decorateMessages();
 }else if($('messages'))delete $('messages').dataset.packNostalgiaFilter;
}
function toggle(){
 var id=peerId();if(!id)return;
 modes[id]=!active();write(MODE_KEY,modes);paint();
}
function start(){
 if(build())return;
 var tries=0,timer=root.setInterval(function(){
  tries++;if(build()||tries>=20)root.clearInterval(timer);
 },250);
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(typeof window==='object'?window:null);
