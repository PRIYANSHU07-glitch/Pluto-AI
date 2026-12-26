/* Persist the selected light or dark appearance. */
(P=>{
 const root=document.documentElement;
 function apply(value,persist){
  const theme=value==='dark'?'dark':'light';root.dataset.theme=theme;
  if(persist)P.storage.set('settings',{...P.set(),theme});
  const button=document.getElementById('themeToggle');
  if(button){button.setAttribute('aria-pressed',String(theme==='dark'));button.title='Switch to '+(theme==='dark'?'light':'dark')+' mode';button.querySelector('.theme-label').textContent=theme==='dark'?'Dark':'Light'}
  document.querySelectorAll('[data-set="theme"]').forEach(el=>el.value=theme);
  document.dispatchEvent(new CustomEvent('pluto:theme',{detail:theme}));
 }
 document.addEventListener('DOMContentLoaded',()=>{
  apply(P.set().theme,false);
  document.getElementById('themeToggle').addEventListener('click',()=>apply(root.dataset.theme==='dark'?'light':'dark',true));
  document.querySelectorAll('[data-set="theme"]').forEach(el=>el.addEventListener('change',()=>apply(el.value,true)));
 });
 document.addEventListener('pluto:settings',()=>apply(P.set().theme,false));
})(window.PLUTO);
