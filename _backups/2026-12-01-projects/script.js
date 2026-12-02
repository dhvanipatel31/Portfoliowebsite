// Dhvani Patel portfolio - Phase 2 reference build

// As the visitor starts scrolling, the hero video + subtitle fade
// out together (one wrapper, one opacity) - a soft dissolve into the film
// strip below, not a hard cut. Continuous function of scroll position.
function initHeroFade(){
  const content = document.querySelector('.hero-content');
  if(!content) return;
  const FADE_END = 350; // px of scroll for a full fade - kept short/subtle

  function clamp01(v){ return Math.max(0, Math.min(1, v)); }

  let ticking = false;
  function update(){
    const p = clamp01(window.scrollY / FADE_END);
    content.style.opacity = 1 - p;
    ticking = false;
  }
  function onScroll(){
    if(!ticking){ ticking = true; requestAnimationFrame(update); }
  }
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
}

// Projects: a continuous rolling deck, not a scatter-to-grid animation.
// Motion idea only - six cards are imagined seated around one invisible
// cylinder; a single scroll-driven value W ("wheel position") advances
// through the deck, and every card's transform is a smooth function of
// its distance from the front seat (r = cardIndex − W). At r=0 a card is
// FRONT (largest, flat, on top); as W keeps advancing that same card's r
// goes negative - it keeps rotating/rising/shrinking away - while the
// next card's r approaches 0 and it becomes FRONT in its place. Because
// every card reads from the same continuous W, the whole deck reads as
// one connected roll, not N independent animations. Once the roll has
// cycled through all six cards, the tail of the scroll range blends the
// roll transform into the existing final grid layout.
function initProjectStage(){
  const stage = document.getElementById('project-stage');
  if(!stage) return;
  const cardsWrap = stage.querySelector('.stage-cards');
  const cards = Array.from(stage.querySelectorAll('.stage-card'));
  const header = stage.querySelector('.stage-header');
  const word = stage.querySelector('.stage-word');
  const allProjects = stage.querySelector('.stage-all-projects');
  if(!cards.length) return;

  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    stage.classList.add('no-motion');
    return;
  }

  const N = cards.length;
  const ROLL_END = 0.72; // fraction of total scroll spent rolling; the rest resolves into the grid

  function clamp01(v){ return Math.max(0, Math.min(1, v)); }
  function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
  function easeInOutCubic(t){ return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }
  function lerp(a, b, t){ return a + (b - a) * t; }

  // Given a card's signed distance from the front seat, return its roll
  // pose as {xPct, yPct, rot, scale, z, opacity} - all continuous, smooth
  // functions of r, so the deck never jumps between discrete states.
  function poseAt(r){
    const rc = clamp(r, -3, 3);
    return {
      xPct: Math.sin(rc * 0.9) * 6,
      yPct: rc * 18,
      rot: rc * -24,
      scale: clamp(1.15 - Math.abs(rc) * 0.22, 0.5, 1.15),
      z: Math.round(100 - Math.abs(rc) * 12),
      opacity: clamp(1 - Math.max(0, Math.abs(rc) - 1.4) * 0.5, 0.2, 1),
    };
  }

  function responsiveConfig(){
    const w = window.innerWidth;
    if(w <= 809) return { mul: 0.6, columns: 2, gap: 12 };
    if(w <= 1199) return { mul: 0.8, columns: 2, gap: 16 };
    return { mul: 1, columns: 3, gap: 22 };
  }

  let cfg = responsiveConfig();
  let stageW = 0, stageH = 0;
  let finals = []; // grid slot per card, in px offset from stage center

  function layout(){
    cfg = responsiveConfig();
    const stageRect = cardsWrap.getBoundingClientRect();
    stageW = stageRect.width;
    stageH = stageRect.height;

    const cardRect = cards[0].getBoundingClientRect();
    const cardW = cardRect.width;
    const cardH = cardRect.height;
    const cols = cfg.columns;
    const rows = Math.ceil(N / cols);
    const gap = cfg.gap;
    const gridW = cols * cardW + (cols - 1) * gap;
    const gridH = rows * cardH + (rows - 1) * gap;
    const startX = -gridW / 2 + cardW / 2;
    const startY = -gridH / 2 + cardH / 2;

    finals = cards.map((_, i) => ({
      x: startX + (i % cols) * (cardW + gap),
      y: startY + Math.floor(i / cols) * (cardH + gap),
    }));
  }

  function update(){
    const stageRect = stage.getBoundingClientRect();
    const stageDocTop = stageRect.top + window.scrollY;
    const range = stage.offsetHeight - window.innerHeight;
    const overall = range > 0
      ? clamp01((window.scrollY - stageDocTop) / range)
      : (window.scrollY > stageDocTop ? 1 : 0);

    // Both the "Projects / Scroll to explore" header and the giant
    // "PROJECTS" watermark behind the cards (see .stage-word) used to have
    // no scroll-driven fade of their own (or, for the watermark, only a
    // fade added after the fact) - they just sat there, fully visible, for
    // the entire ~460vh scroll through the roll and grid-resolve phases.
    // Both are only meant to be read at rest, before scrolling starts, so
    // both fade out together over the same brief window.
    const introOpacity = 1 - clamp01(overall / 0.05);
    if(header) header.style.opacity = String(introOpacity);
    if(word) word.style.opacity = String(0.06 * introOpacity);

    // W advances 0 → N-1 across the roll phase, then holds - the deck
    // doesn't keep spinning once it's handed off to the resolve phase.
    const rollP = clamp01(overall / ROLL_END);
    const W = easeInOutCubic(rollP) * (N - 1);

    // How far into the resolve phase (0 = still rolling, 1 = grid).
    const g = overall <= ROLL_END ? 0 : easeInOutCubic((overall - ROLL_END) / (1 - ROLL_END));

    // "All Projects" lives inside the pinned stage and only appears once
    // the grid has mostly locked into place - fades in over the back
    // third of the resolve phase, right alongside the settled cards.
    if(allProjects){
      const apOpacity = clamp01((g - 0.65) / 0.35);
      allProjects.style.opacity = String(apOpacity);
      allProjects.style.pointerEvents = apOpacity > 0.05 ? 'auto' : 'none';
    }

    cards.forEach((card, i) => {
      const r = i - W;
      const pose = poseAt(r);

      const rollX = (pose.xPct / 100) * stageW * cfg.mul;
      const rollY = (pose.yPct / 100) * stageH * cfg.mul;
      const rollRot = pose.rot * cfg.mul;
      const rollScale = 1 + (pose.scale - 1) * cfg.mul;

      const final = finals[i] || { x: 0, y: 0 };
      const x = lerp(rollX, final.x, g);
      const y = lerp(rollY, final.y, g);
      const rot = lerp(rollRot, 0, g);
      const scale = lerp(rollScale, 1, g);
      const opacity = lerp(pose.opacity, 1, g);

      card.style.zIndex = g < 0.5 ? pose.z : (i + 10);
      card.style.opacity = String(opacity);
      card.style.transform =
        `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${rot}deg) scale(${scale})`;
    });
  }

  let ticking = false;
  function onScroll(){
    if(!ticking){ ticking = true; requestAnimationFrame(() => { update(); ticking = false; }); }
  }

  let resizeTimer;
  function onResize(){
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { layout(); update(); }, 150);
  }

  layout();
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);
}

