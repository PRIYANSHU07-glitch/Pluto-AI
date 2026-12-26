/* Agent state and shared motion preference. */
(P => {
  P.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || P.set().anim === 'reduced';
  const states = {
    idle: ['#5482bd', 'Ready to help'],
    listening: ['#6893cc', 'Listening to you'],
    thinking: ['#778bca', 'Working out a plan'],
    speaking: ['#6c93cd', 'Responding'],
    executing: ['#5482bd', 'Executing'],
    success: ['#6893cc', 'Task complete'],
    error: ['#c46565', 'Action failed']
  };
  P.core = {
    state: 'idle',
    setState(name, detail) {
      const state = states[name];
      if (!state) return;
      this.state = name;
      const action = document.getElementById('act');
      if (action) action.textContent = detail || state[1];
      document.querySelectorAll('[data-state]').forEach(el => el.textContent = name.toUpperCase());
      P.anim['animate' + name[0].toUpperCase() + name.slice(1)]();
      P.anim.sync();
      P.robot.state(name, state[0]);
    }
  };
})(window.PLUTO);
