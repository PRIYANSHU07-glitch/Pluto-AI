(P => {
  let rows=[],loading=null,ready=false,error='';
  let account;
  try{account=JSON.parse(document.getElementById('accountSettings').textContent).userId;}catch{}
  const byId=id=>document.getElementById(id);
  function render() {
    const list=byId('logList'),status=byId('activityStatus');
    if(!list || !status)return;
    list.replaceChildren();status.replaceChildren();
    if(error){
      status.append(document.createTextNode(error+' '));
      const retry=document.createElement('button');retry.className='btn';retry.type='button';retry.textContent='Retry';retry.onclick=refresh;status.append(retry);
    }else if(loading && !ready)status.textContent='Loading activity…';
    if(!rows.length){
      const empty=document.createElement('p');empty.className='empty';
      empty.textContent=ready?'No activity yet. Create a task or reminder to get started.':error?'Activity is unavailable. Retry to load it.':'Your recent actions will appear here.';
      list.append(empty);
    }
    for(const entry of rows){
      const item=document.createElement('article');item.className='activity-entry';
      const dot=document.createElement('span');dot.className='activity-dot';dot.setAttribute('aria-hidden','true');
      const content=document.createElement('div'),title=document.createElement('h3'),detail=document.createElement('p'),time=document.createElement('time');
      title.textContent=entry.title;detail.textContent=entry.detail;
      const date=new Date(entry.t);time.dateTime=date.toISOString();
      time.textContent=date.toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
      content.append(title,detail);
      if(entry.scheduledFor){
        const scheduled=document.createElement('small'),due=new Date(entry.scheduledFor);
        scheduled.textContent='Scheduled for '+due.toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
        content.append(scheduled);
      }
      item.append(dot,content,time);list.append(item);
    }
    const button=byId('refreshActivity');if(button)button.disabled=!!loading;
  }
  function refresh() {
    if(loading)return loading;
    loading=(async()=>{
      try{
        if(!account)throw new Error('Refresh Pluto to load your signed-in account.');
        const response=await fetch('/api/activity',{cache:'no-store',headers:{'X-Pluto-Account':String(account)}});
        const data=await response.json();
        if(!response.ok || !Array.isArray(data.activities))throw new Error(data.error || 'Could not load activity. Please retry.');
        rows=data.activities;ready=true;error='';
        document.dispatchEvent(new Event('pluto:activity'));
        return true;
      }catch(e){error=e.message==='Failed to fetch'?'Cannot reach Pluto. Check your connection and retry.':e.message;return false;}
      finally{loading=null;render();}
    })();
    render();return loading;
  }
  P.activity={render,refresh,list:()=>rows.slice()};
  document.addEventListener('DOMContentLoaded',()=>{byId('refreshActivity').onclick=refresh;refresh();});
  document.addEventListener('pluto:view',()=>{if(byId('activity').classList.contains('on'))refresh();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  addEventListener('online',refresh);
  setInterval(()=>{if(!document.hidden && byId('activity').classList.contains('on'))refresh();},30000);
})(window.PLUTO);
