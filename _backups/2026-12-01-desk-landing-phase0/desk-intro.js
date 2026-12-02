// Homepage landing: the desk camera (see desk-intro.css).
//
// The camera move is a real dolly from the reference video, extracted into
// 130 still frames (assets/desk-intro/lg|sm/000-129.webp). Scroll position
// is the single source of truth: it picks which frame is painted onto the
// canvas, so scrolling back up plays the camera backwards. The intro
// "autoplay" and the click/tap steps do not run their own animation; they
// glide the page's scroll position, so every input drives the same camera
// and nothing can fight over it. Any wheel, touch, key or mouse press cancels
// a glide on the spot and hands control back to the visitor.
//
// QA: add ?debug to the URL for window.__deskIntro(p), which freezes the
// camera at progress p (0-1) without scrolling.
(function(){
  const root = document.getElementById('deskIntro');
  if(!root) return;
  const stage  = root.querySelector('.desk-intro__stage');
  const canvas = root.querySelector('.desk-intro__canvas');
  const hintText = root.querySelector('.desk-intro__hint-text');
  const skip   = root.querySelector('.desk-intro__skip');
  const ctx = canvas.getContext('2d', { alpha: false });
  if(!ctx) return;

  const COUNT = 130, IMG_W = 1920, IMG_H = 1080;
  const HOLD = 0.14;                       // last share of the track rests on the iMac
  const STOPS = [0, 0.3, 0.56, 0.8, 1];    // click/tap steps: the five camera stages
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Per frame: [focusX, focusY, boxW, boxH, s], all as fractions of the frame.
  // Measured from the footage (the iMac screen's position and size per frame).
  // focus = where to keep the camera centred; box = what has to stay in view
  // on narrow screens (whole desk at the start, iMac at the end); s = how far
  // the footage has zoomed in, 0 to 1, used to pace the narrow-screen framing.
  const TRACK = [
    [0.5005,0.5334,0.2625,0.4593,0],[0.5003,0.5336,0.2625,0.4593,0],[0.4998,0.5338,0.2625,0.4593,0],[0.4994,0.5317,0.2625,0.4593,0],[0.4989,0.5296,0.2625,0.4593,0],
    [0.4982,0.5276,0.2625,0.4593,0],[0.4975,0.5255,0.2625,0.4593,0],[0.4968,0.5257,0.2625,0.4593,0],[0.4959,0.5259,0.2625,0.4593,0],[0.4952,0.5261,0.2625,0.4593,0],
    [0.4945,0.5241,0.2625,0.4593,0],[0.4938,0.522,0.2625,0.4593,0],[0.4932,0.5222,0.2625,0.4593,0],[0.4922,0.5226,0.2625,0.4593,0],[0.4915,0.523,0.2625,0.4593,0],
    [0.4908,0.5233,0.2625,0.4593,0],[0.4899,0.5235,0.2625,0.4593,0],[0.4892,0.5239,0.2625,0.4593,0],[0.4885,0.5243,0.2625,0.4593,0],[0.4876,0.5245,0.2625,0.4593,0],
    [0.4869,0.5247,0.2625,0.4593,0],[0.4863,0.5254,0.2633,0.46,0.0027],[0.4869,0.5262,0.266,0.4627,0.0126],[0.4873,0.5269,0.2683,0.4649,0.0206],[0.4876,0.5278,0.2705,0.467,0.0284],
    [0.488,0.5289,0.2727,0.4691,0.0362],[0.4882,0.5299,0.2752,0.4715,0.0447],[0.4884,0.5306,0.2777,0.4738,0.0532],[0.4888,0.5315,0.2801,0.4761,0.0615],[0.489,0.5324,0.2825,0.4784,0.0697],
    [0.4895,0.5331,0.285,0.4807,0.0778],[0.4898,0.5342,0.2876,0.4831,0.0866],[0.49,0.5351,0.29,0.4854,0.0945],[0.49,0.536,0.2927,0.4878,0.103],[0.4905,0.5369,0.2955,0.4905,0.1123],
    [0.4911,0.5379,0.2984,0.4931,0.1214],[0.4914,0.5387,0.301,0.4955,0.1296],[0.4915,0.5396,0.3036,0.4978,0.1378],[0.4919,0.5405,0.3064,0.5004,0.1466],[0.4923,0.5412,0.3093,0.5029,0.1552],
    [0.4926,0.5418,0.3118,0.5053,0.1631],[0.493,0.5426,0.3146,0.5078,0.1715],[0.4934,0.5434,0.3174,0.5102,0.1799],[0.4936,0.5438,0.32,0.5125,0.1875],[0.494,0.5444,0.3227,0.515,0.1956],
    [0.4947,0.5452,0.3257,0.5176,0.2043],[0.4953,0.5458,0.3285,0.52,0.2123],[0.496,0.5466,0.3314,0.5226,0.2208],[0.4965,0.5474,0.3344,0.5252,0.2292],[0.4972,0.5479,0.3373,0.5277,0.2375],
    [0.4979,0.5488,0.3407,0.5307,0.247],[0.4986,0.5493,0.3436,0.5332,0.255],[0.4992,0.55,0.3468,0.5359,0.2636],[0.4998,0.5506,0.3499,0.5385,0.2721],[0.5001,0.5511,0.353,0.5412,0.2805],
    [0.5008,0.5514,0.3563,0.544,0.2894],[0.5012,0.5515,0.3596,0.5468,0.2981],[0.502,0.552,0.3631,0.5497,0.3073],[0.5025,0.5525,0.3666,0.5527,0.3164],[0.5032,0.5527,0.3699,0.5554,0.3248],
    [0.5039,0.553,0.3738,0.5586,0.3348],[0.5047,0.5533,0.3779,0.562,0.3451],[0.5053,0.5536,0.382,0.5654,0.3553],[0.5061,0.554,0.3859,0.5685,0.3648],[0.5066,0.5544,0.3897,0.5717,0.3742],
    [0.5073,0.5548,0.3935,0.5748,0.3835],[0.5075,0.5547,0.3973,0.5778,0.3926],[0.5082,0.5549,0.4016,0.5812,0.4026],[0.5086,0.5547,0.4056,0.5844,0.412],[0.5094,0.5548,0.41,0.5879,0.4222],
    [0.5101,0.5549,0.4143,0.5914,0.4322],[0.5108,0.5551,0.4185,0.5947,0.4417],[0.5114,0.5549,0.423,0.5982,0.4519],[0.5122,0.5549,0.4278,0.6019,0.4624],[0.5127,0.5547,0.4325,0.6056,0.4728],
    [0.5133,0.5546,0.4374,0.6094,0.4835],[0.5135,0.5544,0.442,0.613,0.4935],[0.5138,0.5543,0.4473,0.617,0.5047],[0.5139,0.5543,0.4525,0.621,0.5157],[0.5138,0.554,0.4577,0.6249,0.5266],
    [0.5138,0.5535,0.4633,0.6291,0.538],[0.5138,0.5532,0.4686,0.6331,0.5489],[0.5138,0.553,0.4742,0.6373,0.56],[0.5135,0.5527,0.4799,0.6415,0.5713],[0.5135,0.5522,0.4857,0.6458,0.5828],
    [0.5138,0.5516,0.4921,0.6505,0.5952],[0.514,0.5511,0.4985,0.6552,0.6074],[0.5143,0.5504,0.5052,0.66,0.6201],[0.5143,0.5498,0.5115,0.6646,0.6319],[0.5142,0.5491,0.5176,0.669,0.6431],
    [0.5144,0.5482,0.5241,0.6736,0.6548],[0.514,0.5472,0.5305,0.6781,0.6662],[0.5141,0.5466,0.5368,0.6826,0.6775],[0.5139,0.5458,0.5433,0.6872,0.689],[0.5138,0.5448,0.5498,0.6917,0.7002],
    [0.5145,0.5437,0.5567,0.6964,0.7119],[0.5147,0.5425,0.5633,0.701,0.7231],[0.5152,0.5414,0.5702,0.7058,0.7347],[0.5156,0.5401,0.5769,0.7104,0.7458],[0.5157,0.5389,0.5836,0.7149,0.7567],
    [0.5162,0.5376,0.5906,0.7197,0.768],[0.5164,0.536,0.5975,0.7243,0.7789],[0.5171,0.5347,0.6046,0.729,0.7901],[0.5175,0.5332,0.6117,0.7338,0.8012],[0.5172,0.5315,0.6187,0.7384,0.812],
    [0.5171,0.53,0.6258,0.7431,0.8228],[0.5172,0.528,0.6328,0.7477,0.8333],[0.5172,0.5264,0.6398,0.7522,0.8437],[0.5167,0.5247,0.6465,0.7566,0.8536],[0.5165,0.5227,0.6536,0.7612,0.864],
    [0.5167,0.5205,0.661,0.766,0.8746],[0.5167,0.5183,0.668,0.7704,0.8846],[0.5162,0.5161,0.675,0.7749,0.8945],[0.5161,0.5141,0.6818,0.7792,0.9039],[0.5159,0.5119,0.6884,0.7834,0.9131],
    [0.5156,0.5099,0.6948,0.7874,0.9218],[0.515,0.5076,0.7012,0.7914,0.9305],[0.5149,0.5053,0.7075,0.7954,0.939],[0.5146,0.5034,0.7133,0.799,0.9468],[0.5142,0.5015,0.7188,0.8024,0.954],
    [0.514,0.4993,0.7241,0.8056,0.961],[0.5135,0.4979,0.7289,0.8086,0.9672],[0.513,0.4959,0.7335,0.8114,0.9732],[0.5125,0.4943,0.7375,0.8138,0.9783],[0.5118,0.4929,0.7411,0.816,0.9829],
    [0.5116,0.4917,0.7443,0.818,0.987],[0.5115,0.4904,0.7474,0.8199,0.991],[0.5117,0.4892,0.75,0.8215,0.9943],[0.5117,0.4881,0.7525,0.823,0.9973],[0.5118,0.4873,0.7546,0.8242,1]
  ];

  // ---------- frames ----------
  // Portrait screens enlarge the middle of the frame, so they always get the
  // 1920px set; small low-density landscape screens get the 1280px set.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const large = window.innerWidth < window.innerHeight * 1.3 || window.innerWidth * dpr > 1400;
  const dir = 'assets/desk-intro/' + (large ? 'lg' : 'sm') + '/';
  const frames = new Array(COUNT);
  const ready = new Uint8Array(COUNT);
  let loadedCount = 0;

  // Coarse-to-fine order: the first, last and every 16th frame arrive first,
  // so a fast scroll on a slow connection still shows the right part of the
  // move (from the nearest loaded frame) while the rest fill in.
  const order = [];
  const seen = new Uint8Array(COUNT);
  [0, COUNT - 1].concat([16, 8, 4, 2, 1].flatMap(step => {
    const list = []; for(let i = 0; i < COUNT; i += step) list.push(i); return list;
  })).forEach(i => { if(!seen[i]){ seen[i] = 1; order.push(i); } });

  order.forEach(i => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      ready[i] = 1; loadedCount++;
      // Repaint if this is closer to what should be on screen than what is.
      if(i === Math.round(cur) || shown !== Math.round(cur)) requestDraw();
    };
    img.src = dir + String(i).padStart(3, '0') + '.webp';
    frames[i] = img;
  });

  function nearestReady(i){
    if(ready[i]) return i;
    for(let d = 1; d < COUNT; d++){
      if(i - d >= 0 && ready[i - d]) return i - d;
      if(i + d < COUNT && ready[i + d]) return i + d;
    }
    return -1;
  }

  // ---------- geometry ----------
  let W = 0, H = 0, trackTop = 0, trackLen = 1;
  function measure(){
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    trackTop = root.getBoundingClientRect().top + window.scrollY;
    trackLen = Math.max(1, root.offsetHeight - H);
  }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const scrollForCamera = p => trackTop + p * (1 - HOLD) * trackLen;
  const sectionEnd = () => trackTop + root.offsetHeight;
  function cameraFromScroll(){
    return clamp01((window.scrollY - trackTop) / ((1 - HOLD) * trackLen));
  }

  // Where to put the frame. Wide screens: cover the stage like the original
  // footage, cropping around the focus point. Narrow screens: a 16:9 frame
  // cannot cover a phone without losing the iMac, so the frame is scaled to
  // keep the box in view (desk first, iMac last) and its cut edges dissolve
  // into the white backdrop.
  function layout(i){
    const t = TRACK[i];
    if(W / H >= 1.3){
      const sc = Math.max(W / IMG_W, H / IMG_H);
      const dw = IMG_W * sc, dh = IMG_H * sc;
      const x = Math.min(0, Math.max(W - dw, W / 2 - t[0] * dw));
      const y = Math.min(0, Math.max(H - dh, H / 2 - t[1] * dh));
      return { x, y, dw, dh, feather: false };
    }
    const fill = 0.62 + (0.94 - 0.62) * t[4];
    const sc = Math.min(W * fill / (t[2] * IMG_W), H * 0.7 / (t[3] * IMG_H));
    const dw = IMG_W * sc, dh = IMG_H * sc;
    return { x: W / 2 - t[0] * dw, y: H * 0.5 - t[1] * dh, dw, dh, feather: true };
  }

  function featherEdge(x0, y0, x1, y1, rx, ry, rw, rh){
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }

  // ---------- painting ----------
  let cur = 0;         // displayed camera position, in frames (eased)
  let shown = -1;      // frame index currently on the canvas
  let painted = false;
  function draw(){
    const want = Math.round(cur);
    const i = nearestReady(want);
    if(i < 0) return;
    const L = layout(want);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(frames[i], L.x, L.y, L.dw, L.dh);
    if(L.feather){
      const f = Math.min(L.dw, L.dh) * 0.14;
      const r = L.x + L.dw, b = L.y + L.dh;
      if(L.x > -1)  featherEdge(L.x, 0, L.x + f, 0, L.x - 1, L.y - 1, f + 1, L.dh + 2);
      if(r < W + 1) featherEdge(r, 0, r - f, 0, r - f, L.y - 1, f + 1, L.dh + 2);
      if(L.y > -1)  featherEdge(0, L.y, 0, L.y + f, L.x - 1, L.y - 1, L.dw + 2, f + 1);
      if(b < H + 1) featherEdge(0, b, 0, b - f, L.x - 1, b - f, L.dw + 2, f + 1);
    }
    shown = i;
    if(!painted){ painted = true; root.classList.add('is-painted'); }
  }

  let drawQueued = false;
  function requestDraw(){
    if(drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(() => { drawQueued = false; draw(); });
  }

  // ---------- camera loop ----------
  // Scroll sets the target; the displayed camera eases towards it, which
  // smooths out notchy mouse wheels without adding noticeable lag.
  let target = 0, running = false, lastT = 0;
  function tick(now){
    const raw = now - (lastT || now); lastT = now;
    const dt = Math.min(64, raw);
    stepGlide(Math.min(250, raw));   // hidden tabs get no frames at all, so this never jumps
    target = cameraFromScroll() * (COUNT - 1);
    if(glide){ cur = target; }
    else { cur += (target - cur) * (1 - Math.exp(-dt / 70)); }
    if(Math.abs(target - cur) < 0.02) cur = target;
    if(Math.round(cur) !== shown) draw();
    updateUi();
    if(glide || cur !== target){ requestAnimationFrame(tick); }
    else { running = false; lastT = 0; }
  }
  function wake(){
    if(running) return;
    running = true; requestAnimationFrame(tick);
  }

  // ---------- glides (autoplay, click steps, skip) ----------
  let glide = null;
  const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeInOutSine  = t => -(Math.cos(Math.PI * t) - 1) / 2;
  function glideTo(y, dur, ease){
    const from = window.scrollY;
    if(Math.abs(y - from) < 1) return;
    glide = { from, to: y, elapsed: 0, dur: reduceMotion ? Math.min(dur, 400) : dur, ease };
    root.classList.add('is-gliding');
    wake();
  }
  // Glides advance by frame time, not wall-clock time, so a backgrounded tab
  // resumes the move where it paused instead of jumping to the end.
  function stepGlide(dt){
    if(!glide) return;
    glide.elapsed += dt;
    const t = clamp01(glide.elapsed / glide.dur);
    window.scrollTo({ top: glide.from + (glide.to - glide.from) * glide.ease(t), behavior: 'instant' });
    if(t >= 1) endGlide();
  }
  function endGlide(){
    glide = null;
    root.classList.remove('is-gliding', 'is-autoplay');
  }
  // The visitor always wins: any real input stops a glide where it is.
  ['wheel', 'touchstart', 'mousedown'].forEach(type =>
    window.addEventListener(type, () => { if(glide) endGlide(); }, { passive: true }));
  window.addEventListener('keydown', e => {
    if(glide && !e.metaKey && !e.ctrlKey && !e.altKey) endGlide();
  });

  // Click or tap the stage: glide to the next camera stage. On the iMac,
  // the next tap carries on into the portfolio.
  stage.addEventListener('click', e => {
    if(e.target.closest('a, button')) return;
    const p = cameraFromScroll();
    const next = STOPS.find(s => s > p + 0.02);
    if(next === undefined){
      glideTo(sectionEnd(), 1100, easeInOutCubic);
    } else {
      glideTo(scrollForCamera(next), 900 + 1400 * (next - p), easeInOutCubic);
    }
  });
  skip.addEventListener('click', () => glideTo(sectionEnd(), 1000, easeInOutCubic));

  // ---------- hint ----------
  let hintState = '';
  function updateUi(){
    const p = cameraFromScroll();
    const state = p >= 0.995 ? 'end' : 'start';
    if(state === hintState) return;
    hintState = state;
    hintText.textContent = state === 'end' ? 'Scroll to see my work' : 'Scroll or tap to step closer';
    root.classList.toggle('is-at-desk', state === 'end');
  }

  // ---------- intro autoplay ----------
  // Plays the whole approach once on a fresh visit to the top of the page.
  // Skipped when the page opens mid-way (reload, back button, #about link)
  // or the visitor prefers reduced motion; scrolling works the same either way.
  function startAutoplay(){
    if(reduceMotion || location.hash || window.scrollY > 4) return;
    if(document.visibilityState !== 'visible'){
      // Opened in a background tab: wait until the visitor actually looks.
      document.addEventListener('visibilitychange', startAutoplay, { once: true });
      return;
    }
    const begin = performance.now();
    root.classList.add('is-autoplay');
    (function waitForFrames(){
      // Up to 3s for the frames; a long establishing beat is fine, a stutter is not.
      if(window.scrollY > 4 || !root.classList.contains('is-autoplay')) return endGlide();
      if(loadedCount < COUNT && performance.now() - begin < 3000) return void setTimeout(waitForFrames, 100);
      setTimeout(() => {
        if(!root.classList.contains('is-autoplay') || window.scrollY > 4) return endGlide();
        // Linear time keeps the footage's own camera easing; a touch of sine
        // on top makes the start and the settle on the iMac gentler still.
        glideTo(scrollForCamera(1), 6200, t => t * 0.55 + easeInOutSine(t) * 0.45);
        root.classList.add('is-autoplay');
      }, Math.max(0, 900 - (performance.now() - begin)));
    })();
  }
  ['wheel', 'touchstart', 'mousedown', 'keydown'].forEach(type =>
    window.addEventListener(type, () => root.classList.remove('is-autoplay'), { passive: true, once: true }));

  // ---------- boot ----------
  root.classList.add('is-live');
  measure();
  cur = target = cameraFromScroll() * (COUNT - 1);
  updateUi();
  requestDraw();
  window.addEventListener('scroll', wake, { passive: true });
  let resizeT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { measure(); shown = -1; draw(); wake(); }, 60);
  });
  window.addEventListener('load', () => { measure(); wake(); });
  startAutoplay();
  setTimeout(() => root.classList.add('show-hint'), 1200);

  if(/[?&]debug\b/.test(location.search)){
    window.__deskIntro = p => { cur = clamp01(p) * (COUNT - 1); shown = -1; draw(); return nearestReady(Math.round(cur)); };
  }
})();
