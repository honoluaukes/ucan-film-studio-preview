/* UCAN Film Studio · page behaviour on top of the scrollcraft engine.
   The engine is untouched; everything bespoke lives here. */
(function () {
  'use strict';

  ScrollCraft.mount(document.body);

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var root = document.documentElement;
  var bar = document.getElementById('bar');
  var live = document.getElementById('live');
  var sw = document.getElementById('switcher');

  /* ---- hero: a little pointer depth on the near and far planes ---------- */
  var hero = document.querySelector('.hero');
  if (hero && fine && !reduce) {
    var tx = 0, ty = 0, cx = 0, cy = 0, running = false;
    var step = function () {
      cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
      hero.style.setProperty('--mx', cx.toFixed(4));
      hero.style.setProperty('--my', cy.toFixed(4));
      if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) requestAnimationFrame(step);
      else running = false;
    };
    hero.addEventListener('pointermove', function (e) {
      tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5;
      if (!running) { running = true; requestAnimationFrame(step); }
    }, { passive: true });
  }

  /* ---- the switcher: scroll cuts the program, a tap takes over ---------- */
  var NAMES = { 1: 'Cam 1 · Front', 2: 'Cam 2 · Side', 3: 'Cam 3 · Angle' };
  // the run of show across the pinned act: [starts at progress, camera]
  var SHOW = [[0, 1], [0.28, 2], [0.6, 3]];   // one pass, cut on each line (Dave, 2026-12-07)
  var frames = sw.querySelectorAll('.pgm__screen img');
  var btns = sw.querySelectorAll('.bus__btn');
  var camLabel = document.getElementById('pgmCam');
  var cutLabel = document.getElementById('cutCount');
  var program = 1, cuts = 0, manualAt = -1, manualCam = 0;

  function take(cam, counted) {
    if (cam === program) return;
    program = cam;
    if (counted) { cuts += 1; cutLabel.textContent = String(cuts); }
    for (var i = 0; i < frames.length; i++) frames[i].classList.toggle('is-on', +frames[i].dataset.cam === cam);
    for (var j = 0; j < btns.length; j++) {
      var on = +btns[j].dataset.cam === cam;
      btns[j].classList.toggle('is-on', on);
      btns[j].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    camLabel.textContent = NAMES[cam];
  }

  function segmentAt(p) {
    var s = 0;
    for (var i = 0; i < SHOW.length; i++) if (p >= SHOW[i][0]) s = i;
    return s;
  }

  var seg = 0;
  for (var b = 0; b < btns.length; b++) {
    btns[b].addEventListener('click', function () {
      manualAt = seg; manualCam = +this.dataset.cam;
      take(manualCam, true);
    });
  }

  /* ---- one scroll read for the bar, the lamp and the run of show -------- */
  var ticking = false;
  function read() {
    ticking = false;
    bar.classList.toggle('is-solid', scrollY > innerHeight * 0.9);

    var r = live.getBoundingClientRect();
    var onAir = r.top < innerHeight * 0.5 && r.bottom > innerHeight * 0.5;
    root.classList.toggle('is-onair', onAir);

    var travel = Math.max(r.height - innerHeight, 1);
    var p = Math.min(Math.max(-r.top / travel, 0), 1);
    var s = segmentAt(p);
    if (s !== seg) {
      seg = s;
      manualAt = -1;                       // scrolling on hands the desk back
      take(SHOW[s][1], onAir);
    } else if (manualAt !== seg && program !== SHOW[s][1]) {
      take(SHOW[s][1], false);
    }
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(read); } }, { passive: true });
  addEventListener('resize', read);
  read();
})();

/* review fix: keyboard focus inside the sideways rail scrolls the page so the focused control is on screen */
(function () {
  var sec = document.getElementById('setups'); if (!sec) return;
  var rail = sec.querySelector('.rail'); if (!rail) return;
  rail.addEventListener('focusin', function (e) {
    var r = e.target.getBoundingClientRect();
    if (r.left >= 0 && r.right <= innerWidth) return;
    var s = sec.getBoundingClientRect();
    var travel = s.height - innerHeight; if (travel <= 0) return;
    var span = rail.scrollWidth - innerWidth; if (span <= 0) return;
    var x = e.target.offsetLeft, n = e.target.offsetParent;
    while (n && n !== rail) { x += n.offsetLeft; n = n.offsetParent; }
    var p = Math.min(Math.max((x + r.width / 2 - innerWidth / 2) / span, 0), 1);
    scrollTo({ top: scrollY + s.top + p * travel, behavior: 'instant' });
  });
})();

