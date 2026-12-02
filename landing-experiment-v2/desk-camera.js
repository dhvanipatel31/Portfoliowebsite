/* Landing experiment v2: miniature desk camera.
 *
 * Two flat photographs, one camera.
 *
 * Image 01 (desk-far) and Image 02 (desk-near) were not shot from the same
 * position: the far view looks at the iMac from roughly 45 degrees left and
 * above, the near view is almost head-on. A plain zoom on Image 01 can never
 * arrive at Image 02, so this script does not zoom an image. It moves a
 * camera, defined by where the iMac screen sits in the viewport:
 *
 *   size     grows exponentially (equal scroll = equal sense of approach)
 *   position drifts from the far framing to the near framing
 *   shape    turns from the far view's angled screen to the near view's
 *            head-on screen during the hand-off (reads as the camera
 *            swinging round to face the desk)
 *
 * Each photo is then mapped onto that screen quad with a projective transform
 * (CSS matrix3d). Because both photos are pinned to the same iMac at every
 * moment, the hand-off happens on a shared, steady anchor instead of a cut.
 *
 * Scroll progress is the only driver: reversible, pausable, and once the
 * track ends the page scrolls normally. Click or tap glides the scroll
 * position to the end of the track (never stacks if repeated).
 */
(function(){
  'use strict';

  var root = document.getElementById('deskCam');
  if(!root) return;
  var stage = root.querySelector('.desk-cam__stage');
  var far   = root.querySelector('.desk-cam__img--far');
  var near  = root.querySelector('.desk-cam__img--near');
  if(!stage || !far || !near) return;

  /* ---------- measured from the source images (image pixels) ----------
     The lit area of the iMac screen, corners TL, TR, BR, BL. */
  var FAR = {
    w: 1672, h: 941,
    quad: [[727.6, 326.6], [846.6, 301.0], [855.6, 394.0], [741.0, 424.0]]
  };
  var NEAR = {
    w: 1671, h: 941,
    quad: [[592.0, 67.0], [1250.5, 64.0], [1249.0, 410.0], [592.0, 405.0]]
  };
  // Whole setup in the far image (lamp to chair, monitor top to feet).
  var FAR_DESK = { x0: 612, y0: 288, x1: 1025, y1: 706 };

  /* ---------- choreography (all in eased camera time e, 0..1) ---------- */
  var TRAVEL_END = 0.94;    // p at which the camera arrives; the rest is a short hold
  var SWING      = [0.28, 0.82]; // screen turns from angled to head-on
  var NEAR_IN    = [0.40, 0.60]; // close-up fades in over the far photo
  var FAR_OUT    = [0.54, 0.78]; // far photo lingers briefly underneath so the
                                 // legs dissolve rather than cut; longer and its
                                 // chair (on the other side) reads as a ghost
  var WARP       = 0.7;     // how far each photo is bent toward the other's angle
  var FEATHER_X  = 8, FEATHER_Y = 10; // % soft edge on the close-up while small

  var reduceMotion = window.matchMedia &&
                     window.matchMedia('(prefers-reduced-motion: reduce)');
  function isReduced(){ return !!(reduceMotion && reduceMotion.matches); }

  /* ---------- small maths ---------- */
  function clamp01(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t){ return a + (b - a) * t; }
  function smooth(a, b, v){ var t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); }
  function easeInOutCubic(t){ return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeInOutSine(t){ return -(Math.cos(Math.PI * t) - 1) / 2; }

  function centroid(q){
    return [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4,
            (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4];
  }
  function area(q){ // shoelace
    var s = 0;
    for(var i = 0; i < 4; i++){ var a = q[i], b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }
  // Normalised shape: corners relative to centroid, divided by sqrt(area).
  function shapeOf(q){
    var c = centroid(q), k = Math.sqrt(area(q));
    return q.map(function(p){ return [(p[0] - c[0]) / k, (p[1] - c[1]) / k]; });
  }
  function lerpShape(a, b, t){
    return a.map(function(p, i){ return [lerp(p[0], b[i][0], t), lerp(p[1], b[i][1], t)]; });
  }
  function placeShape(shape, c, size){
    return shape.map(function(p){ return [c[0] + p[0] * size, c[1] + p[1] * size]; });
  }

  // Projective transform taking 4 src points onto 4 dst points, as matrix3d.
  function homography(src, dst){
    var A = [], i, j, k;
    for(i = 0; i < 4; i++){
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for(i = 0; i < 8; i++){ // Gaussian elimination, partial pivoting
      var piv = i;
      for(j = i + 1; j < 8; j++) if(Math.abs(A[j][i]) > Math.abs(A[piv][i])) piv = j;
      var t = A[i]; A[i] = A[piv]; A[piv] = t;
      for(j = i + 1; j < 8; j++){
        var f = A[j][i] / A[i][i];
        for(k = i; k < 9; k++) A[j][k] -= f * A[i][k];
      }
    }
    var h = new Array(8);
    for(i = 7; i >= 0; i--){
      var s = A[i][8];
      for(j = i + 1; j < 8; j++) s -= A[i][j] * h[j];
      h[i] = s / A[i][i];
    }
    return 'matrix3d(' + [h[0], h[3], 0, h[6],
                          h[1], h[4], 0, h[7],
                          0, 0, 1, 0,
                          h[2], h[5], 0, 1].map(function(n){ return +n.toFixed(9); }).join(',') + ')';
  }

  /* ---------- layout (recomputed on resize) ---------- */
  var L = null;
  function layout(){
    var vw = stage.clientWidth, vh = stage.clientHeight;
    var vc = [vw / 2, vh / 2];

    // Opening shot: Image 01 centred and contained, exactly as composed.
    // On narrow portrait screens "contain" would make the desk a speck, so
    // allow it to grow until the desk spans ~62% of the width (the backdrop
    // is plain white, so the photo's own edges stay invisible).
    var contain0 = Math.min(vw / FAR.w, vh / FAR.h);
    var deskW = FAR_DESK.x1 - FAR_DESK.x0, deskH = FAR_DESK.y1 - FAR_DESK.y0;
    var s0 = Math.max(contain0, Math.min(vw * 0.62 / deskW, vh * 0.42 / deskH));
    var startQuad = FAR.quad.map(function(p){
      return [vc[0] + (p[0] - FAR.w / 2) * s0, vc[1] + (p[1] - FAR.h / 2) * s0];
    });

    // Closing shot: Image 02 centred and contained, nothing cropped.
    var sE = Math.min(vw / NEAR.w, vh / NEAR.h);
    var endQuad = NEAR.quad.map(function(p){
      return [vc[0] + (p[0] - NEAR.w / 2) * sE, vc[1] + (p[1] - NEAR.h / 2) * sE];
    });

    var c0 = centroid(startQuad), cE = centroid(endQuad);
    var S0 = Math.sqrt(area(startQuad)), SE = Math.sqrt(area(endQuad));

    // Keep a soft edge at the end only where the close-up's own crop
    // sits inside the viewport (wider than 16:9 → sides, narrower → bottom).
    var ar = vw / vh, nearAr = NEAR.w / NEAR.h;
    L = {
      vc: vc, S0: S0, SE: SE,
      o0: [(c0[0] - vc[0]) / S0, (c0[1] - vc[1]) / S0],
      oE: [(cE[0] - vc[0]) / SE, (cE[1] - vc[1]) / SE],
      shapeFar: shapeOf(FAR.quad),
      shapeNear: shapeOf(NEAR.quad),
      endFx: ar > nearAr * 1.01 ? 3 : 0,
      endFy: ar < nearAr * 0.99 ? 5 : 0
    };
  }

  /* ---------- render one camera state ---------- */
  var nearReady = false, farReady = false;
  function render(e, p){
    var size = L.S0 * Math.pow(L.SE / L.S0, e);
    var o = [lerp(L.o0[0], L.oE[0], e), lerp(L.o0[1], L.oE[1], e)];
    var c = [L.vc[0] + o[0] * size, L.vc[1] + o[1] * size];
    var k = smooth(SWING[0], SWING[1], e);

    var farShape  = lerpShape(L.shapeFar, L.shapeNear, WARP * k);
    var nearShape = lerpShape(L.shapeNear, L.shapeFar, WARP * (1 - k));

    var nearA = nearReady ? smooth(NEAR_IN[0], NEAR_IN[1], e) : 0;
    var farA  = nearReady ? 1 - smooth(FAR_OUT[0], FAR_OUT[1], e) : 1;

    if(farA > 0.001){
      far.style.transform = homography(FAR.quad, placeShape(farShape, c, size));
    }
    if(nearA > 0.001){
      near.style.transform = homography(NEAR.quad, placeShape(nearShape, c, size));
      var f = smooth(0.62, 1, e);
      near.style.setProperty('--fx', lerp(FEATHER_X, L.endFx, f).toFixed(2) + '%');
      near.style.setProperty('--fy', lerp(FEATHER_Y, L.endFy, f).toFixed(2) + '%');
    }
    if(farReady) far.style.opacity = farA.toFixed(4);
    near.style.opacity = nearA.toFixed(4);
    root.style.setProperty('--hint', (1 - smooth(0, 0.05, p)).toFixed(3));
    root.classList.toggle('is-done', p > 0.97);
  }

  // Reduced motion: two still compositions, a CSS fade between them.
  function renderReduced(p){
    var showNear = p > 0.5 && nearReady;
    var c0 = [L.vc[0] + L.o0[0] * L.S0, L.vc[1] + L.o0[1] * L.S0];
    var cE = [L.vc[0] + L.oE[0] * L.SE, L.vc[1] + L.oE[1] * L.SE];
    far.style.transform  = homography(FAR.quad, placeShape(L.shapeFar, c0, L.S0));
    near.style.transform = homography(NEAR.quad, placeShape(L.shapeNear, cE, L.SE));
    near.style.setProperty('--fx', L.endFx + '%');
    near.style.setProperty('--fy', L.endFy + '%');
    if(farReady) far.style.opacity = showNear ? '0' : '1';
    near.style.opacity = showNear ? '1' : '0';
    root.style.setProperty('--hint', p > 0.05 ? '0' : '1');
    root.classList.toggle('is-done', p > 0.97);
  }

  /* ---------- scroll → progress, with a little inertia ---------- */
  function targetProgress(){
    var top = root.getBoundingClientRect().top;
    var travel = root.offsetHeight - stage.clientHeight;
    return travel > 0 ? clamp01(-top / travel) : 0;
  }

  var current = 0, target = 0, last = 0, rafId = 0, dirty = true;
  var TAU = 0.11; // seconds; how quickly the camera catches the scroll

  function frame(now){
    rafId = 0;
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    target = targetProgress();

    if(isReduced()){
      current = target;
      renderReduced(current);
      dirty = false;
      last = 0;
      return;
    }

    var diff = target - current;
    if(Math.abs(diff) < 0.0004) current = target;
    else current += diff * (1 - Math.exp(-dt / TAU));

    render(easeInOutCubic(clamp01(current / TRAVEL_END)), current);
    dirty = false;

    if(current !== target) rafId = requestAnimationFrame(frame);
    else last = 0;
  }
  function kick(){ if(!rafId) rafId = requestAnimationFrame(frame); }

  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', function(){ layout(); kick(); });
  if(reduceMotion && reduceMotion.addEventListener){
    reduceMotion.addEventListener('change', function(){ layout(); kick(); });
  }

  /* ---------- click / tap: glide to the close composition ---------- */
  var glide = null;
  function trackEndY(){
    var rect = root.getBoundingClientRect();
    return window.scrollY + rect.top + root.offsetHeight - stage.clientHeight;
  }
  function stopGlide(){ if(glide){ cancelAnimationFrame(glide.raf); glide = null; } }

  root.addEventListener('click', function(){
    if(glide) return;                  // already travelling: ignore repeats
    var p = targetProgress();
    if(p > 0.97) return;               // already there
    var from = window.scrollY, to = trackEndY();
    if(isReduced()){ window.scrollTo({ top: to, behavior: 'instant' }); return; }
    var dur = 900 + 2300 * (1 - p);    // full journey ≈ 3.2s, shorter if part-way
    var t0 = performance.now();
    glide = { raf: 0 };
    (function step(now){
      var t = clamp01((now - t0) / dur);
      window.scrollTo({ top: lerp(from, to, easeInOutSine(t)), behavior: 'instant' });
      if(t < 1 && glide) glide.raf = requestAnimationFrame(step);
      else glide = null;
    })(t0);
  });
  // The visitor taking control again always wins over the glide.
  ['wheel', 'touchstart', 'keydown'].forEach(function(type){
    window.addEventListener(type, stopGlide, { passive: true });
  });

  /* ---------- boot: show nothing until the photos are decoded ---------- */
  function decoded(img){
    if(img.decode) return img.decode().catch(function(){});
    return new Promise(function(res){
      if(img.complete) res(); else { img.onload = res; img.onerror = res; }
    });
  }
  // ?debug: expose a hook to freeze the camera at an exact progress for QA.
  if(/[?&]debug\b/.test(location.search)){
    window.__deskCam = function(p){
      cancelAnimationFrame(rafId); rafId = 0;
      layout(); current = target = p;
      render(easeInOutCubic(clamp01(p / TRAVEL_END)), p);
    };
  }

  layout();
  render(0, 0);
  decoded(far).then(function(){
    farReady = true;
    far.style.opacity = '1';
    root.classList.add('is-ready');
    kick();
  });
  decoded(near).then(function(){ nearReady = true; kick(); });
})();
