/* storage.js — localStorage wrapper, settings, formatting helpers */
window.PLUTO={};
(P=>{
 P.storage={get(k,d){try{const v=localStorage.getItem('pluto:'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('pluto:'+k,JSON.stringify(v))}catch(e){}}};
 P.set=()=>({lang:'auto',voice:'on',anim:'full',auto:'off',notify:'on',theme:'light',...P.storage.get('settings',{})});
 P.esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 P.fmt={
  iso:(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('en-CA')},
  day(s,l){if(!s)return l==='hi'?'रोज़':'Daily';const h=l==='hi';return s===this.iso(0)?(h?'आज':'Today'):s===this.iso(1)?(h?'कल':'Tomorrow'):s},
  time(s){const [h,m]=s.split(':').map(Number);return ((h%12)||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM')}
 };
 P.log=()=>P.activity?.refresh();P.getLog=()=>P.activity?.list() || [];
})(window.PLUTO);
/* Account preferences are loaded into the page by the signed-in server. */
(P => {
  const defaults = {lang:'auto',voice:'on',anim:'full',auto:'off',notify:'on',theme:'light',voiceName:'auto'};
  let bootstrap;
  try {bootstrap=JSON.parse(document.getElementById('accountSettings').textContent);}catch{}
  const accountId = bootstrap?.userId;
  let settings = {...defaults,...bootstrap?.settings}, pending = {}, saving = null, timer, message = '', failed = false;
  function status(text, retry = false) {
    message=text;failed=retry;
    const el=document.getElementById('settingsSaveStatus');
    if(!el)return;
    el.replaceChildren(document.createTextNode(text));
    if(retry) {
      const button=document.createElement('button');button.type='button';button.className='btn';button.textContent='Retry';button.style.marginLeft='10px';
      button.onclick=()=>flush();el.append(button);
    }
  }
  function changed() {
    document.querySelectorAll('[data-set]').forEach(el=>{el.value=settings[el.dataset.set]});
    document.dispatchEvent(new Event('pluto:settings'));
  }
  async function save() {
    if(!Object.keys(pending).length)return true;
    if(!accountId) {status('Refresh Pluto to load your account before saving.',true);return false;}
    const patch=pending;pending={};status('Saving preferences…');
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch('/api/settings',{
        method:'PATCH',headers:{'Content-Type':'application/json','X-Pluto-Account':String(accountId)},
        body:JSON.stringify(patch),signal:controller.signal
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error || 'Could not save preferences. Please retry.');
      if(!data.settings || typeof data.settings!=='object')throw new Error('Incomplete settings response. Please retry.');
      settings={...defaults,...data.settings,...pending};changed();
      status(Object.keys(pending).length?'Saving preferences…':'Preferences saved to your account.');
      return true;
    }catch(error){
      pending={...patch,...pending};
      status(error.name==='AbortError' || error.message==='Failed to fetch'?'Preferences could not be saved. Check your connection and retry.':error.message,true);
      return false;
    }finally{clearTimeout(timeout);}
  }
  async function flush() {
    clearTimeout(timer);
    if(saving) {if(!await saving)return false;return flush();}
    saving=save();
    const ok=await saving;saving=null;
    if(ok && Object.keys(pending).length)return flush();
    return ok;
  }
  function update(next) {
    const patch=Object.fromEntries(Object.keys(defaults).filter(k=>Object.hasOwn(next,k)&&next[k]!==settings[k]).map(k=>[k,next[k]]));
    if(!Object.keys(patch).length)return;
    settings={...settings,...patch};pending={...pending,...patch};changed();
    status('Saving preferences…');clearTimeout(timer);timer=setTimeout(flush,250);
  }
  P.preferences={flush,update};
  P.set=()=>({...settings});
  const get=P.storage.get.bind(P.storage),set=P.storage.set.bind(P.storage);
  P.storage.get=(key,fallback)=>key==='settings'?P.set():get(key,fallback);
  P.storage.set=(key,value)=>key==='settings'?update(value):set(key,value);
  addEventListener('DOMContentLoaded',()=>status(message,failed),{once:true});
  addEventListener('online',()=>{if(Object.keys(pending).length)flush();});
  addEventListener('beforeunload',e=>{
    if(Object.keys(pending).length || saving){e.preventDefault();e.returnValue='';}
  });
})(window.PLUTO);
