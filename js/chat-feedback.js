/* Thinking indicator and conversation scrolling. */
(P => {
  const find = selector => document.querySelector(selector);
  let frame = 0;

  function scrollToMessage(message, smooth = true) {
    if (!message) return;
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      const list = find('#msgs');
      const panel = find('#agent .chat');
      const view = find('#agent');
      if (!list || !panel || !view?.classList.contains('on') || !list.contains(message)) return;

      const reduced = P.reduced || document.body.classList.contains('reduced');
      const behavior = smooth && !reduced ? 'smooth' : 'instant';
      const box = list.getBoundingClientRect();
      const item = message.getBoundingClientRect();
      const top = item.top - box.top + list.scrollTop;
      const bottom = top + item.height;
      // Show the start of long replies so the user can read them from the top.
      const target = item.height > list.clientHeight - 24
        ? top - 12
        : bottom - list.clientHeight + 12;
      if (list.scrollTo) list.scrollTo({ top: Math.max(0, target), behavior });
      else list.scrollTop = Math.max(0, target);

      // Keep the conversation panel clear of the sticky header and command bar.
      panel.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior });
    });
  }

  function thinking() {
    const list = find('#msgs');
    const message = document.createElement('div');
    message.className = 'msg pluto is-thinking';
    message.innerHTML = '<small>PLUTO</small><div class="thinking-indicator">' +
      '<span class="thinking-spark" aria-hidden="true"></span>' +
      '<span class="thinking-label">Pluto is thinking</span>' +
      '<span class="thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>';
    list.append(message);
    scrollToMessage(message);
    return message;
  }

  P.chatFeedback = {
    scrollToMessage,
    thinking,
    scrollLast(smooth = false) {
      scrollToMessage(find('#msgs')?.lastElementChild, smooth);
    },
    setThinkingLabel(message, text) {
      const label = message?.querySelector('.thinking-label');
      if (label) label.textContent = text;
    }
  };
})(window.PLUTO);