// About/flip: the whole card toggles on click (or Enter/Space, since it's
// a div acting as a button), not just a small link - matches "click on
// the card to flip it". Before flipping, the hover tilt (see initFlipTilt)
// is reset to neutral so the flip always starts from a squared-on, resting
// pose, and the looping character video is paused/resumed since she isn't
// visible while the back face is showing.
function initFlipCard(){
  const card = document.querySelector('.flip-card');
  const tilt = document.querySelector('.flip-tilt');
  const video = document.querySelector('.flip-character-video');
  const front = card ? card.querySelector('.flip-front') : null;
  if(!card) return;

  // Belt-and-suspenders against backface-visibility: video elements are
  // commonly promoted to their own GPU compositor layer, and that layer
  // doesn't reliably respect an ancestor's backface-visibility during an
  // animated 3D transform in every browser - the front face (video + CTA)
  // can flash or bleed through on top of the back face once flipped, even
  // though backface-visibility: hidden is set correctly. Explicitly hiding
  // the front face with `visibility`, timed to the .flip-card transform
  // transition (900ms, see .flip-card in styles.css), closes that gap
  // without touching the flip's own rotation visuals: hiding is deferred
  // until the rotation finishes (so the front still visibly rotates away),
  // while un-hiding happens immediately (so the front is there to rotate
  // back into view).
  let visibilityTimer = null;
  function syncFrontVisibility(flipped){
    clearTimeout(visibilityTimer);
    if(!front) return;
    if(flipped){
      visibilityTimer = setTimeout(() => { front.style.visibility = 'hidden'; }, 900);
    } else {
      front.style.visibility = '';
    }
  }

  function toggle(){
    if(tilt){
      tilt.classList.remove('is-hovering');
      tilt.style.transition = 'transform 0.5s cubic-bezier(.22,1,.36,1)';
      tilt.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
    const flipped = card.classList.toggle('is-flipped');
    card.setAttribute('aria-expanded', String(flipped));
    syncFrontVisibility(flipped);
    if(video){
      if(flipped){
        video.pause();
      } else {
        video.currentTime = 0;
        video.play();
      }
    }
  }
  card.addEventListener('click', toggle);
  card.addEventListener('keydown', (e) => {
    if(e.key === 'Enter' || e.key === ' '){
      e.preventDefault();
      toggle();
    }
  });
}

// Flip card hover tilt: a separate layer (.flip-tilt) wrapping .flip-card
// leans subtly toward the cursor, like a physical card being tipped to
// catch the light - independent of the click-driven 180° flip on the card
// itself (see initFlipCard). Mouse-only: skipped on touch/coarse-pointer
// devices (no hover state to track) and under prefers-reduced-motion.
function initFlipTilt(){
  const tilt = document.querySelector('.flip-tilt');
  const card = tilt ? tilt.querySelector('.flip-card') : null;
  if(!tilt) return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if(!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const MAX_TILT = 8; // degrees - subtle, not a gimmick
  const INSTANT = 'none';
  const EASED = 'transform 0.5s cubic-bezier(.22,1,.36,1)';

  function onEnter(){
    // Tilting .flip-tilt (rotateX/Y) while .flip-card underneath already
    // carries its own rotateY(180deg) combines into a single accumulated
    // 3D matrix - and at least in some browsers that combination breaks
    // backface-visibility, letting the front face show through (mirrored)
    // on top of the back face while the mouse moves. The tilt was only
    // ever meant for the resting front-facing card, so it's skipped
    // entirely once flipped rather than trying to fix that interaction.
    if(card && card.classList.contains('is-flipped')) return;
    tilt.classList.add('is-hovering');
    tilt.style.transition = INSTANT;
  }
  function onMove(e){
    if(card && card.classList.contains('is-flipped')) return;
    const rect = tilt.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;  // 0 (left) .. 1 (right)
    const py = (e.clientY - rect.top) / rect.height;   // 0 (top) .. 1 (bottom)
    const rotateX = (0.5 - py) * (MAX_TILT * 2); // cursor above -> tilts up
    const rotateY = (px - 0.5) * (MAX_TILT * 2); // cursor right -> tilts right
    tilt.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
  }
  function onLeave(){
    tilt.classList.remove('is-hovering');
    tilt.style.transition = EASED;
    tilt.style.transform = 'rotateX(0deg) rotateY(0deg)';
  }

  tilt.addEventListener('mouseenter', onEnter);
  tilt.addEventListener('mousemove', onMove);
  tilt.addEventListener('mouseleave', onLeave);
}

// Flip-card character video: about-character-02.mp4 loops on its own via
// the `loop` attribute. This just pauses it off-screen (via
// IntersectionObserver) and under prefers-reduced-motion, since a looping
// background video costs the same whether or not it's visible.
function initCharacterVideo(){
  const scene = document.querySelector('.flip-scene');
  const video = document.querySelector('.flip-character-video');
  if(!scene || !video) return;

  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    video.pause();
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if(entry.isIntersecting) video.play(); else video.pause();
    });
  }, { threshold: 0.15 });
  observer.observe(scene);
}

