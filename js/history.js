(P => {
  const list = document.getElementById('msgs');
  const clear = document.getElementById('clearHistory');
  const notice = document.getElementById('historyNotice');
  let busy = false, loaded = false, loading = null;
  function setBusy(value) { busy = value; clear.disabled = value; }
  function display(row) {
    const item = document.createElement('div');
    item.className = 'msg ' + (row.role === 'user' ? 'user' : 'pluto');
    const label = document.createElement('small');
    label.textContent = row.role === 'user' ? 'USER' : 'PLUTO';
    const text = document.createElement('p');
    text.textContent = row.text;
    item.append(label, text);
    list.append(item);
  }
  function load() {
    if(loaded)return Promise.resolve(true);
    if(loading)return loading;
    setBusy(true);notice.textContent='Loading conversation…';
    loading=(async()=>{
      try {
        const response=await fetch('/api/history',{cache:'no-store'});
        if(!response.ok)throw new Error();
        const data=await response.json();
        if(!Array.isArray(data.messages))throw new Error();
        list.replaceChildren();data.messages.forEach(display);
        loaded=true;notice.textContent='';return true;
      }catch{
        notice.textContent='Could not load your conversation. ';
        const retry=document.createElement('button');retry.type='button';retry.className='btn';retry.textContent='Retry';retry.onclick=load;
        notice.append(retry);return false;
      }finally{loading=null;setBusy(false);}
    })();
    return loading;
  }
  load();
  clear.addEventListener('click', async () => {
    if (busy || !confirm('Permanently clear this account’s conversation history?')) return;
    setBusy(true);
    try {
      const response = await fetch('/api/history', { method: 'DELETE' });
      if (!response.ok) throw new Error();
      list.replaceChildren();
      loaded = true;
      notice.textContent = 'History cleared.';
    } catch { notice.textContent = 'Could not clear history. Please retry.'; }
    finally { setBusy(false); }
  });
  P.history = {
    ready: load,
    setBusy,
    async saveLocal(message, reply) {
      try {
        const response = await fetch('/api/history', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, reply })
        });
        if (!response.ok) throw new Error();
      } catch { notice.textContent = 'This exchange could not be saved.'; }
    }
  };
})(window.PLUTO);
