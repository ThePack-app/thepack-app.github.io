/* Dual support: only the two official Pack deployments may initialize. */
var packOrigin = window.location.origin || window.location.protocol + "//" + window.location.host;
if(!((packOrigin==="https://wyattggg2009.github.io" && window.location.pathname.indexOf("/connecthub/")===0) || packOrigin==="https://thepack-app.github.io")){
  window.location.replace("https://wyattggg2009.github.io/connecthub/");
}else{
window.CONNECTHUB={url:"https://fcefqdjjhmkwmavtrbop.supabase.co",key:"sb_publishable_UMCWad2TwG17RxuidexGxw_5mJo5I2d",iceServers:[{urls:["stun:stun.l.google.com:19302","stun:stun1.l.google.com:19302"]}]};
window.CONNECTHUB.packCommands = true;
/* Isolated Phone Lab auth: only the verified same-origin parent supplies a temporary store. */
(function () {
  if (window.parent === window) return;
  var lab;
  try {
    var parent = window.parent;
    if (!/\/phone-lab\.html$/.test(parent.location.pathname) ||
        window.frameElement !== parent.document.getElementById('labPhone')) return;
    lab = parent.packPhoneLabSession;
  } catch (e) {
    return;
  }

  window.packPhoneLabPreview = true;
  if (!lab || !lab.key || !lab.storage) {
    var values = new Map();
    lab = {
      key: 'pack-phone-lab-fallback-' + Math.random().toString(36).slice(2),
      storage: {
        getItem: function (key) { return values.get(key) || null; },
        setItem: function (key, value) { values.set(key, value); },
        removeItem: function (key) { values.delete(key); }
      }
    };
  }

  var lib = window.supabase;
  if (!lib || typeof lib.createClient !== 'function') return;
  var create = lib.createClient.bind(lib);
  window.supabase = Object.assign({}, lib, {
    createClient: function (url, key, opts) {
      opts = opts || {};
      var client = create(url, key, Object.assign({}, opts, {
        auth: Object.assign({}, opts.auth, {
          storageKey: lab.key, storage: lab.storage, persistSession: true,
          autoRefreshToken: true, detectSessionInUrl: false
        })
      }));
      var signOut = client.auth.signOut.bind(client.auth);
      client.auth.signOut = function (options) {
        if (options && options.scope === 'others') {
          return Promise.resolve({error: new Error('Other sessions cannot be revoked from Phone Lab.')});
        }
        return signOut({scope: 'local'});
      };
      return client;
    }
  });
})();
}
