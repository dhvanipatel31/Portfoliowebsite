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

// About/flip: the whole card toggles on click (or Enter/Space, since it's
// a div acting as a button), not just a small link - matches "click on
// the card to flip it". Before flipping, the hover tilt (see initFlipTilt)
// is reset to neutral so the flip always starts from a squared-on, resting
// pose, and the character's pose cycle is told to pause/resume (via a
// flipcard:toggle event) since she isn't visible on the back face.
function initFlipCard(){
  const card = document.querySelector('.flip-card');
  const tilt = document.querySelector('.flip-tilt');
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
    document.dispatchEvent(new CustomEvent('flipcard:toggle', { detail: { flipped } }));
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

// About-card pixel character: four stacked poses (laptop, coffee, reading,
// walking) cross-fade every ~3.5s. Hovering her (or tapping on touch)
// jumps to the next pose with a small hop and restarts the timer, so she
// responds to the visitor instead of just looping. Her clicks are kept
// from bubbling up so tapping her doesn't also flip the card; tapping
// anywhere else on the card still does. The cycle pauses off-screen,
// while the card is flipped, and entirely under prefers-reduced-motion
// (hover/tap still switch poses there, as a plain fade).
function initCharacterPoses(){
  const stack = document.querySelector('.flip-character-poses');
  const scene = document.querySelector('.flip-scene');
  if(!stack || !scene) return;
  const poses = Array.from(stack.querySelectorAll('.flip-pose'));
  if(poses.length < 2) return;

  const INTERVAL = 3500;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let index = Math.max(0, poses.findIndex((p) => p.classList.contains('is-active')));
  let timer = null;
  let inView = false;
  let flipped = false;
  let hovering = false;
  let hopTimer = null;

  function show(next, hop){
    poses[index].classList.remove('is-active');
    index = (next + poses.length) % poses.length;
    poses[index].classList.add('is-active');
    if(hop && !reduceMotion){
      stack.classList.remove('is-hopping');
      void stack.offsetWidth; // restart the hop animation
      stack.classList.add('is-hopping');
      clearTimeout(hopTimer);
      hopTimer = setTimeout(() => stack.classList.remove('is-hopping'), 520);
    }
  }
  function stop(){ clearInterval(timer); timer = null; }
  function start(){
    stop();
    if(reduceMotion || !inView || flipped || hovering) return;
    timer = setInterval(() => show(index + 1, false), INTERVAL);
  }

  if(canHover){
    stack.addEventListener('mouseenter', () => { hovering = true; stop(); show(index + 1, true); });
    stack.addEventListener('mouseleave', () => { hovering = false; start(); });
  }
  stack.addEventListener('click', (e) => {
    e.stopPropagation();
    show(index + 1, true);
    start();
  });

  document.addEventListener('flipcard:toggle', (e) => {
    flipped = e.detail.flipped;
    if(flipped) stop(); else start();
  });

  new IntersectionObserver((entries) => {
    entries.forEach((entry) => { inView = entry.isIntersecting; if(inView) start(); else stop(); });
  }, { threshold: 0.15 }).observe(scene);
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
// Order: "I like asking" writes on large, centred where WHY? will sit, then
// shrinks and travels to its small resting place on the left -> WHY? pops
// (0.5 -> slight overshoot -> 1) -> "before deciding" pops word by word,
// then HOW. -> the closing line writes on letter by letter.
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

  // "I like asking" and the closing line are "written" letter by letter, so
  // split them into character spans (closing words stay intact for
  // wrapping). Opacity only: no scaling, so nothing blurs while it reveals.
  const splitChars = (el) => {
    const out = [];
    const text = el.textContent;
    el.textContent = '';
    for(const ch of text){
      const span = document.createElement('span');
      span.className = 'wi-char';
      span.textContent = ch;
      el.appendChild(span);
      out.push(span);
    }
    return out;
  };
  const writeOn = (chars, t) => {
    const k = t * (chars.length + 2);
    chars.forEach((el, i) => { el.style.opacity = clamp01((k - i) / 2).toFixed(3); });
  };
  const leadChars = splitChars(lead);
  const closeChars = closeWords.flatMap(splitChars);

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

    // 1. Lead: writes on large at WHY?'s spot, holds, then shrinks to the left.
    writeOn(leadChars, seg(p, -0.16, 0.05));
    const settle = easeInOut(seg(p, 0.09, 0.28));
    const scale = big * (1 - settle) + 1 * settle;
    lead.style.transform =
      `translate(${(dx * (1 - settle)).toFixed(1)}px, ${(dy * (1 - settle)).toFixed(1)}px) scale(${scale.toFixed(4)})`;

    // 2. WHY? pop.
    const w = seg(p, 0.29, 0.44);
    why.style.opacity = seg(p, 0.29, 0.33).toFixed(3);
    why.style.transform = `scale(${(0.5 + 0.5 * backOut(w)).toFixed(4)})`;

    // 3. "before" / "deciding", then HOW.
    midWords.forEach((el, i) => pop(el, seg(p, 0.45 + i * 0.05, 0.53 + i * 0.05), 0));
    pop(how, seg(p, 0.55, 0.65), 0);

    // 4. Closing line writes itself on, left to right, one letter at a time.
    writeOn(closeChars, seg(p, 0.66, 0.92));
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
  initFlipCard();
  initFlipTilt();
  initCharacterPoses();
  initContactForm();
});
