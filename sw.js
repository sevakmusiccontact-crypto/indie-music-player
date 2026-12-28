// Only explicitly listed public artwork are cacheable. Auth, HTML, APIs and media stay network-only.
const prefix = 'indie-music-icons-';
const version = prefix + 'beta-021';
const icons = ['indie-180.png','indie-192.png','indie-512.png','indie-maskable-512.png']
  .map(name=>new URL('assets/brand/icons/'+name,self.registration.scope).href);

const artwork=new Set([...icons,...[
  'assets/brand/logos/indie-admin-bold.svg',
  'assets/brand/logos/indie-admin-transparent.png',
  'assets/brand/logos/indie-admin.webp',
  'assets/brand/logos/indie-analytics.webp',
  'assets/brand/logos/indie-connect.webp',
  'assets/brand/logos/indie-flow.webp',
  'assets/brand/logos/indie-music-light.webp',
  'assets/brand/logos/indie-premium.webp',
  'assets/brand/logos/indie-profile-bold.svg',
  'assets/brand/logos/indie-profile-transparent.svg',
  'assets/brand/logos/indie-profile.webp',
  'assets/brand/logos/indie-radio.webp',
  'assets/brand/logos/indie-rank.webp',
  'assets/brand/logos/indie-studio-bold.svg',
  'assets/brand/logos/indie-studio-transparent.svg',
  'assets/brand/logos/indie-studio.webp',
  'assets/brand/photography/genre-acoustic.webp',
  'assets/brand/photography/genre-afrobeats.webp',
  'assets/brand/photography/genre-ambient.webp',
  'assets/brand/photography/genre-blues.webp',
  'assets/brand/photography/genre-classical.webp',
  'assets/brand/photography/genre-country.webp',
  'assets/brand/photography/genre-dance-edm.webp',
  'assets/brand/photography/genre-deep-house.webp',
  'assets/brand/photography/genre-electronic.webp',
  'assets/brand/photography/genre-folk.webp',
  'assets/brand/photography/genre-hip-hop.webp',
  'assets/brand/photography/genre-house.webp',
  'assets/brand/photography/genre-indie-alternative.webp',
  'assets/brand/photography/genre-jazz.webp',
  'assets/brand/photography/genre-latin.webp',
  'assets/brand/photography/genre-lofi.webp',
  'assets/brand/photography/genre-metal.webp',
  'assets/brand/photography/genre-pop.webp',
  'assets/brand/photography/genre-reggae.webp',
  'assets/brand/photography/genre-rnb-soul.webp',
  'assets/brand/photography/genre-rock.webp',
  'assets/brand/photography/genre-soundtrack.webp',
  'assets/brand/photography/genre-techno.webp',
  'assets/brand/photography/genre-world-music.webp',
  'assets/brand/photography/hero-banner-01.webp',
  'assets/brand/photography/playlist-chill-vibes.webp',
  'assets/brand/photography/playlist-deep-feelings.webp',
  'assets/brand/photography/playlist-energy.webp',
  'assets/brand/photography/playlist-indie-hits.webp',
  'assets/brand/photography/playlist-love-mood.webp',
  'assets/brand/photography/playlist-morning-vibes.webp',
  'assets/brand/photography/playlist-new-releases.webp',
  'assets/brand/photography/playlist-night-drive.webp',
  'assets/brand/photography/profile-studio-microphone.webp',
].map(path=>new URL(path,self.registration.scope).href)]);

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
  if(request.destination==='image'&&artwork.has(request.url)) {
    event.respondWith((async()=>{
      const cache=await caches.open(version);
      const existing=await cache.match(request);
      if(existing)return existing;
      const response=await fetch(request);
      if(response.status===200&&!response.redirected&&response.headers.get('Content-Type')?.startsWith('image/'))
        await cache.put(request,response.clone()).catch(()=>{});
      return response;
    })());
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
