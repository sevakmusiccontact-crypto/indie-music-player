(() => {
  const words = key => window.indieWorkspaceCopy[key]?.[({ru:0,fr:1,es:2})[document.documentElement.lang]] || key;
  function elem(tag,text,attributes={}) {
    const element=document.createElement(tag);
    if(text!=null)element.textContent=text;
    for(const [key,value] of Object.entries(attributes))element.setAttribute(key,value);
    return element;
  }
  function button(text,action) {
    const control=elem('button',words(text),{type:'button'});
    control.addEventListener('click',action);
    return control;
  }
  const unwrap=response=>{if(response.error)throw response.error;return response.data;};

  window.createIndieCatalog=function ({client,apiUrl,audio,getUser,showView,notify,openAuth,renderFeaturedLibrary}) {
    const home=document.getElementById('publishedHome');
    const search=document.getElementById('publishedSearch');
    const legacySearch=document.getElementById('searchResults');
    const artists=document.getElementById('publishedArtists');
    const library=document.getElementById('accountLibrary');
    const detail=document.getElementById('catalogView');
    const title=detail.querySelector('h1');
    const body=detail.querySelector('.catalog-layout');
    const now=document.querySelector('.now');
    const like=document.getElementById('like');
    let enabled=false, active=null, actorVersion=0, sourceVersion=0, currentDetail=null, detailVersion=0, searchVersion=0;
    let searchTimer, stallTimer, playing=null, saved=false, playlistId=null, libraryMode='favorites', libraryVersion=0;
    let elapsed=0,lastPosition=null,lastAttempt=0,processing=false,queue=[],pending=null,collection=null;
    const parameters=['release','artist','genre'];
    let initialRoute=true;
    let flowActive=false, flowTracks=[], flowRevision=0;
    const flowCard=document.querySelector('.flow-preview');
    const flowImage=flowCard.querySelector('img');
    const flowTitle=flowCard.querySelector('b');
    const flowArtist=flowCard.querySelector('small');
    const featured={track:{id:null,title:flowTitle.textContent},row:{artist_name:'SEVAK'}};
    let shownFlowTrack;
    function flowItem() {
      if(!playing&&audio.hasAttribute('src'))return featured;
      return flowTracks.find(item=>item.track.id===playing?.track.id)||flowTracks[0]||featured;
    }
    function paintFlow() {
      const item=flowItem();
      if(shownFlowTrack!==item.track.id) {
        shownFlowTrack=item.track.id;
        flowTitle.textContent=item.track.title;
        flowArtist.textContent=item.row.artist_name;
        flowImage.alt='';
        if(item===featured)flowImage.src='cover.jpg';
        else {
          flowImage.removeAttribute('src');
          setCover(flowImage,item.row,()=>shownFlowTrack===item.track.id);
        }
      }
      document.dispatchEvent(new Event('indie-flow-state'));
    }
    async function refreshFlow(rows) {
      const version=++flowRevision;
      const releases=rows.slice();
      try {
        for(let offset=rows.length;(active==='flow'||flowActive)&&offset>0&&offset%24===0&&offset<=10000;offset+=24) {
          const page=await query({page_offset:offset});
          releases.push(...page);
          if(page.length<24)break;
        }
        if(version!==flowRevision)return;
        const unique=new Map();
        for(const row of releases)for(const track of row.tracks||[]) {
          if(track.id&&!unique.has(track.id))unique.set(track.id,{track,row});
        }
        flowTracks=[...unique.values()];
        if(flowActive)syncQueue();
        paintFlow();
      } catch { /* Preserve the previous queue when a refresh fails. */ }
    }
    function flowSequence(){
      const items=[...flowTracks,featured];
      if(playing&&!items.some(item=>item.track.id===playing.track.id))return queue;
      return items;
    }
    function playFeatured(sequence=[featured],fromFlow=false) {
      if(radio)resetPlayback();
      if(!playing&&audio.hasAttribute('src')&&!pending) {
        if(audio.paused)void audio.play().catch(()=>error('Track unavailable.'));
        else audio.pause();
        return;
      }
      resetPlayback();
      queue=sequence;
      flowActive=fromFlow;
      now.querySelector('b').textContent=featured.track.title;
      now.querySelector('small').textContent='SEVAK · Single';
      now.querySelector('img').src='cover.jpg';
      audio.src='aida.mp3';
      syncDockVisibility();
      syncQueue();
      paintFlow();
      void audio.play().catch(()=>error('Track unavailable.'));
    }
    function toggleFlow() {
      if(cancelPending())return;
      const item=flowItem();
      const sequence=flowSequence();
      if(item===featured)playFeatured(sequence,true);
      else if(playing?.track.id===item.track.id)playTrack(item.track,item.row);
      else void start(item,sequence,true);
    }
    const rpc=async(name,args)=>unwrap(await client.rpc(name,args));
    const loggedIn=()=>!!getUser();
    const error=(message='The operation could not be completed.')=>notify(words(navigator.onLine===false?'Connection unavailable. Check your internet connection.':message));
    const query=(params={})=>rpc('indie_catalog',params);
    const coverRequests=new Map();
    function setCover(image,row,isCurrent=()=>true) {
      const path=row.cover_path;
      if(!path)return;
      let retried=false;
      const load=()=>{
        if(!isCurrent())return;
        let request=coverRequests.get(path);
        if(!request){
          request=client.storage.from('covers').createSignedUrl(path,180)
            .finally(()=>coverRequests.delete(path));
          coverRequests.set(path,request);
        }
        request.then(({data})=>{
          if(!isCurrent())return;
          if(data?.signedUrl)image.src=data.signedUrl;
          else retry();
        }).catch(retry);
      };
      function retry(){
        if(retried||!isCurrent())return;
        retried=true;
        load();
      }
      image.onerror=retry;
      load();
    }
    function setLike(value) {
      saved=value;
      like.setAttribute('aria-pressed',String(value));
    }
    async function updateLike() {
      const owner=getUser()?.id;
      const track=playing?.track.id;
      if(!enabled||!owner)return;
      try {
        const value=track?!!unwrap(await client.from('favorites').select('track_id').eq('user_id',owner).eq('track_id',track).maybeSingle()):
          await rpc('indie_featured_favorite');
        if(owner!==getUser()?.id||track!==playing?.track.id)return;
        setLike(value);
        if(!track)renderFeaturedLibrary(value);
      } catch { /* A failed read preserves the existing indicator. */ }
    }
    async function toggleFavorite() {
      const owner=getUser()?.id;
      if(!owner) { openAuth();return; }
      if(processing)return;
      processing=true;like.disabled=true;
      const track=playing?.track.id,next=!saved;
      try {
        if(track) {
          const table=client.from('favorites');
          if(next)unwrap(await table.insert({user_id:owner,track_id:track}));
          else unwrap(await table.delete().eq('user_id',owner).eq('track_id',track));
        } else {
          await rpc('indie_featured_favorite',{wanted:next});
        }
        if(owner!==getUser()?.id||track!==playing?.track.id)return;
        setLike(next);
        if(!track)renderFeaturedLibrary(next);
        if(active==='library')void renderLibrary();
      } catch { error(); }
      finally { processing=false;like.disabled=false; }
    }
    function cancelPending() {
      if(!pending)return false;
      sourceVersion++;
      pending=null;
      audio.pause();
      syncQueue();
      return true;
    }
    let radio=null;
    const radioStatus=document.getElementById('radioStatus');
    const radioButton=document.getElementById('radioConnect');
    function radioState(status){
      radioStatus.dataset.status=status;
      radioStatus.textContent=words(status);
      radioButton.querySelector('span').textContent=words(radio&&!radio.blocked?'Disconnect':'Connect');
      radioButton.setAttribute('aria-pressed',String(!!radio&&!radio.blocked));
      document.getElementById('radioArtist').querySelector('span').textContent=words('Artist page');
      document.body.classList.toggle('radio-playing',!!radio);
      document.body.classList.toggle('radio-live',status==='ON AIR'&&!audio.paused);
      const info=now.querySelector('div');
      info.dataset.station=radio?'INDIE ONE · '+words(status):'';
      info.dataset.air=words('Now on air');
      document.getElementById('radioArtist').hidden=!radio||!playing;
      document.getElementById('repeat').disabled=!!radio;
      document.getElementById('profileRepeat').disabled=!!radio;
      document.getElementById('seek').disabled=!!radio||!Number.isFinite(audio.duration);
    }
    function clearRadio(){
      if(!radio)return;
      clearTimeout(radio.timer);
      radio=null;
      audio.loop=document.getElementById('repeat').getAttribute('aria-pressed')==='true';
      radioState('Disconnected');
    }
    function resetPlayback() {
      clearRadio();
      pending=null;
      sourceVersion++;
      flowActive=false;
      playing=null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      syncDockVisibility();
      now.querySelector('b').textContent='';
      now.querySelector('small').textContent='';
      now.querySelector('img').removeAttribute('src');
      queue=[];
      syncQueue();
      paintFlow();
      syncPlayControls();
      void updateLike();
    }
    async function media(trackId) {
      return unwrap(await client.functions.invoke('catalog-playback?track='+encodeURIComponent(trackId),{method:'POST'}));
    }
    function playTrack(track,row,sequence) {
      if(radio)resetPlayback();
      if(cancelPending()&&playing?.track.id===track.id)return;
      if(playing?.track.id===track.id) {
        if(audio.paused)void resume();else audio.pause();
        return;
      }
      return start({track,row},sequence||tracksOf([row]),false);
    }
    function deadline(task) {
      let timer;
      const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Timeout')),15000);});
      return Promise.race([task,limit]).finally(()=>clearTimeout(timer));
    }
    async function start(item,sequence,fromFlow,direction=1,remaining=sequence.length,position=null) {
      if(radio)resetPlayback();
      if(item===featured) {
        playFeatured(sequence,fromFlow);
        return;
      }
      if(!loggedIn()) {cancelPending();error('Sign in to play catalog tracks.');openAuth();return;}
      const {track}=item;
      let {row}=item;
      const attempt=++sourceVersion,owner=getUser()?.id;
      const valid=()=>sourceVersion===attempt&&owner===getUser()?.id;
      pending={...item,sequence,fromFlow};
      syncQueue();
      audio.pause();
      try {
        if(!row){
          const [release]=await deadline(query({release:track.release_id}));
          if(!valid())return;
          if(!release?.tracks.some(entry=>entry.id===track.id))throw new Error('Unavailable');
          row=release;
        }
        const source=await deadline(media(track.id));
        if(!valid())return;
        const url=new URL(source.url,apiUrl).href;
        const renewal=playing?.track.id===track.id&&position!==null;
        playing={track,row,owner,ticket:source.ticket,expires:Date.now()+175000,remaining,direction,renewed:position!==null};
        flowActive=fromFlow;
        queue=sequence;
        paintFlow();
        if(!renewal){elapsed=0;lastAttempt=0;}
        lastPosition=null;
        now.querySelector('b').textContent=track.title;
        now.querySelector('small').textContent=row.artist_name+' · '+row.title;
        const image=now.querySelector('img');
        image.removeAttribute('src');
        setCover(image,row,()=>playing?.track.id===track.id);
        setLike(false);
        audio.src=url;
        syncDockVisibility();
        syncQueue();
        if(position>0)audio.addEventListener('loadedmetadata',()=>{
          if(valid()&&audio.duration>position)audio.currentTime=position;
        },{once:true});
        syncPlayControls();
        void updateLike();
        await deadline(audio.play());
        if(valid()){pending=null;syncQueue();}
      } catch (failure) {
        if(!valid())return;
        pending=null;
        syncQueue();
        const status=failure?.context?.status;
        if(failure?.name==='NotAllowedError'||failure?.name==='AbortError'||status===401||status===429||navigator.onLine===false) {
          error('Playback could not start. Press Play to retry.');
          return;
        }
        error('Track unavailable.');
        skip(item,sequence,fromFlow,direction,remaining);
      }
    }
    function skip(item,sequence,fromFlow,direction,remaining) {
      const index=sequence.findIndex(entry=>entry.track.id===item.track.id);
      const next=index+direction;
      const target=sequence[next];
      if(remaining>1&&target)void start(target,sequence,fromFlow,direction,remaining-1);
      else audio.pause();
    }
    function renew() {
      if(!playing||pending)return;
      return start(playing,queue,flowActive,playing.direction,playing.remaining,audio.currentTime);
    }
    async function resume() {
      if(radio)return syncRadio();
      if(!playing||pending)return;
      if(audio.error||Date.now()>=playing.expires)return renew();
      try {await audio.play();}
      catch {error('Playback could not start. Press Play to retry.');}
    }
    function cursor(){
      const fromFlow=pending?.fromFlow??flowActive;
      const sequence=pending?.sequence??(fromFlow?flowSequence():queue);
      const position=sequence.findIndex(item=>item.track.id===(pending?.track.id??playing?.track.id??null));
      return {sequence,position,fromFlow};
    }
    function syncQueue(){
      const {sequence,position}=cursor();
      document.getElementById('prev').disabled=position<=0;
      document.getElementById('next').disabled=position<0||position>=sequence.length-1;
      document.dispatchEvent(new Event('indie-queue'));
    }
    function moveTrack(direction) {
      if(radio)return false;
      const {sequence,position,fromFlow}=cursor();
      const target=sequence[position+direction];
      if(position<0||!target)return false;
      void start(target,sequence,fromFlow,direction);
      return true;
    }
    audio.addEventListener('seeking',()=>{lastPosition=null;});
    for(const event of ['pause','playing','timeupdate','emptied','ended','error'])
      audio.addEventListener(event,()=>clearTimeout(stallTimer));
    audio.addEventListener('waiting',()=>{
      clearTimeout(stallTimer);
      if(!playing||pending||audio.paused)return;
      const current=playing;
      stallTimer=setTimeout(()=>{
        if(current!==playing||pending||audio.paused||audio.readyState>=3)return;
        if(radio){radioRetry();return;}
        if(navigator.onLine===false)error('Connection unavailable. Check your internet connection.');
        else if(!current.renewed&&Date.now()>=current.expires)void renew();
        else skip(current,queue,flowActive,current.direction,current.remaining);
      },15000);
    });
    audio.addEventListener('error',()=>{
      if(radio){radioRetry();return;}
      if(!playing||pending||!audio.error)return;
      if(navigator.onLine===false)error('Connection unavailable. Check your internet connection.');
      else if(!playing.renewed&&Date.now()>=playing.expires)void renew();
      else skip(playing,queue,flowActive,playing.direction,playing.remaining);
    });
    audio.addEventListener('ended',()=>{if(radio)void syncRadio();else if(!pending&&!audio.loop)moveTrack(1);});
    audio.addEventListener('timeupdate',()=>{
      if(!playing?.ticket||audio.paused||audio.seeking)return;
      const position=audio.currentTime;
      if(lastPosition!==null&&position-lastPosition>0&&position-lastPosition<2)
        elapsed+=(position-lastPosition)/Math.max(1,audio.playbackRate);
      lastPosition=position;
      const interval=elapsed>=30?5:10;
      if(elapsed<10||elapsed-lastAttempt<interval)return;
      const request=playing,ticket=request.ticket;
      lastAttempt=elapsed;
      void rpc('indie_complete_listen',{ticket}).then(accepted=>{
        if(accepted&&playing===request) {
          request.ticket=null;
          if(active==='library'&&libraryMode==='history')void renderLibrary();
        }
      }).catch(()=>{});
    });

    function includeFeatured(id,sequence){
      const control=document.getElementById(id);
      if(!control)return;
      sequence.unshift(featured);
      control.onclick=()=>playFeatured(sequence);
    }
    function tracksOf(rows){
      return rows.flatMap(row=>row.tracks.map(track=>({track,row})));
    }
    function card(row,sequence) {
      const box=elem('article',null,{class:'track-card'});
      if(row.cover_path) {
        const image=elem('img',null,{alt:'',loading:'lazy'});
        setCover(image,row);
        box.append(image);
      }
      const copy=elem('div',null,{class:'track-meta'});
      copy.append(elem('b',row.title),elem('small',row.artist_name+' · '+words(({single:'Single',album:'Album'})[row.release_type]||'EP')));
      box.append(copy);
      if(row.tracks.length)box.append(playControl(row,row.tracks[0],'release',sequence));
      box.append(button('Open release',()=>void openDetail({release:row.id})));
      return box;
    }
    function tile(row,sequence) {
      const box=elem('article',null,{class:'catalog-tile'});
      const art=button(row.title,()=>void openDetail({release:row.id}));
      art.className='catalog-art';
      const image=elem('img',null,{alt:'',loading:'lazy'});
      setCover(image,row);
      art.replaceChildren(image);
      art.setAttribute('aria-label',row.title);
      const name=button(row.title,()=>void openDetail({release:row.id}));
      const artist=button(row.artist_name,()=>void openDetail({artist:row.artist_id}));
      name.textContent=row.title;
      artist.textContent=row.artist_name;
      box.append(art,name,artist);
      if(row.tracks.length)box.append(playControl(row,row.tracks[0],'release',sequence));
      return box;
    }
    function list(target,releases,emptyMessage) {
      const sequence=tracksOf(releases);
      target.replaceChildren(...releases.map(row=>tile(row,sequence)));
      if(!releases.length&&emptyMessage)target.append(elem('p',words(emptyMessage)));
    }
    function appendPage(target,rows,filter,offset,isCurrent,sequence=[]) {
      sequence.push(...tracksOf(rows));
      if(queue===sequence)syncQueue();
      if(filter.genre){
        for(const row of rows){
          const group=elem('section',null,{class:'catalog-songs'});
          const heading=button(row.artist_name+' · '+row.title,()=>void openDetail({release:row.id}));
          heading.textContent=row.artist_name+' · '+row.title;
          group.append(heading,...row.tracks.map(track=>song(row,track,false,sequence)));
          target.append(group);
        }
        void loadDurations(rows);
      }else target.append(...rows.map(row=>card(row,sequence)));
      if(rows.length<24||offset>=10000)return;
      const next=button('Load more',async()=>{
        next.disabled=true;
        try {
          const start=offset+rows.length;
          const result=await query({...filter,page_offset:start});
          const page=filter.genre?result.filter(row=>row.genres?.some(genre=>genre.slug===filter.genre)&&row.tracks?.length):result;
          if(!isCurrent())return;
          next.remove();
          appendPage(target,page,filter,start,isCurrent,sequence);
        } catch {
          if(isCurrent())error();
        } finally {next.disabled=false;}
      });
      target.append(next);
    }
    const themes={
      'Love Mood':['love','romance','romantic','love-songs'],
      'Chill Vibes':['chill','chillout','chill-out','ambient','lofi'],
      'Night Drive':['night-drive','night-driving'],
      'Energy':['energy','workout','high-energy'],
      'Deep Feelings':['deep-feelings','emotional'],
      'Morning Vibes':['morning','morning-vibes','morning-music']
    };
    const collectionTracks=document.getElementById('collectionTracks');
    const collectionPlay=document.getElementById('collectionPlay');
    const count=document.getElementById('collectionCount');
    const empty=document.querySelector('.playlist-empty');
    function renderCollection(){
      if(!collection)return;
      const {name,items,message}=collection;
      collectionTracks.replaceChildren();
      collectionPlay.replaceChildren();
      count.textContent=message?words(message):words('Tracks count')+' · '+items.length;
      empty.hidden=!!message||items.length>0;
      if(!items.length)return;
      const main=button('',()=>{
        if(matchesPlayer(main))void playTrack(playing.track,playing.row);
        else void start(items[0],items,false);
      });
      main.dataset.playTrack=items[0].track.id;
      main.dataset.collection=name;
      main.dataset.title=name;
      main.sequence=items;
      main.className='primary catalog-main-play';
      collectionPlay.append(main);
      paintPlayControl(main);
      for(const item of items){
        const {row,track}=item;
        const line=elem('article',null,{class:'catalog-song'});
        const image=elem('img',null,{class:'catalog-thumb',loading:'lazy',alt:''});
        setCover(image,row);
        const info=elem('div');
        info.append(elem('strong',track.title),elem('small',row.artist_name));
        const play=button('',()=>{
          if(matchesPlayer(play))void playTrack(track,row);
          else void start(item,items,false);
        });
        play.dataset.playTrack=track.id;
        play.dataset.title=track.title;
        play.className='catalog-play';
        paintPlayControl(play);
        line.append(image,info,play);
        collectionTracks.append(line);
      }
    }
    async function openCollection(name){
      const request=collection={name,items:[],message:'Loading tracks…'};
      renderCollection();
      try {
        const rows=await query();
        for(let offset=rows.length;offset>0&&offset%24===0&&offset<=10000;offset+=24){
          const page=await query({page_offset:offset});
          if(request!==collection||active!=='playlist')return;
          rows.push(...page);
          if(page.length<24)break;
        }
        const items=[];
        for(const row of rows){
          const genres=row.genres?.map(genre=>genre.slug)||[];
          for(const track of row.tracks||[]){
            if(name==='New Releases'||themes[name]?.some(tag=>genres.includes(tag))||
              (name==='Indie Hits'&&Number.isSafeInteger(track.listen_count)&&track.listen_count>0))
              items.push({track,row});
          }
        }
        if(name==='Indie Hits')items.sort((a,b)=>b.track.listen_count-a.track.listen_count);
        request.items=items;
        request.message=null;
      } catch {request.message='Could not load tracks.';}
      if(request===collection)renderCollection();
    }
    async function refreshHome() {
      if(!client)return;
      try {
        const rows=await query();
        enabled=true;
        void refreshFlow(rows);
        home.hidden=!rows.length;
        list(home.querySelector('.catalog-layout'),rows.slice(0,8));
        const artistCatalog=new Map(rows.map(row=>[row.artist_id,row.artist_name]));
        artists.hidden=!artistCatalog.size;
        artists.replaceChildren(...[...artistCatalog].map(([artist,name])=>{
          const row=elem('article',null,{class:'track-card'});
          row.append(elem('b',name),button('Open artist',()=>void openDetail({artist})));
          return row;
        }));
        if(initialRoute) {
          initialRoute=false;
          const route=readRoute();
          if(route)void openDetail(route,false);
        }
        if(loggedIn())void updateLike();
      } catch { /* An unavailable migration keeps the existing featured catalog. */ }
    }
    async function refreshSearch() {
      const value=document.getElementById('searchInput').value.trim();
      const revision=++searchVersion;
      legacySearch.hidden=false;search.hidden=true;
      if(!enabled||!value)return;
      try {
        const rows=await query({search_text:value});
        if(revision!==searchVersion)return;
        if(rows.length) {
          search.hidden=false;
          if(!legacySearch.querySelector('.track-card'))legacySearch.hidden=true;
          search.replaceChildren();
          const sequence=[];
          includeFeatured('searchPlay',sequence);
          appendPage(search,rows,{search_text:value},0,()=>revision===searchVersion,sequence);
        }
      } catch { if(revision===searchVersion)error(); }
    }
    const groupedGenres={
      acoustic:'acoustic-folk',folk:'acoustic-folk',jazz:'jazz-blues',blues:'jazz-blues',
      rock:'rock-alternative','indie-alternative':'indie','dance-edm':'dance'
    };
    const genreNames={
      'acoustic-folk':'Acoustic / Folk','jazz-blues':'Jazz / Blues',
      'rock-alternative':'Rock / Alternative',indie:'Indie',dance:'Dance'
    };
    window.indieOpenGenre=slug=>openDetail({genre:groupedGenres[slug]||slug});
    async function changeFollow(artist,following,target) {
      if(!loggedIn()){openAuth();return;}
      const owner=getUser().id;
      target.disabled=true;
      try {
        const query=client.from('artist_follows');
        if(following)unwrap(await query.delete().eq('user_id',owner).eq('artist_id',artist));
        else unwrap(await query.insert({user_id:owner,artist_id:artist}));
        if(getUser()?.id===owner&&currentDetail?.artist===artist)void renderDetail();
      } catch {error();}
      finally {target.disabled=false;}
    }
    async function portrait(artist,holder) {
      const show=url=>{
        const image=elem('img',null,{src:url,alt:''});
        image.onload=()=>holder.replaceChildren(image);
      };
      try {
        const data=unwrap(await client.from('artists').select('avatar_url').eq('id',artist).maybeSingle());
        if(data?.avatar_url) {
          const url=new URL(data.avatar_url);
          if(url.origin===new URL(apiUrl).origin&&url.pathname.startsWith('/storage/v1/object/public/')) {
            show(url.href);
            return;
          }
        }
        if(!loggedIn())return;
        const own=(await rpc('indie_my_artists')).find(item=>item.id===artist);
        if(own?.portrait_path) {
          const signed=unwrap(await client.storage.from('artist-portraits').createSignedUrl(own.portrait_path,90));
          if(signed?.signedUrl)show(signed.signedUrl);
        }
      } catch { /* The artist initial remains visible when no readable portrait exists. */ }
    }
    function glyph(path) {
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      const shape=document.createElementNS(svg.namespaceURI,'path');
      shape.setAttribute('d',path);
      svg.append(shape);
      return svg;
    }
    function matchesPlayer(control) {
      if(!playing)return false;
      if(control.dataset.collection)return control.sequence.some(item=>item.track.id===playing.track.id);
      if(control.dataset.playArtist)return playing.row.artist_id===control.dataset.playArtist;
      if(control.dataset.playRelease)return playing.row.id===control.dataset.playRelease;
      return playing.track.id===control.dataset.playTrack;
    }
    function paintPlayControl(control) {
      const paused=audio.paused||!matchesPlayer(control);
      const text=words(paused?'Play track':'Pause');
      control.setAttribute('aria-label',text+' · '+(matchesPlayer(control)?playing.track.title:control.dataset.title));
      if(control.classList.contains('catalog-library-play')) {
        control.textContent=text;
        return;
      }
      const icon=glyph(paused?'M8 5 19 12 8 19Z':'M8 5V19M16 5V19');
      icon.setAttribute('width','19');
      icon.setAttribute('height','19');
      icon.setAttribute('stroke','currentColor');
      icon.setAttribute('stroke-width','2');
      icon.setAttribute('fill','none');
      control.replaceChildren(icon);
      if(control.classList.contains('primary'))control.append(words(paused?'Listen':'Pause'));
    }
    function syncPlayControls() {
      document.querySelectorAll('[data-play-track]').forEach(paintPlayControl);
    }
    for(const event of ['play','playing','pause','ended','emptied','error'])audio.addEventListener(event,syncPlayControls);
    function playControl(row,track,scope='track',sequence) {
      const play=button('',async()=>{
        if(matchesPlayer(play)) {
          await playTrack(playing.track,playing.row);
          return;
        }
        if(row)await playTrack(track,row,sequence);
        else await start({track,row:null},sequence,false);
      });
      play.className=!row?'catalog-library-play':scope.endsWith('-main')?'primary catalog-main-play':'catalog-play';
      if(scope==='artist-main')play.dataset.playArtist=row.artist_id;
      if(scope.startsWith('release'))play.dataset.playRelease=row.id;
      play.dataset.playTrack=track.id;
      play.dataset.title=track.title;
      paintPlayControl(play);
      return play;
    }
    async function loadDurations(rows) {
      const ids=rows.flatMap(row=>row.tracks.map(track=>track.id));
      if(!ids.length)return;
      const version=detailVersion;
      try {
        const values=unwrap(await client.from('tracks').select('id,duration_seconds').in('id',ids));
        if(version!==detailVersion)return;
        const durations=new Map(values.map(track=>[track.id,track.duration_seconds]));
        for(const span of body.querySelectorAll('[data-duration]')) {
          const seconds=durations.get(span.dataset.duration);
          if(Number.isFinite(seconds)&&seconds>0)span.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
        }
      } catch { /* Keep the unavailable duration marker when no readable value exists. */ }
    }
    function song(row,track,releasePage,sequence) {
      const line=elem('article',null,{class:'catalog-song'});
      if(!releasePage&&row.cover_path) {
        const thumb=elem('img',null,{alt:'',class:'catalog-thumb',loading:'lazy'});
        setCover(thumb,row);
        line.append(thumb);
      }
      line.append(elem('strong',track.title),elem('span','—',{'data-duration':track.id}),playControl(row,track,'track',sequence));
        const favorite=button('♡',async()=>{
          const owner=getUser()?.id;
          if(!owner){openAuth();return;}
          favorite.disabled=true;
          try {
            const table=client.from('favorites');
            const exists=!!unwrap(await table.select('track_id').eq('user_id',owner).eq('track_id',track.id).maybeSingle());
            if(owner!==getUser()?.id)return;
            if(exists)unwrap(await client.from('favorites').delete().eq('user_id',owner).eq('track_id',track.id));
            else unwrap(await client.from('favorites').insert({user_id:owner,track_id:track.id}));
            if(owner===getUser()?.id){
              paintFavorite(!exists);
              if(playing?.track.id===track.id)setLike(!exists);
            }
          } catch {error();}
          finally {favorite.disabled=false;}
        });
        const paintFavorite=value=>{
          favorite.replaceChildren(like.querySelector('svg').cloneNode(true));
          favorite.setAttribute('aria-pressed',String(value));
          favorite.setAttribute('aria-label',words(value?'Remove favorite':'Favorites'));
        };
        paintFavorite(false);
        const owner=getUser()?.id;
        if(owner)void client.from('favorites').select('track_id').eq('user_id',owner).eq('track_id',track.id).maybeSingle()
          .then(({data})=>{if(owner===getUser()?.id&&!favorite.disabled)paintFavorite(!!data);}).catch(()=>{});
        const add=button('+',()=>loggedIn()?void choosePlaylist(line,track):openAuth());
        add.replaceChildren(glyph('M3 6H15M3 11H12M3 16H10M18 11V21M13 16H23'));
        add.setAttribute('aria-label',words('Add to playlist'));
        line.append(favorite,add);
      return line;
    }
    function releaseDetail(row) {
      const hero=elem('div',null,{class:'catalog-hero'});
      const image=elem('img',null,{alt:'',class:'catalog-cover'});
      setCover(image,row);
      const info=elem('div');
      const name=button(row.artist_name,()=>void openDetail({artist:row.artist_id}));
      name.textContent=row.artist_name;
      name.className='catalog-artist-link';
      const date=row.published_at?new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium'}).format(new Date(row.published_at)):'';
      info.append(elem('h2',row.title),name,elem('p',[words(({single:'Single',album:'Album'})[row.release_type]||'EP'),
        date,...row.genres.map(genre=>genre.name)].filter(Boolean).join(' · ')));
      hero.append(image,info);
      body.append(hero,...row.tracks.map(track=>song(row,track,true)));
      const actions=elem('div',null,{class:'catalog-actions'});
      if(row.tracks.length)actions.append(playControl(row,row.tracks[0],'release-main'));
      if(row.credits?.trim()) {
        const dialog=elem('dialog',null,{class:'catalog-credits-dialog','aria-label':words('Credits')});
        const close=button('Close',()=>dialog.close());
        dialog.append(elem('h3',words('Credits')),elem('p',row.credits),close);
        const credits=button('Credits',()=>dialog.showModal());
        credits.textContent='Credits';
        credits.setAttribute('aria-haspopup','dialog');
        actions.append(credits,dialog);
      }
      info.append(actions);
      if(row.description) {
        const block=elem('details',null,{class:'catalog-credits'});
        block.append(elem('summary',words('Description')),elem('p',row.description));
        body.append(block);
      }
      syncPlayControls();
      void loadDurations([row]);
    }
    async function artistDetail(rows,filter,revision) {
      const first=rows[0], user=getUser();
      const following=user?!!unwrap(await client.from('artist_follows').select('artist_id')
        .eq('user_id',user.id).eq('artist_id',filter.artist).maybeSingle()):false;
      if(revision!==detailVersion)return;
      const hero=elem('div',null,{class:'catalog-person'});
      const photo=elem('div',Array.from(first.artist_name)[0]?.toLocaleUpperCase(),{class:'catalog-portrait'});
      void portrait(filter.artist,photo);
      const actions=elem('div',null,{class:'catalog-actions'});
      const sequence=[];
      const playable=rows.find(row=>row.tracks.length);
      if(playable) {
        actions.append(playControl(playable,playable.tracks[0],'artist-main',sequence));
      }
      actions.append(button(following?'Unfollow':'Follow',event=>void changeFollow(filter.artist,following,event.currentTarget)));
      hero.append(photo,elem('h2',first.artist_name),actions);
      const songs=elem('div',null,{class:'catalog-songs'});
      const grid=elem('div',null,{class:'catalog-tiles'});
      body.append(hero,elem('h3',words('Songs')),songs,elem('h3',words('Releases')),grid);
      function append(items) {
        sequence.push(...tracksOf(items));
        if(queue===sequence)syncQueue();
        for(const row of items) {
          songs.append(...row.tracks.map(track=>song(row,track,false,sequence)));
          grid.append(tile(row,sequence));
        }
        syncPlayControls();
        void loadDurations(items);
      }
      append(rows);
      let offset=rows.length;
      if(offset===24) {
        const more=button('Load more',async()=>{
          more.disabled=true;
          try {
            const items=await query({...filter,page_offset:offset});
            if(revision!==detailVersion)return;
            append(items);
            offset+=items.length;
            if(items.length<24||offset>=10000)more.remove();
          } catch {error();}
          finally {more.disabled=false;}
        });
        body.append(more);
      }
    }
    async function renderDetail() {
      const params=currentDetail;
      const revision=++detailVersion;
      if(!params||body.querySelector('dialog[open]'))return;
      try {
        const filter=params;
        const result=await query(filter);
        const rows=filter.genre?result.filter(row=>row.genres?.some(genre=>genre.slug===filter.genre)&&row.tracks?.length):result;
        if(revision!==detailVersion)return;
        const first=rows[0];
        title.textContent=filter.artist?first?.artist_name||words('Artists'):
          filter.release?first?.title||words('Published releases'):
          words(genreNames[filter.genre]||window.indieGenreLabel?.(filter.genre)||'Published releases');
        body.replaceChildren();
        if(!first) {body.append(elem('p',words(filter.genre?'No published tracks in this genre.':'No published releases.')));return;}
        detail.classList.toggle('catalog-detail',!!(filter.artist||filter.release));
        if(filter.artist)await artistDetail(rows,filter,revision);
        else if(filter.release)releaseDetail(first);
        else appendPage(body,rows,filter,0,()=>revision===detailVersion);
      } catch {
        if(revision===detailVersion){
          body.replaceChildren(elem('p',words('Could not load tracks.')));
          error();
        }
      }
    }
    function readRoute() {
      const queryParams=new URL(location.href).searchParams;
      for(const key of parameters)if(queryParams.has(key))return {[key]:queryParams.get(key)};
      return null;
    }
    function openDetail(params,writeRoute=true) {
      if(writeRoute) {
        const url=new URL(location.href);
        url.searchParams.delete('view');
        for(const key of parameters) {
          if(params[key])url.searchParams.set(key,params[key]);
          else url.searchParams.delete(key);
        }
        if(url.href!==location.href)history.pushState(null,'',url);
      }
      body.querySelector('dialog[open]')?.close();
      detail.classList.remove('catalog-detail');
      title.textContent=words('Published releases');
      body.replaceChildren();
      showView('catalogView',null,true);
      currentDetail=params;
      title.focus();
      return renderDetail();
    }
    const getPlaylists=async owner=>unwrap(await client.from('playlists').select('id,name').eq('user_id',owner).order('created_at'));
    async function choosePlaylist(target,track) {
      if(target.querySelector('form'))return;
      try {
        const playlists=await getPlaylists(getUser().id);
        const form=elem('form');
        if(!playlists.length){form.append(elem('p',words('No records yet.')));target.append(form);return;}
        const select=elem('select',null,{'aria-label':words('Personal playlists')});
        for(const item of playlists)select.append(elem('option',item.name,{value:item.id}));
        form.append(select,elem('button',words('Add to playlist'),{type:'submit'}));
        form.onsubmit=async event=>{
          event.preventDefault();
          try {await rpc('indie_playlist_add',{playlist:select.value,track:track.id});form.remove();notify(words('Saved.'));}
          catch {error();}
        };
        target.append(form);
      } catch {error();}
    }
    function libraryForm(parent,text,value,save) {
      const form=elem('form');
      const input=elem('input',null,{required:'',maxlength:'80','aria-label':words('Playlist name')});
      input.value=value;
      const submit=elem('button',words(text),{type:'submit'});
      form.append(input,submit);
      form.onsubmit=async event=>{
        event.preventDefault();
        if(submit.disabled||!input.value.trim())return;
        submit.disabled=true;
        try {await save(input.value.trim());await renderLibrary();}
        catch {error();}
        finally {submit.disabled=false;}
      };
      parent.append(form);
    }
    async function renderLibrary() {
      const revision=++libraryVersion,owner=getUser()?.id;
      library.hidden=!enabled||!owner;
      if(library.hidden){library.replaceChildren();document.getElementById('libraryResults').hidden=false;return;}
      try {
        const mode=libraryMode;
        const playlists=mode==='playlist'?await getPlaylists(owner):[];
        if(mode==='playlist'&&!playlists.some(item=>item.id===playlistId))playlistId=playlists[0]?.id||null;
        const rows=mode==='following'?
          unwrap(await client.from('artist_follows').select('artist_id,artists(artist_name)').eq('user_id',owner).order('created_at',{ascending:false})):
          await rpc('indie_library_tracks',{kind:mode,selected_playlist:playlistId});
        if(revision!==libraryVersion||owner!==getUser()?.id)return;
        const bar=elem('div',null,{class:'workspace-tabs'});
        for(const [kind,label] of [['favorites','Favorites'],['history','Listening history'],['playlist','Personal playlists'],['following','Followed artists']]) {
          const tab=button(label,()=>{libraryMode=kind;void renderLibrary();});
          tab.setAttribute('aria-current',String(kind===mode));bar.append(tab);
        }
        library.replaceChildren(bar);
        document.getElementById('libraryResults').hidden=mode!=='favorites'||(rows.length>0&&!document.getElementById('likedPlay'));
        if(mode==='playlist') {
          libraryForm(library,'Create playlist','',async name=>{
            const added=unwrap(await client.from('playlists').insert({user_id:owner,name}).select('id').single());playlistId=added.id;
          });
          const selected=playlists.find(item=>item.id===playlistId);
          if(selected) {
            const select=elem('select',null,{'aria-label':words('Personal playlists')});
            for(const item of playlists)select.append(elem('option',item.name,{value:item.id}));
            select.value=selected.id;
            select.onchange=()=>{playlistId=select.value;void renderLibrary();};
            library.append(select);
            libraryForm(library,'Rename playlist',selected.name,async name=>{
              unwrap(await client.from('playlists').update({name}).eq('id',selected.id).select('id').single());
            });
            library.append(button('Delete playlist',async()=>{
              if(!confirm(words('Delete this playlist?')))return;
              try {unwrap(await client.from('playlists').delete().eq('id',selected.id).select('id').single());await renderLibrary();}
              catch {error();}
            }));
          }
        }
        const sequence=rows.map(track=>({track,row:null}));
        if(mode==='favorites')includeFeatured('likedPlay',sequence);
        for(const track of rows) {
          const row=elem('article',null,{class:'workspace-entry'});
          if(mode==='following') {
            row.append(elem('strong',track.artists?.artist_name||words('Artist')));
            row.append(button('Open artist',()=>void openDetail({artist:track.artist_id})));
            row.append(button('Unfollow artist',async()=>{
              try {
                unwrap(await client.from('artist_follows').delete().eq('user_id',owner).eq('artist_id',track.artist_id));
                await renderLibrary();
              } catch {error();}
            }));
            library.append(row);
            continue;
          }
          row.append(elem('strong',track.title+' · '+track.artist_name));
          row.append(button('Open release',()=>void openDetail({release:track.release_id})));
          row.append(playControl(null,track,'track',sequence));
          if(mode==='favorites')row.append(button('Remove favorite',async()=>{
            try {
              unwrap(await client.from('favorites').delete().eq('user_id',owner).eq('track_id',track.id));
              if(playing?.track.id===track.id)setLike(false);
              await renderLibrary();
            } catch {error();}
          }));
          if(mode==='playlist')row.append(button('Remove from playlist',async()=>{
            try {unwrap(await client.from('playlist_tracks').delete().eq('playlist_id',playlistId).eq('track_id',track.id));await renderLibrary();}
            catch {error();}
          }));
          library.append(row);
        }
        if(!rows.length)library.append(elem('p',words('No records yet.')));
      } catch {if(revision===libraryVersion)error();}
    }
    async function identityChanged() {
      const version=++actorVersion;
      libraryVersion++;detailVersion++;
      if(radio&&radio.owner!==getUser()?.id||pending||playing&&playing.owner!==getUser()?.id)resetPlayback();
      if(!enabled)return;
      playlistId=null;
      library.replaceChildren();library.hidden=true;
      document.getElementById('libraryResults').hidden=false;
      setLike(false);renderFeaturedLibrary(false);
      if(enabled) {
        await updateLike();
        if(version!==actorVersion)return;
        if(active==='library')void renderLibrary();
        if(active==='catalogView')void renderDetail();
      }
    }
    window.addEventListener('popstate',()=>{
      const route=readRoute();
      if(enabled&&route)void openDetail(route,false);
      else if(active==='catalogView')showView('home',null,true);
    });
    document.addEventListener('indie-view',event=>{
      if(active==='catalogView'&&event.detail!=='catalogView') {
        detailVersion++;
        const url=new URL(location.href);
        for(const key of parameters)url.searchParams.delete(key);
        if(url.href!==location.href)history.replaceState(null,'',url);
      }
      const enteringRadio=event.detail==='radio'&&active!=='radio';
      active=event.detail;
      if(enteringRadio&&!radio&&loggedIn())connectRadio();
      syncPlayControls();
      if(active==='home'||active==='artists'||active==='flow')void refreshHome();
      if(active==='library')void renderLibrary();
    });
    document.getElementById('searchInput').addEventListener('input',()=>{
      clearTimeout(searchTimer);
      searchVersion++;
      searchTimer=setTimeout(()=>void refreshSearch(),250);
    });
    document.addEventListener('indie-language',()=>{
      syncPlayControls();
      radioState(radioStatus.dataset.status||'Disconnected');
      if(active==='playlist')renderCollection();
      if(active==='home')void refreshHome();
      if(active==='catalogView')void renderDetail();
      if(active==='library')void renderLibrary();
      if(active==='search')void refreshSearch();
    });
    setInterval(()=>{
      if(document.hidden)return;
      if(active==='home'||active==='flow'||flowActive||!active)void refreshHome();
      if(active==='catalogView'&&currentDetail)void renderDetail();
      if(active==='search')void refreshSearch();
    },45000);
    void refreshHome();
    window.indieOpenArtist=artist=>openDetail({artist});
    function openLibrary(mode) {
      libraryMode=mode;
      showView('library',mode==='favorites'?document.querySelector('.nav [data-favorites]'):null,true);
    }
    // The server selects the track. Local monotonic time only measures elapsed time.
    function radioRetry(){
      if(!radio||radio.blocked)return;
      clearTimeout(radio.timer);
      radio.request++;
      audio.pause();
      radioState('Reconnecting');
      if(navigator.onLine!==false)radio.timer=setTimeout(syncRadio,10000);
    }
    async function syncRadio(){
      if(!radio||radio.blocked)return;
      const session=radio;
      const request=++session.request;
      const current=()=>radio===session&&session.request===request&&getUser()?.id===session.owner;
      clearTimeout(session.timer);
      if(navigator.onLine===false){radioRetry();return;}
      const sent=performance.now();
      try {
        const result=unwrap(await deadline(client.functions.invoke('catalog-playback?radio=indie-one',{method:'POST'})));
        if(!current())return;
        if(result.state==='off_air'){resetPlayback();radioState('Off air');return;}
        if(result.state==='transition'){
          audio.pause();
          session.timer=setTimeout(syncRadio,800);
          return;
        }
        const received=performance.now();
        const server=Date.parse(result.server_time)+(received-sent)/2;
        const start=Date.parse(result.starts_at);
        const end=Math.min(Date.parse(result.ends_at),Date.parse(result.expires_at));
        if(result.state!=='on_air'||!Number.isFinite(result.ttl)||result.ttl<=0||!Number.isFinite(server-start)||!Number.isFinite(end-server)||end<=server||server<start)
          throw new Error('Invalid slot');
        const offset=()=>Math.max(0,(server-start+performance.now()-received)/1000);
        const nextCheck=Math.min(30000,end-server,Math.max(1000,result.ttl*1000-4000));
        session.timer=setTimeout(syncRadio,nextCheck);
        session.offset=offset;
        if(session.slot===result.starts_at&&playing?.track.id===result.track_id&&
          !audio.error&&!audio.ended&&performance.now()<session.expires-3000){
          if(Math.abs(audio.currentTime-offset())>1)audio.currentTime=offset();
          if(audio.paused)await audio.play();
          return;
        }
        session.slot=result.starts_at;
        session.expires=received+result.ttl*1000;
        const track={id:result.track_id,title:result.title};
        const row={artist_name:result.artist,artist_id:result.artist_id,title:result.album,cover_path:result.cover_path};
        playing={track,row,owner:session.owner,ticket:result.ticket};
        elapsed=0;lastPosition=null;lastAttempt=0;
        now.querySelector('b').textContent=track.title;
        now.querySelector('small').textContent=row.artist_name;
        const image=now.querySelector('img');
        image.removeAttribute('src');
        setCover(image,row,()=>current()||radio===session&&playing?.track.id===track.id);
        document.getElementById('radioArtist').hidden=false;
        audio.src=new URL(result.url,apiUrl).href;
        audio.addEventListener('loadedmetadata',()=>{
          if(current()&&offset()<audio.duration)audio.currentTime=offset();
        },{once:true});
        syncDockVisibility();syncQueue();syncPlayControls();
        setLike(false);void updateLike();
        await deadline(audio.play());
      }catch(failure){
        if(!current())return;
        if(failure.name==='NotAllowedError'){
          clearTimeout(session.timer);
          session.blocked=true;
          radioState('Tap to listen');
          return;
        }
        if([401,403].includes(failure.context?.status)){
          resetPlayback();error('Playback could not start. Press Play to retry.');
        }else radioRetry();
      }
    }
    function connectRadio(){
      if(!loggedIn()){openAuth();return;}
      resetPlayback();
      radio={owner:getUser().id,request:0};
      audio.loop=false;
      radioState('Connecting');
      void syncRadio();
    }
    radioButton.onclick=()=>{
      if(radio?.blocked){
        const session=radio;
        session.blocked=false;
        radioState('Connecting');
        // Play inside the user gesture before any asynchronous network operation.
        if(performance.now()>=session.expires||audio.error){void syncRadio();return;}
        if(audio.readyState>=1&&session.offset()<audio.duration)audio.currentTime=session.offset();
        audio.play().then(()=>{if(radio===session)void syncRadio();}).catch(()=>{
          if(radio===session){session.blocked=true;radioState('Tap to listen');}
        });
      }else if(radio)resetPlayback();
      else connectRadio();
    };
    document.getElementById('radioArtist').onclick=()=>{if(radio&&playing)void openDetail({artist:playing.row.artist_id});};
    audio.addEventListener('playing',()=>{if(radio&&!audio.paused)radioState('ON AIR');});
    for(const event of ['waiting','ended','emptied'])audio.addEventListener(event,()=>{
      if(radio&&!radio.blocked)radioState('Connecting');
    });
    audio.addEventListener('pause',()=>{if(radio&&!radio.blocked)radioState('Reconnecting');});
    window.addEventListener('offline',radioRetry);
    window.addEventListener('online',()=>{if(radio)void syncRadio();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&radio)void syncRadio();});
    radioState('Disconnected');
    syncQueue();
    return {detailRoute:()=>currentDetail,restoreDetail:openDetail,isRadio:()=>!!radio,playFeatured,openCollection,cancelPending,identityChanged,toggleFavorite,moveTrack,resume,resetPlayback,openLibrary,toggleFlow,
      mediaInfo:()=>playing?{title:playing.track.title,artist:playing.row.artist_name,album:playing.row.title}:null,
      isFlowActive:()=>flowActive, isFlowPlaying:()=>!audio.paused&&flowItem().track.id===(playing?.track.id??null),
      isEnabled:()=>enabled, isCatalogTrack:()=>!!playing};
  };
})();
