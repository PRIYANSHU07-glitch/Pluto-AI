// A tilted orbital plane, a close approach to Pluto, then a low view over the ice.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('space'), ctx = canvas.getContext('2d');
  const landing = $('landing'), relief = landing.lastElementChild;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const effects = $('starlight'), fx = effects.getContext('2d');
  const tau = 2*Math.PI, clamp = x => Math.max(0,Math.min(1,x));
  const mix = (a,b,u) => a+(b-a)*u;
  const ease = x => (x=clamp(x), x*x*(3-2*x));
  const smoother = x => {x=clamp(x);return x*x*x*(x*(x*6-15)+10)};
  const duration = 12000;
  const journeySpeed = 26500/duration;
  let elapsed = 0, paused = false, last = 0, raf, w, h, compact;
  let seed = 84;
  const rnd = () => (seed=Math.imul(16807,seed)>>>0)/4294967296;
  const stars = Array.from({length:660},()=>[rnd(),rnd(),rnd(),rnd()*tau]);
  const pointer = {x:-9999,y:-9999};
  let projected = [], bursts = [];
  const motes = Array.from({length:100},()=>[rnd(),rnd(),rnd(),rnd()*tau]);
  const grid = Float32Array.from({length:65536},rnd);
  function noise(x,y) {
    const i=Math.floor(x), j=Math.floor(y), u=ease(x-i), v=ease(y-j);
    const at = (a,b) => grid[(a&255)+((b&255)<<8)];
    return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v);
  }
  // Cache shaded spheres. Surface relief, cloud bands and limb light vary by body.
  function sphere(i, rgb, size) {
    const c=document.createElement('canvas');
    c.width=c.height=size;
    const g=c.getContext('2d'), image=g.createImageData(size,size), data=image.data;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
      const u=(2*x+1)/size-1,v=(2*y+1)/size-1,r=u*u+v*v;
      if(r>1) continue;
      const z=Math.sqrt(1-r), k=(y*size+x)*4;
      const a=3*u+z*2+12, b=3*v+z+7;
      const n=noise(a,b)+.55*noise(a*4,b*4)+.28*noise(a*12,b*12)+.18*noise(a*41,b*41)-1;
      let color=rgb, albedo=1+n*.55;
      if(i===2) color=n>.1?[121,164,118]:n<-.19?[169,204,237]:rgb;
      if(i===4||i===5||i===7) {
        const lat=v+.13*u+.034*n;
        albedo=.92+.14*Math.sin(26*lat)+.09*Math.cos(76*lat)+.1*n;
        if(i===4 && Math.sin(lat*14)>.45) color=[191,117,71];
      }
      if(i===8) color=n>.01?[236,215,191]:n>-.22?[203,151,113]:[128,79,64];
      const moon=i===9;
      const lit=moon?(-u*.74+v*.52-z*.45):(-u*.82-v*.32+z*.47);
      const rim=Math.pow(1-z,3);
      const brightness=(.025+Math.pow(clamp(lit),.76)*1.17)*albedo;
      for(let j=0;j<3;j++)data[k+j]=[4,7,17][j]+color[j]*brightness+rim*(moon?65:108)*(.25+clamp(lit))*(1+j*.25);
      data[k+3]=255*clamp((1-r)*size*.26);
    }
    g.putImageData(image,0,0);return c;
  }
  const spheres=[[178,159,147],[248,187,111],[44,132,236],[225,105,70],[246,201,158],[239,206,146],[122,225,230],[58,115,249],[230,202,185],[165,163,182]]
    .map((color,i)=>sphere(i,color,i===8?560:i===9?280:112));
  // A surface map rolls around the sphere while the sun-facing crescent stays fixed.
  const moonSize=220, moonTextureWidth=512, moonTextureHeight=256;
  const moonTexture=new Float32Array(moonTextureWidth*moonTextureHeight);
  for(let y=0;y<moonTextureHeight;y++)for(let x=0;x<moonTextureWidth;x++) {
    const longitude=x/moonTextureWidth*tau, latitude=(y/moonTextureHeight-.5)*Math.PI;
    const a=10+3*Math.cos(longitude)*Math.cos(latitude),b=8+3*Math.sin(latitude),c=3*Math.sin(longitude)*Math.cos(latitude);
    const n=noise(a+c*.31,b)+.4*noise(a*4+c*.65,b*4)+.17*noise(a*15+c,b*15);
    moonTexture[y*moonTextureWidth+x]=Math.max(.38,Math.min(1.23,.22+.83*n));
  }
  const moonCanvas=document.createElement('canvas');
  moonCanvas.width=moonCanvas.height=moonSize;
  const moonContext=moonCanvas.getContext('2d'),moonImage=moonContext.createImageData(moonSize,moonSize);
  const moonPixels=[];
  for(let y=0;y<moonSize;y++)for(let x=0;x<moonSize;x++) {
    const u=(2*x+1)/moonSize-1,v=(2*y+1)/moonSize-1,r=u*u+v*v;
    if(r>1)continue;
    const z=Math.sqrt(1-r),lit=clamp(-u*.74+v*.52-z*.45);
    moonPixels.push({i:(y*moonSize+x)*4,x:Math.atan2(u,z)/tau*moonTextureWidth,y:(Math.asin(v)/Math.PI+.5)*(moonTextureHeight-1),
      shade:.09+Math.pow(lit,.76)*1.1,rim:Math.pow(1-z,3)*(.25+lit),alpha:255*clamp((1-r)*moonSize*.26)});
  }
  let moonFrame=-1;
  function updateMoon(t) {
    const step=Math.floor(t*20);
    if(step===moonFrame)return;
    moonFrame=step;
    const spin=step/20/45*moonTextureWidth;
    const data=moonImage.data;
    for(const p of moonPixels) {
      const tx=((p.x+spin)%moonTextureWidth+moonTextureWidth)%moonTextureWidth;
      const x=Math.floor(tx),y=Math.floor(p.y),u=tx-x,v=p.y-y;
      const at=(i,j)=>moonTexture[Math.min(j,moonTextureHeight-1)*moonTextureWidth+(i%moonTextureWidth)];
      const surface=mix(mix(at(x,y),at(x+1,y),u),mix(at(x,y+1),at(x+1,y+1),u),v);
      for(let k=0;k<3;k++)data[p.i+k]=[4,7,17][k]+[175,172,192][k]*p.shade*surface+p.rim*(65+k*15);
      data[p.i+3]=p.alpha;
    }
    moonContext.putImageData(moonImage,0,0);
  }
  spheres[9]=moonCanvas;

  function glow(x,y,r,color) {
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,color);grad.addColorStop(1,'transparent');
    ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function planet(i,x,y,r) {
    if(x+r*2<0||x-r*2>w||y-r*2>h||y+r*2<0)return;
    ctx.save();ctx.translate(x,y);
    function rings(front) {
      ctx.save();ctx.rotate(-.32);
      for(let j=0;j<22;j++) {
        const radius=r*(1.25+.047*j);
        ctx.beginPath();ctx.ellipse(0,0,radius,radius*.24,0,front?0:Math.PI,front?Math.PI:tau);
        ctx.lineWidth=Math.max(.65,r*.036);
        ctx.strokeStyle=j===14?'#201828':'rgba(252,214,168,'+(.46+.32*Math.sin(j*2))+')';ctx.stroke();
      }
      ctx.restore();
    }
    if(i===5) rings(false);
    ctx.drawImage(spheres[i],-r,-r,r*2,r*2);
    if(i===5)rings(true);
    ctx.restore();
  }
  function frame() {
    const t=elapsed/1000, journey=t*journeySpeed;
    const approach=smoother((journey-3)/19), descent=smoother((journey-8)/12);
    const travel=smoother((journey-3)/23);
    const zoom=Math.exp(travel*5.3);
    ctx.clearRect(0,0,w,h);
    fx.clearRect(0,0,w,h);
    projected = [];
    for (const [x,y,size,offset] of stars) {
      const scale=1+size*(approach*.25+descent*.16);
      const drift=(t*(.3+size*.85)+size*travel*40);
      const px=(((x-.42)*scale+.42)*w+drift+Math.sin(t*.025+offset)*3*size+w*2)%(w+24)-12;
      const py=(((y-.57)*scale+.57)*h-drift*.24+Math.cos(t*.03+offset)*3*size+h*2)%(h+24)-12;
      projected.push([px,py]);
      const proximity=clamp(1-Math.hypot(px-pointer.x,py-pointer.y)/75);
      if(proximity>0) {
        fx.save();fx.globalAlpha=proximity*.8;
        const halo=fx.createRadialGradient(px,py,0,px,py,12);
        halo.addColorStop(0,'#dceeff');halo.addColorStop(.12,'#afceff');halo.addColorStop(1,'transparent');
        fx.fillStyle=halo;fx.fillRect(px-12,py-12,24,24);
        fx.restore();
      }
      const r=.35+size**5*1.12;
      ctx.fillStyle='rgba(194,221,255,'+(.63+.17*Math.sin(t*(.13+size*.12)+offset))+')';
      ctx.fillRect(px,py,r,r);
      if(size>.98) {
        ctx.fillRect(px-3,py+.45,7.5,.5);ctx.fillRect(px+.45,py-3,.5,7.5);
        glow(px,py,8,'#689fff88');
      }
    }
    const unit=compact?Math.min(w*1.08,h*.57):Math.min(w*.61,h*1.13);
    const sx=compact?w*.05:w*.068, sy=compact?h*.92:h*.817;
    const orbit=[.083,.142,.217,.28,.377,.52,.633,.733,.826];
    function position(i) {
      const angle=[-.36,.49,-.65,.31,-.36,.55,-.62,.15,-.32][i]+(3+7*Math.tanh((journey-3)/7))*.032/(orbit[i]+.19);
      const x=orbit[i]*unit*Math.cos(angle),y=orbit[i]*unit*Math.sin(angle)*.28;
      return [sx+x*.988+y*.155,sy+y*.988-x*.155];
    }
    const [px,py]=position(8);
    const radius=unit*.014*zoom;
    const targetX=mix(px,w*.32,smoother((journey-3)/18));
    const targetY=mix(py,h*.70+radius,descent);
    if(journey<17){
      ctx.save();ctx.globalAlpha=1-smoother((journey-7)/10);
      ctx.translate(targetX,targetY);ctx.scale(zoom,zoom);ctx.translate(-px,-py);
      ctx.strokeStyle='rgba(180,203,255,.31)';ctx.lineWidth=.85/zoom;
      for(const a of orbit) {
        ctx.beginPath();ctx.ellipse(sx,sy,unit*a,unit*a*.28,-.156,0,tau);ctx.stroke();
      }
      glow(sx,sy,unit*.23,'#ff883a99');glow(sx,sy,unit*.106,'#ffb54af0');
      const sun=ctx.createRadialGradient(sx,sy,0,sx,sy,.047*unit);
      sun.addColorStop(0,'#fffde2');sun.addColorStop(.8,'#ffe5a2');sun.addColorStop(1,'#ffb147');
      ctx.fillStyle=sun;ctx.beginPath();ctx.arc(sx,sy,.047*unit,0,tau);ctx.fill();
      [.007,.011,.013,.009,.037,.028,.018,.018].forEach((r,i)=>planet(i,...position(i),unit*r));
      ctx.restore();
    }
    const land=smoother((journey-20)/6.5);
    if(journey<26.5) {
      ctx.save();ctx.globalAlpha=1-smoother((journey-22)/4.5);
      const centerY=targetY;
      glow(targetX,centerY,radius*1.28,'#809cff9c');
      planet(8,targetX,centerY,radius);
      ctx.restore();
    }
    if(land>0) {
      ctx.globalAlpha=land;
      // Keep the silhouette and lighting fixed while longitude turns beneath them.
      const mx=w*(compact?.59:.485),my=h*(compact?.056:.29);
      updateMoon(Math.max(0,t-20/journeySpeed));
      glow(mx,my,unit*.165,'#789aff50');
      planet(9,mx,my,unit*(compact?.044:.109));
      ctx.globalAlpha=1;
    }
    const rise=smoother((journey-23)/10)*(compact?12:26);
    landing.style.setProperty('--sun-rise',rise+'px');
    for(const [x,y,size,offset] of motes) {
      const warm=size>.57;
      const px=warm ? w*.32+Math.sin(offset+t*.12)*(compact?70:155)*x : x*w+Math.sin(t*.15+offset)*13;
      const py=warm ? h*(compact?.817:.717)-rise-((y*110+t*3)%110) : (y*h-t*(1.5+size*2)%h+h)%h;
      fx.globalAlpha=(warm?land:1)*(.12+.22*(.5+.5*Math.sin(t+offset)));
      fx.fillStyle=warm?'#ffdb9c':'#a9cfff';fx.beginPath();fx.arc(px,py,.5+size*.85,0,tau);fx.fill();
    }
    bursts=bursts.filter(b=>t-b.born<1.1);
    for(const b of bursts) {
      const age=t-b.born;
      fx.globalAlpha=Math.max(0,1-age/1.1);
      fx.strokeStyle='#c9e1ff';fx.lineWidth=1;
      fx.beginPath();fx.arc(b.x,b.y,2+age*32,0,tau);fx.stroke();
      for(let i=0;i<18;i++){
        const angle=i*tau/18+b.seed,speed=17+(i%4)*13;
        const px=b.x+Math.cos(angle)*age*speed,py=b.y+Math.sin(angle)*age*speed+age*age*12;
        fx.fillStyle=i%3===0?'#fbdca8':'#c2daff';
        fx.fillRect(px-1.5,py-.5,3,1);fx.fillRect(px-.5,py-1.5,1,3);
      }
    }
    fx.globalAlpha=1;
    landing.style.opacity=land;
    relief.style.transform='scale('+mix(1.16,1.014,smoother((journey-20)/10))+')';
  }
  function loop(now) {
    if(paused||document.hidden)return;
    const dt=now-last;
    if(!last||dt>=(elapsed>duration?47:25)) {
      elapsed+=last?Math.min(dt,100):0;last=now;frame();
    }
    raf=requestAnimationFrame(loop);
  }
  function resize() {
    w=canvas.clientWidth;h=canvas.clientHeight;compact=w<=820;
    const ratio=Math.min(devicePixelRatio,1.6,Math.sqrt(3300000/(w*h)));
    for(const c of [canvas,effects]){c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);c.getContext('2d').setTransform(ratio,0,0,ratio,0,0);}
    frame();
  }
  function play(value) {
    paused=!value;cancelAnimationFrame(raf);last=0;
    if(!paused&&!document.hidden)raf=requestAnimationFrame(loop);
  }
  function coordinates(e) {
    const box=canvas.getBoundingClientRect();return {x:e.clientX-box.left,y:e.clientY-box.top};
  }
  function overControls(e) {return e.target.closest('a,button,input,label,.login-card');}
  document.addEventListener('pointermove', e=>{
    Object.assign(pointer,overControls(e)?{x:-9999,y:-9999}:coordinates(e));
  },{passive:true});
  document.addEventListener('pointerleave',()=>Object.assign(pointer,{x:-9999,y:-9999}));
  document.addEventListener('pointerdown',e=>{
    if(overControls(e)||reduced.matches)return;
    const point=coordinates(e);
    const star=projected.reduce((best,s)=>Math.hypot(s[0]-point.x,s[1]-point.y)<best.distance?
      {x:s[0],y:s[1],distance:Math.hypot(s[0]-point.x,s[1]-point.y)}:best,{...point,distance:25});
    bursts.push({x:star.x,y:star.y,born:elapsed/1000,seed:rnd()*tau});
    bursts=bursts.slice(-7);
  });
  function reset(){elapsed=reduced.matches?duration+8000:0;bursts=[];resize();play(!reduced.matches)}
  reduced.addEventListener('change',reset);
  addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>play(!paused));
  reset();
})();
