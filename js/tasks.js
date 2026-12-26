/* Tasks are loaded from the signed-in account's SQLite records. */
(P => {
  const f = P.fmt, iso = f.iso;
  let filter = 'all', state = 'loading', loading = null, writes = Promise.resolve();
  let L = [];
  const changed = () => document.dispatchEvent(new Event('pluto:tasks'));

  class TaskStorageError extends Error {
    constructor(message, offline = false) { super(message); this.offline = offline; }
  }

  function status(message = '') {
    const el = document.getElementById('taskStorageStatus');
    if (!el) return;
    el.replaceChildren();
    el.hidden = state !== 'offline';
    if (state !== 'offline') return;
    const text = document.createElement('span');
    text.textContent = 'Tasks unavailable. ' + (message || 'Connect to Pluto to make changes.');
    el.append(text);
    if (state === 'offline') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => load());
      el.append(retry);
    }
  }

  async function request(path, method = 'GET', body) {
    let response;
    try {
      response = await fetch('/api/tasks' + path, {
        method,
        ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      });
    } catch {
      throw new TaskStorageError('Cannot reach Pluto’s backend. Open Pluto on port 3000 and retry.', true);
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw new TaskStorageError(data?.error || 'Task storage is unavailable. Open Pluto on port 3000 and retry.',
        response.status >= 500 || !data);
    }
    return data;
  }





  function load() {
    if (loading) return loading;
    state = 'loading';
    status();
    loading = (async () => {
      try {
        let data = await request('');
        if (!Array.isArray(data.tasks)) throw new TaskStorageError('The task response was incomplete.', true);
        L = data.tasks;

        state = 'online';
        changed();
        status();
        P.tasks.render(true);
        return true;
      } catch (error) {
        state = 'offline';
        changed();
        status(error.message);
        P.tasks.render(true);
        return false;
      } finally { loading = null; }
    })();
    return loading;
  }

  function ready() { return state === 'online' ? Promise.resolve(true) : load(); }
  function write(work) {
    const next = writes.then(async () => {
      if (!await ready()) throw new TaskStorageError('Task storage is offline. Retry from Tasks when Pluto’s backend is running.', true);
      try { return await work(); }
      catch (error) {
        if (error.offline) { state = 'offline'; status(error.message + ' Check your tasks before retrying.'); }
        throw error;
      }
    });
    writes = next.catch(() => {});
    return next;
  }
  function commit(next) { L = next; changed(); P.tasks.render(true); }
  function perform(work) { Promise.resolve().then(work).catch(error => P.toast(error.message || 'Could not save the task.')); }

  const card = x => `<article class="card task-card ${x.done ? 'done' : ''}" data-id="${x.id}">
    <button class="task-check ${x.done ? 'is-done' : ''}" data-a="done" title="${x.done ? 'Reopen task' : 'Complete task'}" aria-label="${x.done ? 'Reopen task' : 'Complete task'}"><span aria-hidden="true">${x.done ? '✓' : ''}</span></button>
    <div class="task-main"><div class="task-title-line"><h4>${P.esc(x.title)}</h4><span class="task-state ${x.done ? 'complete' : ''}">${x.done ? 'Completed' : x.auto ? 'Scheduled' : 'In progress'}</span></div>
      <div class="task-info"><span class="task-due">${P.esc(f.day(x.date))}<span aria-hidden="true"> · </span>${P.esc(f.time(x.time))}</span>
        <span class="task-tag priority ${x.priority}"><span class="task-tag-dot" aria-hidden="true"></span>${x.priority} priority</span>
        <span class="task-tag ${x.auto ? 'automated' : 'manual'}">${x.auto ? 'Automated' : 'Manual'}</span></div></div>
    <div class="task-actions"><button data-a="edit" title="Edit task" aria-label="Edit ${P.esc(x.title)}">✎</button><button data-a="del" title="Delete task" aria-label="Delete ${P.esc(x.title)}">×</button></div>
  </article>`;

  P.tasks = {
    StorageError: TaskStorageError,
    list: () => L,
    status: () => state,
    refresh() {
      // Serialize refreshes with edits so older results cannot undo a change.
      const next = writes.then(load);
      writes = next.catch(() => {});
      return next;
    },
    ready,
    add(task) {
      return write(async () => {
        const { task: saved } = await request('', 'POST', { priority: 'medium', done: false, auto: true, ...task });
        commit([...L, saved]);
        P.anim.materialize(document.querySelector('#taskList [data-id="' + saved.id + '"]'));
        return saved;
      });
    },
    update(id, changes) {
      return write(async () => {
        const current = L.find(task => task.id === id);
        if (!current) throw new TaskStorageError('Task not found.');
        const { task: saved } = await request('/' + id, 'PUT', { ...current, ...changes });
        commit(L.map(task => task.id === id ? saved : task));
        return saved;
      });
    },
    remove(id) {
      return write(async () => {
        await request('/' + id, 'DELETE');
        commit(L.filter(task => task.id !== id));
      });
    },
    render(quiet) {
      const groups = { today: [], upcoming: [], completed: [] }, today = iso(0);
      const names = { today: "Today's Tasks", upcoming: 'Upcoming', completed: 'Completed' };
      L.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
        .forEach(task => groups[task.done ? 'completed' : task.date <= today ? 'today' : 'upcoming'].push(task));
      const summary = document.getElementById('taskSummary');
      if (summary) summary.innerHTML = `<strong>${L.length} ${L.length === 1 ? 'task' : 'tasks'}</strong><span>${L.filter(task => task.done).length} completed</span>`;
      const list = document.getElementById('taskList');
      const sections = Object.keys(groups).filter(key => filter === 'all' || filter === key);
      const populated = sections.filter(key => groups[key].length);
      if (!populated.length) {
        const heading = filter === 'all' ? 'Your list is clear' : filter === 'today' ? 'Nothing due today' : `No ${filter} tasks`;
        const detail = filter === 'all' ? 'Create a task to start planning your day.' : 'Tasks in this view will appear here.';
        list.innerHTML = `<div class="task-empty"><span class="task-empty-mark" aria-hidden="true">✓</span><h3>${heading}</h3><p>${detail}</p></div>`;
      } else {
        list.innerHTML = populated.map(key => `<section class="task-group"><h3 class="grp"><span>${names[key]}</span><i>${groups[key].length} ${groups[key].length === 1 ? 'task' : 'tasks'}</i></h3>${groups[key].map(card).join('')}</section>`).join('');
      }
      if (!quiet) P.anim.animateTaskCards();
    },
    init() {
      document.querySelector('#tasks .chips').onclick = event => {
        const button = event.target.closest('[data-f]');
        if (!button) return;
        filter = button.dataset.f;
        document.querySelectorAll('#tasks .chips button').forEach(item => {
          item.classList.toggle('on', item === button);
          item.setAttribute('aria-pressed', String(item === button));
        });
        this.render();
      };
      document.getElementById('newTask').onclick = () => P.openForm('New task', {}, true, value => perform(async () => {
        const task = await this.add(value);
        P.log('Task created: ' + task.title);
      }));
      document.getElementById('taskList').onclick = event => {
        const button = event.target.closest('[data-a]');
        if (!button) return;
        const id = Number(button.closest('.card').dataset.id), task = L.find(item => item.id === id);
        if (!task) return;
        if (button.dataset.a === 'done') perform(async () => {
          const saved = await this.update(id, { done: !task.done });
          P.anim.complete(document.querySelector('#taskList [data-id="' + id + '"]'));
          P.log((saved.done ? 'Task completed: ' : 'Task reopened: ') + saved.title);
        });
        if (button.dataset.a === 'del') perform(() => this.remove(id));
        if (button.dataset.a === 'edit') P.openForm('Edit task', task, true, value => perform(() => this.update(id, value)));
      };
      this.render(true);
      load();
    }
  };
})(window.PLUTO);
