/* Animated particle field, pointer attraction, and click glitter. */
(P => {
  const TAU = Math.PI * 2;
  function seeded(seed) {
    return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  }
  function normal(random) {
    return Math.sqrt(-2 * Math.log(Math.max(.000001, random()))) * Math.cos(TAU * random());
  }
  function init() {
    const canvas = document.getElementById('particleField');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = P.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0, height = 0, mobile = false, light = true;
    let particles = [], bursts = [], elapsed = 0, starElapsed = 0, last = 0, frameId = 0, resizeTimer;
    let quality = 1, slowFrames = 0, particleTime = 0, motionRate = 1;
    let pointer = { x: 0, y: 0, active: false, until: Infinity };
    const buckets = [[], [], [], []];
    const leftCos = Math.cos(.20), leftSin = Math.sin(.20);
    const rightCos = Math.cos(-.28), rightSin = Math.sin(-.28);
    function color(alpha, bright = false) {
      const rgb = light ? (bright ? '47,77,121' : '73,101,140') : (bright ? '218,237,255' : '145,188,255');
      return `rgba(${rgb},${Math.max(0, Math.min(1, alpha))})`;
    }
    function resize() {
      width = innerWidth; height = innerHeight; mobile = width < 741;
      light = document.documentElement.dataset.theme !== 'dark';
      const dpr = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5, Math.sqrt(3200000 / Math.max(1, width * height)));
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const random = seeded(61431);
      particles = [];
      const pairs = Math.round((mobile ? 400 : 1250) * quality / 2);
      for (let i = 0; i < pairs; i++) {
        const roll = random();
        const kind = roll < .25 ? 'stream' : roll < .50 ? 'spiral' : 'field';
        const u = .025 + .965 * Math.pow(random(), .78);
        const base = { kind, u, cluster: random() < .5 ? 0 : 1,
          angle: Math.floor(random() * 3) * TAU / 3 + u * 5.8 + normal(random) * (.06 + u * .19),
          x: .01 + random() * .48, y: random(), spread: normal(random) * .055,
          phase: random() * TAU, speed: .012 + random() * .026,
          size: .55 + random() * 1.20, shade: Math.floor(random() * 4),
          glint: random() < .025, jitter: (random() - .5) * .035,
          ox: 0, oy: 0, px: 0, py: 0 };
        particles.push({ ...base, side: 0 }, { ...base, side: 1 });
      }
      if (reduced) draw(0);
    }
    function draw(dt) {
      const t = particleTime;
      const follow = 1 - Math.exp(-dt * 5);
      const influence = mobile ? 175 : 285;
      const scrollOffset = ((window.scrollY || 0) * .22) % (height + 80);
      if (pointer.active && performance.now() > pointer.until) pointer.active = false;
      ctx.clearRect(0, 0, width, height);
      for (const bucket of buckets) bucket.length = 0;
      for (const p of particles) {
        let x, y;
        if (p.kind === 'spiral') {
          const cx = width * .24, cy = height * (p.cluster ? .66 : .38);
          const radius = width * .17;
          const angle = p.angle + t * p.speed * (1.15 - p.u * .35);
          const gx = Math.cos(angle) * radius * p.u;
          const gy = Math.sin(angle) * radius * p.u * .52;
          x = cx + gx * leftCos - gy * leftSin;
          y = cy + gx * leftSin + gy * leftCos;
        } else if (p.kind === 'stream') {
          x = p.x * width + Math.sin(t * .19 + p.phase) * 14;
          const ribbon = p.cluster ? .73 - .30 * p.x + .08 * Math.sin(p.x * 8 - 1.2)
                                   : .27 + .34 * p.x + .08 * Math.sin(p.x * 8 + .8);
          y = height * (ribbon + p.spread);
          y += Math.sin(t * .3 + p.phase) * 5;
        } else {
          x = p.x * width + Math.sin(t * .23 + p.phase) * 10;
          y = p.y * height + Math.cos(t * .19 + p.phase) * 8;
        }
        const drift = light ? 4.5 : 1.8;
        x += Math.sin(t * .7 + p.phase) * drift;
        y += Math.cos(t * .6 + p.phase) * drift;
        // Gentle scroll parallax keeps the field moving through every view.
        if (scrollOffset) {
          const span = height + 80;
          y = ((y - scrollOffset + 40) % span + span) % span - 40;
        }
        // Keep the same population in each half before pointer interaction.
        x = Math.min(width * .5 - 1, Math.max(1, x));
        if (p.side) { x = width - x; y += p.jitter * height; }
        let tx = 0, ty = 0;
        if (pointer.active) {
          const dx = pointer.x - x, dy = pointer.y - y, distance = Math.hypot(dx, dy);
          if (distance > 0 && distance < influence) {
            const pull = 70 * Math.pow(1 - distance / influence, 2);
            tx = dx / distance * pull; ty = dy / distance * pull;
          }
        }
        p.ox += (tx - p.ox) * follow; p.oy += (ty - p.oy) * follow;
        p.px = x + p.ox; p.py = y + p.oy;
        buckets[p.shade].push(p);
      }
      const opacity = light ? [.22, .29, .39, .51] : [.30, .43, .60, .78];
      buckets.forEach((bucket, index) => {
        ctx.beginPath();
        for (const p of bucket) {
          ctx.moveTo(p.px + p.size, p.py); ctx.arc(p.px, p.py, p.size, 0, TAU);
        }
        ctx.fillStyle = color(opacity[index]); ctx.fill();
      });
      ctx.beginPath();
      for (const p of particles) if (p.glint) {
        const s = 1.2 + 1.5 * (Math.sin(elapsed * 1.5 + p.phase) + 1) / 2;
        ctx.moveTo(p.px - s, p.py); ctx.lineTo(p.px + s, p.py);
        ctx.moveTo(p.px, p.py - s); ctx.lineTo(p.px, p.py + s);
      }
      ctx.strokeStyle = color(light ? .38 : .76, true); ctx.lineWidth = .7; ctx.stroke();
      drawBursts(dt);
      if (!reduced && !P.loginScene) drawShootingStar();
    }
    // A single comet crosses the viewport every five seconds of visible animation.
    function drawShootingStar() {
      if (starElapsed < 5) return;
      const phase = starElapsed % 5;
      const duration = 1.8;
      if (phase >= duration) return;
      const p = phase / duration;
      const fade = Math.max(0, Math.min(1, p / .14, (1 - p) / .22));
      if (!fade) return;
      const dx = width + 50, dy = height + 50, length = Math.hypot(dx, dy);
      const ux = dx / length, uy = dy / length;
      const x = -25 + dx * p, y = -25 + dy * p;
      const tail = Math.min(260, Math.max(95, width * .16));
      const tx = x - ux * tail, ty = y - uy * tail;
      ctx.save();
      ctx.globalAlpha = fade;
      const trail = ctx.createLinearGradient(tx, ty, x, y);
      trail.addColorStop(0, 'rgba(93,156,245,0)');
      trail.addColorStop(.55, light ? 'rgba(83,122,177,.24)' : 'rgba(129,187,255,.38)');
      trail.addColorStop(1, light ? 'rgba(52,91,148,.80)' : 'rgba(220,238,255,1)');
      ctx.strokeStyle = trail; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.lineWidth = 5; ctx.globalAlpha = fade * .28; ctx.stroke();
      ctx.globalAlpha = fade; ctx.lineWidth = 1.8; ctx.stroke();
      const halo = ctx.createRadialGradient(x, y, 0, x, y, 12);
      halo.addColorStop(0, light ? 'rgba(44,111,207,.85)' : 'rgba(225,242,255,1)');
      halo.addColorStop(.24, light ? 'rgba(74,139,225,.42)' : 'rgba(139,196,255,.65)');
      halo.addColorStop(1, 'rgba(92,159,250,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill();
      ctx.fillStyle = light ? '#3d79cb' : '#f0f8ff';
      ctx.beginPath(); ctx.arc(x, y, 2.1, 0, TAU); ctx.fill();
      ctx.restore();
    }
    function drawBursts(dt) {
      for (const burst of bursts) {
        burst.age += dt;
        const ring = burst.age / .55;
        if (ring < 1) {
          ctx.beginPath(); ctx.arc(burst.x, burst.y, 3 + 35 * (1 - Math.pow(1 - ring, 3)), 0, TAU);
          ctx.strokeStyle = color((1 - ring) * .32, true); ctx.lineWidth = 1; ctx.stroke();
        }
        for (const spark of burst.sparks) {
          const life = burst.age / spark.life;
          if (life >= 1) continue;
          const travel = (1 - Math.exp(-burst.age * 2.6)) / 2.6;
          const x = burst.x + spark.vx * travel, y = burst.y + spark.vy * travel;
          const size = spark.size * (1 - life) * (.7 + .3 * Math.cos(life * 20));
          ctx.beginPath(); ctx.moveTo(x, y - size * 1.8); ctx.lineTo(x + size * .5, y - size * .4);
          ctx.lineTo(x + size * 1.4, y); ctx.lineTo(x + size * .5, y + size * .4);
          ctx.lineTo(x, y + size * 1.8); ctx.lineTo(x - size * .5, y + size * .4);
          ctx.lineTo(x - size * 1.4, y); ctx.lineTo(x - size * .5, y - size * .4); ctx.closePath();
          ctx.fillStyle = color((1 - life) * .8, true); ctx.fill();
        }
      }
      bursts = bursts.filter(b => b.age < 1.1);
    }
    function tick(now) {
      frameId = 0;
      if (document.hidden || reduced) return;
      const interval = mobile ? 32 : 15;
      if (!last || now - last >= interval) {
        const realDt = last ? (now - last) / 1000 : 0;
        const dt = Math.min(.05, realDt);
        starElapsed += realDt;
        last = now; elapsed += dt;
        // Ease the speed on theme changes without jumping particle positions.
        motionRate += ((light ? 2.7 : 1) - motionRate) * (1 - Math.exp(-dt * 4));
        particleTime += dt * motionRate;
        const start = performance.now(); draw(dt);
        const cost = performance.now() - start;
        slowFrames = cost > (mobile ? 15 : 10) ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        if (slowFrames >= 45 && quality > .56) {
          quality = Math.max(.55, quality * .8); slowFrames = 0; resize();
        }
      }
      frameId = requestAnimationFrame(tick);
    }
    function resume() { if (!reduced && !document.hidden && !frameId) { last = 0; frameId = requestAnimationFrame(tick); } }
    function point(event) { pointer = { x: event.clientX, y: event.clientY, active: true, until: Infinity }; }
    resize(); motionRate = light ? 2.7 : 1; resume();
    addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 180); }, { passive: true });
    document.addEventListener('pluto:theme', () => { light = document.documentElement.dataset.theme !== 'dark'; if (reduced) draw(0); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; last = 0; pointer.active = false; bursts = []; }
      else resume();
    });
    if (reduced) return;
    addEventListener('pointermove', event => {
      if (event.pointerType !== 'touch' || event.buttons) point(event);
    }, { passive: true });
    addEventListener('pointerdown', event => { if (event.pointerType === 'touch') point(event); }, { passive: true });
    addEventListener('pointerup', event => { if (event.pointerType === 'touch') pointer.until = performance.now() + 700; }, { passive: true });
    addEventListener('pointercancel', () => { pointer.active = false; }, { passive: true });
    addEventListener('pointerout', event => { if (!event.relatedTarget && event.pointerType !== 'touch') pointer.active = false; }, { passive: true });
    addEventListener('blur', () => { pointer.active = false; });
    addEventListener('click', event => {
      if (!event.detail) return;
      const sparks = Array.from({ length: mobile ? 16 : 28 }, () => {
        const angle = Math.random() * TAU, speed = 55 + Math.random() * 115;
        return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 3, life: .5 + Math.random() * .55 };
      });
      bursts.push({ x: event.clientX, y: event.clientY, age: 0, sparks });
      if (bursts.length > 5) bursts.shift();
    }, { passive: true });
  }
  document.addEventListener('DOMContentLoaded', init, { once: true });
})(window.PLUTO);
