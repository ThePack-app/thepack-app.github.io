/* Theme preference for all Pack pages. No account or message information is stored here. */
(function(){var root=document.documentElement;var tone='dark';try{tone=localStorage.getItem('pack-surface-tone151')==='light'?'light':'dark'}catch(e){}root.setAttribute('data-pack-tone',tone);window.packSurfaceTone=function(t){tone=t==='light'?'light':'dark';root.setAttribute('data-pack-tone',tone);try{localStorage.setItem('pack-surface-tone151',tone)}catch(e){}};window.packSurfaceToneCurrent=function(){return tone}})();
/* Horizon device-local visual performance preference. No telemetry. */
(function(){var root=document.documentElement,key='pack-horizon-performance',mode='auto';
function valid(v){return ['auto','lite','balanced','ultra'].indexOf(v)>=0?v:'auto'}
function recommendation(){var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;var mem=navigator.deviceMemory,cores=navigator.hardwareConcurrency;return reduced||(typeof mem==='number'&&mem<=4)||(typeof cores==='number'&&cores<=2)||/PlayStation/i.test(navigator.userAgent||'')?'lite':'balanced'}
function apply(){var actual=mode==='auto'?recommendation():mode;root.setAttribute('data-pack-performance',actual);return actual}
try{mode=valid(localStorage.getItem(key))}catch(e){}apply();
window.packPerformance={get:function(){return mode},effective:apply,set:function(v){mode=valid(v);try{localStorage.setItem(key,mode)}catch(e){}return apply()}};
if(window.matchMedia){var mq=window.matchMedia('(prefers-reduced-motion: reduce)');if(mq.addEventListener)mq.addEventListener('change',apply);else if(mq.addListener)mq.addListener(apply)}
})();

/* Genesis theme engine: browser-local defaults; no network or telemetry. */
(function(){
 var root=document.documentElement, key='pack-genesis-theme',styleKey='pack-genesis-message-style';
 var themes={"genesis":["Genesis","dark","#101521","#1c2333","#253047","#35435d","#f1f4ff","#b4c1db","#91a7ff","#5269f5","#172035","#29395b"],"porcelain":["Porcelain","light","#f4f6fb","#ffffff","#e8edf7","#c5cfdf","#182234","#4b5d73","#3659d6","#3659d6","#ffffff","#e1e8ff"],"cobalt":["Cobalt","dark","#0a1529","#172b46","#223957","#3b5273","#edf5ff","#b2c7e2","#80b5ff","#3984ff","#10233c","#243f64"],"amethyst":["Amethyst","dark","#181222","#282038","#372b4b","#59476c","#f5efff","#cabddd","#bc9aff","#9c6aff","#251735","#422d60"],"titanium":["Titanium","dark","#111111","#242424","#303030","#4b4b4b","#f5f5f5","#c0c4cd","#b9c0cd","#aab2c0","#171717","#373b43"],"ocean":["Ocean","dark","#0b2028","#15343d","#20434d","#38606b","#e8ffff","#add0d7","#66d7d5","#16b8ba","#09252c","#214d55"],"forest":["Forest","dark","#101d18","#20342a","#2c4537","#42634e","#e8f8ed","#b3d2be","#83d5a5","#55b881","#172d21","#294b37"],"sunset":["Sunset","dark","#251820","#392632","#503441","#6c4c5c","#fff1ec","#e3bfc5","#ffb39f","#f28b70","#3e2024","#573640"],"obsidian":["Obsidian","dark","#050505","#161616","#232323","#3b3b3b","#ffffff","#b9c1d0","#a6b2ff","#7184ff","#161c38","#2c324a"],"cloud":["Cloud","light","#e8eef4","#ffffff","#dde7f1","#b5c7d8","#26394f","#4e637c","#2a6197","#427cb8","#ffffff","#dce9f7"]};
 var validStyle=function(v){return ['genesis','classic','compact'].indexOf(v)>=0?v:'genesis'};
 var validTheme=function(v){return Object.prototype.hasOwnProperty.call(themes,v)?v:'genesis'};
 var theme='genesis',style='genesis';
 try{theme=validTheme(localStorage.getItem(key)||(window.packSurfaceToneCurrent&&window.packSurfaceToneCurrent()==='light'?'porcelain':'genesis'));style=validStyle(localStorage.getItem(styleKey))}catch(e){}
 function apply(id,remember){theme=validTheme(id);var p=themes[theme];root.setAttribute('data-genesis-theme',theme);if(window.packSurfaceTone)window.packSurfaceTone(p[1]);if(remember)try{localStorage.setItem(key,theme)}catch(e){}return theme}
 function applyStyle(v,remember){style=validStyle(v);root.setAttribute('data-genesis-message-style',style);if(remember)try{localStorage.setItem(styleKey,style)}catch(e){}return style}
 window.packGenesis={themes:themes,get:function(){return theme},set:apply,style:function(){return style},setStyle:applyStyle,validTheme:validTheme,validStyle:validStyle};
 apply(theme,false);applyStyle(style,false);
})();
