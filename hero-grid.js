// Hero background: a Figma-style canvas of maroon dots (see screen-hero.css).
// Dots near the cursor push away gently and grow/darken a little, then ease
// back; the whole grid drifts slightly with the mouse. Drawn on a canvas with
// requestAnimationFrame, handles devicePixelRatio, sleeps when nothing is
// moving, when the hero is off screen and when the tab is hidden.
// Reduced motion: one static draw.
(function(){
  const canvas = document.querySelector('.sh-grid');
  if(!canvas) return;
  const hero = canvas.parentElement;
  const ctx = canvas.getContext('2d');
  if(!ctx) return;

  // ---------- easy tweaks ----------
  const GRID = {
    spacing: 24,        // px between dots
    dot: 1.15,          // base dot radius, px
    alpha: 0.22,        // base dot opacity (colour comes from --color-brand)
    radius: 120,        // cursor influence radius, px
    push: 9,            // max push away from the cursor, px
    grow: 0.9,          // extra radius at the cursor, as a share of the base (0.9 = 1.9x)
    darken: 0.38,       // extra opacity at the cursor
    parallax: 10,       // max whole-grid drift, px
    ease: 0.14,         // how fast dots follow (0-1 per frame at 60fps)
    fadeBottom: 0.38,   // bottom share of the hero where dots fade to nothing,
                        // so the grid melts into the next section instead of ending
    scrollFade: 0.75    // while the hero scrolls away the grid fades this much (0 = never)
  };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let colour = '59,0,0';
  function readColour(){
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-brand, #3B0000)';
    hero.appendChild(probe);
    const m = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g);
    probe.remove();
    if(m) colour = m.slice(0, 3).join(',');
  }

  let W = 0, H = 0, dpr = 1, cols = 0, rows = 0;
  let ox, oy, inf;              // per-dot current offset and influence
  function resize(){
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = hero.clientWidth; H = hero.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    cols = Math.ceil(W / GRID.spacing) + 3;
    rows = Math.ceil(H / GRID.spacing) + 3;
    const n = cols * rows;
    ox = new Float32Array(n); oy = new Float32Array(n); inf = new Float32Array(n);
    draw();
  }

  // pointer, relative to the hero
  let px = -9999, py = -9999, active = false;
  let driftX = 0, driftY = 0, driftTX = 0, driftTY = 0;

  function step(){
    const k = GRID.ease, R = GRID.radius, R2 = R * R, S = GRID.spacing;
    driftX += (driftTX - driftX) * k * 0.5;
    driftY += (driftTY - driftY) * k * 0.5;
    let moving = Math.abs(driftTX - driftX) > 0.05 || Math.abs(driftTY - driftY) > 0.05;
    const baseX = -S + (driftX % S), baseY = -S + (driftY % S);
    for(let r = 0; r < rows; r++){
      const y = baseY + r * S;
      for(let c = 0; c < cols; c++){
        const i = r * cols + c;
        const x = baseX + c * S;
        let tx = 0, ty = 0, ti = 0;
        if(active){
          const dx = x - px, dy = y - py, d2 = dx * dx + dy * dy;
          if(d2 < R2){
            const d = Math.sqrt(d2) || 1;
            const f = 1 - d / R, f2 = f * f;
            tx = dx / d * GRID.push * f2;
            ty = dy / d * GRID.push * f2;
            ti = f;
          }
        }
        if(ox[i] !== tx || oy[i] !== ty || inf[i] !== ti){
          ox[i] += (tx - ox[i]) * k; oy[i] += (ty - oy[i]) * k; inf[i] += (ti - inf[i]) * k;
          if(Math.abs(tx - ox[i]) < 0.02 && Math.abs(ty - oy[i]) < 0.02 && Math.abs(ti - inf[i]) < 0.004){
            ox[i] = tx; oy[i] = ty; inf[i] = ti;
          }else moving = true;
        }
      }
    }
    return moving;
  }

  // Vertical falloff: full strength above the fade band, easing to 0 at the
  // hero's bottom edge.
  function rowFade(y){
    const start = H * (1 - GRID.fadeBottom);
    if(y <= start) return 1;
    const u = Math.min(1, (y - start) / (H - start));
    return 1 - u * u * (3 - 2 * u);
  }

  function draw(){
    const S = GRID.spacing, r0 = GRID.dot;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const baseX = -S + (driftX % S), baseY = -S + (driftY % S);
    // Resting dots: one path per row (rows differ only in fade); dots under
    // the cursor's influence one by one.
    for(let r = 0; r < rows; r++){
      const y = baseY + r * S, fade = rowFade(y);
      if(fade <= 0.01) continue;
      ctx.fillStyle = 'rgba(' + colour + ',' + (GRID.alpha * fade).toFixed(3) + ')';
      ctx.beginPath();
      for(let c = 0; c < cols; c++){
        const i = r * cols + c;
        if(inf[i] > 0.001) continue;
        const x = baseX + c * S;
        ctx.moveTo(x + r0, y);
        ctx.arc(x, y, r0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    for(let r = 0; r < rows; r++){
      for(let c = 0; c < cols; c++){
        const i = r * cols + c, f = inf[i];
        if(f <= 0.001) continue;
        const x = baseX + c * S + ox[i], y = baseY + r * S + oy[i];
        const fade = rowFade(y);
        if(fade <= 0.01) continue;
        ctx.fillStyle = 'rgba(' + colour + ',' + ((GRID.alpha + GRID.darken * f) * fade).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(x, y, r0 * (1 + GRID.grow * f), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Scroll fade: the grid dissolves as the hero scrolls up and away, so the
  // filmstrip arrives on a clean page rather than at a section edge.
  function scrollFade(){
    if(!GRID.scrollFade) return;
    const p = Math.min(1, Math.max(0, window.scrollY / (H || 1)));
    canvas.style.opacity = (1 - GRID.scrollFade * p).toFixed(3);
  }
  window.addEventListener('scroll', scrollFade, { passive: true });

  // ---------- loop: runs only while something is easing ----------
  let running = false, visible = true;
  function loop(){
    if(!visible || document.hidden){ running = false; return; }
    const moving = step();
    draw();
    if(moving) requestAnimationFrame(loop); else running = false;
  }
  function wake(){
    if(reduceMotion || running || !visible || document.hidden) return;
    running = true; requestAnimationFrame(loop);
  }

  if(!reduceMotion){
    window.addEventListener('pointermove', e => {
      if(e.pointerType === 'touch') return;
      const r = hero.getBoundingClientRect();
      px = e.clientX - r.left; py = e.clientY - r.top;
      active = px > -GRID.radius && py > -GRID.radius && px < W + GRID.radius && py < H + GRID.radius;
      driftTX = -((e.clientX / window.innerWidth) - 0.5) * 2 * GRID.parallax;
      driftTY = -((e.clientY / window.innerHeight) - 0.5) * 2 * GRID.parallax;
      wake();
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { active = false; wake(); });
    document.addEventListener('visibilitychange', wake);
    if('IntersectionObserver' in window){
      new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        wake();
      }).observe(hero);
    }
  }

  let resizeT = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(resize, 80); });
  readColour();
  resize();
  scrollFade();
  window.heroGrid = { GRID, redraw: () => { readColour(); resize(); } };
})();
