(() => {
  const roles = {owner:'Owner', administrator:'Admin', moderator:'Moderator', artist:'Artist', listener:'Listener'};
  const statusLabels = {draft:'Drafts', pending:'Pending', published:'Published', rejected:'Rejected',
    approved:'Verified', open:'Open', closed:'Closed', report:'Report', support:'Support'};
  const releaseTypes={single:'Single',ep:'EP',album:'Album'};
  const founderFields='id,artist_id,title,release_type,status,credits,cover_path,tracks(id,title,track_number,audio_path,duration_seconds),release_genres(genre_id)';
  const localeIndex = {ru:0,fr:1,es:2};
  const label = key => window.indieWorkspaceCopy[key]?.[localeIndex[document.documentElement.lang]] || key;
  function node(tag, text, attributes = {}) {
    const result = document.createElement(tag);
    if (text != null) result.textContent = text;
    for (const [key, value] of Object.entries(attributes)) result.setAttribute(key, value);
    return result;
  }
  const button = (text, action, primary = false) => {
    const item = node('button',label(text),{type:'button',class:primary?'primary':''});
    item.addEventListener('click',action);
    return item;
  };
  function field(form, title, type = 'text', attributes = {}, value) {
    const control = node(type==='textarea'||type==='select'?type:'input',null,
      type==='textarea'||type==='select'?attributes:{type,...attributes});
    if (value != null) control.value = value;
    const wrap = node('label',label(title));
    wrap.append(control);
    form.append(wrap);
    return control;
  }
  function options(control, choices, selected = []) {
    for (const [value,text] of choices) {
      const opt = node('option',text,{value});
      opt.selected = selected.map(String).includes(String(value));
      control.append(opt);
    }
  }
  function statusText(value) { return label(statusLabels[value] || value); }

  window.createIndieWorkspaces = function ({client, getUser, openAuth, openPassword, showView, openProfile, mainAudio}) {
    const view=document.getElementById('workspaceView');
    const title=view.querySelector('h1');
    const logo=view.querySelector('img');
    function homeLogo(image){
      image.setAttribute('role','button');
      image.dataset.label='Back to home';
      image.setAttribute('aria-label',document.getElementById('sectionHome').getAttribute('aria-label'));
      image.tabIndex=0;
      image.onclick=()=>showView('home',null,true);
      image.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();image.click();}};
      return image;
    }
    homeLogo(logo);
    const tabs=view.querySelector('.workspace-tabs');
    const panel=view.querySelector('.workspace-content');
    const banner=view.querySelector('.workspace-banner');
    const status=view.querySelector('[role=status]');
    const adminLink=document.getElementById('workspaceAdmin');
    const adminBrand=document.getElementById('adminBrand');
    const studioLink=document.getElementById('profileStudio');
    const membership=document.getElementById('profileMembership');
    const securityLink=document.getElementById('workspaceSecurity');
    const supportLink=document.getElementById('workspaceSupport');
    let active, section, requestedScreen, page=0, generation=0, loading=false;
    let access=null;
    let editingRelease=null, activeArtistId=null;
    const drafts=new Map();
    window.addEventListener('beforeunload',event=>{
      if([...drafts.values()].some(state=>state.dirty||state.busy))event.preventDefault();
    });

    const showLink = (link, visible) => { link.hidden=link.parentElement.hidden=!visible; };
    const paintMembership=()=>{membership.textContent=label(access?.roles.includes('owner')?'INDIE MUSIC OWNER':'INDIE MUSIC MEMBER');};
    const announce = key => { status.textContent=label(key); };
    const errorMessage = error => error?.message==='Invalid artist photo.'?'Invalid artist photo.':({
      '54000':'Too many feedback requests. Try again later.',
      '42501':error?.message==='Fresh TOTP verification required'?'Enter a fresh authenticator code and try again.':'Access denied.',
      radio_input:'Check the rights basis, territory and UTC expiry.',
      founder_totp:'Authenticator verification failed. Try a current code.',
      founder_input:'Complete the rights declaration and enter a six-digit code.'
    })[error?.code] || 'The operation could not be completed.';
    const unwrap = result => { if(result.error) throw result.error; return result.data; };
    const rpc=async (name,args) => unwrap(await client.rpc(name,args));
    const icon=kind=>window.indieDashboardIcon(kind);
    const workspaceLogo=kind=>'assets/brand/logos/'+(kind==='admin'?'indie-admin-transparent.png':'indie-studio-transparent.svg');
    const go=(next,release=null)=>{
      if([...drafts.values()].some(state=>state.busy))return;
      if(next==='upload'&&!release) {
        for(const [key,state] of drafts) {
          // A persisted draft remains addressable by ID. A fresh wizard can choose another artist.
          if(key.startsWith('new:')&&state.release.id)drafts.delete(key);
        }
      }
      section=next;
      editingRelease=release;
      if(release)activeArtistId=release.artist_id;
      page=0;
      void render();
    };
    function dashboardBox(target,caption,mark) {
      const box=node('section',null,{class:'dashboard-box'});
      const heading=node('h2',null);
      heading.append(icon(mark),node('span',label(caption)));
      box.append(heading);
      target.append(box);
      return box;
    }
    function shortcuts(target,items) {
      const grid=node('div',null,{class:'dashboard-shortcuts'});
      for(const [id,text,run] of items){
        const control=button(text,run||(()=>go(id)));
        control.prepend(icon(id));
        grid.append(control);
      }
      target.append(grid);
    }
    const soon=(target)=>target.append(node('p',label('Coming soon'),{class:'dashboard-empty'}));
    const stats = (target, parts) => {
      const list=node('div',null,{class:'workspace-stats'});
      for (const [caption,value,mark='analytics'] of parts) {
        const item=node('div',null,{class:'workspace-stat'});
        item.append(icon(mark),node('span',label(caption)),
          node('strong',typeof value==='number'?new Intl.NumberFormat(document.documentElement.lang).format(value):value));
        list.append(item);
      }
      target.append(list);
    };
    const empty=(target)=>target.append(node('p',label('No records yet.'),{class:'dashboard-empty'}));
    const entry=(target,heading,detail) => {
      const item=node('article',null,{class:'workspace-entry'});
      item.append(node('strong',heading));
      if(detail) item.append(node('p',detail));
      target.append(item);
      return item;
    };
    function action(task, refresh = true, success = 'Saved.') {
      return async event => {
        event.preventDefault();
        if(loading||!getUser())return;
        const token=generation;
        loading=true;
        announce('Waiting for data…');
        try {
          await task();
          if(token!==generation)return;
          if(refresh) await render();
          if(active)announce(success);
        } catch(error) {
          if(token===generation)announce(errorMessage(error));
        } finally { loading=false; }
      };
    }
    function form(target, text, handler, success) {
      const result=node('form',null,{class:'workspace-panel'});
      const submit=node('button',label(text),{type:'submit',class:'primary'});
      result.addEventListener('submit',action(handler,true,success));
      target.append(result);
      return {container:result,finish:()=>result.append(submit)};
    }
    const pager=(target,length)=>{
      const bar=node('div',null,{class:'workspace-actions'});
      for(const [text,change,disabled] of [['Previous page',-1,page===0],['Next page',1,length<25]]) {
        if(!disabled)bar.append(button(text,()=>{page+=change;void render();}));
      }
      if(bar.childElementCount)target.append(bar);
    };
    const genres=async()=>unwrap(await client.from('genres').select('id,name').order('name'));
    const adminTabs=()=>{
      const items=[['overview','Overview'],['artist','Artists'],['releases','Releases'],['catalog','Catalog'],
        ['moderation','Moderation'],['analytics','Listening analytics'],['reports','Reports and support']];
      if(access.admin_rank>=2) items.splice(1,0,['users','Users and roles'],['verification','Verification']);
      if(access.admin_rank>=2) items.push(['genres','Genres'],['radio','INDIE ONE'],['audit','Audit log']);
      return items;
    };
    async function refreshAccess() {
      const authenticated=getUser()?.id;
      if(!authenticated||!client) return null;
      try {
        const value=await rpc('indie_my_access');
        if(authenticated!==getUser()?.id)return null;
        access=value;
        adminLink.hidden=!value.roles.some(role=>['owner','administrator','moderator'].includes(role));
        adminBrand.hidden=adminLink.hidden;
        paintMembership();
        showLink(supportLink,true);
        return value;
      } catch {
        if(authenticated===getUser()?.id) {
          access=null;
          adminLink.hidden=adminBrand.hidden=true;
          paintMembership();
        }
        return null;
      }
    }

    function adminUser(target, row) {
      const item=entry(target,row.display_name||row.id,row.roles.map(role=>label(roles[role])).join(' · '));
      if(row.id===getUser()?.id||row.roles.includes('owner')||
          access.admin_rank<3&&row.roles.includes('administrator'))return;
      const box=node('form',null,{class:'workspace-actions'});
      const role=field(box,'Role','select',{required:''});
      options(role,Object.entries(roles).filter(([key])=>key!=='owner'&&(key!=='administrator'||access.admin_rank===3))
        .map(([key,text])=>[key,label(text)]));
      for (const enabled of [true,false]) box.append(button(enabled?'Grant role':'Revoke role',
        action(()=>rpc('indie_set_role',{target_user:row.id,role_name:role.value,enabled}))));
      item.append(box);
    }
    const auditLabels={
      'radio.grant_perpetual':'Perpetual broadcast permission granted',
      'radio.grant':'Broadcast permission granted','radio.revoke':'Broadcast permission revoked',
      'role.granted':'Role granted','role.revoked':'Role revoked','owner.bootstrapped':'Owner assigned',
      'owner.artist_enabled':'Artist profile access enabled','artist.verification_changed':'Artist verification updated',
      'verification.decided':'Verification decision recorded','release.approved':'Release approved',
      'release.rejected':'Release rejected','release.unpublished':'Release unpublished',
      'release.founder_published':'Founder Publication','release.returned_to_draft':'Release returned to draft','genre.saved':'Genre saved','case.closed':'Support case closed'
    };
    const auditText=row=>label(auditLabels[row.action]||'Administrative action');
    const dateText=value=>value?new Date(value).toLocaleString(document.documentElement.lang):'';
    const pill=status=>node('span',status==='draft'?label('Draft'):statusText(status),{class:'workspace-status-pill','data-status':status});
    function verification(target,row,artist) {
      const item=node('article',null,{class:'verification-card'});
      const header=node('div',null,{class:'verification-header'});
      const initial=node('span',Array.from(row.artist_name||'♪')[0].toLocaleUpperCase(),{class:'dashboard-artist-initial','aria-hidden':'true'});
      const identity=node('div',null);
      identity.append(node('strong',row.artist_name),node('time',dateText(row.created_at),{datetime:row.created_at}));
      header.append(initial,identity,pill(row.status));
      item.append(header,node('p',row.note));
      target.append(item);
      if(artist?.user_id===getUser()?.id) {
        void client.from('profiles').select('avatar_url').eq('id',artist.user_id).maybeSingle().then(({data})=>{
          const prefix='profile-avatars/'+artist.user_id+'/';
          if(!data?.avatar_url?.startsWith(prefix))return;
          return client.storage.from('profile-avatars').createSignedUrl(data.avatar_url.slice('profile-avatars/'.length),90).then(photo=>{
            if(!photo.data?.signedUrl||getUser()?.id!==artist.user_id)return;
            const img=node('img',null,{src:photo.data.signedUrl,alt:''});
            img.addEventListener('error',()=>img.replaceWith(initial));
            initial.replaceWith(img);
          });
        }).catch(()=>{});
      } else if(artist?.avatar_url) {
        try {
          const url=new URL(artist.avatar_url);
          if(url.origin===new URL(client.supabaseUrl).origin&&url.pathname.startsWith('/storage/v1/object/public/')) {
            const img=node('img',null,{src:url.href,alt:''});
            img.addEventListener('error',()=>img.replaceWith(initial));
            initial.replaceWith(img);
          }
        } catch { /* The initial is the fallback when an avatar URL is unavailable. */ }
      }
      if(access.admin_rank<2||row.conflicted!==false||!artist?.user_id||artist.user_id===getUser()?.id)return;
      if(row.status!=='pending') {
        if(row.verified)item.append(button('Revoke verification',
          action(()=>rpc('indie_verify_artist',{target_artist:row.artist_id,is_verified:false}))));
        return;
      }
      const bar=node('div',null,{class:'workspace-actions'});
      for(const approve of [true,false])bar.append(button(approve?'Approve':'Reject',
        action(()=>rpc('indie_decide_verification',{request_id:row.id,approve}))));
      item.append(bar);
    }
    function catalog(target,row,mayReview) {
      const item=entry(target,row.title,row.artist_name);
      item.append(pill(row.status));
      if(row.release_date)item.append(node('p',row.release_date));
      if(row.credits)item.append(node('p',row.credits));
      if(row.description)item.append(node('p',row.description));
      releaseCover(item,row.cover_path);
      for(const track of row.tracks||[]) {
        item.append(node('p',track.title));
        if(track.audio_path&&row.status==='pending')addPreview(item,track.audio_path);
      }
      if((row.status==='pending'&&mayReview)||(row.status==='published'&&row.conflicted===false&&access.admin_rank>=2)) {
        const box=node('form',null);
        const reason=field(box,'Decision reason','textarea',{maxlength:1000});
        if(row.status==='pending') {
          for(const approve of [true,false])box.append(button(approve?'Approve':'Reject',
            action(()=>rpc('indie_review_release',{target_release:row.id,approve,reason:reason.value||null}))));
        } else {
          box.append(button('Unpublish',action(()=>rpc('indie_unpublish_release',{release:row.id,reason:reason.value}))));
        }
        item.append(box);
      }
      return item;
    }
    function releaseCover(target,path) {
      if(!path)return;
      const image=node('img',null,{class:'workspace-cover',alt:'',hidden:''});
      void client.storage.from('covers').createSignedUrl(path,90).then(({data})=>{
        if(data?.signedUrl){image.src=data.signedUrl;image.hidden=false;}
      }).catch(()=>{});
      target.prepend(image);
    }
    function stopPreviews() {
      for(const player of panel.querySelectorAll('audio'))player.pause();
    }
    function addPreview(target,path) {
      const trigger=button('Preview audio',action(async()=>{
        const data=unwrap(await client.storage.from('audio').createSignedUrl(path,60));
        if(!trigger.isConnected)return;
        const player=node('audio',null,{controls:'',preload:'none',src:data.signedUrl});
        player.addEventListener('play',()=>{
          mainAudio?.pause();
          for(const other of panel.querySelectorAll('audio'))if(other!==player)other.pause();
        });
        trigger.replaceWith(player);
      },false));
      target.append(trigger);
    }
    function supportCase(target,row,isAdmin) {
      const item=entry(target,statusText(row.kind)+' · '+statusText(row.status),row.message);
      if(row.response)item.append(node('p',row.response));
      if(isAdmin&&row.status==='open') {
        const editor=form(item,'Reply and close',()=>rpc('indie_close_case',{case_id:row.id,reply:response.value}));
        const response=field(editor.container,'Response','textarea',{required:'',maxlength:1000});
        editor.finish();
      }
    }
    async function radioRights(target) {
      const records=await rpc('indie_one_admin');
      const factors=unwrap(await client.auth.mfa.listFactors()).totp.filter(f=>f.status==='verified');
      const userId=getUser()?.id;
      const rights=node('section',null,{class:'one-rights'});
      target.append(rights);
      target=rights;
      target.append(node('h2','INDIE ONE'),node('p',label('Only worldwide permissions can go on air.')));
      if(!records.length)target.append(node('p',label('No records yet.')));
      if(!factors.length)target.append(button('Confirm two-factor authentication',()=>void open('security')));
      for(const row of records){
        const item=entry(target,row.title,row.artist);
        if(row.basis){
          const term=row.expires_at?dateText(row.expires_at):label('Perpetual');
          const status=row.revoked_at?'Revoked':row.expires_at&&Date.parse(row.expires_at)<=Date.now()?'Expired':'Granted';
          item.append(node('p',[label(status),row.territory,term,row.basis].join(' · ')));
        }
        if(!factors.length)continue;
        const details=node('details');
        details.append(node('summary',label('Broadcast rights')));
        const panel=node('form',null,{class:'workspace-actions'});
        const proof=field(panel,'Broadcast rights basis','textarea',{minlength:8,maxlength:1000});
        const territory=field(panel,'Territory','text',{placeholder:'WORLD / FR',maxlength:5});
        const perpetual=field(panel,'I confirm perpetual broadcast rights','checkbox');
        const expiry=field(panel,'Expires (UTC)','datetime-local');
        perpetual.onchange=()=>{
          expiry.disabled=perpetual.checked;
          expiry.parentElement.hidden=perpetual.checked;
          if(perpetual.checked)expiry.value='';
        };
        const code=field(panel,'Authenticator code','text',{inputmode:'numeric',autocomplete:'one-time-code',maxlength:6});
        const apply=operation=>action(async()=>{
          const args={target:row.id,operation};
          if(operation==='grant'){
            const end=Date.parse(expiry.value+'Z');
            if(proof.value.trim().length<8||!(/^(WORLD|[A-Z]{2})$/).test(territory.value.trim().toUpperCase())||(!perpetual.checked&&!(end>Date.now())))
              throw {code:'radio_input'};
            Object.assign(args,{basis:proof.value.trim(),territory:territory.value.trim().toUpperCase()});
            if(perpetual.checked)args.operation='grant_perpetual';
            else args.expires_at=new Date(end).toISOString();
          }
          const value=code.value.trim();
          code.value='';
          if(!/^\d{6}$/.test(value))throw {code:'founder_totp'};
          const confirmation=args.operation==='grant_perpetual'?'Grant perpetual permission?':
            operation==='grant'?'Grant broadcast permission?':'Revoke broadcast permission?';
          if(!confirm(label(confirmation)))return;
          const result=await client.auth.mfa.challengeAndVerify({factorId:factors[0].id,code:value});
          if(result.error)throw {code:'founder_totp'};
          if(userId===getUser()?.id&&details.isConnected)await rpc('indie_one_manage',args);
        });
        panel.addEventListener('submit',event=>event.preventDefault());
        panel.append(button('Grant broadcast permission?',apply('grant'),true));
        if(row.basis&&!row.revoked_at)panel.append(button('Revoke broadcast permission?',apply('revoke')));
        details.append(panel);
        item.append(details);
      }
    }
    async function admin(target) {
      if(access.admin_rank===0) {
        await security(target);
        return;
      }
      if(section==='radio'&&access.admin_rank>=2)return radioRights(target);
      if(section==='overview'||section==='analytics') {
        const [data,listens]=await Promise.all([rpc('indie_admin_overview'),rpc('indie_listen_stats',{artist:null})]);
        if(section==='analytics') {
          const analytics=dashboardBox(target,'Listening analytics','analytics');
          stats(analytics,[['Qualified listens (30 days)',listens.listens,'play'],['Unique listeners (30 days)',listens.listeners,'users']]);
          soon(dashboardBox(target,'Listening trends','activity'));
          soon(dashboardBox(target,'Top genres','genres'));
          return;
        }
        stats(dashboardBox(target,'Overview','overview'),[['Accounts',data.accounts,'users'],['Artists',data.artists,'artist'],
          ['Releases',data.releases,'releases'],['Qualified listens (30 days)',listens.listens,'play']]);
        const grid=node('div',null,{class:'dashboard-boxes'});
        target.append(grid);
        const activity=dashboardBox(grid,'Platform activity','activity');
        stats(activity,[['Published',data.published,'releases'],['Pending',data.pending,'verification'],
          ['Tracks',data.tracks,'releases'],['Open cases',data.reports,'reports']]);
        const listening=dashboardBox(grid,'Listening analytics','analytics');
        stats(listening,[['Unique listeners (30 days)',listens.listeners,'users']]);
        listening.append(button('Listening analytics',()=>go('analytics')));
        const quick=dashboardBox(grid,'Quick management','catalog');
        shortcuts(quick,adminTabs().filter(([id])=>['users','artist','releases','catalog'].includes(id)));
        const moderation=dashboardBox(grid,'Moderation queue','verification');
        const rows=await rpc('indie_admin_records',{section:'catalog',page_offset:0});
        const pending=rows.filter(row=>row.status==='pending').slice(0,3);
        for(const item of pending)entry(moderation,item.title,item.artist_name+' · '+statusText(item.status));
        if(!pending.length)empty(moderation);
        moderation.append(button('Moderation',()=>go('moderation')));
        if(access.admin_rank>=2) {
          const events=dashboardBox(grid,'Recent activity','audit');
          const rows=await rpc('indie_admin_records',{section:'audit',page_offset:0});
          for(const row of rows.slice(0,5))entry(events,auditText(row),dateText(row.occurred_at));
          if(!rows.length)empty(events);
          events.append(button('Audit log',()=>go('audit')));
        }
        return;
      }
      if(section==='artist') {
        const rows=unwrap(await client.from('artists').select('id,artist_name,bio,verified')
          .order('artist_name').order('id').range(page*25,page*25+24));
        const list=dashboardBox(target,'Artists','artist');
        for(const row of rows) {
          const card=entry(list,row.artist_name,row.bio);
          card.append(row.verified?pill('approved'):node('span',label('Unverified'),{class:'workspace-status-pill'}));
        }
        if(!rows.length)empty(list);
        pager(list,rows.length);
        return;
      }
      if(section==='genres') {
        const makeGenre=(record)=>{
          const editor=form(target,record?'Save':'Add genre',()=>rpc('indie_edit_genre',{genre:record?.id??null,label:name.value}));
          const name=field(editor.container,'Genre name','text',{required:'',maxlength:80},record?.name);
          editor.finish();
        };
        makeGenre();
        for(const row of await genres())makeGenre(row);
        return;
      }
      const records=await rpc('indie_admin_records',{section:['releases','moderation'].includes(section)?'catalog':section,page_offset:page*25});
      const filtered=section==='moderation'?records.filter(row=>row.status==='pending'):records;
      const pendingActions=section==='moderation'&&access.roles.includes('artist')&&filtered.length
        ?await moderationPendingControls(filtered):()=>{};
      let artistById=new Map();
      if(filtered.length&&section==='verification') {
        const artists=unwrap(await client.from('artists').select('id,user_id,avatar_url').in('id',filtered.map(row=>row.artist_id)));
        artistById=new Map(artists.map(artist=>[artist.id,artist]));
      }
      for(const row of filtered) {
        if(section==='verification')verification(target,row,artistById.get(row.artist_id));
        else if(['catalog','releases','moderation'].includes(section)) {
          pendingActions(catalog(target,row,access.admin_rank>=1&&row.conflicted===false),row);
        } else if(section==='users')adminUser(target,row);
        else if(section==='reports')supportCase(target,row,true);
        else if(section==='audit') {
          const item=entry(target,auditText(row),dateText(row.occurred_at));
          const details=node('details',null);
          details.append(node('summary',label('Event details')),node('code',[row.target_id,JSON.stringify(row.details)].filter(Boolean).join(' · ')));
          item.append(details);
        }
      }
      if(!filtered.length)empty(target);
      pager(target,records.length);
    }

    async function upload(bucket,file) {
      if(!file)return null;
      const cover=bucket==='covers';
      if(file.size<=0||file.size>(cover?5:50)*1024*1024||
        (cover?!['image/jpeg','image/png'].includes(file.type):!file.type.startsWith('audio/')))throw Error('Invalid file');
      const extension=cover?(file.type==='image/png'?'png':'jpg'):(file.name.split('.').pop()?.toLowerCase()||'audio');
      const suffix=/^[a-z0-9]{1,6}$/.test(extension)?extension:'audio';
      const key=getUser().id+'/'+crypto.randomUUID()+'.'+suffix;
      unwrap(await client.storage.from(bucket).upload(key,file,{upsert:false,contentType:file.type}));
      return key;
    }
    async function audioDuration(file) {
      const source=URL.createObjectURL(file);
      const probe=new Audio();
      probe.preload='metadata';
      try {
        return await new Promise(resolve=>{
          const timeout=setTimeout(()=>resolve(null),5000);
          const finish=value=>{clearTimeout(timeout);resolve(value);};
          probe.onloadedmetadata=()=>finish(Number.isFinite(probe.duration)?Math.max(1,Math.round(probe.duration)):null);
          probe.onerror=()=>finish(null);
          probe.src=source;
        });
      } finally {
        probe.removeAttribute('src');
        probe.load();
        URL.revokeObjectURL(source);
      }
    }
    function releaseWizard(target, artist, row, allGenres, owners) {
      const key=row?.id||'new:'+artist.id;
      let state=drafts.get(key);
      if(!state) {
        state={step:0,dirty:false,busy:false,release:{
          id:row?.id??null,title:row?.title??'',release_type:row?.release_type??'single',
          release_date:row?.release_date??'',credits:row?.credits??'',description:row?.description??'',
          cover_path:row?.cover_path??null,genreIds:(row?.release_genres||[]).map(genre=>String(genre.genre_id)),
          tracks:(row?.tracks||[]).slice().sort((a,b)=>a.track_number-b.track_number)
        }};
        drafts.set(key,state);
      }
      const user=getUser().id;
      window.mountIndieReleaseWizard({
        target,state,artist,artists:owners,selectArtist,genres:allGenres,client,rpc,upload,audioDuration,node,label,field,button,icon,unwrap,
        preview:addPreview,coverPreview:releaseCover,stopPreviews,
        current:()=>getUser()?.id===user&&active==='studio'&&section==='upload',
        saved:()=>{
          if(state.release.id&&key!==state.release.id)drafts.set(state.release.id,state);
        },
        submitted:()=>{
          for(const [draftKey,value] of drafts)if(value===state)drafts.delete(draftKey);
          go('releases');
        }
      });
    }
    async function founderAvailability() {
      try {
        // A null target and explicit refusal cannot publish a release. Only the expected
        // validation errors confirm that the server passed its role and feature guards.
        const {error}=await client.rpc('indie_founder_publish',{
          target_release:null,accepts_responsibility:false,rights_statement:null
        });
        if(!((error?.code==='42501'&&error.message==='Fresh TOTP verification required')||
          (error?.code==='22023'&&error.message==='Rights statement and explicit acceptance required')))return [];
        const {totp}=unwrap(await client.auth.mfa.listFactors());
        return (totp||[]).filter(factor=>factor.status==='verified');
      } catch { return []; }
    }
    async function founderMedia(bucket,paths) {
      try {
        const items=unwrap(await client.storage.from(bucket).createSignedUrls([...new Set(paths)],60));
        return new Set(items.filter(item=>item.signedUrl&&!item.error).map(item=>item.path));
      } catch { return new Set(); }
    }
    async function moderationPendingControls(records) {
      const artists=await rpc('indie_my_artists');
      const owned=artists.filter(artist=>artist.access_level==='profile_owner').map(artist=>artist.id);
      if(!owned.length)return ()=>{};
      const pending=unwrap(await client.from('releases').select(founderFields)
        .in('id',records.map(row=>row.id)).in('artist_id',owned).eq('status','pending'));
      const founder=await founderControls(pending);
      const ownedPending=new Set(pending.map(row=>row.id));
      return (item,row)=>{
        if(!ownedPending.has(row.id))return;
        returnToDraft(item,row);
        founder(item,row);
      };
    }

    function returnToDraft(item,row) {
      if(row.status!=='pending')return;
      item.append(button('Return to draft',event=>{
        if(!window.confirm(label('Return this release to draft? Files and details will be kept.')))return;
        void action(()=>rpc('indie_return_pending_release_to_draft',{target_release:row.id}),true,'Release returned to draft')(event);
      }));
    }

    async function founderControls(rows) {
      if(!access.roles.includes('owner'))return ()=>{};
      const owner=getUser()?.id;
      const ownedPath=path=>typeof path==='string'&&path.startsWith(owner+'/');
      const pending=new Map(rows.filter(row=>row.status==='pending').map(row=>[row.id,row]));
      const candidates=[...pending.values()].filter(row=>row.title?.trim()&&row.credits?.trim()&&
        releaseTypes[row.release_type]&&row.release_genres?.length&&ownedPath(row.cover_path)&&row.tracks?.length&&
        row.tracks.every(track=>track.title?.trim()&&track.track_number>=1&&ownedPath(track.audio_path)));
      const candidateIds=new Set(candidates.map(row=>row.id));
      const factors=candidates.length&&access.aal2?await founderAvailability():[];
      const [covers,audio]=factors.length?await Promise.all([
        founderMedia('covers',candidates.map(row=>row.cover_path)),
        founderMedia('audio',candidates.flatMap(row=>row.tracks.map(track=>track.audio_path)))
      ]):[new Set(),new Set()];
      return (item,record)=>{
        const row=pending.get(record.id);
        if(!row)return;
        if(!row.credits?.trim()) {
          item.append(node('p',label('Founder Publication requires release credits. This release is still pending.')));
        } else if(!candidateIds.has(row.id)) {
          item.append(node('p',label('Founder Publication requires complete release details and media.')));
        } else if(!access.aal2) {
          item.append(button('Confirm two-factor authentication',()=>void open('security'),true));
        } else if(factors.length&&covers.has(row.cover_path)&&row.tracks.every(track=>audio.has(track.audio_path))) {
          founderForm(item,row,factors);
        }
      };
    }

    function founderForm(item,row,factors) {
      const userId=getUser()?.id, token=generation;
      const details=node('details',null,{class:'workspace-founder'});
      details.append(node('summary',label('Publish as Founder')));
      const editor=form(details,'Confirm Founder Publication',async()=>{
        const statement=rights.value.trim();
        const verificationCode=code.value.trim();
        if(!consent.checked||Array.from(statement).length<12||!/^[0-9]{6}$/.test(verificationCode)) {
          throw {code:'founder_input'};
        }
        code.value='';
        const verification=await client.auth.mfa.challengeAndVerify({
          factorId:factorChoice?.value||factors[0].id,code:verificationCode
        });
        if(verification.error)throw {code:'founder_totp'};
        if(getUser()?.id!==userId||generation!==token||!details.isConnected)return;
        await rpc('indie_founder_publish',{target_release:row.id,accepts_responsibility:true,rights_statement:statement});
      },'Founder release published.');
      const rights=field(editor.container,'Rights declaration','textarea',{required:'',minlength:12,maxlength:1000});
      const consent=node('input',null,{type:'checkbox',required:''});
      const acceptance=node('label',null,{class:'workspace-founder-consent'});
      acceptance.append(consent,node('span',label('I confirm I have the rights to publish this music and artwork and accept responsibility for this release.')));
      editor.container.append(acceptance);
      const factorChoice=factors.length>1?field(editor.container,'Authenticator','select'):null;
      if(factorChoice)options(factorChoice,factors.map((factor,index)=>[factor.id,factor.friendly_name||String(index+1)]));
      const code=field(editor.container,'Current six-digit authenticator code','text',
        {required:'',inputmode:'numeric',autocomplete:'one-time-code',pattern:'[0-9]{6}',maxlength:6});
      editor.container.prepend(node('p',label('Founder Publication is recorded in the audit log and grants no artist verification or independent approval.')));
      editor.finish();
      item.append(details);
    }
    function studioRelease(item, row, decisions) {
      item.classList.add('studio-release-card');
      releaseCover(item,row.cover_path);
      if(row.status==='rejected') {
        if(decisions[row.id])item.append(node('p',decisions[row.id]));
        item.append(button('Reopen draft',action(()=>rpc('indie_reopen_rejected_release',{target_release:row.id}))));
      }
      if(row.status==='draft')item.append(button('Edit draft',()=>go('upload',row),true));
      else for(const track of row.tracks||[]) {
        const trackEntry=entry(item,track.track_number+' · '+track.title);
        trackEntry.classList.add('studio-release-track');
        if(track.audio_path)addPreview(trackEntry,track.audio_path);
      }
    }
    function selectArtist(id) {
      if([...drafts.values()].some(state=>state.busy))return;
      activeArtistId=id;
      editingRelease=null;
      page=0;
      void render();
    }

    async function encodeArtistPhoto(file) {
      if(!file.size||file.size>12*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Invalid artist photo.');
      const source=URL.createObjectURL(file);
      try {
        const image=new Image();
        image.src=source;
        try { await image.decode(); } catch { throw Error('Invalid artist photo.'); }
        if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>50e6)throw Error('Invalid artist photo.');
        const side=Math.min(image.naturalWidth,image.naturalHeight);
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=512;
        const context=canvas.getContext('2d',{alpha:false});
        context.fillStyle='#ffffff';
        context.fillRect(0,0,512,512);
        context.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,512,512);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
        if(!blob||blob.size>512*1024)throw Error('Invalid artist photo.');
        return blob;
      } finally {
        URL.revokeObjectURL(source);
      }
    }

    const artistInitial=artist=>node('span',Array.from(artist.artist_name)[0]?.toLocaleUpperCase(),
      {class:'dashboard-artist-initial','aria-hidden':'true'});
    function artistPortrait(artist,allowAccountPhoto=false) {
      const initial=artistInitial(artist);
      if(artist.portrait_path) {
        void client.storage.from('artist-portraits').createSignedUrl(artist.portrait_path,90).then(({data})=>{
          if(!data?.signedUrl)return;
          const photo=node('img',null,{alt:'',src:data.signedUrl});
          photo.addEventListener('error',()=>photo.replaceWith(initial));
          initial.replaceWith(photo);
        }).catch(()=>{});
      } else if(allowAccountPhoto) {
        // Retain the previous Studio avatar for the original owned artist.
        const uid=getUser().id;
        void client.from('profiles').select('avatar_url').eq('id',uid).maybeSingle().then(async ({data})=>{
          const prefix='profile-avatars/'+uid+'/';
          if(!data?.avatar_url?.startsWith(prefix))return;
          const path=data.avatar_url.slice('profile-avatars/'.length);
          if(!/^[-a-f0-9]+\/[-a-f0-9]+\.jpg$/i.test(path))return;
          const result=await client.storage.from('profile-avatars').createSignedUrl(path,90);
          if(!result.data?.signedUrl)return;
          const photo=node('img',null,{alt:'',src:result.data.signedUrl});
          photo.addEventListener('error',()=>photo.replaceWith(initial));
          initial.replaceWith(photo);
        }).catch(()=>{});
      }
      return initial;
    }

    function artistEditor(target,artist,allowAccountPhoto) {
      const box=dashboardBox(target,artist?'Edit artist profile':'Create artist profile','artist');
      const editor=form(box,'Save',async()=>{
        const id=await rpc('indie_save_artist_profile',{target:artist?.id??null,stage_name:name.value.trim(),biography:bio.value});
        if(getUser()?.id===actor&&active==='studio')activeArtistId=id;
      });
      const actor=getUser().id;
      const name=field(editor.container,'Artist name','text',{required:'',maxlength:120},artist?.artist_name);
      const bio=field(editor.container,'Biography','textarea',{maxlength:2000},artist?.bio);
      editor.finish();
      if(!artist)return;
      const photo=entry(box,label('Artist photo'));
      photo.classList.add('studio-artist-photo');
      photo.prepend(artistPortrait(artist,allowAccountPhoto));
      const input=node('input',null,{type:'file',accept:'image/jpeg,image/png,image/webp',hidden:''});
      input.onchange=action(async()=>{
        const file=input.files[0];
        input.value='';
        if(!file)return;
        const blob=await encodeArtistPhoto(file);
        if(getUser()?.id!==actor||!photo.isConnected)return;
        const path=artist.id+'/'+crypto.randomUUID()+'.jpg';
        unwrap(await client.storage.from('artist-portraits').upload(path,blob,{upsert:false,contentType:'image/jpeg'}));
        if(getUser()?.id===actor)await rpc('indie_set_artist_portrait',{target:artist.id,object_path:path});
      });
      photo.append(input,button('Choose artist photo',()=>input.click()));
      if(artist.portrait_path)photo.append(button('Remove artist photo',action(
        ()=>rpc('indie_set_artist_portrait',{target:artist.id,object_path:null}))));
    }

    async function studio(target) {
      const artists=await rpc('indie_my_artists');
      const owners=artists.filter(artist=>artist.access_level==='profile_owner');
      const firstOwner=owners[0]?.id;
      if(!access.roles.includes('artist')&&!artists.length) {
        if(access.owner_artist_enrollment) {
          if(access.aal2)target.append(button('Enable artist profile',action(async()=>{
            await rpc('indie_enable_owner_artist');
            await refreshAccess();
            section='artist';
          }),true));
          else target.append(button('Confirm two-factor authentication',()=>void open('security'),true));
        } else target.append(node('p',label(access.roles.includes('owner')?
          'Artist activation for Owner requires a server update.':'Artist access is required.')));
        return;
      }
      const selectable=section==='upload'?owners:artists;
      const selected=selectable.find(item=>item.id===(editingRelease?.artist_id||activeArtistId))||selectable[0];
      if(selected) {
        const selector=node('div',null,{class:'studio-artist-context','data-studio-active':selected.artist_name});
        const select=field(selector,'Active artist','select',{});
        options(select,selectable.map(item=>[item.id,item.artist_name]),[selected.id]);
        select.disabled=!!editingRelease||section==='upload';
        select.onchange=()=>selectArtist(select.value);
        if(section!=='upload')target.append(selector);
        else target.append(node('span',null,{'data-studio-active':selected.artist_name,hidden:''}));
      }
      if(section==='artist'||!selected) {
        const profiles=dashboardBox(target,'My Artists','artist');
        const cards=node('div',null,{class:'studio-artist-cards'});
        for(const artist of artists) {
          const pick=button(artist.artist_name,()=>selectArtist(artist.id));
          pick.prepend(artistPortrait(artist,artist.id===firstOwner));
          pick.append(node('small',label(artist.access_level==='profile_owner'?'Artist profile owner':'Artist manager')));
          pick.setAttribute('aria-pressed',String(artist.id===selected?.id));
          cards.append(pick);
        }
        profiles.append(cards);
        if(access.roles.includes('artist')) {
          if(selected) {
            const create=node('details',null,{class:'studio-artist-create'});
            create.append(node('summary',label('Create artist profile')));
            artistEditor(create,null,false);
            profiles.append(create);
          } else artistEditor(target,null,false);
        }
        if(selected?.access_level!=='profile_owner')return;
        artistEditor(target,selected,selected.id===firstOwner);
        const data=await rpc('indie_studio_overview',{artist:selected.id});
        if(selected.verified||data.verification==='pending')target.append(node('p',label(selected.verified?'Verified':'Pending')));
        else {
          const request=form(target,'Request verification',()=>rpc('indie_request_verification',{artist:selected.id,note:note.value}));
          const note=field(request.container,'Verification note','textarea',{required:'',maxlength:1000});
          request.finish();
        }
        return;
      }
      if(selected.access_level!=='profile_owner') {
        const data=await rpc('indie_managed_artist_stats',{target:selected.id});
        stats(target,[['Qualified listens (30 days)',data.listens,'play'],['Unique listeners (30 days)',data.listeners,'headphones'],
          ['Followers',data.followers,'users'],['Published',data.published,'releases']]);
        if(section==='releases') {
          const releases=await rpc('indie_catalog',{artist:selected.id,page_offset:page*24});
          for(const item of releases)entry(target,item.title,statusText('published'));
          if(!releases.length)empty(target);
          const controls=node('div',null,{class:'workspace-actions'});
          if(page>0)controls.append(button('Previous page',()=>{page--;void render();}));
          if(releases.length===24)controls.append(button('Next page',()=>{page++;void render();}));
          if(controls.childElementCount)target.append(controls);
        }
        return;
      }
      const allGenres=section==='upload'?await genres():null;
      const artist=selected;
      if(section==='upload') {
        if(!editingRelease||editingRelease.artist_id===artist.id)releaseWizard(target,artist,editingRelease,allGenres,owners);
        return;
      }
      const data=await rpc('indie_studio_overview',{artist:artist.id});
      if(['overview','analytics'].includes(section)) {
        const listens=await rpc('indie_listen_stats',{artist:artist.id});
        if(section==='overview') {
          const profile=dashboardBox(target,'Artist profile','artist');
          const identity=node('div',null,{class:'dashboard-artist'});
          const initial=artistPortrait(artist,artist.id===firstOwner);
          const info=node('div',null);
          info.append(node('strong',artist.artist_name),artist.verified?pill('approved'):node('span',label('Unverified'),{class:'workspace-status-pill'}),
            button('Edit artist profile',()=>go('artist')));
          identity.append(initial,info);
          profile.append(identity);
        }
        stats(dashboardBox(target,'Listening statistics','analytics'),[['Qualified listens (30 days)',listens.listens,'play'],
          ['Unique listeners (30 days)',listens.listeners,'headphones'],['Followers',data.followers,'users'],['Published',data.published,'releases']]);
        if(section==='analytics') {
          soon(dashboardBox(target,'Listening trends','activity'));
          return;
        }
        const grid=node('div',null,{class:'dashboard-boxes'});
        target.append(grid);
        const upload=dashboardBox(grid,'Upload new release','upload');
        upload.append(node('p',label('Create a draft before adding your audio files.')),button('New draft',()=>go('upload'),true));
        const releases=dashboardBox(grid,'Your releases','releases');
        const recent=unwrap(await client.from('releases').select('id,title,release_type,status,cover_path')
          .eq('artist_id',artist.id).order('created_at',{ascending:false}).limit(3));
        for(const row of recent)releaseCover(entry(releases,row.title,label(releaseTypes[row.release_type]||'Release')+' · '+statusText(row.status)),row.cover_path);
        if(!recent.length)empty(releases);
        releases.append(button('Releases',()=>go('releases')));
        const tools=dashboardBox(grid,'Quick tools','catalog');
        shortcuts(tools,[['artist','Edit artist profile'],['releases','Releases'],['upload','New draft'],['analytics','Listening statistics']]);
        return;
      }
      const releases=unwrap(await client.from('releases')
        .select('id,artist_id,title,release_type,release_date,status,credits,description,cover_path,tracks(id,title,track_number,audio_path,duration_seconds),release_genres(genre_id)')
        .eq('artist_id',artist.id).order('created_at',{ascending:false}).range(page*25,page*25+24));
      const founder=await founderControls(releases);
      target.append(button('New draft',()=>{
        const key='new:'+artist.id;
        const previous=drafts.get(key);
        if(previous?.busy||(previous?.dirty&&!window.confirm(label('Discard unsaved changes?'))))return;
        drafts.delete(key);
        go('upload');
      },true));
      for(const row of releases) {
        const item=entry(target,row.title);
        item.append(pill(row.status));
        studioRelease(item,row,data.decisions);
        returnToDraft(item,row);
        founder(item,row);
      }
      if(!releases.length)empty(target);
      pager(target,releases.length);
    }

    async function security(target) {
      const screen=active;
      if(screen==='security')target.append(button('Change password',openPassword));
      const result=unwrap(await client.auth.mfa.listFactors());
      const factors=(result.totp||[]).filter(factor=>factor.status==='verified');
      let enrollment;
      const owner=getUser()?.id;
      const key=node('div',null,{class:'workspace-panel'});
      const stillHere=()=>active===screen&&getUser()?.id===owner&&editor.container.isConnected;
      const editor=form(target,'Verify',async()=>{
        const factorId=factorChoice?.value||factors[0]?.id||enrollment?.id;
        if(!factorId)throw Error('Missing factor');
        unwrap(await client.auth.mfa.challengeAndVerify({factorId,code:code.value.trim()}));
        code.value='';
        enrollment=null;
        key.replaceChildren();
        await refreshAccess();
        announce('Two-factor authentication confirmed.');
      });
      const factorChoice=factors.length>1?field(editor.container,'Authenticator','select'):null;
      if(factorChoice)options(factorChoice,factors.map((factor,index)=>[factor.id,factor.friendly_name||String(index+1)]));
      const code=field(editor.container,'Six-digit code','text',{required:'',inputmode:'numeric',pattern:'[0-9]{6}',autocomplete:'one-time-code'});
      editor.finish();
      if(factors.length) {
        editor.container.prepend(node('h2',label('Confirm two-factor authentication')));
        return;
      }
      editor.container.hidden=true;
      key.hidden=true;
      const clearSetup=()=>{
        enrollment=null;
        key.replaceChildren();
        key.hidden=true;
        editor.container.hidden=true;
        setup.hidden=false;
        cancel.hidden=true;
        code.value='';
      };
      const removePending=async()=>{
        const {all}=unwrap(await client.auth.mfa.listFactors());
        for(const factor of all) {
          if(!stillHere())return;
          if(factor.factor_type==='totp'&&factor.status==='unverified')
            unwrap(await client.auth.mfa.unenroll({factorId:factor.id}));
        }
        if(stillHere())clearSetup();
      };
      const cancel=button('Cancel pending setup',action(removePending,false,'Pending setup cancelled.'));
      const setup=button('Set up two-factor authentication',action(async()=>{
        await removePending();
        if(!stillHere())return;
        enrollment=unwrap(await client.auth.mfa.enroll({factorType:'totp',issuer:'INDIE MUSIC'}));
        if(!stillHere())return;
        const {qr_code:qr,secret}=enrollment.totp;
        const dataUrl=/^(data:image\/svg\+xml(?:;[^,]*)?,)(.*)$/s.exec(qr);
        const src=dataUrl&&!dataUrl[2].trimStart().startsWith('<')?qr:
          'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(dataUrl?.[2]??qr);
        const copy=button('Copy setup key',async()=>{
          try {
            await navigator.clipboard.writeText(secret);
            if(stillHere())announce('Setup key copied.');
          } catch {
            if(stillHere())announce('Could not copy. Select the setup key and copy it.');
          }
        });
        key.replaceChildren(node('p',label('Scan the QR code in your authenticator app.')),
          node('img',null,{class:'workspace-totp-qr',src,alt:label('Authenticator setup QR code')}),
          node('p',label('Enter this setup key in your authenticator app.')),
          node('code',secret,{class:'workspace-totp-key'}),copy);
        key.hidden=false;
        editor.container.hidden=false;
        setup.hidden=true;
        cancel.hidden=false;
        code.focus();
      },false),true);
      cancel.hidden=!result.all.some(factor=>factor.factor_type==='totp'&&factor.status==='unverified');
      target.prepend(setup,cancel,key);
    }
    async function support(target) {
      target.append(node('h2',label('Beta feedback')),node('p',label('Describe what happened. Do not include passwords, codes or personal details.')));
      const editor=form(target,'Send',()=>rpc('indie_open_case',{case_kind:kind.value,body:message.value}));
      const kind=field(editor.container,'Reports and support','select');
      options(kind,[['support',label('Support')],['report',label('Report')]]);
      const message=field(editor.container,'Message','textarea',{required:'',maxlength:2000,autocomplete:'off'});
      message.oninput=()=>message.setCustomValidity(message.value.trim()?'':label('Enter a message.'));
      editor.finish();
      for(const row of await rpc('indie_my_cases'))supportCase(target,row,false);
    }
    async function render() {
      if(!active)return;
      const token=++generation;
      const current=active;
      const staging=document.createDocumentFragment();
      const choices=current==='admin'&&access?.admin_rank?adminTabs():
        current==='studio'&&access?[['overview','Overview'],['releases','Releases'],
          ...(access.roles.includes('artist')?[['upload','Upload']]:[]),
          ['analytics','Statistics'],['artist','My Artists']]:[];
      const tabButtons=choices.map(([id,text])=>{
        const tab=button(text,()=>go(id));
        tab.prepend(icon(id));
        tab.setAttribute('aria-current',String(id===section));
        return tab;
      });
      tabs.replaceChildren();
      if(['admin','studio'].includes(current)) {
        tabs.append(homeLogo(node('img',null,{src:workspaceLogo(current),alt:'',class:'dashboard-nav-brand'})));
        tabs.append(...(current==='studio'?tabButtons:tabButtons.slice(0,4)));
        if(current==='admin') {
          const more=node('details',null,{class:'dashboard-nav-more'});
          more.append(node('summary',label('More')), ...tabButtons.slice(4));
          more.open=window.matchMedia('(min-width: 1000px)').matches||choices.findIndex(([id])=>id===section)>=4;
          shortcuts(more,[['overview','INDIE MUSIC',()=>showView('home',null,true)],['artist','INDIE PROFILE',openProfile]]);
          tabs.append(more);
        }
      }
      announce('Waiting for data…');
      try {
        if(!access&&current!=='security')staging.append(node('p',label('This section is not available yet.')));
        else await {admin,studio,security,support}[current](staging);
        if(token===generation) {
          if(current==='studio') {
            const artist=staging.querySelector('[data-studio-active]')?.dataset.studioActive;
            banner.querySelector('p').textContent=artist?label('Active artist')+' · '+artist:label('Artist workspace');
          }
          stopPreviews();
          panel.replaceChildren(staging);
          announce('');
        }
      } catch(error) {
        if(token===generation) { stopPreviews();panel.replaceChildren();announce(errorMessage(error)); }
      }
    }
    async function open(screen) {
      if(screen==='admin'&&(!getUser()||adminLink.hidden))return;
      if(!getUser()) { requestedScreen=screen; openAuth(); return; }
      requestedScreen=null;
      active=screen;
      editingRelease=null;
      section='overview';
      page=0;
      title.textContent={admin:'INDIE ADMIN',studio:'INDIE STUDIO',security:label('Account security'),support:label('Reports and support')}[screen];
      logo.hidden=!['admin','studio'].includes(screen);
      if(!logo.hidden)logo.src=workspaceLogo(screen);
      const dashboard=!logo.hidden;
      document.body.classList.toggle('workspace-dashboard',dashboard);
      if(dashboard)view.dataset.dashboard=screen;else delete view.dataset.dashboard;
      banner.hidden=!dashboard;
      if(dashboard) {
        const wave=icon('wave');
        wave.classList.add('dashboard-wave');
        const brand=node('strong',null);
        brand.append(node('span','INDIE'),document.createTextNode(screen==='admin'?' ADMIN':' STUDIO'));
        banner.replaceChildren(brand,node('p',label(screen==='admin'?'Platform control center':'Artist workspace')),
          wave,icon('headphones'),node('img',null,{src:'assets/brand/photography/profile-studio-microphone.webp',alt:''}));
        banner.lastElementChild.decoding='async';
      }
      showView('workspaceView',null,true);
      title.focus();
      stopPreviews();
      panel.replaceChildren();
      if(screen!=='security'&&!access)await refreshAccess();
      if(active===screen&&getUser())await render();
    }
    function reset(keepDestination = false) {
      generation++;
      void renderBrandPage();
      if(!keepDestination)requestedScreen=null;
      active=access=null;
      editingRelease=null;
      activeArtistId=null;
      drafts.clear();
      stopPreviews();
      panel.replaceChildren();
      tabs.replaceChildren();
      adminLink.hidden=adminBrand.hidden=true;
      paintMembership();
      showLink(supportLink,false);
    }

    document.getElementById('openStudio').onclick=()=>void open('studio');
    studioLink.onclick=()=>void open('studio');
    adminBrand.onclick=adminLink.onclick=()=>void open('admin');
    securityLink.onclick=()=>void open('security');
    supportLink.onclick=()=>void open('support');
    document.addEventListener('indie-view',event=>{
      if(event.detail==='profile')void refreshAccess();
      if(event.detail!=='workspaceView')document.body.classList.remove('workspace-dashboard');
      if(active&&event.detail!=='workspaceView') {
        generation++;
        active=null;
        stopPreviews();
        panel.replaceChildren();
      }
    });
    document.addEventListener('indie-language',()=>{
      paintMembership();
      if(view.classList.contains('active')&&active) {
        if(active==='security')return;
        if(active==='support')title.textContent=label('Reports and support');
        if(active==='admin'||active==='studio')banner.querySelector('p').textContent=label(active==='admin'?'Platform control center':'Artist workspace');
        void render();
      }
    });
    let pageRevision=0;
    async function renderAnalytics(body,valid){
      const [rights,artists]=await Promise.all([rpc('indie_my_access'),rpc('indie_my_artists')]);
      if(!valid())return;
      const scopes=artists.map(artist=>({id:artist.id,name:artist.artist_name,artist}));
      if(rights.admin_rank)scopes.unshift({id:'platform',name:'INDIE MUSIC'});
      if(!scopes.length){body.replaceChildren(node('p',label('No analytics available for this account.')));return;}
      const filters=node('div',null,{class:'analytics-filters'});
      const select=field(filters,'Artist','select');
      options(select,scopes.map(scope=>[scope.id,scope.name]));
      const period=field(filters,'Release period','select');
      options(period,[7,30,90].map(days=>[String(days),label('Last '+days+' days')]));
      period.value='30';
      const summary=node('div',null,{class:'analytics-summary'});
      const chart=node('section',null,{class:'analytics-chart'});
      body.replaceChildren(filters,summary,chart);
      let request=0;
      const load=async()=>{
        const token=++request;
        const current=()=>valid()&&token===request;
        const scope=scopes.find(item=>item.id===select.value);
        const heading=node('div',null,{class:'dashboard-artist'});
        if(scope.artist)heading.append(artistPortrait(scope.artist));
        heading.append(node('h2',scope.name));
        summary.replaceChildren(heading);
        chart.replaceChildren(node('p',label('Waiting for data…')));
        try{
          const data=scope.artist?await rpc('indie_managed_artist_stats',{target:scope.id}):
            await Promise.all([rpc('indie_listen_stats',{artist:null}),rpc('indie_admin_overview')])
              .then(([listens,overview])=>({...listens,published:overview.published}));
          if(!current())return;
          const metrics=[['Qualified listens (30 days)',data.listens,'play'],['Unique listeners (30 days)',data.listeners,'headphones']];
          if(scope.artist)metrics.push(['Followers',data.followers,'users']);
          metrics.push(['Published',data.published,'releases']);
          stats(summary,metrics.filter(([,value])=>Number.isFinite(value)));
          const releases=[];
          const earliest=Date.now()-90*86400000;
          for(let offset=0;offset<=10000;offset+=24){
            const rows=await rpc('indie_catalog',{...(scope.artist?{artist:scope.id}:{}),page_offset:offset});
            if(!current())return;
            releases.push(...rows);
            if(rows.length<24||Date.parse(rows.at(-1).published_at)<earliest)break;
            if(offset===9984)throw new Error('Incomplete catalog');
          }
          period.onchange=()=>drawReleases(chart,releases,Number(period.value));
          period.onchange();
        }catch(error){if(current())chart.replaceChildren(node('p',label(errorMessage(error))));}
      };
      select.onchange=()=>{period.onchange=null;void load();};
      await load();
    }
    function drawReleases(chart,rows,days){
      const locale=document.documentElement.lang;
      const today=new Date();
      const start=Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate())-(days-1)*86400000;
      const groups=Array.from({length:days===90?13:days===30?10:7},()=>[]);
      const step=days===90?7:days===30?3:1;
      for(const row of rows){
        const date=Date.parse(row.published_at);
        if(date>=start&&date<=today.getTime())groups[Math.floor((date-start)/(86400000*step))].push(row);
      }
      const title=node('h3',label('Published releases')+' · '+label('Last '+days+' days'));
      chart.replaceChildren(title);
      const maximum=Math.max(...groups.map(group=>group.length));
      if(!maximum){chart.append(node('p',label('No releases in this period.')));return;}
      const graph=node('div',null,{class:'analytics-bars'});
      const result=node('div',null,{class:'analytics-result','aria-live':'polite'});
      const format=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'});
      const controls=groups.map((group,index)=>{
        const from=start+index*step*86400000;
        const to=Math.min(today.getTime(),from+(step-1)*86400000);
        const caption=format.format(from)+(step===1?'':' – '+format.format(to));
        const control=button('',()=>{
          controls.forEach(item=>item.setAttribute('aria-pressed',String(item===control)));
          result.replaceChildren(node('strong',caption+' · '+group.length));
          for(const row of group)result.append(node('p',row.title+' · '+row.artist_name));
        });
        control.setAttribute('aria-label',caption+' · '+group.length);
        const bar=node('span',null,{class:'analytics-bar'});
        bar.style.height=(group.length/maximum*100)+'%';
        control.append(bar);
        graph.append(control);
        return control;
      });
      chart.append(graph,result);
      controls[groups.findLastIndex(group=>group.length)].click();
    }
    async function renderBrandPage(){
      const revision=++pageRevision;
      const page=document.querySelector('.brand-page.active');
      if(!page)return;
      const body=page.querySelector('.brand-page-body');
      const owner=getUser()?.id;
      const valid=()=>revision===pageRevision&&owner===getUser()?.id&&page.classList.contains('active');
      const message=text=>body.replaceChildren(node('p',label(text)));
      if(page.id==='rank'){message('No public ranking is available yet.');return;}
      if(page.id==='premium'){message('No paid plans are available.');return;}
      if(!owner){
        message('Sign in to view your data.');
        body.append(button('Log in',openAuth,true));
        return;
      }
      message('Waiting for data…');
      try{
        if(page.id==='connect'){
          const follows=unwrap(await client.from('artist_follows').select('artist_id,artists(artist_name)')
            .eq('user_id',owner).order('created_at',{ascending:false}));
          if(!valid())return;
          body.replaceChildren(node('h2',label('Followed artists')));
          if(!follows.length)empty(body);
          for(const follow of follows){
            const name=follow.artists?.artist_name;
            if(name)body.append(button(name,()=>window.indieOpenArtist(follow.artist_id)));
          }
          body.append(button('Reports and support',()=>void open('support')));
          return;
        }
        await renderAnalytics(body,valid);
      }catch(error){if(valid())message(errorMessage(error));}
    }
    document.addEventListener('indie-view',renderBrandPage);
    document.addEventListener('indie-language',renderBrandPage);
    function resume() {
      void renderBrandPage();
      if(requestedScreen&&getUser())void open(requestedScreen);
    }
    return {open,refreshAccess,reset,resume};
  };
})();
