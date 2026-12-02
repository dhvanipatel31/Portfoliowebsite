/* Dhvani Patel — Portfolio v3. Dependency-free; every init no-ops when its markup is absent. */
(() => {
  const root = document.documentElement;
  root.classList.remove('no-js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---------- HUD intro: a 5-step "process" sequence ---------- */
  function initHud() {
    const hud = $('.hud');
    if (!hud) return;
    const status = $('.hud__status', hud);
    const clock = $('.hud__clock', hud);
    const bar = $('.hud__progress', hud);
    const ruler = $('.hud__ruler', hud);
    const chain = $$('.hud__top-chain span', hud);
    const steps = [
      { at: 0,    label: 'Loading research' },
      { at: 600,  label: 'Interviewing users' },
      { at: 1700, label: 'Mapping the system' },
      { at: 2800, label: 'Wireframing' },
      { at: 3900, label: 'Testing with users' },
      { at: 4700, label: 'Ready' }
    ];
    const total = steps[steps.length - 1].at;

    // measure stroke lengths so every path can "draw" itself
    $$('.trace .d', hud).forEach(p => {
      try { p.style.setProperty('--len', Math.ceil(p.getTotalLength())); } catch (e) {}
    });

    const setStep = i => {
      hud.dataset.step = i;
      status.textContent = steps[i].label;
      chain.forEach((c, k) => c.classList.toggle('on', k === i - 1 || (i === 5 && k === 4)));
      ruler.style.setProperty('--rp', (i / 5 * 100) + '%');
      if (i === 5) hud.classList.add('is-done');
    };
    const finish = () => { setStep(5); bar.style.setProperty('--p', '100%'); clock.textContent = fmt(total) + ' / Step 05'; };
    const fmt = ms => '00:' + String(Math.floor(ms / 1000)).padStart(2, '0') + '.' + Math.floor(ms % 1000 / 100);

    let seen = false;
    try { seen = sessionStorage.getItem('dp3-intro') === '1'; } catch (e) {}
    if (reduce || seen) { finish(); return; }

    let start = null, raf, current = -1, stopped = false;
    const tick = t => {
      if (stopped) return;
      if (start === null) start = t;
      const el = Math.min(t - start, total);
      let i = 0;
      steps.forEach((s, k) => { if (el >= s.at) i = k; });
      if (i !== current) { current = i; setStep(i); }
      bar.style.setProperty('--p', (el / total * 100).toFixed(1) + '%');
      clock.textContent = fmt(el) + ' / Step ' + String(Math.max(1, i)).padStart(2, '0');
      if (el < total) raf = requestAnimationFrame(tick);
      else { try { sessionStorage.setItem('dp3-intro', '1'); } catch (e) {} }
    };
    raf = requestAnimationFrame(tick);
    $('.hud__skip', hud)?.addEventListener('click', () => { stopped = true; cancelAnimationFrame(raf); finish(); });
  }

  /* ---------- Nav turns light once past the dark hero ---------- */
  function initNav() {
    const nav = $('.nav');
    const hud = $('.hud');
    if (!nav) return;
    if (!hud) { nav.classList.add('is-light'); return; }
    const onScroll = () => nav.classList.toggle('is-light', window.scrollY > hud.offsetHeight - 70);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Fact flow: items blur/scale toward the edges ---------- */
  function initFlow() {
    const flow = $('.flow');
    if (!flow || reduce) return;
    const items = $$('.flow__item', flow);
    const loop = () => {
      const w = innerWidth, c = w / 2;
      items.forEach(it => {
        const r = it.getBoundingClientRect();
        const d = Math.min(1, Math.abs(r.left + r.width / 2 - c) / (w * 0.55));
        it.style.opacity = (1 - d * 0.85).toFixed(3);
        it.style.filter = 'blur(' + (d * 3).toFixed(2) + 'px)';
        it.style.transform = 'scale(' + (1 - d * 0.18).toFixed(3) + ')';
      });
      requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => { flow.dataset.vis = e.isIntersecting ? '1' : ''; });
    io.observe(flow);
    requestAnimationFrame(loop);
  }

  /* ---------- Statement: words light up with scroll ---------- */
  function initStatement() {
    const st = $('.statement');
    if (!st) return;
    const words = $$('.w', st);
    if (reduce) { words.forEach(w => w.classList.add('on')); return; }
    const update = () => {
      const r = st.getBoundingClientRect();
      const p = (innerHeight * 0.85 - r.top) / (r.height * 0.8);
      const n = Math.round(Math.max(0, Math.min(1, p)) * words.length);
      words.forEach((w, i) => w.classList.toggle('on', i < n));
    };
    update();
    addEventListener('scroll', update, { passive: true });
  }

  /* ---------- Category filter (index list + sliding pill) ---------- */
  function initFilter() {
    const bar = $('.filters__bar');
    if (!bar) return;
    const pill = $('.filters__pill', bar);
    const btns = $$('.filters__btn', bar);
    const idx = $$('.index__btn');
    const rows = $$('.row');
    const glyphs = $$('.glyph');
    const empty = $('.empty');
    const counter = $('.work-count');

    // alternate image side across *visible* rows only
    const flip = () => rows.filter(r => !r.hidden).forEach((r, i) => r.classList.toggle('flip', i % 2 === 1));
    flip();
    const movePill = btn => {
      pill.style.left = btn.offsetLeft + 'px';
      pill.style.top = btn.offsetTop + 'px';
      pill.style.width = btn.offsetWidth + 'px';
      pill.style.height = btn.offsetHeight + 'px';
    };
    const apply = (cat, scroll) => {
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
      idx.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
      const on = btns.find(b => b.dataset.cat === cat);
      if (on) { movePill(on); on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' }); }

      rows.forEach(r => r.classList.add('is-filtering'));
      setTimeout(() => {
        let shown = 0;
        rows.forEach(r => {
          const match = cat === 'all' || r.dataset.cat.split(' ').includes(cat);
          r.hidden = !match;
          if (match) shown++;
        });
        glyphs.forEach(g => { g.hidden = cat !== 'all'; });
        flip();
        if (empty) empty.hidden = shown > 0;
        if (counter) counter.textContent = shown + (shown === 1 ? ' project' : ' projects');
        requestAnimationFrame(() => rows.forEach(r => r.classList.remove('is-filtering')));
      }, reduce ? 0 : 260);

      if (scroll) $('#work').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    };

    btns.forEach(b => b.addEventListener('click', () => apply(b.dataset.cat)));
    idx.forEach(b => b.addEventListener('click', () => apply(b.dataset.cat, true)));
    const first = btns.find(b => b.getAttribute('aria-pressed') === 'true') || btns[0];
    requestAnimationFrame(() => movePill(first));
    addEventListener('resize', () => movePill(btns.find(b => b.getAttribute('aria-pressed') === 'true') || first));
    document.fonts && document.fonts.ready.then(() => movePill(btns.find(b => b.getAttribute('aria-pressed') === 'true') || first));
  }

  /* ---------- Rows: parallax "window" + ruler progress ---------- */
  function initRows() {
    const work = $('.work');
    if (!work) return;
    const wins = $$('.row__win');
    const ruler = $('.work__ruler');
    const update = () => {
      const vh = innerHeight;
      if (!reduce) wins.forEach(w => {
        const r = w.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const p = (r.top + r.height / 2 - vh / 2) / vh; // -1..1
        w.style.setProperty('--py', (p * -36).toFixed(1) + 'px');
      });
      if (ruler) {
        const r = work.getBoundingClientRect();
        const p = Math.max(0, Math.min(1, (vh * 0.5 - r.top) / r.height));
        ruler.style.setProperty('--wp', (p * 100).toFixed(1) + '%');
      }
    };
    update();
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
  }

  /* ---------- Cursor ball ---------- */
  function initBall() {
    const cards = $$('[data-ball]');
    if (!fine || reduce || !cards.length) return;
    document.body.classList.add('has-ball');
    const ball = document.createElement('div');
    ball.className = 'ball';
    ball.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ball);
    let x = -100, y = -100, tx = -100, ty = -100;
    addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    const loop = () => {
      x += (tx - x) * 0.22; y += (ty - y) * 0.22;
      ball.style.setProperty('--x', x.toFixed(1) + 'px');
      ball.style.setProperty('--y', y.toFixed(1) + 'px');
      requestAnimationFrame(loop);
    };
    loop();
    cards.forEach(c => {
      c.addEventListener('pointerenter', () => { ball.textContent = c.dataset.ball; ball.classList.add('is-big'); });
      c.addEventListener('pointerleave', () => { ball.classList.remove('is-big'); ball.textContent = ''; });
    });
  }

  /* ---------- Reveals ---------- */
  function initReveal() {
    const els = $$('.rv');
    if (reduce || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(e => io.observe(e));
  }

  /* ---------- About: rotating "here from ___" slot ---------- */
  function initSlot() {
    const slot = $('.hi__slot');
    if (!slot) return;
    const ul = $('ul', slot);
    const lis = $$('li', ul);
    let i = 0;
    const n = lis.length;
    const size = () => { slot.style.width = Math.max(...lis.map(li => li.scrollWidth)) + 'px'; };
    const show = () => {
      lis.forEach((li, k) => {
        const d = ((k - i + n + 1) % n) - 1;   // -1 above, 0 current, 1 below, else hidden
        li.style.setProperty('--d', Math.abs(d) <= 1 ? d : 2);
        li.classList.toggle('on', d === 0);
        li.classList.toggle('near', Math.abs(d) === 1);
      });
    };
    size(); show();
    addEventListener('resize', size);
    document.fonts && document.fonts.ready.then(size);
    if (reduce) return;
    setInterval(() => { i = (i + 1) % lis.length; show(); }, 1900);
  }

  /* ---------- Videos play only while visible ---------- */
  function initVideos() {
    const vids = $$('video[data-autoplay]');
    if (!vids.length) return;
    if (reduce) { vids.forEach(v => { v.controls = true; }); return; }
    const io = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target;
      if (e.isIntersecting) v.play().catch(() => { v.controls = true; });
      else v.pause();
    }), { threshold: 0.2 });
    vids.forEach(v => io.observe(v));
  }

  /* ---------- Lightbox ---------- */
  function initLightbox() {
    const dlg = $('#lightbox');
    if (!dlg || typeof dlg.showModal !== 'function') return;
    const img = $('img', dlg), cap = $('p', dlg);
    let opener;
    $$('[data-full]').forEach(b => b.addEventListener('click', () => {
      img.src = b.dataset.full; img.alt = $('img', b)?.alt || ''; cap.textContent = b.dataset.caption || '';
      opener = b; dlg.showModal();
    }));
    $('button', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => opener && opener.focus());
  }

  $$('[data-year]').forEach(e => { e.textContent = new Date().getFullYear(); });
  initHud(); initNav(); initFlow(); initStatement(); initFilter(); initRows();
  initBall(); initReveal(); initSlot(); initVideos(); initLightbox();
})();
