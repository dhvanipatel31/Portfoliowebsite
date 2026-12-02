// Shared portfolio navigation: mobile menu toggle. Loaded by every page.
// The current page is marked in the markup itself (aria-current="page"),
// so nothing here is needed for the nav to render or link correctly.
(function(){
  function init(){
    var nav = document.querySelector('.site-nav');
    if(!nav) return;
    var toggle = nav.querySelector('.site-nav__toggle');
    var links = nav.querySelector('.site-nav__links');
    if(!toggle || !links) return;

    function setOpen(open){
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    toggle.addEventListener('click', function(){
      setOpen(!nav.classList.contains('is-open'));
    });
    links.addEventListener('click', function(e){
      if(e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('click', function(e){
      if(nav.classList.contains('is-open') && !nav.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && nav.classList.contains('is-open')){
        setOpen(false);
        toggle.focus();
      }
    });
    window.addEventListener('resize', function(){
      if(window.innerWidth > 809) setOpen(false);
    });

    if(nav.classList.contains('site-nav--adaptive')) initContrast(nav, toggle, links);
  }

  // ---------- Case studies: pick the link colour that contrasts ----------
  // (and tint the soft fade behind the header to match the page under it)
  // Samples what sits behind each link (background colour, gradient stops or
  // image pixels) and marks it .is-on-dark when the project's light text
  // colour contrasts better than its dark one.
  function parseRGB(str){
    var m = str && str.match(/rgba?\(([^)]+)\)/);
    if(!m) return null;
    var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c){
    function ch(v){ v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  }
  function contrast(a, b){ return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }

  var canvas, ctx;
  function mediaColor(el, x, y){
    try{
      var w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight;
      if(!w || !h) return null;
      var r = el.getBoundingClientRect();
      if(!canvas){
        canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
        ctx = canvas.getContext('2d', { willReadFrequently: true });
      }
      var sx = Math.max(0, Math.min(w - 1, (x - r.left) / r.width * w));
      var sy = Math.max(0, Math.min(h - 1, (y - r.top) / r.height * h));
      ctx.clearRect(0, 0, 1, 1);
      ctx.drawImage(el, sx, sy, 1, 1, 0, 0, 1, 1);
      var d = ctx.getImageData(0, 0, 1, 1).data;
      if(d[3] < 128) return null; // transparent pixel: look further down
      return { r: d[0], g: d[1], b: d[2] };
    }catch(e){ return null; } // not decodable or cross-origin (e.g. file://)
  }

  // Colour of the first linear-gradient layer at point (x, y), so a hero
  // that fades from dark green to cream is read where the link actually is.
  function linearColorAt(bgImage, r, x, y){
    if(bgImage.indexOf('linear-gradient(') !== 0 || !r.width || !r.height) return null;
    var depth = 0, end = -1;
    for(var i = 16; i < bgImage.length; i++){
      if(bgImage[i] === '(') depth++;
      else if(bgImage[i] === ')'){ if(depth === 0){ end = i; break; } depth--; }
    }
    if(end < 0) return null;
    var body = bgImage.slice(16, end), parts = [], buf = '';
    depth = 0;
    for(var j = 0; j < body.length; j++){
      var ch = body[j];
      if(ch === '(') depth++; else if(ch === ')') depth--;
      if(ch === ',' && depth === 0){ parts.push(buf.trim()); buf = ''; } else buf += ch;
    }
    parts.push(buf.trim());

    var angle = 180, sides = { top: 0, right: 90, bottom: 180, left: 270 };
    var am = parts[0].match(/^(-?[\d.]+)deg$/);
    if(am){ angle = parseFloat(am[1]); parts.shift(); }
    else if(parts[0].indexOf('to ') === 0){
      var w = parts.shift().slice(3).split(/\s+/);
      angle = w.length === 1 ? sides[w[0]] : (sides[w[0]] + sides[w[1]]) / 2 + (w.indexOf('top') > -1 && w.indexOf('left') > -1 ? 180 : 0);
    }
    var stops = parts.map(function(p){
      var c = parseRGB(p), pm = p.match(/\)\s+(-?[\d.]+)%/);
      return c ? { c: c, pos: pm ? parseFloat(pm[1]) / 100 : null } : null;
    }).filter(Boolean);
    if(stops.length < 2 || stops.some(function(s){ return s.c.a < 0.5; })) return null;
    stops.forEach(function(s, k){ if(s.pos === null) s.pos = k / (stops.length - 1); });

    var rad = angle * Math.PI / 180, dx = Math.sin(rad), dy = -Math.cos(rad);
    var len = Math.abs(r.width * dx) + Math.abs(r.height * dy);
    var t = ((x - (r.left + r.width / 2)) * dx + (y - (r.top + r.height / 2)) * dy) / len + 0.5;
    t = Math.max(0, Math.min(1, t));
    for(var k = 0; k < stops.length - 1; k++){
      var a = stops[k], b = stops[k + 1];
      if(t <= b.pos || k === stops.length - 2){
        var f = b.pos > a.pos ? Math.max(0, Math.min(1, (t - a.pos) / (b.pos - a.pos))) : 1;
        return { r: a.c.r + (b.c.r - a.c.r) * f, g: a.c.g + (b.c.g - a.c.g) * f, b: a.c.b + (b.c.b - a.c.b) * f };
      }
    }
    return null;
  }

  function mix(cs){
    var n = cs.length;
    return cs.reduce(function(m, c){ return { r: m.r + c.r / n, g: m.g + c.g / n, b: m.b + c.b / n }; }, { r: 0, g: 0, b: 0 });
  }
  var DARK = { r: 12, g: 12, b: 12 }, LIGHT = { r: 245, g: 243, b: 238 };

  // The colour actually showing at (x, y) underneath the header
  function colorAt(x, y, skip){
    var els = document.elementsFromPoint(x, y);
    for(var i = 0; i < els.length; i++){
      var el = els[i];
      if(skip.some(function(s){ return s && s.contains(el); })) continue;
      var tag = el.tagName;
      if(tag === 'IMG' || tag === 'VIDEO' || tag === 'CANVAS'){
        var mc = mediaColor(el, x, y);
        if(mc) return mc;
        continue;
      }
      var cs = getComputedStyle(el);
      if(parseFloat(cs.opacity) < 0.3 || cs.visibility === 'hidden') continue;
      var bg = parseRGB(cs.backgroundColor);
      if(bg && bg.a >= 0.5) return bg;
      if(cs.backgroundImage && cs.backgroundImage !== 'none'){
        var gc = linearColorAt(cs.backgroundImage, el.getBoundingClientRect(), x, y);
        if(gc) return gc;
        var stops = cs.backgroundImage.match(/rgba?\([^)]+\)/g);
        if(stops){
          var opaque = stops.map(parseRGB).filter(function(c){ return c.a >= 0.5; });
          if(opaque.length) return mix(opaque);
        }else{
          // url() background: its text colour was chosen to contrast with it
          var fg = parseRGB(cs.color);
          if(fg) return lum(fg) > 0.4 ? DARK : LIGHT;
        }
      }
    }
    var body = parseRGB(getComputedStyle(document.body).backgroundColor);
    return body && body.a >= 0.5 ? body : LIGHT;
  }
  function lumAt(x, y, skip){ return lum(colorAt(x, y, skip)); }

  function initContrast(nav, toggle, links){
    var back = document.querySelector('.site-back');
    var probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
    nav.appendChild(probe);
    function colourLum(name, fallback){
      probe.style.color = 'var(' + name + ', ' + fallback + ')';
      return lum(parseRGB(getComputedStyle(probe).color));
    }
    var inkL = colourLum('--site-nav-ink', '#1A1613');
    var lightL = colourLum('--site-nav-light', '#F0EEE7');

    // Soft fade behind the header, tinted with whatever background it is over
    var fade = document.createElement('div');
    fade.className = 'site-nav__fade';
    fade.setAttribute('aria-hidden', 'true');
    nav.insertBefore(fade, nav.firstChild);
    function tintFade(){
      var c = colorAt(6, 40, [nav, back]);
      fade.style.setProperty('--site-fade-rgb', Math.round(c.r) + ', ' + Math.round(c.g) + ', ' + Math.round(c.b));
      var top = window.scrollY || (document.scrollingElement || document.documentElement).scrollTop || document.body.scrollTop;
      fade.classList.toggle('is-shown', top > 8);
    }

    var queued = false;
    // Each link (or the phone menu icon) is judged on its own, since a row of
    // links can straddle a photo and a dark section at the same time.
    function judge(el){
      var r = el.getBoundingClientRect();
      if(!r.width) return;
      var y = r.top + r.height / 2, votes = 0;
      for(var i = 0; i < 3; i++){
        var L = lumAt(r.left + r.width * (0.2 + 0.3 * i), y, [nav, back]);
        if(contrast(L, lightL) > contrast(L, inkL)) votes++;
      }
      el.classList.toggle('is-on-dark', votes >= 2);
    }
    function update(){
      queued = false;
      if(getComputedStyle(toggle).display !== 'none'){
        if(!nav.classList.contains('is-open')) judge(toggle); // open panel is opaque
      }else{
        Array.prototype.forEach.call(links.querySelectorAll('a'), judge);
      }
      if(back) judge(back);
      tintFade();
    }
    function run(){ if(queued) update(); }
    // rAF keeps it in step with painting; the timer covers paused frames
    function queue(){ if(!queued){ queued = true; requestAnimationFrame(run); setTimeout(run, 120); } }

    // capture: also catches pages whose scrolling element is not the window
    document.addEventListener('scroll', queue, { passive: true, capture: true });
    window.addEventListener('resize', queue);
    window.addEventListener('load', queue);
    document.addEventListener('transitionend', queue, true);
    // images decode and intro animations settle after first paint
    [300, 1000, 2500].forEach(function(t){ setTimeout(queue, t); });
    update();
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
