/* app.js — wiring: navigation, command pipeline (Speech -> Transcription -> Language -> Agent -> Response -> TTS), settings */
(P=>{
 const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],wait=ms=>new Promise(r=>setTimeout(r,ms));
 let busy=false,micOn=false,mode='agent',replyTimer=0;
 const setBusy=value=>{busy=value;$('#cmd .send').disabled=value;P.history.setBusy(value);$('#trTextGo').disabled=value;$('#trTo').disabled=value};
 function replyFeedback(){const dock=$('#cmd');clearTimeout(replyTimer);dock.classList.remove('reply-ready');void dock.offsetWidth;dock.classList.add('reply-ready');replyTimer=setTimeout(()=>dock.classList.remove('reply-ready'),850)}
 const STEPS=['Understanding request','Planning action','Executing task','Verifying result','Completed'];
 const step=i=>$$('.steps').forEach(ol=>ol.innerHTML=STEPS.map((s,k)=>{const d=k<i||i>=4;return `<li class="${d?'done':k===i?'cur':''}">${d?'✓':k===i?'●':'○'} ${s}</li>`}).join(''));
 P.toast=t=>{$('#toast').textContent=t;P.anim.toast()};
 P.openForm=(head,v,pri,cb)=>{const dlg=$('#dlg'),f=$('#frm');$('#dlgT').textContent=head;f.title.value=v.title||'';f.date.value=v.date||P.fmt.iso(0);f.time.value=v.time||'09:00';f.priority.value=v.priority||'medium';$('#priL').hidden=!pri;
  dlg.onclose=()=>{if(dlg.returnValue==='ok')cb({title:f.title.value.trim(),date:f.date.value,time:f.time.value,priority:f.priority.value})};dlg.showModal();P.anim.modal(dlg)};
 function go(v,{keepScroll=false}={}){$$('.view').forEach(e=>e.classList.toggle('on',e.id===v));$$('#menu button').forEach(b=>{const selected=b.dataset.go===v;b.classList.toggle('on',selected);if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});$('#menu').classList.remove('open');$('#burger').setAttribute('aria-expanded','false');
  document.dispatchEvent(new Event('pluto:view'));if(!keepScroll)scrollTo(0,0);P.anim.home=v==='home';P.anim.sync();P.anim.view(v);if(v==='agent')P.chatFeedback.scrollLast(false);if(v==='tasks')P.tasks.render();if(v==='reminders')P.reminders.render();
  if(v==='activity')P.activity.render()}
 function showAgentTool(tool){
  const translated=tool==='translate';
  $('#agentConversation').hidden=translated;$('#trans').hidden=!translated;
  $$('[data-agent-tool]').forEach(button=>{const active=button.dataset.agentTool===tool;button.classList.toggle('on',active);button.setAttribute('aria-pressed',String(active))});
 }
 const card=c=>c?`<div class="acard"><small>${c.kind}</small><b>${P.esc(c.title)}</b><span>${P.fmt.day(c.date)} · ${P.fmt.time(c.time)}</span><em>● ${c.status}</em></div>`:'';
 function chat(role,text,c){const m=document.createElement('div');m.className='msg '+role+(role==='pluto'?' reply-enter':'');m.innerHTML=`<small>${role==='user'?'USER':'PLUTO'}</small><p></p>${card(c)}`;m.querySelector('p').textContent=text;
  $('#msgs').append(m);if(role==='user')P.anim.materialize(m);P.chatFeedback.scrollToMessage(m);if(role==='pluto')$('#caption').textContent=text}
 const tools={
  create_reminder:async a=>{const r=await P.reminders.add(a);P.log('Reminder created: '+r.title);return {kind:'REMINDER CREATED',title:r.title,date:r.date,time:r.time,status:'Scheduled'}},
  create_task:async a=>{const t=await P.tasks.add(a);P.log('Task created: '+t.title);return {kind:'TASK',title:t.title,date:t.date,time:t.time,status:'Pending'}},
  navigate:a=>{go(a.view);if(a.view==='agent'&&a.tool==='translate')showAgentTool('translate');return null},
  start_voice:()=>{go('home');setTimeout(()=>toggleMic('agent'),700);return null}};
 const label={create_reminder:'Creating reminder...',create_task:'Creating task...',navigate:'Opening view...',start_voice:'Starting voice...'};
 async function run(text,viaVoice){
  text=text.trim();if(!text||busy)return;if(!await P.history.ready()){P.toast('Refresh Pluto to load conversation history.');return}if(busy)return;P.voice.stopSpeaking();clearTimeout(replyTimer);$('#cmd').classList.remove('reply-ready');setBusy(true);let speechActive=false,speechReason=null;const l=P.lang.pick(text);P.lastLang=l;$('#langOut').textContent=P.lang.name(l);
  if(!$('#agent').classList.contains('on'))go('agent',{keepScroll:true});showAgentTool('conversation');
  chat('user',text);const thinking=P.chatFeedback.thinking();P.core.setState('thinking');step(0);
  try{
   await Promise.all([P.tasks.ready(),P.reminders.ready()]);
   const res=await P.sendToAgent(text,{lang:l,tasks:P.tasks.list(),reminders:P.reminders.list()});
   const hasConfidence=Number.isFinite(res.confidence);$('#confRow').hidden=!hasConfidence;if(hasConfidence)$('#conf').textContent=Math.round(res.confidence*100)+'%';step(1);let c=null;
   if(res.tool){P.chatFeedback.setThinkingLabel(thinking,label[res.tool.name]||'Working on your request');await wait(500);P.core.setState('executing',label[res.tool.name]);step(2);await wait(1000);c=await tools[res.tool.name](res.tool.args);step(3);await wait(500);
    if(c){P.core.setState('success');await wait(1000)}}
   if(res.intent!=='chat')await P.history.saveLocal(text,res.reply);
   thinking.remove();chat('pluto',res.reply,c);if(!res.tool&&!$('#agent').classList.contains('on'))P.toast('Pluto replied. Open Agent to read it.');P.core.setState('speaking');replyFeedback();
   speechActive=P.voice.speak(res.reply,res.lang,reason=>{speechReason=reason;$('#stopSpeech').disabled=true;if(P.core.state==='speaking')P.core.setState('idle');if(reason==='error')P.toast('Voice playback failed. Your reply is available in Agent.');if(reason==='ended'&&!busy&&!micOn&&viaVoice&&P.set().auto==='on')toggleMic('agent')});
   $('#stopSpeech').disabled=!speechActive;if(!speechActive&&P.core.state==='speaking')P.core.setState('idle');step(4);
  }catch(e){thinking.remove();P.core.setState('error');chat('pluto',e instanceof P.AgentRequestError||e instanceof P.tasks.StorageError||e instanceof P.reminders.StorageError?e.message:'Something went wrong. Try again.')}
  finally{thinking.remove();setBusy(false)}
  if(viaVoice&&!speechActive&&(!speechReason||speechReason==='ended')&&!micOn&&P.set().auto==='on')toggleMic('agent');
 }
 async function translate(text){
  text=text.trim();if(!text||busy)return;
  if(text.length>4000){P.toast('Please use 4000 characters or fewer.');return}
  setBusy(true);P.core.setState('thinking');$('#trO').textContent=text;
  const output=$('#trT'),to=$('#trTo').value;
  output.setAttribute('aria-busy','true');output.textContent='Translating…';$('#trTextGo').textContent='Translating…';
  try{
   const result=await P.translate(text,to);output.lang=to;output.textContent=result;P.core.setState('success');
   if(!P.reduced)output.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:280,easing:'ease-out'});
  }catch(error){output.textContent=error.message||'Translation failed. Please retry.';P.toast(output.textContent)}
  finally{output.removeAttribute('aria-busy');setBusy(false);$('#trTextGo').textContent='Translate text';P.core.setState(micOn?'listening':'idle')}
 }
 function toggleMic(m='agent'){
  if(micOn){P.voice.stop();return}if(busy)return;P.voice.stopSpeaking();
  mode=m;micOn=true;$('#trGo').textContent=m==='translate'?'STOP LIVE TRANSLATION':'START LIVE TRANSLATION';document.body.classList.add('micon');P.core.setState('listening');$$('.micbtn').forEach(b=>b.classList.add('live'));$('#micLbl').textContent='STOP LISTENING';$('#live').textContent='';
  const s=P.set().lang,l=s==='auto'?(P.lastLang||'en'):s;
  P.voice.start(P.lang.bcp(l),{
   interim:t=>{$('#live').textContent=t;if(mode==='translate')$('#trO').textContent=t},
   final:async t=>{if(mode==='translate')await translate(t);else run(t,true)},
   end:()=>{micOn=false;$('#trGo').textContent='START LIVE TRANSLATION';document.body.classList.remove('micon');$$('.micbtn').forEach(b=>b.classList.remove('live'));$('#micLbl').textContent='START LISTENING';if(!busy&&P.core.state==='listening')P.core.setState('idle')},
   error:msg=>P.toast(msg)})}
 const EX=['Remind me to study at 8 PM','Translate this into English','Create a task for tomorrow','What\'s on my schedule?','मुझे कल सुबह 8 बजे याद दिलाना'];
 addEventListener('DOMContentLoaded',()=>{
  step(-1);
  $$('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
  $$('[data-agent-tool]').forEach(b=>b.onclick=()=>showAgentTool(b.dataset.agentTool));
  $$('[data-mic]').forEach(b=>b.onclick=()=>toggleMic('agent'));
  $('#startTalk').onclick=()=>toggleMic('agent');
  $('#trGo').onclick=()=>toggleMic('translate');
  $('#trForm').onsubmit=e=>{e.preventDefault();if(micOn){P.toast('Stop listening before translating typed text.');return}translate($('#trInput').value)};
  $('#stopSpeech').onclick=()=>{P.voice.stopSpeaking();if(document.activeElement===$('#stopSpeech'))$('#cmd .send').focus({preventScroll:true})};
  $('#cmd').onsubmit=e=>{e.preventDefault();if(busy)return;const v=$('#in').value;if(!v.trim())return;$('#in').value='';run(v)};
  $('#sugg').innerHTML=EX.map(x=>`<button type="button">${P.esc(x)}</button>`).join('');$('#sugg').onclick=e=>e.target.closest('button')&&run(e.target.textContent);
  
  $$('[data-set]').forEach(el=>{const key=el.dataset.set;el.value=P.set()[key];el.onchange=async()=>{P.storage.set('settings',{...P.set(),[key]:el.value});$$(`[data-set="${key}"]`).forEach(x=>x.value=el.value);
   if(key==='voice'&&el.value==='off')P.voice.stopSpeaking();if(key==='anim'&&await P.preferences.flush())location.reload();if(key==='notify'&&el.value==='on'&&window.Notification&&Notification.permission==='default')Notification.requestPermission()}});
  P.anim.animateHeroEntrance();
  for (const [name, section] of [['tasks', P.tasks], ['reminders', P.reminders]]) {
   try { section.init(); }
   catch (error) {
    console.error('Could not initialize ' + name, error);
    P.toast('Some saved ' + name + ' could not be displayed.');
   }
  }
 });
})(window.PLUTO);