// Contact form: only present on contact.html, and only wired up if the
// EmailJS SDK (loaded there, not here - no other page sends mail) is on the
// page. Two separate sends per submission rather than one linked-template
// send, so this doesn't depend on the "Linked Template" setting being
// configured correctly in the EmailJS dashboard: one call notifies Dhvani,
// the other auto-replies to the visitor, both from the same field values.
function initContactForm(){
  const form = document.querySelector('.contact-form');
  if(!form || typeof emailjs === 'undefined') return;

  const submitBtn = form.querySelector('.contact-submit');
  const status = form.querySelector('.form-status');
  const nameInput = form.querySelector('#name');
  const emailInput = form.querySelector('#email');
  const typeInput = form.querySelector('#type');
  const briefInput = form.querySelector('#brief');
  const submitLabel = submitBtn.textContent;

  const SERVICE_ID = 'service_nv45ypg';
  const NOTIFY_TEMPLATE_ID = 'template_glf5vp8';
  const AUTOREPLY_TEMPLATE_ID = 'template_tqib8kv';

  function setStatus(message, isError){
    status.textContent = message;
    status.classList.toggle('is-error', !!isError);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if(submitBtn.disabled) return; // guards against double-clicks/double-submits mid-send

    // Field names on the existing inputs are id="name"/"email"/"type"/"brief"
    // (no name= attributes) - mapped here to the EmailJS templates' exact
    // {{name}}/{{email}}/{{project_type}}/{{message}} variables rather than
    // renaming the HTML to match.
    const emailValue = emailInput.value.trim();
    const params = {
      name: nameInput.value.trim(),
      email: emailValue,
      project_type: typeInput.value,
      message: briefInput.value.trim(),
      reply_to: emailValue, // so "Reply-To" on the notification template can reference {{reply_to}}
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';
    setStatus('', false);

    Promise.all([
      emailjs.send(SERVICE_ID, NOTIFY_TEMPLATE_ID, params),
      emailjs.send(SERVICE_ID, AUTOREPLY_TEMPLATE_ID, params)
    ]).then(() => {
      submitBtn.textContent = 'Sent ✓';
      setStatus("Thanks! I've got your message and will get back to you soon.", false);
      form.reset();
    }).catch((err) => {
      console.error('Contact form send failed:', err);
      submitBtn.disabled = false;
      submitBtn.textContent = submitLabel;
      setStatus("Something went wrong sending that. Mind trying again?", true);
    });
  });
}

