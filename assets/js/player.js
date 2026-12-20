/* Odd Thinkers viewer: films with sound and full controls, posters that grow out of their thumbnail. */
window.OddViewer = ({ calm, onOpen, onClose, quality }) => {
  const $ = s => document.querySelector(s), box = $('.box'), inner = $('.box-in'), title = $('.box-t'), bars = [$('.bar.t'), $('.bar.b')];
  const play = $('.c-play'), seek = $('.c-seek'), time = $('.c-time'), mute = $('.c-mute'), vol = $('.c-vol'), full = $('.c-full');
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
  const icon = { play: svg('M7 4v16l13-8z'), pause: svg('M6 4h4v16H6zM14 4h4v16h-4z'), on: svg('M3 9v6h4l6 5V4L7 9zM16 8a5 5 0 0 1 0 8M18.5 5a9 9 0 0 1 0 14'), off: svg('M3 9v6h4l6 5V4L7 9zM15.5 9.5l1.2-1.2 2 2 2-2 1.2 1.2-2 2 2 2-1.2 1.2-2-2-2 2-1.2-1.2 2-2z'), full: svg('M4 4h7v3H7v4H4zM20 20h-7v-3h4v-4h3z') };
  let set = [], at = 0, from = null, film = null, closing = false, level = 1;
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const fill = (el, p) => el.style.setProperty('--p', p + '%');

  const paint = () => {
    if (!film) return;
    play.innerHTML = film.paused ? icon.play : icon.pause; play.setAttribute('aria-label', film.paused ? 'Play' : 'Pause');
    const quiet = film.muted || !film.volume; mute.innerHTML = quiet ? icon.off : icon.on; mute.setAttribute('aria-label', quiet ? 'Turn sound on' : 'Mute');
    vol.value = quiet ? 0 : film.volume * 100; fill(vol, vol.value);
  };
  const progress = () => {
    if (!film?.duration) return;
    const p = film.currentTime / film.duration * 1000; if (!seek.matches(':active')) seek.value = p; fill(seek, p / 10);
    const t = `${clock(film.currentTime)} / ${clock(film.duration)}`; if (time.textContent !== t) { time.textContent = t; seek.setAttribute('aria-valuetext', t.replace('/', 'of')); }
  };

  const show = (el, dir = 0) => {
    film?.pause(); film = null; box.classList.remove('wait');
    let node;
    if (el.dataset.film) {
      node = film = document.createElement('video');
      film.src = quality() === 'high' && el.dataset.hd ? el.dataset.hd : el.dataset.film;
      film.poster = el.dataset.poster; film.playsInline = true; film.preload = 'auto'; film.volume = level; if ('wide' in el.dataset) film.className = 'wide';
      for (const e of ['play', 'pause', 'volumechange']) film.addEventListener(e, paint);
      for (const e of ['timeupdate', 'loadedmetadata']) film.addEventListener(e, progress);
      film.addEventListener('waiting', () => box.classList.add('wait')); film.addEventListener('playing', () => box.classList.remove('wait')); film.addEventListener('canplay', () => box.classList.remove('wait'));
      film.addEventListener('error', () => { box.classList.remove('wait'); title.textContent = 'This film did not load. Please check your connection and try again.'; });
      film.addEventListener('click', toggle); seek.value = 0; fill(seek, 0); time.textContent = '0:00';
    } else {
      node = new Image(); node.alt = el.querySelector('img')?.alt || el.dataset.title; node.draggable = false;
      const thumb = el.querySelector('img'); node.width = thumb?.naturalWidth || 900; node.height = thumb?.naturalHeight || 1200;
      node.src = thumb?.currentSrc || el.dataset.full; const big = new Image(); big.src = el.dataset.full; big.decode().then(() => { if (node.isConnected) { node.src = big.src; node.width = big.naturalWidth; node.height = big.naturalHeight; } }).catch(() => {});
    }
    const old = inner.firstElementChild;
    if (dir && old && !calm) {
      old.style.gridArea = node.style.gridArea = '1/1';
      gsap.to(old, { x: -dir * innerWidth * .6, rotate: -dir * 9, opacity: 0, duration: .45, ease: 'power3.in', onComplete: () => old.remove() });
      gsap.from(node, { x: dir * innerWidth * .6, rotate: dir * 9, opacity: 0, duration: .7, ease: 'expo.out', delay: .16 });
    } else old?.remove();
    inner.append(node); title.textContent = el.dataset.title; box.classList.toggle('pic-on', !film); paint();
    return node;
  };
  const start = () => film?.play().catch(() => { film.muted = true; film.play().catch(() => {}); });
  const toggle = () => film && (film.paused ? start() : film.pause());

  /* thumbnail to full view and back: the same picture, moved and scaled */
  const fly = (node, el, back) => {
    const a = (el.querySelector('img') || el).getBoundingClientRect(), b = node.getBoundingClientRect();
    if (!b.width || !a.width || a.bottom < -200 || a.top > innerHeight + 200) return null;
    const there = { x: a.left + a.width / 2 - b.left - b.width / 2, y: a.top + a.height / 2 - b.top - b.height / 2, scale: Math.max(a.width / b.width, a.height / b.height) };
    return back ? gsap.to(node, { ...there, duration: .55, ease: 'power3.inOut' }) : gsap.from(node, { ...there, duration: .8, ease: 'expo.out' });
  };

  const open = el => {
    set = el.dataset.film ? [el] : [...document.querySelectorAll(el.classList.contains('r') ? '#page .r' : '#page .pz')].sort((a, b) => a.dataset.o - b.dataset.o);
    at = set.indexOf(el); from = el; closing = false; gsap.killTweensOf([...bars, inner, '.ctl,.box-t,.box-x,.box-p,.box-n']);
    box.classList.toggle('solo', set.length < 2); box.showModal(); onOpen(); const node = show(el);
    if (calm) { gsap.set(bars, { scaleY: 1 }); start(); return; }
    const ui = ['.ctl', '.box-t', '.box-x', '.box-p', '.box-n'];
    if (film) { // the lights go down, the screen opens
      gsap.set(node, { clipPath: 'inset(49% 0% 49% 0%)' });
      gsap.timeline().fromTo(bars, { scaleY: 0 }, { scaleY: 1, duration: .5, ease: 'power4.inOut' }).to(node, { clipPath: 'inset(0% 0% 0% 0%)', duration: .75, ease: 'power3.inOut', onStart: start, clearProps: 'clipPath' }).fromTo(ui, { opacity: 0 }, { opacity: 1, duration: .4 }, '-=.35');
    } else { gsap.fromTo(bars, { scaleY: 1, opacity: 0 }, { opacity: .97, duration: .4 }); fly(node, el); gsap.fromTo(ui, { opacity: 0 }, { opacity: 1, duration: .4, delay: .3 }); }
  };
  const close = () => {
    if (!box.open || closing) return; closing = true; film?.pause();
    const end = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); box.close(); };
    if (calm) return end();
    const node = inner.lastElementChild; gsap.to('.ctl,.box-t,.box-x,.box-p,.box-n', { opacity: 0, duration: .2 });
    if (film) gsap.timeline({ onComplete: end }).to(node, { clipPath: 'inset(49.8% 0% 49.8% 0%)', duration: .4, ease: 'power3.in' }).to(bars, { scaleY: 0, duration: .45, ease: 'power4.inOut' });
    else { const t = fly(node, set[at], true); gsap.to(bars, { opacity: 0, duration: .4, delay: .15, onComplete: end }); if (!t) gsap.to(node, { scale: .8, opacity: 0, duration: .4 }); }
  };
  const step = d => { if (set.length < 2 || closing) return; at = (at + d + set.length) % set.length; show(set[at], d); };

  box.addEventListener('close', () => { film?.pause(); if (film) { film.removeAttribute('src'); film.load(); } film = null; inner.replaceChildren(); gsap.set(bars, { clearProps: 'all' }); onClose(); from?.focus?.({ preventScroll: true }); });
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });
  box.addEventListener('click', e => { if (e.target === inner || e.target.classList.contains('bar')) close(); });
  $('.box-x').onclick = close; $('.box-p').onclick = () => step(-1); $('.box-n').onclick = () => step(1);
  play.onclick = toggle; mute.onclick = () => { if (!film) return; if (!film.volume) film.volume = level = .6; film.muted = !film.muted; };
  vol.oninput = () => { if (film) { level = vol.value / 100; film.muted = false; film.volume = level; } };
  seek.oninput = () => { if (film?.duration) { film.currentTime = seek.value / 1000 * film.duration; progress(); } };
  full.innerHTML = icon.full;
  full.onclick = () => { if (!film) return; if (document.fullscreenElement) return document.exitFullscreen(); if (film.requestFullscreen) film.requestFullscreen().catch(() => {}); else film.webkitEnterFullscreen?.(); };
  document.addEventListener('fullscreenchange', () => { if (film) film.controls = document.fullscreenElement === film; });
  box.addEventListener('keydown', e => {
    if (film && !e.target.matches('input')) {
      if (e.key === ' ' && e.target.tagName !== 'BUTTON' || e.key === 'k') { e.preventDefault(); toggle(); }
      if (e.key === 'm') mute.click(); if (e.key === 'f') full.click();
      if (e.key === 'ArrowRight') film.currentTime += 5; if (e.key === 'ArrowLeft') film.currentTime -= 5;
    } else if (!film) { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }
  });
  let sx = null; inner.addEventListener('touchstart', e => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  inner.addEventListener('touchend', e => { if (sx === null || film) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); }, { passive: true });
  document.addEventListener('visibilitychange', () => document.hidden && film?.pause());
  return { open, close, get isOpen() { return box.open; } };
};
