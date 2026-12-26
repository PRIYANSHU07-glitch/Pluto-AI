/* Animate only while the home visualization is active. */
(P=>{
 let bars=[],mode='idle',amp=.12,external=null,last=0,started=false,request=0;
 function active(){return started&&!document.hidden&&document.getElementById('home').classList.contains('on')&&(mode!=='idle'||external)}
 function schedule(){if(active()&&!request)request=requestAnimationFrame(frame);else if(!active()&&request){cancelAnimationFrame(request);request=0}}
 function frame(now){request=0;if(!active())return;
  if(now-last>=40){last=now;const data=external;external=null;
   bars.forEach((bar,i)=>{const envelope=Math.sin(Math.PI*(i+.5)/bars.length);
    const v=data?.[i]??Math.abs(Math.sin(now*.002*(1+amp*4)+i*.45)*Math.cos(now*.0013+i*.21))*amp;
    const h=3+Math.min(1,Math.max(0,v))*envelope*32;bar.setAttribute('height',h);bar.setAttribute('y',545-h/2)});
  }schedule();
 }
 P.wave={init(){if(started)return;started=true;bars=[...document.querySelectorAll('.wb')];schedule()},
  setMode(m,a){mode=m;amp=a;if(m==='idle'){external=null;bars.forEach(b=>{b.setAttribute('height',3);b.setAttribute('y',543.5)})}schedule()},
  update(d){external=d;schedule()}};
 document.addEventListener('visibilitychange',schedule);document.addEventListener('pluto:view',schedule);
 P.updateWaveform=d=>P.wave.update(d);
})(window.PLUTO);
