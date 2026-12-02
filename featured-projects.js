// Featured projects gallery (homepage section.work). Vanilla JS, no deps.
//
// 1. Reveals: the heading and end link get .is-in as they enter the
//    viewport; CSS (featured-projects.css) does the choreography.
// 2. Hover: hovering the media frame OR the Explore link marks the whole
//    project .is-hover, so the image zoom, badge and arrow move together.
// 3. Frame scale: each media frame grows to full size at the middle of
//    the viewport and eases smaller toward the edges (scroll-linked).
// 4. Cursor: a translucent maroon "View" tag replaces the pointer over images.
// 5. Media: any .fp-media with data-video gets a <video> created only when
//    it nears the viewport, and it plays only while visible. The <img> is
//    always kept as poster and fallback.
// Under prefers-reduced-motion, nothing animates and no video autoplays.
(function(){
  const section = document.querySelector('.work');
  if(!section) return;

  const projects = Array.from(section.querySelectorAll('.fp'));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasIO = 'IntersectionObserver' in window;

  // Focus point per frame, so a cover can be cropped to its subject.
  section.querySelectorAll('.fp-media[data-focus]').forEach((m) => {
    m.style.setProperty('--fp-focus', m.dataset.focus);
  });

  // ---------- Hover linking (pointer devices) ----------
  projects.forEach((p) => {
    const targets = p.querySelectorAll('.fp-media, .fp-link, .fp-title a');
    targets.forEach((t) => {
      t.addEventListener('mouseenter', () => p.classList.add('is-hover'));
      t.addEventListener('mouseleave', () => p.classList.remove('is-hover'));
      t.addEventListener('focus', () => p.classList.add('is-hover'));
      t.addEventListener('blur', () => p.classList.remove('is-hover'));
    });
  });

  // ---------- Lazy, visibility-gated video ----------
  function setupVideo(media){
    const src = media.dataset.video;
    if(!src || reduce || media.querySelector('video')) return null;
    const img = media.querySelector('img');
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;
    v.playsInline = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('aria-hidden', 'true');
    v.preload = 'metadata';
    v.disablePictureInPicture = true;
    if(img) v.poster = media.dataset.poster || img.currentSrc || img.src;
    v.src = src;
    v.addEventListener('playing', () => v.classList.add('is-playing'));
    (media.querySelector('.fp-media-inner') || media).appendChild(v);
    return v;
  }

  if(hasIO){
    // Create the element a little before it scrolls in...
    const nearIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if(!e.isIntersecting) return;
        setupVideo(e.target);
        nearIO.unobserve(e.target);
      });
    }, { rootMargin: '400px 0px' });
    // ...and only play it while it is actually on screen.
    const playIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const v = e.target.querySelector('video');
        if(!v) return;
        if(e.isIntersecting){
          const pr = v.play();
          if(pr && pr.catch) pr.catch(() => {});
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.15 });
    section.querySelectorAll('.fp-media[data-video]').forEach((m) => {
      nearIO.observe(m);
      playIO.observe(m);
    });
  }

  // ---------- "View" hover cursor over project images ----------
  // Fine pointers only. It trails the mouse slightly (eased each frame);
  // under reduced motion it simply sits on the pointer.
  const cursor = section.querySelector('.fp-cursor');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  if(cursor && finePointer.matches){
    section.classList.add('has-cursor');
    let tx = -200, ty = -200, cx = -200, cy = -200, follow = false;
    const place = () => {
      cursor.style.setProperty('--cx', cx.toFixed(1) + 'px');
      cursor.style.setProperty('--cy', cy.toFixed(1) + 'px');
    };
    const loop = () => {
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      place();
      if(follow || Math.abs(tx - cx) > 0.5 || Math.abs(ty - cy) > 0.5){
        requestAnimationFrame(loop);
      }
    };
    section.querySelectorAll('.fp-media').forEach((m) => {
      m.addEventListener('mouseenter', (e) => {
        tx = cx = e.clientX; ty = cy = e.clientY;   // appear right at the pointer
        place();
        cursor.classList.add('is-active');
        if(!reduce && !follow){ follow = true; requestAnimationFrame(loop); }
      });
      m.addEventListener('mousemove', (e) => {
        tx = e.clientX; ty = e.clientY;
        if(reduce){ cx = tx; cy = ty; place(); }
      });
      m.addEventListener('mouseleave', () => {
        cursor.classList.remove('is-active');
        follow = false;
      });
    });
    // Scrolling moves the frame under a still pointer; hide if it slips off
    window.addEventListener('scroll', () => {
      if(!cursor.classList.contains('is-active')) return;
      const el = document.elementFromPoint(tx, ty);
      if(!el || !el.closest('.fp-media')){
        cursor.classList.remove('is-active');
        follow = false;
      }
    }, { passive: true });
  }

  if(reduce || !hasIO) return;

  // ---------- Reveals ----------
  section.classList.add('is-ready');

  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if(!e.isIntersecting) return;
      const el = e.target;
      el.classList.add('is-in');
      revealIO.unobserve(el);
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });

  // Observe the heading's mask, not the word: the word starts translated
  // fully outside the mask, and a fully clipped element never counts as
  // intersecting, so it would never reveal.
  const titleText = section.querySelector('.work-title-text');
  const titleMask = section.querySelector('.work-title-mask');
  section.querySelectorAll('[data-reveal]').forEach((el) => {
    if(el !== titleText) revealIO.observe(el);
  });
  if(titleMask && titleText){
    const titleIO = new IntersectionObserver((entries) => {
      if(entries.some((e) => e.isIntersecting)){
        titleText.classList.add('is-in');
        titleIO.disconnect();
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    titleIO.observe(titleMask);
  }

  // ---------- Scroll-linked frame scale (the reference's "soft pop") ----------
  // Each frame's scale follows its distance from the middle of the
  // viewport: full size in a band around the centre, easing down to
  // MIN at the viewport edges. The value is eased toward its target every
  // frame, so fast scrolling still feels soft rather than jumpy.
  const medias = projects.map((p) => p.querySelector('.fp-media'));
  // Text beside each frame follows the same value (CSS reads --fp-p)
  function apply(i){
    const min = minScale();
    medias[i].style.setProperty('--fp-scale', current[i].toFixed(4));
    projects[i].style.setProperty('--fp-p', ((current[i] - min) / (1 - min)).toFixed(4));
  }
  const current = medias.map(() => 1);
  const PLATEAU = 0.1;    // |distance| still treated as "centred"
  const SMOOTH = 0.16;    // per-frame easing toward the target
  let running = false;

  function minScale(){
    const w = window.innerWidth;
    if(w >= 900) return 0.5;    // side-by-side: a pronounced pop, as in the reference
    if(w >= 720) return 0.68;   // stacked tablet
    return 0.78;                // phone: subtle, the frame is already full width
  }
  function smoothstep(t){ return t * t * (3 - 2 * t); }

  function targetFor(media, i){
    const r = media.getBoundingClientRect();
    // Centre-origin scaling leaves the centre in place; recover the
    // unscaled height from the current scale.
    const h = r.height / current[i];
    const vh = window.innerHeight;
    const d = ((r.top + r.height / 2) - vh / 2) / (vh / 2 + h / 2);
    const t = Math.max(0, Math.min(1, (Math.abs(d) - PLATEAU) / (1 - PLATEAU)));
    return 1 - (1 - minScale()) * smoothstep(t);
  }

  function frame(){
    let moving = false;
    medias.forEach((m, i) => {
      if(!m) return;
      const target = targetFor(m, i);
      const next = current[i] + (target - current[i]) * SMOOTH;
      const settled = Math.abs(target - next) < 0.0005;
      current[i] = settled ? target : next;
      if(!settled) moving = true;
      apply(i);
    });
    if(moving){ requestAnimationFrame(frame); } else { running = false; }
  }
  function kick(){
    if(!running){ running = true; requestAnimationFrame(frame); }
  }

  // Start at the right scale with no easing, so nothing animates on load
  medias.forEach((m, i) => {
    if(!m) return;
    for(let k = 0; k < 3; k++) current[i] = targetFor(m, i);
    apply(i);
  });
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick);
})();
