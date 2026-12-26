(() => {
  const form = document.getElementById('accountForm');
  const signIn = document.getElementById('signInTab');
  const register = document.getElementById('registerTab');
  const password = document.getElementById('password');
  const confirm = document.getElementById('confirmPassword');
  const status = document.getElementById('accountStatus');
  const show = document.getElementById('showPassword');
  function reveal(visible) {
    password.type = visible ? 'text' : 'password';
    show.setAttribute('aria-pressed',String(visible));
  }
  show.onclick = () => reveal(password.type === 'password');
  let creating = false;
  function selectMode(create) {
    creating = create;
    reveal(false);
    password.placeholder = create ? 'At least 10 characters' : 'Enter your password';
    document.title = (create ? 'Create account' : 'Sign in') + ' · Pluto AI';
    signIn.setAttribute('aria-pressed', String(!create));
    register.setAttribute('aria-pressed', String(create));
    document.getElementById('loginTitle').textContent = create ? 'Create your account' : 'Welcome back';
    document.getElementById('loginIntro').textContent = create ? 'Choose a username and password.' : 'Sign in to your Pluto workspace.';
    document.getElementById('submitAccount').textContent = create ? 'Create account' : 'Sign in';
    document.getElementById('confirmLabel').hidden = !create;
    confirm.hidden = !create;
    confirm.disabled = !create;
    confirm.required = create;
    password.autocomplete = create ? 'new-password' : 'current-password';
    password.value = '';
    confirm.value = '';
    status.textContent = '';
  }
  signIn.addEventListener('click', () => selectMode(false));
  register.addEventListener('click', () => selectMode(true));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (creating && password.value !== confirm.value) {
      status.textContent = 'The passwords do not match.';
      confirm.focus();
      return;
    }
    const submit = document.getElementById('submitAccount');
    if (submit.disabled) return;
    submit.disabled = signIn.disabled = register.disabled = true;
    status.dataset.wait = '';
    status.textContent = creating ? 'Creating your account…' : 'Signing in…';
    try {
      const response = await fetch('/api/auth/' + (creating ? 'register' : 'login'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: document.getElementById('username').value, password: password.value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not sign in.');
      try { sessionStorage.setItem('pluto:greeting', '1'); } catch {}
      location.assign('/workspace');
    } catch (error) {
      delete status.dataset.wait;
      status.textContent = error.message === 'Failed to fetch' ? 'Cannot reach Pluto. Start the backend and retry.' : error.message;
      password.value = '';
      confirm.value = '';
    } finally { submit.disabled = register.disabled = signIn.disabled = false; }
  });
})();
