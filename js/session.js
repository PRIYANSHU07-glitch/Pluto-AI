(() => {
  const button = document.getElementById('signOut');
  if (!button) return;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out.');
      location.replace('/login');
    } catch {
      button.disabled = false;
      alert('Could not sign out. Check that Pluto is running and try again.');
    }
  });
  // Recheck the session when returning to a previously open workspace tab.
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    try {
      const response = await fetch('/api/auth/me', { cache: 'no-store' });
      if (response.status === 401) location.replace('/login');
    } catch { /* A temporary connection failure can be retried later. */ }
  });
})();
