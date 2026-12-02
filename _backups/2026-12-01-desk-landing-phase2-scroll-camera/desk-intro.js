// Homepage landing: a scroll-driven camera from the desk into the iMac screen.
//
// The section (#deskIntro) is tall and its stage is sticky, so the scene
// stays pinned while the visitor scrolls through it. Scroll position is the
// only source of truth: it is turned into camera progress (0 = the desk as
// laid out by desk-intro.css, 1 = the iMac screen filling the viewport), so
// scrolling back up reverses the same move. The next section can only arrive
// once the section's scroll distance is used up, i.e. after the camera is in.
//
// The camera is defined by where the iMac screen sits on screen. Its size
// grows exponentially (equal scroll = equal sense of approach), its centre
// travels to the middle of the viewport, and its shape turns from the far
// render's angled screen to a head-on rectangle, which reads as the camera
// swinging round to face the monitor. The desk render is mapped onto that
// screen quad with a projective transform (CSS matrix3d). A sharper render
// of the same iMac is pinned to the same screen plane and fades in once the
// far render would start to look soft.
//
// Click/tap does not have its own animation: it glides the page's scroll
// position, so it plays exactly the same camera. Any wheel, touch or key
// input stops a glide where it is.
//
// For later phases: --desk-progress on the root, data-stage, and the events
// deskintro:progress { progress } and deskintro:stage { index, id, from }.
// QA from the console: deskIntro.progress, deskIntro.goTo(0..1).
(function(){
  const root = document.getElementById('deskIntro');
  if(!root) return;
  const stage = root.querySelector('.desk-intro__stage');
  const frame = root.querySelector('.desk-intro__frame');
  const imac  = root.querySelector('.desk-intro__imac');
  if(!stage || !frame || !imac) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- measured from the renders (image pixels) ----------
  // Lit screen area, corners TL, TR, BR, BL.
  const FAR_W = 1672;
  const FAR_QUAD  = [[727.6, 326.6], [846.6, 301.0], [855.6, 394.0], [741.0, 424.0]];
  // The same screen in imac-near.webp (710 x 458 crop of the close-up render).
  const IMAC_QUAD = [[26, 29], [684.5, 26], [683, 372], [26, 367]];
  const SCREEN_ASPECT = 658 / 342;

  // ---------- choreography ----------
  const TRAVEL_END = 0.92;        // share of the scroll distance used by the camera; the rest is a short hold
  const SWING = [0.3, 0.95];      // camera turns to face the screen over this part of the move
  const SHARP_IN = [1.6, 3.2];    // zoom range over which the sharper iMac fades in
  const OVERSCAN = 1.03;          // final screen slightly larger than the viewport: no edges left
  const STAGES = [                // named points along the move, for later phases
    { id: 'desk',     at: 0 },
    { id: 'approach', at: 0.01 },
    { id: 'monitor',  at: 0.5 },
    { id: 'screen',   at: 0.999 },
  ];

  // ---------- small maths ----------
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeInOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2;
  const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const centroid = q => [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4];
  function area(q){
    let s = 0;
    for(let i = 0; i < 4; i++){ const a = q[i], b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }
  // Corners relative to the centroid, divided by sqrt(area): shape without size.
  function shapeOf(q){
    const c = centroid(q), k = Math.sqrt(area(q));
    return q.map(p => [(p[0] - c[0]) / k, (p[1] - c[1]) / k]);
  }
  const scaleQuad = (q, k, dx = 0, dy = 0) => q.map(p => [p[0] * k + dx, p[1] * k + dy]);

  // Projective transform taking 4 src points onto 4 dst points, as matrix3d.
  function homography(src, dst){
    const A = [];
    for(let i = 0; i < 4; i++){
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for(let i = 0; i < 8; i++){
      let piv = i;
      for(let j = i + 1; j < 8; j++) if(Math.abs(A[j][i]) > Math.abs(A[piv][i])) piv = j;
      [A[i], A[piv]] = [A[piv], A[i]];
      for(let j = i + 1; j < 8; j++){
        const f = A[j][i] / A[i][i];
        for(let k = i; k < 9; k++) A[j][k] -= f * A[i][k];
      }
    }
    const h = new Array(8);
    for(let i = 7; i >= 0; i--){
      let s = A[i][8];
      for(let j = i + 1; j < 8; j++) s -= A[i][j] * h[j];
      h[i] = s / A[i][i];
    }
    return 'matrix3d(' + [h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, 1]
      .map(n => +n.toFixed(9)).join(',') + ')';
  }

  // ---------- layout (on load and resize) ----------
  let L = null, trackTop = 0, trackLen = 1;
  function measure(){
    const prev = frame.style.transform;
    frame.style.transform = '';
    const vw = stage.clientWidth, vh = stage.clientHeight;
    const fx = frame.offsetLeft, fy = frame.offsetTop;
    const k0 = frame.offsetWidth / FAR_W;
    frame.style.transform = prev;

    const local = scaleQuad(FAR_QUAD, k0);           // screen in the frame's own coordinates
    const rest  = scaleQuad(FAR_QUAD, k0, fx, fy);   // ... and on the stage, at rest
    const w1 = Math.max(vw, vh * SCREEN_ASPECT) * OVERSCAN, h1 = w1 / SCREEN_ASPECT;
    const rect = [[-w1 / 2, -h1 / 2], [w1 / 2, -h1 / 2], [w1 / 2, h1 / 2], [-w1 / 2, h1 / 2]];
    L = {
      fx, fy, local,
      c0: centroid(rest), c1: [vw / 2, vh / 2],
      S0: Math.sqrt(area(rest)), S1: Math.sqrt(w1 * h1),
      shape0: shapeOf(rest), shape1: shapeOf(rect),
    };
    // The sharp iMac sits on the far iMac's screen plane, inside the frame.
    imac.style.transform = homography(IMAC_QUAD, local);

    trackTop = root.getBoundingClientRect().top + window.scrollY;
    trackLen = Math.max(1, root.offsetHeight - vh);
  }

  // ---------- camera ----------
  function render(p){
    const t = clamp01(p / TRAVEL_END);
    if(t <= 0){
      frame.style.transform = '';                     // exact CSS layout at rest
      imac.style.opacity = 0;
      return;
    }
    // Mostly sine-eased (gentle start and arrival), part linear so the very
    // first scroll already moves the camera noticeably.
    const e = t * 0.35 + easeInOutSine(t) * 0.65;
    const S = L.S0 * Math.pow(L.S1 / L.S0, e);
    const u = (S - L.S0) / (L.S1 - L.S0);             // zoom about a fixed point: physical dolly
    const c = [lerp(L.c0[0], L.c1[0], u), lerp(L.c0[1], L.c1[1], u)];
    const w = smooth(SWING[0], SWING[1], e);
    const quad = L.shape0.map((q, i) => [
      c[0] - L.fx + lerp(q[0], L.shape1[i][0], w) * S,
      c[1] - L.fy + lerp(q[1], L.shape1[i][1], w) * S,
    ]);
    frame.style.transform = homography(L.local, quad);
    imac.style.opacity = smooth(SHARP_IN[0], SHARP_IN[1], S / L.S0).toFixed(3);
  }

  // ---------- scroll -> progress ----------
  // The camera eases towards the scroll position, which smooths notchy
  // mouse wheels without adding noticeable lag; trackpads and touch are
  // already smooth and pass straight through.
  let target = 0, cur = 0, running = false, lastT = 0, stageIndex = 0, reported = -1;
  const scrollProgress = () => clamp01((window.scrollY - trackTop) / trackLen);

  function tick(now){
    const dt = Math.min(64, now - (lastT || now)); lastT = now;
    stepGlide(now);
    target = scrollProgress();
    cur = glide ? target : cur + (target - cur) * (1 - Math.exp(-dt / 60));
    if(Math.abs(target - cur) < 0.0004) cur = target;
    render(cur);
    report(cur);
    if(glide || cur !== target) requestAnimationFrame(tick);
    else { running = false; lastT = 0; }
  }
  function wake(){
    if(running) return;
    running = true; requestAnimationFrame(tick);
  }

  function report(p){
    root.classList.toggle('is-moving', p > 0.002);
    const r = Math.round(p * 1000) / 1000;
    if(r !== reported){
      reported = r;
      root.style.setProperty('--desk-progress', r);
      root.dispatchEvent(new CustomEvent('deskintro:progress', { detail: { progress: r } }));
    }
    const t = clamp01(p / TRAVEL_END);
    let i = 0;
    while(i < STAGES.length - 1 && t >= STAGES[i + 1].at) i++;
    if(i !== stageIndex){
      const from = stageIndex; stageIndex = i;
      root.dataset.stage = STAGES[i].id;
      root.dispatchEvent(new CustomEvent('deskintro:stage', { detail: { index: i, id: STAGES[i].id, from } }));
    }
  }

  // ---------- click / tap: glide the scroll position ----------
  let glide = null;
  function glideTo(y, dur){
    const from = window.scrollY;
    if(Math.abs(y - from) < 1) return;
    glide = { from, to: y, start: performance.now(), dur: reduceMotion ? 1 : dur };
    wake();
  }
  function stepGlide(now){
    if(!glide) return;
    const t = clamp01((now - glide.start) / glide.dur);
    window.scrollTo({ top: glide.from + (glide.to - glide.from) * easeInOutCubic(t), behavior: 'instant' });
    if(t >= 1) glide = null;
  }
  ['wheel', 'touchstart'].forEach(type =>
    window.addEventListener(type, () => { glide = null; }, { passive: true }));
  window.addEventListener('keydown', () => { glide = null; });

  const cameraEnd = () => trackTop + trackLen * TRAVEL_END;
  function goTo(p){                                   // p: camera progress 0..1
    const y = trackTop + trackLen * TRAVEL_END * clamp01(p);
    glideTo(y, 700 + 2300 * Math.abs(clamp01(p) - clamp01(scrollProgress() / TRAVEL_END)));
  }
  stage.addEventListener('click', e => {
    if(e.target.closest('a, button')) return;
    if(window.scrollY < cameraEnd() - 2) goTo(1);    // into the screen
    else glideTo(trackTop + trackLen + 1, 900);      // already in: on to the portfolio
  });

  // ---------- boot ----------
  root.classList.add('is-live');
  root.dataset.stage = STAGES[0].id;
  measure();
  cur = target = scrollProgress();
  render(cur);
  report(cur);
  setTimeout(() => root.classList.add('show-hint'), 600);
  window.addEventListener('scroll', wake, { passive: true });
  let resizeT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { measure(); render(cur); wake(); }, 60);
  });
  window.addEventListener('load', () => { measure(); render(cur); wake(); });

  window.deskIntro = {
    get progress(){ return clamp01(cur / TRAVEL_END); },
    get stage(){ return STAGES[stageIndex].id; },
    stages: STAGES.map(s => s.id),
    goTo,
    _render(p){ render(clamp01(p) * TRAVEL_END); },   // QA: freeze the camera without scrolling
  };
})();
