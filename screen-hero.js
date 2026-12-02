// Homepage landing, part 2: inside the screen (see screen-hero.css).
//
// My pixel character builds the hero live with Figma-style tools (pen ->
// logo, frame + text -> menu, text -> name and line), then stays on as a
// calm little resident: she thinks, reacts to the visitor, and re-aligns
// the letters of my name after they get knocked over.
//
// Starts on desk-intro.js's 'deskintro:revealed' event (first visit), or
// straight to the finished state when html.intro-done is set (repeat visit
// in this tab, reduced motion) or on 'deskintro:skip'.
// The bottom-right "replay build" button wipes the hero and runs the build again.
// QA: window.screenHero.build() / .replay() / .finish() / .say('text') / .goHome() / .state().
(function(){
  const hero = document.querySelector('.screen-hero');
  if(!hero) return;
  const html    = document.documentElement;
  const content = hero.querySelector('.sh-content');
  const nameEl  = hero.querySelector('.sh-name');
  const lineEl  = hero.querySelector('.sh-line');
  const ui      = hero.querySelector('.sh-ui');
  const nav     = document.querySelector('.site-nav');
  const logo    = nav && nav.querySelector('.site-nav__logo');
  const logoSvg = logo && logo.querySelector('svg');
  const logoPath = logoSvg && logoSvg.querySelector('path');
  const links   = nav && nav.querySelector('.site-nav__links');
  const linkEls = links ? Array.prototype.slice.call(links.querySelectorAll('a')) : [];
  const toggle  = nav && nav.querySelector('.site-nav__toggle');
  const replayBtn = hero.querySelector('.sh-replay');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phoneMQ = window.matchMedia('(max-width: 809px)');
  const isPhone = () => phoneMQ.matches;

  // =====================================================================
  // EASY TWEAKS
  // =====================================================================

  // Everything she says, in one place.
  const LINES = {
    logoDone: 'logo: drawn',
    menuDone: 'menu, sorted',
    tada: 'ta-da!',
    thoughts: [
      'hmm… is the kerning off?',
      'more coffee or more pixels?',
      'what if the logo was pink…',
      'should this be 2px bigger?',
      'thinking about auto layout',
      'is it lunch yet?'
    ],
    sleepy: '…zzz',
    nearby: 'oh, hi there!',
    onName: "that's me!",
    onNav: 'the projects are the good part',
    clicked: [
      'hi! I built all this',
      "I'm not a bug, I'm a feature",
      'need an iced latte refill',
      'go on, knock a letter',
      'still picking the colours'
    ],
    groan: ['hold on…', 'ugh. hold on.', 'again?'],
    aligned: 'aligned. obviously.',
    interrupted: 'hey! I was fixing that',
    // sitting on the D
    sitThoughts: [
      'mm, iced latte…',
      'best seat in the house',
      'this D is very comfy',
      'one more sip, then work'
    ],
    // being dragged around
    dragged: 'whoa, put me down!',
    oof: ['oof', 'oof.', 'ow. ok.'],
    tumble: 'hey!!',
    backHome: 'back to my spot'
  };

  // Timings in ms unless noted. Phones play the build at PHONE_SPEED of these.
  const TIMING = {
    walkSpeed: 420,        // px per second
    walkMax: 1100,         // longest single walk (long walks speed up)
    logoDraw: 1500,
    selectionHold: 850,
    frameDrag: 800,
    frameRound: 320,
    linkChar: 45,          // per typed character in the menu
    linkGap: 130,
    nameChar: 90,          // per letter of the name
    lineChar: 20,          // per character of the line below
    say: 1500,             // default speech bubble time
    thinkEvery: 5000,      // quiet time between thoughts
    thinkFor: 3000,        // how long a thought shows
    sleepAfter: 20000,     // visitor idle time before "…zzz"
    reactCooldown: 4000,
    nearRadius: 150,       // px: "oh, hi there!" distance
    settleBeforeFix: 1000, // letters must be still this long before she fixes them
    // her seat on the D
    sitDelay: 2500,        // after "ta-da!", before she walks over and sits on the D
    hopDur: 420,           // hop up onto (or down from) a letter
    sipEvery: [3500, 7000],    // random gap between sips
    sipFor: 1000,              // one sip
    swingEvery: [7000, 13000], // random gap between leg swings
    swingSwaps: [3, 5],        // hold <-> swing alternations per swing
    swingStep: 260,            // ms per swing frame
    sitThoughtChance: 0.45,    // share of thoughts that are latte thoughts while sitting
    // being dragged
    dragThreshold: 6,      // px of movement before a press counts as a drag
    returnDelay: 5000      // quiet time after being moved before she goes back to the D
  };
  const PHONE_SPEED = 0.55;

  // The letter that is her home spot (she sits on top of it).
  const HOME_LETTER = 'D';

  // The sprite sheet (assets/hero/dhvani-sheet.png, 4 frames of 25 x 33,
  // made from dhvani-sprite.png + the dhvani-sit-*.png frames, which are
  // padded with 4 empty rows on top so every frame has the same box).
  // Display size is --sh-sprite-w/h in the CSS.
  const SPRITE = {
    src: 'assets/hero/dhvani-sheet.png',
    frameW: 25, frameH: 33, columns: 4,
    anims: {
      idle:  { frames: [0], fps: 1 },
      walk:  { frames: [0], fps: 8 },
      wave:  { frames: [0], fps: 6 },
      sit:   { frames: [1], fps: 1 },     // cup on her lap
      sip:   { frames: [2], fps: 1 },
      swing: { frames: [3, 1], fps: 4 },  // fps is set from TIMING.swingStep
      flail: { frames: [3], fps: 1 }      // tumbling off a letter
    },
    seatRows: 6,            // native rows from the top of her lap down to the frame bottom
    bounceWhileWalking: true,
    facesRight: true        // which way the art faces
  };
  SPRITE.anims.swing.fps = 1000 / TIMING.swingStep;

  // Letter physics (px, seconds).
  const PHYS = {
    gravity: 2600,
    bounce: 0.42,          // share of speed kept on hitting the floor
    floorFriction: 5,
    airDrag: 0.25,
    knockUp: [620, 900],
    knockSide: [120, 320],
    spin: [180, 540],      // deg per second
    floorFromBottom: 96,   // floor sits this far above the hero's bottom edge
    wall: 6
  };

  // =====================================================================

  const CANCEL = { cancelled: true };
  const now = () => performance.now();
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOutBack = t => { const c = 1.5; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  function el(tag, cls, parent){ const e = document.createElement(tag); if(cls) e.className = cls; if(parent) parent.appendChild(e); return e; }
  function pick(list, avoid){
    if(list.length < 2) return list[0];
    let v; do{ v = list[Math.floor(Math.random() * list.length)]; }while(v === avoid);
    return v;
  }
  function heroRect(){ return hero.getBoundingClientRect(); }
  function rel(node){
    const r = node.getBoundingClientRect(), h = heroRect();
    const x = r.left - h.left, y = r.top - h.top;
    return { x, y, w: r.width, h: r.height, right: x + r.width, bottom: y + r.height, cx: x + r.width / 2, cy: y + r.height / 2 };
  }
  function tween(dur, fn){
    return new Promise(resolve => {
      let t0 = 0;
      function f(ts){
        if(!t0) t0 = ts;
        const t = dur > 0 ? Math.min(1, (ts - t0) / dur) : 1;
        fn(t);
        if(t < 1) requestAnimationFrame(f); else resolve();
      }
      requestAnimationFrame(f);
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- icons ----------
  const OUTLINE = 'stroke="#fff" stroke-width="1.3" stroke-linejoin="round"';
  const CURSOR_ICONS = {
    arrow: '<svg viewBox="0 0 22 22"><path d="M2 1v17.5l4.6-4.3 3 6.6 3-1.3-3-6.5h6.3z" fill="currentColor" ' + OUTLINE + '/></svg>',
    pen:   '<svg viewBox="0 0 22 22"><path d="M3 20l2.4-7.6L14.6 3.2l4.2 4.2-9.2 9.2z" fill="currentColor" ' + OUTLINE + '/><path d="M3 20l5-5" stroke="#fff" stroke-width="1.2"/><circle cx="8.6" cy="14.4" r="1.3" fill="#fff"/></svg>',
    frame: '<svg viewBox="0 0 22 22"><path d="M11 1v20M1 11h20" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M11 1v20M1 11h20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    text:  '<svg viewBox="0 0 22 22"><path d="M7.5 2.5c2 0 3.5.6 3.5 2.2v12.6c0 1.6-1.5 2.2-3.5 2.2M14.5 2.5c-2 0-3.5.6-3.5 2.2v12.6c0 1.6 1.5 2.2 3.5 2.2M8.5 11h5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M7.5 2.5c2 0 3.5.6 3.5 2.2v12.6c0 1.6-1.5 2.2-3.5 2.2M14.5 2.5c-2 0-3.5.6-3.5 2.2v12.6c0 1.6 1.5 2.2 3.5 2.2M8.5 11h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    align: '<svg viewBox="0 0 22 22"><g stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M11 1.5v19"/><path d="M5 6.5h12M7.5 15.5h7"/></g><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 1.5v19"/><path d="M5 6.5h12M7.5 15.5h7"/></g></svg>'
  };
  const TOOLS = [
    { key: 'move',  cursor: 'arrow', title: 'Move',  icon: '<svg viewBox="0 0 20 20"><path d="M4 2.5v13l3.5-3.2 2.3 5 2.2-1-2.3-4.9h4.8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' },
    { key: 'frame', cursor: 'frame', title: 'Frame', icon: '<svg viewBox="0 0 20 20"><path d="M6 2v16M14 2v16M2 6h16M2 14h16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>' },
    { key: 'pen',   cursor: 'pen',   title: 'Pen',   icon: '<svg viewBox="0 0 20 20"><path d="M3.5 16.5l2-6.5 7.5-7.5 4.5 4.5-7.5 7.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3.5 16.5l4.2-4.2" stroke="currentColor" stroke-width="1.3"/></svg>' },
    { key: 'text',  cursor: 'text',  title: 'Text',  icon: '<svg viewBox="0 0 20 20"><path d="M4 4.5V3h12v1.5M10 3v14M7.5 17h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
    { key: 'align', cursor: 'align', title: 'Align', icon: '<svg viewBox="0 0 20 20"><path d="M10 2v16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><rect x="4" y="5" width="12" height="3.5" rx="1" fill="currentColor"/><rect x="6.5" y="11.5" width="7" height="3.5" rx="1" fill="currentColor"/></svg>' }
  ];

  // =====================================================================
  // DOM: letters, character, cursor, toolbar
  // =====================================================================
  const NAME = nameEl.getAttribute('data-text') || nameEl.textContent.trim();
  const LINE_TEXT = lineEl.textContent.trim();
  const knockable = !reduceMotion;
  const letters = [];
  (function buildLetters(){
    nameEl.textContent = '';
    if(knockable){
      nameEl.removeAttribute('aria-hidden');
      nameEl.setAttribute('role', 'group');
      nameEl.setAttribute('aria-label', 'The letters of my name. Each one can be knocked over.');
    }
    const words = NAME.split(' ');
    // Every word but the last is the greeting ("Hi, I'm"). On phones CSS
    // puts it on its own smaller line above the big name.
    const greet = words.length > 1 ? el('span', 'sh-greet', nameEl) : null;
    words.forEach((word, wi) => {
      const last = wi === words.length - 1;
      const parent = greet && !last ? greet : nameEl;
      if(wi) parent.appendChild(document.createTextNode(' '));
      const w = el('span', 'sh-word', parent);
      Array.from(word).forEach(ch => {
        const b = el(knockable ? 'button' : 'span', 'sh-letter', w);
        el('span', '', b).textContent = ch;
        // a zero-size marker that sits on the text baseline, for measuring
        // where the glyph's ink really starts (she sits on that edge)
        const marker = el('span', 'sh-baseline', b);
        marker.setAttribute('aria-hidden', 'true');
        if(knockable){
          b.type = 'button';
          b.tabIndex = -1;
          const spoken = ch === ',' ? 'the comma' : ch === "'" ? 'the apostrophe' : 'the letter ' + ch;
          b.setAttribute('aria-label', 'Knock ' + spoken);
        }
        letters.push({ el: b, marker, ch, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, mode: 'home', hx: 0, hy: 0, w: 0, h: 0 });
      });
    });
  })();

  const live = el('div', 'sh-sr', hero);
  live.setAttribute('aria-live', 'polite');

  const charEl = el('button', 'sh-char', hero);
  charEl.type = 'button';
  charEl.setAttribute('aria-label', 'My pixel self. Click to say hi, or drag me around.');
  const bubble = el('span', 'sh-bubble', charEl);
  bubble.setAttribute('aria-hidden', 'true');
  el('span', 'sh-char__shadow', charEl);
  const hopEl = el('span', 'sh-char__hop', charEl);
  const bodyEl = el('span', 'sh-char__body', hopEl);
  const spriteEl = el('span', 'sh-char__sprite', bodyEl);
  spriteEl.style.backgroundImage = 'url("' + SPRITE.src + '")';
  if(SPRITE.columns > 1) spriteEl.style.backgroundSize = (SPRITE.columns * 100) + '% 100%';

  const cursorEl = el('div', 'sh-cursor', hero);
  cursorEl.setAttribute('aria-hidden', 'true');
  const cursorIcon = el('span', 'sh-cursor__icon', cursorEl);
  el('span', 'sh-cursor__tag', cursorEl).textContent = 'Dhvani';

  let toolbar = null, toolbarLabel = null;
  function makeToolbar(){
    toolbar = el('div', 'sh-toolbar', hero);
    toolbar.setAttribute('aria-hidden', 'true');
    TOOLS.forEach(t => {
      const b = el('span', 'sh-tool', toolbar);
      b.dataset.tool = t.key; b.title = t.title; b.innerHTML = t.icon;
    });
    toolbarLabel = el('span', 'sh-toolbar__label', toolbar);
  }

  // =====================================================================
  // character state + one animation loop
  // =====================================================================
  // pose: 'stand' | 'sit' (seat = the letter she sits on). rot = body tilt
  // (dangling / tumbling). jump = a hop arc in progress, fall = free fall.
  const C = { x: 0, y: 0, face: 1, bounce: 0, dist: 0, w: 90, h: 120, anim: 'idle', frame: 0,
              pose: 'stand', seat: null, rot: 0, jump: null, fall: null };
  const CUR = { x: 0, y: 0, held: false, tx: 0, ty: 0, snap: false, tool: 'arrow' };
  let walk = null;
  let pointer = null;              // visitor's pointer in hero coords
  let shown = false;

  function measureChar(){ C.w = charEl.offsetWidth || 90; C.h = charEl.offsetHeight || 120; }
  function setAnim(name){
    if(C.anim === name) return;
    C.anim = name; C.frame = 0; C.frameT = 0;
    paintFrame();
  }
  function paintFrame(){
    if(SPRITE.columns <= 1 && (!SPRITE.anims[C.anim] || SPRITE.anims[C.anim].frames.length <= 1)) return;
    const a = SPRITE.anims[C.anim] || SPRITE.anims.idle;
    const f = a.frames[C.frame % a.frames.length];
    const col = f % SPRITE.columns, row = Math.floor(f / SPRITE.columns);
    spriteEl.style.backgroundPosition = (SPRITE.columns > 1 ? col / (SPRITE.columns - 1) * 100 : 0) + '% ' + row * 100 + '%';
  }
  function placeChar(){
    charEl.style.transform = 'translate3d(' + (C.x - C.w / 2) + 'px,' + (C.y - C.h) + 'px,0)';
    const flip = SPRITE.facesRight ? C.face : -C.face;
    bodyEl.style.transform = 'translateY(' + C.bounce.toFixed(2) + 'px)' + (C.rot ? ' rotate(' + C.rot.toFixed(2) + 'deg)' : '') + ' scaleX(' + flip + ')';
  }
  // Her cursor floats at her right hand, or her left when she is near the
  // right edge (the name tag needs ~62px) or when the right-hand spot would
  // land on the greeting line (phones, sitting on the D).
  const greetEl = nameEl.querySelector('.sh-greet');
  function hitsGreeting(x, y){
    if(!greetEl || getComputedStyle(greetEl).display !== 'block') return false;
    const g = offsetIn(greetEl, hero), gw = greetEl.offsetWidth, gh = greetEl.offsetHeight;
    // the greeting is centred text inside a full-width block: use its ink width
    const ink = Array.from(greetEl.querySelectorAll('.sh-word')).reduce((a, w) => a + w.offsetWidth, 0) * 1.15;
    const gx0 = g.x + (gw - ink) / 2, gx1 = gx0 + ink;
    return (x + 62 > gx0 && x < gx1 && y + 30 > g.y && y < g.y + gh) ? g.y : false;
  }
  function cursorAnchor(){
    const y = C.y - C.h * 0.72;
    const rx = C.x + C.w * 0.42, lx = C.x - C.w * 0.42 - 62;
    const rightFits = rx + 62 <= hero.clientWidth - 4;
    if(!rightFits) return { x: lx, y };
    const gTop = hitsGreeting(rx, y);
    if(gTop === false) return { x: rx, y };
    if(lx >= 4) return { x: lx, y };
    return { x: rx, y: gTop - 46 };          // no room on her left: float above the greeting
  }
  function placeCursor(){ cursorEl.style.transform = 'translate3d(' + CUR.x + 'px,' + CUR.y + 'px,0)'; }
  function setCursorTool(tool){
    if(CUR.tool === tool && cursorIcon.innerHTML) return;
    CUR.tool = tool;
    cursorEl.dataset.tool = tool;
    cursorIcon.innerHTML = CURSOR_ICONS[tool] || CURSOR_ICONS.arrow;
  }
  function holdCursor(x, y, snap){ CUR.held = true; CUR.tx = x; CUR.ty = y; CUR.snap = !!snap; if(snap){ CUR.x = x; CUR.y = y; placeCursor(); } kick(); }
  function releaseCursor(){ CUR.held = false; kick(); }
  function cursorClick(){
    cursorEl.classList.add('is-clicking');
    setTimeout(() => cursorEl.classList.remove('is-clicking'), 160);
  }
  function walkSpeed(){ return TIMING.walkSpeed * (isPhone() ? 0.8 : 1); }

  function walkTo(x, y){
    return new Promise(resolve => {
      if(walk) walk.resolve(false);
      const d = Math.hypot(x - C.x, y - C.y);
      if(d < 1 || reduceMotion){ C.x = x; C.y = y; placeChar(); resolve(true); return; }
      if(Math.abs(x - C.x) > 2) C.face = x > C.x ? 1 : -1;
      const maxT = TIMING.walkMax * (building ? speedK() : 1) / 1000;
      walk = { x, y, speed: Math.max(walkSpeed(), d / maxT), resolve };
      setAnim('walk');
      kick();
    });
  }
  function stopWalking(){
    if(!walk) return;
    const w = walk; walk = null;
    C.bounce = 0; setAnim('idle');
    w.resolve(false);
  }

  let running = false, lastTs = 0, heroVisible = true;
  function kick(){
    if(running || document.hidden) return;
    running = true; lastTs = 0;
    requestAnimationFrame(loop);
  }
  function loop(ts){
    if(document.hidden || !heroVisible){ running = false; return; }
    const raw = lastTs ? (ts - lastTs) / 1000 : 0.016;
    const dt = Math.min(0.05, raw);            // physics: small steps stay stable
    const walkDt = Math.min(0.25, raw);        // walking keeps its pace on slow frames
    lastTs = ts;
    const t = now();

    // hops, falls, dangling
    if(C.jump) stepJump(t);
    else if(C.fall) stepFall(dt);
    else if(held){
      C.rot += (held.rotT - C.rot) * Math.min(1, dt * 10);
      held.rotT *= Math.exp(-dt * 5);
    }else if(C.rot){ C.rot *= Math.exp(-dt * 12); if(Math.abs(C.rot) < 0.1) C.rot = 0; }

    // walking
    if(walk){
      const dx = walk.x - C.x, dy = walk.y - C.y, d = Math.hypot(dx, dy), stepLen = walk.speed * walkDt;
      if(d <= stepLen){
        C.x = walk.x; C.y = walk.y; C.bounce = 0;
        const w = walk; walk = null; setAnim('idle'); w.resolve(true);
      }else{
        C.x += dx / d * stepLen; C.y += dy / d * stepLen; C.dist += stepLen;
        C.bounce = SPRITE.bounceWhileWalking ? -Math.abs(Math.sin(C.dist / 15)) * 5 : 0;
      }
    }else if(pointer && built && !fixing && free()){
      // turn to face the visitor's cursor when standing still
      const dx = pointer.x - C.x;
      if(Math.abs(dx) > 24) C.face = dx > 0 ? 1 : -1;
    }
    // sprite sheet frames
    const a = SPRITE.anims[C.anim];
    if(a && a.frames.length > 1){
      C.frameT = (C.frameT || 0) + dt;
      if(C.frameT > 1 / a.fps){ C.frameT = 0; C.frame++; paintFrame(); }
    }
    placeChar();

    // her cursor
    const target = CUR.held ? { x: CUR.tx, y: CUR.ty } : cursorAnchor();
    if(CUR.held && CUR.snap){ CUR.x = target.x; CUR.y = target.y; }
    else{
      const k = 1 - Math.exp(-dt / (CUR.held ? 0.05 : 0.09));
      CUR.x += (target.x - CUR.x) * k; CUR.y += (target.y - CUR.y) * k;
    }
    placeCursor();
    const cursorBusy = Math.abs(target.x - CUR.x) > 0.3 || Math.abs(target.y - CUR.y) > 0.3;

    // letters
    const lettersBusy = stepLetters(dt, t);

    // life
    if(built){ tickSit(t); tickLife(t); }

    // keep going while anything moves, or while she is alive and on screen
    if(walk || cursorBusy || lettersBusy || built || building) requestAnimationFrame(loop);
    else running = false;
  }

  // ---------- speech ----------
  let bubbleUntil = 0, bubbleTimer = 0;
  function showBubble(text, ms, kind){
    clearTimeout(bubbleTimer);
    bubble.className = 'sh-bubble sh-bubble--' + kind;
    bubble.textContent = text;
    // keep the bubble inside the hero when she stands near an edge
    bubble.style.marginLeft = '0px';
    const br = bubble.getBoundingClientRect(), hr = heroRect();
    const half = br.width / 0.92 / 2, mid = br.left + br.width / 2;
    let shift = 0;
    if(mid + half > hr.right - 8) shift = hr.right - 8 - (mid + half);
    else if(mid - half < hr.left + 8) shift = hr.left + 8 - (mid - half);
    bubble.style.marginLeft = shift + 'px';
    bubble.style.setProperty('--tail', (-shift) + 'px');
    void bubble.offsetWidth;
    bubble.classList.add('is-on');
    bubbleUntil = now() + ms;
    bubbleTimer = setTimeout(() => { bubble.classList.remove('is-on'); bubbleUntil = 0; nextThink = now() + TIMING.thinkEvery; }, ms);
  }
  function say(text, ms){ showBubble(text, ms || TIMING.say, 'say'); }
  function think(text, ms){ showBubble(text, ms || TIMING.thinkFor, 'think'); }
  function hop(){
    charEl.classList.remove('is-hopping');
    void charEl.offsetWidth;
    charEl.classList.add('is-hopping');
  }

  // =====================================================================
  // geometry: homes, rest spot
  // =====================================================================
  function offsetIn(node, ancestor){
    let x = 0, y = 0, n = node;
    while(n && n !== ancestor){ x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    return { x, y };
  }
  // Each letter's home, measured from the real rendered text (offsets ignore
  // transforms, so this works even while letters are lying on the floor).
  // Also measures each glyph's ink: the baseline comes from the marker span,
  // the ink above it from canvas text metrics, so inkTop is the real top edge
  // of the letter at any font size.
  const inkCtx = document.createElement('canvas').getContext('2d');
  function measureHomes(){
    letters.forEach(L => {
      // per letter: the greeting is set smaller than the name on phones
      const cs = getComputedStyle(L.el);
      inkCtx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      const o = offsetIn(L.el, hero);
      L.hx = o.x; L.hy = o.y; L.w = L.el.offsetWidth; L.h = L.el.offsetHeight;
      const m = inkCtx.measureText(L.ch);
      L.base = L.marker.offsetTop;
      L.inkTop = L.base - (m.actualBoundingBoxAscent || L.h * 0.55);
      L.inkL = -(m.actualBoundingBoxLeft || 0);
      L.inkR = m.actualBoundingBoxRight || L.w;
    });
  }
  const homeLetter = () => letters.find(L => L.ch === HOME_LETTER) || letters[letters.length - 1];
  const seatOff = () => C.h * SPRITE.seatRows / SPRITE.frameH;   // feet line below her lap
  const inkCx = L => L.hx + (L.inkL + L.inkR) / 2;
  // where her feet go when she sits on L (lap on the glyph's top edge)
  function seatPos(L){ return { x: inkCx(L), y: L.hy + L.inkTop + seatOff() }; }
  // standing in front of L, feet on the name's baseline
  function frontOf(L){ return { x: inkCx(L), y: L.hy + L.base }; }
  const sittable = L => L.mode === 'home' && /[^\s,'.]/.test(L.ch);
  // a letter whose top edge is right under her lap (release check)
  function letterAt(x, lapY){
    let best = null, bd = 1e9;
    letters.forEach(L => {
      if(!sittable(L)) return;
      const top = L.hy + L.inkTop, pad = C.w * 0.12;
      if(x < L.hx + L.inkL - pad || x > L.hx + L.inkR + pad) return;
      if(lapY < top - C.h * 0.35 || lapY > top + (L.base - L.inkTop) * 0.45) return;
      const d = Math.abs(x - inkCx(L));
      if(d < bd){ bd = d; best = L; }
    });
    return best;
  }
  // a letter whose top edge her lap crossed while falling
  function letterCrossed(x, lap0, lap1){
    return letters.find(L => {
      if(!sittable(L)) return false;
      const top = L.hy + L.inkTop;
      return lap0 <= top + 2 && lap1 >= top && x >= L.hx + L.inkL - C.w * 0.08 && x <= L.hx + L.inkR + C.w * 0.08;
    }) || null;
  }
  function nameBox(){
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    letters.forEach(L => { x0 = Math.min(x0, L.hx); y0 = Math.min(y0, L.hy); x1 = Math.max(x1, L.hx + L.w); y1 = Math.max(y1, L.hy + L.h); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, right: x1, bottom: y1, cx: (x0 + x1) / 2 };
  }
  function lineBox(){ const o = offsetIn(lineEl, hero); return { x: o.x, y: o.y, w: lineEl.offsetWidth, h: lineEl.offsetHeight, bottom: o.y + lineEl.offsetHeight }; }
  function heroW(){ return hero.clientWidth; }
  function heroH(){ return hero.clientHeight; }
  function floorY(){ return heroH() - PHYS.floorFromBottom * (isPhone() ? 0.8 : 1); }

  // Resting spot: just right of the name (last line of it, on phones).
  function restSpot(){
    const lastTop = Math.max.apply(null, letters.map(L => L.hy));
    const lastLine = letters.filter(L => Math.abs(L.hy - lastTop) < 4);
    const first = lastLine[0], last = lastLine[lastLine.length - 1];
    const feet = last.hy + last.h * 0.86;
    const gap = isPhone() ? 8 : 18;
    let x = last.hx + last.w + C.w / 2 + gap;
    if(x + C.w / 2 > heroW() - 6){
      x = first.hx - C.w / 2 - gap;
      if(x - C.w / 2 < 6){ const lb = lineBox(); return { x: heroW() / 2, y: lb.bottom + C.h + 14 }; }
    }
    return { x, y: feet };
  }

  // =====================================================================
  // the build
  // =====================================================================
  let built = false, building = false, buildRun = 0;
  const speedK = () => isPhone() ? PHONE_SPEED : 1;
  const T = key => TIMING[key] * speedK();

  function setTool(key, label){
    const tool = TOOLS.find(t => t.key === key) || TOOLS[0];
    setCursorTool(tool.cursor);
    if(!toolbar) return;
    Array.prototype.forEach.call(toolbar.children, c => { if(c.dataset.tool) c.classList.toggle('is-active', c.dataset.tool === key); });
    if(label) toolbarLabel.textContent = label;
  }
  function makeSel(r, opts){
    opts = opts || {};
    const s = el('div', 'sh-sel' + (opts.cls ? ' ' + opts.cls : ''), ui);
    placeBox(s, r);
    if(opts.handles){
      [[0, 0], [100, 0], [0, 100], [100, 100]].forEach(p => {
        const h = el('span', 'sh-handle', s); h.style.left = p[0] + '%'; h.style.top = p[1] + '%';
      });
    }
    if(opts.label !== undefined){ s._label = el('span', 'sh-label', s); s._label.textContent = opts.label; }
    return s;
  }
  function placeBox(node, r){
    node.style.left = r.x + 'px'; node.style.top = r.y + 'px';
    node.style.width = Math.max(0, r.w) + 'px'; node.style.height = Math.max(0, r.h) + 'px';
  }
  function fadeRemove(node, ms){ if(!node) return; node.classList.add('sh-fade-out'); setTimeout(() => node.remove(), ms || 320); }
  function splitChars(node){
    const text = node.textContent;
    node.textContent = '';
    const spans = Array.from(text).map(ch => { const s = el('span', 'sh-ch', node); s.textContent = ch; return s; });
    return { text, spans };
  }

  async function build(){
    if(built || building) return;
    building = true;
    const run = ++buildRun;
    const g = async p => { const v = await p; if(run !== buildRun) throw CANCEL; return v; };
    const restore = [];               // undo text splitting if cancelled
    try{
      await g(document.fonts ? document.fonts.ready : Promise.resolve());
      measureChar(); measureHomes();
      makeToolbar();
      const phone = isPhone();
      const W = heroW(), H = heroH();

      // she pops in where the name will go
      stand(); C.rot = 0;
      C.x = W / 2; C.y = H * (phone ? 0.62 : 0.58); C.face = -1;
      const a0 = cursorAnchor(); CUR.x = a0.x; CUR.y = a0.y;
      setCursorTool('arrow');
      placeChar(); placeCursor();
      charEl.classList.add('is-on', 'is-pop'); cursorEl.classList.add('is-on');
      shown = true; kick();
      await g(sleep(350));
      toolbar.classList.add('is-on');

      // ---- 1. pen tool: the logo ----
      setTool('pen', 'Pen tool · logo');
      const lr = rel(logo);
      await g(walkTo(Math.max(C.w / 2 + 8, lr.right + C.w * 0.2), lr.bottom + C.h + (phone ? 26 : 40)));
      const len = logoPath.getTotalLength();
      logoPath.style.strokeDasharray = len;
      logoPath.style.strokeDashoffset = len;
      logo.classList.add('is-on');
      const ctm = logoSvg.getScreenCTM(), hr = heroRect();
      const toHero = p => { const q = new DOMPoint(p.x, p.y).matrixTransform(ctm); return { x: q.x - hr.left, y: q.y - hr.top }; };
      // anchor points = the path's segment ends
      const nums = logoPath.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      const cmds = logoPath.getAttribute('d').match(/[MLC]/g);
      const ends = []; let k = 0;
      cmds.forEach(c => { k += c === 'C' ? 6 : 2; ends.push({ x: nums[k - 2], y: nums[k - 1] }); });
      const samples = [];
      for(let i = 0; i <= 160; i++){ const l = len * i / 160; const p = logoPath.getPointAtLength(l); samples.push({ l, x: p.x, y: p.y }); }
      const anchors = ends.map(p => {
        let best = samples[0], bd = 1e9;
        samples.forEach(s => { const d = (s.x - p.x) ** 2 + (s.y - p.y) ** 2; if(d < bd){ bd = d; best = s; } });
        return { l: best.l, p: toHero(p), node: null };
      });
      const anchorNodes = [];
      await g(tween(T('logoDraw'), t => {
        const l = len * easeInOut(t);
        logoPath.style.strokeDashoffset = len - l;
        const pt = toHero(logoPath.getPointAtLength(l));
        holdCursor(pt.x, pt.y, true);
        anchors.forEach(an => {
          if(!an.node && an.l <= l + 0.5){ an.node = el('span', 'sh-anchor', ui); an.node.style.left = an.p.x + 'px'; an.node.style.top = an.p.y + 'px'; anchorNodes.push(an.node); }
        });
      }));
      logoPath.style.strokeDasharray = ''; logoPath.style.strokeDashoffset = '';
      anchorNodes.forEach(n => fadeRemove(n));
      setTool('move', 'Move · logo');
      const lb = rel(logoSvg);
      const sel = makeSel({ x: lb.x - 3, y: lb.y - 3, w: lb.w + 6, h: lb.h + 6 }, { handles: true, label: Math.round(lb.w) + ' × ' + Math.round(lb.h) });
      holdCursor(lb.right + 4, lb.bottom + 2);
      say(LINES.logoDone, T('selectionHold') + 500);
      await g(sleep(T('selectionHold')));
      fadeRemove(sel);
      releaseCursor();

      // ---- 2. frame tool: the menu (phones: the menu button) ----
      const target = phone ? toggle : links;
      const tr = rel(target);
      setTool('frame', phone ? 'Frame tool · menu button' : 'Frame tool · menu');
      await g(walkTo(Math.min(W - C.w / 2 - 8, tr.x + tr.w * (phone ? -0.2 : 0.25)), tr.bottom + C.h + (phone ? 30 : 46)));
      holdCursor(tr.x, tr.y);
      await g(sleep(220));
      const frame = makeSel({ x: tr.x, y: tr.y, w: 0, h: 0 }, { label: '0 × 0' });
      await g(tween(T('frameDrag'), t => {
        const e = easeInOut(t), w = tr.w * e, h = tr.h * e;
        placeBox(frame, { x: tr.x, y: tr.y, w, h });
        frame._label.textContent = Math.round(w) + ' × ' + Math.round(h);
        holdCursor(tr.x + w, tr.y + h, true);
      }));
      frame.style.transition = 'border-radius ' + T('frameRound') + 'ms ease, opacity .3s ease';
      frame.style.borderRadius = (tr.h / 2) + 'px';
      await g(sleep(T('frameRound')));
      target.classList.add('is-on', 'is-framed');
      await g(sleep(160));
      fadeRemove(frame);

      if(!phone){
        setTool('text', 'Text tool · menu');
        const parts = linkEls.map(a => { const sp = splitChars(a); a.setAttribute('aria-label', sp.text); restore.push(() => { a.textContent = sp.text; a.removeAttribute('aria-label'); }); return sp; });
        for(const part of parts){
          for(const s of part.spans){
            s.classList.add('is-on');
            const r = rel(s);
            holdCursor(r.right + 2, r.y + r.h * 0.6);
            await g(sleep(T('linkChar')));
          }
          await g(sleep(T('linkGap')));
        }
      }
      releaseCursor();
      say(LINES.menuDone, 1300);
      await g(sleep(phone ? 450 : 650));

      // ---- 3. text tool: the name ----
      setTool('text', 'Text tool · name');
      // She types from her resting spot (right of the name), so she never
      // has to walk through the letters afterwards.
      const rs0 = restSpot();
      await g(walkTo(rs0.x, rs0.y));
      C.face = -1;
      const L0 = letters[0];
      const box = makeSel({ x: L0.hx - 6, y: L0.hy, w: 4, h: L0.h }, { cls: 'sh-sel--text' });
      const caret = el('span', 'sh-caret is-typing', ui);
      const caretAt = (x, y, h) => { caret.style.left = x + 'px'; caret.style.top = (y + h * 0.12) + 'px'; caret.style.height = (h * 0.76) + 'px'; };
      caretAt(L0.hx - 2, L0.hy, L0.h);
      holdCursor(L0.hx + 6, L0.hy + L0.h * 0.7);
      await g(sleep(300));
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for(const L of letters){
        L.el.classList.add('is-on');
        bx0 = Math.min(bx0, L.hx); by0 = Math.min(by0, L.hy); bx1 = Math.max(bx1, L.hx + L.w); by1 = Math.max(by1, L.hy + L.h);
        placeBox(box, { x: bx0 - 6, y: by0, w: bx1 - bx0 + 12, h: by1 - by0 });
        caretAt(L.hx + L.w + 1, L.hy, L.h);
        holdCursor(L.hx + L.w + 10, L.hy + L.h * 0.72);
        await g(sleep(T('nameChar') * (L.ch === ' ' ? 0.5 : 1) * rand(0.8, 1.25)));
      }
      caret.classList.remove('is-typing');
      await g(sleep(280));

      // ---- 4. the line below ----
      setTool('text', 'Text tool · intro line');
      lineEl.setAttribute('aria-hidden', 'true');
      const lp = splitChars(lineEl);
      lineEl.classList.add('is-typing');
      restore.push(() => { lineEl.textContent = lp.text; lineEl.removeAttribute('aria-hidden'); lineEl.classList.remove('is-typing'); });
      const first = rel(lp.spans[0]);
      placeBox(box, { x: first.x - 6, y: first.y, w: 6, h: first.h });
      caret.classList.add('is-typing');
      let lx0 = 1e9, ly0 = 1e9, lx1 = -1e9, ly1 = -1e9;
      for(const s of lp.spans){
        s.classList.add('is-on');
        const r = rel(s);
        lx0 = Math.min(lx0, r.x); ly0 = Math.min(ly0, r.y); lx1 = Math.max(lx1, r.right); ly1 = Math.max(ly1, r.bottom);
        placeBox(box, { x: lx0 - 6, y: ly0, w: lx1 - lx0 + 12, h: ly1 - ly0 });
        caretAt(r.right + 1, r.y, r.h);
        holdCursor(r.right + 8, r.y + r.h * 0.7, true);
        await g(sleep(T('lineChar')));
      }
      caret.classList.remove('is-typing');
      await g(sleep(350));

      // ---- 5. ta-da ----
      toolbar.classList.remove('is-on');          // fades out and never comes back
      fadeRemove(box); fadeRemove(caret);
      releaseCursor();
      setCursorTool('arrow');
      say(LINES.tada, 1400);
      hop();
      await g(sleep(phone ? 450 : 650));
      const rs = restSpot();
      await g(walkTo(rs.x, rs.y));       // a step back to her spot (she is already beside it)
      finish(true);
    }catch(err){
      if(err !== CANCEL) throw err;
      restore.forEach(f => f());
    }
  }

  // Final state, used at the end of the build and to jump straight there.
  function finish(fromBuild){
    buildRun++;
    building = false;
    ui.textContent = '';
    if(toolbar){ const tb = toolbar; tb.classList.remove('is-on'); setTimeout(() => tb.remove(), 500); toolbar = null; }
    if(logo){ logo.classList.add('is-on'); logoPath.style.strokeDasharray = ''; logoPath.style.strokeDashoffset = ''; }
    linkEls.forEach(a => { if(a.querySelector('.sh-ch')){ a.textContent = a.textContent; } a.removeAttribute('aria-label'); });
    if(links) links.classList.add('is-on', 'is-framed');
    if(toggle) toggle.classList.add('is-on', 'is-framed');
    if(lineEl.querySelector('.sh-ch')) lineEl.textContent = LINE_TEXT;
    lineEl.removeAttribute('aria-hidden');
    letters.forEach(L => { L.el.classList.add('is-on'); if(knockable) L.el.tabIndex = 0; });
    html.classList.remove('hero-pending');
    html.classList.add('hero-built');
    built = true;
    measureChar(); measureHomes();
    if(!fromBuild){
      // straight to her home spot, sitting on the D
      stopWalking(); cancelJump(); C.fall = null; held = null; press = null;
      charEl.classList.remove('is-held', 'is-airborne');
      C.face = 1;
      sitOn(homeLetter());
      returnAt = 0;
      const a = cursorAnchor(); CUR.x = a.x; CUR.y = a.y;
    }else{
      // a short breather after "ta-da!", then she goes and sits on the D
      wasMoved = false;
      returnAt = now() + TIMING.sitDelay;
    }
    CUR.held = false;
    setCursorTool('arrow');
    charEl.classList.add('is-on'); cursorEl.classList.add('is-on');
    shown = true;
    placeChar(); placeCursor();
    lastActivity = now();
    nextThink = now() + TIMING.thinkEvery;
    kick();
  }

  // Replay: wipe the hero back to the empty dot grid and run the build again.
  async function replay(){
    if(building || !built || reduceMotion) return;
    // stop whatever she is doing
    fixRun++; fixing = false; settleSince = 0;
    stopWalking(); releaseCursor();
    clearTimeout(bubbleTimer); bubble.classList.remove('is-on'); bubbleUntil = 0;
    if(drag){ drag = null; }
    homeRun++; returnAt = 0; held = null; press = null;
    cancelJump(); C.fall = null; C.rot = 0; stand();
    charEl.classList.remove('is-held', 'is-airborne', 'is-landing');
    // hide her, then empty the page
    charEl.classList.remove('is-on', 'is-pop', 'is-hopping');
    cursorEl.classList.remove('is-on');
    if(nav) nav.classList.remove('is-open');
    if(toggle) toggle.setAttribute('aria-expanded', 'false');
    if(window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
    built = false;
    html.classList.remove('hero-built');
    html.classList.add('hero-pending');
    ui.textContent = '';
    letters.forEach(L => {
      L.mode = 'home'; L.x = L.y = L.r = L.vx = L.vy = L.vr = 0; applyLetter(L);
      L.el.classList.remove('is-on'); L.el.tabIndex = -1;
    });
    lineEl.classList.remove('is-typing');
    if(logo) logo.classList.remove('is-on');
    [links, toggle].forEach(n => { if(n) n.classList.remove('is-on', 'is-framed'); });
    // give the page a beat to clear (and finish scrolling up) before she starts
    const t0 = now();
    while(window.scrollY > 2 && now() - t0 < 1500) await sleep(50);
    await sleep(450);
    if(!built && !building) build();
  }
  if(replayBtn) replayBtn.addEventListener('click', () => { replayBtn.blur(); replay(); });

  // =====================================================================
  // life after the build
  // =====================================================================
  let lastActivity = now(), nextThink = 0, lastReact = -1e9, lastThought = '', clickIdx = 0, wasNear = false, sleeping = false;
  const quiet = () => !building && !fixing && !walk && free();

  function tickLife(t){
    // after being moved (or after the build), she heads back to the D
    if(returnAt && t >= returnAt && !building && !fixing && !walk && free() && !lettersDisplaced()){ returnAt = 0; goHome(); }
    if(!quiet() || bubbleUntil) return;
    if(t >= nextThink){
      const idle = t - lastActivity > TIMING.sleepAfter;
      if(idle){ think(LINES.sleepy); sleeping = true; }
      else{
        const list = C.pose === 'sit' && Math.random() < TIMING.sitThoughtChance ? LINES.sitThoughts : LINES.thoughts;
        lastThought = pick(list, lastThought); think(lastThought);
      }
    }
  }
  function react(text){
    const t = now();
    if(!built || !quiet() || t - lastReact < TIMING.reactCooldown) return;
    lastReact = t;
    say(text);
  }
  function activity(){
    lastActivity = now();
    if(sleeping){ sleeping = false; if(bubble.classList.contains('sh-bubble--think')){ bubble.classList.remove('is-on'); bubbleUntil = 0; } }
  }

  window.addEventListener('pointermove', e => {
    activity();
    if(e.pointerType === 'touch') return;
    const h = heroRect();
    pointer = { x: e.clientX - h.left, y: e.clientY - h.top };
    if(!built) return;
    const d = Math.hypot(pointer.x - C.x, pointer.y - (C.y - C.h / 2));
    if(d < TIMING.nearRadius){ if(!wasNear){ wasNear = true; react(LINES.nearby); } }
    else if(d > TIMING.nearRadius * 1.3) wasNear = false;
  }, { passive: true });
  ['scroll', 'keydown', 'pointerdown', 'wheel'].forEach(type => window.addEventListener(type, activity, { passive: true }));
  nameEl.addEventListener('pointerenter', e => { if(e.pointerType !== 'touch') react(LINES.onName); });
  if(links) links.addEventListener('pointerenter', e => { if(e.pointerType !== 'touch') react(LINES.onNav); });
  if(logo) logo.addEventListener('pointerenter', e => { if(e.pointerType !== 'touch') react(LINES.onNav); });

  charEl.addEventListener('click', () => {
    if(suppressCharClick){ suppressCharClick = false; return; }
    if(!built || fixing || !free()) return;
    activity();
    if(C.pose === 'sit'){ sitAct = { until: now() + 900 }; setAnim('sip'); }   // a little cup-raise
    else hop();
    if(returnAt) returnAt = now() + TIMING.returnDelay;
    const line = LINES.clicked[clickIdx++ % LINES.clicked.length];
    say(line, 1800);
    live.textContent = line;
    lastReact = now();
  });

  // =====================================================================
  // her seat on the D, hops, falls, and being dragged
  // =====================================================================
  let held = null, press = null, suppressCharClick = false;
  let homeRun = 0, returnAt = 0, wasMoved = false;
  let sitAct = null, nextSip = 0, nextSwing = 0;
  const free = () => !held && !C.fall && !C.jump;
  const lettersDisplaced = () => letters.some(L => L.mode !== 'home');
  const randIn = r => rand(r[0], r[1]);

  function squash(){
    charEl.classList.remove('is-landing');
    void charEl.offsetWidth;
    charEl.classList.add('is-landing');
  }
  function stand(){
    C.pose = 'stand'; C.seat = null; sitAct = null;
    charEl.classList.remove('is-sitting');
    setAnim('idle');
  }
  function sitOn(L){
    const p = seatPos(L);
    C.x = p.x; C.y = p.y; C.pose = 'sit'; C.seat = L; C.rot = 0;
    charEl.classList.add('is-sitting');
    sitAct = null; setAnim('sit');
    const t = now(); nextSip = t + randIn(TIMING.sipEvery); nextSwing = t + randIn(TIMING.swingEvery);
    placeChar();
  }
  // gentle loop while sitting: mostly holding the cup, now and then a sip or a leg swing
  function tickSit(t){
    if(C.pose !== 'sit' || !free()) return;
    if(sitAct){ if(t >= sitAct.until){ sitAct = null; setAnim('sit'); } return; }
    if(fixing) return;
    if(t >= nextSip){
      sitAct = { until: t + TIMING.sipFor }; setAnim('sip');
      nextSip = t + randIn(TIMING.sipEvery);
      nextSwing = Math.max(nextSwing, t + TIMING.sipFor + 800);
    }else if(t >= nextSwing){
      const n = Math.round(randIn(TIMING.swingSwaps));
      sitAct = { until: t + n * 2 * TIMING.swingStep }; setAnim('swing');
      nextSwing = t + randIn(TIMING.swingEvery);
      nextSip = Math.max(nextSip, sitAct.until + 800);
    }
  }

  // a hop along an arc (h = px above the straight line)
  function jumpTo(x, y, h, dur){
    return new Promise(resolve => {
      cancelJump();
      if(reduceMotion){ C.x = x; C.y = y; placeChar(); resolve(true); return; }
      if(Math.abs(x - C.x) > 2) C.face = x > C.x ? 1 : -1;
      C.jump = { x0: C.x, y0: C.y, x1: x, y1: y, h, t0: now(), dur, resolve };
      charEl.classList.add('is-airborne');
      kick();
    });
  }
  function stepJump(t){
    const j = C.jump, p = clamp((t - j.t0) / j.dur, 0, 1);
    C.x = j.x0 + (j.x1 - j.x0) * p;
    C.y = j.y0 + (j.y1 - j.y0) * p - j.h * 4 * p * (1 - p);
    if(p >= 1){ C.jump = null; charEl.classList.remove('is-airborne'); j.resolve(true); }
  }
  function cancelJump(){
    if(!C.jump) return;
    const j = C.jump; C.jump = null;
    charEl.classList.remove('is-airborne');
    j.resolve(false);
  }
  async function hopOnto(L){
    const p = seatPos(L);
    const ok = await jumpTo(p.x, p.y, 34, TIMING.hopDur);
    if(ok && L.mode === 'home'){ sitOn(L); squash(); }
    return ok;
  }
  async function hopDown(){
    if(C.pose !== 'sit') return true;
    const f = frontOf(C.seat);
    stand();
    return jumpTo(f.x, f.y, 22, TIMING.hopDur * 0.8);
  }

  // Back to her spot: hop down, walk to the front of the D, hop up and sit.
  async function goHome(){
    const run = ++homeRun, ok = () => run === homeRun && built && free();
    const L = homeLetter();
    if(!built || building || !free() || L.mode !== 'home') return;
    if(C.pose === 'sit' && C.seat === L) return;
    const announce = wasMoved; wasMoved = false;
    if(C.pose === 'sit' && (!await hopDown() || !ok())) return;
    if(announce && !bubbleUntil) say(LINES.backHome, 1500);
    const f = frontOf(L);
    if(!await walkTo(f.x, f.y) || !ok()) return;
    await sleep(140);
    if(!ok() || walk || fixing || L.mode !== 'home') return;
    await hopOnto(L);
  }

  // free fall to the hero's floor (or onto a letter, unless noSit)
  function startFall(vx, vy, vr, noSit){
    stand();
    C.fall = { vx, vy, vr, noSit };
    charEl.classList.add('is-airborne');
    kick();
  }
  function stepFall(dt){
    const f = C.fall, lap0 = C.y - seatOff();
    f.vy += PHYS.gravity * dt;
    f.vx *= 1 - 0.8 * dt;
    C.x += f.vx * dt; C.y += f.vy * dt;
    if(f.vr) C.rot = clamp(C.rot + f.vr * dt, -60, 60);
    else C.rot *= Math.exp(-dt * 4);
    const minX = C.w / 2 + 4, maxX = heroW() - C.w / 2 - 4;
    if(C.x < minX){ C.x = minX; f.vx = Math.abs(f.vx) * 0.4; }
    else if(C.x > maxX){ C.x = maxX; f.vx = -Math.abs(f.vx) * 0.4; }
    if(!f.noSit && f.vy > 0){
      const L = letterCrossed(C.x, lap0, C.y - seatOff());
      if(L){ endFall(); sitOn(L); squash(); landed(); return; }
    }
    const floor = floorY();
    if(C.y >= floor){
      const tumbled = f.noSit;
      C.y = floor; endFall(); C.rot = 0; setAnim('idle'); squash();
      if(!tumbled) say(pick(LINES.oof), 1200);   // a tumble keeps its "hey!!"
      landed();
    }
  }
  function endFall(){ C.fall = null; charEl.classList.remove('is-airborne'); }
  function landed(){
    wasMoved = true;
    returnAt = now() + TIMING.returnDelay;
    nextThink = now() + TIMING.thinkEvery;
    kick();
  }
  // her letter got knocked out from under her
  function tumbleWith(L){
    homeRun++; cancelJump();
    const dir = L.vx ? Math.sign(L.vx) : (Math.random() < 0.5 ? -1 : 1);
    startFall(dir * rand(80, 160), -rand(240, 340), dir * rand(90, 150), true);
    setAnim('flail');
    say(LINES.tumble, 1400);
    lastReact = now();
  }

  // pointer: press = maybe a click; past dragThreshold it becomes a drag
  function heroPoint(e){ const h = heroRect(); return { x: e.clientX - h.left, y: e.clientY - h.top }; }
  charEl.addEventListener('pointerdown', e => {
    if(!built || building || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = heroPoint(e);
    press = { id: e.pointerId, sx: p.x, sy: p.y, offX: p.x - C.x, offY: p.y - C.y, moved: false, samples: [{ x: p.x, y: p.y, t: now() }] };
    try{ charEl.setPointerCapture(e.pointerId); }catch(_){}
  });
  charEl.addEventListener('pointermove', e => {
    if(!press || e.pointerId !== press.id) return;
    const p = heroPoint(e);
    if(!press.moved){
      if(Math.hypot(p.x - press.sx, p.y - press.sy) < TIMING.dragThreshold) return;
      press.moved = true;
      beginHold();
    }
    C.x = clamp(p.x - press.offX, C.w / 2 + 2, heroW() - C.w / 2 - 2);
    C.y = clamp(p.y - press.offY, C.h * 0.6, heroH());
    const s = press.samples; s.push({ x: p.x, y: p.y, t: now() }); if(s.length > 6) s.shift();
    const a = s[0], b = s[s.length - 1], vx = (b.x - a.x) / Math.max(0.016, (b.t - a.t) / 1000);
    held.rotT = clamp(vx * 0.018, -18, 18);
    if(Math.abs(vx) > 40) C.face = vx > 0 ? 1 : -1;
    kick();
  });
  function endPress(e, cancelled){
    if(!press || e.pointerId !== press.id) return;
    const pr = press; press = null;
    if(!pr.moved) return;
    suppressCharClick = true;
    setTimeout(() => { suppressCharClick = false; }, 0);
    const s = pr.samples, a = s[0], b = s[s.length - 1], dt = Math.max(0.016, (b.t - a.t) / 1000);
    releaseHold(cancelled ? 0 : (b.x - a.x) / dt, cancelled ? 0 : (b.y - a.y) / dt);
  }
  charEl.addEventListener('pointerup', e => endPress(e, false));
  charEl.addEventListener('pointercancel', e => endPress(e, true));

  function beginHold(){
    held = { rotT: 0 };
    homeRun++; returnAt = 0;
    stopWalking(); cancelJump();
    if(C.fall) endFall();
    if(fixing){ fixRun++; fixing = false; releaseCursor(); setCursorTool('arrow'); }  // she finishes after you let go
    stand();
    charEl.classList.add('is-held');
    activity();
    say(LINES.dragged, 60000);
    live.textContent = LINES.dragged;
    lastReact = now();
  }
  function releaseHold(vx, vy){
    held = null;
    charEl.classList.remove('is-held');
    clearTimeout(bubbleTimer); bubble.classList.remove('is-on'); bubbleUntil = 0;
    activity();
    const L = letterAt(C.x, C.y - seatOff());
    if(L){ sitOn(L); squash(); landed(); return; }
    startFall(clamp(vx * 0.5, -700, 700), clamp(vy * 0.6, -900, 1400), 0, false);
  }

  // =====================================================================
  // knockable letters
  // =====================================================================
  let fixing = false, fixRun = 0, settleSince = 0;

  function applyLetter(L){
    L.el.style.transform = (L.x || L.y || L.r) ? 'translate(' + L.x.toFixed(2) + 'px,' + L.y.toFixed(2) + 'px) rotate(' + L.r.toFixed(2) + 'deg)' : '';
  }
  function knock(L){
    if(!built || !knockable) return;
    activity();
    const s = isPhone() ? 0.8 : 1;
    L.mode = 'fly'; L.onFloor = false;
    L.vy = -rand(PHYS.knockUp[0], PHYS.knockUp[1]) * s;
    L.vx = (Math.random() < 0.5 ? -1 : 1) * rand(PHYS.knockSide[0], PHYS.knockSide[1]) * s;
    L.vr = (L.vx > 0 ? 1 : -1) * rand(PHYS.spin[0], PHYS.spin[1]);
    disturbed();
    if(C.seat === L) tumbleWith(L);
    kick();
  }
  function disturbed(){
    settleSince = 0;
    if(fixing) interruptFix();
  }

  function stepLetters(dt, t){
    if(!knockable) return false;
    let moving = false, displaced = false;
    const W = heroW(), floor = floorY();
    for(const L of letters){
      if(L.mode === 'home') continue;
      displaced = true;
      if(L.mode === 'drag'){ moving = true; applyLetter(L); continue; }
      if(L.mode === 'spring'){
        moving = true;
        const p = Math.min(1, Math.max(0, (t - L.t0) / L.dur));
        const e = easeOutBack(p);
        L.x = L.fx * (1 - e); L.y = L.fy * (1 - e); L.r = L.fr * (1 - e);
        if(p >= 1){ L.mode = 'home'; L.x = L.y = L.r = 0; }
        applyLetter(L);
        continue;
      }
      if(L.mode === 'rest') continue;
      // flying
      moving = true;
      L.vy += PHYS.gravity * dt;
      L.vx *= 1 - PHYS.airDrag * dt;
      L.x += L.vx * dt; L.y += L.vy * dt; L.r += L.vr * dt;
      const rad = L.r * Math.PI / 180, cs = Math.abs(Math.cos(rad)), sn = Math.abs(Math.sin(rad));
      const hw = L.w / 2 * cs + L.h / 2 * sn, hh = L.w / 2 * sn + L.h / 2 * cs;
      const cx = L.hx + L.w / 2 + L.x, cy = L.hy + L.h / 2 + L.y;
      L.onFloor = false;
      if(cy + hh >= floor){
        L.y -= cy + hh - floor;
        if(L.vy > 0){
          L.vy = -L.vy * PHYS.bounce; L.vx *= 0.85; L.vr *= 0.6;
          if(Math.abs(L.vy) < 70) L.vy = 0;
        }
        L.onFloor = L.vy === 0;
      }
      if(cx - hw < PHYS.wall){ L.x += PHYS.wall - (cx - hw); L.vx = Math.abs(L.vx) * 0.6; L.vr *= -0.7; }
      else if(cx + hw > W - PHYS.wall){ L.x -= cx + hw - (W - PHYS.wall); L.vx = -Math.abs(L.vx) * 0.6; L.vr *= -0.7; }
      if(L.onFloor){
        L.vx *= Math.exp(-PHYS.floorFriction * dt);
        L.vr *= Math.exp(-6 * dt);
        const flat = Math.round(L.r / 90) * 90;          // tip over onto a flat side
        L.r += (flat - L.r) * Math.min(1, dt * 6);
        if(Math.abs(L.vx) < 6 && Math.abs(L.vr) < 8 && Math.abs(flat - L.r) < 0.6){ L.mode = 'rest'; L.r = flat; L.vx = L.vr = 0; }
      }
      applyLetter(L);
    }
    // all still for a moment -> she comes to fix them
    if(displaced && !moving && built && !fixing && free()){
      if(!settleSince) settleSince = t;
      else if(t - settleSince > TIMING.settleBeforeFix){ settleSince = 0; fixLetters(); }
    }else if(moving || !free()) settleSince = 0;
    return moving || (displaced && !fixing);
  }

  function springHome(){
    const t = now();
    letters.forEach((L, i) => {
      if(L.mode === 'home') return;
      L.mode = 'spring'; L.t0 = t + i * 28; L.dur = 620;
      L.fx = L.x; L.fy = L.y; L.fr = L.r;
    });
    kick();
  }

  async function fixLetters(){
    if(fixing) return;
    fixing = true;
    const run = ++fixRun;
    const ok = () => run === fixRun;
    homeRun++; returnAt = 0;
    if(C.pose === 'sit'){ sitAct = null; setAnim('sit'); }
    say(pick(LINES.groan), 1300);
    await sleep(800); if(!ok()) return;
    setCursorTool('align');
    const nb = nameBox(), lb = lineBox();
    const feet = Math.min(lb.bottom + C.h + 10, floorY() - 4);
    // still sitting on a letter that stayed put? she aligns from her seat
    const seated = C.pose === 'sit' && C.seat && C.seat.mode === 'home';
    if(!seated){ await walkTo(nb.cx, feet); if(!ok()) return; }
    holdCursor(nb.cx, nb.bottom - nb.h * 0.2);
    await sleep(380); if(!ok()) return;
    cursorClick();
    springHome();
    await sleep(700); if(!ok()) return;
    say(LINES.aligned, 1700);
    await sleep(600); if(!ok()) return;
    releaseCursor();
    setCursorTool('arrow');
    fixing = false;
    nextThink = now() + TIMING.thinkEvery;
    goHome();
  }
  function interruptFix(){
    fixRun++;
    fixing = false;
    stopWalking();
    releaseCursor();
    setCursorTool('arrow');
    say(LINES.interrupted, 1700);
    lastReact = now();
  }

  // pointer: click to knock; drag and fling on desktop
  let drag = null, suppressClick = null;
  letters.forEach(L => {
    if(!knockable) return;
    L.el.addEventListener('click', e => {
      if(suppressClick === L){ suppressClick = null; return; }
      e.preventDefault();
      knock(L);
    });
    L.el.addEventListener('pointerdown', e => {
      if(!built || e.pointerType === 'touch' || isPhone() || e.button !== 0) return;
      drag = { L, id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: L.x, ly: L.y, moved: false, samples: [{ x: e.clientX, y: e.clientY, t: now() }] };
      L.el.setPointerCapture(e.pointerId);
    });
    L.el.addEventListener('pointermove', e => {
      if(!drag || drag.L !== L || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if(!drag.moved && Math.hypot(dx, dy) > 4){
        drag.moved = true;
        if(L.mode === 'home' || L.mode === 'rest' || L.mode === 'spring'){ drag.lx = L.x; drag.ly = L.y; }
        L.mode = 'drag';
        disturbed();
        if(C.seat === L) tumbleWith(L);
        kick();
      }
      if(drag.moved){
        L.x = drag.lx + dx; L.y = drag.ly + dy;
        L.r += (clamp(dx * 0.05, -25, 25) - L.r) * 0.2;
        drag.samples.push({ x: e.clientX, y: e.clientY, t: now() });
        if(drag.samples.length > 6) drag.samples.shift();
      }
    });
    const end = e => {
      if(!drag || drag.L !== L || e.pointerId !== drag.id) return;
      if(drag.moved){
        const s = drag.samples, a = s[0], b = s[s.length - 1], dt = Math.max(16, b.t - a.t) / 1000;
        L.vx = clamp((b.x - a.x) / dt, -2600, 2600);
        L.vy = clamp((b.y - a.y) / dt, -2600, 2600);
        L.vr = L.vx * 0.35;
        L.mode = 'fly';
        suppressClick = L;
        setTimeout(() => { if(suppressClick === L) suppressClick = null; }, 0);
        activity();
        kick();
      }
      drag = null;
    };
    L.el.addEventListener('pointerup', end);
    L.el.addEventListener('pointercancel', end);
  });

  // =====================================================================
  // wiring
  // =====================================================================
  let resizeT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      if(!built) return;
      measureChar();
      letters.forEach(L => { L.mode = 'home'; L.x = L.y = L.r = 0; applyLetter(L); });
      measureHomes();
      if(fixing){ fixRun++; fixing = false; }
      stopWalking(); releaseCursor(); cancelJump();
      homeRun++; returnAt = 0; held = null; press = null; C.fall = null; C.rot = 0;
      charEl.classList.remove('is-held', 'is-airborne');
      sitOn(homeLetter());          // back on the D, wherever it is now
      kick();
    }, 120);
  });
  document.addEventListener('visibilitychange', () => { if(!document.hidden) kick(); });
  if('IntersectionObserver' in window){
    new IntersectionObserver(entries => { heroVisible = entries[0].isIntersecting; if(heroVisible) kick(); }).observe(hero);
  }
  // Scrolled well past the hero mid-build: finish it so the nav is ready.
  window.addEventListener('scroll', () => {
    if(building && window.scrollY > heroH() * 0.5) finish(false);
  }, { passive: true });

  window.addEventListener('deskintro:revealed', () => { if(!built) build(); });
  window.addEventListener('deskintro:skip', () => { if(!built) finish(false); });

  function boot(){
    measureChar();
    if(html.classList.contains('intro-done')) finish(false);
  }
  if(document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(boot); else boot();
  if(!document.getElementById('deskIntro') && !built) finish(false);

  window.screenHero = { build, replay, finish: () => finish(false), say, think, goHome, LINES, TIMING, PHYS, SPRITE,
    state: () => ({ pose: C.pose, seat: C.seat && C.seat.ch, held: !!held, falling: !!C.fall, jumping: !!C.jump, walking: !!walk, fixing, returnIn: returnAt ? Math.round(returnAt - now()) : null }) };
})();
