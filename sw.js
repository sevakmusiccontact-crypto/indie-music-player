// Only the public app icons are cacheable. Auth, HTML, APIs and media stay network-only.
const prefix = 'indie-music-icons-';
const version = prefix + 'beta-01';
const icons = ['indie-180.png','indie-192.png','indie-512.png','indie-maskable-512.png']
  .map(name=>new URL('assets/brand/icons/'+name,self.registration.scope).href);

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(icons)));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key.startsWith(prefix)&&key!==version).map(key=>caches.delete(key))
  )));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('Authorization')||request.headers.has('Range'))return;
  if(icons.includes(request.url)) {
    event.respondWith(caches.open(version).then(async cache=>await cache.match(request)||fetch(request)));
    return;
  }
  if(request.mode!=='navigate'||!request.url.startsWith(self.registration.scope))return;
  event.respondWith(fetch(request,{cache:'no-store'}).catch(()=>{
    const language=(request.headers.get('Accept-Language')||'en').slice(0,2);
    const message={
      ru:'Нет подключения. Проверьте интернет и обновите страницу.',
      fr:'Hors connexion. Vérifiez le réseau et actualisez la page.',
      es:'Sin conexión. Comprueba la red y vuelve a cargar la página.',
      en:'Offline. Check your connection and reload the page.'
    }[language]||'Offline. Check your connection and reload the page.';
    return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<title>INDIE MUSIC</title><body style="font:17px system-ui;text-align:center;padding:12vh 1rem;background:#f8f7fa;color:#292135">'+
      '<img width="160" alt="INDIE MUSIC" src="'+icons[1]+'"><p>'+message+'</p></body>',
      {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  }));
});
