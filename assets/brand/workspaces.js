(() => {
  const roles = {owner:'Owner', administrator:'Admin', moderator:'Moderator', artist:'Artist', listener:'Listener'};
  const statusLabels = {draft:'Drafts', pending:'Pending', published:'Published', rejected:'Rejected',
    approved:'Verified', open:'Open', closed:'Closed', report:'Report', support:'Support'};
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

  window.createIndieWorkspaces = function ({client, getUser, openAuth, openPassword, showView}) {
    const view=document.getElementById('workspaceView');
    const title=view.querySelector('h1');
    const logo=view.querySelector('img');
    const tabs=view.querySelector('.workspace-tabs');
    const panel=view.querySelector('.workspace-content');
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
    const errorMessage = error => error?.code==='42501' ? 'Access denied.' : 'The operation could not be completed.';
    const unwrap = result => { if(result.error) throw result.error; return result.data; };
    const rpc=async (name,args) => unwrap(await client.rpc(name,args));
    const stats = (target, parts) => {
      const list=node('div',null,{class:'workspace-stats'});
      for (const [caption,value] of parts) {
        const item=node('div',label(caption),{class:'workspace-stat'});
        item.append(node('strong',value));
        list.append(item);
      }
      target.append(list);
    };
    const empty=(target)=>target.append(node('p',label('No records yet.')));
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
    function form(target, text, handler) {
      const result=node('form',null,{class:'workspace-panel'});
      const submit=node('button',label(text),{type:'submit',class:'primary'});
      result.addEventListener('submit',action(handler));
      target.append(result);
      return {container:result,finish:()=>result.append(submit)};
    }
    const pager=(target,length)=>{
      const bar=node('div',null,{class:'workspace-actions'});
      for(const [text,change,disabled] of [['Previous page',-1,page===0],['Next page',1,length<25]]) {
        const item=button(text,()=>{page+=change;void render();});
        item.disabled=disabled;
        bar.append(item);
      }
      target.append(bar);
    };
    const genres=async()=>unwrap(await client.from('genres').select('id,name').order('name'));
    const adminTabs=()=>{
      const items=[['overview','Overview'],['catalog','Catalog and moderation'],['reports','Reports and support']];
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
    function verification(target,row) {
      const item=entry(target,row.artist_name,statusText(row.status)+' · '+row.note);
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
    function catalog(target,row) {
      const item=entry(target,row.title,row.artist_name+' · '+statusText(row.status));
      if(row.release_date)item.append(node('p',row.release_date));
      if(row.credits)item.append(node('p',row.credits));
      if(row.description)item.append(node('p',row.description));
      if(row.cover_path) {
        const image=node('img',null,{class:'workspace-cover',alt:''});
        void client.storage.from('covers').createSignedUrl(row.cover_path,60).then(({data})=>{
          if(data?.signedUrl)image.src=data.signedUrl;
        }).catch(()=>{});
        item.append(image);
      }
      for(const track of row.tracks||[]) {
        item.append(node('p',track.title));
        if(track.audio_path&&row.status==='pending') {
          const sample=button('Preview audio',action(async()=>{
            const data=unwrap(await client.storage.from('audio').createSignedUrl(track.audio_path,60));
            const audio=node('audio',null,{controls:'',src:data.signedUrl});
            sample.replaceWith(audio);
          },false));
          item.append(sample);
        }
      }
      if(row.status==='pending'||(row.status==='published'&&access.admin_rank>=2)) {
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
      if(section==='overview') {
        const data=await rpc('indie_admin_overview');
        const listens=await rpc('indie_listen_stats',{artist:null});
        stats(target,[['Qualified listens (30 days)',listens.listens],['Unique listeners (30 days)',listens.listeners],['Accounts',data.accounts],['Artists',data.artists],['Releases',data.releases],
          ['Pending',data.pending],['Published',data.published],['Tracks',data.tracks],
          ['Open cases',data.reports],['Verification',data.verification]]);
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
      const records=await rpc('indie_admin_records',{section,page_offset:page*25});
      const renderers={users:adminUser,verification,catalog,reports:(parent,row)=>supportCase(parent,row,true),
        audit:(parent,row)=>entry(parent,row.action,new Date(row.occurred_at).toLocaleString()+' · '+row.target_id+' · '+JSON.stringify(row.details))};
      for(const row of records) renderers[section](target,row);
      if(!records.length)empty(target);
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
    function studioRelease(item, artist, row, allGenres, decisions) {
      if(row.status==='rejected') {
        if(decisions[row.id])item.append(node('p',decisions[row.id]));
        item.append(button('Reopen draft',action(()=>rpc('indie_reopen_rejected_release',{target_release:row.id}))));
      }
      for(const track of row.tracks||[]) {
        const trackEntry=entry(item,track.track_number+' · '+track.title);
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
      const allGenres=section==='releases'?await genres():null;
      for(const artist of artists) {
        const data=await rpc('indie_studio_overview',{artist:artist.id});
        if(section==='overview') {
          entry(target,artist.artist_name);
          const listens=await rpc('indie_listen_stats',{artist:artist.id});
          stats(target,[['Qualified listens (30 days)',listens.listens],['Unique listeners (30 days)',listens.listeners],['Followers',data.followers],['Published',data.published],['Pending',data.pending],['Drafts',data.drafts]]);
          continue;
        }
        const releases=unwrap(await client.from('releases')
          .select('id,title,release_type,release_date,status,credits,description,cover_path,tracks(id,title,track_number),release_genres(genre_id)')
          .eq('artist_id',artist.id).order('created_at',{ascending:false}).range(page*25,page*25+24));
        const details=node('details',null,{class:'workspace-panel'});
        details.append(node('summary',label('New draft')));
        draftForm(details,artist,null,allGenres);
        target.append(details);
        for (const row of releases)studioRelease(entry(target,row.title,statusText(row.status)),artist,row,allGenres,data.decisions);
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
        current==='studio'&&access?.roles.includes('artist')?[['overview','Overview'],['artist','Artist profile'],['releases','Releases']]:[];
      tabs.replaceChildren(...choices.map(([id,text])=>{
        const tab=button(text,()=>{section=id;page=0;void render();});
        tab.setAttribute('aria-current',String(id===section));
        return tab;
      }));
      announce('Waiting for data…');
      try {
        if(!access&&current!=='security')staging.append(node('p',label('This section is not available yet.')));
        else await {admin,studio,security,support}[current](staging);
        if(token===generation) { panel.replaceChildren(staging);announce(''); }
      } catch(error) {
        if(token===generation) { panel.replaceChildren();announce(errorMessage(error)); }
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
      if(!logo.hidden)logo.src='assets/brand/logos/indie-'+screen+'.webp';
      showView('workspaceView',null,true);
      title.focus();
      panel.replaceChildren();
      if(screen!=='security'&&!access)await refreshAccess();
      if(active===screen&&getUser())await render();
    }
    function reset(keepDestination = false) {
      generation++;
      if(!keepDestination)requestedScreen=null;
      active=access=null;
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
      if((active==='security'||(active==='admin'&&!access?.admin_rank))&&event.detail!=='workspaceView') {
        generation++;
        active=null;
        panel.replaceChildren();
      }
    });
    document.addEventListener('indie-language',()=>{
      paintMembership();
      if(view.classList.contains('active')&&active) {
        if(active==='security')return;
        if(active==='support')title.textContent=label('Reports and support');
        void render();
      }
    });
    function resume() {
      if(requestedScreen&&getUser())void open(requestedScreen);
    }
    return {refreshAccess,reset,resume};
  };
})();
