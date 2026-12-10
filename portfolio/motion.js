(() => {
  'use strict';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const plate = document.querySelector('.specimen');
  if (!plate) return;
  const controls = plate.querySelector('.plate-controls');
  const buttons = Array.from(controls.querySelectorAll('[data-mode]'));
  const pictures = Object.fromEntries(['print','ascii'].map(k => [k, plate.querySelector('.' + k + '-moth')]));
  const broken = new Set();
  let selected = 'print', interacted = false, opened = false, timer, tick = 0;
  const activate = (value) => {
    if (broken.has(value)) return;
    selected = value;
    plate.dataset.view = value;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === value)));
  };
  const endOpening = () => {
    clearTimeout(timer);
    plate.classList.remove('opening');
  };
  const assetFailed = (value) => {
    broken.add(value);
    const other = value === 'print' ? 'ascii' : 'print';
    endOpening();
    if (broken.has(other)) {
      plate.classList.add('fallback-only');
      plate.querySelector('.fallback-moth').hidden = false;
      controls.hidden = true;
    } else {
      buttons.find(b => b.dataset.mode === value).disabled = true;
      if (selected === value) activate(other);
    }
  };
  for (const [id,img] of Object.entries(pictures)) {
    img.addEventListener('error', () => assetFailed(id), {once:true});
    if (img.complete && img.naturalWidth === 0) assetFailed(id);
  }
  if (broken.size < 2) {
    controls.hidden = false;
    buttons.forEach(b => b.addEventListener('click', () => {
      interacted = true; endOpening(); activate(b.dataset.mode);
    }));
  }
  const intro = () => {
    if (opened || reduced.matches || interacted || broken.size || scrollY > window.innerHeight * .65) return;
    opened = true; plate.classList.add('opening');
    timer = setTimeout(endOpening, 1250);
  };
  const sync = () => {
    root.classList.toggle('motion-ready', !reduced.matches);
    if (reduced.matches) { endOpening(); plate.style.removeProperty('--drift'); }
    else if (pictures.print.complete && pictures.ascii.complete) intro();
  };
  sync();
  for (const img of Object.values(pictures)) img.addEventListener('load',sync,{once:true});
  if (reduced.addEventListener) reduced.addEventListener('change', sync);
  const canObserve = 'IntersectionObserver' in window;
  if (canObserve) {
    const reveal = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('entered'); reveal.unobserve(e.target); }
      });
    }, {threshold:.1});
    document.querySelectorAll('[data-reveal]').forEach(el => reveal.observe(el));
    const idle = new IntersectionObserver(entries => entries.forEach(e => {
      e.target.classList.toggle('motion-sleep', !e.isIntersecting);
    }), {rootMargin:'50px'});
    document.querySelectorAll('.feature, .specimen').forEach(el => idle.observe(el));
  }
  const adjustPlate = () => {
    tick = 0;
    if (reduced.matches || plate.classList.contains('motion-sleep')) return;
    const rect = plate.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight) return;
    const offset = Math.min(7, Math.max(-7, (innerHeight / 2 - rect.top - rect.height / 2) * .024));
    plate.style.setProperty('--drift', offset.toFixed(2) + 'px');
  };
  addEventListener('scroll', () => { if (!reduced.matches && !tick) tick = requestAnimationFrame(adjustPlate); }, {passive:true});
})();
