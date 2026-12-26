/* Keep the homepage summaries in sync with the local workspace. */
(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const P = window.PLUTO;
    function update() {
      if (P.tasks) {
        const tasks = P.tasks.list();
        const remaining = Array.isArray(tasks) ? tasks.filter(task => task && !task.done).length : 0;
        document.getElementById('task-summary').textContent = remaining + (remaining === 1 ? ' open task' : ' open tasks');
      }
      if (P.reminders) {
        const reminders = P.reminders.list();
        const active = Array.isArray(reminders) ? reminders.filter(reminder => reminder?.on && !reminder.done).length : 0;
        document.getElementById('reminder-summary').textContent = active + (active === 1 ? ' active reminder' : ' active reminders');
      }
      const count = P.getLog().length;
      document.getElementById('activity-summary').textContent = count ? count + (count === 1 ? ' recent action' : ' recent actions') : 'No recent actions';
    }
    update();
    document.addEventListener('pluto:view', update);
    document.addEventListener('pluto:activity', update);
  });
})();
