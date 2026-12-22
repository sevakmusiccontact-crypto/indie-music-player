(() => {
  window.mountIndieReleaseWizard = function ({
    target, state, artist, artists, selectArtist, genres, client, rpc, upload, audioDuration, node, label, field, button, icon,
    unwrap, preview, coverPreview, stopPreviews, submitted, saved, current
  }) {
    const steps = [['Release details','releases'],['Cover','catalog'],['Audio','activity'],['Review','verification']];
    const shell = node('section',null,{class:'release-wizard'});
    const navigation = node('nav',null,{'aria-label':label('Release steps')});
    const card = node('section',null,{class:'release-wizard-card'});
    const message = node('p',null,{role:'status',class:'release-wizard-message'});
    const controls = node('div',null,{class:'release-wizard-controls'});
    const header = node('header',null,{class:'release-wizard-heading'});
    const identity=node('div');
    identity.append(node('h2','INDIE RELEASE WIZARD'),node('p',artist.artist_name,{class:'release-wizard-artist'}));
    header.append(icon('upload'),identity,icon('wave'));
    shell.append(header,navigation,card,message,controls);
    target.append(shell);

    const owns = () => current() && shell.isConnected;
    const validate = key => { throw new Error(key); };
    const draft = () => state.release;
    const whenChanged = () => { state.dirty = true; };
    const wrap = (tag,text,attrs) => node(tag,text,attrs);
    function change(fieldName,value) {
      draft()[fieldName] = value;
      whenChanged();
    }
    state.paintBusy = value => {
      card.inert = value;
      navigation.inert = value;
      controls.inert = value;
      shell.setAttribute('aria-busy',String(value));
    };
    const toggleBusy = value => {
      state.busy = value;
      state.paintBusy(value);
    };
    async function run(work, success) {
      if (state.busy || !owns()) return false;
      toggleBusy(true);
      message.textContent = label('Waiting for data…');
      try {
        await work();
        if (owns()) message.textContent = success ? label(success) : '';
        return true;
      } catch (error) {
        if (owns()) message.textContent = label(error instanceof Error && window.indieWorkspaceCopy[error.message]
          ? error.message : 'The operation could not be completed.');
        return false;
      } finally {
        toggleBusy(false);
      }
    }
    function requireCurrent() {
      if (!owns()) throw new Error('Studio view changed');
    }
    async function saveDraft() {
      const row = draft();
      if (!row.title.trim()) validate('Enter a release title.');
      if (row.release_type === 'single' && row.tracks.length > 1) validate('A single can contain one track.');
      const edits = row.tracks.filter(track=>track.editedTitle!=null);
      for (const track of edits) if (!track.editedTitle.trim()) validate('Enter a track title.');
      if (!state.dirty && row.id && !edits.length) return;
      requireCurrent();
      if (state.dirty || !row.id) row.id = await rpc('indie_save_draft',{
        release:row.id, artist:artist.id, title:row.title, kind:row.release_type, date:row.release_date || null,
        credits:row.credits, description:row.description, cover:row.cover_path, genres:row.genreIds
      });
      saved();
      for (const track of edits) {
        const title = track.editedTitle.trim();
        await updateTrack(track,{title});
        track.title = title;
        delete track.editedTitle;
      }
      state.dirty = false;
    }
    async function move(next) {
      if (state.busy) return;
      if (next > state.step && !await run(async () => {
        if (next >= 2 && !draft().cover_path) validate('Add a cover before continuing.');
        if (next >= 3 && !draft().tracks.length) validate('Add at least one audio track.');
        await saveDraft();
      })) return;
      if (!owns()) return;
      message.textContent = '';
      state.step = next;
      paint(true);
    }
    function filePicker(target,title,hint,accept,multiple,handle) {
      const zone = wrap('div',null,{class:'release-dropzone'});
      const picker = wrap('input',null,{type:'file',accept,hidden:''});
      if (multiple) picker.multiple = true;
      picker.onchange = () => {
        const files = [...picker.files];
        picker.value = '';
        if (files.length) void handle(files);
      };
      for (const event of ['dragenter','dragover','dragleave','drop']) zone.addEventListener(event,e => {
        e.preventDefault();
        zone.classList.toggle('is-dragging',event === 'dragenter' || event === 'dragover');
        if (event === 'drop' && e.dataTransfer.files.length) void handle([...e.dataTransfer.files]);
      });
      zone.append(icon('upload'),wrap('strong',label(title)),wrap('span',label('Drop a file here or choose one.')),wrap('small',label(hint)),
        button(multiple?'Choose files':'Choose file',() => picker.click()),picker);
      target.append(zone);
    }
    function release() {
      const row = draft();
      const artistChoice = field(card,'Release artist','select',{});
      for (const option of artists) artistChoice.append(wrap('option',option.artist_name,{value:option.id}));
      artistChoice.value = artist.id;
      artistChoice.disabled = !!row.id;
      artistChoice.onchange = () => selectArtist(artistChoice.value);
      if (row.id) card.append(wrap('small',label('Artist is fixed once the draft is saved.')));
      const title = field(card,'Release title','text',{maxlength:160,required:''},row.title);
      title.oninput = () => change('title',title.value);
      const types = wrap('div',null,{class:'release-types',role:'group','aria-label':label('Release type')});
      for (const [kind,text,mark] of [['single','Single','releases'],['ep','EP','catalog'],['album','Album','headphones']]) {
        const choice = button(text,() => {
          change('release_type',kind);
          for (const item of types.children) item.setAttribute('aria-pressed',String(item === choice));
        });
        choice.prepend(icon(mark));
        choice.setAttribute('aria-pressed',String(row.release_type === kind));
        types.append(choice);
      }
      card.append(types);
      const date = field(card,'Release date','date',{},row.release_date);
      date.oninput = () => change('release_date',date.value);
      for (const [text,key,length] of [['Credits','credits',1000],['Description','description',2000]]) {
        const input = field(card,text,'textarea',{maxlength:length,rows:2},row[key]);
        input.oninput = () => change(key,input.value);
      }
      const search = field(card,'Search genres','search',{});
      const count = wrap('p',null,{role:'status',class:'release-genre-count'});
      const group = wrap('div',null,{class:'release-genre-list',role:'group','aria-label':label('Genres')});
      const choices = genres.map(genre => {
        const chip = button(genre.name,() => {
          const id = String(genre.id);
          if (row.genreIds.includes(id)) change('genreIds',row.genreIds.filter(value => value !== id));
          else if (row.genreIds.length < 8) change('genreIds',[...row.genreIds,id]);
          chip.setAttribute('aria-pressed',String(row.genreIds.includes(id)));
          tally();
        });
        chip.setAttribute('aria-pressed',String(row.genreIds.includes(String(genre.id))));
        return [genre.name,chip];
      });
      function tally() {
        count.textContent = label('Genres') + ' · ' + row.genreIds.length + ' / 8';
        for (const [,chip] of choices) chip.disabled = row.genreIds.length >= 8 && chip.getAttribute('aria-pressed') !== 'true';
      }
      const filter = () => {
        const query = search.value.trim().toLocaleLowerCase();
        for (const [name,chip] of choices) chip.hidden = !name.toLocaleLowerCase().includes(query);
        none.hidden = choices.some(([,chip])=>!chip.hidden);
      };
      const none = wrap('p',label('No records yet.'),{hidden:''});
      group.append(...choices.map(([,chip])=>chip),none);
      search.oninput = filter;
      card.append(count,group);
      tally();
    }
    function cover() {
      const row = draft();
      const grid = wrap('div',null,{class:'release-media-grid'});
      filePicker(grid,row.cover_path?'Replace cover':'Upload cover','Accepted files: JPEG or PNG, up to 5 MB.',
        'image/jpeg,image/png',false,async files => {
          const ok = await run(async () => {
            const file = files[0];
            if (files.length!==1 || !['image/jpeg','image/png'].includes(file.type) || !file.size || file.size > 5*1024*1024) validate('Invalid cover file.');
            await saveDraft();
            requireCurrent();
            const progress = wrap('progress',null,{'aria-label':label('Upload cover')});
            grid.append(progress);
            try {
              const path = await upload('covers',file);
              requireCurrent();
              change('cover_path',path);
              await saveDraft();
            } finally { progress.remove(); }
          },'Saved.');
          if (ok && owns()) paint();
        });
      if (row.cover_path) {
        const display = wrap('div',null,{class:'release-cover-preview'});
        coverPreview(display,row.cover_path);
        display.append(button('Remove cover',async () => {
          const previous = row.cover_path;
          if (await run(async () => {
            change('cover_path',null);
            try { await saveDraft(); }
            catch(error) { change('cover_path',previous); throw error; }
          },'Saved.') && owns()) paint();
        }));
        grid.append(display);
      }
      card.append(grid);
    }
    const readTracks = async () => unwrap(await client.from('tracks')
      .select('id,title,track_number,audio_path,duration_seconds').eq('release_id',draft().id).order('track_number'));
    function updateTrack(track,changes) {
      requireCurrent();
      return client.from('tracks').update(changes).eq('id',track.id).eq('release_id',draft().id).select('id').single().then(unwrap);
    }
    async function swap(track,other) {
      const a = track.track_number, b = other.track_number;
      const occupied = new Set(draft().tracks.map(item=>item.track_number));
      let spare = 999;
      while (occupied.has(spare) && spare > 0) spare--;
      if (!spare) validate('No free track position.');
      let moved = false;
      try {
        await updateTrack(track,{track_number:spare});
        moved = true;
        await updateTrack(other,{track_number:a});
        await updateTrack(track,{track_number:b});
      } catch (error) {
        if (moved && owns()) {
          const actual = await readTracks();
          const movedTrack = actual.find(item=>item.id===track.id);
          const restore = actual.some(item=>item.track_number===a)?b:a;
          if(movedTrack?.track_number===spare&&!actual.some(item=>item.track_number===restore)) {
            try { await updateTrack(track,{track_number:restore}); } catch {}
          }
          draft().tracks = await readTracks();
        }
        throw error;
      }
      track.track_number = b;
      other.track_number = a;
      draft().tracks.sort((x,y)=>x.track_number-y.track_number);
    }
    function audio() {
      const row = draft();
      const jobs = wrap('ul',null,{class:'release-track-jobs','aria-live':'polite'});
      const list = wrap('ol',null,{class:'release-tracks'});
      const fileHint = 'Accepted audio files: up to 50 MB.';
      async function add(files,replace) {
        const ok = await run(async () => {
          if (row.release_type === 'single' && (files.length !== 1 || (!replace && row.tracks.length))) validate('A single can contain one track.');
          if (files.some(file=>!file.type.startsWith('audio/')||!file.size||file.size>50*1024*1024)) validate('Invalid audio file.');
          const start = Math.max(0,...row.tracks.map(track=>track.track_number));
          if (!replace && start+files.length>999) validate('No free track position.');
          await saveDraft();
          let position = start;
          for (const file of files) {
            requireCurrent();
            const job = wrap('li',file.name);
            const progress = wrap('progress',null,{'aria-label':file.name});
            job.append(progress);
            jobs.append(job);
            try {
              const duration_seconds = await audioDuration(file);
              requireCurrent();
              const audio_path = await upload('audio',file);
              requireCurrent();
              if (replace) {
                await updateTrack(replace,{audio_path,duration_seconds});
                Object.assign(replace,{audio_path,duration_seconds});
              } else {
                const track = {release_id:row.id,title:Array.from(file.name.replace(/\.[^.]+$/,'')).slice(0,160).join('').trim()||label('Audio'),
                  track_number:++position,audio_path,duration_seconds};
                const result = unwrap(await client.from('tracks').insert(track).select('id').single());
                row.tracks.push({...track,id:result.id});
              }
              progress.max = 1;
              progress.value = 1;
            } catch(error) {
              progress.remove();
              job.append(wrap('span',label('The operation could not be completed.')));
              throw error;
            }
          }
        },'Saved.');
        if (owns()) {
          if (ok) paint();
          else paintTracks();
        }
      }
      if (row.release_type !== 'single' || !row.tracks.length) {
        filePicker(card,'Upload audio',fileHint,'audio/*',row.release_type!=='single',files=>add(files));
      }
      function paintTracks() {
        list.replaceChildren();
        for (const [index,track] of row.tracks.entries()) {
          const item = wrap('li',null,{class:'release-track'});
          item.append(wrap('strong',String(track.track_number)+' · '+track.title));
          const duration = seconds(track.duration_seconds);
          if (duration) item.append(wrap('small',duration));
          const title = field(item,'Track title','text',{maxlength:160,required:''},track.editedTitle??track.title);
          title.oninput = () => { track.editedTitle=title.value; whenChanged(); };
          item.append(button('Save track title',async () => {
            if (await run(async () => {
              const value = title.value.trim();
              if (!value) validate('Enter a track title.');
              await updateTrack(track,{title:value});
              track.title = value;
              delete track.editedTitle;
            },'Saved.') && owns()) paintTracks();
          }));
          const replace = wrap('input',null,{type:'file',accept:'audio/*',hidden:''});
          replace.onchange = () => {
            const files = [...replace.files];
            replace.value = '';
            if (files.length) void add(files,track);
          };
          if (track.audio_path) preview(item,track.audio_path);
          if (row.release_type!=='single') {
            for (const [offset,text] of [[-1,'Move track up'],[1,'Move track down']]) {
              const other = row.tracks[index+offset];
              if (other) item.append(button(text,async () => {
                await run(()=>swap(track,other),'Saved.');
                if (owns()) paintTracks();
              }));
            }
          }
          item.append(replace,button('Replace audio',()=>replace.click()),button('Remove track',async () => {
            if (!window.confirm(label('Remove this track from the draft?'))) return;
            if (await run(async () => {
              unwrap(await client.from('tracks').delete().eq('id',track.id).eq('release_id',row.id).select('id').single());
              row.tracks = row.tracks.filter(value=>value!==track);
            },'Saved.') && owns()) paint();
          }));
          list.append(item);
        }
      }
      card.append(jobs,list);
      paintTracks();
    }
    function seconds(value) {
      if (!Number.isFinite(value)) return '';
      return Math.floor(value/60)+':'+String(value%60).padStart(2,'0');
    }
    function review() {
      const row = draft();
      const grid = wrap('div',null,{class:'release-review release-media-grid'});
      const cover = wrap('div',null,{class:'release-cover-preview'});
      coverPreview(cover,row.cover_path);
      const summary = wrap('dl',null);
      const date = row.release_date && new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium',timeZone:'UTC'})
        .format(new Date(row.release_date+'T00:00:00Z'));
      for (const [text,value] of [
        ['Release title',row.title],['Artist name',artist.artist_name],
        ['Release type',label({single:'Single',ep:'EP',album:'Album'}[row.release_type])],
        ['Release date',date],['Genres',genres.filter(genre=>row.genreIds.includes(String(genre.id))).map(genre=>genre.name).join(', ')],
        ['Credits',row.credits],['Description',row.description]
      ]) if (value) summary.append(wrap('dt',label(text)),wrap('dd',value));
      grid.append(cover,summary);
      const list = wrap('ol',null,{class:'release-tracks'});
      for (const track of row.tracks) {
        const item = wrap('li',track.track_number+' · '+track.title,{class:'release-track'});
        if (seconds(track.duration_seconds)) item.append(wrap('small',seconds(track.duration_seconds)));
        if (track.audio_path) preview(item,track.audio_path);
        list.append(item);
      }
      card.append(grid,list);
    }
    function paint(focus=false) {
      stopPreviews();
      navigation.replaceChildren();
      card.replaceChildren();
      controls.replaceChildren();
      for (const [index,[title]] of steps.entries()) {
        const step = button(title,()=>void move(index));
        step.prepend(wrap('span',index<state.step?'✓':String(index+1),{'aria-hidden':'true'}));
        step.disabled = index>state.step;
        if (index===state.step) step.setAttribute('aria-current','step');
        navigation.append(step);
      }
      const [title,mark] = steps[state.step];
      const heading = wrap('h3',label(title),{tabindex:'-1'});
      heading.prepend(icon(mark));
      card.append(heading);
      [release,cover,audio,review][state.step]();
      if (state.step) controls.append(button('Back',()=>void move(state.step-1)));
      controls.append(button('Save draft',async()=>{
        if(await run(saveDraft,'Saved.')&&owns())paint();
      }));
      if (state.step<3) controls.append(button('Next',()=>void move(state.step+1),true));
      else controls.append(button('Submit for review',async () => {
        const successful = await run(async () => {
          await saveDraft();
          requireCurrent();
          await rpc('indie_submit_release',{target_release:draft().id});
        });
        if (successful && owns()) submitted();
      },true));
      toggleBusy(state.busy);
      if (focus) heading.focus();
    }
    paint();
  };
})();
