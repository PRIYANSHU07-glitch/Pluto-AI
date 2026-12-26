/* particles.js — particles travel along orbital paths via anime.path() */
(P=>{P.particles={ps:[],
 init(orbits){const n=P.CORE_CONFIG.particleCount;this.ps=orbits.map(()=>[]);
  for(let i=0;i<n;i++){const k=i%orbits.length;this.ps[k].push(P.svg('circle',{class:'part',cx:0,cy:0,r:(1.4+Math.random()*2.2).toFixed(1)},orbits[k].g))}},
 animate(){P.orbits.forEach((o,k)=>{const p=anime.path(o.path);this.ps[k].forEach(el=>{
   const a=anime({targets:el,translateX:p('x'),translateY:p('y'),duration:6000+k*3000+Math.random()*7000,easing:'linear',loop:true,direction:o.rev?'reverse':'normal'});
   a.seek(Math.random()*a.duration);P.anim.reg(a)})})}};
})(window.PLUTO);