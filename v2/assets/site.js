/* Dhvani Patel — Portfolio v2
   Small, dependency-free behaviours. Each init is a no-op when its markup is absent. */
(() => {
  const root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---------- Theme ---------- */
  function initTheme() {
    const btn = $('.theme-toggle');
    if (!btn) return;
    const isDark = () =>
      root.dataset.theme ? root.dataset.theme === 'dark'
                         : matchMedia('(prefers-color-scheme: dark)').matches;
    const sync = () => btn.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode');
    sync();
    btn.addEventListener('click', () => {
      root.dataset.theme = isDark() ? 'light' : 'dark';
      try { localStorage.setItem('dp-theme', root.dataset.theme); } catch (e) {}
      sync();
    });
  }

  /* ---------- Header ---------- */
  function initHeader() {
    const header = $('.site-header');
    if (!header) return;
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const toggle = $('.menu-toggle');
    const menu = $('#mobile-menu');
    if (toggle && menu) {
      const set = (open) => {
        menu.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
      };
      toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
      $$('a', menu).forEach(a => a.addEventListener('click', () => set(false)));
      document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    }

    // Highlight the nav link for the section in view (home page only)
    const links = $$('.nav__links a[href^="#"]');
    const targets = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
    if (!targets.length) return;
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        links.forEach(a => {
          if (a.getAttribute('href') === '#' + en.target.id) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    targets.forEach(t => io.observe(t));
  }

  /* ---------- Scroll reveals ---------- */
  function initReveals() {
    const els = $$('.reveal, .split, .fade-up');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach(el => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    els.forEach(el => io.observe(el));
  }

  /* ---------- Hero word split ---------- */
  function initSplit() {
    $$('.split').forEach(el => {
      let i = 0;
      const walk = node => {
        [...node.childNodes].forEach(child => {
          if (child.nodeType === 3) {
            const frag = document.createDocumentFragment();
            child.textContent.split(/(\s+)/).forEach(part => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              const s = document.createElement('span');
              s.className = 'w';
              s.style.setProperty('--i', i++);
              s.textContent = part;
              frag.appendChild(s);
            });
            child.replaceWith(frag);
          } else if (child.nodeType === 1 && !child.classList.contains('w')) {
            walk(child);
          }
        });
      };
      walk(el);
    });
  }

  /* ---------- Cursor-reactive hero shape ---------- */
  function initHeroShape() {
    const shape = $('.hero__shape');
    const hero = $('.hero');
    if (!shape || !hero || reduceMotion || !finePointer) return;
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      shape.style.setProperty('--mx', (x * 60).toFixed(1) + 'px');
      shape.style.setProperty('--my', (y * 60).toFixed(1) + 'px');
    });
    hero.addEventListener('pointerleave', () => {
      shape.style.setProperty('--mx', '0px');
      shape.style.setProperty('--my', '0px');
    });
  }

  /* ---------- Custom cursor on project cards ---------- */
  function initCardCursor() {
    const cards = $$('[data-cursor]');
    if (!cards.length || !finePointer || reduceMotion) return;
    document.body.classList.add('has-cursor');
    const dot = document.createElement('div');
    dot.className = 'cursor';
    dot.setAttribute('aria-hidden', 'true');
    document.body.appendChild(dot);
    const move = e => {
      dot.style.setProperty('--cx', e.clientX + 'px');
      dot.style.setProperty('--cy', e.clientY + 'px');
    };
    window.addEventListener('pointermove', move, { passive: true });
    cards.forEach(card => {
      card.addEventListener('pointerenter', e => { move(e); dot.textContent = card.dataset.cursor; dot.classList.add('is-on'); });
      card.addEventListener('pointerleave', () => dot.classList.remove('is-on'));
    });
  }

  /* ---------- Process accordion ---------- */
  function initSteps() {
    const steps = $$('.step');
    if (!steps.length) return;
    const open = target => {
      steps.forEach(step => {
        const on = step === target;
        step.classList.toggle('is-open', on);
        $('.step__btn', step).setAttribute('aria-expanded', String(on));
        $('.step__panel', step).hidden = !on;
      });
    };
    steps.forEach(step => {
      $('.step__btn', step).addEventListener('click', () => open(step));
    });
  }

  /* ---------- Copy email ---------- */
  function initCopy() {
    const btn = $('[data-copy]');
    const status = $('.copy-status');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        if (status) status.textContent = 'Email copied — talk soon!';
      } catch (e) {
        if (status) status.textContent = btn.dataset.copy;
      }
      setTimeout(() => { if (status) status.textContent = ''; }, 3200);
    });
  }

  /* ---------- Page transitions ---------- */
  function initTransitions() {
    if (reduceMotion) return;
    const veil = document.createElement('div');
    veil.className = 'page-veil';
    veil.setAttribute('aria-hidden', 'true');
    document.body.appendChild(veil);

    // Enter: veil starts covering, then wipes up.
    if (sessionStorage.getItem('dp-transition') === '1') {
      document.body.classList.add('is-entering');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        document.body.classList.remove('is-entering');
        document.body.classList.add('is-entered');
      }));
      sessionStorage.removeItem('dp-transition');
    }

    document.addEventListener('click', e => {
      const a = e.target.closest('a[data-transition]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      document.body.classList.remove('is-entered');
      document.body.classList.add('is-leaving');
      try { sessionStorage.setItem('dp-transition', '1'); } catch (err) {}
      setTimeout(() => { window.location.href = a.href; }, 420);
    });

    // Restore state when returning via back/forward cache
    window.addEventListener('pageshow', e => {
      if (e.persisted) document.body.classList.remove('is-leaving', 'is-entering');
    });
  }

  /* ---------- Case study: sticky TOC + progress ---------- */
  function initToc() {
    const toc = $('.toc');
    const article = $('.cs-content');
    if (!article) return;
    const links = toc ? $$('a', toc) : [];
    const sections = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
    const pct = $('.toc__pct');
    const bar = $('.read-progress');

    const update = () => {
      const r = article.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.5;
      const p = Math.min(100, Math.max(0, (-r.top + window.innerHeight * 0.25) / total * 100));
      root.style.setProperty('--progress', p.toFixed(1) + '%');
      if (pct) pct.textContent = Math.round(p) + '% read';
      if (bar) bar.style.width = p.toFixed(1) + '%';

      let current = sections[0];
      sections.forEach(s => { if (s.getBoundingClientRect().top < window.innerHeight * 0.35) current = s; });
      links.forEach(a => {
        if (current && a.getAttribute('href') === '#' + current.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
  }

  /* ---------- Expandable insight cards ---------- */
  function initInsights() {
    $$('.insight').forEach(card => {
      const btn = $('.insight__btn', card);
      btn.addEventListener('click', () => {
        const open = !card.classList.contains('is-open');
        card.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', String(open));
      });
    });
  }

  /* ---------- Before / after slider ---------- */
  function initCompare() {
    $$('.ba').forEach(ba => {
      const input = $('input[type=range]', ba);
      const set = v => ba.style.setProperty('--pos', v + '%');
      set(input.value);
      input.addEventListener('input', () => set(input.value));
    });
  }

  /* ---------- Tabs (ARIA pattern, roving focus) ---------- */
  function initTabs() {
    $$('.tabs').forEach(wrap => {
      const tabs = $$('[role=tab]', wrap);
      const select = (tab, focus) => {
        tabs.forEach(t => {
          const on = t === tab;
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
          $('#' + t.getAttribute('aria-controls')).hidden = !on;
        });
        if (focus) tab.focus();
      };
      tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => select(tab));
        tab.addEventListener('keydown', e => {
          let n = null;
          if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
          if (e.key === 'ArrowLeft')  n = (i - 1 + tabs.length) % tabs.length;
          if (e.key === 'Home') n = 0;
          if (e.key === 'End')  n = tabs.length - 1;
          if (n !== null) { e.preventDefault(); select(tabs[n], true); }
        });
      });
    });
  }

  /* ---------- Lightbox ---------- */
  function initLightbox() {
    const dlg = $('#lightbox');
    if (!dlg || typeof dlg.showModal !== 'function') return;
    const img = $('img', dlg);
    const cap = $('.lightbox__cap', dlg);
    let opener = null;
    $$('[data-lightbox]').forEach(btn => {
      btn.addEventListener('click', () => {
        const src = $('img', btn);
        img.src = btn.dataset.lightbox;
        img.alt = src ? src.alt : '';
        cap.textContent = btn.dataset.caption || '';
        opener = btn;
        dlg.showModal();
      });
    });
    const close = () => dlg.close();
    $('.lightbox__close', dlg).addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('close', () => opener && opener.focus());
  }

  /* ---------- Inline videos: play only while visible ---------- */
  function initVideos() {
    const vids = $$('video[data-autoplay]');
    if (!vids.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      vids.forEach(v => { v.controls = true; v.preload = 'metadata'; });
      return;
    }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        const v = en.target;
        if (en.isIntersecting) v.play().catch(() => { v.controls = true; });
        else v.pause();
      });
    }, { threshold: 0.25 });
    vids.forEach(v => io.observe(v));
  }

  /* ---------- Misc ---------- */
  function initYear() {
    $$('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
  }

  initSplit();
  initTheme();
  initHeader();
  initReveals();
  initHeroShape();
  initCardCursor();
  initSteps();
  initCopy();
  initTransitions();
  initToc();
  initInsights();
  initCompare();
  initTabs();
  initLightbox();
  initVideos();
  initYear();
})();
