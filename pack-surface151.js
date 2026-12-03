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