/* Quote form: send without leaving the page (added 2026-12-01) */
(function () {
  var form = document.getElementById('quoteForm');
  if (!form) return;
  var status = document.getElementById('quoteStatus');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status.textContent = 'Sending…';
    fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('send failed');
        form.reset();
        status.textContent = "Thanks. We'll reply by email.";
      })
      .catch(function () {
        status.textContent = 'That didn’t send. Please email ';
        var a = document.createElement('a');
        a.href = 'mailto:hello@ucanfilm.ca';
        a.textContent = 'hello@ucanfilm.ca';
        status.appendChild(a);
        status.appendChild(document.createTextNode('.'));
      })
      .finally(function () { btn.disabled = false; });
  });

  /* ---- gear gallery: swipe, arrows, thumbnails, keyboard ---------------- */
  var gal = document.getElementById('gallery');
  if (gal) {
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var track = gal.querySelector('.gallery__track');
    var slides = gal.querySelectorAll('.gallery__slide');
    var thumbs = gal.querySelectorAll('.gallery__thumb');
    var arrows = gal.querySelectorAll('.gallery__arrow');
    var current = 0;
    var mark = function (i) {
      current = i;
      for (var k = 0; k < thumbs.length; k++) {
        if (k === i) thumbs[k].setAttribute('aria-current', 'true');
        else thumbs[k].removeAttribute('aria-current');
      }
      arrows[0].disabled = i === 0;
      arrows[1].disabled = i === slides.length - 1;
    };
    var go = function (i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
      mark(i);
    };
    var settle;
    track.addEventListener('scroll', function () {
      clearTimeout(settle);
      settle = setTimeout(function () { mark(Math.round(track.scrollLeft / track.clientWidth)); }, 80);
    }, { passive: true });
    for (var t = 0; t < thumbs.length; t++) thumbs[t].addEventListener('click', function () { go(+this.dataset.slide); });
    for (var a = 0; a < arrows.length; a++) arrows[a].addEventListener('click', function () { go(current + +this.dataset.dir); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(current + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1); }
    });
    mark(0);
  }
})();

/* Running timecode (from the 18 Nov version, Dmytro's pick 2026-12-03): runs with the
   scroll; the tally goes from STBY to REC once you scroll past the hero. */
(function () {
  var tcs = document.querySelectorAll('[data-tc]');
  var state = document.querySelector('[data-state]');
  if (!tcs.length) return;
  var last = '', rolling = null, ticking = false;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function update() {
    ticking = false;
    var frames = Math.max(0, Math.round(scrollY / 6));
    var f = frames % 24, s = Math.floor(frames / 24);
    var str = '00:' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) + ':' + pad(f);
    if (str !== last) { last = str; for (var i = 0; i < tcs.length; i++) tcs[i].textContent = str; }
    var now = scrollY > innerHeight * 0.6;
    if (now !== rolling) {
      rolling = now;
      document.documentElement.classList.toggle('is-rolling', now);
      if (state) state.textContent = now ? 'REC' : 'STBY';
    }
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
})();

/* Reviews carousel: arrows step one card; swipe and keyboard work natively. */
(function () {
  var box = document.getElementById('reviews'); if (!box) return;
  var track = box.querySelector('.rvc__track');
  var arrows = box.querySelectorAll('.gallery__arrow');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function step() { var c = track.querySelector('.review'); return c ? c.getBoundingClientRect().width + 16 : track.clientWidth; }
  function mark() {
    arrows[0].disabled = track.scrollLeft < 4;
    arrows[1].disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
  }
  for (var i = 0; i < arrows.length; i++) arrows[i].addEventListener('click', function () {
    track.scrollBy({ left: +this.dataset.dir * step(), behavior: reduce ? 'auto' : 'smooth' });
  });
  track.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); track.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); track.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }); }
  });
  track.addEventListener('scroll', mark, { passive: true });
  addEventListener('resize', mark);
  mark();
})();

/* live cut clip: play while on screen, never for reduced motion (2026-12-09) */
(function () {
  var v = document.querySelector('.livecut__video');
  if (!v) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { v.controls = true; return; }
  new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) { v.preload = 'auto'; var p = v.play(); if (p && p.catch) p.catch(function () { v.controls = true; }); }
      else v.pause();
    });
  }, { threshold: 0.4 }).observe(v);
})();
