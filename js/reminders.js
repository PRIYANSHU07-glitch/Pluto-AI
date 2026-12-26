/* Reminders are loaded from the signed-in account's SQLite records. */
(P => {
  const f = P.fmt;
  let L = [];
  let state = 'loading', loading = null, checking = false, writes = Promise.resolve();

  class ReminderStorageError extends Error {
    constructor(message, offline = false) { super(message); this.offline = offline; }
  }

  // The status line stays empty unless there is a problem the user should know about.
  function status(message = '') {
    const el = document.getElementById('reminderStorageStatus');
    if (!el) return;
    el.replaceChildren();
    el.hidden = state !== 'offline';
    if (state !== 'offline') return;
    const text = document.createElement('span');
    text.textContent = 'Youâ€™re offline, so alerts are paused. ' + (message || 'Please retry.');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn';
    retry.textContent = 'Retry';
    retry.addEventListener('click', () => load().then(ok => ok && checkDue()));
    el.append(text, retry);
  }

  async function request(path, method = 'GET', body) {
    let response;
    try {
      response = await fetch('/api/reminders' + path, {
        method,
        ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      });
    } catch {
      throw new ReminderStorageError('Pluto canâ€™t connect right now.', true);
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw new ReminderStorageError(data?.error || 'Reminders are unavailable right now.',
        response.status >= 500 || !data);
    }
    return data;
  }



  const saveCopy = () => {};

  function load() {
    if (loading) return loading;
    state = 'loading';
    status();
    loading = (async () => {
      try {
        let data = await request('');
        if (!Array.isArray(data.reminders)) throw new ReminderStorageError('The reminder response was incomplete.', true);
        L = data.reminders;
        saveCopy();
        state = 'online';
        status();
        P.reminders.render();
        return true;
      } catch (error) {
        state = 'offline';
        status(error.message);
        P.reminders.render();
        return false;
      } finally { loading = null; }
    })();
    return loading;
  }

  function ready() { return state === 'online' ? Promise.resolve(true) : load(); }
  function commit(next) {
    L = next;
    saveCopy();
    P.reminders.render();
  }
  function write(work) {
    const next = writes.then(async () => {
      if (!await ready()) throw new ReminderStorageError('Youâ€™re offline. Retry from the Reminders page.', true);
      try { return await work(); }
      catch (error) {
        if (error.offline) { state = 'offline'; status(error.message + ' Check your reminders before retrying.'); }
        throw error;
      }
    });
    writes = next.catch(() => {});
    return next;
  }
  function perform(work, redraw = false) {
    Promise.resolve().then(work).catch(error => {
      P.toast(error.message || 'Could not save the reminder.');
      if (redraw) P.reminders.render();
    });
  }

  const icons = {
    done: '<path d="m5 12 4 4L19 6"/>',
    edit: '<path d="m4 20 4-1 12-12-3-3L5 16zM15 6l3 3"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7m4-7v7"/>'
  };
  const action = (name, label) => `<button type="button" data-a="${name}">
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icons[name]}</svg><span>${label}</span></button>`;
  const card = r => `<article class="card reminder-card ${r.done ? 'done' : ''}" data-id="${r.id}">
    <span class="rtime">${f.time(r.time)}</span><div><span class="k">${f.day(r.date).toUpperCase()}</span><h4>${P.esc(r.title)}</h4></div>
    <div class="acts reminder-actions">
      <label class="reminder-toggle"><input type="checkbox" class="sw" ${r.on ? 'checked' : ''} aria-label="Enable reminder"><span>On</span></label>
      ${action('done', r.done ? 'Reopen' : 'Complete')}${action('edit', 'Edit')}${action('del', 'Delete')}
    </div></article>`;

  function scheduledLabel(occurrence) {
    return occurrence.slice(0, 10) + ' at ' + f.time(occurrence.slice(11, 16));
  }
  function isLate(occurrence) {
    const scheduled = new Date(occurrence).getTime();
    return Number.isFinite(scheduled) && Date.now() - scheduled > 120000;
  }

  function showAlerts(alerts) {
    const container = document.getElementById('reminderAlerts');
    if (!container) return;
    container.replaceChildren();
    if (!alerts.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'No alerts yet.';
      container.append(empty);
      return;
    }
    for (const alert of alerts) {
      const item = document.createElement('article');
      item.className = 'card';
      const title = document.createElement('h4');
      title.textContent = alert.title;
      const time = document.createElement('small');
      time.textContent = 'Scheduled for ' + scheduledLabel(alert.occurrence);
      if (alert.delivered_at) {
        const received = new Date(alert.delivered_at.replace(' ', 'T') + 'Z');
        if (!Number.isNaN(received.getTime())) time.textContent += ' � Received ' + received.toLocaleString();
      }
      item.append(title, time);
      container.append(item);
    }
  }

  async function checkDue() {
    if (checking || state !== 'online') return;
    checking = true;
    try {
      const data = await request('/alerts/claim', 'POST');
      if (!Array.isArray(data.alerts)) throw new ReminderStorageError('Invalid alert response.', true);
      for (const alert of data.alerts) {
        const label = isLate(alert.occurrence) ? 'Missed reminder' : 'Reminder';
        const detail = label + ': ' + alert.title + ' � Scheduled for ' + scheduledLabel(alert.occurrence);
        P.log(detail);
        if (P.set().notify === 'on' && window.Notification && Notification.permission === 'granted') {
          try { new Notification('PLUTO AI', { body: detail }); } catch { /* In-page alert remains available. */ }
        }
      }
      if (data.alerts.length) {
        P.toast(data.alerts.length === 1 ? (isLate(data.alerts[0].occurrence) ? 'Missed reminder: ' : 'Reminder: ') + data.alerts[0].title : data.alerts.length + ' reminder alerts. Open Reminders to view them.');
      }
      if (data.alerts.length || !alertsLoaded) {
        const inbox = await request('/alerts');
        if (Array.isArray(inbox.alerts)) { showAlerts(inbox.alerts); alertsLoaded = true; }
      }
    } catch (error) {
      state = 'offline';
      status(error.message);
    } finally { checking = false; }
  }

  let alertsLoaded = false;
  function tick() {
    if (state === 'online') checkDue();
    else load().then(ok => ok && checkDue());
  }

  P.reminders = {
    StorageError: ReminderStorageError,
    list: () => L,
    ready,
    add(reminder) {
      return write(async () => {
        const { reminder: saved } = await request('', 'POST', { on: true, done: false, date: f.iso(0), ...reminder });
        commit([...L, saved]);
        P.anim.materialize(document.querySelector('#remList [data-id="' + saved.id + '"]'));
        return saved;
      });
    },
    update(id, changes) {
      return write(async () => {
        const current = L.find(reminder => reminder.id === id);
        if (!current) throw new ReminderStorageError('Reminder not found.');
        const { reminder: saved } = await request('/' + id, 'PUT', { ...current, ...changes });
        commit(L.map(reminder => reminder.id === id ? saved : reminder));
        return saved;
      });
    },
    remove(id) {
      return write(async () => {
        await request('/' + id, 'DELETE');
        commit(L.filter(reminder => reminder.id !== id));
      });
    },
    render() {
      const list = document.getElementById('remList');
      list.innerHTML = L.slice().sort((a, b) => ((a.date || '') + a.time).localeCompare((b.date || '') + b.time))
        .map(card).join('') || '<p class="empty">No reminders. Create one or ask PLUTO.</p>';
      P.anim.animateReminderCards();
    },
    init() {
      const el = document.getElementById('remList');
      document.getElementById('newRem').onclick = () => P.openForm('New reminder', {}, false, value => perform(async () => {
        const reminder = await this.add(value);
        P.log('Reminder created: ' + reminder.title);
      }));
      el.onchange = event => {
        const cardElement = event.target.closest('.card');
        if (!cardElement || event.target.type !== 'checkbox') return;
        perform(() => this.update(Number(cardElement.dataset.id), { on: event.target.checked }), true);
      };
      el.onclick = event => {
        const button = event.target.closest('button[data-a]');
        if (!button) return;
        const id = Number(button.closest('.card').dataset.id), reminder = L.find(item => item.id === id);
        if (!reminder) return;
        if (button.dataset.a === 'done') perform(async () => {
          await this.update(id, { done: !reminder.done });
          P.anim.check(document.querySelector('#remList [data-id="' + id + '"]'));
        }, true);
        if (button.dataset.a === 'del' && confirm('Delete this reminder?')) perform(() => this.remove(id));
        if (button.dataset.a === 'edit') P.openForm('Edit reminder', reminder, false, value => perform(() => this.update(id, value)));
      };
      this.render();
      load().then(ok => ok && checkDue());
      setInterval(tick, 15000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
    }
  };
})(window.PLUTO);
