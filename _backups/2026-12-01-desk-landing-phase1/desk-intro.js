// Homepage landing: interaction scaffold for the desk workspace.
//
// Phase 1 shows a still scene (desk-intro.css) and nothing plays by itself.
// This file only turns the visitor's input into a small, stable interface
// that the later phases (camera approach, entering the iMac) will drive
// visuals from:
//
//   root element  #deskIntro
//   CSS var       --desk-progress     0 at rest, 1 once the section has scrolled away
//   attribute     data-stage          id of the current stage
//   events        deskintro:progress  detail { progress }
//                 deskintro:stage     detail { index, id, from }
//
// Scroll reports progress through the section. Click/tap advances one stage;
// on the last stage it carries on into the portfolio below. Phase 1 has one
// stage, so a click simply continues to the content. Later phases add stages
// to STAGES and give the section a scroll track (desk-intro.css).
(function(){
  const root = document.getElementById('deskIntro');
  if(!root) return;
  const stage = root.querySelector('.desk-intro__stage');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Phase 2 will extend this list, e.g. approach -> reveal -> desktop -> screen.
  const STAGES = [{ id: 'establishing' }];

  let index = 0;
  let progress = -1;

  function emit(type, detail){
    root.dispatchEvent(new CustomEvent('deskintro:' + type, { detail }));
  }

  function setStage(next){
    next = Math.max(0, Math.min(STAGES.length - 1, next));
    if(next === index) return;
    const from = index;
    index = next;
    root.dataset.stage = STAGES[index].id;
    emit('stage', { index, id: STAGES[index].id, from });
  }

  // ---------- scroll -> progress ----------
  let queued = false;
  function readProgress(){
    queued = false;
    const r = root.getBoundingClientRect();
    const span = Math.max(1, r.height);
    const p = Math.round(Math.max(0, Math.min(1, -r.top / span)) * 1000) / 1000;
    if(p === progress) return;
    progress = p;
    root.style.setProperty('--desk-progress', p);
    emit('progress', { progress: p });
  }
  function onScroll(){
    if(!queued){ queued = true; requestAnimationFrame(readProgress); }
  }

  // ---------- click / tap -> next stage ----------
  stage.addEventListener('click', e => {
    if(e.target.closest('a, button')) return;
    if(index < STAGES.length - 1){ setStage(index + 1); return; }
    // Last stage: continue to the portfolio. Native smooth scroll stops as
    // soon as the visitor scrolls themselves, so it never fights them.
    const end = root.getBoundingClientRect().bottom + window.scrollY;
    window.scrollTo({ top: end, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  root.dataset.stage = STAGES[index].id;
  readProgress();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  // For later phases and QA: read state or jump to a stage from the console.
  window.deskIntro = {
    get progress(){ return progress; },
    get stage(){ return STAGES[index].id; },
    stages: STAGES.map(s => s.id),
    goTo: setStage,
  };
})();
