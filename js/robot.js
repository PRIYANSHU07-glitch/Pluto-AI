/* Render the standalone robot and update its expression. */
(P => {
  const robot = P.robot = {};
  robot.build = () => {
    const empty = [...document.querySelectorAll('[data-robot]')].filter(host => !host.querySelector('.robot'));
    if (!empty.length) return;
    if (!document.getElementById('rbWhite')) document.body.insertAdjacentHTML('beforeend', P.ROBOT_DEFS);
    empty.forEach(host => host.innerHTML = P.ROBOT_SVG);
  };
  robot.state = (name, color) => {
    document.querySelectorAll('.robot').forEach(el => el.style.color = color);
    if (P.reduced || typeof anime !== 'function') return;
    const eyes = document.querySelectorAll('.rb-eye');
    anime.remove(eyes);
    anime({ targets: eyes, rx: name === 'listening' ? 17 : 15,
      ry: name === 'listening' ? 19 : 17, duration: 320, easing: 'easeOutQuad' });
    if (name === 'success') anime({ targets: '.rb-all', scale: [1, 1.035, 1], duration: 500, easing: 'easeInOutSine' });
  };
})(window.PLUTO);
