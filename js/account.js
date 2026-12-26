(() => {
  const $=id=>document.getElementById(id);
  const passwordForm=$('passwordForm'),sessionForm=$('otherSessionsForm');
  if(!passwordForm || !sessionForm)return;
  let accountId,ready=false,busy=false;
  try{accountId=JSON.parse($('accountSettings').textContent).userId;}catch{}
  function buttons() {
    $('changePassword').disabled=$('endOtherSessions').disabled=!ready || busy;
  }
  function message(target,text,error=false){target.textContent=text;target.dataset.error=String(error);}
  async function profile() {
    try {
      const response=await fetch('/api/auth/me',{cache:'no-store'});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error || 'Could not load your account.');
      if(!accountId || data.user?.id!==accountId)throw new Error('Your account changed. Refresh Pluto to continue.');
      $('accountUsername').textContent=data.user.username;
      $('accountSessions').textContent=String(data.activeSessions);
      message($('accountProfileStatus'),'');ready=true;
    } catch(error) {
      ready=false;
      const status=$('accountProfileStatus');message(status,error.message,true);
      const retry=document.createElement('button');retry.type='button';retry.className='btn';retry.textContent='Retry';retry.onclick=profile;status.append(' ',retry);
    }finally{buttons();}
  }
  async function update(path,body,status,form) {
    if(busy || !ready)return;
    busy=true;buttons();message(status,'Updating account…');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try {
      const response=await fetch('/api/auth/'+path,{
        method:'POST',headers:{'Content-Type':'application/json','X-Pluto-Account':String(accountId)},
        body:JSON.stringify(body),signal:controller.signal
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error || 'Could not update your account.');
      $('accountSessions').textContent=String(data.activeSessions);
      const ended=data.revoked+' other '+(data.revoked===1?'session':'sessions')+' signed out.';
      message(status,(path==='change-password'?'Password updated. ':'')+ended+' This browser is still signed in.');
      window.PLUTO.activity?.refresh();
    }catch(error){
      message(status,error.name==='AbortError'?'The request timed out. Check your account before retrying.':error.message==='Failed to fetch'?'Cannot reach Pluto. Check your connection and retry.':error.message,true);
    }finally{
      clearTimeout(timer);form.reset();busy=false;buttons();
    }
  }
  passwordForm.addEventListener('submit',e=>{
    e.preventDefault();
    const current=$('currentPassword'),next=$('newPassword'),confirm=$('confirmNewPassword'),status=$('passwordStatus');
    if(next.value!==confirm.value){message(status,'The new passwords do not match.',true);confirm.focus();return;}
    if(next.value===current.value){message(status,'Choose a different new password.',true);next.focus();return;}
    update('change-password',{currentPassword:current.value,newPassword:next.value,confirmPassword:confirm.value},status,passwordForm);
  });
  sessionForm.addEventListener('submit',e=>{
    e.preventDefault();update('logout-others',{currentPassword:$('sessionPassword').value},$('sessionStatus'),sessionForm);
  });
  document.addEventListener('pluto:view',()=>{if($('settings').classList.contains('on') && !busy)profile();});
  profile();
})();