// Approach intro: scroll-scrubbed. The section becomes a tall track (see
// .approach.is-scrub in styles.css) with the composition pinned, and every
// piece is driven from one progress value, so scrolling back up reverses it.
// Order: "I like asking" pops in large, centred where WHY? will sit, then
// shrinks and travels to its small resting place on the left -> WHY? pops
// (0.5 -> slight overshoot -> 1) -> "before deciding" pops word by word,
// then HOW. -> the closing line pops word by word.
// Reduced motion: left as the static layout.
function initWhyIntro(){
  const section = document.querySelector('.approach');
  const intro = section && section.querySelector('.why-intro');
  if(!intro) return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const lead = intro.querySelector('.wi-lead-text');
  const why = intro.querySelector('.wi-why');
  const midWords = [...intro.querySelectorAll('.wi-mid .wi-word')];
  const how = intro.querySelector('.wi-how');
  const closeWords = [...intro.querySelectorAll('.wi-close .wi-word')];
  if(!lead || !why || !how || !midWords.length || !closeWords.length) return;

  section.classList.add('is-scrub');

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const seg = (p, a, b) => clamp01((p - a) / (b - a));
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  // Back-out: rises ~10% past 1 once, then settles. Used for every "pop".
  const backOut = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const pop = (el, t, from) => {
    el.style.opacity = clamp01(t * 4).toFixed(3);
    el.style.transform = `scale(${(from + (1 - from) * backOut(t)).toFixed(4)})`;
  };

  // Where the lead starts: centred on WHY?'s spot, scaled up (capped so it
  // never runs wider than the composition).
  let dx = 0, dy = 0, big = 1;
  const measure = () => {
    lead.style.transform = 'none';
    why.style.transform = 'none';
    const l = lead.getBoundingClientRect();
    const w = why.getBoundingClientRect();
    const box = intro.getBoundingClientRect();
    dx = (w.left + w.width / 2) - (l.left + l.width / 2);
    dy = (w.top + w.height / 2) - (l.top + l.height / 2);
    const fontRatio = parseFloat(getComputedStyle(why).fontSize) / parseFloat(getComputedStyle(lead).fontSize);
    big = Math.max(1, Math.min(fontRatio * 0.51, (box.width * 0.76) / l.width));
  };

  let ticking = false;
  const render = () => {
    ticking = false;
    const rect = section.getBoundingClientRect();
    const track = section.offsetHeight - window.innerHeight;
    // Unclamped so the first pop can begin while the section is still
    // scrolling into view, before it pins.
    const p = track > 0 ? -rect.top / track : 1;

    // 1. Lead: pops in large at WHY?'s spot, holds, then shrinks to the left.
    const appear = seg(p, -0.14, 0.03);
    const settle = easeInOut(seg(p, 0.09, 0.28));
    const popScale = backOut(appear);
    const scale = (big * popScale) * (1 - settle) + 1 * settle;
    lead.style.opacity = clamp01(appear * 4).toFixed(3);
    lead.style.transform =
      `translate(${(dx * (1 - settle)).toFixed(1)}px, ${(dy * (1 - settle)).toFixed(1)}px) scale(${scale.toFixed(4)})`;

    // 2. WHY? pop.
    const w = seg(p, 0.29, 0.44);
    why.style.opacity = seg(p, 0.29, 0.33).toFixed(3);
    why.style.transform = `scale(${(0.5 + 0.5 * backOut(w)).toFixed(4)})`;

    // 3. "before" / "deciding", then HOW.
    midWords.forEach((el, i) => pop(el, seg(p, 0.45 + i * 0.05, 0.53 + i * 0.05), 0));
    pop(how, seg(p, 0.55, 0.65), 0);

    // 4. Closing line, one word at a time.
    const start = 0.66, end = 0.93, span = 0.08;
    const step = (end - start - span) / Math.max(1, closeWords.length - 1);
    closeWords.forEach((el, i) => pop(el, seg(p, start + i * step, start + i * step + span), 0));
  };
  const request = () => { if(!ticking){ ticking = true; requestAnimationFrame(render); } };

  measure();
  render();
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', () => { measure(); request(); });
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); request(); });
}

document.addEventListener('DOMContentLoaded', () => {
  initWhyIntro();
  initHeroFade();
  initProjectStage();
  initFlipCard();
  initFlipTilt();
  initCharacterVideo();
  initContactForm();
});
