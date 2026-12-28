(() => {
  const canvas=document.getElementById('flowCanvas');
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const player=document.getElementById('audio');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const desktop=matchMedia('(min-width:761px) and (pointer:fine)');
  const canAnimate=()=>!reduced.matches||desktop.matches;
  const visible=()=>!document.hidden&&document.getElementById('flow').classList.contains('active');
  const TAU=2*Math.PI;
  let context, analyser, source, captured, frame=0, previous=0, phase=0;
  let bass=0, mids=0, treble=0, motion=0;
  const bins=new Uint8Array(512);

  // Analyse a tap only. The original element always owns audio output and playback.
  function connect(){
    if(!visible()||player.paused||!canAnimate()||!player.captureStream||!window.AudioContext)return;
    try {
      if(!context){
        context=new AudioContext();
        analyser=context.createAnalyser();
        analyser.fftSize=1024;
        analyser.smoothingTimeConstant=.72;
      }
      if(!captured)captured=player.captureStream();
      if(context.state==='suspended')context.resume().catch(()=>{});
      const track=captured.getAudioTracks()[0];
      if(!track||track===source?.mediaStream.getAudioTracks()[0])return;
      source?.disconnect();
      source=context.createMediaStreamSource(new MediaStream([track]));
      source.connect(analyser);
    } catch {source=null;}
  }
  function band(low,high){
    const step=context.sampleRate/analyser.fftSize;
    let sum=0,count=0;
    for(let i=Math.max(1,Math.floor(low/step));i<Math.min(bins.length,Math.ceil(high/step));i++){
      sum+=bins[i];count++;
    }
    return count?sum/(255*count):0;
  }
  function update(dt){
    const running=!player.paused&&player.readyState>=2&&canAnimate();
    let low=0,mid=0,high=0;
    if(running&&source&&context.state==='running'){
      try {analyser.getByteFrequencyData(bins);}
      catch {bins.fill(0);source.disconnect();source=null;}
      low=band(40,180);mid=band(180,1300);high=band(1300,7200);
    }
    // Reduced motion on desktop: keep only a slow, low-amplitude change.
    const strength=reduced.matches ? .12 : 1;
    low*=strength;mid*=strength;high*=strength;
    const ease=1-Math.exp(-dt*6);
    bass+=(low-bass)*ease;
    mids+=(mid-mids)*ease;
    treble+=(high-treble)*ease;
    motion+=((running?1:0)-motion)*ease;
    phase+=dt*motion*(.38+bass*.65)*strength;
  }

  function ribbon(offset,reverse){
    const shape=new Path2D();
    const direction=reverse?-1:1;
    for(let i=0;i<=144;i++){
      const a=i*TAU/144;
      const wave=Math.cos(3*a+phase*direction+offset*1.7+(reverse?1.6:0));
      const radius= .87 + .095*wave + (.043+.038*mids)*Math.sin(5*a-phase+offset*2.5)
        +.02*Math.sin(7*a+phase+offset*2)+.055*bass*Math.cos(3*a-phase)
        +offset*(.19+.068*Math.cos(4*a-phase*direction));
      const x=radius*Math.cos(a),y=radius*Math.sin(a);
      if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);
    }
    shape.closePath();
    return shape;
  }
  function background(w,h){
    const glow=ctx.createLinearGradient(0,0,w,h);
    glow.addColorStop(0,'#fff0');
    glow.addColorStop(.45,'#fff');
    glow.addColorStop(.8,'#fff4ff');
    glow.addColorStop(1,'#fff4');
    ctx.strokeStyle=glow;
    for(let i=0;i<3;i++){
      const path=new Path2D();
      const shift=Math.sin(phase+i)*h*.015;
      if(i===0){
        path.moveTo(w*.15,-h*.06);
        path.bezierCurveTo(w*.57,h*.12+shift,w*.6,h*.19,w*1.12,h*.23);
      }else{
        path.moveTo(-w*.05,h*(.82+i*.06));
        path.bezierCurveTo(w*.28,h*(.87-i*.06),w*.5,h*1.08+shift,w*1.1,h*(.83+i*.02));
      }
      ctx.lineWidth=w*.035;
      ctx.globalAlpha=.12;
      ctx.stroke(path);
      ctx.lineWidth=w*.011;
      ctx.globalAlpha=.38;
      ctx.stroke(path);
      ctx.lineWidth=w*.003;
      ctx.globalAlpha=.9;
      ctx.stroke(path);
    }
    ctx.globalAlpha=1;
  }
  function draw(){
    const w=canvas.width,h=canvas.height;
    const r=Math.min(w*.51,h*.39);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,w,h);
    background(w,h);
    ctx.translate(w/2,h*.49);
    ctx.scale(Math.min(w*.51,r*1.22),r*1.08);
    const core=ctx.createRadialGradient(-.06,.04,.06,0,0,1.1);
    core.addColorStop(0,'#e5c1f8');
    core.addColorStop(.49,'#e4c2f4');
    core.addColorStop(.78,'#b77adf');
    core.addColorStop(1,'#ad87df00');
    ctx.fillStyle=core;
    ctx.fillRect(-1.15,-1.15,2.3,2.3);
    for(const reverse of [false,true]){
      const color=ctx.createLinearGradient(-.85,reverse?.85:-.85,.85,reverse?-.85:.85);
      color.addColorStop(0,'#fafaff');
      color.addColorStop(.24,'#b7a9ec');
      color.addColorStop(.46,'#ffffff');
      color.addColorStop(.66,'#ab56e4');
      color.addColorStop(.84,'#8223d9');
      color.addColorStop(1,'#faddff');
      ctx.globalAlpha=.78;
      ctx.fillStyle=color;
      const band=ribbon(.5,reverse);
      band.addPath(ribbon(-.5,reverse));
      ctx.fill(band,'evenodd');
      const shine=ctx.createLinearGradient(-.95,-.7,.95,.7);
      shine.addColorStop(0,'#fff');
      shine.addColorStop(.3,'#c7d2ff');
      shine.addColorStop(.5,'#fff');
      shine.addColorStop(.68,'#fff1ff');
      shine.addColorStop(1,'#fff');
      ctx.strokeStyle=shine;
      const strands=w<700?22:30;
      for(let i=0;i<=strands;i++){
        const edge=i===0||i===strands;
        ctx.lineWidth=edge?.008:.0026;
        ctx.globalAlpha=edge?.95:.32+treble*.28;
        ctx.stroke(ribbon(i/strands-.5,reverse));
      }
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='screen';
    for(let i=0;i<4;i++){
      const a=phase*.45+i*TAU/4+.63;
      const x=.83*Math.cos(a),y=.83*Math.sin(a);
      const light=ctx.createRadialGradient(x,y,0,x,y,.26+bass*.13);
      light.addColorStop(0,'#fff');
      light.addColorStop(1,'#fff0');
      ctx.globalAlpha=.63+treble*.35;
      ctx.fillStyle=light;
      ctx.fillRect(x-.4,y-.4,.8,.8);
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';
  }
  function tick(time){
    frame=0;
    if(!visible())return;
    if(!previous||time-previous>=(reduced.matches?100:40)){
      update(previous?Math.min(.1,(time-previous)/1000):.04);
      previous=time;
      draw();
    }
    if(canAnimate()&&(!player.paused||motion>.005))frame=requestAnimationFrame(tick);
    else if(context?.state==='running')context.suspend().catch(()=>{});
  }
  function refresh(){
    cancelAnimationFrame(frame);
    frame=0;
    previous=0;
    if(!visible()){
      if(context?.state==='running')context.suspend().catch(()=>{});
      return;
    }
    const ratio=Math.min(devicePixelRatio||1,1.5,1400/canvas.clientWidth);
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w||!h)return;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    connect();
    frame=requestAnimationFrame(tick);
  }
  for(const event of ['play','playing','pause','ended','emptied','loadedmetadata'])player.addEventListener(event,refresh);
  document.addEventListener('indie-view',refresh);
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  desktop.addEventListener('change',refresh);
  new ResizeObserver(refresh).observe(canvas);
})();
