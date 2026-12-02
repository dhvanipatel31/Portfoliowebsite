/* ============================================================
   Past work: circular drag gallery
   - Circles drift right to left on a seamless loop (modulo positioning,
     so there is never a reset or a blank gap).
   - Layout matches the reference recording: every circle sits on one
     horizontal line, on a concave curve. The centre circle is smallest;
     circles and the gaps between them grow toward both edges.
   - Drag with mouse, finger or pen; release carries momentum, then the
     drift eases back in once the user has let go for a moment.
   - Hover a circle (tap on touch) and it opens in place into the full
     image at its own proportions, about the size of the circle.
   ============================================================ */
(function(){
  'use strict';

  var section = document.querySelector('.circle-gallery');
  if(!section) return;
  var viewport = section.querySelector('.cg-viewport');
  var track = section.querySelector('.cg-track');
  if(!viewport || !track) return;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var AUTO_SPEED   = reduceMotion ? 0 : -56; // px/s at the centre, negative = right to left
  var RESUME_AFTER = 1400;  // ms of no interaction before the drift returns
  var FRICTION     = 3.2;   // momentum decay rate (1/s)
  var RAMP         = 0.9;   // how gently the drift eases back in (1/s)
  var MAX_FLING    = 4200;  // px/s
  var OPEN_RADIUS  = 10;    // px corner radius of the opened image

  // Curve: scale(t) = 1 + CURVE * (t / R)^2, where t is the circle's
  // distance from the centre along the row and R = REACH * half the
  // viewport. Screen position is the integral of the scale, so the gaps
  // grow at the same rate as the circles and nothing overlaps.
  var CURVE = 0.42;        // set per breakpoint in build()
  var REACH = 0.62;
  var MAX_SCALE = 2.1;

  var originals = Array.prototype.slice.call(track.querySelectorAll('.cg-item'));
  if(!originals.length) return;

  var items = [];
  var size = 0, gap = 0, step = 0, loop = 0, vw = 0, vh = 0, half = 0, R = 1;
  var openRatio = 1.08;
  var offset = 0;           // linear position along the row (px)
  var velocity = 0;         // px/s, linear
  var dragging = false;
  var pointerId = null;
  var pointerType = '';
  var lastX = 0, downX = 0, downT = 0, moved = 0;
  var samples = [];
  var lastInteract = -Infinity;
  var hoverInside = false;
  var mouse = { x: -9999, y: -9999 };
  var tapped = null;        // item opened by a tap (touch)
  var openItem = null;
  var running = false;
  var visible = true;
  var rafId = 0;
  var lastT = 0;

  function mod(a, m){ return ((a % m) + m) % m; }
  function clamp(v, lo, hi){ return v < lo ? lo : v > hi ? hi : v; }
  function now(){ return performance.now(); }

  // Linear distance from centre -> screen distance from centre, and scale.
  function curveX(t){ return t + CURVE * t * t * t / (3 * R * R); }
  function curveS(t){ return Math.min(MAX_SCALE, 1 + CURVE * (t / R) * (t / R)); }
  // Screen distance -> linear distance (Newton's method; curveX is monotonic).
  function curveInv(x){
    var t = x;
    for(var i = 0; i < 6; i++){
      t -= (curveX(t) - x) / (1 + CURVE * (t / R) * (t / R));
    }
    return t;
  }

  function wrap(el){
    var img = el.querySelector('img');
    var f = (img.getAttribute('data-focus') || '50% 50%').split(/\s+/);
    return {
      el: el,
      img: img,
      fx: (parseFloat(f[0]) || 50) / 100,
      fy: (parseFloat(f[1] == null ? f[0] : f[1]) || 50) / 100,
      t: 0, sx: 0, s: 1,
      onScreen: true
    };
  }

  function readVar(name){
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;height:0;width:var(' + name + ')';
    section.appendChild(probe);
    var w = probe.getBoundingClientRect().width;
    section.removeChild(probe);
    return w;
  }

  // Per-image geometry: the image box keeps the image's own proportions
  // and fits inside the (slightly larger than the circle) clip box. As a
  // circle it is scaled to cover the circle and shifted so its main
  // subject sits in the middle.
  function fitImage(it){
    var img = it.img;
    var nw = img.naturalWidth, nh = img.naturalHeight;
    var ar = nw && nh ? nw / nh : 1;
    var B = size * openRatio;
    var iw = ar >= 1 ? B : B * ar;
    var ih = ar >= 1 ? B / ar : B;
    var k = size / Math.min(iw, ih);
    var maxX = (iw * k - size) / 2, maxY = (ih * k - size) / 2;
    var tx = clamp((0.5 - it.fx) * iw * k, -maxX, maxX);
    var ty = clamp((0.5 - it.fy) * ih * k, -maxY, maxY);
    var st = it.el.style;
    // Geometry updates (image load, resize) snap; only open/close animates.
    it.el.classList.add('cg-snap');
    st.setProperty('--cg-iw', iw.toFixed(1) + 'px');
    st.setProperty('--cg-ih', ih.toFixed(1) + 'px');
    st.setProperty('--cg-k', k.toFixed(4));
    st.setProperty('--cg-tx', tx.toFixed(1) + 'px');
    st.setProperty('--cg-ty', ty.toFixed(1) + 'px');
    st.setProperty('--cg-in-c', ((B - size) / 2).toFixed(1) + 'px');
    st.setProperty('--cg-r-c', (size / 2).toFixed(1) + 'px');
    st.setProperty('--cg-in-ox', ((B - iw) / 2).toFixed(1) + 'px');
    st.setProperty('--cg-in-oy', ((B - ih) / 2).toFixed(1) + 'px');
    void it.el.offsetWidth;
    it.el.classList.remove('cg-snap');
  }

  function fitAll(){ items.forEach(fitImage); }

  function watchLoads(){
    items.forEach(function(it){
      if(it.img.complete && it.img.naturalWidth) return;
      it.img.addEventListener('load', function(){ fitImage(it); }, { once: true });
    });
  }

  // Measure, then clone the set as many times as needed so the loop always
  // spans the visible stretch of the curve plus a circle on each side.
  function build(){
    var oldStep = step;
    track.querySelectorAll('.cg-item.cg-clone').forEach(function(c){ c.remove(); });

    vw = viewport.clientWidth;
    vh = viewport.clientHeight;
    half = vw / 2;
    size = originals[0].offsetWidth;
    gap = readVar('--cg-gap');
    openRatio = parseFloat(getComputedStyle(section).getPropertyValue('--cg-open')) || 1.08;
    step = size + gap;
    // Phones get a gentler curve so more than three circles fit.
    CURVE = vw < 560 ? 0.28 : vw < 900 ? 0.36 : 0.42;
    REACH = vw < 560 ? 0.75 : 0.62;
    R = Math.max(1, half * REACH);

    var edge = curveInv(half + size * MAX_SCALE);   // linear reach of the screen edge
    var need = 2 * (edge + step);
    var setWidth = originals.length * step;
    var sets = Math.max(1, Math.ceil(need / setWidth));
    for(var s = 1; s < sets; s++){
      originals.forEach(function(o){
        var c = o.cloneNode(true);
        c.classList.add('cg-clone');
        c.classList.remove('is-open');
        c.setAttribute('aria-hidden', 'true');
        track.appendChild(c);
      });
    }
    items = Array.prototype.map.call(track.querySelectorAll('.cg-item'), wrap);
    loop = items.length * step;
    openItem = tapped = null;
    items.forEach(function(it){ it.el.classList.remove('is-open'); });

    if(oldStep){
      offset = offset * (step / oldStep);
    } else {
      // Start with a circle in the middle and the curve symmetric around it.
      offset = 0;
    }
    fitAll();
    watchLoads();
  }

  function render(){
    var cy = vh / 2;
    var r = size / 2;
    var hit = null;

    for(var i = 0; i < items.length; i++){
      var it = items[i];
      var t = mod(i * step + offset + loop / 2, loop) - loop / 2;
      var x = curveX(t);
      var s = curveS(t);
      var sx = half + x;
      it.t = t; it.sx = sx; it.s = s;

      var onScreen = sx + r * s > -2 && sx - r * s < vw + 2;
      if(!onScreen){
        if(it.onScreen){
          it.el.style.visibility = 'hidden';
          it.onScreen = false;
        }
        continue;
      }
      if(!it.onScreen){
        it.el.style.visibility = '';
        it.onScreen = true;
      }
      it.el.style.transform = 'translate3d(' + (sx - r).toFixed(2) + 'px,0,0) scale(' + s.toFixed(4) + ')';

      // Hover hit test: the circle, or its full square once opened.
      if(hoverInside && !dragging && pointerType !== 'touch'){
        var dx = mouse.x - sx, dy = mouse.y - cy, rr = r * s;
        if(it === openItem){
          var box = rr * openRatio;
          if(Math.abs(dx) < box && Math.abs(dy) < box) hit = it;
        } else if(!hit && dx * dx + dy * dy < rr * rr){
          hit = it;
        }
      }
    }

    var target = tapped || (hoverInside && !dragging ? hit : null);
    if(target !== openItem){
      if(openItem) openItem.el.classList.remove('is-open');
      if(target) target.el.classList.add('is-open');
      openItem = target;
    }
  }

  function frame(t){
    rafId = 0;
    if(!running) return;
    var dt = Math.min(0.05, (t - lastT) / 1000) || 0;
    lastT = t;

    if(!dragging){
      var idle = t - lastInteract > RESUME_AFTER;
      var target = 0;
      if(idle && !openItem) target = hoverInside ? AUTO_SPEED * 0.35 : AUTO_SPEED;
      var rate = (target === 0 || Math.abs(velocity) > Math.abs(AUTO_SPEED) * 1.5) ? FRICTION : RAMP;
      velocity += (target - velocity) * (1 - Math.exp(-rate * dt));
      offset += velocity * dt;
    }
    offset = mod(offset, loop);

    render();
    rafId = requestAnimationFrame(frame);
  }

  function start(){
    if(running) return;
    running = true;
    lastT = now();
    rafId = requestAnimationFrame(frame);
  }
  function stop(){
    running = false;
    if(rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function sync(){ (visible && !document.hidden) ? start() : stop(); }

  // A screen-space drag of dx at viewport x moves the row so the circle
  // under the pointer stays under it (the curve stretches toward the edges).
  function screenToLinear(dx, atX){
    var t = curveInv(atX - half);
    return dx / curveS(t);
  }

  function itemAt(px, py){
    var cy = vh / 2, best = null;
    for(var i = 0; i < items.length; i++){
      var it = items[i];
      if(!it.onScreen) continue;
      var rr = size / 2 * it.s;
      var dx = px - it.sx, dy = py - cy;
      if(dx * dx + dy * dy < rr * rr){ best = it; break; }
    }
    return best;
  }

  function local(e){
    var r = viewport.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /* ---------- Dragging (mouse, touch, pen) ---------- */

  viewport.addEventListener('pointerdown', function(e){
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true;
    pointerId = e.pointerId;
    pointerType = e.pointerType;
    lastX = downX = e.clientX;
    downT = now();
    moved = 0;
    velocity = 0;            // grabbing stops the row under the finger
    samples = [{ t: downT, x: offset }];
    lastInteract = downT;
    viewport.classList.add('is-dragging');
    if(e.pointerType === 'mouse'){
      try{ viewport.setPointerCapture(e.pointerId); }catch(err){}
      e.preventDefault();
    }
  });

  viewport.addEventListener('pointermove', function(e){
    pointerType = e.pointerType;
    if(e.pointerType === 'mouse'){
      var p = local(e);
      mouse.x = p.x; mouse.y = p.y;
      hoverInside = true;
    }
    if(!dragging || e.pointerId !== pointerId) return;
    var dx = e.clientX - lastX;
    lastX = e.clientX;
    moved = Math.max(moved, Math.abs(e.clientX - downX));
    if(moved > 6 && tapped){ tapped = null; }
    offset += screenToLinear(dx, local(e).x);
    var t = now();
    samples.push({ t: t, x: offset });
    while(samples.length > 2 && t - samples[0].t > 90) samples.shift();
    lastInteract = t;
  });

  function release(e, fling){
    if(!dragging || (e && e.pointerId !== pointerId)) return;
    dragging = false;
    pointerId = null;
    viewport.classList.remove('is-dragging');
    var t = now();
    velocity = 0;
    if(fling && samples.length > 1){
      var first = samples[0], last = samples[samples.length - 1];
      var span = t - first.t;
      // A pause before letting go means no throw.
      if(span > 0 && t - last.t < 60){
        velocity = clamp((last.x - first.x) / span * 1000, -MAX_FLING, MAX_FLING);
      }
    }
    samples = [];
    lastInteract = t;

    // A tap (touch or pen) opens the circle under the finger; tapping it
    // again, or anywhere else, closes it.
    if(fling && e && e.pointerType !== 'mouse' && moved < 6 && t - downT < 400){
      var p = local(e);
      var hit = itemAt(p.x, p.y);
      tapped = (hit && hit !== tapped) ? hit : null;
      velocity = 0;
    }
  }

  viewport.addEventListener('pointerup', function(e){ release(e, true); });
  // pointercancel fires when the browser takes over for a vertical scroll.
  viewport.addEventListener('pointercancel', function(e){ release(e, false); });
  viewport.addEventListener('lostpointercapture', function(e){ release(e, true); });

  viewport.addEventListener('pointerleave', function(e){
    if(e.pointerType === 'mouse'){ hoverInside = false; mouse.x = mouse.y = -9999; }
  });

  // Tapping outside the gallery closes an image opened by tap.
  document.addEventListener('pointerdown', function(e){
    if(tapped && !viewport.contains(e.target)) tapped = null;
  });

  // Stop native image dragging and text selection from hijacking the gesture.
  viewport.addEventListener('dragstart', function(e){ e.preventDefault(); });

  /* ---------- Trackpad horizontal swipe ---------- */
  viewport.addEventListener('wheel', function(e){
    if(Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // vertical: let the page scroll
    e.preventDefault();
    var dx = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
    offset -= dx;
    velocity = 0;
    lastInteract = now();
  }, { passive: false });

  /* ---------- Keyboard ---------- */
  viewport.addEventListener('keydown', function(e){
    if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    // Push by roughly one circle; friction brings it to rest.
    velocity = step * FRICTION * (e.key === 'ArrowLeft' ? 1 : -1);
    lastInteract = now();
  });

  /* ---------- Lifecycle ---------- */
  var resizeTimer = 0;
  window.addEventListener('resize', function(){
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function(){
      var w = viewport.clientWidth, s = originals[0].offsetWidth;
      if(w !== vw || s !== size){ build(); render(); }
    }, 120);
  });

  document.addEventListener('visibilitychange', sync);

  if('IntersectionObserver' in window){
    new IntersectionObserver(function(entries){
      visible = entries[0].isIntersecting;
      sync();
    }, { rootMargin: '100px 0px' }).observe(section);
  }

  section.classList.add('is-ready');
  build();
  render();
  sync();
})();
