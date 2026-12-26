/* Local commands stay in the browser. General chat uses Pluto's backend. */
(P=>{
 const API_URL='/api/agent';
 const pad=n=>String(n).padStart(2,'0');
 P.AgentRequestError=class AgentRequestError extends Error {};
 P.sendToAgent=async(message,context={})=>{
  const command=localCommand(message,context);
  if(command)return command;
  if(window.location.protocol==='file:')throw new P.AgentRequestError('Open Pluto from the running Express server at http://127.0.0.1:3000.');
  let response;
  try {
   response=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message})});
  } catch {
   throw new P.AgentRequestError('Cannot reach the Pluto backend. Start it and open http://127.0.0.1:3000.');
  }
  const data=await response.json().catch(()=>null);
  if(response.status===404)throw new P.AgentRequestError('Open Pluto from the running Express server at http://127.0.0.1:3000.');
  if(!response.ok)throw new P.AgentRequestError(data?.error||'Pluto could not get a Gemini reply.');
  if(typeof data?.reply!=='string'||!data.reply.trim())throw new P.AgentRequestError('Pluto received an empty reply.');
  return {lang:context.lang||P.lang.detect(message),intent:'chat',tool:null,reply:data.reply.trim(),confidence:null};
 };
 function when(t){const d=P.fmt.iso(/tomorrow|कल/i.test(t)?1:0);let h=null,m=0,x;
  if(x=t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i)){h=+x[1]%12+(/pm/i.test(x[3])?12:0);m=+(x[2]||0)}
  else if(x=t.match(/(\d{1,2})\s*बजे/)){h=+x[1]%12;if(/शाम|रात|दोपहर/.test(t))h+=12}
  return {date:d,time:pad(h===null?9:h)+':'+pad(m)}}
 function title(t,l){if(l==='hi'){const x=t.match(/बजे\s*(.+?)\s*(?:की याद|याद)/);return x?x[1]:'रिमाइंडर'}
  const x=t.match(/(?:remind me|task)\s*(?:to|for)?\s*(.+?)(?:\s+(?:at|by|tomorrow|today)\b.*)?[.?!]?$/i);const s=(x?x[1]:t).replace(/\b(tomorrow|today)\b/i,'').trim()||'Untitled';return s[0].toUpperCase()+s.slice(1)}
 const T={
  en:{rem:(t,d,m)=>`Sure. I'll remind you ${d.toLowerCase()} at ${m}.`,task:(t,d,m)=>`Done. I've added "${t}" for ${d.toLowerCase()} at ${m}.`,
   lr:(n,s)=>`You have ${n} reminder${n==1?'':'s'}${n?': '+s:''}.`,lt:(n,s)=>`You have ${n} task${n==1?'':'s'} today${n?': '+s:''}.`,tr:'Of course. Opening Translation Mode.',vo:'Starting live transcription.',
   fb:'I can set reminders, create tasks and translate speech. Try "Remind me to study at 8 PM."'},
  hi:{rem:(t,d,m)=>`ज़रूर। मैं आपको ${d} ${m} पर याद दिलाऊँगा।`,task:(t,d,m)=>`ठीक है। "${t}" ${d} ${m} के लिए जोड़ दिया है।`,
   lr:(n,s)=>`आपके ${n} रिमाइंडर हैं${n?': '+s:''}।`,lt:(n,s)=>`आज आपके ${n} टास्क हैं${n?': '+s:''}।`,tr:'ज़रूर। ट्रांसलेशन मोड खोल रहा हूँ।',vo:'लाइव ट्रांसक्रिप्शन शुरू कर रहा हूँ।',
   fb:'मैं रिमाइंडर, टास्क और अनुवाद में मदद कर सकता हूँ। कहिए: "मुझे कल सुबह 9 बजे याद दिलाना"।'}};
 function localCommand(t,ctx){
  const l=ctx.lang||P.lang.detect(t),R=T[l]||T.en;
  const out=(intent,tool,reply,c)=>({lang:l,intent,tool,reply,confidence:c});
  const list=/^(?:please\s+)?(?:show|list|view)\b|^what(?:['’]s| is) on\b|^what (?:are|is) my (?:tasks|reminders|schedule)\b|^my (?:tasks|reminders|schedule)\b|(?:दिखा|कौन)/i.test(t);
  if(/^(?:please\s+)?translate\b|अनुवाद/i.test(t))return out('translate',{name:'navigate',args:{view:'agent',tool:'translate'}},R.tr,.96);
  if(/^(?:please\s+)?(?:(?:start|open|begin)\s+)?live transcri|^(?:लाइव\s*ट्रांसक्रिप्शन)/i.test(t))return out('start_voice',{name:'start_voice',args:{}},R.vo,.94);
  if(list&&/remind|याद/i.test(t)){const r=ctx.reminders||[];return out('list_reminders',{name:'navigate',args:{view:'reminders'}},R.lr(r.length,r.slice(0,3).map(x=>x.title).join(', ')),.92)}
  if(list&&/task|schedule|टास्क/i.test(t)){const k=(ctx.tasks||[]).filter(x=>!x.done&&x.date<=P.fmt.iso(0));return out('list_tasks',{name:'navigate',args:{view:'tasks'}},R.lt(k.length,k.map(x=>x.title).join(', ')),.92)}
  if(/^(?:please\s+)?(?:remind me\b|(?:set|create|add)\s+(?:a\s+)?reminder\b)/i.test(t)||/याद दिला(?:ना|ओ|इए)/.test(t)){
   const w=when(t),ti=title(t,l);return out('create_reminder',{name:'create_reminder',args:{title:ti,...w}},R.rem(ti,P.fmt.day(w.date,l),P.fmt.time(w.time)),.97)}
  if(/^(?:please\s+)?(?:(?:create|add|make|schedule)\s+(?:a\s+)?(?:new\s+)?task\b|task\s*[:\-])/i.test(t)||/टास्क.*(?:बनाओ|बनाना|जोड़ो|जोड़ना)/.test(t)){
   const w=when(t),ti=title(t,l);return out('create_task',{name:'create_task',args:{title:ti,...w,priority:'medium'}},R.task(ti,P.fmt.day(w.date,l),P.fmt.time(w.time)),.95)}
  return null;
 }
 P.translate=async(text,to)=>{
  let response;
  try {
   response=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,to})});
  } catch { throw new P.AgentRequestError('Cannot reach Pluto. Start the backend and retry.'); }
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw new P.AgentRequestError(data?.error||'Translation is unavailable. Please retry.');
  if(typeof data?.translation!=='string'||!data.translation.trim())throw new P.AgentRequestError('Pluto received an empty translation.');
  return data.translation.trim();
 };
})(window.PLUTO);
