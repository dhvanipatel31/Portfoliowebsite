// Rotary dial: one finger hole per piece of work.
// Clicking a hole turns the plate clockwise until that hole meets the
// finger stop and springs it back (0.6s in all); the piece opens as a card
// that grows out of the centre plate while the plate is still returning.
// Inside the card, arrows / arrow keys / swipes browse the pieces and the
// dial turns quietly behind to keep the current piece at the stop.
// Holes run counter-clockwise from ~2:30 like a real dial, 30° apart, so
// the first hole travels 30° to the stop and the tenth travels 300°.
function initRotaryDial(){
  const dial = document.querySelector('.dial');
  if(!dial) return;
  const plate = dial.querySelector('.dial-plate');
  const holes = Array.from(dial.querySelectorAll('.dial-hole'));
  const center = dial.querySelector('.dial-center');
  const centerImg = center.querySelector('.dial-center-img');
  const centerName = center.querySelector('.dial-center-name');
  const allBtn = document.querySelector('.dial-all');
  const modal = document.querySelector('.dial-modal');
  const sheet = modal.querySelector('.dial-sheet');
  const card = modal.querySelector('.dial-card');
  const closeBtn = modal.querySelector('.dial-card-close');
  const prevBtn = modal.querySelector('.dial-arrow-prev');
  const nextBtn = modal.querySelector('.dial-arrow-next');
  const cardImg = modal.querySelector('.dial-card-img');
  const cardTitle = modal.querySelector('.dial-card-title');
  const cardDesc = modal.querySelector('.dial-card-desc');
  const cardTags = modal.querySelector('.dial-card-tags');
  const cardCount = modal.querySelector('.dial-card-count');

  const FIRST_ANGLE = 75;   // deg clockwise from 12 o'clock
  const STEP = 30;
  const ARRIVE = 105;       // where a hole's centre stops, just short of the stop at 120°
  const RING = 38;          // % of dial width from centre
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let spin = null;          // running plate animation
  let openTimer = null;     // pending card open during a roll
  let current = -1;         // piece shown in the card
  let opener = null;        // element that gets focus back on close
  let openedAt = 0;
  let closing = false;

  const turnFor = i => ARRIVE - (FIRST_ANGLE - STEP * i);
  const rot = a => 'rotate(' + a + 'deg)';
  const img = i => holes[i].querySelector('img');

  holes.forEach((hole, i) => {
    const a = (FIRST_ANGLE - STEP * i) * Math.PI / 180;
    hole.style.left = (50 + RING * Math.sin(a)) + '%';
    hole.style.top = (50 - RING * Math.cos(a)) + '%';
    hole.setAttribute('aria-label', hole.dataset.title || '');
    hole.addEventListener('click', () => dialHole(i));
    hole.addEventListener('mouseenter', () => preview(i));
    hole.addEventListener('mouseleave', unpreview);
    hole.addEventListener('focus', () => { if(hole.matches(':focus-visible')) preview(i); });
    hole.addEventListener('blur', unpreview);
  });

  // Hover preview in the centre plate
  function preview(i){
    centerImg.src = img(i).currentSrc || img(i).src;
    centerName.textContent = holes[i].dataset.title || '';
    center.classList.add('is-preview');
  }
  function unpreview(){ center.classList.remove('is-preview'); }

  // The plate's resting angle lives in its inline style; animations play over it.
  function plateAngle(){
    const m = getComputedStyle(plate).transform;
    if(!m || m === 'none') return 0;
    const v = m.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number);
    let a = Math.atan2(v[1], v[0]) * 180 / Math.PI;
    if(a < -30) a += 360;
    return a;
  }
  function stopSpin(){
    clearTimeout(openTimer);
    openTimer = null;
    if(spin){ spin.cancel(); spin = null; }
  }
  function quietTurn(to){
    const from = plateAngle();
    stopSpin();
    plate.style.transform = rot(to);
    if(reduceMotion.matches || Math.abs(from - to) < .5) return;
    spin = plate.animate([{ transform: rot(from) }, { transform: rot(to) }],
      { duration: 380, easing: 'cubic-bezier(.4,0,.2,1)' });
  }

  function dialHole(i){
    opener = holes[i];
    // a click mid-roll skips straight to the newly picked piece
    if(reduceMotion.matches || openTimer){
      stopSpin();
      plate.style.transform = rot(0);
      openCard(i);
      return;
    }
    const t = turnFor(i);
    stopSpin();
    plate.style.transform = rot(0);
    const anim = plate.animate([
      { transform: rot(0), easing: 'cubic-bezier(.45,0,.55,1)' },
      { transform: rot(t), offset: .42, easing: 'cubic-bezier(.3,0,.3,1)' },
      { transform: rot(-3), offset: .82, easing: 'ease-in-out' },
      { transform: rot(0) }
    ], { duration: 600 });
    spin = anim;
    anim.finished.then(() => { if(spin === anim) spin = null; }, () => {});
    // open while the plate is still on its way back
    openTimer = setTimeout(() => { openTimer = null; openCard(i); }, 300);
  }

  function show(i){
    current = (i + holes.length) % holes.length;
    const h = holes[current];
    cardImg.src = img(current).currentSrc || img(current).src;
    cardImg.alt = h.dataset.title || '';
    cardTitle.textContent = h.dataset.title || '';
    cardDesc.textContent = h.dataset.desc || '';
    cardTags.textContent = h.dataset.tags || '';
    cardCount.textContent = (current + 1) + ' / ' + holes.length;
  }

  function browse(dir){
    if(modal.hidden || closing) return;
    show(current + dir);
    quietTurn(turnFor(current));
    if(!reduceMotion.matches){
      card.animate(
        [{ opacity: .35, transform: 'translateX(' + (dir * 14) + 'px)' }, { opacity: 1, transform: 'none' }],
        { duration: 220, easing: 'ease-out' }
      );
    }
  }

  // Transform that makes the card sit exactly on top of the centre plate,
  // so it can grow out of it and shrink back into it.
  function fromCenter(){
    const c = center.getBoundingClientRect();
    const k = sheet.getBoundingClientRect();
    const dx = (c.left + c.width / 2) - (k.left + k.width / 2);
    const dy = (c.top + c.height / 2) - (k.top + k.height / 2);
    const s = c.width / k.width;
    return 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ') rotate(-12deg)';
  }

  function openCard(i){
    show(i);
    unpreview();
    if(!modal.hidden) return;
    modal.hidden = false;
    openedAt = performance.now();
    document.documentElement.style.overflow = 'hidden';
    modal.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    if(!reduceMotion.matches){
      sheet.animate(
        [{ transform: fromCenter(), opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }
      );
    }
    closeBtn.focus({ preventScroll: true });
  }

  function closeCard(){
    if(modal.hidden || closing) return;
    closing = true;
    quietTurn(0);
    const anims = [modal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' })];
    if(!reduceMotion.matches){
      anims.push(sheet.animate(
        [{ transform: 'none', opacity: 1 }, { transform: fromCenter(), opacity: 0 }],
        { duration: 320, easing: 'cubic-bezier(.6,0,.8,.2)', fill: 'forwards' }
      ));
    }
    Promise.all(anims.map(a => a.finished)).then(() => {
      modal.hidden = true;
      anims.forEach(a => a.cancel());
      closing = false;
      document.documentElement.style.overflow = '';
      if(opener) opener.focus({ preventScroll: true });
      opener = null;
    });
  }

  allBtn.addEventListener('click', () => {
    opener = allBtn;
    stopSpin();
    openCard(0);
    quietTurn(turnFor(0));
  });
  closeBtn.addEventListener('click', closeCard);
  prevBtn.addEventListener('click', () => browse(-1));
  nextBtn.addEventListener('click', () => browse(1));
  // ignore backdrop clicks while the card is still growing in
  modal.addEventListener('click', e => {
    if(e.target === modal && performance.now() - openedAt > 400) closeCard();
  });

  let touchX = null, touchY = null;
  card.addEventListener('touchstart', e => {
    touchX = e.touches[0].clientX;
    touchY = e.touches[0].clientY;
  }, { passive: true });
  card.addEventListener('touchend', e => {
    if(touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    touchX = null;
    if(Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) browse(dx < 0 ? 1 : -1);
  });

  document.addEventListener('keydown', e => {
    if(modal.hidden) return;
    if(e.key === 'Escape'){ e.preventDefault(); closeCard(); return; }
    if(e.key === 'ArrowRight'){ e.preventDefault(); browse(1); return; }
    if(e.key === 'ArrowLeft'){ e.preventDefault(); browse(-1); return; }
    if(e.key === 'Tab'){
      // keep focus inside the card
      const items = Array.from(sheet.querySelectorAll('button'));
      const first = items[0], last = items[items.length - 1];
      if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
      else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
      else if(!sheet.contains(document.activeElement)){ e.preventDefault(); first.focus(); }
    }
  });
}

initRotaryDial();
