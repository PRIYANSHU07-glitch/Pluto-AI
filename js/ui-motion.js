/* Pointer feedback, progressive scroll reveals and dialog transitions. */
(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const P = window.PLUTO;
    const finePointer = matchMedia('(pointer: fine)');
    const syncVisibility = () => document.body.classList.toggle('motion-paused', document.hidden);
    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();

    // Pull actions gently toward a nearby pointer, including just outside the button.
    if (!P.reduced && finePointer.matches) {
      const buttons = [...document.querySelectorAll('.hero .btn, #newTask, #newRem')];
      let magneticFrame = 0, magneticPoint;
      const reset = button => {
        button.style.removeProperty('--mag-x');
        button.style.removeProperty('--mag-y');
      };
      buttons.forEach(button => {
        button.dataset.magnetic = '';
        button.addEventListener('blur', () => reset(button));
      });
      function resetMagnets() {
        if (magneticFrame) cancelAnimationFrame(magneticFrame);
        magneticFrame = 0;
        buttons.forEach(reset);
      }
      addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse') return;
        magneticPoint = { x: event.clientX, y: event.clientY };
        if (magneticFrame) return;
        magneticFrame = requestAnimationFrame(() => {
          magneticFrame = 0;
          buttons.forEach(button => {
            const rect = button.getBoundingClientRect();
            if (!rect.width || !rect.height) { reset(button); return; }
            const outsideX = Math.max(rect.left - magneticPoint.x, 0, magneticPoint.x - rect.right);
            const outsideY = Math.max(rect.top - magneticPoint.y, 0, magneticPoint.y - rect.bottom);
            const distance = Math.hypot(outsideX, outsideY);
            if (distance >= 32) { reset(button); return; }
            const strength = (1 - distance / 32) * .22;
            const x = Math.max(-8, Math.min(8, (magneticPoint.x - rect.left - rect.width / 2) * strength));
            const y = Math.max(-5, Math.min(5, (magneticPoint.y - rect.top - rect.height / 2) * strength));
            button.style.setProperty('--mag-x', x + 'px');
            button.style.setProperty('--mag-y', y + 'px');
          });
        });
      }, { passive: true });
      addEventListener('pointerout', event => { if (!event.relatedTarget) resetMagnets(); }, { passive: true });
      addEventListener('blur', resetMagnets);

      // Delegate card lighting so newly created tasks work without extra listeners.
      const main = document.querySelector('main');
      let activeCard = null, frame = 0, point;
      main.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse') return;
        const card = event.target.closest('.card, .workspace-card');
        if (activeCard !== card) {
          activeCard?.classList.remove('is-spotlit');
          activeCard = card;
          activeCard?.classList.add('is-spotlit');
        }
        if (!card) return;
        point = { x: event.clientX, y: event.clientY };
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (!activeCard) return;
          const rect = activeCard.getBoundingClientRect();
          activeCard.style.setProperty('--spot-x', (point.x - rect.left) + 'px');
          activeCard.style.setProperty('--spot-y', (point.y - rect.top) + 'px');
        });
      });
      main.addEventListener('pointerleave', () => {
        activeCard?.classList.remove('is-spotlit');
        activeCard = null;
      });
    }

    // Content remains visible if observers or motion are unavailable.
    if (!P.reduced && 'IntersectionObserver' in window) {
      const main = document.querySelector('main');
      const selector = '.panel, .card, .vh';
      const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        });
      }, { threshold: .08 });
      const watch = el => {
        if (el.closest('#home') || el.classList.contains('reveal-ready')) return;
        observer.observe(el);
        el.classList.add('reveal-ready');
      };
      const scan = root => {
        if (root.nodeType !== 1) return;
        if (root.matches(selector)) watch(root);
        root.querySelectorAll(selector).forEach(watch);
      };
      scan(main);
      if ('MutationObserver' in window) {
        new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(scan)))
          .observe(main, { childList: true, subtree: true });
      }
    }

    // Preserve native form validation and return values when closing the dialog.
    const dialog = document.getElementById('dlg');
    let closing = false;
    function close(value) {
      if (closing || !dialog.open) return;
      closing = true;
      if (P.reduced || !dialog.animate) {
        dialog.close(value);
        closing = false;
        return;
      }
      const animation = dialog.animate([
        { opacity: 1, transform: 'translateY(0) scale(1)' },
        { opacity: 0, transform: 'translateY(8px) scale(.985)' }
      ], { duration: 160, easing: 'ease-in', fill: 'forwards' });
      animation.finished.catch(() => {}).then(() => {
        if (dialog.open) dialog.close(value);
        animation.cancel();
        closing = false;
      });
    }
    dialog.addEventListener('submit', event => {
      event.preventDefault();
      close(event.submitter?.value || 'ok');
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close('x');
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) close('x');
    });
  });
})();
