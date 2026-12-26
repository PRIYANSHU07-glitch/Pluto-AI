/* Scroll-linked motion. No wheel/touch interception or forced scrolling. */
(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    if (window.PLUTO?.reduced || preference.matches) return;
    const main = document.querySelector('main');
    const scene = document.querySelector('.hero-scene');
    const hero = scene?.querySelector('.hero');
    const nav = document.getElementById('nav');
    const atmosphere = document.querySelector('.atmosphere');
    if (!main || !scene || !hero) return;
    const items = new Set();
    const selector = '.workspace-card, .panel, .card, .vh';
    const clamp = n => Math.max(0, Math.min(1, n));
    let frame = 0, pinTop = 80, pinRange = 0;

    function watch(root) {
      if (root.nodeType !== 1) return;
      const found = [...(root.matches(selector) ? [root] : []), ...root.querySelectorAll(selector)];
      for (const el of found) {
        if (items.has(el)) continue;
        items.add(el);
        el.classList.remove('scroll-pending');
        el.classList.add('scroll-motion');
      }
    }
    function measure() {
      const navHeight = nav?.getBoundingClientRect().height || 68;
      pinTop = Math.ceil(navHeight + 10);
      const heroHeight = hero.offsetHeight;
      const canPin = !preference.matches && heroHeight > 0 &&
        heroHeight + pinTop + 24 < window.innerHeight && window.innerHeight >= 620;
      scene.classList.toggle('can-pin', canPin);
      scene.style.setProperty('--scene-pin-top', pinTop + 'px');
      pinRange = canPin ? Math.max(1, scene.offsetHeight - heroHeight) : 0;
    }
    function update() {
      frame = 0;
      if (preference.matches || document.body.classList.contains('reduced')) return;
      const h = window.innerHeight;
      const y = Math.max(0, window.scrollY || 0);
      if (scene.getClientRects().length) {
        const rect = scene.getBoundingClientRect();
        const progress = pinRange
          ? clamp((pinTop - rect.top) / pinRange)
          : clamp(y / Math.max(1, Math.min(hero.offsetHeight * .55, h * .5)));
        scene.style.setProperty('--scene-copy-y', (-42 * progress).toFixed(1) + 'px');
        scene.style.setProperty('--scene-copy-scale', (1 - .045 * progress).toFixed(3));
        scene.style.setProperty('--scene-copy-opacity', (1 - .32 * progress).toFixed(3));
        scene.style.setProperty('--scene-robot-y', (22 * progress).toFixed(1) + 'px');
        scene.style.setProperty('--scene-robot-scale', (1 - .12 * progress).toFixed(3));
        scene.style.setProperty('--scene-robot-rotate', (3 * progress).toFixed(2) + 'deg');
      }
      atmosphere?.style.setProperty('--scene-trail-y', Math.min(72, y * .14).toFixed(1) + 'px');

      // Read positions before writing styles to avoid interleaved layout work.
      const updates = [];
      for (const el of items) {
        if (!el.isConnected) { items.delete(el); continue; }
        if (!el.getClientRects().length) continue;
        const top = el.getBoundingClientRect().top;
        const p = clamp((h * .94 - top) / (h * .30));
        const eased = p * p * (3 - 2 * p);
        updates.push([el, (.48 + .52 * eased).toFixed(3), ((1 - eased) * 38).toFixed(1) + 'px']);
      }
      for (const [el, opacity, offset] of updates) {
        el.style.setProperty('--enter-opacity', opacity);
        el.style.setProperty('--enter-y', offset);
      }
    }
    function queue() { if (!frame) frame = requestAnimationFrame(update); }
    function remeasure() { measure(); queue(); }
    watch(main);
    if ('MutationObserver' in window) {
      new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) watch(node);
        queue();
      }).observe(main, { childList: true, subtree: true });
    }
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', remeasure, { passive: true });
    document.addEventListener('pluto:view', () => requestAnimationFrame(remeasure));
    if (document.fonts?.ready) document.fonts.ready.then(remeasure);
    preference.addEventListener?.('change', () => {
      if (preference.matches) scene.classList.remove('can-pin');
      else remeasure();
    });
    remeasure();
  }, { once: true });
})();
