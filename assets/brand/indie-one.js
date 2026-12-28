(() => {
  const canvas=document.getElementById('oneWaves');
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const page=document.getElementById('radio');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const visible=()=>page.classList.contains('active')&&!document.hidden;
  let frame=0,last=0,time=0;
  function render(){
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);
    const anchor=document.getElementById('radioConnect');
    const center=(anchor.offsetTop+anchor.offsetHeight*.45)*h/canvas.clientHeight;
    const height=Math.min(h*.23,w*.37);
    for(let layer=0;layer<5;layer++){
      const path=new Path2D();
      const base=center+height*(layer*.22-.45);
      const amplitude=height*(.44-layer*.052);
      for(let n=0;n<=110;n++){
        const t=n/110;
        const y=base+amplitude*(Math.cos(t*6.28+time*.32+layer*.43)*-.76+
          Math.sin(t*14+time*.38-layer*1.7)*.3);
        if(n===0)path.moveTo(0,y);else path.lineTo(w*t,y);
      }
      const fill=new Path2D(path);
      fill.lineTo(w,h);fill.lineTo(0,h);fill.closePath();
      const shine=ctx.createLinearGradient(0,base-amplitude,0,base+amplitude);
      shine.addColorStop(0,'#ffffffb3');
      shine.addColorStop(.4,layer%2?'#9e60e580':'#e7e4ff99');
      shine.addColorStop(1,'#c4b2ed00');
      ctx.fillStyle=shine;
      ctx.fill(fill);
      ctx.strokeStyle='#fff5';ctx.lineWidth=widthAt(9);ctx.stroke(path);
      ctx.strokeStyle='#ffffffc9';ctx.lineWidth=widthAt(1.4);ctx.stroke(path);
    }
    const waveform=ctx.createLinearGradient(0,0,w,0);
    waveform.addColorStop(0,'#ffffff00');waveform.addColorStop(.22,'#ffeeff');
    waveform.addColorStop(.78,'#ffeeff');waveform.addColorStop(1,'#ffffff00');
    ctx.strokeStyle=waveform;
    ctx.lineCap='round';
    const bars=w>700?91:53;
    for(let i=1;i<bars;i++){
      const x=w*i/bars;
      const distance=Math.abs(i/bars-.5);
      const strength=Math.exp(-Math.pow((distance-.22)*13,2));
      const size=height*(.025+.32*strength)*(1+.48*Math.sin(i*2.7+time*1.6));
      ctx.beginPath();ctx.moveTo(x,center-size);ctx.lineTo(x,center+size);
      ctx.lineWidth=widthAt(4);ctx.globalAlpha=.24;ctx.stroke();
      ctx.globalAlpha=.95;ctx.lineWidth=widthAt(1.6);ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function widthAt(px){return px*canvas.width/canvas.clientWidth;}
  function draw(now){
    frame=0;
    if(!visible())return;
    if(!last||now-last>45){
      if(last)time+=Math.min(.1,(now-last)/1000);
      last=now;render();
    }
    if(!motion.matches)frame=requestAnimationFrame(draw);
  }
  function refresh(){
    cancelAnimationFrame(frame);last=0;
    if(!visible()||!canvas.clientWidth||!canvas.clientHeight)return;
    const scale=Math.min(devicePixelRatio,1.5,1440/canvas.clientWidth);
    canvas.width=Math.round(canvas.clientWidth*scale);
    canvas.height=Math.round(canvas.clientHeight*scale);
    frame=requestAnimationFrame(draw);
  }
  new ResizeObserver(refresh).observe(page);
  document.addEventListener('indie-view',refresh);
  document.addEventListener('visibilitychange',refresh);
  motion.addEventListener('change',refresh);
})();
