/* Header navigation, active indicator and compact menu. */
(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const header = document.getElementById('nav');
    const menu = document.getElementById('menu');
    const burger = document.getElementById('burger');
    const pill = document.getElementById('pill');
    const compact = matchMedia('(max-width: 900px)');
    let opened = false, pending = 0, scrolled = false;
    function sync() {
      pending = 0;
      const active = menu.querySelector('button.on');
      if (!compact.matches && active) {
        pill.style.width = active.offsetWidth + 'px';
        pill.style.transform = `translateX(${active.offsetLeft}px)`;
        pill.style.opacity = '1';
      } else pill.style.opacity = '0';
      const next = window.scrollY > 8;
      if (next !== scrolled) { scrolled = next; header.classList.toggle('is-scrolled', next); }
      const settings = header.querySelector('[data-go="settings"]');
      const settingsOpen = document.getElementById('settings').classList.contains('on');
      settings.classList.toggle('is-current', settingsOpen);
      if (settingsOpen) settings.setAttribute('aria-current', 'page');
      else settings.removeAttribute('aria-current');
    }
    function queue() { if (!pending) pending = requestAnimationFrame(sync); }
    function close(returnFocus = false) {
      opened = false; menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false');
      if (returnFocus) burger.focus();
    }
    burger.addEventListener('click', () => {
      if (opened) { close(true); return; }
      opened = true; menu.classList.add('open'); burger.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(() => (menu.querySelector('button.on') || menu.querySelector('button'))?.focus({ preventScroll: true }));
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && opened) close(true); });
    document.addEventListener('click', e => { if (opened && !menu.contains(e.target) && !burger.contains(e.target)) close(); });
    document.addEventListener('pluto:view', () => {
      if (opened) {
        close();
        const view = document.querySelector('.view.on');
        if (view) { view.setAttribute('tabindex', '-1'); view.focus({ preventScroll: true }); }
      }
      queue();
    });
    compact.addEventListener('change', () => { if (!compact.matches) close(); queue(); });
    addEventListener('resize', queue, { passive: true });
    addEventListener('scroll', () => {
      const next = window.scrollY > 8;
      if (next !== scrolled) { scrolled = next; header.classList.toggle('is-scrolled', next); }
    }, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(queue).observe(menu);
    if (document.fonts?.ready) document.fonts.ready.then(queue);
    sync();
    requestAnimationFrame(() => menu.classList.add('pill-ready'));
  }, { once: true });
})();
