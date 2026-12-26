/* Short interface transitions and agent state feedback. */
(P=>{
 const A=P.anim={home:true};const loops=new Set();
 A.reg=a=>(loops.add(a),a);A.unreg=a=>{if(a){a.pause();loops.delete(a)}};
 A.sync=()=>loops.forEach(a=>(document.hidden||!A.home||P.reduced)?a.pause():a.play());
 document.addEventListener('visibilitychange',A.sync);
 function motion(el,frames,options={}){if(!el||P.reduced||!el.animate)return;return el.animate(frames,{duration:240,easing:'cubic-bezier(.22,1,.36,1)',...options})}
 function showState(n){document.body.dataset.agentState=n;const scan=document.getElementById('gScan'),mic=document.getElementById('gMic'),prog=document.getElementById('prog');
  if(scan)scan.style.opacity=n==='thinking'?'.65':'0';if(mic)mic.style.opacity=n==='listening'?'1':'0';if(prog)prog.style.opacity=n==='executing'?'.8':'0';
 }
 ['Idle','Listening','Thinking','Speaking','Executing','Success','Error'].forEach(n=>A['animate'+n]=()=>showState(n.toLowerCase()));
 A.view=id=>{}; // CSS animates the newly visible view.
 A.modal=el=>motion(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}]);
 let toastTimer;A.toast=()=>{const el=document.getElementById('toast');clearTimeout(toastTimer);el.style.opacity='1';motion(el,[{transform:'translateY(-6px)'},{transform:'translateY(0)'}]);toastTimer=setTimeout(()=>el.style.opacity='0',3000)};
 function reveal(sel){document.querySelectorAll(sel).forEach((el,i)=>motion(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{delay:Math.min(i,5)*35,fill:'backwards'}))}
 A.animateTaskCards=()=>{};A.animateReminderCards=()=>{}; // Viewport reveals handle cards.
 A.materialize=el=>el?.classList.contains('card')?undefined:motion(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}]);
 A.complete=el=>motion(el,[{transform:'scale(.98)'},{transform:'scale(1)'}]);A.check=el=>motion(el,[{transform:'scale(.9)'},{transform:'scale(1)'}]);
 A.animateHeroEntrance=()=>{document.body.classList.toggle('reduced',P.reduced);P.robot.build();
  P.core.setState('idle');document.getElementById('boot')?.remove();A.sync()};
})(window.PLUTO);
