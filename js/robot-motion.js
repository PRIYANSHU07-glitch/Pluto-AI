/* A grounded greeting wave, typing expression and pointer-aware gaze. */
(P => {
  document.addEventListener('DOMContentLoaded', () => {
    const stage = document.querySelector('.corewrap');
    if (!stage) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => P.reduced || preference.matches;
    const robots = [...document.querySelectorAll('.robot')];
    const neutral = new Map();
    let smiling = false, smileTimer, greetingPending = true;
    let greetingSpeech = false, greetingFinished = false, afterLogin = false;
    try {
      afterLogin = sessionStorage.getItem('pluto:greeting') === '1';
      sessionStorage.removeItem('pluto:greeting');
    } catch {}
    for (const robot of robots) {
      if (!robot.querySelector('.rb-wave-arm')) {
        const paths = [...robot.querySelectorAll('path')];
        const arm = paths.find(p => p.getAttribute('d').replace(/\s/g, '').startsWith('M176168'));
        const hand = paths.find(p => p.getAttribute('d').replace(/\s/g, '').startsWith('M200202'));
        if (arm && hand) {
          const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          group.setAttribute('class', 'rb-wave-arm');
          arm.before(group); group.append(arm, hand);
        }
      }
      const mouth = robot.querySelector('.rb-mouth');
      if (mouth) neutral.set(mouth, mouth.getAttribute('d'));
      for (const x of [75,165]) {
        const cheek = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
        for (const [name,value] of Object.entries({class:'rb-cheek',cx:x,cy:112,rx:6,ry:3,fill:'#8bbdff'})) cheek.setAttribute(name,value);
        robot.querySelector('.rb-head')?.append(cheek);
      }
    }
    function expression(value) {
      if (smiling === value) return;
      smiling = value;
      robots.forEach(robot => robot.classList.toggle('robot-smiling',value));
      for (const [mouth,normal] of neutral) {
        const path = value ? 'M106 113Q120 133 134 113' : normal;
        if (typeof anime === 'function') {
          anime.remove(mouth);
          if (!reduced()) {
            anime({targets:mouth,d:[{value:path}],duration:340,easing:'easeInOutSine'});
            continue;
          }
        }
        mouth.setAttribute('d',path);
      }
    }
    function stopGreetingSpeech() {
      if (greetingSpeech) P.voice?.stopSpeaking();
    }
    function greet() {
      if (!greetingPending || document.hidden || !document.getElementById('home').classList.contains('on')) return;
      greetingPending = false;
      stage.classList.add(reduced() ? 'greeting-static' : 'greeting-play');
      const robot = stage.querySelector('.robot');
      if (!reduced()) robot?.classList.add('robot-waving');
      expression(true);
      if (afterLogin && P.core.state === 'idle' && !P.voice?.isSpeaking() && !document.activeElement?.matches('input,textarea')) {
        const stop = document.getElementById('stopSpeech');
        greetingSpeech = !!P.voice?.speak("Hi, welcome to Pluto AI. I'm here to help whenever you're ready.",'en',() => {
          greetingSpeech = false;
          if(stop && P.core.state === 'idle') stop.disabled = true;
        });
        if(stop && greetingSpeech) stop.disabled = false;
      }
      setTimeout(() => {
        stage.classList.remove('greeting-play','greeting-static');
        robot?.classList.remove('robot-waving');
        greetingFinished = true;
        if (!smileTimer) expression(false);
      },3600);
    }
    function typing(e) {
      if (!e.target.matches('#in,#trInput')) return;
      stopGreetingSpeech();
      clearTimeout(smileTimer);smileTimer = null;
      if (!e.target.value.trim()) { if(greetingFinished || greetingPending) expression(false); return; }
      expression(true);
      smileTimer = setTimeout(() => { smileTimer = null; if(greetingFinished || greetingPending) expression(false); },1900);
    }
    function stopSmile() {
      clearTimeout(smileTimer);smileTimer = null;
      stopGreetingSpeech();expression(false);
    }
    document.addEventListener('input',typing);
    document.addEventListener('focusout',e => {
      if(e.target.matches('#in,#trInput') && !e.relatedTarget?.closest('#cmd,#trForm')) stopSmile();
    });
    document.addEventListener('submit',e => {if(e.target.matches('#cmd,#trForm'))stopSmile();},true);
    document.addEventListener('click',e => {if(e.target.closest('[data-mic],#startTalk,#trGo')) stopSmile();},true);
    document.addEventListener('pluto:view',() => {
      stopSmile();
      if(greetingPending) requestAnimationFrame(greet);
    });
    preference.addEventListener('change',() => {
      if(preference.matches) robots.forEach(r=>r.classList.remove('robot-waving'));
    });
    setTimeout(greet,550);
    let frame = 0, x = 0, y = 0, tracking = false;
    function update() {
      frame = 0;
      const rect = stage.getBoundingClientRect();
      const clamp = n => Math.max(-1,Math.min(1,n));
      const nx = tracking && !reduced() ? clamp((x-rect.left-rect.width/2)/Math.max(1,innerWidth*.5)) : 0;
      const ny = tracking && !reduced() ? clamp((y-rect.top-rect.height/2)/Math.max(1,innerHeight*.5)) : 0;
      stage.style.setProperty('--gaze-x',nx*5+'px');stage.style.setProperty('--gaze-y',ny*4+'px');
    }
    function queue() {if(!frame)frame=requestAnimationFrame(update);}
    addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){x=e.clientX;y=e.clientY;tracking=true;queue();}},{passive:true});
    function reset(){tracking=false;queue();}
    addEventListener('blur',reset);
    addEventListener('pointerout',e=>{if(!e.relatedTarget)reset();},{passive:true});
    document.addEventListener('visibilitychange',()=>{
      document.body.classList.toggle('motion-paused',document.hidden);
      if(document.hidden){reset();stopGreetingSpeech();}else greet();
    });
  });
})(window.PLUTO);
