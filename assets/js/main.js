/* Odd Thinkers: motion, page transitions, galleries and the inquiry. Needs gsap, ScrollTrigger, Flip, lenis and player.js. */
{
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const phone = matchMedia('(max-width: 800px)'), small = () => phone.matches;
  const saver = !!navigator.connection?.saveData, low = saver || (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 3;
  const clamp = gsap.utils.clamp, unit = clamp(0, 1), INK = 'rgb(33, 20, 43)';
  const top = $('.top'), menu = $('#menu'), burger = $('.burger'), mouse = { x: innerWidth * .7, y: innerHeight * .3 };

  /* smooth scroll: native on touch, eased on wheels */
  const lenis = calm || !fine ? null : new Lenis({ lerp: .12, anchors: true });
  if (lenis) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
  const jump = y => lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo({ top: y, behavior: 'instant' });
  const glide = (y, o = {}) => lenis ? lenis.scrollTo(y, { duration: 1.1, ...o }) : scrollTo({ top: y, behavior: calm ? 'instant' : 'smooth' });

  /* the keyhole: one shape opens and closes every page */
  const lock = $('.lock'), hole = $('.lock path'), lockHead = $('.lock-head'), state = { s: 0 };
  const key = s => {
    const p = (x, y) => `${(x * s).toFixed(2)} ${(y * s).toFixed(2)}`, r = (10 * s).toFixed(2);
    hole.setAttribute('d', 'M-400-400H400V400H-400Z' + (s > .002 ? `M${p(-4.6, 8.4)}L${p(-10, 28)}L${p(10, 28)}L${p(4.6, 8.4)}A${r} ${r} 0 1 0 ${p(-4.6, 8.4)}Z` : ''));
  };
  const turn = () => key(state.s);
  const closeKey = colour => {
    lock.style.setProperty('--k', colour); gsap.set([lock, lockHead], { visibility: 'visible' }); state.s = 9;
    return gsap.timeline().set(lockHead, { scale: 0, rotate: -50 })
      .to(state, { s: 1.15, duration: .5, ease: 'power3.inOut', onUpdate: turn }).to(state, { s: 0, duration: .26, ease: 'power2.in', onUpdate: turn })
      .to(lockHead, { scale: 1, rotate: 0, duration: .45, ease: 'back.out(1.8)' }, '-=.1');
  };
  const openKey = () => gsap.timeline({ onComplete: () => gsap.set([lock, lockHead], { visibility: 'hidden' }) })
    .to(lockHead, { scale: 0, rotate: 30, duration: .26, ease: 'back.in(1.6)' }).to(state, { s: 1.15, duration: .4, ease: 'back.out(1.5)', onUpdate: turn }, '-=.08').to(state, { s: 9.5, duration: .7, ease: 'power3.inOut', onUpdate: turn }, '-=.05');

  /* text splitting. The words are in the page once: whole words stay plain text, single letters are hidden behind the heading's label */
  const split = (el, by) => {
    if (el.dataset.done) return $$('.' + by, el);
    const words = el.textContent.trim().split(/\s+/); el.dataset.done = 1;
    const vis = document.createElement('span'); if (by === 'ch') { el.setAttribute('aria-label', words.join(' ')); vis.setAttribute('aria-hidden', 'true'); }
    words.forEach((w, i) => {
      const b = document.createElement('span'); b.className = by === 'ch' ? 'wd' : 'mw';
      if (by === 'ch') for (const c of w) b.append(Object.assign(document.createElement('span'), { className: 'ch', textContent: c })); else b.append(Object.assign(document.createElement('span'), { className: by, textContent: w }));
      vis.append(b, i < words.length - 1 ? ' ' : '');
    });
    el.replaceChildren(vis); return $$('.' + by, el);
  };

  /* cursor tag */
  const cur = $('.cursor'), curT = $('.cursor span'), cx = gsap.quickTo(cur, 'x', { duration: .22, ease: 'power3' }), cy = gsap.quickTo(cur, 'y', { duration: .22, ease: 'power3' });
  const label = t => { cur.classList.toggle('on', !!t); if (t) curT.textContent = t; };
  const view = OddViewer({ calm, quality: () => !saver && innerWidth * Math.min(devicePixelRatio, 2) > 900 ? 'high' : 'light', onOpen: () => { lenis?.stop(); label(); $$('video.loop,video.heroloop').forEach(v => v.pause()); }, onClose: () => { lenis?.start(); $$('video.loop,video.heroloop').forEach(v => v.dataset.near && v.play().catch(() => {})); } });
  addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (!fine) return; cx(e.clientX); cy(e.clientY); label(view.isOpen ? '' : e.target.closest?.('[data-cursor]')?.dataset.cursor); }, { passive: true });

  /* the mascot watches, blinks and can be poked */
  let eye = [], tick = 0; const eyes = () => { eye = $$('.logo').map(l => ({ l, p: $('.pupil', l), x: 0, y: 0 })); };
  const blink = (l, n = 1) => { l.classList.add('blink'); setTimeout(() => { l.classList.remove('blink'); if (n > 1) setTimeout(() => blink(l, n - 1), 110); }, 130); };
  if (!calm) {
    gsap.ticker.add(time => {
      if (++tick % (fine ? 2 : 4)) return;
      if (!fine) { mouse.x = innerWidth * (.5 + Math.cos(time * .7) * .5); mouse.y = innerHeight * (.5 + Math.sin(time * 1.1) * .5); }
      for (const e of eye) {
        const r = e.l.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
        const dx = mouse.x - (r.left + r.width * .716), dy = mouse.y - (r.top + r.height * .5), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / (r.width * .6)) * 31;
        e.x += (dx / d * k - e.x) * .22; e.y += (dy / d * k - e.y) * .22; e.p.setAttribute('transform', `translate(${e.x.toFixed(1)} ${e.y.toFixed(1)})`);
      }
    });
    (function wait() { gsap.delayedCall(gsap.utils.random(2.4, 5.5), () => { if (!document.hidden) eye.forEach(e => blink(e.l, Math.random() < .25 ? 2 : 1)); wait(); }); })();
  }

  /* how each campaign's artwork arrives: every arrangement has its own way in */
  const arrive = (art, dir = 1, delay = 0) => {
    const a = $$('.a', art), kind = art.className.split('art-')[1], d = { delay, duration: 1.1, ease: 'expo.out', clearProps: 'clipPath' };
    gsap.killTweensOf(a); gsap.set(a, { clearProps: 'x,y,rotation,scale,clipPath' });
    if (kind === 'comic') return gsap.from(a, { ...d, y: dir * 260, rotation: i => [-30, 24, 20, -26][i], scale: .7, stagger: .07, ease: 'back.out(1.3)' });
    if (kind === 'tour') return gsap.from(a, { ...d, x: i => [-1, 1, 1][i] * 380, stagger: .1 });
    if (kind === 'window') return gsap.fromTo(a, { clipPath: i => i ? 'inset(0% 0% 100% 0%)' : 'inset(0% 50% 0% 50%)' }, { ...d, clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'power3.inOut', stagger: .16 });
    if (kind === 'reel') return gsap.from(a, { ...d, x: i => [0, 170, -170][i], scale: i => i ? .7 : .86, rotation: i => [0, 9, -9][i], stagger: .06 });
    if (kind === 'slices') return gsap.from(a, { ...d, y: i => (i % 2 ? -1 : 1) * innerHeight, duration: 1.3, stagger: .06 });
    return gsap.from(a, { ...d, y: 560, stagger: { each: .1, from: 'center' }, duration: 1.4 });
  };

  /* drag with momentum for sideways galleries; touch keeps its native swipe */
  const draggable = (el, on) => {
    let down = null, v = 0, raf = 0;
    const coast = () => { el.scrollLeft -= v; v *= .94; if (Math.abs(v) > .4) raf = requestAnimationFrame(coast); else el.classList.remove('grab'); };
    on(el, 'pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; cancelAnimationFrame(raf); down = { x: e.clientX, s: el.scrollLeft, t: e.clientX, moved: false }; v = 0; });
    on(window, 'pointermove', e => { if (!down) return; if (!down.moved && Math.abs(e.clientX - down.x) < 6) return; down.moved = true; el.classList.add('grab'); v = v * .4 + (e.clientX - down.t) * .6; down.t = e.clientX; el.scrollLeft = down.s - (e.clientX - down.x); });
    on(window, 'pointerup', () => { if (!down) return; if (down.moved) { el.dataset.dragged = 1; setTimeout(() => delete el.dataset.dragged, 60); calm ? el.classList.remove('grab') : coast(); } down = null; });
    on(el, 'click', e => { if (el.dataset.dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
    on(el, 'keydown', e => { if (e.target !== el || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); el.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * innerWidth * .5, behavior: calm ? 'auto' : 'smooth' }); });
    return () => cancelAnimationFrame(raf);
  };

  /* one page's worth of behaviour; returns a clean-up */
  function start(first) {
    const off = [], page = $('#page'), on = (el, t, f, o) => { el.addEventListener(t, f, o); off.push(() => el.removeEventListener(t, f, o)); };
    eyes();
    const here = page.dataset.file || location.pathname.split('/').pop() || 'index.html';
    $$('.top nav a').forEach(a => a.getAttribute('href') === here ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));

    /* phones: only the two loops nearest the middle of the screen play, and a new one starts once the scroll settles */
    const seen = new Set(); let calmDown = 0;
    const two = () => {
      const far = v => { const r = v.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2); };
      const list = [...seen].map(v => [far(v), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]), go = new Set(list.slice(0, low ? 1 : 2));
      list.forEach(v => {
        if (!go.has(v)) { delete v.dataset.near; return v.pause(); }
        v.dataset.near = 1; if (!v.src) { v.src = v.dataset.m || v.dataset.src; v.addEventListener('playing', () => v.classList.add('ready'), { once: true }); }
        if (!view.isOpen && v.paused) v.play().catch(() => {});
      });
    };
    const rest = () => { clearTimeout(calmDown); calmDown = setTimeout(two, 170); };
    if (!fine) { on(document, 'scroll', rest, { passive: true, capture: true }); off.push(() => clearTimeout(calmDown)); }

    /* silent loops load and play only while they are on screen */
    const near = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting }) => {
      if (!isIntersecting) { delete v.dataset.near; seen.delete(v); return v.pause(); }
      if (calm || saver) return; if (!fine) { seen.add(v); return rest(); } v.dataset.near = 1;
      if (!v.src) { v.src = v.dataset.m && small() ? v.dataset.m : v.dataset.src; v.addEventListener('playing', () => v.classList.add('ready'), { once: true }); }
      if (!view.isOpen) v.play().catch(() => {});
    }), { threshold: .15 });
    $$('video.loop', page).forEach(v => near.observe(v)); off.push(() => near.disconnect());
    const hv = $('video.heroloop', page); if (hv) { const go = () => near.observe(hv); document.readyState === 'complete' ? go() : addEventListener('load', go, { once: true }); }

    $$('[data-film],.pz', page).forEach(b => on(b, 'click', () => view.open(b)));
    $$('.drag', page).forEach(d => off.push(draggable(d, on)));
    $$('[data-rail]', page).forEach(b => on(b, 'click', () => { const r = $('.rail', b.closest('[data-rails]') || page); r.scrollBy({ left: (r.firstElementChild.offsetWidth + 18) * (b.closest('[data-rails]') ? 2 : 1) * b.dataset.rail, behavior: calm ? 'auto' : 'smooth' }); }));
    $$('.ab-head,.peep,.ct-head,.me-head', page).forEach(h => on(h, 'click', () => { const l = $('.logo', h); if (calm) return; blink(l, 3); gsap.fromTo(h, { rotate: 0, scale: 1 }, { keyframes: { rotate: [0, -14, 11, -5, 0], scale: [1, .9, 1.07, .98, 1] }, duration: .9, ease: 'power2.out' }); }));

    /* buttons fill from where the pointer arrives, and lean towards it */
    $$('.btn', document).forEach(b => on(b, 'pointerenter', e => { const r = b.getBoundingClientRect(); b.style.setProperty('--mx', e.clientX - r.left + 'px'); b.style.setProperty('--my', e.clientY - r.top + 'px'); }));
    if (fine && !calm) $$('.mag', document).forEach(b => {
      const x = gsap.quickTo(b, 'x', { duration: .5, ease: 'power3' }), y = gsap.quickTo(b, 'y', { duration: .5, ease: 'power3' }), pull = b.classList.contains('reel') ? .34 : .22;
      on(b, 'pointermove', e => { const r = b.getBoundingClientRect(); x((e.clientX - r.left - r.width / 2 + +gsap.getProperty(b, 'x') * .4) * pull); y((e.clientY - r.top - r.height / 2) * pull * 1.4); });
      on(b, 'pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: .9, ease: 'elastic.out(1,.45)', overwrite: true, onComplete: () => { x(0); y(0); } }));
    });

    /* services: rows open, the picture wipes in from the direction you came */
    const svc = $('.svc', page);
    if (svc) {
      const li = $$('.svc-l li', svc), sv = $$('.sv', svc); let now = 0;
      const pick = i => {
        if (i === now) return; const d = i > now ? 1 : -1, was = now; now = i;
        sv.forEach((s, k) => { s.classList.toggle('was', k === was); s.classList.toggle('on', k === i); });
        li.forEach((l, k) => { l.classList.toggle('on', k === i); $('button', l).setAttribute('aria-expanded', k === i); });
        if (calm) return; gsap.killTweensOf([...sv, ...sv.flatMap(s => [...s.children])]); gsap.set(sv, { clearProps: 'clipPath' });
        gsap.fromTo(sv[i], { clipPath: d > 0 ? 'inset(100% 0% 0% 0%)' : 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: .75, ease: 'power3.inOut' });
        gsap.fromTo(sv[i].children, { yPercent: 22 * d }, { yPercent: 0, duration: .75, ease: 'power3.inOut' }); gsap.fromTo(sv[was].children, { yPercent: 0 }, { yPercent: -22 * d, duration: .75, ease: 'power3.inOut' });
      };
      li.forEach((l, i) => { if (fine) on(l, 'pointerenter', () => pick(i)); on($('button', l), 'click', () => pick(i)); on($('button', l), 'focus', e => e.target.matches(':focus-visible') && pick(i)); });
    }

    /* dots to notice */
    const dg = $('.dotg', page);
    if (dg) { dg.innerHTML = '<i></i>'.repeat(84); const hit = e => { const d = document.elementFromPoint(e.clientX, e.clientY); if (d?.parentNode === dg) { d.classList.add('hit'); setTimeout(() => d.classList.remove('hit'), 90); } }; on(dg, 'pointermove', hit); on(dg, 'pointerdown', hit); }

    /* work list: the preview follows the pointer, rows fill from the side you enter */
    const peek = $('.peek', page);
    if (peek && fine && !calm) {
      const px = gsap.quickTo(peek, 'x', { duration: .6, ease: 'power3' }), py = gsap.quickTo(peek, 'y', { duration: .6, ease: 'power3' }), pr = gsap.quickTo(peek, 'rotation', { duration: .8, ease: 'power3' }); let lx = 0;
      on($('.list', page), 'pointermove', e => { px(e.clientX + 150); py(e.clientY); pr(clamp(-16, 16, (e.clientX - lx) * 1.6)); lx = e.clientX; });
      on($('.list', page), 'pointerleave', () => gsap.to(peek, { opacity: 0, scale: .6, duration: .35 }));
      $$('.list a', page).forEach(a => on(a, 'pointerenter', e => {
        const r = a.getBoundingClientRect(), down = e.clientY < r.top + r.height / 2; a.style.setProperty('--o', down ? '0%' : '100%');
        if (!+gsap.getProperty(peek, 'opacity')) { gsap.set(peek, { x: e.clientX + 150, y: e.clientY }); px(e.clientX + 150, e.clientX + 150); py(e.clientY, e.clientY); lx = e.clientX; }
        const i = new Image(); i.src = a.dataset.img; i.alt = ''; peek.append(i); if (peek.children.length > 3) peek.firstChild.remove();
        gsap.fromTo(i, { clipPath: down ? 'inset(0% 0% 100% 0%)' : 'inset(100% 0% 0% 0%)', scale: 1.3 }, { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: .6, ease: 'power3.out' }); gsap.to(peek, { opacity: 1, scale: 1, duration: .35 });
      }));
    }

    /* campaign browser: one index decides the title, the words and the artwork, in the same frame */
    const show = $('.show', page);
    if (show && !small()) {
      const go = $$('[data-go]', show), sl = $$('.sl', show), sd = $$('.sd', show), pieces = $$('.sl .a', show), n = sl.length; let now = 0;
      const head = () => top.classList.toggle('nav-light', getComputedStyle(sl[now]).color !== INK);
      const pick = i => {
        if (i === now) return; const d = i > now ? 1 : -1, was = now; now = i;
        go.forEach((b, k) => { b.parentNode.classList.toggle('on', k === i); k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
        sl.forEach((s, k) => { s.classList.toggle('on', k === i); s.classList.toggle('was', k === was); }); sd.forEach((s, k) => s.classList.toggle('on', k === i)); head();
        if (calm) return; const a = $$('.a', sl[i]); gsap.killTweensOf(pieces); gsap.set(pieces, { clearProps: 'transform' });
        gsap.from(a, { y: 34 * d, duration: .55, ease: 'power3.out', stagger: .03, clearProps: 'transform' });
      };
      const st = ScrollTrigger.create({ trigger: show, start: 'top top', end: 'bottom bottom', onUpdate: s => pick(Math.min(n - 1, Math.floor(s.progress * n))), onToggle: s => s.isActive ? head() : top.classList.remove('nav-light') });
      const to = i => calm ? pick(i) : glide(st.start + (st.end - st.start) * (i + .5) / n);
      go.forEach((b, i) => { on(b, 'click', () => to(i)); on(b, 'keydown', e => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); const j = clamp(0, n - 1, i + k); go[j].focus({ preventScroll: true }); to(j); }); });
      off.push(() => { st.kill(); top.classList.remove('nav-light'); });
    }

    /* decode artwork before it is needed, so nothing stutters on reveal */
    const ready = new IntersectionObserver(es => es.forEach(async ({ target: t, isIntersecting }) => { if (!isIntersecting) return; ready.unobserve(t); for (const i of $$('img', t)) { i.loading = 'eager'; await i.decode().catch(() => {}); } }), { rootMargin: '180% 0px' });
    $$('.show,.spin,.bw', page).forEach(x => ready.observe(x)); off.push(() => ready.disconnect());

    /* poster ring: turns by itself while it is on screen. Pointing at a poster, dragging, the arrows or the pause button hold it; afterwards it eases back in */
    const bw = $('.bw', page);
    if (bw) {
      const r = $$('.r', bw), n = r.length, stepA = Math.PI * 2 / n, m = { i: calm ? 1 : 0 }; let rot = 0, v = 0, to = null, down = null, seen = false, over = 0, rest = 0, speed = 0, paused = false; const TURN = .1; // radians a second: one poster every 4.5 seconds
      const draw = () => {
        const w = r[0].offsetWidth, R = w * n / (Math.PI * 2) * 1.12, t = gsap.parseEase('power2.inOut')(m.i), R1 = Math.min(innerWidth * .34, innerHeight * .36);
        r.forEach((e, i) => {
          let a = i * stepA + rot; a = Math.atan2(Math.sin(a), Math.cos(a)); const c = Math.cos(a), g = i * stepA + rot - Math.PI / 2 + (1 - t) * 1.6;
          const x = gsap.utils.interpolate(Math.cos(g) * R1, Math.sin(a) * R, t), y = Math.sin(g) * R1 * (1 - t), z = (c - 1) * R * t;
          e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateY(${(a * 57.3 * t).toFixed(2)}deg) scale(${(.34 + .66 * t).toFixed(3)})`;
          const o = t < 1 ? 1 - t * (1 - unit((c + .05) / .4)) : unit((c + .05) / .4); e.style.opacity = o.toFixed(2); e.style.visibility = o < .02 ? 'hidden' : 'visible'; e.style.zIndex = Math.round(500 + c * 400); e.tabIndex = o > .6 && m.i > .9 ? 0 : -1;
        });
      };
      const run = (time, dt) => {
        if (!seen) return; const s = Math.min(dt, 50) / 1000, t = performance.now(), f = s * 60, was = rot;
        if (down) { speed = 0; rest = t + 1200; } // the hand is in charge
        else if (to !== null) { speed = 0; rot += (to - rot) * (1 - Math.pow(.88, f)); if (Math.abs(to - rot) < .001) { rot = to; to = null; rest = t + 1200; } }
        else if (Math.abs(v) > .0008) { speed = 0; rot += v * f; v *= Math.pow(.955, f); rest = t + 700; }
        else {
          const hold = calm || paused || view.isOpen || t < rest || t - over < 4000 || bw.matches(':focus-visible') || $(':focus-visible', bw);
          speed += ((hold ? 0 : TURN) - speed) * (1 - Math.exp(-s * (hold ? 5 : 1.8))); if (speed < .0005 && hold) speed = 0; rot -= speed * s;
        }
        if (rot !== was) draw();
      };
      gsap.ticker.add(run); off.push(() => gsap.ticker.remove(run));
      const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(bw); off.push(() => io.disconnect());
      const spin = d => { to = Math.round((to ?? rot) / stepA - d) * stepA; v = 0; if (calm) { rot = to; to = null; draw(); } };
      /* only a pointer that really moves onto a poster holds the ring, so scrolling to it with a resting mouse does not; a mouse left still for 4 seconds lets go */
      let px = null; on(bw, 'pointermove', e => { const at = e.clientX + ' ' + e.clientY; if (e.pointerType === 'mouse' && px !== null && at !== px) over = e.target.closest('.r') ? performance.now() : 0; px = at; }); on(bw, 'pointerleave', () => { over = 0; });
      const rb = $('[data-rot]', page); if (calm) rb.hidden = true; else on(rb, 'click', () => { paused = !paused; rb.classList.toggle('off', paused); rb.setAttribute('aria-label', paused ? 'Start rotation' : 'Pause rotation'); });
      on(bw, 'pointerdown', e => { if (e.button) return; down = { x: e.clientX, t: e.clientX, rot, moved: false }; v = 0; to = null; });
      on(window, 'pointermove', e => { if (!down) return; if (!down.moved && Math.abs(e.clientX - down.x) < 7) return; down.moved = true; const k = 1 / (r[0].offsetWidth * n / (Math.PI * 2) * 1.12); v = v * .5 + (e.clientX - down.t) * k * .5; down.t = e.clientX; rot = down.rot + (e.clientX - down.x) * k; draw(); });
      const up = () => { if (down?.moved) { bw.dataset.dragged = 1; setTimeout(() => delete bw.dataset.dragged, 60); v = clamp(-.16, .16, v); } down = null; };
      on(window, 'pointerup', up); on(window, 'pointercancel', up);
      on(bw, 'click', e => { const p = !bw.dataset.dragged && e.target.closest('.r'); if (p) view.open(p); });
      on(bw, 'keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); spin(k); } }); $$('[data-spin]', page).forEach(b => on(b, 'click', () => spin(+b.dataset.spin)));
      if (!calm) { const tw = gsap.to(m, { i: 1, ease: 'none', onUpdate: draw, scrollTrigger: { trigger: '.barrel', start: 'top 75%', end: 'top 2%', scrub: true } }); off.push(() => { tw.scrollTrigger.kill(); tw.kill(); }); }
      draw(); on(window, 'resize', draw);
    }

    /* poster exhibition: walk along the wall, or see everything at once */
    const gal = $('.gal', page);
    if (gal) {
      if (!window.Flip) { const s = document.createElement('script'); s.src = 'assets/js/Flip.min.js'; s.onload = () => gsap.registerPlugin(Flip); document.head.append(s); } // only this page needs it
      const wall = $('.wall', gal), pz = $$('.pz', wall); let last = 0, vel = 0;
      const lean = () => { const d = wall.scrollLeft - last; last = wall.scrollLeft; vel += (clamp(-26, 26, d * .55) - vel) * .14; if (Math.abs(vel) < .05 && !d) return; wall.style.setProperty('--v', gal.classList.contains('as-wall') ? vel.toFixed(2) : 0); };
      if (!calm && !low) { gsap.ticker.add(lean); off.push(() => gsap.ticker.remove(lean)); }
      $$('[data-wall]', gal).forEach(b => on(b, 'click', () => wall.scrollBy({ left: innerWidth * .6 * b.dataset.wall, behavior: calm ? 'auto' : 'smooth' })));
      $$('[data-view]', gal).forEach(b => on(b, 'click', () => {
        if (b.ariaPressed === 'true') return; $$('[data-view]', gal).forEach(x => x.setAttribute('aria-pressed', x === b)); const grid = b.dataset.view === 'grid', s = calm || !window.Flip ? null : Flip.getState(pz);
        gal.classList.toggle('as-grid', grid); gal.classList.toggle('as-wall', !grid); wall.style.setProperty('--v', 0); wall.scrollLeft = 0;
        const end = () => ScrollTrigger.refresh(); if (s) Flip.from(s, { duration: 1, ease: 'expo.inOut', stagger: .012, scale: true, onComplete: end }); else end();
      }));
      if (!calm) gsap.from(pz.slice(0, 9), { rotation: i => i % 2 ? 11 : -11, transformOrigin: '50% -20%', y: -90, duration: 1.8, ease: 'elastic.out(1,.5)', stagger: .07, delay: first ? .5 : .7, clearProps: 'all' });
    }

    inquiry(page, on);

    /* scroll-driven motion */
    const ctx = gsap.context(() => {
      $$('[data-nav]', page).forEach(s => ScrollTrigger.create({ trigger: s, start: 'top 44px', end: 'bottom 44px', onToggle: t => { if (!t.isActive) return; top.classList.toggle('on-dark', s.dataset.nav === 'dark'); top.classList.toggle('on-light', s.dataset.nav !== 'dark'); } }));
      if (calm) return;
      const lead = first ? .45 : .6;

      /* page titles: letters climb in and stretch */
      $$('.split', page).forEach(h => gsap.from(split(h, 'ch'), { yPercent: 46, rotate: i => (i % 2 ? 1 : -1) * 14, scale: .72, duration: 1.1, ease: 'expo.out', stagger: .022, delay: lead - .1 }));
      /* section titles: words rise through a mask, or stretch open with the scroll */
      $$('.wipe', page).forEach(h => gsap.from(split(h, 'wp'), { yPercent: 118, rotate: 5, duration: 1, ease: 'expo.out', stagger: .045, scrollTrigger: { trigger: h, start: 'top 88%' } }));
      if (small()) $$('.stretch', page).forEach(h => gsap.from(h, { scaleX: .7, transformOrigin: '0% 50%', duration: .9, ease: 'expo.out', clearProps: 'transform', scrollTrigger: { trigger: h, start: 'top 92%' } }));
      else $$('.stretch', page).forEach(h => gsap.fromTo(h, { '--fs': '62%' }, { '--fs': '104%', ease: 'none', scrollTrigger: { trigger: h, start: 'top 96%', end: 'top 45%', scrub: .4 } }));

      const hero = $('.hero', page);
      if (hero) {
        const L = $$('.title i', hero), veil = $('.veil', hero), hc = $$('.hc', hero), hf = $$('.hf', hero), im = hf.map(c => $('img', c)), W = innerWidth, H = innerHeight; let live = false;
        gsap.from(L, { yPercent: 130, '--w': 62, '--g': 200, duration: 1.4, ease: 'expo.out', stagger: .04, delay: lead, onComplete: () => { live = true; } });
        /* the work comes out of the keyhole and finds its place */
        gsap.from(hf, { x: i => W / 2 - hc[i].offsetLeft - hc[i].offsetWidth / 2, y: i => H * .36 - hc[i].offsetTop - hc[i].offsetHeight / 2, scale: .25, rotate: i => [-40, 25, -20, 30, -25, 40][i], duration: 1.35, ease: 'expo.out', stagger: .07, delay: lead + .1, onComplete: () => { if (!low && !small()) hf.forEach((h, i) => gsap.to(h, { y: [7, -8, 6, -7, 8, -6][i], rotate: [.8, -.9, 1, -.8, .7, -1][i], duration: 2.6 + i * .35, ease: 'sine.inOut', yoyo: true, repeat: -1, scrollTrigger: { trigger: hero, start: 'top top', end: '40% top', toggleActions: 'play pause resume pause' } })); } });
        /* each piece answers the cursor with its own depth and inertia */
        if (fine) { const q = im.map((m, i) => ({ x: gsap.quickTo(m, 'x', { duration: .7 + i * .16, ease: 'power3' }), y: gsap.quickTo(m, 'y', { duration: .8 + i * .14, ease: 'power3' }), r: gsap.quickTo(m, 'rotation', { duration: 1 + i * .1, ease: 'power3' }), d: [-26, 18, -42, 22, -34, 48][i] })); on(hero, 'pointermove', e => { if (scrollY > H * .5) return; const a = e.clientX / innerWidth - .5, b = e.clientY / innerHeight - .5; q.forEach(k => { k.x(a * k.d); k.y(b * k.d * .9); k.r(a * k.d * .12); }); }); }
        gsap.from($('.what', hero), { y: 34, duration: .9, ease: 'expo.out', delay: lead + .3 }); gsap.from($$('.look,.reel,.down', hero), { opacity: 0, duration: .8, delay: lead + .6, stagger: .08 });
        /* letters thin out near the cursor */
        const w = L.map(() => 112), follow = () => { if (!live || scrollY > H * .6) return; L.forEach((l, i) => { const r = l.getBoundingClientRect(), n = Math.max(0, 1 - Math.hypot(mouse.x - r.left - r.width / 2, (mouse.y - r.top - r.height / 2) * .7) / (innerWidth * .2)), t = 112 - n * 46; if (Math.abs(t - w[i]) < .3) return; w[i] += (t - w[i]) * .13; l.style.setProperty('--w', w[i].toFixed(1)); l.style.setProperty('--g', (800 - (112 - w[i]) * 9).toFixed(0)); }); };
        if (fine && !low) { gsap.ticker.add(follow); off.push(() => gsap.ticker.remove(follow)); }
        /* scroll through the keyhole into the footage */
        gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } })
          .to(veil, { scale: 12.5, ease: 'power2.in', duration: .6 }, 0).to(veil, { opacity: 0, duration: .08 }, .55)
          .fromTo('.hero-v video', { scale: 1.22 }, { scale: 1, ease: 'power1.out', duration: .9 }, 0)
          .to(hc, { x: i => (i < 3 ? -1 : 1) * [.42, .55, .4, .55, .4, .42][i] * innerWidth, y: i => [-.28, -.02, .34, .04, -.3, .34][i] * innerHeight, scale: i => [1.5, 1.9, 1.4, 1.8, 1.5, 1.6][i], rotate: i => (i < 3 ? -1 : 1) * [26, 14, 30, 16, 24, 32][i], duration: .46, stagger: .012, ease: 'power2.in' }, 0)
          .to($$('.what,.look,.down', hero), { opacity: 0, y: -40, duration: .12 }, 0)
          /* the two words part like doors: each scales as one piece from its outer side, its letters only ever spread apart, and both are gone before the keyhole is */
          .to('.w1', { scale: 1.45, x: () => small() ? 0 : -.05 * innerWidth, y: () => small() ? -.05 * innerHeight : 0, transformOrigin: small() ? '0% 100%' : '100% 100%', ease: 'power2.in', duration: .4 }, .06)
          .to('.w2', { scale: 1.45, x: () => small() ? 0 : .05 * innerWidth, transformOrigin: small() ? '0% 0%' : '0% 100%', ease: 'power2.in', duration: .4 }, .06)
          .to($$('.w1 i', hero), { x: i => (small() ? i : i - 2) * innerWidth * .012, ease: 'power2.in', duration: .4 }, .06).to($$('.w2 i', hero), { x: i => i * innerWidth * .012, ease: 'power2.in', duration: .4 }, .06)
          .to('.title', { opacity: 0, ease: 'power1.in', duration: .24 }, .2)
          .to('.reel', { opacity: 0, duration: .06 }, .94);
      }

      /* statement */
      const big = $('.big', page);
      if (big) {
        gsap.from($$('.mw>span', big), { yPercent: 116, rotate: 5, ease: 'power3.out', stagger: .5, scrollTrigger: { trigger: big, start: 'top 84%', end: 'bottom 66%', scrub: .5 } });
        $$('.pic', big).forEach(p => gsap.timeline({ scrollTrigger: { trigger: p, start: 'top 84%', end: 'top 42%', scrub: .5 } }).fromTo(p, { clipPath: 'inset(0% 50% 0% 50% round 20px)' }, { clipPath: 'inset(0% 0% 0% 0% round 20px)', ease: 'power2.out' }, 0).from($('img', p), { scale: 1.9, ease: 'power2.out' }, 0));
        if (!small()) $$('.dp', page).forEach((d, i) => gsap.fromTo(d, { y: [190, 60, 320][i], rotate: [-12, 10, -10][i] }, { y: [-110, -50, -190][i], rotate: [-3, 2, 5][i], ease: 'none', scrollTrigger: { trigger: '.say', start: 'top bottom', end: 'bottom top', scrub: true } }));
      }

      /* cards swing in edge-on, settle, then fly past you */
      const spin = $('.spin', page);
      if (spin) {
        const cl = $('.cluster', spin), cards = $$('.c', cl), tilt = { x: 0, y: 0 }, b = { r: -88 }, put = () => gsap.set(cl, { rotateY: b.r + tilt.x, rotateX: tilt.y }); gsap.set($('.spin-h', spin), { scale: .6, opacity: 0 });
        gsap.timeline({ scrollTrigger: { trigger: spin, start: 'top 60%', end: 'bottom bottom', scrub: true } }).to(b, { r: 0, duration: .44, ease: 'power2.out', onUpdate: put }, 0).to(b, { r: 12, duration: .2, ease: 'none', onUpdate: put }, .44)
          .to(cards, { z: 1500, opacity: 0, duration: .32, ease: 'power2.in', stagger: { each: .022, from: 'end' } }, .54).to($('.spin-h', spin), { scale: 1, opacity: 1, duration: .28, ease: 'power2.out' }, .62); put();
        if (fine) on(spin, 'pointermove', e => gsap.to(tilt, { x: (e.clientX / innerWidth - .5) * 22, y: -(e.clientY / innerHeight - .5) * 13, duration: .9, overwrite: true, onUpdate: put }));
      }
      /* phone campaign cards tip in from the side */
      if (show && small()) gsap.from($$('.sl', show), { rotate: 5, y: 70, transformOrigin: '0% 100%', duration: 1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: show, start: 'top 74%' } });

      /* campaign page */
      const cs = $('.case', page); if (cs) {
        arrive($('.art', cs), 1, lead + .1);
        $$('.case .a', page).forEach((a, i) => gsap.to(a, { yPercent: -[5, 13, 21, 9][i], ease: 'none', scrollTrigger: { trigger: cs, start: 'top top', end: 'bottom top', scrub: true } }));
        gsap.from($$('.case .who,.case .lead,.case .stat', page), { opacity: 0, x: -30, duration: .8, stagger: .08, delay: lead + .3 });
        $$('.st>p', page).forEach(p => gsap.from(p, { opacity: .7, x: 46, duration: .8, scrollTrigger: { trigger: p, start: 'top 86%', end: 'top 56%', scrub: true } }));
        gsap.from($$('.rail .pz', page), { x: 320, rotate: 7, duration: 1.2, ease: 'expo.out', stagger: .07, clearProps: 'transform', scrollTrigger: { trigger: '.rail', start: 'top 88%' } });
      }
      const nx = $('.next', page); if (nx && !small()) gsap.timeline({ scrollTrigger: { trigger: nx, start: 'top 90%', end: 'top 15%', scrub: true } }).fromTo('.next-i', { clipPath: 'inset(46% 0% 0% 62%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none' }, 0).from('.next h2', { x: -140, ease: 'none' }, 0);

      /* films open like shutters, alternating */
      if (small()) $$('.film', page).forEach((f, i) => gsap.from(f, { y: 54, rotate: i % 2 ? 2.5 : -2.5, duration: .7, ease: 'power3.out', clearProps: 'transform', scrollTrigger: { trigger: f, start: 'top 98%' } }));
      else $$('.film', page).forEach((f, i) => { const p = $('.play', f); gsap.from(p, { clipPath: i % 2 ? 'inset(0% 0% 100% 0% round 18px)' : 'inset(100% 0% 0% 0% round 18px)', duration: 1, ease: 'power4.inOut', clearProps: 'clipPath', scrollTrigger: { trigger: f, start: 'top 92%' } }); gsap.from($$('img,video', p), { yPercent: i % 2 ? 24 : -24, duration: 1, ease: 'power4.inOut', clearProps: 'transform', scrollTrigger: { trigger: f, start: 'top 92%' } }); });
      $$('.widefilm', page).forEach(w => gsap.from(w, { clipPath: 'inset(18% 24% round 40px)', scrollTrigger: { trigger: w, start: 'top 92%', end: 'top 25%', scrub: true } }));
      $$('.list li', page).forEach((l, i) => gsap.from($('h3', l), { x: i % 2 ? 120 : -120, opacity: 0, duration: .9, ease: 'expo.out', scrollTrigger: { trigger: l, start: 'top 97%' } }));

      /* see all my works: each hand of cards opens as it arrives, the keyhole opens on the game, three rows drift past each other */
      $$('.fan', page).forEach(f => { const c = $$('.fc', f), m = (c.length - 1) / 2; gsap.from(c, { xPercent: i => (m - i) * (c.length > 3 ? 62 : 74), yPercent: 46, rotate: i => (m - i) * 13, ...(small() ? { duration: .9, ease: 'back.out(1.25)', stagger: .06, clearProps: 'transform,willChange', scrollTrigger: { trigger: f, start: 'top 82%' } } : { ease: 'power2.out', stagger: .05, scrollTrigger: { trigger: f, start: 'top 98%', end: 'top 34%', scrub: .5 } }) }); });
      $$('.kh', page).forEach(k => gsap.from(k, { scale: .16, rotate: -24, ease: 'back.out(1.3)', ...(small() ? { duration: .9, clearProps: 'transform', scrollTrigger: { trigger: k.parentNode, start: 'top 82%' } } : { scrollTrigger: { trigger: k.parentNode, start: 'top 90%', end: 'top 30%', scrub: .5 } }) }));
      const flow = $('.flow', page); if (flow) $$('.fr', flow).forEach(r => {
        const t = $('.ft', r); if (small()) { if (+r.dataset.dir > 0) r.scrollLeft = 150; gsap.fromTo(t, { x: -34 * r.dataset.dir }, { x: 34 * r.dataset.dir, ease: 'none', scrollTrigger: { trigger: flow, start: 'top bottom', end: 'bottom top', scrub: true } }); return; }
        const far = () => Math.min(0, innerWidth * 1.04 - t.scrollWidth), d = +r.dataset.dir;
        gsap.fromTo(t, { x: () => d < 0 ? 0 : far() }, { x: () => d < 0 ? far() : 0, ease: 'none', scrollTrigger: { trigger: flow, start: 'top bottom', end: 'bottom top', scrub: .6, invalidateOnRefresh: true } });
        on(r, 'focusin', e => { if (!e.target.matches(':focus-visible')) return; const b = e.target.getBoundingClientRect(); if (b.left < 20 || b.right > innerWidth - 20) gsap.to(t, { x: '+=' + (innerWidth / 2 - b.left - b.width / 2), duration: .4 }); });
      });
      /* the full page: campaign art arrives the way it does on its own page, sites tip up, videos and posts are dealt in */
      $$('.cg-p', page).forEach(c => ScrollTrigger.create({ trigger: c, start: 'top 84%', once: true, onEnter: () => arrive($('.art', c)) }));
      if (small()) $$('.ws-g,.cg', page).forEach(g => gsap.from([...g.children].slice(0, 3), { x: 130, rotate: 4, duration: .9, ease: 'expo.out', stagger: .07, clearProps: 'transform', scrollTrigger: { trigger: g, start: 'top 88%' } }));
      else $$('.ws-g li', page).forEach((l, i) => gsap.from($('.ws-p', l), { rotationX: 38, transformPerspective: 1100, transformOrigin: '50% 100%', y: 90, scale: .92, ease: 'power2.out', scrollTrigger: { trigger: l, start: 'top 100%', end: 'top 48%', scrub: .4 } }));
      $$('.aw .rail', page).forEach(r => gsap.from($$(':scope>*', r).slice(0, 7), { x: 260, rotate: 9, duration: 1.1, ease: 'expo.out', stagger: .06, clearProps: 'transform', scrollTrigger: { trigger: r, start: 'top 90%' } }));
      const wg = $('.gm-i', page); if (wg) gsap.from(wg, { rotate: -7, y: 90, scale: .88, ease: 'power2.out', scrollTrigger: { trigger: wg, start: 'top 98%', end: 'top 46%', scrub: .5 } });

      /* mascots roll in */
      $$('.me-head,.ab-head', page).forEach(e => gsap.from($('svg', e), { rotate: -70, yPercent: 60, scale: .5, duration: 1.3, ease: 'elastic.out(1,.7)', delay: e.matches('.ab-head') ? lead + .1 : 0, scrollTrigger: { trigger: e, start: 'top 92%' } }));
      const ch = $('.ct-head', page); if (ch) gsap.from($('svg', ch), { yPercent: 70, rotate: 24, scale: .6, duration: 1.2, ease: 'back.out(1.6)', delay: lead + .2 });

      /* about: words light up, the posters roll past, steps stack */
      $$('.lit', page).forEach(p => { if (!p.dataset.done) { p.dataset.done = 1; p.innerHTML = p.textContent.trim().split(/\s+/).map(w => `<span>${w.replace(/</g, '&lt;')}</span>`).join(' '); } gsap.from($$('span', p), { opacity: .55, stagger: .05, ease: 'none', scrollTrigger: { trigger: p, start: 'top 82%', end: 'bottom 50%', scrub: true } }); });
      const strip = $('.ab-strip', page); if (strip) gsap.fromTo(strip, { x: innerWidth * .25 }, { x: () => innerWidth - strip.scrollWidth, ease: 'none', scrollTrigger: { trigger: strip, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true } });
      if (dg) gsap.from($$('i', dg), { scale: 0, duration: .7, ease: 'back.out(2)', stagger: { grid: 'auto', from: 'random', amount: .7 }, clearProps: 'scale', scrollTrigger: { trigger: dg, start: 'top 85%' } });
      $$('.steps li', page).forEach((l, i, all) => all[i + 1] && gsap.to(l.firstElementChild, { scale: .93 + i * .012, ease: 'none', scrollTrigger: { trigger: all[i + 1], start: 'top 85%', end: 'top 20%', scrub: true } }));

      /* the ending: the keyhole again, and this time someone looks back */
      const end = $('.end', page); if (end) {
        gsap.timeline({ scrollTrigger: { trigger: end, start: 'top 78%', end: small() ? 'top -10%' : 'top 8%', scrub: .4 } }).from($$('.ln>span', end), { yPercent: 112, rotate: 4, stagger: .18, ease: 'power3.out' }, 0);
        gsap.timeline({ scrollTrigger: { trigger: '.peep', start: 'top 96%', end: 'center 58%', scrub: .5 } }).from('.peep>svg', { scale: .12, transformOrigin: '50% 40%', ease: 'power2.out', duration: .6 }, 0).from('.peep-in', { y: 430, rotation: -26, transformOrigin: '50% 100%', ease: 'back.out(1.4)', duration: .6 }, .4);
      }
    }, page);
    off.push(() => ctx.revert());
    return () => off.forEach(f => f());
  }

  /* the inquiry: five short questions, one at a time */
  function inquiry(page, on) {
    const form = $('#brief', page); if (!form) return;
    const q = $$('.q', form), note = $('#note', page), done = $('#done', page), back = $('.back', form), next = $('.nxt .bl', form), mail = $('.ways a[href^=mailto]', page).textContent, el = form.elements; let at = 0, cur = 'INR', like = '';
    const val = k => el[k].value.trim(), picked = n => $$(`input[name=${n}]:checked`, form).map(i => i.value), say = t => { note.textContent = t; };
    const data = () => ({ what: picked('what').join(', '), budget: picked('budget' + cur)[0] || '', msg: val('msg'), via: picked('via')[0] || '', name: val('who'), email: val('email'), phone: val('phone') });
    const asked = new URLSearchParams(page.dataset.query || location.search).get('like'), known = JSON.parse(form.dataset.likes)[asked];
    if (known) { like = known[1]; const b = $$('input[name=what]', form).find(i => i.value === known[0]); if (b) b.checked = true; $('.hint', q[0]).textContent = `You liked ${like} Pick as many as you like.`; }

    const currency = c => { cur = c; $$('[data-cur]', form).forEach(b => b.setAttribute('aria-pressed', b.dataset.cur === c)); $$('[data-for]', form).forEach(d => { d.hidden = d.dataset.for !== c; }); };
    $$('[data-cur]', form).forEach(b => on(b, 'click', () => currency(b.dataset.cur)));
    if (!/^(Asia\/(Kolkata|Calcutta))$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)) currency('USD');
    const via = () => { const v = picked('via')[0]; $('.f-mail label', form).textContent = v === 'Email' || !v ? 'Email' : 'Email (optional)'; $('.f-tel label', form).textContent = v === 'Email' ? 'Phone number (optional)' : v === 'WhatsApp' ? 'WhatsApp number' : 'Phone number'; };
    $$('input[name=via]', form).forEach(i => on(i, 'change', () => { via(); say(''); })); on(form, 'input', e => { e.target.removeAttribute('aria-invalid'); if (note.textContent) say(''); });

    const mailOk = v => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v), telOk = v => { const n = v.replace(/\D/g, '').length; return n >= 8 && n <= 15; }, bad = (k, t) => { el[k].setAttribute('aria-invalid', 'true'); el[k].focus(); say(t); return false; };
    const check = i => {
      const d = data();
      if (i === 0 && !d.what) { say('Pick at least one. “Something Else” counts.'); return false; }
      if (i === 1 && !d.budget) { say('Pick a range, or choose “Flexible, advise me”.'); return false; }
      if (i === 3) {
        if (!d.via) { say('Choose how you would like to hear back.'); return false; }
        if (d.via === 'Email' ? !mailOk(d.email) : d.email && !mailOk(d.email)) return bad('email', d.email ? 'That email address looks incomplete.' : 'Add your email so I can reply.');
        if (d.via !== 'Email' ? !telOk(d.phone) : d.phone && !telOk(d.phone)) return bad('phone', d.phone ? 'That number looks too short or too long.' : 'Add your number, with the country code if it is outside India.');
      }
      return true;
    };
    const sum = () => {
      const d = data(), rows = [['Making', d.what, 0], ['Budget', `${d.budget} (${cur})`, 1], ['Project', d.msg || 'We’ll talk about it', 2], ['Contact by', [d.via, d.via === 'Email' ? d.email : d.phone, d.name].filter(Boolean).join(', '), 3]];
      $('.sum', form).replaceChildren(...rows.flatMap(([k, v, i]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'), b = document.createElement('button'); dt.textContent = k; dd.textContent = v; b.type = 'button'; b.textContent = 'Edit'; b.setAttribute('aria-label', 'Edit ' + k.toLowerCase()); b.onclick = () => to(i); dd.append(b); return [dt, dd]; }));
    };
    const to = i => {
      const d = i > at ? 1 : -1, n = q[i]; say(''); if (i === 4) sum(); if (i === 3) via();
      q.forEach((f, k) => { f.hidden = k !== i; f.classList.toggle('on', k === i); }); at = i;
      $('.pbar i', form).style.transform = `scaleX(${(i + 1) / 5})`; $('.pbar', form).setAttribute('aria-valuenow', i + 1); $('.pnote', form).textContent = i === 4 ? 'Last look' : `Question ${i + 1} of 5`;
      back.hidden = !i; next.textContent = i === 4 ? 'Send it' : i === 2 && !val('msg') ? 'Skip' : 'Next';
      if (!calm) gsap.fromTo(n.children, { x: 70 * d, opacity: 0 }, { x: 0, opacity: 1, duration: .55, ease: 'expo.out', stagger: .05, clearProps: 'all' });
      $('legend', n).focus({ preventScroll: true }); const r = form.getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * .6) glide(scrollY + r.top - 90);
    };
    on(el.msg, 'input', () => { if (at === 2) next.textContent = val('msg') ? 'Next' : 'Skip'; });
    on(back, 'click', () => to(at - 1));
    on(form, 'submit', async e => {
      e.preventDefault(); if (form.ariaBusy === 'true') return; if (!check(at)) return; if (at < 4) return to(at + 1);
      const d = data(), msg = [`Budget: ${d.budget} (${cur})`, `Contact by: ${d.via}`, ...(like ? [`Liked: ${like}`] : []), '', d.msg || '(no description)'].join('\n');
      const mailto = `mailto:${mail}?subject=${encodeURIComponent('New project' + (d.name ? ' from ' + d.name : ''))}&body=${encodeURIComponent(`Making: ${d.what}\n${msg}\n\n${d.name}\n${d.email}\n${d.phone}`)}`;
      form.ariaBusy = 'true'; note.classList.add('ok'); say('Sending…');
      try {
        // plain text keeps this a simple request, which Google scripts accept from other sites
        const r = await fetch(form.dataset.url, { method: 'POST', body: JSON.stringify({ ...d, msg, website: val('website') }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: AbortSignal.timeout(25000) }).then(r => r.json());
        if (!r.ok) throw r; // success is only shown when the script confirms it
        $('p', done).textContent = r.reply ? `Your project is in my inbox, and a note is on its way to ${d.email}. Check spam if it hides.` : d.via === 'Email' ? `Your project is in my inbox. I’ll write to ${d.email} soon.` : `Your project is in my inbox. I’ll reach you on ${d.phone} soon.`;
        $('.wa', done).hidden = d.via !== 'WhatsApp'; form.hidden = true; done.hidden = false; done.focus({ preventScroll: true });
        const l = $('.ct-head .logo', page); if (l && !calm) { blink(l, 3); gsap.fromTo('.ct-head', { rotate: 0 }, { keyframes: { rotate: [0, -18, 14, -8, 0] }, duration: 1 }); gsap.from(done.children, { yPercent: 60, opacity: 0, duration: .9, ease: 'expo.out', stagger: .08, clearProps: 'all' }); }
        const y = done.getBoundingClientRect().top; if (y < 0 || y > innerHeight * .6) glide(scrollY + y - 110);
      } catch {
        say('That did not go through. Your answers are still here. '); const a = document.createElement('a'); a.href = mailto; a.textContent = 'Send it by email instead.'; note.append(a);
      }
      note.classList.remove('ok'); form.ariaBusy = 'false';
    });
  }

  /* page changes: close the keyhole, swap the page, open it */
  const parts = h => { const [u, hash = ''] = h.split('#'), [f, s = ''] = u.split('?'); return { file: f || 'index.html', query: s, hash }; };
  let stop, busy = false, live = location.pathname.split('/').pop() || 'index.html';
  try { history.scrollRestoration = 'manual'; } catch { /* fine without it */ }
  const keep = () => { try { history.replaceState({ ...history.state, y: scrollY }, ''); } catch { /* not allowed in some frames */ } };
  async function go(href, push = true, y = 0, colour = '#d4ff00') {
    if (busy) return; busy = true; closeMenu(); label(); const { file, query, hash } = parts(href);
    const want = fetch(file).then(r => { if (!r.ok) throw r; return r.text(); }); want.catch(() => {});
    try {
      if (calm) await want; else { lenis?.stop(); await closeKey(colour); }
      const doc = new DOMParser().parseFromString(await want, 'text/html'), next = doc.getElementById('page'); if (!next) throw 0;
      stop?.(); next.dataset.file = file; next.dataset.query = query; $('#page').replaceWith(next); document.title = doc.title; live = file;
      for (const s of ['meta[name=description]', 'link[rel=canonical]', 'meta[property="og:url"]', 'meta[property="og:title"]']) { const a = $(s), b = doc.querySelector(s); if (a && b) a.replaceWith(b); }
      if (push) { try { history.pushState({}, '', href); } catch { /* framed previews may refuse */ } }
      lenis?.start(); top.classList.remove('on-dark', 'on-light', 'hide', 'nav-light'); jump(0); stop = start(false); ScrollTrigger.refresh(); const to = push && hash && document.getElementById(hash); jump(to ? to.getBoundingClientRect().top + scrollY : y); ScrollTrigger.update(); if (!calm) openKey();
      const m = $('main', next); m.tabIndex = -1; m.focus({ preventScroll: true }); m.style.outline = 'none';
    } catch { location.href = href; }
    busy = false;
  }
  addEventListener('click', e => {
    const a = e.target.closest?.('a[href]'); if (!a || a.target || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const h = a.getAttribute('href');
    if (!lenis && /^#[\w-]+$/.test(h)) { const t = document.getElementById(h.slice(1)); if (t) { e.preventDefault(); glide(t.getBoundingClientRect().top + scrollY); } return; }
    if (!/^[\w-]+\.html(\?[\w=&-]+)?(#[\w-]+)?$/.test(h)) return; e.preventDefault(); const p = parts(h);
    if (p.file === live && !p.query) { closeMenu(); const t = p.hash && document.getElementById(p.hash); glide(t ? t.getBoundingClientRect().top + scrollY : 0); return; }
    keep(); const plate = a.classList.contains('next') && getComputedStyle(a).color === INK ? getComputedStyle(a).backgroundColor : undefined; go(h, true, 0, plate);
  });
  addEventListener('popstate', e => { const f = location.pathname.split('/').pop() || 'index.html'; if (f !== live) go((/\.html$/.test(f) ? f : 'index.html') + location.search, false, e.state?.y || 0); });

  /* header tucks away on the way down; menu */
  let last = 0;
  /* the WhatsApp helper waits until the opening screen is done, and steps aside for the poster controls and the footer, which has its own link. Its code loads on first use. */
  const bubble = $('.chat-b'), peek = () => {
    const r = $('.bf .row')?.getBoundingClientRect(), covers = r && r.top < innerHeight - 10 && r.bottom > innerHeight - 95; // never sit on the poster controls
    const from = small() && $('.hero') ? $('.hero').offsetHeight - innerHeight * .3 : innerHeight * .6; // on phones the showreel button spans the opening screen
    bubble.classList.toggle('on', !covers && scrollY > from && scrollY < document.documentElement.scrollHeight - innerHeight * 1.25);
  };
  let helper; addEventListener('click', e => {
    const a = e.target.closest?.('[data-chat]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); closeMenu();
    (helper ||= new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: bubble.dataset.src, onload: () => OddChat.ready.then(ok, no), onerror: no })))).then(() => OddChat.open(a)).catch(() => { helper = null; location.href = a.href; });
  });
  addEventListener('scroll', () => { const y = scrollY; if (Math.abs(y - last) > 6) { top.classList.toggle('hide', y > last && y > 90 && !menu.classList.contains('open')); last = y; } peek(); }, { passive: true });
  const others = () => [$('#page'), $('.brand')];
  function closeMenu() { if (menu.hidden || !menu.classList.contains('open')) return; menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); others().forEach(x => { x.inert = false; }); lenis?.start(); setTimeout(() => { if (!menu.classList.contains('open')) menu.hidden = true; }, calm ? 0 : 800); }
  burger.onclick = () => {
    if (menu.classList.contains('open')) return closeMenu();
    menu.hidden = false; void menu.offsetWidth; menu.classList.add('open'); burger.setAttribute('aria-expanded', 'true'); others().forEach(x => { x.inert = true; }); lenis?.stop();
    if (!calm) gsap.fromTo($$('nav a span', menu), { yPercent: 115, rotate: 6 }, { yPercent: 0, rotate: 0, duration: .8, ease: 'expo.out', stagger: .06, delay: .2 });
  };
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('open')) { closeMenu(); burger.focus(); } });
  phone.addEventListener('change', () => { closeMenu(); const y = scrollY; stop?.(); stop = start(true); ScrollTrigger.refresh(); jump(Math.min(y, document.documentElement.scrollHeight - innerHeight)); });

  /* first visit: the head pops up, looks around, the keyhole opens */
  if (calm) stop = start(true);
  else {
    lock.style.setProperty('--k', '#d4ff00'); key(0); gsap.set([lock, lockHead], { visibility: 'visible' });
    gsap.fromTo(lockHead, { scale: 0, rotate: -60 }, { scale: 1, rotate: 0, duration: .7, ease: 'elastic.out(1,.6)' });
    const least = new Promise(r => setTimeout(r, 620)), fonts = Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1200))]);
    Promise.all([fonts, least]).then(() => { eyes(); $$('.lock-head .logo').forEach(l => blink(l)); stop = start(true); openKey(); ScrollTrigger.refresh(); });
  }
  addEventListener('load', () => ScrollTrigger.refresh());
}
