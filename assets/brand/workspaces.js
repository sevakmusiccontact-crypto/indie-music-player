(() => {
  const roles = {owner:'Owner', administrator:'Admin', moderator:'Moderator', artist:'Artist', listener:'Listener'};
  const statusLabels = {draft:'Drafts', pending:'Pending', published:'Published', rejected:'Rejected',
    approved:'Verified', open:'Open', closed:'Closed', report:'Report', support:'Support'};
  const releaseTypes={single:'Single',ep:'EP',album:'Album'};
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
    const tabs=view.querySelector('.workspace-tabs');
    const panel=view.querySelector('.workspace-content');
    const banner=view.querySelector('.workspace-banner');
    const status=view.querySelector('[role=status]');
    const adminLink=document.getElementById('workspaceAdmin');
    const studioLink=document.getElementById('profileStudio');
    const membership=document.getElementById('profileMembership');
    const securityLink=document.getElementById('workspaceSecurity');
    const supportLink=document.getElementById('workspaceSupport');
    let active, section, requestedScreen, page=0, generation=0, loading=false;
    let access=null;

    const showLink = (link, visible) => { link.hidden=link.parentElement.hidden=!visible; };
    const paintMembership=()=>{membership.textContent=label(access?.roles.includes('owner')?'INDIE MUSIC OWNER':'INDIE MUSIC MEMBER');};
    const announce = key => { status.textContent=label(key); };
    const errorMessage = error => ({
      '42501':error?.message==='Fresh TOTP verification required'?'Enter a fresh authenticator code and try again.':'Access denied.',
      founder_totp:'Authenticator verification failed. Try a current code.',
      founder_input:'Complete the rights declaration and enter a six-digit code.'
    })[error?.code] || 'The operation could not be completed.';
    const unwrap = result => { if(result.error) throw result.error; return result.data; };
    const rpc=async (name,args) => unwrap(await client.rpc(name,args));
    const icon=kind=>window.indieDashboardIcon(kind);
    const workspaceLogo=kind=>'assets/brand/logos/'+(kind==='admin'?'indie-admin-transparent.png':'indie-studio-transparent.svg');
    const go=next=>{section=next;page=0;void render();};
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
      if(access.admin_rank>=2) items.push(['genres','Genres'],['audit','Audit log']);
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
        paintMembership();
        showLink(supportLink,true);
        return value;
      } catch {
        if(authenticated===getUser()?.id) {
          access=null;
          adminLink.hidden=true;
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
      'role.granted':'Role granted','role.revoked':'Role revoked','owner.bootstrapped':'Owner assigned',
      'owner.artist_enabled':'Artist profile access enabled','artist.verification_changed':'Artist verification updated',
      'verification.decided':'Verification decision recorded','release.approved':'Release approved',
      'release.rejected':'Release rejected','release.unpublished':'Release unpublished',
      'release.founder_published':'Founder Publication','genre.saved':'Genre saved','case.closed':'Support case closed'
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
      if(access.admin_rank<2||!artist?.user_id||artist.user_id===getUser()?.id)return;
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
      if((row.status==='pending'&&mayReview)||(row.status==='published'&&access.admin_rank>=2)) {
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
    async function admin(target) {
      if(access.admin_rank===0) {
        await security(target);
        return;
      }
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
      let artistById=new Map(), releaseById=new Map();
      if(filtered.length&&section==='verification') {
        const artists=unwrap(await client.from('artists').select('id,user_id,avatar_url').in('id',filtered.map(row=>row.artist_id)));
        artistById=new Map(artists.map(artist=>[artist.id,artist]));
      } else if(filtered.some(row=>row.status==='pending')&&['catalog','releases','moderation'].includes(section)) {
        const releases=unwrap(await client.from('releases').select('id,artists(user_id)').in('id',filtered.filter(row=>row.status==='pending').map(row=>row.id)));
        releaseById=new Map(releases.map(row=>[row.id,row.artists?.user_id]));
      }
      for(const row of filtered) {
        if(section==='verification')verification(target,row,artistById.get(row.artist_id));
        else if(['catalog','releases','moderation'].includes(section)) {
          const owner=releaseById.get(row.id);
          catalog(target,row,access.admin_rank>=1&&!!owner&&owner!==getUser()?.id);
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
    function draftForm(target, artist, row, allGenres) {
      const editor=form(target,'Save draft',async()=>{
        const coverPath=(await upload('covers',cover.files[0]))||row?.cover_path||null;
        await rpc('indie_save_draft',{release:row?.id??null,artist:artist.id,title:name.value,kind:kind.value,
          date:date.value||null,credits:credits.value,description:description.value,cover:coverPath,
          genres:[...selected.selectedOptions].map(option=>option.value)});
        if(section==='upload')section='releases';
      });
      const name=field(editor.container,'Release title','text',{required:'',maxlength:160},row?.title);
      const kind=field(editor.container,'Release type','select',{required:''});
      options(kind,[['single',label('Single')],['ep','EP'],['album',label('Album')]],row?[row.release_type]:['single']);
      const date=field(editor.container,'Release date','date',{},row?.release_date);
      const credits=field(editor.container,'Credits','textarea',{maxlength:1000},row?.credits);
      const description=field(editor.container,'Description','textarea',{maxlength:2000},row?.description);
      const selected=field(editor.container,'Select genres (up to eight)','select',{multiple:''});
      options(selected,allGenres.map(g=>[g.id,g.name]),(row?.release_genres||[]).map(g=>g.genre_id));
      const cover=field(editor.container,'Cover image','file',{accept:'image/jpeg,image/png'});
      editor.container.append(node('small',label('Accepted files: JPEG or PNG, up to 5 MB.')));
      editor.finish();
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
    function studioRelease(item, artist, row, allGenres, decisions) {
      releaseCover(item,row.cover_path);
      if(row.status==='rejected') {
        if(decisions[row.id])item.append(node('p',decisions[row.id]));
        item.append(button('Reopen draft',action(()=>rpc('indie_reopen_rejected_release',{target_release:row.id}))));
      }
      for(const track of row.tracks||[]) {
        const trackEntry=entry(item,track.track_number+' · '+track.title);
        if(track.audio_path)addPreview(trackEntry,track.audio_path);
        if(row.status==='draft') {
          const details=node('details',null);
          details.append(node('summary',label('Edit track')));
          const edit=form(details,'Save',async()=>{
            const audioPath=await upload('audio',file.files[0]);
            const changes={title:name.value.trim(),track_number:Number(position.value)};
            if(audioPath) {
              changes.audio_path=audioPath;
              changes.duration_seconds=await audioDuration(file.files[0]);
            }
            unwrap(await client.from('tracks').update(changes).eq('id',track.id).select('id').single());
          });
          const name=field(edit.container,'Track title','text',{required:'',maxlength:160},track.title);
          const position=field(edit.container,'Track number','number',{min:1,max:999,required:''},track.track_number);
          const file=field(edit.container,'Audio file','file',{accept:'audio/*'});
          edit.finish();
          trackEntry.append(details,button('Remove track',action(async()=>{
            unwrap(await client.from('tracks').delete().eq('id',track.id).select('id').single());
          })));
        }
      }
      if(row.status!=='draft')return;
      draftForm(item,artist,row,allGenres);
      const uploadTrack=form(item,'Add track',async()=>{
        const audioPath=await upload('audio',file.files[0]);
        const duration=await audioDuration(file.files[0]);
        unwrap(await client.from('tracks').insert({release_id:row.id,title:titleField.value.trim(),track_number:Number(number.value),audio_path:audioPath,duration_seconds:duration})
          .select('id').single());
      });
      const titleField=field(uploadTrack.container,'Track title','text',{required:'',maxlength:160});
      const number=field(uploadTrack.container,'Track number','number',{min:1,max:999,required:''},
        1+Math.max(0,...(row.tracks||[]).map(track=>track.track_number)));
      const file=field(uploadTrack.container,'Audio file','file',{accept:'audio/*',required:''});
      uploadTrack.container.append(node('small',label('Accepted audio files: up to 50 MB.')));
      uploadTrack.finish();
      item.append(button('Submit for review',action(()=>rpc('indie_submit_release',{target_release:row.id})),true));
    }
    async function studio(target) {
      if(!access.roles.includes('artist')) {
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
      const artists=unwrap(await client.from('artists').select('id,artist_name,bio,verified').eq('user_id',getUser().id).order('id'));
      if(section==='artist'||!artists.length) {
        for(const artist of artists.length?artists:[null]) {
          const editor=form(target,'Save',async()=>{
            const details={artist_name:name.value.trim(),bio:bio.value.trim()};
            const query=client.from('artists');
            unwrap(await (artist?query.update(details).eq('id',artist.id):query.insert({...details,user_id:getUser().id})).select('id').single());
          });
          const name=field(editor.container,'Artist name','text',{required:'',maxlength:120},artist?.artist_name);
          const bio=field(editor.container,'Biography','textarea',{maxlength:2000},artist?.bio);
          editor.finish();
          if(!artist)continue;
          const data=await rpc('indie_studio_overview',{artist:artist.id});
          if(artist.verified||data.verification==='pending')target.append(node('p',label(artist.verified?'Verified':'Pending')));
          else {
            const request=form(target,'Request verification',()=>rpc('indie_request_verification',{artist:artist.id,note:note.value}));
            const note=field(request.container,'Verification note','textarea',{required:'',maxlength:1000});
            request.finish();
          }
        }
        return;
      }
      const allGenres=['releases','upload'].includes(section)?await genres():null;
      const founderUser=access.roles.includes('owner')?getUser().id:null;
      let founderCheck;
      for(const artist of artists) {
        if(section==='upload') {
          draftForm(dashboardBox(target,'New draft','upload'),artist,null,allGenres);
          continue;
        }
        const data=await rpc('indie_studio_overview',{artist:artist.id});
        if(['overview','analytics'].includes(section)) {
          const listens=await rpc('indie_listen_stats',{artist:artist.id});
          if(section==='overview') {
            const profile=dashboardBox(target,'Artist profile','artist');
            const identity=node('div',null,{class:'dashboard-artist'});
            const initial=node('span',Array.from(artist.artist_name)[0]?.toLocaleUpperCase(),{class:'dashboard-artist-initial','aria-hidden':'true'});
            const info=node('div',null);
            info.append(node('strong',artist.artist_name),artist.verified?pill('approved'):node('span',label('Unverified'),{class:'workspace-status-pill'}),
              button('Edit artist profile',()=>go('artist')));
            identity.append(initial,info);
            profile.append(identity);
            const uid=getUser().id;
            const photo=await client.from('profiles').select('avatar_url').eq('id',uid).maybeSingle();
            const avatar=photo.data?.avatar_url;
            if(typeof avatar==='string'&&avatar.startsWith('profile-avatars/'+uid+'/')) {
              const path=avatar.slice('profile-avatars/'.length);
              if(/^[-a-f0-9]+\/[-a-f0-9]+\.jpg$/i.test(path)) {
                const {data}=await client.storage.from('profile-avatars').createSignedUrl(path,120);
                if(data?.signedUrl) {
                  const img=node('img',null,{alt:'',src:data.signedUrl});
                  img.addEventListener('error',()=>img.replaceWith(initial));
                  initial.replaceWith(img);
                }
              }
            }
          }
          stats(dashboardBox(target,'Listening statistics','analytics'),[['Qualified listens (30 days)',listens.listens,'play'],
            ['Unique listeners (30 days)',listens.listeners,'headphones'],['Followers',data.followers,'users'],['Published',data.published,'releases']]);
          if(section==='analytics') {
            soon(dashboardBox(target,'Listening trends','activity'));
            continue;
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
          continue;
        }
        const releases=unwrap(await client.from('releases')
          .select('id,title,release_type,release_date,status,credits,description,cover_path,tracks(id,title,track_number,audio_path),release_genres(genre_id)')
          .eq('artist_id',artist.id).order('created_at',{ascending:false}).range(page*25,page*25+24));
        const ownedPath=path=>typeof path==='string'&&path.startsWith(founderUser+'/');
        const candidates=founderUser?releases.filter(row=>row.status==='pending'&&row.title?.trim()&&row.credits?.trim()&&
          releaseTypes[row.release_type]&&row.release_genres?.length&&ownedPath(row.cover_path)&&row.tracks?.length&&
          row.tracks.every(track=>track.title?.trim()&&track.track_number>=1&&ownedPath(track.audio_path))):[];
        const factors=candidates.length&&access.aal2?await (founderCheck??=founderAvailability()):[];
        const [covers,audio]=factors.length?await Promise.all([
          founderMedia('covers',candidates.map(row=>row.cover_path)),
          founderMedia('audio',candidates.flatMap(row=>row.tracks.map(track=>track.audio_path)))
        ]):[new Set(),new Set()];
        const eligible=new Set(candidates.filter(row=>covers.has(row.cover_path)&&
          row.tracks.every(track=>audio.has(track.audio_path))).map(row=>row.id));
        if(candidates.length&&!access.aal2)target.append(button('Confirm two-factor authentication',()=>void open('security'),true));
        const details=node('details',null,{class:'workspace-panel'});
        details.append(node('summary',label('New draft')));
        draftForm(details,artist,null,allGenres);
        target.append(details);
        for(const row of releases) {
          const item=entry(target,row.title);
          item.append(pill(row.status));
          studioRelease(item,artist,row,allGenres,data.decisions);
          if(eligible.has(row.id))founderForm(item,row,factors);
        }
        if(!releases.length)empty(target);
        if(artists.length===1)pager(target,releases.length);
      }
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
      const editor=form(target,'Send',()=>rpc('indie_open_case',{case_kind:kind.value,body:message.value}));
      const kind=field(editor.container,'Reports and support','select');
      options(kind,[['support',label('Support')],['report',label('Report')]]);
      const message=field(editor.container,'Message','textarea',{required:'',maxlength:2000});
      editor.finish();
      for(const row of await rpc('indie_my_cases'))supportCase(target,row,false);
    }
    async function render() {
      if(!active)return;
      const token=++generation;
      const current=active;
      const staging=document.createDocumentFragment();
      const choices=current==='admin'&&access?.admin_rank?adminTabs():
        current==='studio'&&access?.roles.includes('artist')?[['overview','Overview'],['releases','Releases'],['upload','Upload music'],
          ['analytics','Listening statistics'],['artist','Artist profile']]:[];
      const tabButtons=choices.map(([id,text])=>{
        const tab=button(text,()=>go(id));
        tab.prepend(icon(id));
        tab.setAttribute('aria-current',String(id===section));
        return tab;
      });
      tabs.replaceChildren();
      if(['admin','studio'].includes(current)) {
        tabs.append(node('img',null,{src:workspaceLogo(current),alt:'',class:'dashboard-nav-brand'}));
        tabs.append(...tabButtons.slice(0,4));
        const more=node('details',null,{class:'dashboard-nav-more'});
        more.append(node('summary',label('More')), ...tabButtons.slice(4));
        more.open=window.matchMedia('(min-width: 1000px)').matches||choices.findIndex(([id])=>id===section)>=4;
        shortcuts(more,[['overview','INDIE MUSIC',()=>showView('home',null,true)],['artist','INDIE PROFILE',openProfile]]);
        tabs.append(more);
      }
      announce('Waiting for data…');
      try {
        if(!access&&current!=='security')staging.append(node('p',label('This section is not available yet.')));
        else await {admin,studio,security,support}[current](staging);
        if(token===generation) { stopPreviews();panel.replaceChildren(staging);announce(''); }
      } catch(error) {
        if(token===generation) { stopPreviews();panel.replaceChildren();announce(errorMessage(error)); }
      }
    }
    async function open(screen) {
      if(!getUser()) { requestedScreen=screen; openAuth(); return; }
      requestedScreen=null;
      active=screen;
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
      if(!keepDestination)requestedScreen=null;
      active=access=null;
      stopPreviews();
      panel.replaceChildren();
      tabs.replaceChildren();
      adminLink.hidden=true;
      paintMembership();
      showLink(supportLink,false);
    }

    document.getElementById('openStudio').onclick=()=>void open('studio');
    studioLink.onclick=()=>void open('studio');
    adminLink.onclick=()=>void open('admin');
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
    function resume() {
      if(requestedScreen&&getUser())void open(requestedScreen);
    }
    return {refreshAccess,reset,resume};
  };
})();
