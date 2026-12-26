// Overdue items come from the signed-in task list. Never store task titles in the browser.
(() => {
  const P = window.PLUTO;
  const byId = id => document.getElementById(id);
  const bell = byId('taskBell'), panel = byId('taskNotices'), count = byId('taskCount');
  const info = byId('noticeInfo'), list = byId('noticeItems'), close = byId('closeNotices');
  let announced = new Set(), signature, automatic = false, current = [];
  const key = t => [t.id,t.date,t.time].join('/');
  const due = t => new Date(t.date + 'T' + t.time + ':00');
  function place() {
    const rect = bell.getBoundingClientRect();
    panel.style.right = Math.max(12, Math.min(innerWidth - 370, innerWidth - rect.right - 10)) + 'px';
    panel.style.top = Math.max(8,byId('nav').getBoundingClientRect().bottom + 10) + 'px';
  }
  function hide(restore = false) {
    panel.hidden = true;
    bell.setAttribute('aria-expanded','false');
    if (restore) bell.focus({preventScroll:true});
  }
  function open(auto) {
    automatic = auto;
    current.forEach(t => announced.add(key(t)));
    place();
    panel.hidden = false;
    bell.setAttribute('aria-expanded','true');
    if (auto) byId('noticeLive').textContent = info.textContent + ' ' + current[0].title;
    else close.focus({preventScroll:true});
  }
  function sync() {
    const tasks = P.tasks.list(), state = P.tasks.status?.() || 'online';
    const now = Date.now();
    // Wait for the due minute to finish. Items without a date have no absolute deadline.
    current = tasks.filter(t => !t.done && t.date && t.time && +due(t)+60000 <= now)
      .sort((a,b) => due(b)-due(a));
    const total = current.length;
    const keys = new Set(current.map(key));
    announced.forEach(id => { if(!keys.has(id)) announced.delete(id); });
    const next = JSON.stringify([state,current]);
    if (signature !== next) {
      signature = next;
      count.hidden = total === 0;
      count.textContent = total > 99 ? '99+' : String(total);
      const summary = total === 1 ? '1 overdue task' : total + ' overdue tasks';
      bell.setAttribute('aria-label','Task notifications, ' + summary);
      info.textContent = state === 'loading' ? 'Checking your tasks…' : state === 'offline' ?
        'Offline. This list may be out of date.' : total ? summary : 'You’re all caught up.';
      list.replaceChildren();
      for (const t of current) {
        const row = document.createElement('li');
        const title = document.createElement('strong'), time = document.createElement('time');
        title.textContent = t.title;
        time.dateTime = t.date + 'T' + t.time;
        time.textContent = 'Due ' + due(t).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) + ' at ' + P.fmt.time(t.time);
        row.append(title,time);
        list.append(row);
      }
      const openCount=tasks.filter(t=>!t.done).length;
      byId('task-summary').textContent = openCount + (openCount===1?' open task':' open tasks');
      if (!total && automatic) hide(panel.contains(document.activeElement));
    }
    if (!document.hidden && state === 'online' && byId('home').classList.contains('on') &&
        !document.querySelector('dialog[open], #menu.open') && current.some(t=>!announced.has(key(t)))) {
      if (panel.hidden) open(true);
      else current.forEach(t=>announced.add(key(t)));
    }
  }
  bell.onclick = () => { if (panel.hidden) open(false); else hide(true); };
  close.onclick = () => hide(true);
  byId('reviewTasks').onclick = () => {
    hide();
    document.querySelector('#menu [data-go="tasks"]').click();
    document.querySelector('#tasks [data-f="all"]')?.click();
    const target = current.length && document.querySelector('#taskList [data-id="'+current[0].id+'"] .task-check');
    (target || byId('newTask')).focus();
  };
  document.addEventListener('click', e => {
    if (!panel.hidden && !panel.contains(e.target) && !bell.contains(e.target)) hide();
  });
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape' && !panel.hidden) hide(panel.contains(document.activeElement));
  });
  panel.addEventListener('focusout', e => {
    if(e.relatedTarget && !panel.contains(e.relatedTarget) && !bell.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('pluto:tasks',sync);
  document.addEventListener('pluto:view', () => { hide(); requestAnimationFrame(sync); });
  document.addEventListener('visibilitychange', () => {
    if(!document.hidden) P.tasks.refresh().then(sync);
  });
  addEventListener('resize',place);
  setInterval(() => { if(!document.hidden) sync(); },10000);
  sync();
})();
