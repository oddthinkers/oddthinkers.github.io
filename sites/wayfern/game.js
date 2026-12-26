/* Wayfern: Courier's Run — playable build (original game, v2).
   Third-person courier shooter. Three.js r160 (UMD build loaded before this file).
   Built from the files in game/src by build.sh; edit those, not client/game.js. */
(() => {
'use strict';
const T = window.THREE;
T.Object3D.prototype.put = function (o) { this.add(o); return o; }; // add a child and hand back the child
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(ix, iz) { let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, z) { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), u), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v) * 2 - 1; }
function fbm(x, z, o = 4) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += vnoise(x * f + i * 17.3, z * f - i * 9.1) * a; n += a; a *= .5; f *= 2; } return s / n; }

/* ---------------- Settings & key bindings ---------------- */
const KEY_SET = 'wayfern2.settings';
const BIND_DEFAULTS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', jump: 'Space', roll: 'KeyC',
  reload: 'KeyR', interact: 'KeyE', heal: 'KeyH', weapon1: 'Digit1', weapon2: 'Digit2', weapon3: 'Digit3',
  satchel: 'KeyI', journal: 'KeyJ', map: 'KeyM', quicksave: 'F5', quickload: 'F9'
};
const BIND_NAMES = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', sprint: 'Run', jump: 'Jump', roll: 'Dodge roll',
  reload: 'Reload', interact: 'Talk and interact', heal: 'Drink a tonic', weapon1: 'Pistol', weapon2: 'Scatter Blaster', weapon3: 'Long Rifle',
  satchel: 'Satchel', journal: 'Journal', map: 'Map', quicksave: 'Quick save', quickload: 'Quick load'
};
const DEFAULTS = {
  master: 80, music: 55, sfx: 85, ambience: 60, quality: 'medium', fov: 65, sens: 5, aimSens: 4, invertY: false,
  minimap: true, dayLen: 16, fps: false, shake: true, difficulty: 'normal', aimAssist: true, dmgNumbers: true,
  aimMode: 'lock', textSpeed: 'normal', voice: 'spoken', voiceVol: 90, heroVoice: 'higher', binds: { ...BIND_DEFAULTS }
};
let S = { ...DEFAULTS, binds: { ...BIND_DEFAULTS } };
try { const saved = JSON.parse(localStorage.getItem(KEY_SET) || '{}'); Object.assign(S, saved); S.binds = { ...BIND_DEFAULTS, ...(saved.binds || {}) }; } catch (e) { }
const saveSettings = () => { try { localStorage.setItem(KEY_SET, JSON.stringify(S)); } catch (e) { } };
const keyLabel = c => !c ? '—' : c.replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'Left Shift').replace('ShiftRight', 'Right Shift').replace('ControlLeft', 'Left Ctrl').replace('AltLeft', 'Left Alt').replace('Space', 'Space').replace('Arrow', '');
const QUAL = {
  low: { name: 'low', seg: 120, trees: 380, rocks: 140, blades: 5000, bladeR: 26, props: .6, pr: 1, shadow: 0, fog: 230 },
  medium: { name: 'medium', seg: 170, trees: 780, rocks: 240, blades: 16000, bladeR: 38, props: 1, pr: 1.5, shadow: 2048, fog: 300 },
  high: { name: 'high', seg: 220, trees: 1250, rocks: 340, blades: 34000, bladeR: 52, props: 1.3, pr: 2, shadow: 4096, fog: 380 }
};
const Q = QUAL[S.quality] || QUAL.medium;
const DIFF = { story: { dmg: .45, hp: .7, label: 'Story' }, normal: { dmg: 1, hp: 1, label: 'Normal' }, hard: { dmg: 1.5, hp: 1.3, label: 'Hard' } };
const diff = () => DIFF[S.difficulty] || DIFF.normal;

/* ---------------- Audio: synthesised live with WebAudio ----------------
   Every sound and the music are made in code at run time. SOUND_FILES can map
   sound names to bundled audio files (with an entry in SOUND_CREDITS); a file
   that loads replaces the synthesised version of that sound. */
const SOUND_FILES = {};
const SOUND_CREDITS = [];
const Audio = {
  ctx: null, master: null, mus: null, sfx: null, amb: null, noise: null, buffers: {},
  musT: 0, step: 0, bar: 0, combat: 0, combatTarget: 0, region: 'meadow', windG: null, waveG: null, ambT: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    this.comp = c.createDynamicsCompressor ? c.createDynamicsCompressor() : null;
    if (this.comp) { this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.master.disconnect(); this.master.connect(this.comp); this.comp.connect(c.destination); }
    this.mus = c.createGain(); this.mus.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    // shared reverb-ish echo for music and big sounds
    this.echo = c.createDelay(1); this.echo.delayTime.value = .28; this.echoG = c.createGain(); this.echoG.gain.value = .25;
    this.echo.connect(this.echoG); this.echoG.connect(this.echo); this.echoG.connect(this.master);
    const len = c.sampleRate * 2; this.noise = c.createBuffer(1, len, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // looping wind and surf beds
    const bed = (freq, q) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.amb); s.start(); return { g, f }; };
    this.wind = bed(420, .6); this.surf = bed(700, .3);
    this.apply(); this.musT = c.currentTime + .2;
    for (const k in SOUND_FILES) this.loadFile(k, SOUND_FILES[k]);
  },
  loadFile(name, url) { try { fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && this.ctx.decodeAudioData(b, buf => this.buffers[name] = buf, () => { })).catch(() => { }); } catch (e) { } },
  apply() { if (!this.ctx) return; this.master.gain.value = S.master / 100; this.mus.gain.value = S.music / 100 * .3; this.sfx.gain.value = S.sfx / 100 * .7; this.amb.gain.value = S.ambience / 100 * .5; },
  t(when = 0) { return this.ctx.currentTime + when; },
  osc(type, f0, f1, dur, vol, when = 0, dest, filt) {
    const c = this.ctx, t = this.t(when), o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.01, dur / 5)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    let n = o; if (filt) { const f = c.createBiquadFilter(); f.type = filt[0]; f.frequency.value = filt[1]; f.Q.value = filt[2] || 1; o.connect(f); n = f; }
    n.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + .05); return g;
  },
  nz(type, freq, dur, vol, when = 0, dest, q = 1, f1) {
    const c = this.ctx, t = this.t(when), s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05); return g;
  },
  file(name, vol = 1, rate = 1) { const b = this.buffers[name]; if (!b) return false; const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = this.ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(this.sfx); s.start(); return true; },
  play(name, opt = {}) {
    if (!this.ctx) return; if (this.file(name, opt.vol || 1, opt.rate || 1)) return;
    const v = opt.vol ?? 1;
    switch (name) {
      case 'pistol': this.nz('bandpass', 1900, .14, .9 * v, 0, 0, .7); this.nz('highpass', 4000, .05, .5 * v); this.osc('sine', 160, 48, .14, .8 * v); break;
      case 'scatter': this.nz('lowpass', 2600, .34, 1.1 * v, 0, 0, .5, 500); this.osc('sine', 120, 38, .3, 1 * v); this.nz('highpass', 3000, .06, .5 * v); break;
      case 'rifle': this.nz('highpass', 2600, .06, 1 * v); this.nz('lowpass', 900, .7, .9 * v, 0, 0, .5, 120); this.osc('sine', 90, 30, .5, .9 * v); this.nz('lowpass', 600, .5, .3 * v, .3, this.echo); break;
      case 'enemyShot': this.nz('bandpass', 1400, .16, .55 * v, 0, 0, .8); this.osc('sine', 140, 50, .12, .4 * v); break;
      case 'sling': this.nz('bandpass', 600, .35, .45 * v, 0, 0, 2, 2400); break;
      case 'orbHit': this.nz('lowpass', 1200, .25, .6 * v, 0, 0, 1, 200); this.osc('triangle', 300, 90, .2, .3 * v); break;
      case 'hit': this.osc('triangle', 1500, 1100, .06, .35 * v); this.nz('highpass', 3500, .03, .3 * v); break;
      case 'head': this.osc('sine', 2300, 2300, .18, .3 * v); this.osc('triangle', 1500, 1100, .06, .35 * v); break;
      case 'shield': this.osc('square', 900, 700, .08, .15 * v, 0, 0, ['bandpass', 1500, 4]); this.osc('triangle', 2400, 2300, .25, .12 * v); break;
      case 'ko': this.nz('lowpass', 3000, .5, .6 * v, 0, 0, 1, 200); this.osc('triangle', 660, 160, .45, .3 * v); this.osc('sine', 1320, 1320, .3, .12 * v, .25); break;
      case 'reload1': this.nz('highpass', 2500, .04, .4 * v); this.osc('square', 300, 200, .05, .08 * v); break;
      case 'reload2': this.nz('highpass', 3000, .05, .5 * v); this.nz('bandpass', 900, .08, .4 * v, .05); break;
      case 'empty': this.osc('square', 1800, 1700, .03, .1 * v); break;
      case 'swap': this.nz('bandpass', 1200, .08, .3 * v, 0, 0, 2); this.nz('highpass', 3000, .04, .25 * v, .08); break;
      case 'step': { const s = opt.surf || 'grass'; const f = { grass: 900, snow: 500, stone: 2600, wood: 1400, sand: 700 }[s]; this.nz(s === 'stone' ? 'bandpass' : 'lowpass', f * (.85 + Math.random() * .3), s === 'snow' ? .12 : .07, .22 * v, 0, 0, s === 'stone' ? 2 : .7); if (s === 'snow') this.nz('highpass', 2500, .06, .08 * v); break; }
      case 'jump': this.nz('lowpass', 700, .12, .25 * v); break;
      case 'land': this.nz('lowpass', 400, .15, .4 * v); this.osc('sine', 90, 50, .12, .3 * v); break;
      case 'roll': this.nz('bandpass', 500, .4, .35 * v, 0, 0, 1.5, 1800); break;
      case 'hurt': this.osc('sawtooth', 240, 150, .18, .2 * v, 0, 0, ['lowpass', 900, 1]); this.osc('sine', 110, 50, .2, .5 * v); break;
      case 'heal': [523, 659, 784, 1046].forEach((f, i) => this.osc('sine', f, f, .4, .15 * v, i * .06)); this.nz('highpass', 5000, .6, .05 * v); break;
      case 'coin': this.osc('square', 1320, 1320, .08, .08 * v, 0, 0, ['lowpass', 4000, 1]); this.osc('square', 1760, 1760, .25, .08 * v, .07, 0, ['lowpass', 4000, 1]); break;
      case 'pickup': this.osc('triangle', 880, 880, .12, .25 * v); this.osc('triangle', 1320, 1320, .18, .2 * v, .06); break;
      case 'ui': this.osc('square', 660, 660, .05, .06 * v, 0, 0, ['lowpass', 2000, 1]); break;
      case 'talk': { const p = opt.pitch || 1; this.osc('square', 180 * p * (.9 + Math.random() * .25), 170 * p, .06, .07 * v, 0, 0, ['bandpass', 900 * p, 3]); break; }
      case 'promo': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.osc('triangle', f, f, i > 4 ? .9 : .3, .2 * v, i * .11)); [262, 330, 392].forEach(f => this.osc('sine', f, f, 1.6, .12 * v, .55)); break;
      case 'quest': [392, 494, 587, 784, 988].forEach((f, i) => this.osc('triangle', f, f, .5, .18 * v, i * .08)); break;
      case 'fail': [392, 330, 262].forEach((f, i) => this.osc('triangle', f, f * .97, .35, .18 * v, i * .14)); break;
      case 'alarm': for (let i = 0; i < 4; i++) this.osc('square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, .14, .1 * v, i * .15, 0, ['lowpass', 2500, 1]); break;
      case 'bell': [131, 262, 311, 392, 523, 784].forEach((f, i) => this.osc('sine', f, f, 6 - i * .6, .22 - i * .025, i * .01)); this.nz('bandpass', 2000, .2, .2); break;
      case 'boss': this.osc('sine', 70, 35, 1.2, .9 * v); this.nz('lowpass', 300, 1, .5 * v); [110, 104, 98].forEach((f, i) => this.osc('sawtooth', f, f, .5, .08 * v, i * .25, 0, ['lowpass', 600, 1])); break;
      case 'slam': this.osc('sine', 60, 28, .8, 1 * v); this.nz('lowpass', 500, .8, .9 * v, 0, 0, 1, 80); break;
      case 'charge': this.osc('sawtooth', 90, 220, .7, .12 * v, 0, 0, ['lowpass', 800, 2]); break;
      case 'laser': this.osc('sine', 1800, 2600, 1.2, .05 * v); break;
      case 'target': this.osc('triangle', 1046, 1046, .1, .25 * v); this.nz('bandpass', 2500, .05, .3 * v, 0, 0, 3); break;
      case 'door': this.nz('lowpass', 500, .5, .4 * v, 0, 0, 1, 150); this.osc('square', 80, 60, .4, .08 * v, 0, 0, ['lowpass', 300, 1]); break;
      case 'smoke': this.nz('lowpass', 1500, .8, .45 * v, 0, 0, .5, 200); break;
    }
  },
  // Music: a small step sequencer. Calm pad + plucks when exploring, drums and bass in fights.
  prog: {
    meadow: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]],
    snow: [[9, 12, 16, 19], [5, 9, 12, 16], [0, 4, 7, 11], [7, 11, 14, 19]],
    ruins: [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [9, 12, 16, 19]],
    coast: [[5, 9, 12, 16], [0, 4, 7, 12], [7, 11, 14, 17], [4, 7, 11, 14]],
    peak: [[9, 12, 16, 19], [5, 8, 12, 15], [7, 10, 14, 17], [9, 12, 16, 21]],
    fight: [[9, 12, 16], [5, 9, 12], [7, 11, 14], [4, 8, 11]]
  },
  mtof: m => 440 * Math.pow(2, (m - 69) / 12),
  update(region, night, coast, dt) {
    if (!this.ctx) return; const c = this.ctx;
    this.combat += (this.combatTarget - this.combat) * Math.min(1, dt * 1.5);
    // ambience
    const wv = (region === 'snow' || region === 'peak' ? .55 : .18) * (1 + Math.sin(c.currentTime * .3) * .3);
    this.wind.g.gain.setTargetAtTime(wv, c.currentTime, .5); this.wind.f.frequency.setTargetAtTime(300 + Math.sin(c.currentTime * .17) * 120, c.currentTime, .5);
    this.surf.g.gain.setTargetAtTime(coast * (.35 + Math.sin(c.currentTime * .6) * .2), c.currentTime, .3);
    this.ambT -= dt;
    if (this.ambT < 0) {
      this.ambT = .6 + Math.random() * 2.2;
      if (!night && region !== 'snow' && region !== 'peak' && Math.random() < .6) { const b = 2200 + Math.random() * 1800; for (let i = 0; i < 2 + Math.random() * 3; i++) this.osc('sine', b, b * (1.2 + Math.random() * .3), .09, .05, i * .12, this.amb); }
      if (night && region !== 'snow' && region !== 'peak') for (let i = 0; i < 6; i++) this.osc('square', 4300, 4300, .025, .012, i * .05, this.amb, ['bandpass', 4300, 8]);
    }
    if (S.music === 0) return;
    const fight = this.combat > .5, bpm = fight ? 132 : 86, stepDur = 60 / bpm / 4;
    if (this.musT < c.currentTime) this.musT = c.currentTime + .05;
    while (this.musT < c.currentTime + .25) {
      const t = this.musT - c.currentTime, s = this.step % 16, set = fight ? this.prog.fight : (this.prog[region] || this.prog.meadow);
      const ch = set[this.bar % set.length], root = (fight ? 45 : 48) + (region === 'snow' || region === 'peak' ? -3 : 0);
      if (s === 0) { this.bar++; if (!fight) ch.forEach((n, i) => { this.osc('sawtooth', this.mtof(root + n), this.mtof(root + n), stepDur * 16, .028, t + i * .02, this.mus, ['lowpass', 700, .7]); this.osc('triangle', this.mtof(root + n + 12) * 1.003, this.mtof(root + n + 12), stepDur * 16, .02, t, this.mus); }); }
      if (!fight) {
        if (s % 2 === 0 && Math.random() < .55) { const n = ch[(s / 2 + this.bar) % ch.length] + 24; this.osc('triangle', this.mtof(root + n), this.mtof(root + n), .5, .05, t, this.mus); this.osc('sine', this.mtof(root + n), this.mtof(root + n), .4, .02, t + .28, this.echo); }
        if (s === 0 || s === 8) this.osc('sine', this.mtof(root + ch[0] - 12), this.mtof(root + ch[0] - 12), stepDur * 7, .09, t, this.mus);
      } else {
        if (s % 4 === 0) { this.osc('sine', 150, 42, .25, .5, t, this.mus); }
        if (s === 4 || s === 12) { this.nz('bandpass', 1800, .16, .28, t, this.mus, .8); this.osc('triangle', 190, 160, .1, .12, t, this.mus); }
        if (s % 2 === 1) this.nz('highpass', 7000, .04, .08, t, this.mus);
        if (s % 2 === 0) this.osc('sawtooth', this.mtof(root + ch[0] - 12), this.mtof(root + ch[0] - 12), stepDur * 1.6, .07, t, this.mus, ['lowpass', 500, 2]);
        if (s % 4 === 2) { const n = ch[(s + this.bar) % ch.length] + 12; this.osc('square', this.mtof(root + n), this.mtof(root + n), .12, .03, t, this.mus, ['lowpass', 2200, 1]); }
      }
      this.step++; this.musT += stepDur;
    }
  }
};

/* ---------------- World layout ---------------- */
const PEAK = { x: -120, z: -112 }, VILLAGE = { x: 0, z: 18 };
const SPOTS = {
  post: { x: 0, z: 6 }, range: { x: 0, z: -14 }, forge: { x: 16, z: 4 }, farm: { x: -38, z: 10 }, mira: { x: 28, z: 38 }, fountain: { x: -52, z: 58 },
  lodge: { x: 14, z: -116 }, lake: { x: 52, z: -138 }, pup: { x: -34, z: -146 }, pass: { x: 10, z: -62 },
  ruins: { x: 122, z: -4 }, tender: { x: 142, z: 30 }, summer: { x: 124, z: 44 },
  lighthouse: { x: 58, z: 150 }, marro: { x: 44, z: 136 }, autumn: { x: 76, z: 156 },
  gate: { x: -66, z: -101 }, tower: { x: PEAK.x, z: PEAK.z }
};
const CAMPS = [
  { id: 'meadow', name: 'Thornhedge Camp', x: -78, z: -34 },
  { id: 'snow', name: 'Frostbite Camp', x: 70, z: -100 },
  { id: 'ruins', name: 'Mossjaw Camp', x: 136, z: -42 },
  { id: 'coast', name: 'Driftwood Camp', x: -62, z: 116 }
];
const CHECKPOINTS = { post: { x: 2, z: 13 }, lodge: { x: 14, z: -106 }, ruins: { x: 108, z: -4 }, lighthouse: { x: 46, z: 140 }, gate: { x: -58, z: -98 } };
const PADS = [];
function baseH(x, z) {
  const r = Math.hypot(x, z);
  let h = fbm(x * .011, z * .011, 4) * 9 + fbm(x * .045, z * .045, 2) * 1.6 + 5;
  const e = smooth(148, 192, r + fbm(x * .02, z * .02, 2) * 18);
  h = h * (1 - e) - 7 * e;
  const dp = Math.hypot(x - PEAK.x, z - PEAK.z);
  h += 50 * Math.exp(-dp * dp / (2 * 30 * 30)) + (dp < 60 ? fbm(x * .08, z * .08, 2) * 3 * (1 - dp / 60) : 0);
  h = lerp(h, 5, smooth(44, 16, Math.hypot(x - VILLAGE.x, z - VILLAGE.z)));
  return h;
}
function addPad(x, z, r, min = 1.6, fixed) { PADS.push({ x, z, r, h: fixed ?? Math.max(baseH(x, z), min) }); }
[['post', 9], ['range', 12], ['farm', 16], ['mira', 7], ['fountain', 12], ['lodge', 13], ['lake', 14], ['ruins', 12], ['tender', 20], ['summer', 7], ['lighthouse', 9], ['marro', 10], ['autumn', 7], ['pup', 5], ['pass', 10], ['gate', 8]].forEach(([k, r]) => addPad(SPOTS[k].x, SPOTS[k].z, r, 2.2));
CAMPS.forEach(c => addPad(c.x, c.z, 15, 2.4));
addPad(PEAK.x, PEAK.z, 12, 2, baseH(PEAK.x, PEAK.z) - 2);
function height(x, z) { let h = baseH(x, z); for (const p of PADS) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.8) h = lerp(h, p.h, smooth(p.r * 1.8, p.r, d)); } return h; }
// fast lookup: heights cached on a 1 m grid, bilinear in between
const HG = 440, HOFF = HG / 2, HMAP = new Float32Array((HG + 1) * (HG + 1));
for (let j = 0; j <= HG; j++) for (let i = 0; i <= HG; i++) HMAP[j * (HG + 1) + i] = height(i - HOFF, j - HOFF);
function hq(x, z) {
  const fx = clamp(x + HOFF, 0, HG - .001), fz = clamp(z + HOFF, 0, HG - .001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = HG + 1;
  return lerp(lerp(HMAP[j * W + i], HMAP[j * W + i + 1], u), lerp(HMAP[(j + 1) * W + i], HMAP[(j + 1) * W + i + 1], u), v);
}
function regionAt(x, z) { if (Math.hypot(x - PEAK.x, z - PEAK.z) < 58) return 'peak'; if (z < -74) return 'snow'; if (x > 78 && z < 100) return 'ruins'; if (z > 98 || Math.hypot(x, z) > 152) return 'coast'; return 'meadow'; }
const REGION_NAMES = { meadow: 'Mossmere Meadows', snow: 'Hushpine Hollow', ruins: 'The Verdant Sprawl', coast: 'Saltglass Coast', peak: 'Cinder Crown' };
const PATHS = [[VILLAGE, SPOTS.fountain], [VILLAGE, SPOTS.farm], [VILLAGE, SPOTS.mira], [VILLAGE, SPOTS.range], [VILLAGE, SPOTS.pass], [SPOTS.pass, SPOTS.lodge], [SPOTS.lodge, SPOTS.lake], [SPOTS.lodge, SPOTS.gate], [SPOTS.gate, PEAK], [VILLAGE, { x: 70, z: 4 }], [{ x: 70, z: 4 }, SPOTS.ruins], [SPOTS.ruins, SPOTS.summer], [VILLAGE, { x: 30, z: 90 }], [{ x: 30, z: 90 }, SPOTS.marro], [SPOTS.marro, SPOTS.lighthouse], [SPOTS.lighthouse, SPOTS.autumn], [SPOTS.lodge, SPOTS.pup], [SPOTS.farm, CAMPS[0]], [SPOTS.fountain, CAMPS[3]], [SPOTS.ruins, CAMPS[2]]];
function pathDist(x, z) { let m = 1e9; for (const [a, b] of PATHS) { const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz; const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l, 0, 1); m = Math.min(m, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)); } return m; }
// soft region weights so colours blend at borders
function regionW(x, z) {
  const n = fbm(x * .05, z * .05, 2) * 7, dp = Math.hypot(x - PEAK.x, z - PEAK.z), r = Math.hypot(x, z);
  const peak = smooth(62, 50, dp + n), snow = smooth(-66, -82, z + n) * (1 - peak);
  const ruins = smooth(72, 86, x + n) * smooth(104, 94, z + n) * (1 - snow) * (1 - peak);
  const coast = Math.max(smooth(92, 106, z + n), smooth(146, 158, r + n)) * (1 - ruins) * (1 - snow) * (1 - peak);
  return { peak, snow, ruins, coast, meadow: Math.max(0, 1 - peak - snow - ruins - coast) };
}

/* ---------------- Renderer & scene ---------------- */
const canvas = $('gl');
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: S.quality !== 'low', powerPreference: 'high-performance', context: window.__wayfernGL || undefined });
} catch (e) { $('loading').textContent = 'This game needs WebGL, which this browser could not start.'; return; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !!Q.shadow;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
const scene = new T.Scene();
scene.fog = new T.Fog(0xbfe3f2, Q.fog * .3, Q.fog);
const camera = new T.PerspectiveCamera(S.fov, innerWidth / innerHeight, .2, 1600);
const hemi = new T.HemisphereLight(0xd6ecff, 0x5f7f3a, 1.5); scene.add(hemi);
const sun = new T.DirectionalLight(0xfff0d0, 3.1); scene.add(sun); scene.add(sun.target);
if (Q.shadow) { sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); const c = sun.shadow.camera; c.left = c.bottom = -60; c.right = c.top = 60; c.near = 1; c.far = 300; sun.shadow.bias = -.0004; sun.shadow.normalBias = .5; sun.shadow.radius = 3; }
const plazaLight = new T.PointLight(0xffb45a, 0, 45, 1.6); plazaLight.position.set(0, 9, 18); scene.add(plazaLight);
const fireLight = new T.PointLight(0xff8a3a, 0, 30, 1.6); scene.add(fireLight);
const flashLight = new T.PointLight(0xffd27a, 0, 14, 2); scene.add(flashLight);
// sky dome
const skyU = { top: { value: new T.Color(0x4f9fe0) }, hor: { value: new T.Color(0xcdeaf5) }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunCol: { value: new T.Color(0xfff2c0) } };
const sky = new T.Mesh(new T.SphereGeometry(1200, 24, 14), new T.ShaderMaterial({
  uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vD; void main(){ float h = clamp(vD.y,0.0,1.0); vec3 c = mix(hor, top, pow(h,0.55)); float s = max(dot(normalize(vD), normalize(sunDir)),0.0); c += sunCol*(pow(s,600.0)*1.4 + pow(s,12.0)*0.25); if(vD.y<0.0) c = mix(hor, hor*0.8, clamp(-vD.y*4.0,0.0,1.0)); gl_FragColor = vec4(c,1.0); }'
}));
sky.renderOrder = -10; scene.add(sky);

const WIND = { value: 0 };
// Adds a gentle wind sway to instanced foliage. 'k' scales the sway, 'base' is the local height where sway starts.
function windify(m, k = .15, base = 0) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = WIND;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec4 wpI = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      #else
      vec4 wpI = vec4(0.0);
      #endif
      float sw = max(position.y - (${base.toFixed(2)}), 0.0);
      transformed.x += sin(uTime*1.6 + wpI.x*0.21 + wpI.z*0.13) * ${k.toFixed(3)} * sw;
      transformed.z += cos(uTime*1.3 + wpI.z*0.19) * ${(k * .6).toFixed(3)} * sw;`);
  };
  return m;
}

const M = {}; // shared materials
const mat = (c, o = {}) => new T.MeshLambertMaterial({ color: c, ...o });
const fmat = (c, o = {}) => new T.MeshLambertMaterial({ color: c, flatShading: true, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast && !!Q.shadow; o.receiveShadow = !!Q.shadow; return o; };
Object.assign(M, {
  wall: fmat(0xf6eedb), wall2: fmat(0xe6f0f2), wall3: fmat(0xf8e0cc), beam: fmat(0x7a4f2e), roofR: fmat(0xd9574a), roofT: fmat(0x2f9e8f), roofB: fmat(0x4a78c2), roofO: fmat(0xe08a3a),
  wood: fmat(0x8a5a33), woodD: fmat(0x5e3d22), woodL: fmat(0xb98a56), stone: fmat(0xc9c2b2), stoneD: fmat(0x8f9396), stoneR: fmat(0xa9b3a0), moss: fmat(0x5fb24a), mossD: fmat(0x3f8f3a),
  win: fmat(0x3a4a5a, { emissive: 0xffc46b, emissiveIntensity: 0 }), white: fmat(0xffffff), snow: mat(0xf3f8fc), bronze: new T.MeshStandardMaterial({ color: 0xc28a3a, metalness: .7, roughness: .35, flatShading: true }),
  red: fmat(0xd2483e), cloth: fmat(0x4a3b5e), cloth2: fmat(0x6b5a8a), crow: fmat(0x2a2633), metal: new T.MeshStandardMaterial({ color: 0x8a9299, metalness: .6, roughness: .4, flatShading: true }),
  water: new T.MeshPhongMaterial({ color: 0x3fb0d8, transparent: true, opacity: .8, shininess: 90, specular: 0xbfefff }),
  ice: new T.MeshPhongMaterial({ color: 0xcfeaff, transparent: true, opacity: .88, shininess: 120, specular: 0xffffff, flatShading: true }),
  glow: new T.MeshBasicMaterial({ color: 0xfff2b0 }), fire: new T.MeshBasicMaterial({ color: 0xffa040 }), fire2: new T.MeshBasicMaterial({ color: 0xffe07a }),
  target: fmat(0xffffff), targetR: fmat(0xe0473b), parcel: fmat(0xd9a45a, { emissive: 0x6a4010, emissiveIntensity: .25 }), twine: fmat(0xf4e6c0)
});
M.win.userData.night = true;

/* ---------------- Terrain ---------------- */
const SIZE = 440;
const tmpC = new T.Color(), tmpC2 = new T.Color(), tmpC3 = new T.Color();
const PAL = {
  meadow: [0x7cc84e, 0x93d65a, 0xb7d96a], ruins: [0x3f9a3e, 0x55b245, 0x2f8a46], coast: [0xd6a84a, 0xe2bd62, 0xc98a3a],
  snow: [0xf2f7fb, 0xe4eef6, 0xd3e2ee], peak: [0xb4b8bd, 0x9aa0a6, 0xeef3f7], dirt: 0xd9b678, dirtS: 0xd8dde2, sand: 0xf1dca2, rock: 0x9aa0a6, rockD: 0x7d838b, deep: 0xb8a878
};
function terrainColor(x, z, y, ny, out) {
  const w = regionW(x, z), n = fbm(x * .06, z * .06, 3), r = hash(Math.round(x * 3), Math.round(z * 3));
  out.setRGB(0, 0, 0);
  for (const k of ['meadow', 'ruins', 'coast', 'snow', 'peak']) {
    if (w[k] < .001) continue; const p = PAL[k];
    tmpC2.setHex(p[0]).lerp(tmpC3.setHex(p[1]), clamp(n * 1.4 + .5, 0, 1));
    if (k !== 'snow' && k !== 'peak' && n > .35) tmpC2.lerp(tmpC3.setHex(p[2]), clamp((n - .35) * 3, 0, 1));
    if (k === 'peak') { if (y > 36) tmpC2.setHex(p[2]); }
    out.r += tmpC2.r * w[k]; out.g += tmpC2.g * w[k]; out.b += tmpC2.b * w[k];
  }
  const snowy = w.snow + w.peak * (y > 30 ? 1 : 0);
  if (ny < .78) out.lerp(tmpC2.setHex(snowy > .5 && ny > .62 ? 0xdfe7ee : (r > .5 ? PAL.rock : PAL.rockD)), smooth(.8, .66, ny));
  const pd = pathDist(x, z), vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  const pw = Math.max(smooth(3.2, 1.6, pd + n * 1.2), smooth(11, 8, vd));
  if (pw > 0) out.lerp(tmpC2.setHex(snowy > .5 ? PAL.dirtS : PAL.dirt).multiplyScalar(.94 + r * .08), pw * .92);
  if (y < 1.7 && snowy < .5) out.lerp(tmpC2.setHex(PAL.sand), smooth(1.9, 1.1, y));
  if (y < -.3) out.setHex(PAL.deep);
  return out.multiplyScalar(.95 + r * .07);
}
function buildTerrain() {
  const g = new T.PlaneGeometry(SIZE, SIZE, Q.seg, Q.seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const nrm = g.attributes.normal, col = new Float32Array(p.count * 3), c = new T.Color();
  for (let i = 0; i < p.count; i++) { terrainColor(p.getX(i), p.getZ(i), p.getY(i), nrm.getY(i), c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = !!Q.shadow; scene.add(m); world.terrain = m;
  const wg = new T.PlaneGeometry(1800, 1800, 60, 60); wg.rotateX(-Math.PI / 2);
  const water = new T.Mesh(wg, M.water); water.position.y = .05; scene.add(water); world.water = water;
  world.waterBase = Float32Array.from(wg.attributes.position.array);
}

/* ---------------- Colliders (circles with a height, used for walking and bullets) ---------------- */
const CELL = 10, grid = new Map();
function addCol(x, z, r, h = 4, y0) { const c = { x, z, r, y0: y0 ?? hq(x, z) - .5, h }; const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(c); return c; }
function removeCol(c) { const k = Math.floor(c.x / CELL) + ',' + Math.floor(c.z / CELL); const L = grid.get(k); if (L) { const i = L.indexOf(c); if (i >= 0) L.splice(i, 1); } }
function collide(x, z, rad, y) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const L = grid.get((cx + i) + ',' + (cz + j)); if (!L) continue;
    for (const c of L) { if (y !== undefined && y > c.y0 + c.h + .2) continue; const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + rad; if (d < m && d > 1e-4) { x = c.x + dx / d * m; z = c.z + dz / d * m; } }
  }
  return [x, z];
}
// first collider a segment passes through (returns distance along it, or Infinity)
function segBlock(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dz) || 1e-6, len3 = Math.hypot(dx, dy, dz); let best = Infinity;
  const steps = Math.ceil(L / CELL) + 1, seen = new Set();
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, px = ax + dx * t, pz = az + dz * t, cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const key = (cx + i) + ',' + (cz + j); if (seen.has(key)) continue; seen.add(key); const Lc = grid.get(key); if (!Lc) continue;
      for (const c of Lc) {
        const fx = ax - c.x, fz = az - c.z, A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - c.r * c.r, D = B * B - 4 * A * C; if (D < 0 || A < 1e-9) continue;
        const tt = (-B - Math.sqrt(D)) / (2 * A); if (tt < 0 || tt > 1) continue; const hy = ay + dy * tt; if (hy < c.y0 || hy > c.y0 + c.h) continue;
        best = Math.min(best, tt * len3);
      }
    }
  }
  return best;
}
// terrain along a ray: returns distance or Infinity
function terrainHit(o, d, maxD) { let prev = 0; for (let t = 1; t < maxD; t += 1.2) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < hq(x, z)) { let a = prev, b = t; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (o.y + d.y * m < hq(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } return b; } prev = t; } return Infinity; }
function lineOfSight(ax, ay, az, bx, by, bz) {
  if (segBlock(ax, ay, az, bx, by, bz) < Infinity) return false;
  const L = Math.hypot(bx - ax, bz - az); for (let t = 2; t < L - 1; t += 2) { const k = t / L; if (ay + (by - ay) * k < hq(ax + (bx - ax) * k, az + (bz - az) * k) + .3) return false; }
  return true;
}

/* ---------------- Vegetation (instanced, with wind) ---------------- */
const anims = [], clouds = [], world = {};
function instanced(geo, material, n, shadow = true) { const im = new T.InstancedMesh(geo, material, Math.max(1, n)); im.castShadow = shadow && !!Q.shadow; im.receiveShadow = !!Q.shadow; im.count = 0; scene.add(im); return im; }
const _m = new T.Matrix4(), _q = new T.Quaternion(), _s = new T.Vector3(), _p = new T.Vector3(), _e = new T.Euler();
function put(im, x, y, z, sx, sy, sz, ry = 0, color, rx = 0, rz = 0) { if (im.count >= im.instanceMatrix.count) return; _p.set(x, y, z); _e.set(rx, ry, rz); _q.setFromEuler(_e); _s.set(sx, sy, sz); _m.compose(_p, _q, _s); im.setMatrixAt(im.count, _m); if (color) im.setColorAt(im.count, color); im.count++; }
function finish(...ims) { ims.forEach(im => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); }); }
const reserved = []; // circles kept clear of vegetation
function clearOf(x, z, pad = 0) { for (const c of reserved) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return false; return true; }
function blob(detail = 1) { const g = new T.IcosahedronGeometry(1, detail); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + vnoise(x * 2.3 + 5, z * 2.3 + y * 1.7) * .12; p.setXYZ(i, x * k, y * k * .9, z * k); } g.computeVertexNormals(); return g; }
function buildVegetation() {
  const R = rng(1234), V = (a, b) => a + R() * (b - a);
  const trunkG = new T.CylinderGeometry(.18, .34, 1, 7); trunkG.translate(0, .5, 0);
  const trunk = instanced(trunkG, mat(0x7a5132), Q.trees * 2);
  const leafM = windify(mat(0xffffff), .05, -1);
  const canopy = instanced(blob(1), leafM, Q.trees * 4);
  const coneG = new T.ConeGeometry(1, 1, 8); coneG.translate(0, .5, 0);
  const pine = instanced(coneG, windify(mat(0xffffff), .03, 0), Q.trees * 3);
  const capG = new T.ConeGeometry(1, 1, 8); capG.translate(0, .5, 0);
  const caps = instanced(capG, mat(0xf4f8fb), Q.trees * 2);
  const bushes = instanced(blob(1), windify(mat(0xffffff), .04, -.5), Math.floor(Q.trees * 1.4));
  const blossoms = instanced(new T.IcosahedronGeometry(.13, 0), fmat(0xffffff), Q.trees * 3, false);
  let placed = 0, tries = 0;
  const leafPal = { meadow: [0x6cc04a, 0x8fd35a, 0x5aab3e], ruins: [0x2f8f3a, 0x46a845, 0x5fbf4f], coast: [0xe8a23a, 0xd9792e, 0xf0c050] };
  while (placed < Q.trees && tries++ < Q.trees * 14) {
    const x = (R() - .5) * 400, z = (R() - .5) * 400, h = hq(x, z); if (h < 1.8) continue;
    const reg = regionAt(x, z); if (pathDist(x, z) < 4.5 || !clearOf(x, z)) continue;
    if (reg === 'peak' && h > 34) continue;
    const dens = { meadow: .5, snow: 1, ruins: .95, coast: .45, peak: .6 }[reg]; if (R() > dens) continue;
    if (fbm(x * .028, z * .028, 2) < -.12 && reg !== 'snow' && reg !== 'ruins') continue;
    const s = V(.8, 1.5), ry = R() * 6.28;
    const isPine = reg === 'snow' || reg === 'peak' || (reg === 'coast' && R() < .3) || (reg === 'meadow' && R() < .15);
    if (isPine) {
      put(trunk, x, h - .2, z, s * .9, s * 1.6, s * .9, ry);
      const pc = tmpC.setHex(reg === 'snow' || reg === 'peak' ? 0x2c6447 : 0x34734a).multiplyScalar(V(.85, 1.1));
      put(pine, x, h + 1.1 * s, z, 2.2 * s, 2.6 * s, 2.2 * s, ry, pc);
      put(pine, x, h + 2.6 * s, z, 1.7 * s, 2.3 * s, 1.7 * s, ry + .4, pc);
      put(pine, x, h + 3.9 * s, z, 1.15 * s, 2.1 * s, 1.15 * s, ry + .8, pc);
      if (reg === 'snow' || reg === 'peak') { put(caps, x, h + 2.3 * s, z, 1.75 * s, .9 * s, 1.75 * s, ry); put(caps, x, h + 4.8 * s, z, .8 * s, 1.2 * s, .8 * s, ry); }
    } else {
      const th = V(1.6, 2.6) * s; put(trunk, x, h - .2, z, s, th + .4, s, ry, null, V(-.06, .06), V(-.06, .06));
      const pal = leafPal[reg]; const n = 3 + Math.floor(R() * 2);
      for (let k = 0; k < n; k++) { const a = k / n * 6.28 + ry, rr = k ? V(.7, 1.2) * s : 0, cs = (k ? V(1.1, 1.5) : V(1.6, 2)) * s; put(canopy, x + Math.cos(a) * rr, h + th + (k ? V(.2, 1) : 1) * s, z + Math.sin(a) * rr, cs, cs * V(.8, 1), cs, R() * 6, tmpC.setHex(pal[Math.floor(R() * 3)]).multiplyScalar(V(.9, 1.08))); }
      if (reg === 'meadow' && R() < .25) for (let k = 0; k < 8; k++) put(blossoms, x + V(-1.6, 1.6) * s, h + th + V(.4, 2) * s, z + V(-1.6, 1.6) * s, 1, 1, 1, 0, tmpC.setHex([0xffc0d6, 0xffffff, 0xffe28a][Math.floor(R() * 3)]));
    }
    addCol(x, z, .5 * s, 6 * s); placed++;
  }
  // bushes
  for (let i = 0; i < Q.trees * 4 && bushes.count < bushes.instanceMatrix.count - 2; i++) {
    const x = (R() - .5) * 400, z = (R() - .5) * 400, h = hq(x, z); if (h < 1.8 || pathDist(x, z) < 3 || !clearOf(x, z)) continue;
    const reg = regionAt(x, z); if (reg === 'peak') continue;
    const s = V(.6, 1.3), col = reg === 'snow' ? 0x4a7f5a : reg === 'coast' ? (R() < .5 ? 0xc9883a : 0x8a9a3a) : reg === 'ruins' ? 0x3b9a44 : 0x5fb244;
    put(bushes, x, h + .3 * s, z, s * 1.3, s * .9, s * 1.2, R() * 6, tmpC.setHex(col).multiplyScalar(V(.85, 1.1)));
    if (reg === 'meadow' && R() < .4) for (let k = 0; k < 5; k++) put(blossoms, x + V(-1, 1) * s, h + V(.5, 1) * s, z + V(-1, 1) * s, 1, 1, 1, 0, tmpC.setHex([0xff8fb0, 0xffffff, 0xffd34a, 0xb79cff][Math.floor(R() * 4)]));
    if (reg === 'snow' && R() < .7) put(caps, x, h + .7 * s, z, s * 1.1, s * .35, s * 1.1, 0);
  }
  finish(trunk, canopy, pine, caps, bushes, blossoms);
  // rocks (some mossy or snowy on top)
  const rocks = instanced(new T.DodecahedronGeometry(1, 0), fmat(0xffffff), Q.rocks);
  const rockTops = instanced(new T.DodecahedronGeometry(1, 0), fmat(0xffffff), Q.rocks, false);
  for (let i = 0; i < Q.rocks * 5 && rocks.count < Q.rocks; i++) {
    const x = (R() - .5) * 400, z = (R() - .5) * 400, h = hq(x, z); if (h < .4 || pathDist(x, z) < 3 || !clearOf(x, z)) continue;
    const s = .45 + R() * R() * 3, reg = regionAt(x, z), ry = R() * 6;
    put(rocks, x, h + s * .25, z, s * 1.2, s * .8, s, ry, tmpC.setHex(reg === 'snow' ? 0xbac6d0 : reg === 'ruins' ? 0xa2ae97 : reg === 'coast' ? 0xb8a890 : 0x9ea4aa).multiplyScalar(.85 + R() * .25));
    if (s > .9 && (reg === 'ruins' || reg === 'snow' || reg === 'peak' || R() < .3)) put(rockTops, x, h + s * .55, z, s * 1.05, s * .3, s * .88, ry, tmpC.setHex(reg === 'ruins' || reg === 'meadow' ? 0x5fb24a : 0xf2f7fb));
    if (s > 1.1) addCol(x, z, s * .9, s * 1.4);
  }
  finish(rocks, rockTops);
  // small props: flowers, mushrooms, ferns, stumps, logs, reeds, fallen leaves
  const NP = Math.floor(2600 * Q.props);
  const flowers = instanced(new T.IcosahedronGeometry(.16, 0), fmat(0xffffff), NP, false);
  const stems = instanced(new T.CylinderGeometry(.025, .03, .5, 3), mat(0x4f9a3a), NP, false);
  const shrooms = instanced(new T.SphereGeometry(.3, 8, 5, 0, 6.3, 0, 1.6), fmat(0xffffff), Math.floor(160 * Q.props), false);
  const ferns = instanced(new T.ConeGeometry(.9, .5, 5), windify(mat(0xffffff), .06, 0), Math.floor(700 * Q.props), false);
  const stumps = instanced(new T.CylinderGeometry(.5, .6, .7, 8), fmat(0x7a5132), Math.floor(60 * Q.props));
  const logG = new T.CylinderGeometry(.35, .38, 4, 8); logG.rotateZ(Math.PI / 2);
  const logs = instanced(logG, fmat(0x6b4426), Math.floor(50 * Q.props));
  const leaves = instanced(new T.CircleGeometry(.18, 5).rotateX(-Math.PI / 2), mat(0xffffff, { side: T.DoubleSide }), Math.floor(1500 * Q.props), false);
  for (let i = 0; i < NP * 4 && flowers.count < NP - 2; i++) {
    const x = (R() - .5) * 400, z = (R() - .5) * 400, h = hq(x, z); if (h < 1.8 || pathDist(x, z) < 2) continue;
    const reg = regionAt(x, z), cl = fbm(x * .08 + 40, z * .08, 2); if (reg === 'snow' || reg === 'peak' || cl < .05) continue;
    const col = reg === 'coast' ? [0xffffff, 0xffe28a, 0xff9a4a][Math.floor(R() * 3)] : reg === 'ruins' ? [0xfff2a0, 0xff7aa8, 0xffffff][Math.floor(R() * 3)] : [0xffffff, 0xffd34a, 0xff8fb0, 0xb79cff, 0x8fd0ff][Math.floor(R() * 5)];
    put(stems, x, h + .25, z, 1, 1, 1); put(flowers, x, h + .52, z, 1, .8, 1, R() * 6, tmpC.setHex(col));
  }
  for (let i = 0; i < 3000 && shrooms.count < shrooms.instanceMatrix.count - 2; i++) { const x = (R() - .5) * 400, z = (R() - .5) * 400, h = hq(x, z), reg = regionAt(x, z); if (h < 2 || (reg !== 'ruins' && reg !== 'meadow') || pathDist(x, z) < 3) continue; const s = V(.5, 1.3); put(stems, x, h + .2 * s, z, s * 3, s, s * 3); put(shrooms, x, h + .4 * s, z, s, s * .7, s, 0, tmpC.setHex(R() < .7 ? 0xe0473b : 0xf2c14e)); }
  for (let i = 0; i < 6000 && ferns.count < ferns.instanceMatrix.count - 2; i++) { const x = (R() - .5) * 400, z = (R() - .5) * 400, h = hq(x, z), reg = regionAt(x, z); if (h < 2 || (reg !== 'ruins' && !(reg === 'meadow' && R() < .3)) || pathDist(x, z) < 3 || !clearOf(x, z)) continue; const s = V(.7, 1.6); put(ferns, x, h + .1, z, s, s * V(.8, 1.4), s, R() * 6, tmpC.setHex(0x3f9a3e).multiplyScalar(V(.8, 1.2))); }
  for (let i = 0; i < 2000 && stumps.count < stumps.instanceMatrix.count - 2; i++) { const x = (R() - .5) * 380, z = (R() - .5) * 380, h = hq(x, z); if (h < 2 || pathDist(x, z) < 3 || !clearOf(x, z) || regionAt(x, z) === 'peak') continue; if (R() < .5) { put(stumps, x, h + .3, z, 1, 1, 1, R() * 6); addCol(x, z, .6, .7); } else if (logs.count < logs.instanceMatrix.count - 2) { const ry = R() * 6; put(logs, x, h + .3, z, 1, 1, 1, ry); addCol(x, z, 1.2, .8); } }
  for (let i = 0; i < 8000 && leaves.count < leaves.instanceMatrix.count - 2; i++) { const x = (R() - .5) * 380, z = (R() - .5) * 380, h = hq(x, z), reg = regionAt(x, z); if (h < 1.8 || reg !== 'coast') continue; put(leaves, x, h + .05, z, V(.7, 1.4), 1, V(.7, 1.4), R() * 6, tmpC.setHex([0xe0603a, 0xf0a040, 0xd98a2a, 0xc9502a][Math.floor(R() * 4)])); }
  finish(flowers, stems, shrooms, ferns, stumps, logs, leaves);
}

/* ---------------- Dense grass that follows the player ---------------- */
const grass = { im: null, cx: 1e9, cz: 1e9, sp: 1 };
function buildGrass() {
  const g = new T.BufferGeometry(), w = .09;
  // two crossed tapered blades
  const v = [-w, 0, 0, w, 0, 0, w * .4, .55, 0, -w * .4, .55, 0, 0, 1, 0, 0, 0, -w, 0, 0, w, 0, .55, w * .4, 0, .55, -w * .4, 0, 1, 0];
  const cl = [.42, .42, .42, .42, .42, .42, .78, .78, .78, .78, .78, .78, 1.1, 1.1, 1.1, .42, .42, .42, .42, .42, .42, .78, .78, .78, .78, .78, .78, 1.1, 1.1, 1.1];
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 5, 6, 7, 5, 7, 8, 8, 7, 9]); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // soft, sky-lit look
  const m = windify(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), .28, 0);
  grass.im = new T.InstancedMesh(g, m, Q.blades); grass.im.count = 0; grass.im.frustumCulled = false; grass.im.receiveShadow = !!Q.shadow; scene.add(grass.im);
  grass.sp = Math.sqrt(Math.PI * Q.bladeR * Q.bladeR / Q.blades);
}
const GRASS_COL = { meadow: [0x7cc84e, 0xa6dc62], ruins: [0x3f9a3e, 0x6cc04a], coast: [0xd9b45a, 0xe8c870], snow: [0xcfe0d8, 0xe8f0ee], peak: [0x9aa88a, 0xb0b8a0] };
function layGrass(px, pz) {
  const im = grass.im; if (!im) return; const sp = grass.sp, R2 = Q.bladeR * Q.bladeR; let k = 0;
  const i0 = Math.floor((px - Q.bladeR) / sp), i1 = Math.ceil((px + Q.bladeR) / sp), j0 = Math.floor((pz - Q.bladeR) / sp), j1 = Math.ceil((pz + Q.bladeR) / sp);
  for (let j = j0; j <= j1 && k < Q.blades; j++) for (let i = i0; i <= i1 && k < Q.blades; i++) {
    const r1 = hash(i, j), r2 = hash(j + 7, i - 3), x = (i + r1) * sp, z = (j + r2) * sp, dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
    const h = hq(x, z); if (h < 1.9) continue;
    const reg = regionAt(x, z); if (reg === 'peak' && h > 28) continue;
    if (reg === 'snow' && r1 > .25) continue;
    if (pathDist(x, z) < 1.8 + r2 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 8) continue;
    const thin = fbm(x * .05, z * .05, 2); if (thin < -.35 && r2 > .4) continue;
    const fade = 1 - smooth(R2 * .55, R2, d2), s = (.38 + r1 * .42) * (.35 + .65 * fade) * (reg === 'ruins' ? 1.35 : reg === 'coast' ? 1.1 : 1);
    _p.set(x, h - .05, z); _e.set((r2 - .5) * .3, r1 * 6.28, (r1 - .5) * .3); _q.setFromEuler(_e); _s.set(s * 1.6, s * (.8 + r2 * .5), s * 1.6); _m.compose(_p, _q, _s); im.setMatrixAt(k, _m);
    const pal = GRASS_COL[reg]; im.setColorAt(k, tmpC.setHex(pal[0]).lerp(tmpC2.setHex(pal[1]), r2).multiplyScalar(.9 + thin * .15)); k++;
  }
  im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; grass.cx = px; grass.cz = pz;
}

/* ---------------- Builders ---------------- */
function house(x, z, w, d, roofMat, wallMat, rot = 0, snowy, opt = {}) {
  const g = new T.Group(), h = hq(x, z), hh = opt.tall || 3.4;
  g.add(mesh(new T.BoxGeometry(w + .3, .5, d + .3), M.stone, 0, .1, 0));
  g.add(mesh(new T.BoxGeometry(w, hh, d), wallMat, 0, hh / 2 + .3, 0));
  // timber frame beams
  [-1, 1].forEach(s => { g.add(mesh(new T.BoxGeometry(.22, hh, .22), M.beam, s * w / 2, hh / 2 + .3, d / 2 + .02)); g.add(mesh(new T.BoxGeometry(.22, hh, .22), M.beam, s * w / 2, hh / 2 + .3, -d / 2 - .02)); });
  g.add(mesh(new T.BoxGeometry(w + .1, .2, .2), M.beam, 0, hh + .2, d / 2 + .05));
  const roof = mesh(new T.ConeGeometry(Math.max(w, d) * .8, 2.8, 4), snowy ? M.snow : roofMat, 0, hh + 1.7, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w > 1 ? d / w : 1); g.add(roof);
  if (snowy) g.put(mesh(new T.ConeGeometry(Math.max(w, d) * .82, .6, 4), roofMat, 0, hh + .45, 0)).rotation.y = Math.PI / 4;
  g.add(mesh(new T.BoxGeometry(1.1, 2, .2), M.woodD, 0, 1.3, d / 2 + .06));
  g.add(mesh(new T.BoxGeometry(1.5, .12, .8), M.wood, 0, 2.45, d / 2 + .45));
  [-1, 1].forEach(s => { g.add(mesh(new T.BoxGeometry(.9, .9, .12), M.win, s * w * .3, 2.3, d / 2 + .06, false)); g.add(mesh(new T.BoxGeometry(1, .15, .3), M.woodL, s * w * .3, 1.8, d / 2 + .15, false)); if (!snowy) for (let k = 0; k < 3; k++) g.add(mesh(new T.IcosahedronGeometry(.13, 0), fmat([0xff8fb0, 0xffd34a, 0xffffff][k]), s * w * .3 + (k - 1) * .28, 1.95, d / 2 + .18, false)); });
  g.add(mesh(new T.BoxGeometry(.6, 1.6, .6), M.stoneD, w * .28, hh + 2, -d * .2));
  g.position.set(x, h, z); g.rotation.y = rot; scene.add(g);
  addCol(x, z, Math.max(w, d) * .6, hh + 3); reserved.push({ x, z, r: Math.max(w, d) + 2 });
  world.chimneys = world.chimneys || []; world.chimneys.push(new T.Vector3(w * .28, hh + 2.9, -d * .2).applyAxisAngle(new T.Vector3(0, 1, 0), rot).add(new T.Vector3(x, h, z)));
  return g;
}
function label(text, color = '#ffffff', scale = 1) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  if (x) { x.font = '600 30px Fredoka, Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = 'rgba(10,30,40,.85)'; x.strokeText(text, 128, 32); x.fillStyle = color; x.fillText(text, 128, 32); }
  const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(4 * scale, 1 * scale, 1); sp.renderOrder = 5; return sp;
}
function lampPost(x, z) { const h = hq(x, z); scene.add(mesh(new T.CylinderGeometry(.08, .12, 3.4, 6), M.woodD, x, h + 1.7, z)); scene.add(mesh(new T.BoxGeometry(.5, .5, .5), M.win, x, h + 3.5, z, false)); scene.put(mesh(new T.ConeGeometry(.45, .35, 4), M.woodD, x, h + 3.9, z)).rotation.y = Math.PI / 4; addCol(x, z, .25, 3.5); }
function fence(ax, az, bx, bz) { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.2)); for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), h = hq(x, z); scene.add(mesh(new T.BoxGeometry(.22, 1.1, .22), M.wood, x, h + .55, z)); if (i < n) { const x2 = lerp(ax, bx, (i + 1) / n), z2 = lerp(az, bz, (i + 1) / n), rail = mesh(new T.BoxGeometry(Math.hypot(x2 - x, z2 - z), .12, .08), M.woodL, (x + x2) / 2, (h + hq(x2, z2)) / 2 + .8, (z + z2) / 2); rail.rotation.y = -Math.atan2(z2 - z, x2 - x); scene.add(rail); const r2 = rail.clone(); r2.position.y -= .4; scene.add(r2); } } }
function crate(x, z, s = 1, y, ry = 0) { const b = mesh(new T.BoxGeometry(s, s, s), M.woodL, x, (y ?? hq(x, z)) + s / 2, z); b.rotation.y = ry; scene.add(b); const t = mesh(new T.BoxGeometry(s * 1.02, s * .12, s * 1.02), M.wood, 0, 0, 0); b.add(t); const t2 = t.clone(); t2.position.y = s * .35; b.add(t2); const t3 = t.clone(); t3.position.y = -s * .35; b.add(t3); addCol(x, z, s * .62, s); return b; }
function barrel(x, z, s = 1) { const h = hq(x, z), b = mesh(new T.CylinderGeometry(.45 * s, .5 * s, 1.2 * s, 10), M.wood, x, h + .6 * s, z); scene.add(b); [-.35, .35].forEach(o => b.put(mesh(new T.TorusGeometry(.48 * s, .04, 4, 12), M.metal, 0, o * s, 0, false)).rotation.x = Math.PI / 2); addCol(x, z, .5 * s, 1.2 * s); }
function campfire(x, z) {
  const h = hq(x, z), g = new T.Group(); g.position.set(x, h, z); scene.add(g);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; g.add(mesh(new T.DodecahedronGeometry(.28, 0), M.stoneD, Math.cos(a) * .9, .15, Math.sin(a) * .9)); }
  for (let i = 0; i < 4; i++) { const l = mesh(new T.CylinderGeometry(.1, .12, 1.3, 5), M.woodD, 0, .25, 0); l.rotation.z = 1.2; l.rotation.y = i * .8; g.add(l); }
  const f1 = mesh(new T.ConeGeometry(.45, 1.3, 6), M.fire, 0, .75, 0, false), f2 = mesh(new T.ConeGeometry(.25, .9, 6), M.fire2, 0, .65, 0, false); g.add(f1); g.add(f2);
  anims.push((dt, t) => { const k = 1 + Math.sin(t * 13 + x) * .12 + Math.sin(t * 7.3) * .08; f1.scale.set(1, k, 1); f2.scale.set(1, 2 - k, 1); });
  world.fires = world.fires || []; world.fires.push({ x, y: h + 1, z }); addCol(x, z, .9, .6);
}
function flagPole(x, z, h0) { const h = h0 ?? hq(x, z); scene.add(mesh(new T.CylinderGeometry(.08, .08, 5, 6), M.woodD, x, h + 2.5, z)); const f = mesh(new T.PlaneGeometry(1.6, 2.2), new T.MeshLambertMaterial({ color: 0x2a2633, side: T.DoubleSide }), x + .85, h + 3.8, z, false); scene.add(f); const beak = mesh(new T.ConeGeometry(.35, .9, 3), M.white, x + .85, h + 3.8, z + .02, false); beak.rotation.z = -Math.PI / 2; scene.add(beak); anims.push((dt, t) => { f.rotation.y = Math.sin(t * 2 + x) * .25; beak.rotation.y = f.rotation.y; }); }
function tent(x, z, ry, s = 1) { const h = hq(x, z), t = mesh(new T.ConeGeometry(2.4 * s, 3 * s, 4), R2() < .5 ? M.cloth : M.cloth2, x, h + 1.5 * s, z); t.rotation.y = ry + Math.PI / 4; scene.add(t); scene.put(mesh(new T.BoxGeometry(.9 * s, 1.5 * s, .1), M.crow, x + Math.sin(ry) * 1.55 * s, h + .75 * s, z + Math.cos(ry) * 1.55 * s)).rotation.y = ry; addCol(x, z, 1.9 * s, 3 * s); }
const R2 = rng(4242);
function buildCamp(c) {
  const h = hq(c.x, c.z); c.y = h;
  campfire(c.x, c.z);
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28 + .6; tent(c.x + Math.cos(a) * 8, c.z + Math.sin(a) * 8, -a + Math.PI / 2); }
  for (let i = 0; i < 5; i++) { const a = R2() * 6.28, d = 4 + R2() * 6; crate(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, .9 + R2() * .4, undefined, R2()); }
  for (let i = 0; i < 4; i++) { const a = R2() * 6.28, d = 5 + R2() * 5; barrel(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d); }
  flagPole(c.x + 3, c.z - 11); flagPole(c.x - 10, c.z + 4);
  // palisade arc
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28; if (Math.abs(angDiff(a, Math.atan2(VILLAGE.z - c.z, VILLAGE.x - c.x))) < .5) continue; const px = c.x + Math.cos(a) * 15, pz = c.z + Math.sin(a) * 15, ph = hq(px, pz), s = 2.4 + R2() * .8; scene.add(mesh(new T.CylinderGeometry(.3, .35, s, 6), M.woodD, px, ph + s / 2, pz)); scene.add(mesh(new T.ConeGeometry(.3, .5, 6), M.woodD, px, ph + s + .25, pz)); addCol(px, pz, .45, s); }
  // watchtower for the lookout
  const wa = Math.atan2(c.z, c.x) + 2.2, wx = c.x + Math.cos(wa) * 10, wz = c.z + Math.sin(wa) * 10, wh = hq(wx, wz);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => scene.add(mesh(new T.CylinderGeometry(.15, .18, 5.5, 5), M.woodD, wx + a * 1.1, wh + 2.75, wz + b * 1.1)));
  scene.add(mesh(new T.BoxGeometry(3, .3, 3), M.wood, wx, wh + 5.4, wz)); scene.put(mesh(new T.ConeGeometry(2.3, 1.6, 4), M.cloth, wx, wh + 7.6, wz)).rotation.y = Math.PI / 4;
  addCol(wx, wz, 1.6, 5.4); c.perch = { x: wx, y: wh + 5.55, z: wz };
  // lockbox
  const lb = new T.Group(); lb.add(mesh(new T.BoxGeometry(1.4, .8, .9), M.wood, 0, .4, 0)); const lid = mesh(new T.BoxGeometry(1.45, .3, .95), M.woodL, 0, .95, 0); lb.add(lid); lb.add(mesh(new T.BoxGeometry(.25, .3, .1), M.bronze, 0, .65, .47));
  const lx = c.x - 3, lz = c.z + 3; lb.position.set(lx, hq(lx, lz), lz); lb.rotation.y = .4; scene.add(lb); c.box = { x: lx, z: lz, lid, g: lb };
  reserved.push({ x: c.x, z: c.z, r: 16 });
}
function buildStructures() {
  // Thimblewick village
  const P = SPOTS.post; const po = house(P.x, P.z - 2, 8, 6.5, M.roofR, M.wall, 0, false, { tall: 4.2 }); const sign = label('Post Office', '#ffcf4a', .9); sign.position.set(0, 8.6, 0); po.add(sign);
  const mb = mesh(new T.BoxGeometry(.8, 1.2, .6), M.red, 3.5, .6 + hq(3.5, 9), 9.5); scene.add(mb); addCol(3.5, 9.5, .5, 1.2);
  [[-12, 14, 5, 5, M.roofT, M.wall2, .4], [12, 13, 5, 5.5, M.roofB, M.wall3, -.3], [-14, 28, 5.5, 5, M.roofR, M.wall3, .9], [14, 29, 5, 5, M.roofT, M.wall, -.8], [0, 37, 6, 5, M.roofB, M.wall2, 3.1], [-22, 20, 4.5, 4.5, M.roofO, M.wall, 1.4], [24, 20, 4.5, 5, M.roofR, M.wall2, -1.5], [-26, 34, 5, 4.5, M.roofB, M.wall3, 2.2], [27, 36, 4.5, 4.5, M.roofO, M.wall2, -2.4]].forEach(a => house(...a));
  // plaza: well, stalls, lamps, benches
  const lh = hq(0, 18); const well = new T.Group(); well.add(mesh(new T.CylinderGeometry(1.3, 1.4, 1, 12), M.stone, 0, .5, 0)); well.add(mesh(new T.CylinderGeometry(1.1, 1.1, .1, 12), M.water, 0, .9, 0, false)); [-1, 1].forEach(s => well.add(mesh(new T.BoxGeometry(.2, 2.4, .2), M.wood, s * 1.1, 1.6, 0))); well.put(mesh(new T.ConeGeometry(1.8, 1, 4), M.roofR, 0, 3.2, 0)).rotation.y = Math.PI / 4; well.position.set(0, lh, 18); scene.add(well); addCol(0, 18, 1.5, 3);
  [[-7, 22, .3, 0xe85d4a], [7, 24, -.4, 0x4a9fe8], [-5, 30, .1, 0x8fd35a]].forEach(([x, z, r, c]) => { const g = new T.Group(), h = hq(x, z); g.add(mesh(new T.BoxGeometry(3, 1, 1.4), M.woodL, 0, .5, 0)); [-1, 1].forEach(s => g.add(mesh(new T.BoxGeometry(.12, 2.6, .12), M.woodD, s * 1.4, 1.3, -.6))); const aw = mesh(new T.BoxGeometry(3.4, .12, 2), fmat(c), 0, 2.6, .1); aw.rotation.x = .25; g.add(aw); for (let i = 0; i < 5; i++) g.add(mesh(new T.IcosahedronGeometry(.18, 0), fmat([0xe0473b, 0xffd34a, 0x8fd35a, 0xff9a4a][i % 4]), -1 + i * .5, 1.15, 0, false)); g.position.set(x, h, z); g.rotation.y = r; scene.add(g); addCol(x, z, 1.6, 2.6); });
  [[-6, 12], [6, 12], [-9, 26], [9, 30], [-3, 40], [18, 18], [-18, 14], [3, -2]].forEach(([x, z]) => lampPost(x, z));
  world.lampMat = M.win;
  // Gorran's forge
  const Fg = SPOTS.forge, fgh = hq(Fg.x, Fg.z), forge = new T.Group(); forge.add(mesh(new T.BoxGeometry(5, .4, 4), M.stone, 0, .2, 0)); [[-2.3, -1.8], [2.3, -1.8], [-2.3, 1.8], [2.3, 1.8]].forEach(([a, b]) => forge.add(mesh(new T.BoxGeometry(.3, 3, .3), M.beam, a, 1.7, b)));
  const fr = mesh(new T.BoxGeometry(5.6, .3, 4.6), M.roofO, 0, 3.3, 0); fr.rotation.z = .12; forge.add(fr); forge.add(mesh(new T.BoxGeometry(1.4, 1.2, 1.4), M.stoneD, -1.4, .9, -1)); forge.add(mesh(new T.BoxGeometry(.9, .5, .9), M.fire, -1.4, 1.6, -1, false)); forge.add(mesh(new T.BoxGeometry(.8, 4, .8), M.stoneD, -1.4, 3.4, -1.6));
  const anvil = mesh(new T.BoxGeometry(1, .5, .5), M.metal, 1, 1, .5); forge.add(anvil); forge.add(mesh(new T.CylinderGeometry(.25, .35, .6, 6), M.woodD, 1, .5, .5));
  forge.position.set(Fg.x, fgh, Fg.z); forge.rotation.y = -1.2; scene.add(forge); addCol(Fg.x, Fg.z, 2.6, 3.3); const fs = label("Gorran's Forge", '#ffb15a', .8); fs.position.set(Fg.x, fgh + 5, Fg.z); scene.add(fs); reserved.push({ x: Fg.x, z: Fg.z, r: 6 });
  // shooting range behind the post office
  const Rg = SPOTS.range, rgh = hq(Rg.x, Rg.z); world.rangeTargets = [];
  scene.add(mesh(new T.BoxGeometry(10, .9, .5), M.woodL, Rg.x, rgh + .45, Rg.z + 8)); addCol(Rg.x - 3, Rg.z + 8, .6, .9); addCol(Rg.x + 3, Rg.z + 8, .6, .9);
  for (let i = 0; i < 8; i++) { const x = Rg.x - 10.5 + i * 3, z = Rg.z - 10 - (i % 3) * 3, th = hq(x, z); const tg = new T.Group(); tg.add(mesh(new T.CylinderGeometry(.06, .06, 1.6, 4), M.woodD, 0, .8, 0)); const face = new T.Group(); [[.7, M.targetR], [.5, M.target], [.3, M.targetR], [.12, M.target]].forEach(([r, m], k) => face.add(mesh(new T.CylinderGeometry(r, r, .08 + k * .02, 16), m, 0, 0, 0, false))); face.rotation.x = Math.PI / 2; face.position.y = 1.9; tg.add(face); tg.position.set(x, th, z); scene.add(tg); world.rangeTargets.push({ x, y: th + 1.9, z, face, up: true, t: 0 }); }
  const rs = label('Shooting Range', '#ffffff', .8); rs.position.set(Rg.x, rgh + 4, Rg.z + 9); scene.add(rs); reserved.push({ x: Rg.x, z: Rg.z - 6, r: 14 });
  // windmill
  const wmx = -22, wmz = -4, wmh = hq(wmx, wmz); scene.add(mesh(new T.CylinderGeometry(1.8, 2.6, 9, 10), M.wall, wmx, wmh + 4.5, wmz)); scene.add(mesh(new T.ConeGeometry(2.4, 2.4, 10), M.roofR, wmx, wmh + 10.2, wmz)); addCol(wmx, wmz, 2.8, 10); reserved.push({ x: wmx, z: wmz, r: 6 });
  const blades = new T.Group(); for (let i = 0; i < 4; i++) { const arm = new T.Group(); arm.add(mesh(new T.BoxGeometry(.2, 7, .1), M.woodD, 0, 3.5, 0)); arm.add(mesh(new T.BoxGeometry(1, 5.5, .05), M.white, .55, 4, 0)); arm.rotation.z = i * Math.PI / 2; blades.add(arm); }
  blades.position.set(wmx, wmh + 8, wmz + 2.7); scene.add(blades); anims.push(dt => blades.rotation.z += dt * .6);
  // farm
  const F = SPOTS.farm; const fh = hq(F.x, F.z);
  for (let i = 0; i < 5; i++) { scene.add(mesh(new T.BoxGeometry(11, .35, 1.1), fmat(0x7a5232), F.x - 2, fh + .15, F.z - 6 + i * 2.4, false)); for (let j = 0; j < 7; j++) scene.add(mesh(new T.IcosahedronGeometry(.4, 0), i % 2 ? M.moss : fmat(0xf2c14e), F.x - 7 + j * 1.7, fh + .55, F.z - 6 + i * 2.4, false)); }
  house(F.x + 9, F.z + 6, 5, 6, M.roofR, M.wall3, -.5);
  const barn = house(F.x - 4, F.z + 16, 8, 6, M.roofR, fmat(0xc0473b), .2, false, { tall: 4.5 });
  fence(F.x - 9, F.z + 11, F.x + 9, F.z + 11); fence(F.x - 10, F.z - 9, F.x - 10, F.z + 10);
  for (let i = 0; i < 5; i++) { const hx = F.x + 4 + i * 1.3, hz = F.z - 10; scene.put(mesh(new T.CylinderGeometry(.6, .6, 1.1, 10), fmat(0xe8c870), hx, hq(hx, hz) + .6, hz)).rotation.z = Math.PI / 2; }
  // Mira's hut
  house(SPOTS.mira.x + 3, SPOTS.mira.z + 3, 4, 4, M.roofT, M.wall2, -2.2);
  // Fountain ruins
  const Fo = SPOTS.fountain, foh = hq(Fo.x, Fo.z);
  scene.add(mesh(new T.CylinderGeometry(6, 6.4, 1.2, 16), M.stone, Fo.x, foh + .6, Fo.z)); scene.add(mesh(new T.CylinderGeometry(5.3, 5.3, .3, 16), M.water, Fo.x, foh + 1.05, Fo.z, false));
  scene.add(mesh(new T.CylinderGeometry(.8, 1, 2.4, 8), M.stone, Fo.x, foh + 1.6, Fo.z)); scene.add(mesh(new T.CylinderGeometry(1.6, 1.2, .5, 10), M.stone, Fo.x, foh + 3, Fo.z));
  [[-9, -6, 4.5], [8, -7, 3], [-7, 8, 2], [9, 7, 5]].forEach(([dx, dz, hh]) => { scene.add(mesh(new T.BoxGeometry(1.6, hh, 1.6), M.stone, Fo.x + dx, foh + hh / 2, Fo.z + dz)); scene.add(mesh(new T.BoxGeometry(1.7, .4, 1.7), M.moss, Fo.x + dx, foh + hh + .1, Fo.z + dz)); addCol(Fo.x + dx, Fo.z + dz, 1.2, hh); });
  addCol(Fo.x, Fo.z, 6.2, 1.2); reserved.push({ x: Fo.x, z: Fo.z, r: 13 });
  // northern pass: wooden arch and rocks
  const Ps = SPOTS.pass, psh = hq(Ps.x, Ps.z); [-1, 1].forEach(s => { scene.add(mesh(new T.CylinderGeometry(.35, .4, 5, 7), M.woodD, Ps.x + s * 3.5, psh + 2.5, Ps.z)); addCol(Ps.x + s * 3.5, Ps.z, .5, 5); }); scene.add(mesh(new T.BoxGeometry(8.4, .5, .6), M.wood, Ps.x, psh + 4.9, Ps.z)); const pl = label('Hushpine Road', '#bfe6ff', .7); pl.position.set(Ps.x, psh + 6, Ps.z); scene.add(pl);
  // Hushpine lodge
  const Lg = SPOTS.lodge; const lodge = house(Lg.x, Lg.z, 10, 7, M.roofR, fmat(0x7b4f2c), 0, true, { tall: 4 }); const ls = label('Frost Lodge', '#bfe6ff', .9); ls.position.set(0, 8.4, 0); lodge.add(ls);
  house(Lg.x - 13, Lg.z + 4, 4, 4, M.roofR, fmat(0x6b4426), .6, true); house(Lg.x + 13, Lg.z + 6, 4.5, 4, M.roofB, fmat(0x6b4426), -.5, true);
  [[Lg.x - 6, Lg.z + 9], [Lg.x + 7, Lg.z + 11]].forEach(([x, z]) => { const h = hq(x, z); scene.add(mesh(new T.SphereGeometry(.9, 10, 8), M.snow, x, h + .8, z)); scene.add(mesh(new T.SphereGeometry(.6, 10, 8), M.snow, x, h + 2, z)); scene.add(mesh(new T.SphereGeometry(.42, 10, 8), M.snow, x, h + 2.9, z)); scene.put(mesh(new T.ConeGeometry(.1, .5, 5), fmat(0xff8a3a), x, h + 2.9, z + .55)).rotation.x = Math.PI / 2; addCol(x, z, .8, 3); });
  campfire(Lg.x + 2, Lg.z + 9);
  // frozen lake
  const Lk = SPOTS.lake; scene.add(mesh(new T.CylinderGeometry(13, 13, .3, 24), M.ice, Lk.x, hq(Lk.x, Lk.z) + .1, Lk.z, false));
  // Verdant Sprawl ruins: towers, arches, broken walls
  const Rr = rng(77);
  for (let i = 0; i < 16; i++) {
    const a = Rr() * 6.28, d = 16 + Rr() * 40, x = SPOTS.ruins.x + Math.cos(a) * d * .9, z = SPOTS.ruins.z + Math.sin(a) * d - 4; if (Math.hypot(x - SPOTS.tender.x, z - SPOTS.tender.z) < 22 || pathDist(x, z) < 5 || Math.hypot(x - CAMPS[2].x, z - CAMPS[2].z) < 20) continue;
    const h = hq(x, z), w = 4 + Rr() * 5, ht = 8 + Rr() * 18, g = new T.Group();
    g.add(mesh(new T.BoxGeometry(w, ht, w * .9), M.stoneR, 0, ht / 2 - 1, 0));
    for (let k = 0; k < Math.floor(ht / 3); k++) g.add(mesh(new T.BoxGeometry(w * .22, 1, .12), fmat(0x3d4650), (Rr() - .5) * w * .5, 2 + k * 3, w * .45 + .02, false));
    g.add(mesh(new T.BoxGeometry(w * 1.08, 1.4, w * .98), M.moss, 0, ht - 1, 0));
    for (let k = 0; k < 4; k++) g.add(mesh(new T.BoxGeometry(.45, ht * (.4 + Rr() * .5), .45), M.mossD, (Rr() - .5) * w, ht * .5, w * .46, false));
    for (let k = 0; k < 3; k++) g.put(mesh(blob(1), M.moss, (Rr() - .5) * w, ht + .2, (Rr() - .5) * w * .8)).scale.setScalar(1 + Rr());
    g.position.set(x, h, z); g.rotation.y = Rr() * 3; g.rotation.z = (Rr() - .5) * .12; scene.add(g); addCol(x, z, w * .7, ht); reserved.push({ x, z, r: w + 2 });
  }
  for (let i = 0; i < 6; i++) { const a = Rr() * 6.28, d = 12 + Rr() * 30, x = SPOTS.ruins.x - 6 + Math.cos(a) * d, z = SPOTS.ruins.z + Math.sin(a) * d * .8, h = hq(x, z), ry = Rr() * 3; if (pathDist(x, z) < 4 || !clearOf(x, z)) continue; const g = new T.Group(); [-1, 1].forEach(s => g.add(mesh(new T.BoxGeometry(1.2, 6, 1.2), M.stoneR, s * 2.4, 3, 0))); g.add(mesh(new T.BoxGeometry(6, 1.2, 1.3), M.stoneR, 0, 6.4, 0)); g.add(mesh(new T.BoxGeometry(6.2, .5, 1.5), M.moss, 0, 7.1, 0)); g.position.set(x, h, z); g.rotation.y = ry; scene.add(g); [-1, 1].forEach(s => addCol(x + Math.cos(ry) * s * 2.4, z - Math.sin(ry) * s * 2.4, .9, 6)); reserved.push({ x, z, r: 4 }); }
  // the archive tower (Quill)
  const Ar = SPOTS.ruins, arh = hq(Ar.x, Ar.z), arch = new T.Group(); arch.add(mesh(new T.CylinderGeometry(5, 5.6, 14, 12), M.stoneR, 0, 7, 0)); arch.add(mesh(new T.CylinderGeometry(5.6, 5.6, 1, 12), M.moss, 0, 14.2, 0)); arch.add(mesh(new T.ConeGeometry(5.8, 5, 12), M.roofT, 0, 17, 0));
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; arch.put(mesh(new T.BoxGeometry(.9, 1.6, .3), M.win, Math.cos(a) * 5.1, 10, Math.sin(a) * 5.1, false)).rotation.y = -a + Math.PI / 2; }
  arch.add(mesh(new T.BoxGeometry(2, 3, .4), M.woodD, 0, 1.5, 5.4)); for (let k = 0; k < 5; k++) arch.add(mesh(new T.BoxGeometry(.4, 8 + Rr() * 5, .4), M.mossD, (Rr() - .5) * 8, 5, 5.2, false));
  arch.position.set(Ar.x, arh, Ar.z - 8); scene.add(arch); addCol(Ar.x, Ar.z - 8, 5.6, 16); reserved.push({ x: Ar.x, z: Ar.z - 8, r: 8 }); const al = label('The Archive', '#9fe8b0', .9); al.position.set(Ar.x, arh + 21, Ar.z - 8); scene.add(al);
  // The Sleeping Tender (fallen giant stone gardener)
  const Td = SPOTS.tender, th = hq(Td.x, Td.z), tender = new T.Group(), tStone = fmat(0x9fc9b8), tMoss = mat(0x5fb24a);
  const head = mesh(new T.IcosahedronGeometry(7, 1), tStone, 0, 5, 0); head.scale.set(1, .9, 1.05); tender.add(head);
  tender.add(mesh(new T.BoxGeometry(3, 1, 1.4), fmat(0x7fae9c), -1, 5, 6.6)); [-2.5, 2.5].forEach(e => tender.add(mesh(new T.BoxGeometry(1.8, .5, .3), fmat(0x5d8577), e, 7, 6.7)));
  const hat = mesh(new T.CylinderGeometry(7.5, 9, 3, 12), tStone, 0, 10.5, -1); hat.rotation.x = -.5; tender.add(hat);
  const body = mesh(new T.BoxGeometry(10, 8, 18), tStone, 0, 3.5, -16); body.rotation.x = .1; tender.add(body);
  const arm = mesh(new T.CylinderGeometry(1.8, 2.2, 16, 10), tStone, -13, 2.4, -10); arm.rotation.z = Math.PI / 2; arm.rotation.y = -.6; tender.add(arm);
  for (let i = 0; i < 18; i++) tender.put(mesh(blob(1), tMoss, (Rr() - .5) * 12, 4 + Rr() * 8, -Rr() * 26 + 4)).scale.setScalar(1 + Rr() * 1.6);
  tender.position.set(Td.x, th - 1, Td.z); tender.rotation.y = -2.3; scene.add(tender);
  addCol(Td.x, Td.z, 8, 12); const back = new T.Vector3(0, 0, -16).applyAxisAngle(new T.Vector3(0, 1, 0), -2.3); addCol(Td.x + back.x, Td.z + back.z, 9, 9); reserved.push({ x: Td.x, z: Td.z, r: 26 });
  // waterfall into a pool
  const S0 = SPOTS.summer, sh = hq(S0.x, S0.z);
  scene.add(mesh(new T.BoxGeometry(4, 1.4, 4), tStone, S0.x + 6, sh + 7, S0.z - 4)); scene.add(mesh(new T.CylinderGeometry(1.6, 1.8, 7, 8), tStone, S0.x + 6, sh + 3.5, S0.z - 4)); addCol(S0.x + 6, S0.z - 4, 2.2, 8);
  const wfCanvas = document.createElement('canvas'); wfCanvas.width = 32; wfCanvas.height = 128; const wc = wfCanvas.getContext('2d');
  if (wc) { wc.fillStyle = '#9fe0ff'; wc.fillRect(0, 0, 32, 128); for (let i = 0; i < 40; i++) { wc.fillStyle = 'rgba(255,255,255,' + (.3 + Math.random() * .6) + ')'; wc.fillRect(Math.random() * 32, Math.random() * 128, 2, 10 + Math.random() * 20); } }
  const wtex = new T.CanvasTexture(wfCanvas); wtex.wrapS = wtex.wrapT = T.RepeatWrapping; wtex.repeat.set(1, 2);
  const fall = new T.Mesh(new T.PlaneGeometry(1.6, 7), new T.MeshBasicMaterial({ map: wtex, transparent: true, opacity: .85, side: T.DoubleSide }));
  fall.position.set(S0.x + 4.2, sh + 3.6, S0.z - 4); fall.rotation.y = Math.PI / 2; scene.add(fall); anims.push(dt => { wtex.offset.y += dt * 1.4; });
  scene.add(mesh(new T.CylinderGeometry(3.5, 3.5, .25, 16), M.water, S0.x + 3, sh + .15, S0.z - 4, false));
  // Lighthouse
  const Lh = SPOTS.lighthouse, lhh = hq(Lh.x, Lh.z), lhg = new T.Group();
  for (let i = 0; i < 5; i++) lhg.add(mesh(new T.CylinderGeometry(2.2 - i * .25, 2.45 - i * .25, 3, 14), i % 2 ? M.red : M.white, 0, 1.5 + i * 3, 0));
  const lamp = mesh(new T.CylinderGeometry(1.6, 1.6, 2, 10), new T.MeshBasicMaterial({ color: 0x55606a }), 0, 16, 0, false); lhg.add(lamp); lhg.add(mesh(new T.ConeGeometry(2, 2, 10), M.red, 0, 18, 0)); lhg.add(mesh(new T.CylinderGeometry(2.3, 2.3, .3, 14), M.metal, 0, 15, 0));
  const beam = new T.Mesh(new T.ConeGeometry(3, 40, 12, 1, true), new T.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
  beam.rotation.z = Math.PI / 2; beam.position.set(20, 0, 0); const beamPivot = new T.Group(); beamPivot.position.y = 16; beamPivot.add(beam); lhg.add(beamPivot);
  lhg.position.set(Lh.x, lhh, Lh.z); scene.add(lhg); addCol(Lh.x, Lh.z, 2.6, 18); world.lighthouse = { lamp, beam, pivot: beamPivot };
  anims.push(dt => { beamPivot.rotation.y += dt * .8; beam.material.opacity = (state.flags.lampLit ? Math.max(nightness(), .35) : 0) * .22; lamp.material.color.setHex(state.flags.lampLit ? 0xfff2b0 : 0x55606a); });
  house(SPOTS.marro.x - 8, SPOTS.marro.z - 4, 4.5, 4.5, M.roofB, M.wall2, .4);
  for (let i = 0; i < 7; i++) scene.add(mesh(new T.BoxGeometry(2.4, .2, 1.4), M.woodL, SPOTS.marro.x - 4, .7, SPOTS.marro.z + 8 + i * 1.5, false));
  for (let i = 0; i < 4; i++) scene.add(mesh(new T.CylinderGeometry(.15, .15, 2, 5), M.woodD, SPOTS.marro.x - 5.1 + (i % 2) * 2.2, .1, SPOTS.marro.z + 10 + Math.floor(i / 2) * 6, false));
  const boat = new T.Group(); boat.add(mesh(new T.BoxGeometry(1.6, .6, 4), M.red, 0, 0, 0)); boat.add(mesh(new T.CylinderGeometry(.06, .06, 3, 4), M.woodD, 0, 1.6, 0)); boat.put(mesh(new T.PlaneGeometry(1.6, 2.2), new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide }), 0, 1.9, .2, false)).rotation.y = Math.PI / 2; boat.position.set(SPOTS.marro.x - 1, .3, SPOTS.marro.z + 14); scene.add(boat); anims.push((dt, t) => { boat.rotation.z = Math.sin(t * 1.1) * .06; boat.position.y = .3 + Math.sin(t * .9) * .08; });
  // Rook's ship anchored off the coast
  const ship = new T.Group(); const hull = mesh(new T.BoxGeometry(6, 3, 22), fmat(0x3a2a22), 0, 0, 0); ship.add(hull); ship.put(mesh(new T.ConeGeometry(3, 6, 4), fmat(0x3a2a22), 0, 0, 13)).rotation.x = Math.PI / 2;
  [-5, 3].forEach(z => { ship.add(mesh(new T.CylinderGeometry(.25, .3, 16, 6), M.woodD, 0, 9, z)); ship.add(mesh(new T.PlaneGeometry(8, 7), new T.MeshLambertMaterial({ color: 0x2a2633, side: T.DoubleSide }), 0, 11, z + .3, false)); });
  ship.put(mesh(new T.ConeGeometry(1, 2.4, 3), M.white, 0, 11, 3.5, false)).rotation.z = -Math.PI / 2;
  ship.position.set(130, .6, 196); ship.rotation.y = -.6; scene.add(ship); world.ship = ship; anims.push((dt, t) => { ship.rotation.z = Math.sin(t * .5) * .03; ship.position.y = .6 + Math.sin(t * .7) * .2; });
  // Crown Road gate
  const G = SPOTS.gate, gh = hq(G.x, G.z), gate = new T.Group(); [-1, 1].forEach(s => { gate.add(mesh(new T.BoxGeometry(2, 7, 2), M.stone, s * 4.5, 3.5, 0)); gate.put(mesh(new T.ConeGeometry(1.5, 1.6, 4), M.roofB, s * 4.5, 7.8, 0)).rotation.y = Math.PI / 4; });
  gate.add(mesh(new T.BoxGeometry(11, 1.2, 2), M.stone, 0, 6.6, 0)); const doors = new T.Group(); for (let i = 0; i < 6; i++) doors.add(mesh(new T.BoxGeometry(1.15, 5.6, .4), M.woodD, -2.9 + i * 1.16, 2.8, 0)); doors.add(mesh(new T.BoxGeometry(7, .4, .5), M.metal, 0, 4.2, 0)); doors.add(mesh(new T.BoxGeometry(7, .4, .5), M.metal, 0, 1.2, 0)); gate.add(doors);
  const ga = Math.atan2(PEAK.z - SPOTS.lodge.z, PEAK.x - SPOTS.lodge.x); gate.position.set(G.x, gh, G.z); gate.rotation.y = -ga + Math.PI / 2; scene.add(gate);
  [-1, 1].forEach(s => addCol(G.x + Math.cos(gate.rotation.y) * s * 4.5, G.z - Math.sin(gate.rotation.y) * s * 4.5, 1.4, 7));
  world.gate = { doors, cols: [-2, 0, 2].map(o => addCol(G.x + Math.cos(gate.rotation.y) * o, G.z - Math.sin(gate.rotation.y) * o, 1.2, 6)), open: false };
  for (let i = 0; i < 14; i++) { const a = ga + Math.PI / 2 + (i < 7 ? 0 : Math.PI), d = 7 + (i % 7) * 2.2, x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d, h = hq(x, z); scene.add(mesh(new T.DodecahedronGeometry(1.6 + R2(), 0), fmat(0x8a9096), x, h + 1, z)); addCol(x, z, 1.8, 3); }
  // Bell tower on Cinder Crown
  const Tw = SPOTS.tower, twh = hq(Tw.x, Tw.z), tg = new T.Group();
  tg.add(mesh(new T.CylinderGeometry(7, 8, 2, 12), M.stoneD, 0, 1, 0));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; tg.add(mesh(new T.BoxGeometry(1, 9, 1), M.stone, Math.cos(a) * 5.2, 6.5, Math.sin(a) * 5.2)); }
  tg.add(mesh(new T.CylinderGeometry(6.6, 6.6, 1, 12), M.stone, 0, 11.4, 0)); tg.add(mesh(new T.ConeGeometry(7, 5, 12), M.roofB, 0, 14.4, 0));
  const bellPts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; bellPts.push(new T.Vector2(.6 + Math.pow(t, 2.2) * 2.4 + (t > .9 ? .3 : 0), 3.2 - t * 3.2)); }
  const bell = mesh(new T.LatheGeometry(bellPts, 20), M.bronze, 0, 7.2, 0); tg.add(bell);
  tg.position.set(Tw.x, twh, Tw.z); scene.add(tg); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; addCol(Tw.x + Math.cos(a) * 5.2, Tw.z + Math.sin(a) * 5.2, .9, 11); }
  reserved.push({ x: Tw.x, z: Tw.z, r: 14 }); world.bell = bell; world.bellPos = { x: Tw.x, z: Tw.z, y: twh };
  flagPole(Tw.x + 12, Tw.z + 6); flagPole(Tw.x - 10, Tw.z + 10); flagPole(G.x + 6, G.z + 8);
  CAMPS.forEach(buildCamp);
  // clouds
  const cr = rng(9); const cm = new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .95, emissive: 0x334455, emissiveIntensity: .2 });
  for (let i = 0; i < 22; i++) { const g = new T.Group(); const n = 4 + Math.floor(cr() * 4); for (let k = 0; k < n; k++) { const b = new T.Mesh(blob(1), cm); b.scale.setScalar(5 + cr() * 6); b.position.set(k * 6 - n * 3, cr() * 3, cr() * 6); g.add(b); } g.position.set((cr() - .5) * 700, 90 + cr() * 40, (cr() - .5) * 700); scene.add(g); clouds.push(g); }
  [P, SPOTS.farm, SPOTS.mira, SPOTS.lodge, SPOTS.ruins, SPOTS.marro, SPOTS.lighthouse, SPOTS.lake, SPOTS.summer, SPOTS.autumn, SPOTS.pup, SPOTS.pass, SPOTS.gate].forEach(s => reserved.push({ x: s.x, z: s.z, r: 8 }));
}

/* ---------------- Particles: snow, fireflies, pollen, chimney smoke ---------------- */
const fx = {};
let dotTex = null;
function softDot() { // a round, soft-edged dot so particles are not squares
  if (dotTex) return dotTex; const N = 32, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - N / 2 + .5, y - N / 2 + .5) / (N / 2), a = Math.max(0, 1 - r); const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * a * a * (3 - 2 * a)); }
  dotTex = new T.DataTexture(d, N, N); dotTex.needsUpdate = true; return dotTex;
}
function buildParticles() {
  const mk = (n, size, color, opacity = 1) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); const m = new T.PointsMaterial({ color, size, map: softDot(), transparent: true, opacity, depthWrite: false }); const p = new T.Points(g, m); p.frustumCulled = false; scene.add(p); return p; };
  fx.snow = mk(1200, .22, 0xffffff, .9); fx.motes = mk(260, .16, 0xfff2a0, .9); fx.smoke = mk(160, 1.4, 0xdddddd, .35);
  fx.snowD = []; for (let i = 0; i < 1200; i++) fx.snowD.push([(Math.random() - .5) * 80, Math.random() * 40, (Math.random() - .5) * 80, .5 + Math.random()]);
  fx.moteD = []; for (let i = 0; i < 260; i++) fx.moteD.push([(Math.random() - .5) * 70, Math.random() * 5 + .3, (Math.random() - .5) * 70, Math.random() * 6]);
  fx.smokeD = []; for (let i = 0; i < 160; i++) fx.smokeD.push([0, 0, 0, Math.random() * 6, i]);
}

/* ---------------- Characters ---------------- */
const matCache = new Map();
const cm = (c, flat) => { const k = c + (flat ? 'f' : 's'); if (!matCache.has(k)) matCache.set(k, flat ? fmat(c) : mat(c)); return matCache.get(k); };
function makeWeapon(kind) {
  const g = new T.Group(), dark = cm(0x3a3d44, 1), wood = cm(0x8a5a33, 1), brass = M.bronze, accent = cm(kind === 'rifle' ? 0x3b7ea1 : kind === 'scatter' ? 0xd9574a : 0xf2c14e, 1);
  if (kind === 'pistol') { g.add(mesh(new T.BoxGeometry(.14, .22, .5), dark, 0, 0, .15)); g.put(mesh(new T.CylinderGeometry(.06, .06, .35, 8), brass, 0, .05, .5)).rotation.x = Math.PI / 2; g.add(mesh(new T.BoxGeometry(.12, .3, .16), wood, 0, -.2, 0)); g.add(mesh(new T.BoxGeometry(.15, .06, .3), accent, 0, .13, .2)); }
  if (kind === 'scatter') { g.add(mesh(new T.BoxGeometry(.2, .24, .7), dark, 0, 0, .2)); const b = mesh(new T.CylinderGeometry(.16, .09, .55, 10), brass, 0, .03, .75); b.rotation.x = Math.PI / 2; g.add(b); g.add(mesh(new T.BoxGeometry(.16, .32, .3), wood, 0, -.15, -.25)); g.add(mesh(new T.BoxGeometry(.22, .08, .4), accent, 0, .15, .25)); }
  if (kind === 'rifle') { g.add(mesh(new T.BoxGeometry(.13, .2, 1.1), wood, 0, 0, .1)); const b = mesh(new T.CylinderGeometry(.045, .05, .9, 8), dark, 0, .06, .95); b.rotation.x = Math.PI / 2; g.add(b); const sc = mesh(new T.CylinderGeometry(.07, .07, .45, 8), accent, 0, .2, .3); sc.rotation.x = Math.PI / 2; g.add(sc); g.add(mesh(new T.BoxGeometry(.12, .25, .3), wood, 0, -.12, -.35)); }
  if (kind === 'sling') { g.add(mesh(new T.CylinderGeometry(.04, .05, .45, 5), wood, 0, 0, 0)); [-1, 1].forEach(s => g.put(mesh(new T.CylinderGeometry(.03, .03, .3, 5), wood, s * .1, .3, 0)).rotation.z = -s * .4); }
  if (kind === 'plank') { g.add(mesh(new T.BoxGeometry(1.3, 1.7, .15), cm(0x7a5132, 1), 0, 0, .1)); g.add(mesh(new T.BoxGeometry(1.35, .14, .18), M.metal, 0, .5, .12)); g.add(mesh(new T.BoxGeometry(1.35, .14, .18), M.metal, 0, -.5, .12)); g.put(mesh(new T.ConeGeometry(.3, .5, 3), M.white, 0, 0, .25, false)).rotation.x = Math.PI / 2; }
  const muzzle = new T.Object3D(); muzzle.position.set(0, .05, kind === 'rifle' ? 1.42 : kind === 'scatter' ? 1.05 : .7); g.add(muzzle); g.userData.muzzle = muzzle; g.userData.kind = kind;
  return g;
}
// o: skin, coat, shirt, pants, hair, hairStyle, hat, hatColor, scarf, bag, beard, apron, glasses, mask, cloak, robe, scale, girth, boots, weapon
function makePerson(o = {}) {
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const sk = cm(o.skin || 0xf1c9a5), coat = cm(o.coat || 0x3b7ea1), shirt = cm(o.shirt || o.coat || 0xf6eedb), pa = cm(o.pants || 0x3a3f58), hr = cm(o.hair || 0x5a3a22), boot = cm(o.boots || 0x4a3020), gr = o.girth || 1;
  const legs = [-1, 1].map(s => { const leg = new T.Group(); leg.position.set(s * .19 * gr, .92, 0); leg.add(mesh(new T.CylinderGeometry(.14, .12, .8, 7), pa, 0, -.42, 0)); leg.add(mesh(new T.BoxGeometry(.26, .18, .38), boot, 0, -.84, .06)); body.add(leg); return leg; });
  const torso = mesh(o.robe ? new T.CylinderGeometry(.36 * gr, .62 * gr, 1.15, 9) : new T.CylinderGeometry(.36 * gr, .42 * gr, .9, 9), coat, 0, o.robe ? 1.2 : 1.35, 0); body.add(torso);
  if (!o.robe) { body.add(mesh(new T.CylinderGeometry(.43 * gr, .46 * gr, .3, 9), coat, 0, .98, 0)); body.add(mesh(new T.BoxGeometry(.2 * gr, .7, .05), shirt, 0, 1.35, .38 * gr, false)); body.put(mesh(new T.TorusGeometry(.41 * gr, .05, 4, 14), cm(0x4a3020, 1), 0, 1.02, 0, false)).rotation.x = Math.PI / 2; }
  if (o.apron) body.add(mesh(new T.BoxGeometry(.6 * gr, .95, .05), cm(o.apron), 0, 1.2, .42 * gr, false));
  if (o.cloak) { const c = mesh(new T.ConeGeometry(.7 * gr, 1.6, 8, 1, true), cm(o.cloak), 0, 1.15, -.05); c.material.side = T.DoubleSide; body.add(c); }
  const arms = [-1, 1].map(s => { const a = new T.Group(); a.position.set(s * .5 * gr, 1.7, 0); a.add(mesh(new T.CylinderGeometry(.11, .1, .7, 6), coat, 0, -.35, 0)); a.add(mesh(new T.SphereGeometry(.11, 6, 5), sk, 0, -.74, 0)); body.add(a); return a; });
  const head = new T.Group(); head.position.y = 2.15; body.add(head);
  head.add(mesh(new T.SphereGeometry(.36, 14, 11), sk, 0, 0, 0));
  head.add(mesh(new T.SphereGeometry(.06, 6, 5), cm(o.skinD || 0xe0a882), 0, -.02, .36, false));
  const eyes = []; [-1, 1].forEach(s => { const ey = new T.Group(); ey.position.set(s * .13, .05, .32); head.add(ey); eyes.push(ey); ey.add(mesh(new T.SphereGeometry(.055, 6, 5), cm(0x1d2430), 0, 0, 0, false)); ey.add(mesh(new T.SphereGeometry(.018, 4, 3), cm(0xffffff), .02, .02, .05, false)); head.put(mesh(new T.BoxGeometry(.12, .03, .03), hr, s * .13, .16, .33, false)).rotation.z = s * .15; head.add(mesh(new T.SphereGeometry(.05, 6, 4), cm(0xf2a0a0), s * .22, -.07, .28, false)); });
  head.add(mesh(new T.BoxGeometry(.1, .025, .02), cm(0x8a4a3a), 0, -.14, .34, false));
  const hs = o.hairStyle || 'short';
  if (hs !== 'bald') { const cap = mesh(new T.SphereGeometry(.39, 12, 9, 0, 6.3, 0, 1.5), hr, 0, .03, -.03); cap.rotation.x = -.25; head.add(cap); }
  if (hs === 'long') head.add(mesh(new T.BoxGeometry(.62, .6, .22), hr, 0, -.22, -.25));
  if (hs === 'bun') head.add(mesh(new T.SphereGeometry(.16, 8, 6), hr, 0, .32, -.25));
  if (hs === 'tails') [-1, 1].forEach(s => head.add(mesh(new T.SphereGeometry(.13, 7, 6), hr, s * .38, -.05, -.1)));
  if (o.beard) head.put(mesh(new T.SphereGeometry(.3, 8, 6, 0, 6.3, 1.4, 1.5), hr, 0, -.06, .07)).scale.set(1, o.beard, 1);
  if (o.glasses) [-1, 1].forEach(s => head.add(mesh(new T.TorusGeometry(.07, .015, 4, 10), cm(0x222222), s * .13, .05, .36, false)));
  const hc = cm(o.hatColor || 0x2c4a7a);
  if (o.hat === 'post') { head.add(mesh(new T.CylinderGeometry(.4, .38, .2, 14), hc, 0, .3, 0)); head.add(mesh(new T.CylinderGeometry(.41, .41, .06, 14), cm(0xd9574a), 0, .23, 0, false)); const brim = mesh(new T.CylinderGeometry(.24, .24, .04, 12, 1, false, 0, Math.PI), cm(0x1d2430), 0, .2, .3); brim.rotation.y = -Math.PI / 2; head.add(brim); head.add(mesh(new T.SphereGeometry(.06, 6, 5), M.bronze, 0, .32, .39, false)); }
  if (o.hat === 'wide') { head.add(mesh(new T.CylinderGeometry(.75, .75, .05, 16), hc, 0, .3, 0)); head.add(mesh(new T.CylinderGeometry(.3, .36, .35, 12), hc, 0, .48, 0)); }
  if (o.hat === 'beanie') { head.add(mesh(new T.SphereGeometry(.41, 10, 7, 0, 6.3, 0, 1.55), hc, 0, .05, 0)); head.add(mesh(new T.SphereGeometry(.1, 6, 5), cm(0xffffff), 0, .45, 0)); }
  if (o.hat === 'hood') { const h = mesh(new T.SphereGeometry(.46, 10, 8, 0, 6.3, 0, 2.1), hc, 0, .04, -.05); h.material = cm(o.hatColor || 0x2a2633); head.add(h); }
  if (o.hat === 'bandana') head.add(mesh(new T.SphereGeometry(.4, 10, 7, 0, 6.3, 0, 1.3), hc, 0, .04, 0));
  if (o.hat === 'tricorn') { const t = mesh(new T.ConeGeometry(.7, .4, 3), cm(o.hatColor || 0x1d1a24), 0, .38, 0); t.rotation.y = Math.PI; head.add(t); head.add(mesh(new T.SphereGeometry(.07, 5, 4), cm(0xffffff), 0, .5, .25, false)); }
  if (o.mask) { // Rookery crow-beak mask
    head.put(mesh(new T.SphereGeometry(.37, 10, 8, 0, 6.3, 0, 1.6), cm(0x2a2633), 0, .02, .02)).rotation.x = -.3;
    const beak = mesh(new T.ConeGeometry(.15, .5, 5), cm(o.mask), 0, -.05, .5); beak.rotation.x = Math.PI / 2; head.add(beak);
    [-1, 1].forEach(s => head.add(mesh(new T.SphereGeometry(.07, 6, 5), new T.MeshBasicMaterial({ color: o.eyes || 0xffd34a }), s * .14, .08, .31, false)));
    for (let k = 0; k < 3; k++) { const f = mesh(new T.ConeGeometry(.06, .45, 3), cm(0x1d1a24, 1), (k - 1) * .12, .4, -.1); f.rotation.x = -.6; head.add(f); }
  }
  if (o.scarf) { const sc = mesh(new T.TorusGeometry(.27, .09, 6, 12), cm(o.scarf), 0, 1.86, 0); sc.rotation.x = Math.PI / 2; body.add(sc); const tail = mesh(new T.BoxGeometry(.16, .5, .06), cm(o.scarf), .15, 1.6, -.3); tail.rotation.x = .3; body.add(tail); g.userData.scarfTail = tail; }
  if (o.bag) { body.add(mesh(new T.BoxGeometry(.38, .3, .18), cm(0x8a5a33, 1), -.4 * gr, 1.05, .1)); const strap = mesh(new T.BoxGeometry(.06, 1.1, .45 * gr * 2), cm(0x5e3d22, 1), 0, 1.45, 0); strap.rotation.z = .65; body.add(strap); }
  if (o.weapon) { const w = makeWeapon(o.weapon); w.position.set(0, -.72, .12); w.rotation.x = -Math.PI / 2; arms[1].add(w); g.userData.weapon = w; }
  if (o.plank) { const p = makeWeapon('plank'); p.position.set(-.1, -.55, .35); p.rotation.set(-Math.PI / 2, 0, 0); arms[0].add(p); g.userData.plank = p; }
  const parcel = new T.Group(); parcel.add(mesh(new T.BoxGeometry(.62, .5, .4), M.parcel)); [0, Math.PI / 2].forEach(r => parcel.put(mesh(new T.BoxGeometry(.64, .52, .06), M.twine, 0, 0, 0, false)).rotation.y = r); parcel.put(mesh(new T.CylinderGeometry(.09, .09, .05, 10), cm(0xd9574a), 0, .0, .22, false)).rotation.x = Math.PI / 2;
  parcel.position.set(0, 1.45, -.45); parcel.visible = false; body.add(parcel);
  Object.assign(g.userData, { legs, arms, head, body, torso, parcel, eyes });
  g.scale.setScalar(o.scale || 1);
  return g;
}
function makeDog() {
  const g = new T.Group(), fur = cm(0xd9a45a), fur2 = cm(0xffffff), dk = cm(0x3a2a20);
  const bd = mesh(new T.CapsuleGeometry(.28, .6, 4, 8), fur, 0, .5, 0); bd.rotation.x = Math.PI / 2; g.add(bd);
  const hd = new T.Group(); hd.position.set(0, .8, .45); g.add(hd); hd.add(mesh(new T.SphereGeometry(.25, 10, 8), fur)); hd.add(mesh(new T.SphereGeometry(.14, 8, 6), fur2, 0, -.06, .2)); hd.add(mesh(new T.SphereGeometry(.05, 5, 4), dk, 0, -.02, .34, false));
  [-1, 1].forEach(s => { hd.add(mesh(new T.SphereGeometry(.04, 5, 4), dk, s * .1, .06, .21, false)); const e = mesh(new T.ConeGeometry(.09, .25, 4), dk, s * .17, .2, -.02); e.rotation.z = -s * .5; hd.add(e); });
  const legs = [[-.15, .3], [.15, .3], [-.15, -.3], [.15, -.3]].map(([x, z]) => { const l = mesh(new T.CylinderGeometry(.06, .06, .4, 5), fur, x, .2, z); g.add(l); return l; });
  const tail = mesh(new T.ConeGeometry(.06, .35, 5), fur, 0, .65, -.45); tail.rotation.x = -1; g.add(tail);
  g.put(mesh(new T.TorusGeometry(.17, .03, 4, 10), cm(0xd9574a), 0, .7, .32, false)).rotation.x = 1.2;
  Object.assign(g.userData, { legs, tail, head: hd }); return g;
}
/* ---------------- Smooth character animation ----------------
   Every character keeps its own animation state (u.an). Values ease toward their targets with
   frame-rate independent damping, the stride follows distance travelled, and springs give
   flinches, landings and falls a little overshoot. */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
function spring(a, key, target, k, d, dt) { const v = key + 'V'; a[v] = (a[v] || 0) + (target - a[key]) * k * dt; a[v] *= Math.exp(-d * dt); a[key] += a[v] * dt; return a[key]; }
function anState(g) { const u = g.userData; return u.an || (u.an = { ph: Math.random() * 6, sp: 0, aw: 0, both: 0, ry: g.rotation.y, turn: 0, blink: 1 + Math.random() * 4, bl: 0, fl: 0, sq: 0, rec: 0, fall: 0, look: 0, lookT: 0, seed: Math.random() * 9 }); }
function flinch(g, amt = 1) { const a = anState(g); a.flV = (a.flV || 0) + 7 * amt; }
function landSquash(g, amt = 1) { const a = anState(g); a.sqV = (a.sqV || 0) + 6 * amt; }
function recoil(g, amt = 1) { const a = anState(g); a.rec = Math.min(1.2, a.rec + amt); }
// o: { dt, roll (0..1), reload (0..1), fall (0..1 target), look (radians toward a point), talk }
function animPerson(g, speed, t, aim, o = {}) {
  const u = g.userData, a = anState(g), dt = Math.min(o.dt || 1 / 60, .1);
  a.sp = damp(a.sp, speed, 9, dt);
  const s = a.sp, walk = clamp(s / 2.5, 0, 1), run = clamp((s - 6.5) / 3.5, 0, 1);
  // stride: about 2.3 m per full cycle when walking, 3.4 m when sprinting
  a.ph += dt * s * 6.283 / (2.3 + run * 1.1);
  const sw = Math.sin(a.ph), bob = (1 - Math.cos(a.ph * 2)) / 2;
  // turning lean
  let dr = g.rotation.y - a.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); a.ry = g.rotation.y;
  a.turn = damp(a.turn, clamp(dr / dt, -6, 6), 6, dt);
  const breathe = Math.sin(t * 2.1 + a.seed) * (1 - walk);
  // legs
  const legAmp = .55 * walk + .45 * run;
  u.legs[0].rotation.x = sw * legAmp - run * .08; u.legs[1].rotation.x = -sw * legAmp - run * .08;
  u.legs[0].rotation.z = u.legs[1].rotation.z = 0;
  // body
  const B = u.body;
  B.position.set(0, bob * (.05 * walk + .09 * run) + breathe * .012, 0);
  a.aw = damp(a.aw, aim ? 1 : 0, 16, dt); a.both = damp(a.both, aim && aim.both ? 1 : 0, 12, dt);
  // flinch spring (lean back), landing squash spring, recoil decay
  spring(a, 'fl', 0, 160, 9, dt); spring(a, 'sq', 0, 220, 11, dt); a.rec = damp(a.rec, 0, 14, dt);
  B.rotation.set((o.lean || 0) + .05 * walk + .14 * run - a.fl * .35 - a.rec * .05 * a.aw, Math.sin(a.ph) * .07 * walk * (1 - a.aw), sw * .045 * walk - a.turn * .045 * walk);
  const sq = clamp(a.sq, -.35, .35); B.scale.set(1 + sq * .45, 1 - sq + breathe * .008, 1 + sq * .45);
  // arms: natural swing, blended into the aiming pose
  const pitch = aim ? (aim.pitch || 0) : 0, armSw = sw * (.6 * walk + .5 * run);
  const r1 = -armSw - run * .25, r0 = armSw - run * .25;
  const aimR = -Math.PI / 2 + pitch - a.rec * .55;
  u.arms[1].rotation.x = lerp(r1, aimR, a.aw); u.arms[1].rotation.z = lerp(-.06 - run * .12, 0, a.aw);
  u.arms[0].rotation.x = lerp(r0, lerp(-armSw * .4, aimR + .2, a.both), a.aw); u.arms[0].rotation.z = lerp(.06 + run * .12, -.5 * a.both, a.aw);
  if (o.reload > 0) { const k = Math.sin(o.reload * Math.PI); u.arms[1].rotation.x = lerp(u.arms[1].rotation.x, -.7, k); u.arms[0].rotation.x = lerp(u.arms[0].rotation.x, -1.1, k); u.arms[0].rotation.z = lerp(u.arms[0].rotation.z, -.55, k); }
  // head: looks where aimed, at a speaker, or around idly; blinks now and then
  a.lookT -= dt; if (a.lookT <= 0) { a.lookT = 2 + Math.random() * 4; a.look = (Math.random() - .5) * .9; }
  const hy = aim ? 0 : o.look !== undefined ? clamp(o.look, -1, 1) : a.look * (1 - walk * .7);
  u.head.rotation.y = damp(u.head.rotation.y, hy, 5, dt);
  u.head.rotation.x = damp(u.head.rotation.x, aim ? -pitch * .45 : (o.talk ? Math.sin(t * 9) * .05 : 0) + run * .12, 8, dt);
  u.head.rotation.z = damp(u.head.rotation.z, -a.turn * .04, 6, dt);
  a.blink -= dt; if (a.blink <= 0) { a.bl = .14; a.blink = 2 + Math.random() * 4; } a.bl = Math.max(0, a.bl - dt);
  if (u.eyes) { const e = a.bl > 0 ? .12 : 1; u.eyes[0].scale.y = u.eyes[1].scale.y = e; }
  if (u.scarfTail) u.scarfTail.rotation.x = .3 + s * .1 + Math.sin(a.ph * 2) * .15 * walk + Math.sin(t * 6 + a.seed) * .05;
  // forward roll: tuck and turn round the body's middle, not the feet
  if (o.roll > 0) {
    const p = ease(clamp(o.roll, 0, 1)), th = p * 6.283, c = 1.1, tuck = Math.sin(Math.PI * clamp(o.roll, 0, 1));
    B.rotation.set(th, 0, 0); B.position.set(0, c - c * Math.cos(th) - tuck * .55, -c * Math.sin(th));
    B.scale.setScalar(1 - tuck * .18);
    u.legs[0].rotation.x = u.legs[1].rotation.x = -1.5 * tuck; u.arms[0].rotation.x = u.arms[1].rotation.x = -1.6 * tuck;
    u.head.rotation.x = .5 * tuck;
  }
  // knocked over: falls back with a small bounce, eases up again when the target goes to 0
  const fallT = o.fall || 0;
  if (fallT > 0 || a.fall > .002) { spring(a, 'fall', fallT, 90, 7.5, dt); g.rotation.x = -1.45 * a.fall; } else if (a.fall) { a.fall = 0; g.rotation.x = 0; }
}
// head turn needed for g to look at (x, z)
function lookAngle(g, x, z) { const d = Math.atan2(x - g.position.x, z - g.position.z) - g.rotation.y; return Math.atan2(Math.sin(d), Math.cos(d)); }

/* ---------------- Named people of Thimblewick and beyond ---------------- */
const NPCS = {
  wren: { name: 'Postmaster Wren', where: { x: 0, z: 9.5 }, ry: Math.PI, look: { coat: 0x2c4a7a, hat: 'post', hatColor: 0x2c4a7a, hair: 0x9aa0a8, hairStyle: 'bun', glasses: true, scarf: 0xd9574a }, pitch: 1.05, col: '#2c4a7a' },
  gorran: { name: 'Gorran the Smith', where: { x: 15, z: 7 }, ry: Math.PI * .8, look: { coat: 0x7a5132, apron: 0x4a3020, hair: 0x2a1a12, beard: 1.4, girth: 1.3, hairStyle: 'bald', skin: 0xc98a5a, scale: 1.1 }, pitch: .7, col: '#a0522d', shop: true },
  hob: { name: 'Farmer Hob', where: { x: -31, z: 7 }, ry: -1.2, look: { coat: 0x8fb84a, hat: 'wide', hatColor: 0xe8c870, hair: 0x7a4a2a, beard: .8, pants: 0x4a6a9a }, pitch: .85, col: '#6a8f2a' },
  mira: { name: 'Mira the Herbalist', where: { x: 26, z: 35 }, ry: 2.4, look: { coat: 0x7a5aa8, robe: true, hair: 0xd9574a, hairStyle: 'long', hat: 'wide', hatColor: 0x4a3b5e }, pitch: 1.2, col: '#7a5aa8' },
  nettie: { name: 'Nettie', where: { x: -4, z: 21 }, ry: .4, look: { coat: 0xffd34a, hair: 0x3a2a20, hairStyle: 'tails', scale: .72 }, pitch: 1.5, col: '#e0b030' },
  pell: { name: 'Pell the Lamplighter', where: { x: 7, z: 15 }, ry: -2, look: { coat: 0x3a5a4a, hat: 'cap', hatColor: 0x2a3a30, hair: 0x5a3a22, scarf: 0xf2c14e }, pitch: 1, col: '#3a5a4a' },
  tamsin: { name: 'Range Master Tamsin', where: { x: 6, z: -3 }, ry: Math.PI, look: { coat: 0xd9574a, hat: 'bandana', hatColor: 0x2a2633, hair: 0x1d1a24, hairStyle: 'long', skin: 0x8a5a3a, weapon: 'rifle' }, pitch: 1.1, col: '#d9574a' },
  sefa: { name: 'Old Sefa', where: { x: -46, z: 54 }, ry: -2, look: { coat: 0xe6f0f2, robe: true, hair: 0xffffff, hairStyle: 'bun', skin: 0xb07a50, glasses: true }, pitch: .9, col: '#9aa0a8' },
  bjorna: { name: 'Bjorna of the Lodge', where: { x: 16, z: -110 }, ry: .2, look: { coat: 0xb33a3a, hat: 'beanie', hatColor: 0xffffff, hair: 0xf2d28a, hairStyle: 'tails', girth: 1.15, scarf: 0xffffff }, pitch: .95, col: '#b33a3a' },
  kip: { name: 'Kip', where: { x: 10, z: -108 }, ry: 1, look: { coat: 0x4a9fe8, hat: 'beanie', hatColor: 0xd9574a, hair: 0xf2d28a, scale: .7, scarf: 0xf2c14e }, pitch: 1.55, col: '#4a9fe8' },
  quill: { name: 'Archivist Quill', where: { x: 122, z: -3 }, ry: 0, look: { coat: 0x2f8f6a, robe: true, hair: 0x5a5a6a, glasses: true, beard: .6, hat: 'hood', hatColor: 0x2f6a4a }, pitch: .95, col: '#2f8f6a' },
  marro: { name: 'Marro the Keeper', where: { x: 46, z: 138 }, ry: -2.6, look: { coat: 0xf2c14e, hat: 'cap', hatColor: 0x2c4a7a, hair: 0xdddddd, beard: 1.2, pants: 0x2c4a7a }, pitch: .8, col: '#d9a030' },
  dory: { name: 'Dory', where: { x: 38, z: 150 }, ry: 2, look: { coat: 0x3fb0d8, hat: 'wide', hatColor: 0xe8c870, hair: 0x7a3a2a, hairStyle: 'long' }, pitch: 1.15, col: '#3fb0d8' },
  ines: { name: 'Captain Ines', where: { x: 30, z: 126 }, ry: -2.2, look: { coat: 0x2c4a7a, hat: 'tricorn', hatColor: 0x2c4a7a, hair: 0x1d1a24, hairStyle: 'bun', skin: 0xa86a40, weapon: 'pistol' }, pitch: 1, col: '#2c4a7a' },
  halvard: { name: 'Bellkeeper Halvard', where: { x: -112, z: -104 }, ry: -.8, look: { coat: 0x6b5a8a, robe: true, hair: 0xdddddd, beard: 1.6, hat: 'hood', hatColor: 0x4a3b5e }, pitch: .75, col: '#6b5a8a' }
};
const npcs = [];
function buildNPCs() {
  for (const [id, d] of Object.entries(NPCS)) {
    const g = makePerson(d.look); const h = hq(d.where.x, d.where.z); g.position.set(d.where.x, h, d.where.z); g.rotation.y = d.ry; scene.add(g);
    const tag = label(d.name.split(' ').slice(-1)[0] === 'Smith' ? 'Gorran' : d.name, '#fff2c0', .7); tag.position.y = 3.2 / (d.look.scale || 1); g.add(tag); tag.visible = false;
    const mark = new T.Mesh(new T.OctahedronGeometry(.22, 0), new T.MeshBasicMaterial({ color: 0xffd34a })); mark.position.y = 3.6 / (d.look.scale || 1); g.add(mark); mark.visible = false;
    const n = { id, ...d, g, tag, mark, home: { ...d.where }, x: d.where.x, z: d.where.z, t: Math.random() * 10, hidden: false };
    addCol(d.where.x, d.where.z, .5, 2.4); npcs.push(n);
  }
  // Biscuit the pup
  const dog = makeDog(); const p = SPOTS.pup; dog.position.set(p.x, hq(p.x, p.z), p.z); scene.add(dog);
  const dtag = label('Biscuit', '#fff2c0', .6); dtag.position.y = 1.6; dog.add(dtag); dtag.visible = false;
  world.pup = { g: dog, tag: dtag, x: p.x, z: p.z, follow: false, home: false, t: 0 };
  // townsfolk who wander the plaza and paths
  const looks = [{ coat: 0xe85d4a, hair: 0x3a2a20, hairStyle: 'long' }, { coat: 0x4a9fe8, hat: 'cap', hatColor: 0xffffff }, { coat: 0x8fd35a, hair: 0xf2d28a, hairStyle: 'bun' }, { coat: 0xf2c14e, hat: 'wide', hatColor: 0xe8c870, beard: .7 }, { coat: 0xb79cff, hair: 0x1d1a24, skin: 0x8a5a3a }, { coat: 0xff9a4a, hair: 0x7a3a2a, scale: .75, hairStyle: 'tails' }, { coat: 0x2f9e8f, hat: 'beanie', hatColor: 0xffd34a, hair: 0x5a3a22 }];
  world.folk = looks.map((lk, i) => { const g = makePerson({ ...lk, bag: i % 3 === 0 }); const a = i / looks.length * 6.28, r = 8 + (i % 3) * 5; const x = VILLAGE.x + Math.cos(a) * r, z = VILLAGE.z + Math.sin(a) * r; g.position.set(x, hq(x, z), z); scene.add(g); return { g, x, z, tx: x, tz: z, t: Math.random() * 5, wait: Math.random() * 3, scared: 0 }; });
}

/* ---------------- The Rookery: masked parcel thieves ---------------- */
const ETYPES = {
  grabber: { hp: 50, speed: 8.4, r: .55, look: { coat: 0x4a3b5e, mask: 0xf2c14e, cloak: 0x2a2633, hat: 'hood', pants: 0x2a2633, bag: true }, scale: .95, reward: 3 },
  slinger: { hp: 45, speed: 5.4, r: .55, look: { coat: 0x6b5a8a, mask: 0xffffff, hat: 'hood', hatColor: 0x3a2a4a, pants: 0x2a2633, weapon: 'sling' }, scale: 1, reward: 3 },
  brute: { hp: 160, speed: 4.2, r: .85, look: { coat: 0x3a2a4a, mask: 0xd9574a, girth: 1.45, pants: 0x1d1a24, plank: true, hairStyle: 'bald' }, scale: 1.3, reward: 6 },
  lookout: { hp: 40, speed: 5, r: .55, look: { coat: 0x2a2633, mask: 0x9aa0a8, hat: 'bandana', hatColor: 0xd9574a, weapon: 'rifle', eyes: 0xff5a4a }, scale: 1, reward: 4 }
};
const BOSSES = {
  barnaby: { name: 'Big Barnaby', type: 'brute', hp: 650, scale: 1.75, look: { coat: 0x5a2a3a, mask: 0xd9574a, girth: 1.6, pants: 0x1d1a24, plank: true, hat: 'bandana', hatColor: 0xf2c14e }, speed: 4.6 },
  ottoline: { name: 'Sly Ottoline', type: 'lookout', hp: 420, scale: 1.1, look: { coat: 0x2f6a4a, mask: 0xf2c14e, hat: 'tricorn', hatColor: 0x2f3a2a, weapon: 'rifle', eyes: 0x7aff9a, cloak: 0x1d2a20 }, speed: 7 },
  grist: { name: 'Captain Grist', type: 'slinger', hp: 720, scale: 1.4, look: { coat: 0x2c3a5a, mask: 0xffffff, hat: 'tricorn', hatColor: 0x1d1a24, weapon: 'scatter', girth: 1.3, beard: 1, hair: 0x9aa0a8 }, speed: 4.5 },
  rook: { name: 'Rook Corvin', type: 'rook', hp: 1100, scale: 1.3, look: { coat: 0x1d1a24, mask: 0xc28a3a, hat: 'tricorn', hatColor: 0x1d1a24, cloak: 0x3a1a2a, weapon: 'scatter', eyes: 0xff5a4a, scarf: 0xd9574a }, speed: 6.5 }
};
const enemies = [];
function spawnEnemy(type, x, z, opt = {}) {
  const b = opt.boss ? BOSSES[opt.boss] : null, def = ETYPES[b ? (b.type === 'rook' ? 'slinger' : b.type) : type];
  const g = makePerson(b ? b.look : def.look); const sc = b ? b.scale : def.scale; g.scale.setScalar(sc);
  const y = hq(x, z); g.position.set(x, y, z); scene.add(g);
  const hp = Math.round((b ? b.hp : def.hp) * diff().hp * (opt.hpMul || 1));
  const e = { type: b ? b.type : type, boss: opt.boss || null, name: b ? b.name : null, g, x, z, y, vy: 0, ry: 0, hp, maxHp: hp, r: def.r * sc, sc, speed: (b ? b.speed : def.speed) * (opt.speedMul || 1),
    state: opt.state || 'idle', t: 0, cool: 1 + Math.random() * 1.5, home: { x, z }, enc: opt.enc || null, camp: opt.camp ?? null, alive: true, koT: 0, aimT: 0, carry: null, flash: 0, perch: opt.perch || null, phase: 1, stun: 0, wander: { x, z, t: 0 }, reward: def.reward * (b ? 6 : 1), anim: Math.random() * 6 };
  if (e.perch) { e.y = e.perch.y; g.position.set(e.perch.x, e.perch.y, e.perch.z); e.x = e.perch.x; e.z = e.perch.z; }
  if (e.type === 'brute' || e.boss === 'barnaby') { e.shield = true; }
  const ring = new T.Mesh(new T.RingGeometry(.7, .9, 20), new T.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: .0, depthWrite: false, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; g.add(ring); e.ring = ring;
  if (e.type === 'lookout') { const laser = new T.Mesh(new T.CylinderGeometry(.02, .02, 1, 4), new T.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0, depthWrite: false })); laser.geometry.translate(0, .5, 0); laser.geometry.rotateX(Math.PI / 2); laser.frustumCulled = false; scene.add(laser); e.laser = laser; }
  enemies.push(e); return e;
}
function removeEnemy(e) { scene.remove(e.g); if (e.dz) scene.remove(e.dz); if (e.laser) scene.remove(e.laser); const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1); }

/* ---------------- Projectiles, pickups and effects ---------------- */
const shots = [], pickups = [], parts = [], rings = [], tracers = [];
const orbG = new T.IcosahedronGeometry(.22, 1), orbM = new T.MeshBasicMaterial({ color: 0xc07aff }), lobM = new T.MeshBasicMaterial({ color: 0xff8a3a });
function enemyShot(x, y, z, vx, vy, vz, dmg, kind = 'orb') { const m = new T.Mesh(orbG, kind === 'lob' ? lobM : orbM); m.position.set(x, y, z); if (kind === 'lob') m.scale.setScalar(1.8); scene.add(m); shots.push({ m, vx, vy, vz, dmg, kind, life: kind === 'lob' ? 5 : 3 }); }
const partG = new T.IcosahedronGeometry(1, 0), starG = new T.OctahedronGeometry(1, 0);
const partPool = [];
function burst(x, y, z, color, n = 8, sp = 4, life = .6, size = .15, grav = -9, shape) {
  for (let i = 0; i < n; i++) {
    if (parts.length > 360) break;
    let m = partPool.pop(); if (!m) m = new T.Mesh(partG, new T.MeshBasicMaterial({ color, transparent: true }));
    m.geometry = shape === 'star' ? starG : partG; m.material.color.setHex(color); m.material.opacity = 1; m.position.set(x, y, z); m.scale.setScalar(size); m.visible = true; scene.add(m);
    const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = sp * (.4 + Math.random() * .6), q = Math.sqrt(1 - u * u);
    parts.push({ m, vx: Math.cos(a) * q * s, vy: Math.abs(u) * s + sp * .3, vz: Math.sin(a) * q * s, life, max: life, size, grav });
  }
}
function puff(x, y, z, n = 10, color = 0xeeeeee, size = .5) { burst(x, y, z, color, n, 2.2, .9, size, 1.5); }
function shock(x, y, z, maxR, color = 0xffd34a, life = .6) { const m = new T.Mesh(new T.RingGeometry(.8, 1.1, 32), new T.MeshBasicMaterial({ color, transparent: true, side: T.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, y + .15, z); scene.add(m); rings.push({ m, t: 0, life, maxR }); }
const tracerM = new T.LineBasicMaterial({ color: 0xfff2b0, transparent: true });
function tracer(a, b, color = 0xfff2b0) { const g = new T.BufferGeometry().setFromPoints([a.clone(), b.clone()]); const l = new T.Line(g, tracerM.clone()); l.material.color.setHex(color); l.frustumCulled = false; scene.add(l); tracers.push({ l, t: .09 }); }
// muzzle flash: two additive glow sprites and a quick star, reused every shot
const flashFx = (() => { const g = new T.Group(); const mk = (c, sz) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: softDot(), color: c, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(sz); g.add(sp); return sp; };
  const outer = mk(0xff9a3a, 1.1), core = mk(0xfff6d0, .5); const star = new T.Mesh(new T.PlaneGeometry(1.4, .22), new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); g.add(star); const star2 = star.clone(); star2.rotation.z = Math.PI / 2; star.add(star2);
  g.visible = false; g.userData = { outer, core, star, t: 0 }; return g; })();
function muzzleFlash(pos, dir, kind) { const u = flashFx.userData; if (!flashFx.parent) scene.add(flashFx); flashFx.position.copy(pos).addScaledVector(dir, .15); flashFx.lookAt(pos.x + dir.x * 2, pos.y + dir.y * 2, pos.z + dir.z * 2); u.star.rotation.z = Math.random() * 3; u.t = u.max = kind === 'scatter' ? .09 : .06; u.size = kind === 'scatter' ? 1.6 : kind === 'rifle' ? 1.3 : 1; flashFx.visible = true; burst(pos.x, pos.y, pos.z, 0xbbb2a6, kind === 'scatter' ? 4 : 2, 1, .5, .12, 1.2); }
function updateFlash(dt) { const u = flashFx.userData; if (!flashFx.visible) return; u.t -= dt; if (u.t <= 0) { flashFx.visible = false; return; } const k = u.t / u.max; u.outer.scale.setScalar(u.size * (1.4 - k * .4)); u.core.scale.setScalar(u.size * .55 * k); u.star.scale.setScalar(u.size * (.6 + k * .5)); u.outer.material.opacity = k; u.core.material.opacity = k; u.star.material.opacity = k; }
// bright sparks flying off a hit, pushed along the shot
function sparks(x, y, z, d, head) {
  const n0 = parts.length; burst(x, y, z, head ? 0xffe46a : 0xfff0c0, head ? 10 : 6, 6, .28, .05, -14);
  if (d) for (let i = n0; i < parts.length; i++) { parts[i].vx += d.x * 5; parts[i].vy += d.y * 5 + 1; parts[i].vz += d.z * 5; }
  shock(x, y - .15, z, head ? 1.4 : .9, head ? 0xffd34a : 0xffffff, .22); const r = rings[rings.length - 1]; r.m.rotation.set(0, 0, 0); r.m.lookAt(camera.position);
}
// little stars circling a knocked-out thief's head
const dizzyM = new T.MeshBasicMaterial({ color: 0xffd34a });
function dizzy(e) { const g = new T.Group(); for (let i = 0; i < 3; i++) { const s = new T.Mesh(starG, dizzyM); s.scale.setScalar(.12); s.position.set(Math.cos(i * 2.09) * .45, 0, Math.sin(i * 2.09) * .45); g.add(s); } scene.add(g); e.dz = g; }
function dustRing(x, y, z, sc = 1) { shock(x, y - .1, z, 2.4 * sc, 0xd8cdb8, .55); puff(x, y + .2, z, 6, 0xd8cdb8, .45 * sc); }
function splashRing(x, z) { shock(x, -.2, z, 1.3, 0xe8f8ff, .5); }
const PICK = {
  ammo: { c: 0x8fd35a, txt: 'Ammo' }, stamp: { c: 0xffd34a, txt: 'Stamps' }, tonic: { c: 0xff8fb0, txt: 'Tonic' }, shell: { c: 0xfff2e0, txt: 'Spiral shell' }, page: { c: 0xf6eedb, txt: 'Lost page' }, kite: { c: 0xe85d4a, txt: "Nettie's kite" }, key: { c: 0xc28a3a, txt: 'Gate Key' }
};
function makePickupMesh(kind) {
  const g = new T.Group();
  if (kind === 'ammo') { g.add(mesh(new T.BoxGeometry(.6, .4, .4), cm(0x4a6a3a, 1))); g.add(mesh(new T.BoxGeometry(.62, .1, .42), cm(0xf2c14e, 1), 0, .1, 0)); }
  else if (kind === 'stamp') { const s = mesh(new T.CylinderGeometry(.28, .28, .06, 14), M.bronze); s.rotation.x = Math.PI / 2; g.add(s); }
  else if (kind === 'tonic') { g.add(mesh(new T.CylinderGeometry(.16, .2, .4, 10), new T.MeshLambertMaterial({ color: 0xff8fb0, emissive: 0x802040, emissiveIntensity: .4 }))); g.add(mesh(new T.CylinderGeometry(.07, .07, .16, 6), cm(0xb98a56), 0, .26, 0)); }
  else if (kind === 'shell') { const s = mesh(new T.ConeGeometry(.25, .5, 8), cm(0xfff2e0)); s.rotation.z = Math.PI / 2; g.add(s); g.put(mesh(new T.TorusGeometry(.18, .07, 5, 10), cm(0xf0b0a0), -.18, 0, 0)).rotation.y = Math.PI / 2; }
  else if (kind === 'page') { const p = mesh(new T.BoxGeometry(.5, .02, .65), cm(0xf6eedb, 1)); p.rotation.x = -.6; g.add(p); g.put(mesh(new T.BoxGeometry(.35, .025, .05), cm(0x3a4a5a, 1), 0, .02, 0, false)).rotation.x = -.6; }
  else if (kind === 'kite') { const k = mesh(new T.OctahedronGeometry(.6, 0), cm(0xe85d4a, 1)); k.scale.set(1, 1.3, .1); g.add(k); }
  else if (kind === 'key') { g.add(mesh(new T.TorusGeometry(.18, .05, 5, 10), M.bronze, 0, .25, 0)); g.add(mesh(new T.BoxGeometry(.08, .5, .08), M.bronze, 0, -.05, 0)); }
  const glow = new T.Mesh(new T.RingGeometry(.4, .55, 18), new T.MeshBasicMaterial({ color: PICK[kind].c, transparent: true, opacity: .6, side: T.DoubleSide, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = -.55; g.add(glow);
  return g;
}
function addPickup(kind, x, z, opt = {}) { const g = makePickupMesh(kind); const y = (opt.y ?? hq(x, z)) + .7; g.position.set(x, y, z); scene.add(g); const p = { kind, g, x, z, y, amt: opt.amt || 1, id: opt.id || null, t: Math.random() * 6, vy: opt.pop ? 4 : 0, life: opt.life || 0 }; pickups.push(p); return p; }
function removePickup(p) { scene.remove(p.g); const i = pickups.indexOf(p); if (i >= 0) pickups.splice(i, 1); }

// the parcel lying on the ground after a thief drops it
const groundParcel = (() => { const g = new T.Group(); g.add(mesh(new T.BoxGeometry(.62, .5, .4), M.parcel)); [0, Math.PI / 2].forEach(r => g.put(mesh(new T.BoxGeometry(.64, .52, .06), M.twine, 0, 0, 0, false)).rotation.y = r); const beam = new T.Mesh(new T.CylinderGeometry(.25, .6, 14, 10, 1, true), new T.MeshBasicMaterial({ color: 0xffd34a, transparent: true, opacity: .25, depthWrite: false, side: T.DoubleSide })); beam.position.y = 7; g.add(beam); g.visible = false; return g; })();

// floating damage numbers (DOM, projected each frame)
const nums = [];
function dmgNum(x, y, z, v, cls = '') { if (!S.dmgNumbers) return; const el = document.createElement('div'); el.className = 'num ' + cls; el.textContent = v; $('nums').appendChild(el); nums.push({ el, x, y, z, t: 0 }); if (nums.length > 40) { const o = nums.shift(); o.el.remove(); } }

/* ---------------- Game state ---------------- */
const SAVE_V = 2;
const NEW_STATE = () => ({
  v: SAVE_V, name: 'Juno', day: 1, time: 8 * 60, hp: 100, stamina: 100, stamps: 0, tonics: 2, cur: 'pistol',
  weapons: { pistol: true, scatter: false, rifle: false }, mag: { pistol: 12, scatter: 6, rifle: 5 }, res: { scatter: 24, rifle: 10 },
  up: { dmg: 0, mag: 0, hp: 0 }, parcel: 'none', parcelAt: null, quests: {}, track: 'main1', flags: {}, camps: {}, got: {},
  checkpoint: 'post', pos: { x: 2, z: 13, ry: Math.PI }, stats: { ko: 0, shots: 0, hits: 0, heads: 0, time: 0, deaths: 0 }, ended: false, ending: null, rank: 0, rp: 0
});
let state = NEW_STATE();
const maxHp = () => 100 + state.up.hp * 25 + rankBonus('hp');
const WEAPONS = {
  pistol: { name: "Courier's Pistol", dmg: 22, rate: .24, mag: 12, reload: 1.1, spread: .006, range: 160, pellets: 1, sound: 'pistol', kick: .025, inf: true },
  scatter: { name: 'Scatter Blaster', dmg: 9, rate: .8, mag: 6, reload: 1.8, spread: .075, range: 32, pellets: 9, sound: 'scatter', kick: .07, resMax: 48 },
  rifle: { name: 'Long Rifle', dmg: 80, rate: 1.05, mag: 5, reload: 2.1, spread: .002, range: 260, pellets: 1, sound: 'rifle', kick: .09, resMax: 25, zoom: 24 }
};
const magSize = w => Math.round(WEAPONS[w].mag * (1 + state.up.mag * .25));
const dmgMul = () => (1 + state.up.dmg * .2) * (1 + rankBonus('dmg'));

/* ---------------- Jobs (quests) ---------------- */
// Each stage has an objective line and one way to finish it: talk to someone, reach a place, win an encounter, or a custom check.
const QUESTS = {
  main1: { title: 'First Day on the Route', main: true, giver: 'wren', stages: [
    { obj: 'Talk to Postmaster Wren at the post office', talk: 'wren' },
    { obj: 'Warm up at the range behind the post office: hit 6 targets', at: () => SPOTS.range, count: () => `${Math.min(6, state.flags.rangeHits || 0)}/6`, check: () => (state.flags.rangeHits || 0) >= 6 },
    { obj: "Deliver Wren's letter to Farmer Hob", talk: 'hob' },
    { obj: "Drive the Rookery off Hob's farm", enc: 'farmRaid' },
    { obj: 'Report back to Postmaster Wren', talk: 'wren' }] },
  main2: { title: 'The Sealed Parcel', main: true, giver: 'wren', stages: [
    { obj: 'Pick up your new Scatter Blaster from Gorran at the forge', talk: 'gorran' },
    { obj: 'Collect the sealed parcel from Postmaster Wren', talk: 'wren' },
    { obj: 'Carry the parcel north along Hushpine Road', reach: () => ({ ...SPOTS.pass, r: 12 }) },
    { obj: 'Fight off the ambush and keep hold of the parcel', enc: 'passAmbush' },
    { obj: 'Big Barnaby is blocking the road. Knock him out', enc: 'barnaby' },
    { obj: 'Bring the parcel to Bjorna at the Frost Lodge', talk: 'bjorna', needParcel: true }] },
  main3: { title: 'Keys in the Green', main: true, giver: 'bjorna', stages: [
    { obj: 'Find Archivist Quill in the Verdant Sprawl ruins', reach: () => ({ x: SPOTS.ruins.x, z: SPOTS.ruins.z, r: 24 }) },
    { obj: 'Break the siege on the Archive', enc: 'archiveSiege' },
    { obj: 'Sly Ottoline wants that parcel. Stop her', enc: 'ottoline' },
    { obj: 'Talk to Archivist Quill', talk: 'quill' }] },
  main4: { title: 'Lamp on the Water', main: true, giver: 'quill', stages: [
    { obj: 'Meet Marro the Keeper by the lighthouse on Saltglass Coast', talk: 'marro' },
    { obj: 'Hold the lighthouse while the lamp warms up', enc: 'lampDefense' },
    { obj: 'Captain Grist has landed. Knock him out', enc: 'grist' },
    { obj: 'Tell Captain Ines the lamp is lit', talk: 'ines' }] },
  main5: { title: 'Signed, Sealed, Delivered', main: true, giver: 'ines', stages: [
    { obj: 'Open the Crown Road gate with the Gate Key', reach: () => ({ ...SPOTS.gate, r: 9 }) },
    { obj: 'Climb Cinder Crown to the bell tower', reach: () => ({ ...PEAK, r: 24 }) },
    { obj: 'Rook Corvin is waiting at the bell. Win the parcel back for good', enc: 'rook' },
    { obj: 'Deliver the parcel to Bellkeeper Halvard', talk: 'halvard', needParcel: true }] },
  camps: { title: 'Crows in the Hills', giver: 'tamsin', stages: [
    { obj: 'Clear the four Rookery camps and open their lockboxes', count: () => `${Object.values(state.camps).filter(c => c.opened).length}/4`, check: () => Object.values(state.camps).filter(c => c.opened).length >= 4, at: () => nearestCamp() },
    { obj: 'Tell Range Master Tamsin the camps are cleared', talk: 'tamsin' }] },
  kite: { title: 'The Kite Thief', giver: 'nettie', stages: [
    { obj: "Get Nettie's kite back from the thieves at the Fountain Ruins", check: () => state.got.kite, at: () => SPOTS.fountain },
    { obj: 'Give Nettie her kite', talk: 'nettie' }] },
  pup: { title: "Biscuit's Big Day", giver: 'kip', stages: [
    { obj: "Find Kip's pup Biscuit, last seen by the frozen woods to the west", check: () => world.pup && world.pup.follow, at: () => ({ x: world.pup.x, z: world.pup.z }) },
    { obj: 'Walk Biscuit home to Kip at the Frost Lodge', check: () => world.pup && Math.hypot(world.pup.x - NPCS.kip.where.x, world.pup.z - NPCS.kip.where.z) < 6, at: () => NPCS.kip.where },
    { obj: 'Talk to Kip', talk: 'kip' }] },
  range: { title: 'Range Record', giver: 'tamsin', stages: [
    { obj: 'Beat the range record: hit 10 targets in 25 seconds (talk to Tamsin to start)', talk: 'tamsin' }] },
  shells: { title: 'Spiral Shells', giver: 'marro', stages: [
    { obj: 'Find 5 spiral shells along Saltglass Coast', count: () => `${shellCount()}/5`, check: () => shellCount() >= 5, at: () => nextOf('shell') },
    { obj: 'Bring the shells to Marro', talk: 'marro' }] },
  pages: { title: 'Lost Pages', giver: 'quill', stages: [
    { obj: 'Find 4 lost archive pages in the Verdant Sprawl', count: () => `${pageCount()}/4`, check: () => pageCount() >= 4, at: () => nextOf('page') },
    { obj: 'Return the pages to Archivist Quill', talk: 'quill' }] }
};
const SHELLS = [{ x: 22, z: 158 }, { x: 70, z: 128 }, { x: 96, z: 150 }, { x: -18, z: 140 }, { x: 4, z: 168 }];
const PAGES = [{ x: 104, z: -30 }, { x: 150, z: -18 }, { x: 136, z: 12 }, { x: 98, z: 20 }];
const shellCount = () => SHELLS.filter((_, i) => state.got['shell' + i]).length;
const pageCount = () => PAGES.filter((_, i) => state.got['page' + i]).length;
function nextOf(kind) { const L = kind === 'shell' ? SHELLS : PAGES; let best = null, bd = 1e9; L.forEach((p, i) => { if (state.got[kind + i]) return; const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < bd) { bd = d; best = p; } }); return best; }
function nearestCamp() { let best = null, bd = 1e9; CAMPS.forEach((c, i) => { if (state.camps[i] && state.camps[i].opened) return; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; best = c; } }); return best; }
const qs = id => state.quests[id];
const at = (id, n) => { const q = qs(id); return !!q && !q.done && q.stage === n; };
const done = id => !!(qs(id) && qs(id).done);
function startQuest(id) {
  if (qs(id)) return; state.quests[id] = { stage: 0, done: false }; if (QUESTS[id].main || !state.track || done(state.track)) state.track = id;
  Audio.play('quest'); banner(QUESTS[id].main ? 'New delivery' : 'New job', QUESTS[id].title); onStage(id); updateTracker();
}
function advance(id, to) {
  const q = qs(id); if (!q || q.done) return; const was = q.stage; q.stage = to ?? q.stage + 1; const main = !!QUESTS[id].main;
  if (q.stage > was) addRP((q.stage - was) * (main ? RP.mainStage : RP.sideStage) + (q.stage >= QUESTS[id].stages.length ? (main ? RP.mainDone : RP.sideDone) : 0), q.stage >= QUESTS[id].stages.length ? 'job done' : 'job step');
  if (q.stage >= QUESTS[id].stages.length) { q.done = true; Audio.play('quest'); banner('Job done', QUESTS[id].title); if (state.track === id) state.track = pickTrack(); }
  else onStage(id);
  updateTracker(); autosave();
}
function pickTrack() { const ids = Object.keys(state.quests).filter(k => !state.quests[k].done); return ids.find(k => QUESTS[k].main) || ids[0] || null; }
function stageOf(id) { const q = qs(id); return q && !q.done ? QUESTS[id].stages[q.stage] : null; }
function objTarget(id) {
  const s = stageOf(id); if (!s) return null;
  if (s.talk) { const n = npcs.find(n => n.id === s.talk); return n ? { x: n.x, z: n.z } : null; }
  if (s.reach) return s.reach(); if (s.enc) return ENC[s.enc].center(); if (s.at) return s.at(); return null;
}
function onStage(id) {
  // stage entry side effects
  if (id === 'kite' && at('kite', 0) && !state.got.kite && !pickups.some(p => p.kind === 'kite')) spawnKite();
  if (id === 'shells' && at('shells', 0)) spawnCollectibles('shell');
  if (id === 'pages' && at('pages', 0)) spawnCollectibles('page');
}
function spawnKite() { const f = SPOTS.fountain; addPickup('kite', f.x + 3, f.z - 9); if (!state.flags.kiteGuards) { state.flags.kiteGuards = true; spawnEnemy('grabber', f.x + 6, f.z - 4, { state: 'guard' }); spawnEnemy('slinger', f.x - 5, f.z - 8, { state: 'guard' }); } }
function spawnCollectibles(kind) { const L = kind === 'shell' ? SHELLS : PAGES; L.forEach((p, i) => { if (!state.got[kind + i] && !pickups.some(q => q.id === kind + i)) addPickup(kind, p.x, p.z, { id: kind + i }); }); }
function checkQuests() {
  for (const id of Object.keys(state.quests)) {
    const s = stageOf(id); if (!s) continue;
    if (s.check && s.check()) { advance(id); return; }
    if (s.reach) { const r = s.reach(); if (Math.hypot(P.x - r.x, P.z - r.z) < r.r) { reachHooks(id); return; } }
    if (s.enc && !Enc.cur && !(Enc.cool > 0)) { const c = ENC[s.enc].center(); if (Math.hypot(P.x - c.x, P.z - c.z) < (ENC[s.enc].trigger || 30)) { startEnc(s.enc); return; } }
  }
}
function reachHooks(id) {
  if (id === 'main2') { advance('main2'); return; }
  if (id === 'main3') { if (state.parcel !== 'carried' && state.parcel !== 'none') { toast('Get the parcel back first.'); return; } advance('main3'); return; }
  if (id === 'main5' && at('main5', 0)) { if (!state.got.key) return; openGate(); advance('main5'); say('me', ["The key turns. The old gate groans open. Cinder Crown, here I come."]); return; }
  if (id === 'main5' && at('main5', 1)) { advance('main5'); return; }
}
function openGate() { if (!world.gate || world.gate.open) return; world.gate.open = true; world.gate.cols.forEach(removeCol); Audio.play('door'); world.gate.doors.visible = false; puff(SPOTS.gate.x, hq(SPOTS.gate.x, SPOTS.gate.z) + 2, SPOTS.gate.z, 18, 0xcfc2b0, .8); }

/* ---------------- Encounters ---------------- */
const ring = (c, r, n, a0 = 0) => Array.from({ length: n }, (_, i) => ({ x: c.x + Math.cos(a0 + i / n * 6.28) * r, z: c.z + Math.sin(a0 + i / n * 6.28) * r }));
const ENC = {
  farmRaid: { name: 'Farm raid', center: () => SPOTS.farm, trigger: 34, waves: [['grabber', 'grabber', 'slinger'], ['slinger', 'grabber', 'grabber']], from: () => ({ x: SPOTS.farm.x - 30, z: SPOTS.farm.z - 10 }), done: () => { advance('main1'); say('hob', ["Ha! Look at them run, feathers and all!", "You've a steady hand for a postie. Tell Wren the farm's safe, and thank you kindly."]); } },
  passAmbush: { name: 'Ambush on Hushpine Road', center: () => SPOTS.pass, trigger: 20, waves: [['grabber', 'grabber', 'slinger', 'slinger'], ['grabber', 'lookout', 'slinger', 'grabber']], from: () => ({ x: SPOTS.pass.x, z: SPOTS.pass.z - 34 }), done: () => advance('main2') },
  barnaby: { name: 'Big Barnaby', boss: 'barnaby', center: () => ({ x: 12, z: -86 }), trigger: 34, adds: [['grabber', 'slinger']], done: () => { advance('main2'); say('me', ["Big Barnaby is snoring in the snow. The road to the lodge is clear."]); } },
  archiveSiege: { name: 'Siege of the Archive', center: () => ({ x: SPOTS.ruins.x, z: SPOTS.ruins.z }), trigger: 26, waves: [['slinger', 'slinger', 'grabber', 'brute'], ['lookout', 'grabber', 'grabber', 'slinger'], ['brute', 'slinger', 'lookout', 'grabber']], from: () => ({ x: SPOTS.ruins.x + 28, z: SPOTS.ruins.z + 20 }), done: () => advance('main3') },
  ottoline: { name: 'Sly Ottoline', boss: 'ottoline', center: () => ({ x: SPOTS.ruins.x + 8, z: SPOTS.ruins.z + 10 }), trigger: 40, adds: [['grabber', 'grabber'], ['slinger', 'grabber']], done: () => { advance('main3'); say('me', ["Ottoline's down. Now, where is that archivist hiding?"]); } },
  lampDefense: { name: 'Hold the lighthouse', center: () => SPOTS.lighthouse, trigger: 18, defend: 75, waves: [['grabber', 'slinger', 'grabber'], ['brute', 'slinger'], ['grabber', 'grabber', 'lookout'], ['slinger', 'slinger', 'brute', 'grabber']], from: () => ({ x: SPOTS.lighthouse.x - 40, z: SPOTS.lighthouse.z - 26 }), done: () => { state.flags.lampLit = true; advance('main4'); banner('The lamp is lit', 'Saltglass Coast can see the Rookery ship'); } },
  grist: { name: 'Captain Grist', boss: 'grist', center: () => ({ x: SPOTS.lighthouse.x - 8, z: SPOTS.lighthouse.z - 6 }), trigger: 30, adds: [['grabber', 'slinger', 'grabber']], done: () => { advance('main4'); say('marro', ["You did it, courier! Grist's sitting in the sand counting stars.", "Captain Ines is just up the beach. She'll want to hear this from you."]); } },
  rook: { name: 'Rook Corvin', boss: 'rook', center: () => ({ x: PEAK.x + 6, z: PEAK.z + 8 }), trigger: 30, adds: [['grabber', 'slinger', 'lookout'], ['brute', 'grabber', 'slinger']], done: () => advance('main5') }
};
CAMPS.forEach((c, i) => { ENC['camp' + i] = { name: c.name, camp: i, center: () => c, trigger: 30, waves: [i === 0 ? ['grabber', 'slinger', 'slinger', 'grabber'] : ['grabber', 'slinger', 'brute', 'slinger', 'grabber']], perch: true, done: () => { state.camps[i] = { ...(state.camps[i] || {}), cleared: true }; toast(`${c.name} is cleared. Open the lockbox.`); } }; });
const Enc = { cur: null, wave: 0, t: 0, defend: 0, cool: 0, bossE: null };
function startEnc(id) {
  const d = ENC[id]; Enc.cur = id; Enc.wave = 0; Enc.t = 0; Enc.defend = d.defend || 0; Enc.bossE = null; Enc.spawnT = 0;
  Audio.combatTarget = 1; if (d.boss) { const c = d.center(); Enc.bossE = spawnEnemy(null, c.x, c.z, { boss: d.boss, enc: id, state: 'chase' }); Audio.play('boss'); banner(BOSSES[d.boss].name, bossLine(d.boss)); $('boss').classList.remove('hide'); $('bossn').textContent = BOSSES[d.boss].name; }
  else { if (d.camp === undefined) banner(d.name, d.defend ? 'Keep them away from the lighthouse' : 'Protect the parcel'); spawnWave(); }
}
function bossLine(b) { return { barnaby: '"That parcel looks heavy. Let Barnaby carry it."', ottoline: '"Finders keepers, little postie."', grist: '"Nobody lights a lamp on my coast."', rook: '"Every bell in the land will ring for the Rookery."' }[b]; }
function spawnWave(list) {
  const d = ENC[Enc.cur], L = list || d.waves[Enc.wave], c = d.center(), from = d.from ? d.from() : null;
  L.forEach((type, k) => {
    let x, z;
    if (from) { x = from.x + (Math.random() - .5) * 16; z = from.z + (Math.random() - .5) * 16; }
    else { const a = Math.random() * 6.28, r = 12 + Math.random() * 8; x = c.x + Math.cos(a) * r; z = c.z + Math.sin(a) * r; }
    if (d.camp !== undefined && type === 'lookout') return;
    for (let t = 0; t < 8 && hq(x, z) < 1.2; t++) { x = lerp(x, c.x, .3); z = lerp(z, c.z, .3); }
    spawnEnemy(type, x, z, { enc: Enc.cur, state: 'chase' });
  });
  if (d.perch && CAMPS[d.camp].perch) spawnEnemy('lookout', 0, 0, { enc: Enc.cur, perch: CAMPS[d.camp].perch, state: 'chase' });
}
function updateEnc(dt) {
  if (Enc.cool > 0) Enc.cool -= dt;
  if (!Enc.cur) return; const d = ENC[Enc.cur]; Enc.t += dt;
  const alive = enemies.filter(e => e.enc === Enc.cur && e.alive);
  if (d.boss) {
    const b = Enc.bossE; $('bossf').style.width = (b ? Math.max(0, b.hp / b.maxHp) * 100 : 0) + '%';
    if (b && b.alive && d.adds) { Enc.spawnT += dt; const k = b.hp / b.maxHp < .5 ? 1 : 0; if (Enc.spawnT > 16 && alive.length < 4) { Enc.spawnT = 0; spawnWave(d.adds[k] || d.adds[0]); } }
    if (b && !b.alive) { enemies.filter(e => e.enc === Enc.cur && e.alive && e !== b).forEach(e => knockOut(e, true)); endEnc(true); }
    return;
  }
  if (d.defend) {
    Enc.defend -= dt; Enc.spawnT += dt;
    if (Enc.defend <= 0) { alive.forEach(e => knockOut(e, true)); endEnc(true); return; }
    if ((alive.length === 0 || Enc.spawnT > 18) && alive.length < 6) { Enc.spawnT = 0; Enc.wave = (Enc.wave + 1) % d.waves.length; spawnWave(); }
    return;
  }
  if (alive.length === 0) { Enc.wave++; if (Enc.wave >= d.waves.length) endEnc(true); else { toast('More of them are coming!'); spawnWave(); } }
}
function endEnc(won) {
  const id = Enc.cur; Enc.cur = null; Enc.bossE = null; $('boss').classList.add('hide'); Audio.combatTarget = 0;
  if (won) { Audio.play('quest'); ENC[id].done(); } else { enemies.filter(e => e.enc === id).forEach(removeEnemy); Enc.cool = 4; }
}

/* ---------------- Dialogue ---------------- */
// A line is a string said by the speaker, { me: '...' } said by the player, { who: 'id', t: '...' } said by someone else,
// { choices: [{ t, go }] } a choice, or { act: fn } a step that runs when reached.
const visit = id => { state.flags['met_' + id] = (state.flags['met_' + id] || 0) + 1; return state.flags['met_' + id]; };
const DLG = {
  wren(n) {
    if (at('main1', 0)) return ["Juno! There you are, and on time too. Mostly.", { me: "Morning, Postmaster. Uniform's pressed, boots are laced, satchel's empty and hungry." }, "Good, because Thimblewick needs a courier who can hold their own on the road. The Rookery's been snatching parcels right off the roads.", "Masked folk with crow beaks. Quick fingers. They've hit three carts this month alone.", "Before I send you anywhere, Tamsin wants to see you at the range behind this office. Six targets. Show her you can hit what you aim at.", { act: () => advance('main1') }, { me: "Six targets. Easy." }, "That's what the last courier said. He's a baker now."];
    if (at('main1', 1)) return ["The range is right behind the post office. Tamsin's waiting.", "Left click to shoot, right click to steady your aim. Hit six targets."];
    if (at('main1', 2)) return ["Farmer Hob is waiting on that letter. West along the path, past the windmill."];
    if (at('main1', 3)) return ["Hob's farm is under attack? Then go, quickly!"];
    if (at('main1', 4)) return ["You chased off a whole Rookery raid on your first day? Juno, that's the best news this office has had in weeks.", { act: () => { state.stamps += 20; toast('+20 stamps'); advance('main1'); startQuest('main2'); } }, "Here are twenty stamps for your trouble. Spend them at Gorran's forge, he sells better gear than he lets on.", "And I've a real job for you now. The most important parcel I've ever handled.", "But first, pop over to Gorran. He's finished something for you."];
    if (at('main2', 0)) return ["Gorran's forge is just east of the plaza. Follow the smoke."];
    if (at('main2', 1)) return ["Oh, that blaster suits you. Now listen closely.", "This parcel came sealed with wax from the Season Bell tower on Cinder Crown. Inside is the Heartchime, the little tuning bell that keeps the big bell singing true.", "When the big bell rings, the seasons turn gently. Without it they get stuck, all frost or all fog. Bellkeeper Halvard needs it back before the solstice.", "The Rookery knows about it. Rook Corvin, their boss, thinks whoever holds the Heartchime can make every bell in the land ring for him.", { me: "So, no pressure." }, { act: () => { state.parcel = 'carried'; toast('You strapped the sealed parcel to your back'); advance('main2'); } }, "None at all. Strap it to your back and keep it there. If a grabber snatches it, knock them down and pick it back up.", "Take it north up Hushpine Road to Bjorna at the Frost Lodge. She knows the way up the mountain.", "And Juno? Sign for it when it arrives. Signed, sealed, delivered. That's the courier's oath."];
    if (done('main1') && !done('main5')) return [["Keep that parcel close, Juno.", "Every bell needs a courier.", "The office is proud of you, you know. Don't tell anyone I said so."][visit('wren') % 3]];
    if (done('main5')) return ["The Season Bell rang so clear we heard it all the way down here. You did it, Juno.", "The office is yours whenever you want a quiet day. Though I suspect you won't."];
    return ["Welcome to the Thimblewick post office."];
  },
  tamsin(n) {
    if (at('main1', 1)) return ["So you're the new courier. Let's see your hands.", "Six targets down the range. Left click to shoot, hold right click to aim tighter. Press R to reload.", { me: "And if I miss?" }, "Then the targets win and I laugh. Go on."];
    if (done('main1') && !qs('camps')) return ["Six for six. Not bad, courier.", "Now for a real job. The Rookery runs four camps out in the hills: Thornhedge in the meadows, Frostbite up north, Mossjaw in the ruins and Driftwood on the coast.", "Each one keeps a lockbox full of stolen post. Clear them out and crack the boxes open. The stamps inside are yours.", { act: () => startQuest('camps') }, "Watch for lookouts on the towers. When you see a red line on you, get behind something or roll."];
    if (at('camps', 1)) return ["All four camps? The roads haven't been this quiet in years.", { act: () => { state.stamps += 60; state.res.rifle = Math.min(WEAPONS.rifle.resMax, state.res.rifle + 10); toast('+60 stamps and rifle rounds'); advance('camps'); } }, "Sixty stamps from the town fund, and some rifle rounds. You've earned both."];
    if (done('main1') && !qs('range')) return ["Want to try for the range record? Ten targets in twenty five seconds. Nobody's done it since I set it.", { choices: [{ t: 'Start the time trial', go: () => { startQuest('range'); startTrial(); } }, { t: 'Maybe later', go: () => { } }] }];
    if (at('range', 0)) return [state.flags.trialBest ? `Your best is ${state.flags.trialBest} targets. Again?` : 'Ready for the record run?', { choices: [{ t: 'Start the time trial', go: () => startTrial() }, { t: 'Not now', go: () => { } }] }];
    return [["Keep your elbows soft and your eyes open.", "Lookouts take a breath before they fire. That's your moment.", "Headshots do double. Rifle headshots do more than that."][visit('tamsin') % 3]];
  },
  hob(n) {
    if (at('main1', 2)) return ["Is that the post? Oh, thank goodness, I've been waiting on this seed order for weeks.", { me: "One letter for Farmer Hob, signed, sealed..." }, "...and here come the crows! Look, over by the fence! They're after my grain sacks!", { act: () => advance('main1') }, "Courier, can you drive them off? I'll hide behind the barn. Very bravely."];
    if (at('main1', 3)) return ["They're still here! Go get 'em!"];
    return [["Seed's in the ground thanks to you. Pumpkins this autumn, if the seasons ever turn.", "My barn cat's been watching the crow folk. She doesn't like them either.", "If you see Wren, tell her the letter arrived. Eventually."][visit('hob') % 3]];
  },
  gorran(n) {
    if (at('main2', 0)) return ["Courier. Wren said you'd come.", "Here. A Scatter Blaster. Nine pellets a shot, kicks like a mule. Close range only.", { act: () => { state.weapons.scatter = true; state.res.scatter = 24; Audio.play('pickup'); toast('Got the Scatter Blaster. Press 2 to use it.'); advance('main2'); } }, "Press 2 to swap to it. Bring me stamps and I'll make all your gear hit harder.", { me: "Thank you, Gorran. It's beautiful." }, "It's a blaster. But... thank you. Now go."];
    return [{ act: () => openShop() }];
  },
  mira(n) {
    if (!state.flags.miraGift) return ["Oh! A courier. You look like someone who gets into scrapes.", "Take this tonic. Mint, honey and a pinch of sunlight. Press H when you're hurting.", { act: () => { state.flags.miraGift = true; state.tonics = Math.min(5, state.tonics + 1); toast('+1 tonic'); Audio.play('pickup'); } }, "Gorran sells them too, but mine taste better. Don't tell him."];
    return [["The meadow flowers are confused. They keep opening and closing like they can't decide what season it is.", "Rest when you can. You heal slowly if you stay out of trouble for a few seconds.", "If the bell rings again, I'll finally get my autumn mushrooms."][visit('mira') % 3]];
  },
  nettie(n) {
    if (!qs('kite')) return ["Hey! Hey, courier! A crow-masked thief took my kite! The red one with the yellow tail!", "They ran off toward the old Fountain Ruins, south west. Can you get it back? Please?", { act: () => startQuest('kite') }, { me: "I deliver things. Kites count." }];
    if (at('kite', 0)) return ["The Fountain Ruins are south west, where the old stone pillars are."];
    if (at('kite', 1)) return ["MY KITE! You got it!", { act: () => { state.stamps += 15; state.got.kiteGiven = true; toast('+15 stamps'); advance('kite'); } }, "Here, it's all my savings. Fifteen stamps. Okay, it's all my savings this week."];
    return [["When I grow up I'm going to be a courier too. Or a kite.", "Did you know crows can remember faces? The masked ones can't, they're just people.", "Wind's good today!"][visit('nettie') % 3]];
  },
  pell(n) { return [["Evening comes quicker every day this winter. Or summer. Whatever this is.", "I light the plaza lamps at dusk. Good place to rest if the night gets loud.", "The Rookery used to just be bored teenagers with bird masks. Then Rook Corvin showed up with big ideas.", "Thimblewick has had a post office for two hundred years. Never closed a single day."][visit('pell') % 4]]; },
  sefa(n) {
    const lore = [["Sit, sit. Want to hear about the Season Bell?", "Long ago the seasons came and went whenever they pleased. Farmers wept, travellers froze, and nobody knew when to plant.", "So the old folk built a bell on Cinder Crown, tuned to the turning of the year. Ring it true, and the seasons follow one another like good neighbours."], ["The Heartchime is a small bell inside the big one. It keeps the note honest.", "Bellkeepers send it down the mountain to be cleaned once a lifetime. This time, it came to our post office."], ["That fountain used to sing, you know. Water and bells, both. Now just frogs."]];
    return lore[visit('sefa') % 3];
  },
  bjorna(n) {
    if (at('main2', 5)) return ["A courier! Up here, in this snow? With a Rookery mob behind you, I'd bet.", { me: "And Big Barnaby, but he's taking a nap. This is the Heartchime parcel for Bellkeeper Halvard." }, "Halvard's parcel. Oh my. Come in, warm your hands. You'll need them.", "Bad news, though. The Crown Road gate is locked, and the only key is with Archivist Quill in the Verdant Sprawl, east past the old ruins.", { act: () => { advance('main2'); startQuest('main3'); state.checkpoint = 'lodge'; } }, "Keep the parcel with you. I've a lodge full of guests and none of them are guards.", "And if you see my nephew Kip, tell him to stop throwing snowballs at the snowmen."];
    if (done('main2') && !done('main3')) return ["The Verdant Sprawl is east, past the pine woods and down into the green. Follow the moss."];
    return [["Hot cocoa's on. You look like you could use three.", "The lake's frozen solid. Good for skating, bad for fishing.", "Snow's been falling for forty days straight. The bell's quiet up there, I can feel it."][visit('bjorna') % 3]];
  },
  kip(n) {
    if (!qs('pup')) return ["Have you seen Biscuit? He's my puppy. He's brown and white and he chased a snow rabbit into the woods west of here.", "There's crow people out there. I'm not allowed to go. Can you find him?", { act: () => startQuest('pup') }, { me: "I'll bring him home. Couriers always deliver." }];
    if (at('pup', 2)) return ["BISCUIT! You found him! Who's a good boy? You are!", { act: () => { state.stamps += 20; state.tonics = Math.min(5, state.tonics + 1); toast('+20 stamps, +1 tonic'); world.pup.home = true; world.pup.follow = false; advance('pup'); } }, "Aunt Bjorna said to give you this if you found him. Twenty stamps and a tonic. Thank you, courier!"];
    if (qs('pup') && !done('pup')) return ["He went west, toward the frozen woods. Please hurry!"];
    return [["Biscuit says thank you. He says it by licking.", "I'm building a snow fort. You can't come in. Unless you're a courier."][visit('kip') % 2]];
  },
  quill(n) {
    if (at('main3', 3)) return ["Is it over? Are they gone? Oh, thank the stacks. I've been hiding up there with a candle and a very angry owl.", { me: "Bjorna says you have the key to the Crown Road gate." }, "The Gate Key. Yes. And you'll need more than a blaster to reach the top, so take this too. An old Long Rifle. I used it to read signs from far away. Badly.", { act: () => { state.got.key = true; state.weapons.rifle = true; state.res.rifle = 15; Audio.play('pickup'); toast('Got the Gate Key and the Long Rifle. Press 3 to use it.'); advance('main3'); startQuest('main4'); state.checkpoint = 'ruins'; } }, "But listen. The Rookery's ship, the Grey Gull, hides off Saltglass Coast. If Rook loses the fight on the mountain, he'll run to it with your parcel.", "Marro's lighthouse has been dark since autumn. Light it, and Captain Ines and the harbour watch can pin that ship in the bay.", "South east, down to the coast. And if you find any of my lost pages out there, I'd be grateful."];
    if (done('main3') && !qs('pages')) return ["My pages! The Rookery scattered four of them around the ruins when they broke in. Would you find them?", { act: () => startQuest('pages') }];
    if (at('pages', 1)) return ["All four! The history of the Bellkeepers, saved.", { act: () => { state.stamps += 40; toast('+40 stamps'); advance('pages'); } }, "Forty stamps, and my undying respect. Mostly the stamps."];
    if (at('main3', 0) || at('main3', 1) || at('main3', 2)) return ["Help! They're everywhere!"];
    return [["Did you know the Sprawl was a city once? Then the gardeners stopped gardening.", "The Sleeping Tender out there was the last stone gardener. It's been napping for three hundred years.", "Mind the moss. It's slippery, and judgmental."][visit('quill') % 3]];
  },
  marro(n) {
    if (at('main4', 0)) return ["A courier? Out here? Let me guess, you want the lamp lit.", { me: "Archivist Quill says it'll help Captain Ines trap the Rookery ship." }, "Aye, it would. But the moment that lamp glows, every crow on this coast will come running to put it out.", "The wick takes a good while to catch. You'll need to hold them off until it does. Can you do that?", { choices: [{ t: "I'm ready. Light it.", go: () => { advance('main4'); } }, { t: 'Give me a minute to prepare', go: () => { } }] }];
    if (at('main4', 1)) return ["The lamp's waiting. Stand near the lighthouse when you're ready and I'll start the wick."];
    if (done('main4') && !qs('shells')) return ["You know what I miss? Spiral shells. My wife used to collect them. There are five out on this beach, I'd wager.", { act: () => startQuest('shells') }, "Find them and I'll make it worth your while."];
    if (at('shells', 1)) return ["Five spiral shells. She'd have loved these.", { act: () => { state.stamps += 40; toast('+40 stamps'); advance('shells'); } }, "Here. Forty stamps. And come visit when the lamp's lit. It's a fine view."];
    return [["The sea's been grey for months. Grey water, grey sky, grey crows.", "That lamp's been lit every night for a hundred years, until the Rookery came.", "Dory down on the dock catches the biggest fish on this coast. Ask her about the one that got away."][visit('marro') % 3]];
  },
  dory(n) { return [["Biggest fish I ever caught was this long. No, longer. It took my net and my hat.", "The Rookery ship drops anchor out past the rocks. I see their lanterns some nights.", "Fishing's terrible with the seasons stuck. Fish don't know whether to be summer fish or winter fish."][visit('dory') % 3]]; },
  ines(n) {
    if (at('main4', 3)) return ["Courier! We saw the lamp from the cliffs. That's the Grey Gull, plain as day.", { act: () => { advance('main4'); startQuest('main5'); state.checkpoint = 'lighthouse'; world.ship.visible = true; } }, "My watch boats are already rowing out. Rook won't sail anywhere tonight.", "But my scouts say Rook himself has gone up Cinder Crown. He means to grab the bell while you carry the Heartchime right to him.", { me: "Then I'd better get there first." }, "Take the Crown Road, north west past the Frost Lodge. Your key opens the gate. Good luck, courier."];
    if (done('main5') && state.ending === 'justice' && !state.flags.inesThanks) return ["Rook Corvin is in my brig and very sulky about it. The Rookery is finished.", { act: () => { state.flags.inesThanks = true; state.stamps += 50; toast('+50 stamps'); } }, "The town fund owes you a reward. Fifty stamps. Don't spend them all at Gorran's."];
    return [["The harbour watch is three boats and a very loud bell. We do our best.", "Saltglass Coast was the busiest harbour in the land, once.", "If you see a crow mask on the water, tell me."][visit('ines') % 3]];
  },
  halvard(n) {
    if (at('main5', 3)) return ["A courier. All the way up here, through all of that. And is that... my seal?", { me: "One sealed parcel for Bellkeeper Halvard. Signed, sealed, delivered." }, "The Heartchime. Oh, it's perfect. Not a scratch.", "Now. What shall we do about Rook? He's sitting over there in the snow, without his mask, looking rather small.", { who: 'rook', t: "I only wanted to hear the land listen to me. Just once." }, "The choice is yours, courier. You carried the parcel. You decide.", { choices: [{ t: 'Let Rook go, if he leaves the Rookery behind', go: () => finishGame('mercy') }, { t: 'Hand Rook over to Captain Ines', go: () => finishGame('justice') }] }];
    if (done('main5')) return [["The bell sounds right again. Listen. You can hear the snow starting to melt.", "Come back whenever you like. I'll put the kettle on."][visit('halvard') % 2]];
    return ["Courier? You shouldn't be here yet."];
  }
};
function finishGame(kind) {
  state.ending = kind; advance('main5'); state.ended = true; state.checkpoint = 'post';
  Audio.play('bell'); setTimeout(() => Audio.play('bell'), 1400); setTimeout(() => Audio.play('bell'), 2800);
  if (world.bell) world.bellSwing = 6;
  if (kind === 'justice') { const r = world.rookNpc; if (r) { scene.remove(r.g); } }
  setTimeout(() => showEnding(kind), 3200);
}

/* ---------------- Range targets & time trial ---------------- */
const Trial = { on: false, t: 0, hits: 0 };
function startTrial() { Trial.on = true; Trial.t = 25; Trial.hits = 0; world.rangeTargets.forEach(t => { t.up = false; t.t = 0; }); popTarget(); banner('Range record', 'Hit 10 targets in 25 seconds'); Audio.play('target'); }
function popTarget() { const down = world.rangeTargets.filter(t => !t.up); const t = down[Math.floor(Math.random() * down.length)]; if (t) { t.up = true; t.t = 0; } }
function hitTarget(t) {
  t.up = false; t.t = 0; Audio.play('target'); burst(t.x, t.y, t.z, 0xffffff, 8, 4, .4, .1);
  if (Trial.on) { Trial.hits++; if (Trial.hits >= 10) { Trial.on = false; state.flags.trialBest = 10; if (at('range', 0)) { state.stamps += 30; toast('Range record! +30 stamps'); advance('range'); } world.rangeTargets.forEach(x => x.up = true); } else popTarget(); }
  else if (at('main1', 1)) { state.flags.rangeHits = (state.flags.rangeHits || 0) + 1; updateTracker(); }
}
function updateTargets(dt) {
  for (const t of world.rangeTargets) { t.t += dt; if (!t.up && !Trial.on && t.t > 2.5) t.up = true; t.face.rotation.x = lerp(t.face.rotation.x, t.up ? Math.PI / 2 : 0, .2); }
  if (Trial.on) { Trial.t -= dt; if (Trial.t <= 0) { Trial.on = false; state.flags.trialBest = Math.max(state.flags.trialBest || 0, Trial.hits); toast(`Time! You hit ${Trial.hits} of 10. Talk to Tamsin to try again.`); Audio.play('fail'); world.rangeTargets.forEach(x => x.up = true); } }
}

/* ---------------- Gorran's shop ---------------- */
const SHOP = [
  { id: 'dmg', name: 'Sharper rounds', desc: 'All weapons hit 20% harder', cost: l => [40, 80, 140][l], lvl: () => state.up.dmg, max: 3, buy: () => state.up.dmg++ },
  { id: 'mag', name: 'Bigger magazines', desc: 'Magazines hold 25% more', cost: l => [30, 60, 110][l], lvl: () => state.up.mag, max: 3, buy: () => state.up.mag++ },
  { id: 'hp', name: 'Padded coat', desc: '+25 max health', cost: l => [50, 100, 160][l], lvl: () => state.up.hp, max: 3, buy: () => { state.up.hp++; state.hp = maxHp(); } },
  { id: 'tonic', name: 'Tonic', desc: 'Heals 50. Carry up to 5', cost: () => 15, lvl: () => 0, max: 1, ok: () => state.tonics < 5, buy: () => state.tonics++ },
  { id: 'sc', name: 'Scatter shells x12', desc: 'Ammo for the Scatter Blaster', cost: () => 10, lvl: () => 0, max: 1, ok: () => state.weapons.scatter && state.res.scatter < WEAPONS.scatter.resMax, buy: () => state.res.scatter = Math.min(WEAPONS.scatter.resMax, state.res.scatter + 12) },
  { id: 'rf', name: 'Rifle rounds x5', desc: 'Ammo for the Long Rifle', cost: () => 15, lvl: () => 0, max: 1, ok: () => state.weapons.rifle && state.res.rifle < WEAPONS.rifle.resMax, buy: () => state.res.rifle = Math.min(WEAPONS.rifle.resMax, state.res.rifle + 5) }
];
/* ---------------- Voices ----------------
   Every character has a voice. "Spoken" reads lines aloud with the browser's own speech voices,
   each character with their own voice, pitch and speed. "Babble" is a made-up, sing-song voice built
   from filtered tones, the way many cozy games do it; it plays with the typewriter text.
   Spoken falls back to babble when the browser has no speech voices. */
const VOICES = {
  me: { g: 'n', p: 1.05, r: 1.02, b: 1.15 },
  wren: { g: 'f', p: 1.0, r: .97, b: 1.05 }, gorran: { g: 'm', p: .55, r: .9, b: .62 }, hob: { g: 'm', p: .8, r: .92, b: .8 },
  mira: { g: 'f', p: 1.2, r: 1.0, b: 1.2 }, nettie: { g: 'f', p: 1.75, r: 1.15, b: 1.6 }, pell: { g: 'm', p: 1.05, r: 1.05, b: 1.0 },
  tamsin: { g: 'f', p: .95, r: 1.12, b: 1.05 }, sefa: { g: 'f', p: .85, r: .82, b: .9 }, bjorna: { g: 'f', p: .9, r: 1.0, b: .95 },
  kip: { g: 'm', p: 1.8, r: 1.15, b: 1.6 }, quill: { g: 'm', p: .9, r: .88, b: .9 }, marro: { g: 'm', p: .7, r: .86, b: .72 },
  dory: { g: 'f', p: 1.25, r: 1.1, b: 1.2 }, ines: { g: 'f', p: .9, r: 1.0, b: .98 }, halvard: { g: 'm', p: .6, r: .8, b: .65 },
  rook: { g: 'm', p: .55, r: .88, b: .58 }, barnaby: { g: 'm', p: .75, r: 1.05, b: .78 }, ottoline: { g: 'f', p: 1.1, r: 1.12, b: 1.12 },
  grist: { g: 'm', p: .5, r: .85, b: .55 },
  grabber: { g: 'm', p: 1.15, r: 1.2, b: 1.1 }, slinger: { g: 'f', p: 1.2, r: 1.15, b: 1.2 }, brute: { g: 'm', p: .45, r: .85, b: .5 }, lookout: { g: 'f', p: 1.0, r: 1.1, b: 1.0 }
};
const FEMALE_RX = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|susan|serena|kate|veena|allison|ava|joanna|salli|kimberly|ivy|emma|amy|libby|sonia|natasha|aria|jenny|michelle|catherine|hazel|heera|martha|nicky|shelley|sandy|flo|grandma|zoe/i;
const MALE_RX = /\bmale\b|\bman\b|daniel|alex\b|fred|david|mark|george|james|oliver|tom\b|aaron|arthur|gordon|lee\b|rishi|thomas|guy|ryan|eric|brian|matthew|joey|justin|reed|rocko|grandpa|ralph|albert|junior|bruce|eddy/i;
const Voice = {
  list: [], gain: null, cur: null, barkT: 0, sylN: 0,
  init() {
    if (!this.hasSpeech()) return;
    const load = () => { try { this.list = speechSynthesis.getVoices().filter(v => /^en(-|_|$)/i.test(v.lang)); } catch (e) { this.list = []; } };
    load(); try { speechSynthesis.addEventListener ? speechSynthesis.addEventListener('voiceschanged', load) : speechSynthesis.onvoiceschanged = load; } catch (e) { }
  },
  hasSpeech() { return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'; },
  mode() { return S.voice === 'off' ? 'off' : S.voice === 'spoken' && this.hasSpeech() && this.list.length ? 'spoken' : 'babble'; },
  prof(id) { const v = VOICES[id] || VOICES.grabber; if (id === 'me') return { ...v, g: S.heroVoice === 'lower' ? 'm' : 'f', p: S.heroVoice === 'lower' ? .85 : 1.12, b: S.heroVoice === 'lower' ? .85 : 1.2 }; return v; },
  pick(id, g) {
    const L = this.list; if (!L.length) return null;
    const f = L.filter(v => FEMALE_RX.test(v.name)), m = L.filter(v => MALE_RX.test(v.name) && !FEMALE_RX.test(v.name));
    const pool = g === 'f' && f.length ? f : g === 'm' && m.length ? m : L;
    let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return pool[h % pool.length];
  },
  vol() { return (S.voiceVol ?? 90) / 100 * (S.master / 100); },
  stop() { if (this.hasSpeech()) try { speechSynthesis.cancel(); } catch (e) { } this.cur = null; },
  // a whole dialogue line
  line(id, text) {
    this.stop(); this.sylN = 0; const m = this.mode(); if (m !== 'spoken' || !text) return;
    const p = this.prof(id), u = new SpeechSynthesisUtterance(text.replace(/[*_~]/g, '')), v = this.pick(id, p.g);
    if (v) u.voice = v; u.lang = v ? v.lang : 'en-GB'; u.pitch = clamp(p.p, .1, 2); u.rate = clamp(p.r * (S.textSpeed === 'fast' ? 1.15 : 1), .5, 2); u.volume = clamp(this.vol(), 0, 1);
    this.cur = u; try { speechSynthesis.speak(u); } catch (e) { }
  },
  // called by the typewriter: one babble syllable every few letters
  type(id, ch, i, len) {
    if (this.mode() !== 'babble' || !/[a-z0-9]/i.test(ch) || i % 3) return; this.syl(id, i / Math.max(1, len), ch);
  },
  syl(id, prog = .5, ch = 'a', vol = 1) {
    const A = Audio; if (!A.ctx || this.vol() <= 0) return; const c = A.ctx, p = this.prof(id), t = c.currentTime;
    // vowel formants (Hz): a e i o u
    const F = [[800, 1200], [500, 1900], [320, 2300], [500, 900], [350, 800]][(ch.charCodeAt(0) + this.sylN++) % 5];
    const base = 150 * p.b * (1 + (Math.random() - .5) * .18) * (1 - prog * .12), dur = .07 + Math.random() * .04;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * (.92 + Math.random() * .16), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16 * vol * this.vol(), t + .012); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    const out = c.createGain(); out.gain.value = 1; out.connect(A.master);
    F.forEach((f, k) => { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * (p.b > 1.3 ? 1.18 : p.b < .7 ? .88 : 1); bp.Q.value = 6 + k * 2; o.connect(bp); bp.connect(g); });
    g.connect(out); o.start(t); o.stop(t + dur + .02);
  },
  // short shouts in a fight: a babble burst plus a speech bubble over the speaker
  bark(id, text, x, y, z) {
    if (this.mode() === 'off' || dlg || this.barkT > gTnow()) return; this.barkT = gTnow() + 2.2;
    if (x !== undefined) bubble(x, y, z, text);
    if (this.mode() === 'spoken' && /^(rook|barnaby|ottoline|grist)$/.test(id)) { this.line(id, text); return; }
    const n = Math.min(6, 2 + Math.floor(text.length / 6)); for (let i = 0; i < n; i++) setTimeout(() => this.syl(id, i / n, text[i * 3] || 'a', 1.2), i * 85);
  },
  grunt(id) { if (this.mode() === 'off') return; this.syl(id, .9, 'o', .9); }
};
const gTnow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const BARKS = {
  alert: ['Over here!', 'There\'s the courier!', 'Get that parcel!', 'Hey! You!', 'Grab the box!', 'Rookery, move!'],
  hit: ['Ow!', 'Hey!', 'Oof!', 'That stings!'],
  ko: ['Ugh...', 'Not fair...', 'I\'m done!', 'Ooof.'],
  boss: { barnaby: 'You want the parcel? Come and take it!', ottoline: 'Hold still, little courier.', grist: 'Nobody crosses my coast!', rook: 'The Rookery takes what it wants!' }
};
// speech bubbles that float over a character for a moment (DOM, placed each frame with the damage numbers)
const bubbles = [];
function bubble(x, y, z, text) { const el = document.createElement('div'); el.className = 'bubble'; el.textContent = text; ($('nums') || document.body).appendChild(el); bubbles.push({ el, x, y, z, t: 0 }); if (bubbles.length > 6) bubbles.shift().el.remove(); }
function updateBubbles(dt, W, H, proj) {
  for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.t += dt; const p = proj(b.x, b.y, b.z); if (b.t > 2 || p.z > 1) { b.el.remove(); bubbles.splice(i, 1); continue; }
    const k = b.t < .15 ? b.t / .15 : b.t > 1.7 ? (2 - b.t) / .3 : 1; b.el.style.opacity = k; b.el.style.transform = `translate(${(p.x * .5 + .5) * W}px,${(-p.y * .5 + .5) * H}px) translate(-50%,-100%) scale(${.7 + .3 * Math.min(1, k * 1.2)})`; }
}
/* ---------------- Courier ranks ----------------
   Route points come from job steps, finished jobs, camps, bosses and knocked-out thieves.
   Each new rank brings a promotion screen, stamps, a lasting perk and something new to wear. */
const RANKS = [
  { name: 'Trainee Courier', rp: 0, col: '#9aa0a8' },
  { name: 'Courier', rp: 60, col: '#c28a3a', stamps: 20, tonics: 1, perk: { hp: 10 }, perkTxt: '+10 max health', wear: 'A brass star pin for your coat', wren: 'Well done! You are a proper courier now. Wear the pin with pride.' },
  { name: 'Senior Courier', rp: 160, col: '#3b7ea1', stamps: 30, tonics: 1, perk: { reload: .1 }, perkTxt: 'Reload 10% faster', wear: 'A blue ribbon under the pin', wren: 'Senior Courier! Thimblewick talks about you at supper.' },
  { name: 'Route Rider', rp: 320, col: '#2f8f6a', stamps: 40, perk: { stam: .2 }, perkTxt: 'Running uses 20% less stamina', wear: 'A gold band on your cap', wren: 'Route Rider. There is no road on this island you cannot run.' },
  { name: 'Express Courier', rp: 520, col: '#d9574a', stamps: 50, tonics: 2, perk: { hp: 15 }, perkTxt: '+15 max health', wear: 'Gold shoulder knots', wren: 'Express Courier! Faster than the gulls. Mind the cliffs.' },
  { name: 'Master Courier', rp: 780, col: '#7a5aa8', stamps: 75, perk: { dmg: .1 }, perkTxt: 'All weapons hit 10% harder', wear: 'A silver sash', wren: 'Master Courier. I have only met one other. She taught me.' },
  { name: 'Courier of the Season', rp: 1100, col: '#f2c14e', stamps: 100, tonics: 3, perk: { hp: 25, reload: .1 }, perkTxt: '+25 max health and reload 10% faster', wear: 'The golden Season medal', wren: 'Courier of the Season. The whole island owes you its letters.' }
];
const RP = { mainStage: 25, sideStage: 15, mainDone: 60, sideDone: 40, camp: 50, boss: 80, ko: 3, brute: 6, find: 5 };
function rankBonus(k) { let v = 0; for (let i = 1; i <= (state.rank || 0) && i < RANKS.length; i++) v += (RANKS[i].perk || {})[k] || 0; return v; }
const promoQueue = []; let promoWait = 0;
function addRP(n, why) {
  if (!n) return; state.rp = (state.rp || 0) + n; state.rank = state.rank || 0;
  rpPop(n, why);
  while (state.rank < RANKS.length - 1 && state.rp >= RANKS[state.rank + 1].rp) { state.rank++; giveRank(state.rank); promoQueue.push(state.rank); promoWait = 1.2; }
  updateRankHud();
}
function giveRank(i) { const R = RANKS[i]; state.stamps += R.stamps || 0; state.tonics += R.tonics || 0; state.hp = maxHp(); dressHero(); }
// rank for saves made before ranks existed: counted from progress, no screens or rewards
function retroRP() {
  let rp = 0; for (const [id, q] of Object.entries(state.quests)) { const m = QUESTS[id] && QUESTS[id].main; rp += (q.done ? QUESTS[id].stages.length : q.stage) * (m ? RP.mainStage : RP.sideStage) + (q.done ? (m ? RP.mainDone : RP.sideDone) : 0); }
  rp += Object.values(state.camps).filter(c => c.opened).length * RP.camp + (state.stats.ko || 0) * RP.ko;
  state.rp = rp; state.rank = 0; while (state.rank < RANKS.length - 1 && rp >= RANKS[state.rank + 1].rp) state.rank++;
}
function rankProgress() { const r = state.rank || 0, a = RANKS[r].rp, b = RANKS[r + 1] ? RANKS[r + 1].rp : a; return b > a ? clamp((state.rp - a) / (b - a), 0, 1) : 1; }
function badgeSVG(i, size = 64) {
  const R = RANKS[i], stars = Array.from({ length: i }, (_, k) => { const a = (k - (i - 1) / 2) * .42 - Math.PI / 2, x = 32 + Math.cos(a) * 21, y = 36 + Math.sin(a) * 21; return `<path d="M${x} ${y - 4.2}l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z" fill="#fff6d0"/>`; }).join('');
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><path d="M20 44 14 62l8-4 5 6 4-18M44 44l6 18-8-4-5 6-4-18" fill="${R.col}" stroke="#1d2430" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="34" r="22" fill="${R.col}" stroke="#1d2430" stroke-width="2.5"/><circle cx="32" cy="34" r="16" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2" stroke-dasharray="3 3"/><path d="M23 30h18v12H23z" fill="#f6eedb" stroke="#1d2430" stroke-width="2"/><path d="m23 30 9 7 9-7" fill="none" stroke="#1d2430" stroke-width="2"/>${stars}</svg>`;
}
function updateRankHud() {
  if (!$('rname')) return; const r = state.rank || 0; $('rname').textContent = RANKS[r].name; $('rbadge').innerHTML = badgeSVG(r, 22);
  $('rpbar').style.width = (rankProgress() * 100) + '%'; $('rpbar').style.background = RANKS[r].col;
}
function rpPop(n, why) { const w = $('who'); if (!w) return; const el = document.createElement('div'); el.className = 'rpgain'; el.textContent = `+${n} route points${why ? ' · ' + why : ''}`; w.appendChild(el); setTimeout(() => el.remove(), 1700); }
function checkPromo(dt, calm) {
  if (!promoQueue.length || !calm || dlg || overlay || P.dead > 0 || !inGame || !$('promo').classList.contains('hide')) return;
  promoWait -= dt; if (promoWait > 0) return; showPromo(promoQueue.shift());
}
function showPromo(i) {
  const R = RANKS[i]; paused = true; fireHeld = aimHeld = false; if (document.pointerLockElement) document.exitPointerLock();
  $('pbadge').innerHTML = badgeSVG(i, 150); $('pname2').textContent = R.name; $('pname2').style.color = R.col;
  $('prew').innerHTML = [R.stamps && `+${R.stamps} stamps`, R.tonics && `+${R.tonics} tonic${R.tonics > 1 ? 's' : ''}`, R.perkTxt, R.wear].filter(Boolean).map((t, k) => `<li style="animation-delay:${.9 + k * .15}s">${esc(t)}</li>`).join('');
  const cf = $('confetti'); cf.innerHTML = ''; for (let k = 0; k < 60; k++) { const s = document.createElement('i'); s.style.left = (Math.random() * 100) + '%'; s.style.background = ['#ffcf4a', '#ff8a5c', '#8fe07a', '#9fe8ff', '#ffffff', R.col][k % 6]; s.style.animationDelay = (Math.random() * .8) + 's'; s.style.animationDuration = (2.2 + Math.random() * 1.6) + 's'; s.style.setProperty('--dx', ((Math.random() - .5) * 200) + 'px'); s.style.setProperty('--r', (Math.random() * 720) + 'deg'); cf.appendChild(s); }
  show('promo'); $('promo').classList.remove('go'); void $('promo').offsetWidth; $('promo').classList.add('go');
  Audio.play('promo'); burst(P.x, P.y + 2, P.z, 0xffd34a, 24, 6, 1.4, .14, -5, 'star'); shock(P.x, P.y, P.z, 4, 0xffd34a, .9);
  setTimeout(() => { if (!$('promo').classList.contains('hide')) Voice.line('wren', R.wren); }, 900);
  $('pgo').onclick = closePromo;
}
function closePromo() { Audio.play('ui'); Voice.stop(); hide('promo'); paused = !!(dlg || overlay); toast(`Wren: “${RANKS[state.rank].wren}”`); updateHud(); autosave(); }
// rank gear on the hero
function dressHero() {
  if (!hero) return; const u = hero.userData, r = state.rank || 0;
  if (u.rankGear) u.rankGear.forEach(m => m.parent && m.parent.remove(m)); u.rankGear = [];
  const gold = cm(0xf2c14e, 1), add = (parent, m) => { parent.add(m); u.rankGear.push(m); return m; };
  if (r >= 1) add(u.body, mesh(new T.OctahedronGeometry(.09, 0), gold, .2, 1.62, .4, false));
  if (r >= 2) add(u.body, mesh(new T.BoxGeometry(.08, .16, .03), cm(0x3b7ea1, 1), .2, 1.47, .41, false));
  if (r >= 3) { const b = add(u.head, mesh(new T.TorusGeometry(.395, .03, 5, 18), gold, 0, .37, 0, false)); b.rotation.x = Math.PI / 2; }
  if (r >= 4) [-1, 1].forEach(s => add(u.body, mesh(new T.SphereGeometry(.13, 8, 6), gold, s * .48, 1.95, 0, false)).scale.set(1.3, .55, 1.1));
  if (r >= 5) { const sash = add(u.body, mesh(new T.BoxGeometry(.12, 1.05, .9), cm(0xd8dde4, 1), 0, 1.42, 0, false)); sash.rotation.z = -.62; }
  if (r >= 6) { add(u.body, mesh(new T.CylinderGeometry(.13, .13, .04, 14), gold, -.18, 1.58, .43, false)).rotation.x = Math.PI / 2; add(u.body, mesh(new T.BoxGeometry(.06, .22, .02), cm(0xd9574a, 1), -.18, 1.75, .42, false)); }
}
function rankJournalHtml() {
  const r = state.rank || 0, nx = RANKS[r + 1];
  return `<div class="rankbox"><div class="rb">${badgeSVG(r, 64)}</div><div><div class="f" style="font-size:20px;color:${RANKS[r].col}">${esc(RANKS[r].name)}</div><div class="bar" style="width:220px"><i style="width:${rankProgress() * 100}%;background:${RANKS[r].col}"></i></div>
    <div style="font-size:13px;color:var(--muted)">${state.rp || 0} route points${nx ? ` · ${nx.rp - (state.rp || 0)} more to ${esc(nx.name)}` : ' · the highest rank'}</div></div></div>
    <div class="ranks">${RANKS.map((R, k) => `<span class="${k <= r ? 'got' : ''}" title="${esc(R.perkTxt || 'Where every courier starts')}">${badgeSVG(k, 26)}<b>${esc(R.name)}</b><small>${k ? esc(R.perkTxt) : 'Start'}</small></span>`).join('')}</div>`;
}

/* ---------------- UI basics ---------------- */
let inGame = false, paused = false, overlay = null, dlg = null, touchOn = false;
const show = id => $(id).classList.remove('hide'), hide = id => $(id).classList.add('hide');
function toast(t) { const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; $('toasts').appendChild(el); setTimeout(() => el.remove(), 4200); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); }
let bannerT = 0;
function banner(t, sub = '') { const b = $('banner'); b.innerHTML = `${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}`; b.classList.add('on'); bannerT = 3.2; }
const fmtClock = m => { const h = Math.floor(m / 60) % 24, mm = Math.floor(m % 60); return `${h}:${String(mm).padStart(2, '0')}`; };
const fmtPlay = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${m} min` : `${m} min`; };

/* ---------------- Dialogue ---------------- */
const SPEAKER = id => id === 'me' ? { name: state.name, col: '#e0a030', pitch: 1.25 } : id === 'rook' ? { name: 'Rook Corvin', col: '#3a1a2a', pitch: .8 } : NPCS[id] ? { name: NPCS[id].name, col: NPCS[id].col, pitch: NPCS[id].pitch } : { name: id, col: '#555', pitch: 1 };
function talkTo(id) { const f = DLG[id]; if (!f) return; const n = npcs.find(n => n.id === id); if (n) faceEachOther(n); say(id, f(n)); }
function say(who, lines, onEnd) { if (!lines || !lines.length) return; dlg = { who, lines, i: -1, onEnd, typing: 0, full: '' }; paused = true; nextLine(); }
function nextLine() {
  if (!dlg) return;
  if (dlg.typing) { dlg.typing = 0; $('dt').textContent = dlg.full; showChoices(); return; }
  const L = dlg.lines; dlg.i++;
  while (dlg.i < L.length && L[dlg.i] && L[dlg.i].act) { const a = L[dlg.i].act; dlg.i++; a(); if (!dlg) return; }
  if (dlg.i >= L.length) return endDialog();
  const ln = L[dlg.i], who = typeof ln === 'string' ? dlg.who : ln.me ? 'me' : ln.who || dlg.who, text = (typeof ln === 'string' ? ln : ln.me || ln.t || '').replace(/\bJuno\b/g, state.name || 'Juno');
  dlg.speaker = who; const sp = SPEAKER(who); show('dlg'); $('dn').textContent = sp.name; $('dport').style.background = sp.col; $('dport').textContent = sp.name[0];
  $('dc').innerHTML = ''; $('dx').classList.remove('hide');
  if (ln.choices) { $('dt').textContent = ''; dlg.full = ''; showChoices(); return; }
  dlg.full = text; Voice.line(who, text); if (Voice.mode() === 'off') Audio.play('talk', { pitch: sp.pitch });
  if (S.textSpeed === 'instant') { $('dt').textContent = text; dlg.typing = 0; if (Voice.mode() === 'babble') for (let k = 0; k < 4; k++) setTimeout(() => Voice.syl(who, k / 4, text[k * 4] || 'a'), k * 90); }
  else { dlg.typing = 1; dlg.ch = 0; dlg.shown = 0; $('dt').textContent = ''; }
}
function showChoices() {
  const ln = dlg && dlg.lines[dlg.i]; if (!ln || !ln.choices) return; $('dx').classList.add('hide');
  $('dc').innerHTML = ln.choices.map((c, k) => `<button data-c="${k}">${k + 1}. ${esc(c.t)}</button>`).join('');
  $('dc').querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); choose(+b.dataset.c); });
}
function choose(k) { const ln = dlg && dlg.lines[dlg.i]; if (!ln || !ln.choices || !ln.choices[k]) return; Audio.play('ui'); const go = ln.choices[k].go; endDialog(true); go(); }
function endDialog(quiet) { const cb = dlg && dlg.onEnd; dlg = null; Voice.stop(); hide('dlg'); if (!overlay) paused = false; cb && cb(); if (!quiet) autosave(true); }
function typeDialog(dt) {
  if (!dlg || !dlg.typing) return; const cps = S.textSpeed === 'fast' ? 90 : 45; dlg.ch += dt * cps;
  const n = Math.min(dlg.full.length, Math.floor(dlg.ch)); for (let k = dlg.shown || 0; k < n; k++) Voice.type(dlg.speaker, dlg.full[k], k, dlg.full.length); dlg.shown = n; $('dt').textContent = dlg.full.slice(0, n); if (n >= dlg.full.length) { dlg.typing = 0; showChoices(); }
}
$('dlg').addEventListener('click', () => { Audio.init(); if (dlg && !(dlg.lines[dlg.i] || {}).choices) nextLine(); });

/* ---------------- HUD ---------------- */
function updateTracker() {
  const id = state.track, s = id && stageOf(id);
  if (!s) { $('tq').textContent = done('main5') ? 'The bell rings true' : 'No job tracked'; $('to').textContent = done('main5') ? 'Explore, clear camps and help folk' : 'Open the journal (J) to pick a job'; $('td').textContent = ''; return; }
  $('tq').textContent = (QUESTS[id].main ? '★ ' : '') + QUESTS[id].title;
  let o = s.obj; if (s.count) o += ` (${s.count()})`;
  if (Enc.cur && s.enc === Enc.cur && ENC[Enc.cur].defend) o += ` · ${Math.max(0, Math.ceil(Enc.defend))} s`;
  if (Trial.on) o = `Range record: ${Trial.hits}/10 · ${Math.ceil(Trial.t)} s`;
  $('to').textContent = o;
}
function updateHud() {
  const mh = maxHp(); $('hp').style.width = (state.hp / mh * 100) + '%'; $('hp').style.background = state.hp / mh < .3 ? '#ff6a5a' : ''; $('stam').style.width = state.stamina + '%';
  $('tonics').textContent = `${state.tonics} tonic${state.tonics === 1 ? '' : 's'}`; $('stamps').textContent = `${state.stamps} stamps`;
  const w = WEAPONS[state.cur]; $('wname').textContent = w.name;
  $('ammo').innerHTML = `${state.mag[state.cur]}<small> / ${w.inf ? '∞' : state.res[state.cur]}</small>`;
  $('rl').style.width = (P.reload > 0 ? (1 - P.reload / (P.reloadMax || w.reload)) * 100 : 0) + '%'; updateRankHud();
  $('wslots').querySelectorAll('span').forEach(s => { s.classList.toggle('on', s.dataset.w === state.cur); s.style.opacity = state.weapons[s.dataset.w] ? 1 : .3; });
  const pc = $('parcel');
  if (state.parcel === 'carried') { pc.className = 'panel'; pc.textContent = 'Sealed parcel: safe on your back'; }
  else if (state.parcel === 'stolen') { pc.className = 'panel alert'; pc.textContent = 'A thief has the parcel! Knock them out'; }
  else if (state.parcel === 'dropped') { pc.className = 'panel alert'; pc.textContent = 'The parcel is on the ground. Grab it!'; }
  else pc.className = 'panel hide';
  $('reg').textContent = REGION_NAMES[regionAt(P.x, P.z)]; $('clock').textContent = `Day ${state.day} · ${fmtClock(state.time)}`;
  const it = !overlay && !dlg && nearestInteract(); if (it) { $('prompt').innerHTML = `<b>${esc(keyLabel(S.binds.interact))}</b> ${esc(it.text)}`; show('prompt'); } else hide('prompt');
  const t = state.track && objTarget(state.track); $('td').textContent = t ? `${Math.round(Math.hypot(t.x - P.x, t.z - P.z))} m away` : '';
  updateTracker(); drawMinimap();
}

/* ---------------- Map ---------------- */
const mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = 256;
const w2m = (v, sz) => (v + SIZE / 2) / SIZE * sz;
function drawMapImage() {
  const x = mapImg.getContext('2d'); if (!x) return; const img = x.createImageData(256, 256), c = new T.Color();
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const wx = i / 256 * SIZE - SIZE / 2, wz = j / 256 * SIZE - SIZE / 2, h = hq(wx, wz), k = (j * 256 + i) * 4;
    if (h < .5) { const d = clamp(-h / 6, 0, 1); img.data[k] = 70 - d * 30; img.data[k + 1] = 175 - d * 40; img.data[k + 2] = 215 - d * 20; }
    else { terrainColor(wx, wz, h, .95, c); const sh = 1 + (hq(wx - 1.5, wz - 1.5) - h) * .06; img.data[k] = clamp(c.r * 255 * sh, 0, 255); img.data[k + 1] = clamp(c.g * 255 * sh, 0, 255); img.data[k + 2] = clamp(c.b * 255 * sh, 0, 255); }
    img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
function drawMarkers(x, sz, ox = 0, oy = 0, mini) {
  const dot = (wx, wz, col, r = 3.5, ring) => { x.beginPath(); x.arc(ox + w2m(wx, sz), oy + w2m(wz, sz), r, 0, 7); if (ring) { x.strokeStyle = col; x.lineWidth = 2.5; x.stroke(); } else { x.fillStyle = col; x.fill(); } };
  for (const n of npcs) if (!n.hidden) dot(n.x, n.z, n.mark.visible ? '#ffd34a' : '#ffffff', mini ? 3 : 4);
  CAMPS.forEach((c, i) => { const s = state.camps[i]; dot(c.x, c.z, s && s.opened ? '#8fd35a' : '#2a2633', mini ? 4 : 6); });
  for (const e of enemies) if (e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 60) dot(e.x, e.z, e.carry ? '#ffd34a' : '#ff4a3a', e.boss ? 5 : 3);
  for (const p of pickups) if (['shell', 'page', 'kite', 'key'].includes(p.kind)) dot(p.x, p.z, '#b79cff', 3);
  if (state.parcel === 'dropped' && state.parcelAt) dot(state.parcelAt.x, state.parcelAt.z, '#ffd34a', 6, true);
  const t = state.track && objTarget(state.track); if (t) dot(t.x, t.z, '#ffcf4a', mini ? 7 : 10, true);
  return t;
}
function drawMinimap() {
  if (!S.minimap) return; const c = $('mmc'), x = c.getContext('2d'); if (!x) return;
  const W = c.width, sz = 256 * 3.4, px = w2m(P.x, sz), pz = w2m(P.z, sz);
  x.save(); x.clearRect(0, 0, W, W); x.beginPath(); x.arc(W / 2, W / 2, W / 2, 0, 7); x.clip(); x.fillStyle = '#46afd7'; x.fillRect(0, 0, W, W);
  x.drawImage(mapImg, W / 2 - px, W / 2 - pz, sz, sz);
  let t = state.parcel === 'stolen' ? enemies.find(e => e.carry === 'parcel') : null; t = t || drawMarkers(x, sz, W / 2 - px, W / 2 - pz, 1);
  if (t) { const dx = w2m(t.x, sz) - px, dz = w2m(t.z, sz) - pz; if (Math.hypot(dx, dz) > W / 2 - 8) { const a = Math.atan2(dz, dx); x.fillStyle = '#ffcf4a'; x.beginPath(); x.arc(W / 2 + Math.cos(a) * (W / 2 - 10), W / 2 + Math.sin(a) * (W / 2 - 10), 5, 0, 7); x.fill(); } }
  x.translate(W / 2, W / 2); x.rotate(-P.yaw + Math.PI); x.fillStyle = '#ff5a5a'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 7); x.lineTo(-6, 7); x.closePath(); x.fill(); x.stroke();
  x.restore();
}

/* ---------------- Overlays ---------------- */
function openOverlay(name, html) { overlay = name; $('win').innerHTML = html; show('ovl'); paused = true; if (document.pointerLockElement) document.exitPointerLock(); Audio.play('ui'); }
function closeOverlay() { overlay = null; hide('ovl'); if (inGame) { paused = !!dlg; } else showTitle(); }
$('ovl').addEventListener('click', e => { if (e.target.id === 'ovl') closeOverlay(); });
function bindActions(map) { $('win').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { Audio.play('ui'); map[b.dataset.a] && map[b.dataset.a](b); }); }
const backTo = () => { overlay = null; hide('ovl'); inGame ? openPause() : showTitle(); };
function openPause() {
  openOverlay('pause', `<h2>Paused</h2><div class="col" style="max-width:320px">
    <button class="pri" data-a="resume">Resume</button><button data-a="bag">Satchel</button><button data-a="journal">Journal</button><button data-a="map">Map</button>
    <button data-a="save">Save game</button><button data-a="load">Load game</button><button data-a="settings">Settings</button><button data-a="how">How to play</button><button data-a="title">Quit to title</button></div>`);
  bindActions({ resume: closeOverlay, bag: openBag, journal: openJournal, map: openMap, save: () => openSaves('save'), load: () => openSaves('load'), settings: () => openSettings('game'), how: openHow, title: () => { autosave(); inGame = false; overlay = null; hide('ovl'); hide('hud'); hide('touch'); clearCombat(); showTitle(); } });
}
function tabs(active) { return `<div class="tabs">${[['bag', 'Satchel'], ['journal', 'Journal'], ['map', 'Map']].map(([k, n]) => `<button data-a="t_${k}" class="${k === active ? 'on' : ''}">${n}</button>`).join('')}<button data-a="close" style="margin-left:auto">Close</button></div>`; }
const tabActions = () => ({ t_bag: openBag, t_journal: openJournal, t_map: openMap, close: closeOverlay });
function openBag() {
  const slot = (ic, col, name, q) => `<div class="slot"><div class="ic" style="color:${col}">${ic}</div><div>${esc(name)}</div><div class="q">${esc(q)}</div></div>`;
  const items = [];
  Object.keys(WEAPONS).forEach(w => { if (state.weapons[w]) items.push(slot(w === 'pistol' ? '⁍' : w === 'scatter' ? '✶' : '➹', '#ffcf4a', WEAPONS[w].name, `${state.mag[w]} loaded${WEAPONS[w].inf ? '' : ` · ${state.res[w]} spare`}`)); });
  items.push(slot('✚', '#ff8fb0', 'Tonics', `× ${state.tonics} of 5`));
  if (state.parcel !== 'none' && !done('main5')) items.push(slot('✉', '#d9a45a', 'Sealed parcel', state.parcel === 'carried' ? 'On your back' : 'Stolen!'));
  if (state.got.key) items.push(slot('⚿', '#c28a3a', 'Gate Key', 'Opens the Crown Road'));
  if (shellCount()) items.push(slot('@', '#fff2e0', 'Spiral shells', `× ${shellCount()}`));
  if (pageCount()) items.push(slot('▤', '#f6eedb', 'Archive pages', `× ${pageCount()}`));
  const ups = `<p style="color:var(--muted)">Upgrades: sharper rounds ${state.up.dmg}/3 · bigger magazines ${state.up.mag}/3 · padded coat ${state.up.hp}/3</p>`;
  openOverlay('bag', `${tabs('bag')}<h2>Satchel</h2><p style="color:var(--muted);margin-top:-6px">${state.stamps} stamps · ${state.stats.ko} Rookery knocked out · accuracy ${state.stats.shots ? Math.round(state.stats.hits / state.stats.shots * 100) : 0}%</p><div class="grid">${items.join('')}</div>${ups}`);
  bindActions(tabActions());
}
function openJournal() {
  const ids = Object.keys(state.quests), act = ids.filter(i => !state.quests[i].done), fin = ids.filter(i => state.quests[i].done);
  const row = id => { const q = state.quests[id], s = stageOf(id); return `<div class="qrow ${state.track === id ? 'tr' : ''} ${q.done ? 'done' : ''}" data-a="q_${id}"><div class="qt">${QUESTS[id].main ? '★ ' : ''}${esc(QUESTS[id].title)}</div><div class="qs">${q.done ? 'Done' : esc(s.obj + (s.count ? ` (${s.count()})` : ''))}</div></div>`; };
  openOverlay('journal', `${tabs('journal')}<h2>Journal</h2>${rankJournalHtml()}<p style="color:var(--muted);margin-top:-6px">Click a job to track it. Camps cleared: ${Object.values(state.camps).filter(c => c.opened).length} of 4.</p>${act.map(row).join('') || '<p>No jobs right now.</p>'}${fin.length ? '<h3 style="margin:16px 0 8px">Finished</h3>' + fin.map(row).join('') : ''}`);
  const A = tabActions(); ids.forEach(id => A['q_' + id] = () => { if (!state.quests[id].done) { state.track = id; updateTracker(); openJournal(); } }); bindActions(A);
}
function openMap() {
  openOverlay('map', `${tabs('map')}<h2>Wayfern</h2><canvas id="bigmap" width="512" height="512" style="width:min(512px,100%);aspect-ratio:1;border-radius:16px;display:block;margin:0 auto"></canvas><p style="color:var(--muted);text-align:center">Yellow: people with news · ring: your goal · dark dots: Rookery camps (green when cleared) · red arrow: you</p>`);
  bindActions(tabActions());
  const c = $('bigmap'), x = c.getContext('2d'); if (!x) return; x.drawImage(mapImg, 0, 0, 512, 512); drawMarkers(x, 512);
  x.font = '600 15px Fredoka, sans-serif'; x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = 'rgba(10,40,46,.8)'; x.fillStyle = '#fff';
  [['Thimblewick', 0, 30], ['Hushpine Hollow', 20, -92], ['The Verdant Sprawl', 125, -34], ['Saltglass Coast', 55, 120], ['Cinder Crown', -120, -78], ['Fountain Ruins', -52, 74], ...CAMPS.map(c => [c.name, c.x, c.z + 22])].forEach(([n, wx, wz]) => { x.strokeText(n, w2m(wx, 512), w2m(wz, 512)); x.fillText(n, w2m(wx, 512), w2m(wz, 512)); });
  x.save(); x.translate(w2m(P.x, 512), w2m(P.z, 512)); x.rotate(-P.yaw + Math.PI); x.fillStyle = '#ff5a5a'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -10); x.lineTo(7, 8); x.lineTo(-7, 8); x.closePath(); x.fill(); x.stroke(); x.restore();
}
function openShop() {
  const rows = SHOP.map(it => { const l = it.lvl(), maxed = it.max > 1 && l >= it.max, cost = maxed ? 0 : it.cost(l), ok = !maxed && state.stamps >= cost && (!it.ok || it.ok());
    return `<div class="sv"><div><div class="t">${esc(it.name)}${it.max > 1 ? ` · level ${l}/${it.max}` : ''}</div><div class="m">${esc(it.desc)}</div></div><button ${ok ? 'class="pri"' : 'disabled'} data-a="buy_${it.id}">${maxed ? 'Maxed' : cost + ' stamps'}</button></div>`; }).join('');
  openOverlay('shop', `<h2>Gorran's Forge</h2><p style="color:var(--muted);margin-top:-6px">"Stamps on the anvil, courier." You have ${state.stamps} stamps.</p>${rows}<div class="row" style="margin-top:14px"><button class="pri" data-a="close">Done</button></div>`);
  const A = { close: closeOverlay }; SHOP.forEach(it => A['buy_' + it.id] = () => { const l = it.lvl(); if (it.max > 1 && l >= it.max) return; const c = it.cost(l); if (state.stamps < c || (it.ok && !it.ok())) return; state.stamps -= c; it.buy(); Audio.play('coin'); autosave(true); openShop(); }); bindActions(A);
}
function openHow() {
  openOverlay('how', `<h2>How to play</h2><p>You are ${esc(state.name)}, a courier from Thimblewick. A masked gang called the Rookery wants the sealed parcel you carry. Deliver it to the bell tower on Cinder Crown and knock out anyone who tries to take it.</p>
  <ul><li><b>Move</b> with ${['forward', 'left', 'back', 'right'].map(k => keyLabel(S.binds[k])).join(' ')}, run with ${keyLabel(S.binds.sprint)}, jump with ${keyLabel(S.binds.jump)}, dodge roll with ${keyLabel(S.binds.roll)}. Rolling makes you untouchable for a moment.</li>
  <li><b>Click the game</b> to aim with the mouse. Left click shoots, hold right click to aim closely. ${keyLabel(S.binds.reload)} reloads, 1 2 3 or the mouse wheel swap weapons.</li>
  <li><b>Grabbers</b> run at you to snatch the parcel. Knock them out and pick the parcel back up. <b>Slingers</b> throw purple orbs. <b>Brutes</b> carry a plank shield: hit them from the side or wait for their charge. <b>Lookouts</b> aim a red line at you before they fire: get behind cover or roll.</li>
  <li>Headshots do double damage. ${keyLabel(S.binds.heal)} drinks a tonic. You heal slowly when out of danger.</li>
  <li>Follow the yellow ring on the minimap. ${keyLabel(S.binds.interact)} talks and interacts. ${keyLabel(S.binds.journal)} opens your journal, ${keyLabel(S.binds.map)} the map. Spend stamps at Gorran's forge.</li>
  <li>Esc pauses. ${keyLabel(S.binds.quicksave)} quick saves and ${keyLabel(S.binds.quickload)} quick loads. The game also saves by itself.</li><li>On a touch screen, use the left stick to move, drag on the right to look, and the buttons to shoot.</li></ul>
  <div class="row"><button class="pri" data-a="ok">Got it</button></div>`);
  bindActions({ ok: backTo });
}
function openCredits() {
  const snd = SOUND_CREDITS.length ? `<p>Sound files:</p><ul>${SOUND_CREDITS.map(c => `<li>${esc(c.name)} by ${esc(c.author)}, ${esc(c.licence)}, from ${esc(c.source)}</li>`).join('')}</ul>` : '<p>Sound and music: every gunshot, footstep, voice blip, ambience bed and music track is synthesised live in your browser by the game\'s own code. No outside audio files are used.</p>';
  openOverlay('cred', `<h2>Credits</h2><p>Wayfern: Courier's Run is an original game. The world, story, characters, dialogue and code were written for this project.</p><p>3D rendering: three.js (MIT licence). Fonts: Fredoka, Nunito, Chewy and Gochi Hand (SIL Open Font Licence or Apache 2.0), loaded from Google Fonts when available.</p><p>Voices: characters speak with the voices built into your browser and system, each with its own pitch and pace. If your browser has no voices, they talk in a made-up babble that the game synthesises itself. You can switch between the two, or turn voices off, in Settings, Audio.</p><p>Title screen: hand-drawn and animated live by the game's own code.</p>${snd}<div class="row"><button class="pri" data-a="ok">Close</button></div>`);
  bindActions({ ok: backTo });
}

/* ---------------- Settings ---------------- */
let rebinding = null;
function openSettings(tab = 'game') {
  const sl = (k, min, max, step = 1) => `<input type="range" id="s_${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}">`;
  const cb = k => `<input type="checkbox" id="s_${k}" ${S[k] ? 'checked' : ''}>`;
  const sel = (k, opts) => `<select id="s_${k}">${opts.map(([v, n]) => `<option value="${v}" ${String(S[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const TABS = { game: 'Game', audio: 'Audio', video: 'Graphics', controls: 'Controls' };
  let body = '';
  if (tab === 'game') body = `<div class="set"><label for="s_difficulty">Difficulty</label>${sel('difficulty', [['story', 'Story (gentle fights)'], ['normal', 'Normal'], ['hard', 'Hard']])}
    <label for="s_aimAssist">Aim assist</label>${cb('aimAssist')}<label for="s_dmgNumbers">Damage numbers</label>${cb('dmgNumbers')}<label for="s_shake">Screen shake</label>${cb('shake')}
    <label for="s_textSpeed">Dialogue text</label>${sel('textSpeed', [['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']])}
    <label for="s_dayLen">Length of a day</label>${sel('dayLen', [[8, '8 minutes'], [16, '16 minutes'], [30, '30 minutes'], [60, '60 minutes']])}
    <label for="s_minimap">Show minimap</label>${cb('minimap')}</div>`;
  if (tab === 'audio') body = `<div class="set"><label for="s_master">Master volume</label>${sl('master', 0, 100)}<label for="s_music">Music</label>${sl('music', 0, 100)}<label for="s_sfx">Sound effects</label>${sl('sfx', 0, 100)}<label for="s_ambience">Ambience</label>${sl('ambience', 0, 100)}<label for="s_voice">Character voices</label>${sel('voice', [['spoken', 'Spoken (browser voices)'], ['babble', 'Babble (sing-song)'], ['off', 'Off']])}<label for="s_voiceVol">Voice volume</label>${sl('voiceVol', 0, 100)}<label for="s_heroVoice">Your courier's voice</label>${sel('heroVoice', [['higher', 'Higher'], ['lower', 'Lower']])}<label>Hear it</label><button data-a="vtest">Play a voice sample</button></div>`;
  if (tab === 'video') body = `<div class="set"><label for="s_quality">Graphics quality</label>${sel('quality', [['low', 'Low (fast)'], ['medium', 'Medium'], ['high', 'High (dense grass, sharp shadows)']])}
    <label for="s_fov">Field of view (${S.fov}°)</label>${sl('fov', 50, 95)}<label for="s_fps">Show frame rate</label>${cb('fps')}<label>Display</label><button data-a="fs">Toggle full screen</button></div>
    <p id="qnote" style="color:var(--acc);font-size:13px" class="${S.quality === Q.name ? 'hide' : ''}">Graphics quality changes apply after you reload the page. Your progress autosaves.</p>`;
  if (tab === 'controls') body = `<div class="set"><label for="s_sens">Mouse sensitivity (${S.sens})</label>${sl('sens', 1, 10)}<label for="s_aimSens">Aiming sensitivity (${S.aimSens})</label>${sl('aimSens', 1, 10)}<label for="s_invertY">Invert vertical look</label>${cb('invertY')}</div>
    <h3 style="margin:16px 0 8px">Keys</h3><p style="color:var(--muted);font-size:13px;margin-top:0">Click a key, then press the new key. Esc cancels. Mouse: left click shoots, right click aims, wheel swaps weapons.</p>
    <div class="keys">${Object.keys(BIND_DEFAULTS).map(k => `<div><span>${esc(BIND_NAMES[k])}</span><button data-a="bind_${k}" class="${rebinding === k ? 'pri' : ''}"><kbd>${rebinding === k ? 'Press a key…' : esc(keyLabel(S.binds[k]))}</kbd></button></div>`).join('')}</div>
    <div class="row" style="margin-top:10px"><button data-a="rbind">Reset keys</button></div>`;
  openOverlay('settings', `<h2>Settings</h2><div class="tabs">${Object.entries(TABS).map(([k, n]) => `<button data-a="tab_${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div>${body}
    <div class="row" style="margin-top:16px"><button data-a="reset">Reset all to defaults</button><button class="pri" data-a="close">Done</button></div>`);
  const ch = (k, conv = v => v) => { const el = $('s_' + k); if (!el) return; el.oninput = el.onchange = () => { S[k] = el.type === 'checkbox' ? el.checked : conv(el.value); saveSettings(); applySettings(); if (['fov', 'sens', 'aimSens'].includes(k)) el.previousElementSibling.textContent = { fov: `Field of view (${S.fov}°)`, sens: `Mouse sensitivity (${S.sens})`, aimSens: `Aiming sensitivity (${S.aimSens})` }[k]; if (k === 'quality') $('qnote').classList.toggle('hide', S.quality === Q.name); }; };
  ['master', 'music', 'sfx', 'ambience', 'voiceVol', 'fov', 'sens', 'aimSens', 'dayLen'].forEach(k => ch(k, Number)); ['voice', 'heroVoice'].forEach(k => ch(k)); ['invertY', 'minimap', 'fps', 'aimAssist', 'dmgNumbers', 'shake'].forEach(k => ch(k)); ['quality', 'difficulty', 'textSpeed'].forEach(k => ch(k));
  const A = { vtest: () => { Audio.init(); const ids = ['wren', 'gorran', 'nettie', 'rook', 'me']; const id = ids[(Voice.testN = ((Voice.testN || 0) + 1) % ids.length)]; const line = id === 'me' ? 'Parcel for the lighthouse. Signed, sealed, on its way.' : id === 'rook' ? 'The Rookery takes what it wants, courier.' : id === 'nettie' ? 'Did you see my kite? It went whoosh!' : id === 'gorran' ? 'Steel and steam. What do you need?' : 'Every parcel arrives. That is the courier\'s promise.'; toast(`${SPEAKER(id).name}: “${line}”`); if (Voice.mode() === 'spoken') Voice.line(id, line); else if (Voice.mode() === 'babble') for (let k = 0; k < 8; k++) setTimeout(() => Voice.syl(id, k / 8, line[k * 3]), k * 95); else toast('Character voices are off.'); },
    close: () => { rebinding = null; backTo(); }, reset: () => { S = { ...DEFAULTS, binds: { ...BIND_DEFAULTS } }; saveSettings(); applySettings(); openSettings(tab); }, rbind: () => { S.binds = { ...BIND_DEFAULTS }; saveSettings(); openSettings('controls'); },
    fs: () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => toast('Full screen is not available here.')); } catch (e) { toast('Full screen is not available here.'); } } };
  Object.keys(TABS).forEach(k => A['tab_' + k] = () => { rebinding = null; openSettings(k); });
  Object.keys(BIND_DEFAULTS).forEach(k => A['bind_' + k] = () => { rebinding = k; openSettings('controls'); });
  bindActions(A);
}
function rebindKey(code) {
  const k = rebinding; rebinding = null; if (code === 'Escape') return openSettings('controls');
  const other = Object.keys(S.binds).find(o => o !== k && S.binds[o] === code); if (other) { S.binds[other] = S.binds[k]; toast(`${BIND_NAMES[other]} moved to ${keyLabel(S.binds[k])}`); }
  S.binds[k] = code; saveSettings(); openSettings('controls');
}
Q.name = Q.name || S.quality;
function applySettings() { Audio.apply(); camera.fov = +S.fov; camera.updateProjectionMatrix(); $('mm').classList.toggle('hide', !S.minimap); $('fps').classList.toggle('hide', !S.fps); }

/* ---------------- Saves ---------------- */
const SAVE_KEY = s => 'wayfern2.save.' + s, SLOTS = ['auto', '1', '2', '3'];
function chapter() { const m = ['main5', 'main4', 'main3', 'main2', 'main1'].find(id => qs(id)); return done('main5') ? 'Epilogue: The bell rings true' : m ? QUESTS[m].title : 'Prologue'; }
function serialize() {
  const s = JSON.parse(JSON.stringify(state)); s.v = SAVE_V; s.savedAt = Date.now(); s.chapter = chapter(); s.region = REGION_NAMES[regionAt(P.x, P.z)];
  s.pos = { x: +P.x.toFixed(2), z: +P.z.toFixed(2), ry: +P.yaw.toFixed(3) }; s.pup = world.pup ? { x: world.pup.x, z: world.pup.z, follow: world.pup.follow, home: world.pup.home } : null;
  if (s.parcel === 'stolen' || s.parcel === 'dropped') s.parcel = 'carried'; return s;
}
function writeSave(slot, data) { try { localStorage.setItem(SAVE_KEY(slot), JSON.stringify(data)); return true; } catch (e) { toast('Could not save: browser storage is unavailable.'); return false; } }
function readSave(slot) { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY(slot)) || 'null'); return d && d.v === SAVE_V ? d : null; } catch (e) { return null; } }
function saveSlot(slot) { if (!inGame) return false; const ok = writeSave(slot, serialize()); if (ok) Audio.play('coin'); Cloud.maybePush(slot); return ok; }
let lastAuto = 0;
function autosave(soft) { if (!inGame || state.dead) return; const now = performance.now(); if (soft && now - lastAuto < 12000) return; lastAuto = now; writeSave('auto', serialize()); }
function loadSlot(slot) { const d = readSave(slot); if (!d) { toast('That slot is empty.'); return false; } applySave(d); return true; }
function clearCombat() { [...enemies].forEach(removeEnemy); shots.splice(0).forEach(s => scene.remove(s.m)); Enc.cur = null; Enc.bossE = null; Enc.cool = 0; hide('boss'); Trial.on = false; Audio.combatTarget = 0; }
function resetWorld() {
  clearCombat(); [...pickups].forEach(removePickup); scene.remove(groundParcel); groundParcel.visible = false;
  if (world.gate) { if (!world.gate.open) world.gate.cols.forEach(removeCol); world.gate.open = false; world.gate.doors.visible = true; world.gate.cols = [-2, 0, 2].map(o => { const r = world.gate.doors.parent.rotation.y; return addCol(SPOTS.gate.x + Math.cos(r) * o, SPOTS.gate.z - Math.sin(r) * o, 1.2, 6); }); }
  CAMPS.forEach(c => { c.box.lid.rotation.x = 0; });
  if (world.pup) Object.assign(world.pup, { x: SPOTS.pup.x, z: SPOTS.pup.z, follow: false, home: false });
  if (world.rookNpc) { scene.remove(world.rookNpc.g); world.rookNpc = null; }
  world.bellSwing = 0; if (world.ship) world.ship.visible = true;
  P.dead = 0; P.roll = 0; P.reload = 0; P.iframe = 1.5; P.vx = P.vz = 0; Trial.on = false; Enc.cool = 0; hide('ko'); if (hero) hero.rotation.x = 0;
}
function applySave(d) {
  resetWorld(); state = Object.assign(NEW_STATE(), JSON.parse(JSON.stringify(d))); state.dead = false;
  ['weapons', 'mag', 'res', 'up', 'stats'].forEach(k => state[k] = Object.assign(NEW_STATE()[k], d[k] || {}));
  if (typeof d.rp !== 'number') retroRP(); state.rank = clamp(state.rank | 0, 0, RANKS.length - 1); promoQueue.length = 0; dressHero(); updateRankHud();
  state.hp = clamp(state.hp, 1, maxHp());
  if (done('main5') || (qs('main5') && qs('main5').stage > 0)) openGate();
  CAMPS.forEach((c, i) => { if (state.camps[i] && state.camps[i].opened) c.box.lid.rotation.x = -1.2; });
  if (d.pup && world.pup) Object.assign(world.pup, d.pup);
  if (done('main5') || at('main5', 3)) placeRook();
  for (const id of Object.keys(state.quests)) onStage(id);
  P.x = d.pos ? d.pos.x : 2; P.z = d.pos ? d.pos.z : 13; P.y = hq(P.x, P.z); P.yaw = d.pos ? d.pos.ry : Math.PI; P.vy = 0;
  $('pname').textContent = state.name; enterGame(); updateTracker();
}

/* ---------------- Cloud saves (only when served by the Wayfern server) ---------------- */
const Cloud = {
  on: false, token: null, user: null,
  async detect() { try { if (!/^https?:/.test(location.protocol)) return; const r = await fetch('/api/health'); const j = await r.json(); if (j && j.game === 'wayfern') { this.on = true; this.token = localStorage.getItem('wayfern2.token'); this.user = localStorage.getItem('wayfern2.user'); } } catch (e) { } },
  async call(path, opt = {}) { const r = await fetch('/api' + path, { ...opt, headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}) } }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; },
  render() {
    const box = $('cloudBox'); if (!box || !this.on) return;
    box.innerHTML = `<h3 style="margin:16px 0 8px">Cloud saves</h3>${this.token ? `<p style="color:var(--muted);margin:0 0 8px">Signed in as ${esc(this.user)}</p><div class="row">${SLOTS.filter(s => s !== 'auto').map(s => `<button data-c="up_${s}">Upload ${s}</button><button data-c="down_${s}">Download ${s}</button>`).join('')}<button data-c="out">Sign out</button></div>` :
      `<div class="row"><input id="cu" placeholder="Username" autocomplete="username"><input id="cp" type="password" placeholder="Password" autocomplete="current-password"><button data-c="login">Sign in</button><button data-c="reg">Create account</button></div>`}`;
    box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => this.act(b.dataset.c));
  },
  async act(a) {
    try {
      if (a === 'login' || a === 'reg') { const j = await this.call(a === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body: JSON.stringify({ username: $('cu').value, password: $('cp').value }) }); this.token = j.token; this.user = j.user.username; localStorage.setItem('wayfern2.token', j.token); localStorage.setItem('wayfern2.user', this.user); toast('Signed in'); }
      else if (a === 'out') { this.token = null; localStorage.removeItem('wayfern2.token'); }
      else { const [k, s] = a.split('_'); if (k === 'up') { const d = readSave(s); if (!d) return toast('That slot is empty.'); await this.call('/saves/' + s, { method: 'PUT', body: JSON.stringify({ data: d }) }); toast('Uploaded slot ' + s); } else { const j = await this.call('/saves/' + s); if (!j.data || j.data.v !== SAVE_V) return toast('That cloud save is from an older version.'); writeSave(s, j.data); toast('Downloaded slot ' + s); } }
    } catch (e) { toast('Cloud: ' + e.message); }
    this.render();
  },
  maybePush(slot) { if (this.on && this.token && slot !== 'auto') { const d = readSave(slot); d && this.call('/saves/' + slot, { method: 'PUT', body: JSON.stringify({ data: d }) }).catch(() => { }); } }
};
function openSaves(mode) {
  let old = false; try { old = SLOTS.some(s => localStorage.getItem('wayfern.save.' + s)); } catch (e) { }
  const rows = SLOTS.map(s => { const d = readSave(s), nm = s === 'auto' ? 'Autosave' : 'Slot ' + s;
    return `<div class="sv"><div><div class="t">${nm}${d ? ' · ' + esc(d.name) : ''}</div><div class="m">${d ? `${esc(d.chapter)}<br>${esc(d.region)} · Day ${d.day}, ${fmtClock(d.time)} · played ${fmtPlay(d.stats.time || 0)} · ${new Date(d.savedAt).toLocaleString()}` : 'Empty'}</div></div>
    <div class="row">${mode === 'save' && s !== 'auto' && inGame ? `<button class="pri" data-a="sv_${s}">Save</button>` : ''}${d ? `<button ${mode === 'load' ? 'class="pri"' : ''} data-a="ld_${s}">Load</button><button data-a="dl_${s}">Delete</button>` : ''}</div></div>`; }).join('');
  openOverlay('saves', `<h2>${mode === 'save' ? 'Save game' : 'Load game'}</h2>${rows}${old ? '<p style="color:var(--muted);font-size:13px">Saves from the first version of Wayfern are kept in your browser, but they belong to a different game and cannot be loaded here.</p>' : ''}
   <h3 style="margin:16px 0 8px">Move a save between browsers</h3><p style="color:var(--muted);font-size:14px;margin-top:0">Copy a save code here and paste it into another browser to carry on there.</p>
   <textarea id="code" placeholder="Paste a save code here"></textarea><div class="row" style="margin-top:8px">${inGame ? '<button data-a="exp">Copy current game as code</button>' : ''}<button data-a="imp">Load from code</button></div>
   <div id="cloudBox"></div><div class="row" style="margin-top:16px"><button data-a="back">Back</button></div>`);
  const A = { back: backTo,
    exp: () => { const c = btoa(unescape(encodeURIComponent(JSON.stringify(serialize())))); $('code').value = c; try { navigator.clipboard.writeText(c).then(() => toast('Save code copied'), () => toast('Select the code and copy it')); } catch (e) { toast('Select the code and copy it'); } },
    imp: () => { try { const d = JSON.parse(decodeURIComponent(escape(atob($('code').value.trim())))); if (d.v !== SAVE_V || !d.pos) throw 0; applySave(d); toast('Save code loaded'); } catch (e) { toast('That save code could not be read.'); } } };
  SLOTS.forEach(s => { A['sv_' + s] = () => { saveSlot(s); toast(`Saved to slot ${s}`); openSaves(mode); }; A['ld_' + s] = () => loadSlot(s); A['dl_' + s] = b => { if (b.dataset.sure) { try { localStorage.removeItem(SAVE_KEY(s)); } catch (e) { } openSaves(mode); } else { b.dataset.sure = 1; b.textContent = 'Sure?'; } }; });
  bindActions(A); Cloud.render();
}

/* ---------------- Title, new game, ending ---------------- */
function latestSave() { let b = null; for (const s of SLOTS) { const d = readSave(s); if (d && (!b || d.savedAt > b.savedAt)) b = d; } return b; }
function showTitle() { inGame = false; show('title'); hide('promo'); hide('hud'); hide('touch'); $('bCont').classList.toggle('hide', !latestSave()); $('bNew').classList.toggle('pri', !latestSave()); }
function enterGame() { inGame = true; paused = false; overlay = null; dlg = null; hide('dlg'); hide('title'); hide('ovl'); hide('ending'); show('hud'); if (touchOn) show('touch'); applySettings(); updateHud(); if (!touchOn) show('lockhint'); }
function newGame() {
  openOverlay('new', `<h2>A new courier</h2><p>The Season Bell on Cinder Crown has gone quiet, and the seasons are stuck. In Thimblewick's little post office, a sealed parcel is waiting for a courier brave enough to carry it. What is your courier's name?</p>
   <div class="row"><input id="nm" maxlength="14" value="Juno" aria-label="Courier name"><button class="pri" data-a="go">Start the story</button><button data-a="back">Back</button></div>`);
  bindActions({ back: () => { overlay = null; hide('ovl'); showTitle(); }, go: () => startNewGame(($('nm').value || 'Juno').trim().slice(0, 14) || 'Juno') });
  setTimeout(() => { const n = $('nm'); n && n.focus(); n && n.addEventListener('keydown', e => { if (e.code === 'Enter') $('win').querySelector('[data-a=go]').click(); }); }, 50);
}
function startNewGame(name) {
  resetWorld(); state = NEW_STATE(); state.name = name; $('pname').textContent = name;
  P.x = 2; P.z = 13; P.y = hq(2, 13); P.yaw = Math.PI; P.pitch = .1; P.vy = 0;
  state.quests.main1 = { stage: 0, done: false }; state.track = 'main1'; promoQueue.length = 0; dressHero(); updateRankHud();
  enterGame(); autosave(); banner('Thimblewick', 'Postmaster Wren is waiting at the post office');
}
function showEnding(kind) {
  const st = state.stats; $('endT').textContent = 'Signed, sealed, delivered';
  $('endB').innerHTML = `<p>${kind === 'mercy' ? `${esc(state.name)} let Rook Corvin walk away, on one condition: no more masks. He hung the crow mask on the bell tower and headed down the far side of the mountain. Some say he works at a bakery now.` : `${esc(state.name)} handed Rook Corvin to Captain Ines. The Rookery broke apart without him, and the stolen post in their lockboxes found its way home at last.`}</p>
  <p>Halvard set the Heartchime inside the Season Bell and rang it three times. Snow began to melt on Cinder Crown. In the meadows, flowers finally made up their minds. Back in Thimblewick, Postmaster Wren stamped one word on the delivery slip: <b>Delivered</b>.</p>
  <p style="color:var(--muted)">Rookery knocked out: ${st.ko} · Headshots: ${st.heads} · Accuracy: ${st.shots ? Math.round(st.hits / st.shots * 100) : 0}% · Time played: ${fmtPlay(st.time)} · Knocked down: ${st.deaths} times</p>
  <p>You can keep exploring: clear the remaining camps, finish side jobs and spend your stamps.</p>`;
  show('ending'); paused = true; if (document.pointerLockElement) document.exitPointerLock();
  $('endGo').onclick = () => { hide('ending'); paused = false; autosave(); };
}
function placeRook() {
  if (world.rookNpc || state.ending === 'justice') return;
  const g = makePerson({ coat: 0x1d1a24, hair: 0x1d1a24, cloak: 0x3a1a2a, scarf: 0xd9574a, hairStyle: 'short' });
  const x = SPOTS.tower.x + 9, z = SPOTS.tower.z + 4; g.position.set(x, hq(x, z), z); g.rotation.y = 2; scene.add(g); world.rookNpc = { g, x, z };
}
$('bCont').onclick = () => { Audio.init(); Audio.play('ui'); const d = latestSave(); d && applySave(d); };
$('bNew').onclick = () => { Audio.init(); newGame(); };
$('bLoad').onclick = () => { Audio.init(); hide('title'); openSaves('load'); };
$('bSet').onclick = () => { Audio.init(); hide('title'); openSettings('game'); };
$('bHow').onclick = () => { Audio.init(); hide('title'); openHow(); };
$('bCred').onclick = () => { Audio.init(); hide('title'); openCredits(); };

/* ---------------- Title screen: a hand-drawn island, above and below the water ----------------
   Everything here is drawn on a 2D canvas each frame. Outlines "boil" (they are re-jittered 8 times a
   second, like hand-drawn animation), the water and kelp sway, fish and bubbles drift, and the whole
   scene leans gently with the mouse. The 3D world is not rendered while the title is showing. */
const TitleArt = (() => {
  const cv = $('tcv'), cx = cv.getContext('2d'), INK = '#1f3a44';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, t = 0, fdt = 0, bf = 0, on = false, mx = 0, my = 0, tx = 0, ty = 0;
  const R = x => { x = Math.sin(x) * 43758.5453; return x - Math.floor(x); };
  const J = (i, a) => calm ? 0 : (R(i * 3.17 + bf * .71) - .5) * a;
  addEventListener('mousemove', e => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; });
  const clouds = [[.08, .12, 1.1, .5], [.36, .07, .8, .35], [.6, .2, 1.3, .6], [.86, .1, .9, .45], [1.1, .16, .7, .4]];
  const fish = Array.from({ length: 9 }, (_, i) => ({ x: R(i + 1), y: .62 + R(i + 9) * .26, sp: .025 + R(i + 3) * .03, d: R(i + 5) > .5 ? 1 : -1, s: .7 + R(i + 7) * .6, c: ['#ff9f43', '#ffd25e', '#ff7a6b', '#7fd8ff'][i % 4] }));
  const bubbles = Array.from({ length: 28 }, (_, i) => ({ x: R(i + 30), y: R(i + 60), r: 2 + R(i + 90) * 5, sp: .03 + R(i + 120) * .05 }));
  const kelp = [.04, .09, .3, .34, .47, .7, .74, .93, .97];

  function size() {
    const d = Math.min(1.5, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    if (w !== W || h !== H || d !== dpr) { W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  }
  // a closed shape through points, smooth or with straight edges, with a jittered ink outline
  function shape(pts, ox, oy, s, fill, lw = 3, seed = 0, smooth = true, stroke = INK) {
    const P = pts.map((p, i) => [ox + p[0] * s + J(seed + i, 1.8), oy + p[1] * s + J(seed + i + 50, 1.8)]), n = P.length;
    cx.beginPath();
    if (smooth) {
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let m = mid(P[n - 1], P[0]); cx.moveTo(m[0], m[1]);
      for (let i = 0; i < n; i++) { m = mid(P[i], P[(i + 1) % n]); cx.quadraticCurveTo(P[i][0], P[i][1], m[0], m[1]); }
    } else { cx.moveTo(P[0][0], P[0][1]); for (let i = 1; i < n; i++) cx.lineTo(P[i][0], P[i][1]); }
    cx.closePath(); if (fill) { cx.fillStyle = fill; cx.fill(); } if (lw) { cx.lineWidth = lw; cx.strokeStyle = stroke; cx.lineJoin = 'round'; cx.stroke(); }
  }
  function circle(x, y, r, fill, lw = 3, seed = 0) { cx.beginPath(); cx.arc(x + J(seed, 1.2), y + J(seed + 1, 1.2), Math.max(.5, r + J(seed + 2, 1)), 0, 7); if (fill) { cx.fillStyle = fill; cx.fill(); } if (lw) { cx.lineWidth = lw; cx.strokeStyle = INK; cx.stroke(); } }
  function line(pts, w, col, outline = true) {
    cx.lineCap = cx.lineJoin = 'round';
    const go = () => { cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) cx.lineTo(pts[i][0], pts[i][1]); };
    if (outline) { go(); cx.lineWidth = w + 5; cx.strokeStyle = INK; cx.stroke(); }
    go(); cx.lineWidth = w; cx.strokeStyle = col; cx.stroke();
  }
  const wl = (x) => H * .5 + Math.sin(x * .011 + t * 1.3) * 5 + Math.sin(x * .029 - t * 2) * 2.5; // the waterline

  function cloud(x, y, k, seed) {
    const B = [[0, 0, 26], [28, -10, 32], [60, -2, 26], [84, 6, 18], [-22, 8, 17], [30, 12, 24]];
    for (const b of B) circle(x + b[0] * k, y + b[1] * k, b[2] * k + 3, INK, 0, seed + b[0]);
    for (const b of B) circle(x + b[0] * k, y + b[1] * k, b[2] * k, '#ffffff', 0, seed + b[0]);
    cx.fillStyle = 'rgba(190,225,240,.7)'; for (const b of B.slice(3)) { cx.beginPath(); cx.arc(x + b[0] * k, y + (b[1] + 6) * k, b[2] * k * .7, 0, 3.15); cx.fill(); }
  }
  function sky(ox, oy) {
    const g = cx.createLinearGradient(0, 0, 0, H * .55); g.addColorStop(0, '#5ec8f0'); g.addColorStop(.7, '#b8ecf6'); g.addColorStop(1, '#e9fbff');
    cx.fillStyle = g; cx.fillRect(0, 0, W, H * .56);
    const sx = W * .5 + ox * .5, sy = H * .13 + oy * .5, sr = H * .055;
    cx.save(); cx.translate(sx, sy); cx.rotate(t * .08); cx.fillStyle = 'rgba(255,244,190,.45)';
    for (let i = 0; i < 12; i++) { cx.rotate(Math.PI / 6); cx.beginPath(); cx.moveTo(sr * 1.2, -sr * .16); cx.lineTo(sr * 2.3, 0); cx.lineTo(sr * 1.2, sr * .16); cx.fill(); }
    cx.restore(); circle(sx, sy, sr, '#ffe07a', 3, 7);
    clouds.forEach((c, i) => { const span = W + 500, x = ((c[0] * span + t * c[3] * 14) % span) - 250 + ox * .6; cloud(x, H * c[1] + oy * .6 + Math.sin(t * .4 + i) * 3, c[2] * H / 720, i * 40); });
    for (let i = 0; i < 4; i++) { // gulls
      const x = ((R(i + 200) * W + t * (20 + i * 6)) % (W + 120)) - 60 + ox * .7, y = H * (.08 + R(i + 210) * .18) + Math.sin(t * .7 + i) * 8, f = Math.sin(t * 6 + i * 2) * 5, k = H / 720;
      line([[x - 12 * k, y - f * k], [x - 5 * k, y - 4 * k], [x, y], [x + 5 * k, y - 4 * k], [x + 12 * k, y - f * k]], 2.5 * k, INK, false);
    }
    shape([[-60, 4], [-40, -9], [-18, -14], [4, -10], [26, -4], [40, 4]], W * .13 + ox * .4, H * .5, H / 720, '#8fc3c8', 2, 300, true, 'rgba(31,58,68,.55)');
  }
  function island(ox, oy) {
    const s = Math.min(H, W * .62) / 100, ix = W - s * 40 + ox, iy = H * .5 + oy * .3, P = (x, y) => [ix + x * s, iy + y * s];
    // lighthouse beam, behind everything on the island
    const lamp = P(21, -39), a = Math.PI + .45 + Math.sin(t * .45) * .55;
    const bg = cx.createLinearGradient(lamp[0], lamp[1], lamp[0] + Math.cos(a) * W * .5, lamp[1] + Math.sin(a) * W * .5); bg.addColorStop(0, 'rgba(255,240,170,.55)'); bg.addColorStop(1, 'rgba(255,240,170,0)');
    cx.fillStyle = bg; cx.beginPath(); cx.moveTo(lamp[0], lamp[1]); cx.lineTo(lamp[0] + Math.cos(a - .09) * W * .6, lamp[1] + Math.sin(a - .09) * W * .6); cx.lineTo(lamp[0] + Math.cos(a + .09) * W * .6, lamp[1] + Math.sin(a + .09) * W * .6); cx.fill();
    shape([[-38, 3], [-32, -4], [-22, -10], [-6, -13], [10, -14], [24, -12], [34, -6], [42, 3]], ix, iy, s, '#f3d9a0', 3, 10);
    shape([[-23, -9.4], [-8, -13.4], [10, -14.6], [24, -11.6], [14, -9.4], [0, -10.6], [-12, -8.6]], ix, iy, s, '#7cc46a', 3, 20);
    for (const [tx_, h, seed] of [[-19, 9, 30], [5, 11, 40], [31, 7, 45]]) { // round trees, swaying
      const b = P(tx_, -11), sw = Math.sin(t * 1.1 + tx_) * s * .5;
      line([b, [b[0] + sw * .5, b[1] - h * s * .55], [b[0] + sw, b[1] - h * s]], s * .9, '#8a5a35');
      circle(b[0] + sw, b[1] - h * s, s * 4.2, '#4fa65a', 3, seed); circle(b[0] + sw + s * 2.6, b[1] - h * s + s * 1.6, s * 3, '#5cb865', 3, seed + 3);
      circle(b[0] + sw - s * 1.2, b[1] - h * s - s * 1.2, s * 1.4, 'rgba(255,255,255,.25)', 0);
    }
    // post office
    shape([[-12, -12], [0, -12], [0, -21], [-12, -21]], ix, iy, s, '#fff6dc', 3, 60, false);
    shape([[-13.5, -20.5], [-6, -26.5], [1.5, -20.5]], ix, iy, s, '#d9574a', 3, 64, false);
    shape([[-7.5, -12], [-4.5, -12], [-4.5, -17], [-7.5, -17]], ix, iy, s, '#6b8fd6', 2.5, 67, false);
    const sg = P(-1, -24); circle(sg[0] + s * 3, sg[1] + s * 1.5, s * 1.9, '#ffcf4a', 2.5, 70);
    shape([[2, -23.5], [6, -23.5], [6, -21], [2, -21]], ix, iy, s, '#ffffff', 2, 72, false);
    line([P(2, -23.5), P(4, -22.2), P(6, -23.5)], 1.2, INK, false);
    // lighthouse: striped tower, lamp room and cap
    const tw = (y) => 3.6 - (y + 11) / -29 * 1.1;
    for (let k = 0; k < 4; k++) { const y0 = -11 - k * 7, y1 = y0 - 7; shape([[21 - tw(y0), y0], [21 + tw(y0), y0], [21 + tw(y1), y1], [21 - tw(y1), y1]], ix, iy, s, k % 2 ? '#d9574a' : '#ffffff', 3, 80 + k * 4, false); }
    shape([[18.2, -39], [23.8, -39], [23.8, -43], [18.2, -43]], ix, iy, s, `rgba(255,${230 + Math.sin(t * 3) * 20 | 0},140,1)`, 3, 100, false);
    shape([[17, -43], [25, -43], [21, -47.5]], ix, iy, s, '#d9574a', 3, 104, false);
    line([P(16.6, -39), P(25.4, -39)], s * .5, '#1f3a44', false);
    // the courier sits on the sand with the parcel, and a dog beside them
    const c0 = P(-27, -6), sw2 = Math.sin(t * 2.2) * s * .9;
    line([c0, [c0[0] - s * 2 + sw2 * .3, c0[1] + s * 2], [c0[0] - s * 2.4 + sw2, c0[1] + s * 4.4]], s * 1.05, '#2e3a55');
    line([[c0[0] + s * .8, c0[1]], [c0[0] - s * .9 - sw2 * .3, c0[1] + s * 2.2], [c0[0] - s * 1.1 - sw2, c0[1] + s * 4.6]], s * 1.05, '#2e3a55');
    shape([[-29, -6], [-24.5, -6], [-25, -11.5], [-28.6, -11.5]], ix, iy, s, '#3d6db5', 3, 120);
    line([P(-28.6, -11), P(-24.8, -11), P(-23.6, -9.5)], s * .8, '#d9574a');
    line([P(-25.2, -10), [P(-22, -7)[0], P(-22, -7)[1] + Math.sin(t * 1.4) * s * .3]], s * .9, '#3d6db5');
    const hd = P(-26.8, -14.2 + Math.sin(t * 1.4) * .15); circle(hd[0], hd[1], s * 2.2, '#f2c9a0', 3, 130);
    cx.beginPath(); cx.arc(hd[0], hd[1] - s * .3, s * 2.25, Math.PI * 1.05, Math.PI * 1.95); cx.closePath(); cx.fillStyle = '#d9574a'; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = INK; cx.stroke();
    line([[hd[0] + s * 1, hd[1] - s * .6], [hd[0] + s * 3.2, hd[1] - s * .3]], s * .55, '#d9574a');
    const blink = (t % 4) < .12; line([[hd[0] + s * .8, hd[1] + s * .1], [hd[0] + s * .8, hd[1] + (blink ? s * .15 : s * .7)]], s * .35, INK, false);
    shape([[-24, -6], [-19.5, -6], [-19.5, -9.6], [-24, -9.6]], ix, iy, s, '#c98f52', 3, 140, false);
    line([P(-21.75, -6), P(-21.75, -9.6)], 1.6, '#7a4a25', false); line([P(-24, -7.8), P(-19.5, -7.8)], 1.6, '#7a4a25', false);
    const dg = P(-31.5, -5), wag = Math.sin(t * 9) * s * 1.2;
    line([[dg[0] + s * 2.2, dg[1] - s * .6], [dg[0] + s * 3.6, dg[1] - s * 1.8 + wag * .3], [dg[0] + s * 4.1 + wag * .4, dg[1] - s * 3]], s * .6, '#d9a35b');
    cx.beginPath(); cx.ellipse(dg[0] + J(150, 1), dg[1] - s * 1.2, s * 2.6, s * 1.6, 0, 0, 7); cx.fillStyle = '#d9a35b'; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = INK; cx.stroke();
    const dh = [dg[0] - s * 2.2, dg[1] - s * 3 + Math.sin(t * 2) * s * .2]; circle(dh[0], dh[1], s * 1.6, '#e3b472', 3, 155);
    shape([[-.4, -1.2], [.9, -.2], [0, 1.4], [-1.1, .2]].map(p => [p[0] * 1.1 - 1.2, p[1]]), dh[0], dh[1], s, '#8a5a35', 2.5, 160);
    circle(dh[0] - s * 1.4, dh[1] + s * .4, s * .45, INK, 0); circle(dh[0] - s * .4, dh[1] - s * .3, s * .3, INK, 0);
  }
  function under(ox, oy) {
    // the water, cut by a moving waterline, deepening to dark teal
    const g = cx.createLinearGradient(0, H * .48, 0, H); g.addColorStop(0, '#5fd3dc'); g.addColorStop(.35, '#2fa6b8'); g.addColorStop(1, '#10586a');
    cx.beginPath(); cx.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) cx.lineTo(x, wl(x)); cx.lineTo(W, H); cx.closePath(); cx.fillStyle = g; cx.fill();
    cx.save(); cx.globalCompositeOperation = 'lighter'; // light shafts from the surface
    for (let i = 0; i < 6; i++) { const x = W * (.08 + i * .17) + Math.sin(t * .3 + i) * 30 + ox * .4, w = 40 + R(i + 400) * 60;
      cx.fillStyle = 'rgba(180,250,255,.06)'; cx.beginPath(); cx.moveTo(x, H * .5); cx.lineTo(x + w, H * .5); cx.lineTo(x + w * 2.4 + 80, H); cx.lineTo(x + 40, H); cx.fill(); }
    cx.restore();
    const s = Math.min(H, W * .62) / 100, ix = W - s * 40 + ox * .8, iy = H * .5 + oy * .2; // the island below the water, like an iceberg of rock
    shape([[-38, -1], [-37, 10], [-30, 22], [-17, 31], [0, 35], [17, 31], [30, 23], [40, 11], [44, -1]], ix, iy, s, '#3a8f98', 3, 200, true, 'rgba(31,58,68,.7)');
    shape([[-20, 14], [-8, 12], [0, 18], [-10, 24], [-22, 20]], ix, iy, s, '#327f88', 0, 210);
    shape([[12, 8], [26, 10], [24, 18], [12, 17]], ix, iy, s, '#45a0a8', 0, 215);
    // the seabed
    const sb = x => H * .9 + Math.sin(x * .007 + 1) * H * .025 + Math.sin(x * .021) * 6, bo = ox * 1.2;
    cx.beginPath(); cx.moveTo(0, H); for (let x = -20; x <= W + 20; x += 16) cx.lineTo(x, sb(x - bo) + J(x, 2)); cx.lineTo(W, H); cx.closePath(); cx.fillStyle = '#d8c48b'; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = INK; cx.stroke();
    for (let i = 0; i < 6; i++) { const x = W * (.12 + i * .16) + bo; shape([[-5, 1], [-3, -3], [1, -4], [5, -1], [6, 1]], x, sb(x - bo), s * (.8 + R(i + 500) * .6), '#7d9fa0', 3, 520 + i * 9); }
    kelp.forEach((k, i) => { const x = W * k + bo, y = sb(x - bo), h = H * (.2 + R(i + 600) * .17), sw = Math.sin(t * .9 + i * 1.3) * 18;
      line([[x, y], [x + sw * .3, y - h * .35], [x - sw * .2 + 6, y - h * .65], [x + sw, y - h]], s * .9, i % 2 ? '#3fa66a' : '#2f8f5a');
      cx.fillStyle = '#4fbf7a'; for (let j = 1; j < 4; j++) { const ly = y - h * j / 4, lx = x + sw * j / 4; cx.beginPath(); cx.ellipse(lx + 7, ly, 8, 3.5, -.5 + Math.sin(t + j) * .2, 0, 7); cx.fill(); } });
    for (let i = 0; i < 5; i++) { // coral, branching
      const x = W * (.22 + i * .15) + bo + R(i + 700) * 40, y = sb(x - bo) + 4, col = ['#ff8a7a', '#ffb347', '#c98bff', '#ff6f9a', '#ffd25e'][i];
      const br = (x0, y0, a, l, d) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; line([[x0, y0], [x1, y1]], Math.max(3, d * 3), col); if (d > 1) { br(x1, y1, a - .5 + Math.sin(t + i) * .05, l * .7, d - 1); br(x1, y1, a + .5, l * .7, d - 1); } };
      br(x, y, -Math.PI / 2, s * 3.5, 3);
    }
    // a sunken mailbag, with letters slowly floating up out of it
    const mb = [W * .5 + bo, sb(W * .5)];
    shape([[-5, 0], [-6, -5], [-3, -9], [-1, -11], [2, -11], [4, -8], [6, -4], [5, 0]], mb[0], mb[1] + s, s * 1.2, '#b98a54', 3, 800);
    line([[mb[0] - s * 2, mb[1] - s * 11.5], [mb[0] + s * 3, mb[1] - s * 11.5]], s * .7, '#7a4a25');
    shape([[-3, -6], [2, -6], [2, -3], [-3, -3]], mb[0], mb[1] + s, s * 1.2, '#d9574a', 2, 810, false);
    for (let i = 0; i < 3; i++) { const p = ((t * .05 + i / 3) % 1), x = mb[0] + Math.sin(t * .8 + i * 2) * s * 4 + i * s * 2, y = mb[1] - s * 12 - p * H * .17;
      cx.save(); cx.globalAlpha = Math.min(1, (1 - p) * 2); cx.translate(x, y); cx.rotate(Math.sin(t + i) * .4);
      shape([[-2, -1.3], [2, -1.3], [2, 1.3], [-2, 1.3]], 0, 0, s * .9, '#ffffff', 2, 820 + i * 5, false); line([[-1.8 * s * .9, -1.2 * s * .9], [0, .1 * s], [1.8 * s * .9, -1.2 * s * .9]], 1.2, INK, false); cx.restore(); }
    fish.forEach((f, i) => { const span = W + 200; f.x += f.sp * f.d * fdt; if (f.x > 1.1) f.x = -.1; if (f.x < -.1) f.x = 1.1;
      const x = f.x * span - 100 + ox, y = H * f.y + Math.sin(t * 1.5 + i) * 10 + oy * .5, k = s * .9 * f.s, d = f.d, tl = Math.sin(t * 8 + i) * .3;
      cx.save(); cx.translate(x, y); cx.scale(d, 1);
      shape([[-1.5, 0], [-4, -2 + tl], [-4, 2 + tl]], 0, 0, k, f.c, 2.5, 900 + i * 3, false);
      cx.beginPath(); cx.ellipse(0, 0, k * 2.4, k * 1.4, 0, 0, 7); cx.fillStyle = f.c; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = INK; cx.stroke();
      circle(k * 1.2, -k * .3, k * .35, INK, 0); cx.restore(); });
    cx.lineWidth = 2; bubbles.forEach((b, i) => { b.y -= b.sp * fdt * 2; if (b.y < -.05) { b.y = 1; b.x = R(i + t); }
      const x = b.x * W + Math.sin(t * 2 + i) * 6 + ox * .5, y = H * (.5 + b.y * .45); if (y < wl(x) + 4) return;
      cx.beginPath(); cx.arc(x, y, b.r, 0, 7); cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.stroke(); cx.fillStyle = 'rgba(255,255,255,.12)'; cx.fill(); });
    // the surface: a bright foam line with an ink edge
    cx.beginPath(); for (let x = 0; x <= W + 10; x += 10) { const y = wl(x); x ? cx.lineTo(x, y) : cx.moveTo(x, y); }
    cx.lineWidth = 9; cx.strokeStyle = '#e9fbff'; cx.stroke(); cx.lineWidth = 3; cx.strokeStyle = INK; cx.stroke();
    cx.fillStyle = '#ffffff'; for (let i = 0; i < 14; i++) { const x = ((i * 97 + t * 25) % (W + 40)) - 20; cx.beginPath(); cx.ellipse(x, wl(x) + 7, 9, 2.5, 0, 0, 7); cx.globalAlpha = .55; cx.fill(); } cx.globalAlpha = 1;
    // a soft shade behind the menu so it stays easy to read
    const sh = cx.createLinearGradient(0, 0, W * .45, 0); sh.addColorStop(0, 'rgba(8,40,52,.35)'); sh.addColorStop(1, 'rgba(8,40,52,0)'); cx.fillStyle = sh; cx.fillRect(0, H * .52, W * .45, H * .48);
  }
  function frame(dt) {
    if (!on) { on = true; cv.classList.remove('hide'); }
    size(); fdt = dt * (calm ? .35 : 1); t += fdt; bf = Math.floor(t * 8);
    mx += (tx - mx) * Math.min(1, dt * 3); my += (ty - my) * Math.min(1, dt * 3);
    const ox = -mx * W * .02, oy = -my * H * .015;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    sky(ox, oy); island(ox, oy); under(ox, oy);
  }
  function off() { if (on) { on = false; cv.classList.add('hide'); } }
  return { frame, off, get on() { return on; } };
})();

// a playful logo: each letter bobs on its own beat
(() => {
  const w = $('logow'); if (!w) return;
  w.innerHTML = [...'Wayfern'].map((c, i) => `<span class="lw${i === 3 ? ' c' : ''}" style="animation-delay:${(-i * .23).toFixed(2)}s;--rz:${i % 2 ? 3 : -3}deg">${c}</span>`).join('');
  const sw = '<svg viewBox="0 0 200 16" preserveAspectRatio="none" aria-hidden="true"><path d="M3 10 C40 3 78 15 118 8 S178 5 197 9"/></svg>';
  const items = [...document.querySelectorAll('#menu button')];
  items.forEach(b => { b.insertAdjacentHTML('beforeend', sw); b.addEventListener('mouseenter', () => { if (Audio.ctx) Audio.play('ui', { vol: .35 }); }); });
  addEventListener('keydown', e => {
    if (inGame || overlay || $('title').classList.contains('hide') || !/^Arrow(Up|Down)$/.test(e.code)) return;
    const vis = items.filter(b => !b.classList.contains('hide')), i = vis.indexOf(document.activeElement);
    const n = e.code === 'ArrowDown' ? (i + 1) % vis.length : (i <= 0 ? vis.length - 1 : i - 1); vis[n].focus(); e.preventDefault();
  });
  $('bQuit').onclick = () => { Audio.init(); Audio.play('ui'); show('bye'); $('byeBack').focus(); };
  $('byeBack').onclick = () => { hide('bye'); $('bNew').focus(); };
})();

/* ---------------- The courier ---------------- */
const P = { x: 2, z: 13, y: 0, vx: 0, vz: 0, vy: 0, yaw: Math.PI, pitch: .1, ry: Math.PI, ground: true, roll: 0, rollDx: 0, rollDz: 0, iframe: 0, fireCd: 0, reload: 0, reloadW: null, fireT: 0,
  hurtT: 9, dead: 0, shake: 0, stepT: 0, sp: 0, kick: 0, camD: 4.2, aimK: 0, scoped: false, noTonic: 0 };
let hero = null, heroWeapons = {};
function buildHero() {
  hero = makePerson({ coat: 0xe0a030, shirt: 0xf6eedb, pants: 0x3a3f58, hat: 'post', hatColor: 0x2f5a8a, scarf: 0xd9574a, bag: true, hair: 0x5a3a22, weapon: 'pistol' });
  scene.add(hero); heroWeapons.pistol = hero.userData.weapon;
  ['scatter', 'rifle'].forEach(k => { const w = makeWeapon(k); w.position.copy(heroWeapons.pistol.position); w.rotation.copy(heroWeapons.pistol.rotation); w.visible = false; hero.userData.arms[1].add(w); heroWeapons[k] = w; });
}
function showWeapon() { for (const k in heroWeapons) heroWeapons[k].visible = k === state.cur; }
const fwd = () => ({ x: Math.sin(P.yaw), z: Math.cos(P.yaw) });

/* ---------------- Input ---------------- */
const keys = {}, joy = { x: 0, y: 0, id: null }; let fireHeld = false, aimHeld = false, aimToggle = false, cursorAim = false;
const act = k => !!keys[S.binds[k]];
const isField = el => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
function handleKey(code) {
  const b = S.binds;
  if (code === 'Escape') { if (rebinding) return; if (overlay) { overlay === 'new' ? (overlay = null, hide('ovl'), showTitle()) : closeOverlay(); } else if (dlg) { } else if (inGame && $('ending').classList.contains('hide')) openPause(); return; }
  if (!inGame || paused) return;
  if (code === b.interact) doInteract();
  else if (code === b.reload) startReload();
  else if (code === b.heal) useTonic();
  else if (code === b.weapon1) swapTo('pistol'); else if (code === b.weapon2) swapTo('scatter'); else if (code === b.weapon3) swapTo('rifle');
  else if (code === b.jump) jump();
  else if (code === b.roll) roll();
  else if (code === b.satchel) openBag(); else if (code === b.journal) openJournal(); else if (code === b.map) openMap();
  else if (code === b.quicksave) { if (saveSlot('1')) toast('Quick saved to slot 1'); }
  else if (code === b.quickload) { if (readSave('1')) { loadSlot('1'); toast('Loaded slot 1'); } else toast('Slot 1 is empty.'); }
}
document.addEventListener('keydown', e => {
  if (rebinding) { e.preventDefault(); rebindKey(e.code); return; }
  if (isField(e.target)) return;
  Audio.init();
  if (['Space', 'F5', 'F9', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code) || Object.values(S.binds).includes(e.code) && inGame) e.preventDefault();
  if (dlg) {
    const ln = dlg.lines[dlg.i] || {};
    if (ln.choices) { const m = /^Digit([1-9])$/.exec(e.code); if (m) choose(+m[1] - 1); }
    else if (['Space', 'Enter', S.binds.interact].includes(e.code)) nextLine();
    return;
  }
  if (overlay && (e.code === S.binds.journal && overlay === 'journal' || e.code === S.binds.map && overlay === 'map' || e.code === S.binds.satchel && overlay === 'bag')) { closeOverlay(); return; }
  if (!e.repeat) handleKey(e.code);
  if (inGame && !paused) keys[e.code] = true;
});
document.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; fireHeld = false; aimHeld = false; });
const locked = () => document.pointerLockElement === canvas;
function requestLock() { if (touchOn || cursorAim) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => lockFailed()); } catch (e) { lockFailed(); } }
function lockFailed() { cursorAim = true; $('lockhint').textContent = 'Move the mouse over the game to look around. Arrow keys turn too.'; show('lockhint'); setTimeout(() => hide('lockhint'), 5000); }
document.addEventListener('pointerlockerror', lockFailed);
document.addEventListener('pointerlockchange', () => { if (locked()) hide('lockhint'); else if (inGame && !paused && !overlay && !dlg) { fireHeld = aimHeld = false; openPause(); } });
canvas.addEventListener('mousedown', e => {
  Audio.init(); if (!inGame || paused) return;
  if (!locked() && !cursorAim && !touchOn) { requestLock(); return; }
  if (e.button === 0) { fireHeld = true; fire(); } if (e.button === 2) aimHeld = true;
});
document.addEventListener('mouseup', e => { if (e.button === 0) fireHeld = false; if (e.button === 2) aimHeld = false; });
document.addEventListener('contextmenu', e => { if (inGame) e.preventDefault(); });
document.addEventListener('mousemove', e => {
  if (!inGame || paused || !(locked() || cursorAim && e.target === canvas)) return;
  const k = (P.scoped ? S.aimSens * .00035 : aimHeld ? S.aimSens * .0006 : S.sens * .0007);
  P.yaw -= e.movementX * k; P.pitch = clamp(P.pitch - e.movementY * k * (S.invertY ? -1 : 1), -1.1, 1.15);
});
canvas.addEventListener('wheel', e => { if (!inGame || paused) return; e.preventDefault(); const L = Object.keys(WEAPONS).filter(w => state.weapons[w]); const i = L.indexOf(state.cur); swapTo(L[(i + (e.deltaY > 0 ? 1 : L.length - 1)) % L.length]); }, { passive: false });
// touch
touchOn = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
if (touchOn) { $('hint').classList.add('hide'); }
const look = { id: null, x: 0, y: 0 };
$('joy').addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; joy.id = t.identifier; joyMove(t); }, { passive: false });
function joyMove(t) { const r = $('joy').getBoundingClientRect(), dx = (t.clientX - r.left - r.width / 2) / (r.width / 2), dy = (t.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.max(1, Math.hypot(dx, dy)); joy.x = dx / l; joy.y = -dy / l; $('joy').firstElementChild.style.transform = `translate(${joy.x * 40}px,${-joy.y * 40}px)`; }
canvas.addEventListener('touchstart', e => { if (!inGame) return; const t = e.changedTouches[0]; if (look.id === null) { look.id = t.identifier; look.x = t.clientX; look.y = t.clientY; } }, { passive: true });
document.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { e.preventDefault(); joyMove(t); }
    if (t.identifier === look.id) { const k = aimHeld ? .0035 : .006; P.yaw -= (t.clientX - look.x) * k; P.pitch = clamp(P.pitch - (t.clientY - look.y) * k * (S.invertY ? -1 : 1), -1.1, 1.15); look.x = t.clientX; look.y = t.clientY; }
  }
}, { passive: false });
document.addEventListener('touchend', e => { for (const t of e.changedTouches) { if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; $('joy').firstElementChild.style.transform = ''; } if (t.identifier === look.id) look.id = null; } });
$('tbtns').querySelectorAll('button').forEach(b => {
  const down = e => { e.preventDefault(); Audio.init(); if (b.dataset.t === 'fire') { fireHeld = true; fire(); } else if (b.dataset.t === 'aim') { aimToggle = !aimToggle; aimHeld = aimToggle; b.classList.toggle('pri', aimToggle); } else if (b.dataset.t === 'swap') { const L = Object.keys(WEAPONS).filter(w => state.weapons[w]); swapTo(L[(L.indexOf(state.cur) + 1) % L.length]); } else if (b.dataset.k) { keys[b.dataset.k] = true; handleKey(b.dataset.k); } };
  const up = e => { e.preventDefault(); if (b.dataset.t === 'fire') fireHeld = false; if (b.dataset.k) keys[b.dataset.k] = false; };
  b.addEventListener('touchstart', down, { passive: false }); b.addEventListener('touchend', up, { passive: false }); b.addEventListener('mousedown', down); b.addEventListener('mouseup', up);
});
$('tmenu').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { Audio.init(); if (b.dataset.k === 'Escape') { if (inGame && !overlay) openPause(); else handleKey('Escape'); } else handleKey(b.dataset.k); }));
$('lockhint').addEventListener('click', () => requestLock());

/* ---------------- Movement ---------------- */
function jump() { if (P.ground && P.roll <= 0 && P.dead <= 0) { P.vy = 8.6; P.ground = false; Audio.play('jump'); landSquash(hero, -.5); puff(P.x, P.y + .1, P.z, 3, 0xd8cdb8, .25); } }
function roll() {
  if (P.roll > 0 || P.dead > 0 || !P.ground || state.stamina < 25) return;
  const f = fwd(); let mx = (act('right') ? 1 : 0) - (act('left') ? 1 : 0) + joy.x, mz = (act('forward') ? 1 : 0) - (act('back') ? 1 : 0) + joy.y; if (Math.hypot(mx, mz) < .2) { mz = 1; mx = 0; }
  const l = Math.hypot(mx, mz); mx /= l; mz /= l; P.rollDx = f.x * mz - f.z * mx; P.rollDz = f.z * mz + f.x * mx;
  P.roll = .45; P.iframe = .5; state.stamina -= 25; P.reload = 0; Audio.play('roll'); puff(P.x, P.y + .2, P.z, 5, 0xd8cdb8, .35);
}
function useTonic() {
  if (state.tonics <= 0) { toast('No tonics left. Gorran sells them at the forge.'); return; }
  if (state.hp >= maxHp()) { toast('You are already at full health.'); return; }
  state.tonics--; state.hp = Math.min(maxHp(), state.hp + 50); Audio.play('heal'); burst(P.x, P.y + 1.5, P.z, 0xff8fb0, 12, 3, .8, .12, 2);
}
function playerUpdate(dt) {
  if (P.dead > 0) { P.dead -= dt; P.anim = (P.anim || 0) + dt; animPerson(hero, 0, P.anim, null, { dt, fall: 1 }); hero.position.y = P.y + .3 * hero.userData.an.fall; if (P.dead <= 0) respawn(); return; }
  const turn = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0); P.yaw += turn * dt * 2.3;
  P.pitch = clamp(P.pitch + ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) * dt * 1.4, -1.1, 1.15);
  let mx = (act('right') ? 1 : 0) - (act('left') ? 1 : 0) + joy.x, mz = (act('forward') ? 1 : 0) - (act('back') ? 1 : 0) + joy.y;
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const f = fwd(); let vx = f.x * mz - f.z * mx, vz = f.z * mz + f.x * mx;
  const aiming = aimHeld && P.roll <= 0, moving = len > .15;
  const sprint = act('sprint') && !aiming && moving && mz > -.2 && state.stamina > 1 && !fireHeld && P.reload <= 0;
  let sp = aiming ? 4 : sprint ? 10 : 6.5;
  if (sprint) { state.stamina = Math.max(0, state.stamina - 16 * dt * (1 - rankBonus('stam'))); P.restT = 0; } else if (P.roll <= 0) { P.restT = (P.restT || 0) + dt; if (P.restT > .5) state.stamina = Math.min(100, state.stamina + 26 * dt); }
  if (P.roll > 0) { P.roll -= dt; vx = P.rollDx; vz = P.rollDz; sp = 13; }
  const k = Math.min(1, dt * (P.ground ? 12 : 3)); P.vx = lerp(P.vx, vx * sp, k); P.vz = lerp(P.vz, vz * sp, k);
  let nx = P.x + P.vx * dt, nz = P.z + P.vz * dt; const lim = SIZE / 2 - 8; nx = clamp(nx, -lim, lim); nz = clamp(nz, -lim, lim);
  if (hq(nx, nz) < -1.3) { nx = P.x; nz = P.z; P.vx *= .5; P.vz *= .5; }
  [nx, nz] = collide(nx, nz, .5, P.y + .6); P.x = nx; P.z = nz;
  const gh = Math.max(hq(P.x, P.z), -.9);
  P.vy -= 24 * dt; P.y += P.vy * dt;
  if (P.y <= gh) { if (!P.ground && P.vy < -5) { landSquash(hero, clamp(-P.vy / 16, .3, 1)); if (P.vy < -9) { Audio.play('land'); dustRing(P.x, gh, P.z, 1); if (S.shake) P.shake = Math.min(.3, P.shake + .08); } else puff(P.x, gh + .1, P.z, 3, 0xd8cdb8, .25); } P.y = gh; P.vy = 0; P.ground = true; } else if (P.y > gh + .35) P.ground = false; else if (P.ground) P.y = gh;
  P.sp = Math.hypot(P.vx, P.vz);
  P.iframe -= dt; P.fireT -= dt;
  // face aim while shooting, otherwise the way we move
  const want = aiming || P.fireT > 0 || P.reload > 0 ? P.yaw : P.sp > .6 ? Math.atan2(P.vx, P.vz) : P.ry;
  P.ry += angDiff(P.ry, want) * Math.min(1, dt * 14);
  // footsteps
  P.stepT -= dt * P.sp; if (P.ground && P.sp > 1 && P.stepT <= 0) { P.stepT = 2.6; const r = regionAt(P.x, P.z); Audio.play('step', { surf: hq(P.x, P.z) < .2 ? 'water' : r === 'snow' || r === 'peak' ? 'snow' : pathDist(P.x, P.z) < 2.4 ? 'path' : 'grass' }); if (hq(P.x, P.z) < .2) { burst(P.x, .2, P.z, 0xdff4ff, 5, 2.5, .45, .08, -6); splashRing(P.x, P.z); } }
  // healing
  P.hurtT += dt; if (P.hurtT > 5 && state.hp < maxHp()) state.hp = Math.min(maxHp(), state.hp + 4 * dt);
  // hero pose
  hero.position.set(P.x, P.y, P.z); hero.rotation.y = P.ry;
  hero.userData.parcel.visible = state.parcel === 'carried' && !done('main5');
  hero.visible = !P.scoped;
  P.anim = (P.anim || 0) + dt; animPerson(hero, P.roll > 0 ? 0 : P.sp, P.anim, aiming || P.fireT > 0 ? { pitch: P.pitch * .8, both: state.cur !== 'pistol' } : null,
    { dt, roll: P.roll > 0 ? 1 - P.roll / .45 : 0, reload: P.reload > 0 && P.reloadW ? 1 - P.reload / (P.reloadMax || 1) : 0 });
  // kicked-up dust when sprinting, rolling trail
  if (P.ground && (P.sp > 8.5 || P.roll > 0) && Math.random() < dt * 14) puff(P.x - P.vx * .03, P.y + .12, P.z - P.vz * .03, 1, hq(P.x, P.z) < .2 ? 0xdff4ff : regionAt(P.x, P.z) === 'snow' || regionAt(P.x, P.z) === 'peak' ? 0xffffff : 0xd8cdb8, .25);
  // parcel on the ground
  if (state.parcel === 'dropped' && state.parcelAt && Math.hypot(P.x - state.parcelAt.x, P.z - state.parcelAt.z) < 1.8) { state.parcel = 'carried'; state.parcelAt = null; groundParcel.visible = false; Audio.play('pickup'); toast('Parcel recovered. Keep it safe!'); }
}
function hurtPlayer(dmg, fx, fz) {
  if (P.dead > 0 || P.iframe > 0 || !inGame || state.ended && !Enc.cur && false) return false;
  dmg *= diff().dmg; state.hp -= dmg; P.hurtT = 0; Audio.play('hurt'); flinch(hero, .5 + Math.min(1, dmg / 25)); Voice.grunt('me'); $('vign').style.opacity = Math.min(1, .35 + dmg / 40); if (S.shake) P.shake = Math.min(.6, P.shake + dmg / 60);
  if (fx !== undefined) { const a = Math.atan2(fx - P.x, fz - P.z) - P.yaw; const i = document.createElement('i'); i.style.transform = `rotate(${-a}rad)`; $('dmgdir').appendChild(i); requestAnimationFrame(() => i.style.opacity = 1); setTimeout(() => { i.style.opacity = 0; setTimeout(() => i.remove(), 700); }, 450); }
  if (state.hp <= 0) knockDown(); return true;
}
function knockDown() {
  state.hp = 0; P.dead = 3.2; state.stats.deaths++; show('ko'); Audio.play('fail'); fireHeld = false; aimHeld = false; P.reload = 0;
  if (Enc.cur) endEnc(false);
}
function respawn() {
  hide('ko'); const cp = CHECKPOINTS[state.checkpoint] || CHECKPOINTS.post;
  P.x = cp.x; P.z = cp.z; P.y = hq(cp.x, cp.z); P.vy = 0; P.vx = P.vz = 0; P.iframe = 2; state.hp = maxHp(); hero.rotation.x = 0;
  for (const w of Object.keys(WEAPONS)) if (state.weapons[w]) state.mag[w] = Math.max(state.mag[w], Math.min(magSize(w), w === 'pistol' ? magSize(w) : state.mag[w] + state.res[w]));
  [...enemies].forEach(e => { if (e.carry === 'parcel' || (!e.enc && !e.boss)) removeEnemy(e); });
  if (state.parcel === 'stolen' || state.parcel === 'dropped') { state.parcel = 'carried'; state.parcelAt = null; groundParcel.visible = false; toast('Wren\'s helpers found the parcel and sent it back to you.'); }
  banner('Back on your feet', REGION_NAMES[regionAt(P.x, P.z)]); autosave();
}

/* ---------------- Weapons ---------------- */
function swapTo(w) {
  if (!w || !state.weapons[w]) { if (w && !state.weapons[w]) toast(`You don't have the ${WEAPONS[w].name} yet.`); return; }
  if (w === state.cur) return; state.cur = w; P.reload = 0; P.fireCd = .25; Audio.play('swap'); showWeapon();
}
function startReload() {
  const w = WEAPONS[state.cur], c = state.cur; if (P.reload > 0 || P.dead > 0 || state.mag[c] >= magSize(c)) return;
  if (!w.inf && state.res[c] <= 0) { toast('Out of ammo for the ' + w.name + '.'); Audio.play('empty'); return; }
  P.reload = P.reloadMax = w.reload * (1 - rankBonus('reload')); P.reloadW = c; Audio.play('reload1');
}
function finishReload() {
  const c = P.reloadW; if (c !== state.cur) return; const need = magSize(c) - state.mag[c];
  if (WEAPONS[c].inf) state.mag[c] = magSize(c); else { const n = Math.min(need, state.res[c]); state.mag[c] += n; state.res[c] -= n; }
  Audio.play('reload2');
}
const _o = new T.Vector3(), _d = new T.Vector3(), _v = new T.Vector3(), _pv = new T.Vector3();
function raySphere(o, d, cx, cy, cz, r) { const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, D = b * b - c; if (D < 0) return Infinity; const t = -b - Math.sqrt(D); return t > 0 ? t : Infinity; }
function castShot(o, d, range, t0 = 0) {
  let best = { t: range, e: null, head: false, target: null };
  for (const e of enemies) {
    if (!e.alive || Math.hypot(e.x - o.x, e.z - o.z) > range + 3) continue; const s = e.sc;
    const th = raySphere(o, d, e.x, e.y + 2.15 * s, e.z, .42 * s); if (th < best.t && th > t0) best = { t: th, e, head: true };
    for (const hy of [.75, 1.35]) { const tb = raySphere(o, d, e.x, e.y + hy * s, e.z, e.r * 1.05); if (tb < best.t && tb > t0) best = { t: tb, e, head: false }; }
  }
  for (const tg of world.rangeTargets || []) { if (!tg.up) continue; const t = raySphere(o, d, tg.x, tg.y, tg.z, .55); if (t < best.t && t > t0) best = { t, e: null, head: false, target: tg }; }
  const sb = segBlock(o.x + d.x * t0, o.y + d.y * t0, o.z + d.z * t0, o.x + d.x * best.t, o.y + d.y * best.t, o.z + d.z * best.t);
  if (sb < Infinity) best = { t: t0 + sb, e: null, head: false, wall: true };
  const th = terrainHit(o, d, best.t); if (th < best.t) best = { t: th, e: null, head: false, wall: true };
  return best;
}
function shotOrigin() {
  camera.getWorldDirection(_d); _o.copy(camera.position);
  const t0 = Math.max(0, (P.x - _o.x) * _d.x + (P.y + 1.6 - _o.y) * _d.y + (P.z - _o.z) * _d.z) + (P.scoped ? 0 : .3);
  return t0;
}
function fire() {
  const c = state.cur, w = WEAPONS[c];
  if (!inGame || paused || P.fireCd > 0 || P.reload > 0 || P.roll > 0 || P.dead > 0) return;
  if (state.mag[c] <= 0) { if (!w.inf && state.res[c] <= 0) { Audio.play('empty'); P.fireCd = .35; } else startReload(); return; }
  state.mag[c]--; P.fireCd = w.rate; P.fireT = .7; state.stats.shots++; Audio.play(w.sound);
  const t0 = shotOrigin(); const base = _d.clone();
  // gentle aim assist
  if (S.aimAssist) {
    let bestA = touchOn ? .07 : .035, tgt = null;
    for (const e of enemies) { if (!e.alive) continue; _v.set(e.x - _o.x, e.y + 1.3 * e.sc - _o.y, e.z - _o.z); const dist = _v.length(); if (dist > w.range) continue; _v.normalize(); const a = Math.acos(clamp(_v.dot(base), -1, 1)); if (a < bestA) { bestA = a; tgt = _v.clone(); } }
    if (tgt) base.lerp(tgt, .6).normalize();
  }
  const muzzle = heroWeapons[c].userData.muzzle.getWorldPosition(new T.Vector3());
  if (P.scoped) muzzle.copy(_o).addScaledVector(base, .5).y -= .2;
  flashLight.position.copy(muzzle); flashLight.intensity = 30; P.flash = .06; muzzleFlash(muzzle, base, c);
  burst(muzzle.x, muzzle.y, muzzle.z, 0xffe08a, c === 'scatter' ? 6 : 3, 3, .12, .07, 0);
  const spread = w.spread * (aimHeld ? .35 : 1) * (P.sp > 2 ? 1.7 : 1) * (P.ground ? 1 : 2);
  let hitAny = false;
  for (let i = 0; i < w.pellets; i++) {
    const d = base.clone(); d.x += (Math.random() - .5) * 2 * spread; d.y += (Math.random() - .5) * 2 * spread; d.z += (Math.random() - .5) * 2 * spread; d.normalize();
    const r = castShot(_o, d, w.range, t0); const end = _o.clone().addScaledVector(d, r.t);
    if (i < 4) tracer(muzzle, end, c === 'rifle' ? 0xbfe8ff : 0xfff2b0);
    if (r.e) { hitAny = true; let dmg = w.dmg * dmgMul() * (r.head ? (c === 'rifle' ? 2.5 : 2) : 1); hitEnemy(r.e, dmg, r.head, d); }
    else if (r.target) { hitAny = true; hitTarget(r.target); }
    else if (r.t < w.range - .5) { burst(end.x, end.y, end.z, r.wall ? 0xcfc2b0 : 0x9a8a6a, 3, 2.5, .3, .07); }
  }
  if (hitAny) state.stats.hits++;
  recoil(hero, c === 'pistol' ? .45 : c === 'scatter' ? 1 : .8); P.pitch = clamp(P.pitch + w.kick * (aimHeld ? .5 : 1), -1.1, 1.15); P.kick = w.kick * 3; if (S.shake && c !== 'pistol') P.shake = Math.min(.4, P.shake + w.kick);
  if (state.mag[c] <= 0) setTimeout(() => { if (state.cur === c && state.mag[c] <= 0) startReload(); }, 250);
}
let hitmT = 0;
function hitMarker(ko) { const h = $('hitm'); h.classList.toggle('ko', !!ko); h.style.opacity = 1; hitmT = .18; }
function enemyBark(e, kind) { const id = e.boss || e.type; const L = kind === 'boss' ? [BARKS.boss[e.boss]] : BARKS[kind]; if (!L || !L[0]) return; Voice.bark(id, L[Math.floor(Math.random() * L.length)], e.x, e.y + 2.9 * e.sc, e.z); }
function alertEnemy(e) {
  if (!e.alive || e.state === 'flee') return; if (e.state === 'idle' || e.state === 'guard' || e.state === 'patrol') { e.state = 'chase'; e.cool = Math.max(e.cool, .6); if (!e.barked) { e.barked = true; enemyBark(e, e.boss ? 'boss' : 'alert'); } }
  for (const o of enemies) if (o !== e && o.alive && (o.state === 'idle' || o.state === 'guard' || o.state === 'patrol') && Math.hypot(o.x - e.x, o.z - e.z) < 22) { o.state = 'chase'; o.cool = Math.max(o.cool, 1); }
}
function hitEnemy(e, dmg, head, d) {
  if (!e.alive) return;
  // brutes hold a plank in front of them
  if (e.shield && !head && e.state !== 'recover' && d) { const fx = Math.sin(e.ry), fz = Math.cos(e.ry); if (-(fx * d.x + fz * d.z) > .45) { dmg *= .2; Audio.play('shield'); burst(e.x + fx * 1.1, e.y + 1.3 * e.sc, e.z + fz * 1.1, 0xffe08a, 4, 3, .25, .06); } }
  e.hp -= dmg; e.flash = .12; alertEnemy(e); flinch(e.g, head ? 1.3 : .8); sparks(e.x, e.y + (head ? 2.15 : 1.3) * e.sc, e.z, d, head); state.stats.heads += head ? 1 : 0;
  dmgNum(e.x, e.y + 2.7 * e.sc, e.z, Math.max(1, Math.round(dmg)), head ? 'head' : '');
  Audio.play(head ? 'head' : 'hit'); burst(e.x, e.y + (head ? 2.15 : 1.3) * e.sc, e.z, head ? 0xffd34a : 0xffffff, head ? 7 : 4, 3, .3, .08, -4, head ? 'star' : undefined);
  if (!e.boss && d) { const [nx, nz] = collide(e.x + d.x * .25, e.z + d.z * .25, e.r); e.x = nx; e.z = nz; }
  if (e.boss === 'ottoline') { e.hitAcc = (e.hitAcc || 0) + dmg; if (e.hitAcc > 90) { e.hitAcc = 0; e.blink = .01; } }
  if (e.hp <= 0) { knockOut(e); hitMarker(true); } else { hitMarker(false); if (Math.random() < .2) enemyBark(e, 'hit'); }
}
function knockOut(e, silent) {
  if (!e.alive) return; e.alive = false; e.state = 'ko'; e.koT = 0; e.ring.material.opacity = 0; if (e.laser) e.laser.material.opacity = 0;
  burst(e.x, e.y + 2.4 * e.sc, e.z, 0xffd34a, 8, 2.5, 1.1, .12, 1, 'star'); puff(e.x, e.y + 1, e.z, 6, 0xe8e0d0, .5);
  if (e.carry === 'parcel') dropParcel(e.x, e.z);
  if (e.carry === 'stamps') addPickup('stamp', e.x, e.z, { amt: e.loot || 10, pop: true });
  e.carry = null; e.g.userData.parcel.visible = false;
  if (silent) return;
  Audio.play('ko'); state.stats.ko++; addRP(e.boss ? RP.boss : e.type === 'brute' ? RP.brute : RP.ko, e.boss ? e.name : ''); enemyBark(e, 'ko'); dizzy(e);
  addPickup('stamp', e.x + .5, e.z, { amt: e.reward + Math.floor(Math.random() * 3), pop: true, life: 45 });
  const r = Math.random(); if (r < .45 && (state.weapons.scatter || state.weapons.rifle)) addPickup('ammo', e.x - .5, e.z + .3, { pop: true, life: 45 }); else if (r > .9 || e.boss) addPickup('tonic', e.x, e.z - .6, { pop: true, life: 60 });
  if (e.boss) { for (let i = 0; i < 4; i++) addPickup('stamp', e.x + Math.cos(i * 1.6) * 1.5, e.z + Math.sin(i * 1.6) * 1.5, { amt: 10, pop: true }); banner(`${e.name} is down!`, e.boss === 'rook' ? 'The Rookery is finished' : 'Grab what they dropped'); }
  if (e.boss === 'rook') { placeRook(); if (state.parcel !== 'carried') { state.parcel = 'carried'; groundParcel.visible = false; } }
  if (e.boss === 'ottoline' && !state.got.ottolineHat) state.got.ottolineHat = true;
}
function dropParcel(x, z) { const y = Math.max(hq(x, z), 0); state.parcel = 'dropped'; state.parcelAt = { x, z }; groundParcel.position.set(x, y + .3, z); groundParcel.visible = true; if (!groundParcel.parent) scene.add(groundParcel); toast('The thief dropped the parcel! Grab it.'); }

/* ---------------- The Rookery's brains ---------------- */
const _lm = new T.Vector3();
function moveEnemy(e, vx, vz, dt) {
  let nx = e.x + vx * dt, nz = e.z + vz * dt; if (hq(nx, nz) < -.7) return;
  [nx, nz] = collide(nx, nz, e.r * .8, e.y + .6);
  for (const o of enemies) if (o !== e && o.alive) { const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), m = e.r + o.r; if (d < m && d > 1e-3) { nx += dx / d * (m - d) * .5; nz += dz / d * (m - d) * .5; } }
  e.x = nx; e.z = nz; e.spd = Math.hypot(vx, vz);
}
function aimAtPlayer(e, speed, lead = .5) { const tx = P.x + P.vx * lead, tz = P.z + P.vz * lead, ty = P.y + 1.2; const ox = e.x + Math.sin(e.ry) * .6, oy = e.y + 1.6 * e.sc, oz = e.z + Math.cos(e.ry) * .6; const dx = tx - ox, dy = ty - oy, dz = tz - oz, d = Math.hypot(dx, dy, dz) || 1; return { ox, oy, oz, vx: dx / d * speed, vy: dy / d * speed, vz: dz / d * speed, d }; }
function sees(e) { return lineOfSight(e.x, e.y + 2 * e.sc, e.z, P.x, P.y + 1.5, P.z); }
function enemyUpdate(e, dt) {
  e.anim += dt;
  if (!e.alive) { e.koT += dt; animPerson(e.g, 0, e.anim, null, { dt, fall: 1 }); e.g.position.y = e.y + .3 * e.sc * e.g.userData.an.fall; if (e.dz) { const k = 2 * e.sc * e.g.userData.an.fall; e.dz.position.set(e.x - Math.sin(e.ry) * k, e.y + .6 * e.sc + Math.sin(e.koT * 4) * .05, e.z - Math.cos(e.ry) * k); e.dz.rotation.y += dt * 5; } if (e.koT > .45 && !e.dusted) { e.dusted = true; dustRing(e.x, e.y, e.z, e.sc); } if (e.koT > 2.2) e.g.scale.setScalar(e.sc * Math.max(.01, 1 - (e.koT - 2.2) / .4)); if (e.koT > 2.6) { puff(e.x, e.y + .5, e.z, 8, 0xe8e0d0, .6); removeEnemy(e); } return; }
  e.t += dt; e.cool -= dt; e.flash -= dt; e.stun -= dt;
  const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz), alive = P.dead <= 0;
  let vx = 0, vz = 0, faceA = Math.atan2(dx, dz), aim = null, ringO = 0;
  const boss = e.boss, phase2 = e.hp < e.maxHp * .5;
  if (e.state === 'idle' || e.state === 'guard' || e.state === 'patrol') {
    const sight = e.type === 'lookout' ? 48 : 28;
    if (alive && d < sight && (d < 10 || sees(e))) { alertEnemy(e); Audio.play('alarm'); }
    else if (e.state === 'patrol') { const tx = e.tx ?? P.x, tz = e.tz ?? P.z, ddx = tx - e.x, ddz = tz - e.z, dd = Math.hypot(ddx, ddz); if (dd > 3) { vx = ddx / dd * e.speed * .45; vz = ddz / dd * e.speed * .45; faceA = Math.atan2(ddx, ddz); } }
    else { e.wander.t -= dt; if (e.wander.t <= 0) { e.wander.t = 3 + Math.random() * 4; const a = Math.random() * 6.28; e.wander.x = e.home.x + Math.cos(a) * 5; e.wander.z = e.home.z + Math.sin(a) * 5; } const ddx = e.wander.x - e.x, ddz = e.wander.z - e.z, dd = Math.hypot(ddx, ddz); if (dd > 1 && !e.perch) { vx = ddx / dd * 1.6; vz = ddz / dd * 1.6; faceA = Math.atan2(ddx, ddz); } else faceA = e.ry; }
  }
  else if (e.state === 'flee') {
    const fx = e.x - P.x, fz = e.z - P.z, fl = Math.hypot(fx, fz) || 1; const s = d > 48 ? 0 : e.speed * (d < 15 ? 1.05 : .8);
    vx = fx / fl * s; vz = fz / fl * s; faceA = s ? Math.atan2(fx, fz) : Math.atan2(dx, dz);
    if (hq(e.x + vx * .5, e.z + vz * .5) < -.5 || collide(e.x + vx * .3, e.z + vz * .3, e.r)[0] !== e.x + vx * .3) { const a = Math.atan2(vx, vz) + (e.side || 1) * 1.3; vx = Math.sin(a) * s; vz = Math.cos(a) * s; e.side = e.side || (Math.random() < .5 ? 1 : -1); }
    if (d > 48 && e.t > 4) { e.t = 0; Audio.play('talk', { pitch: .7 }); }
  }
  else if (e.state === 'wind') { faceA = Math.atan2(dx, dz); ringO = .8; e.t2 -= dt; if (e.t2 <= 0) { e.state = 'charge'; e.t2 = 1.1; e.cdx = Math.sin(e.ry); e.cdz = Math.cos(e.ry); Audio.play('charge'); } }
  else if (e.state === 'charge') {
    e.t2 -= dt; vx = e.cdx * 15; vz = e.cdz * 15; faceA = Math.atan2(e.cdx, e.cdz);
    if (d < 1.4 + e.r && alive && !e.hitP) { e.hitP = true; if (hurtPlayer(boss ? 30 : 24, e.x, e.z)) { P.vx += e.cdx * 14; P.vz += e.cdz * 14; P.vy = 5; } }
    const c = collide(e.x + vx * dt, e.z + vz * dt, e.r); if (e.t2 <= 0 || Math.abs(c[0] - (e.x + vx * dt)) + Math.abs(c[1] - (e.z + vz * dt)) > .01) { e.state = 'recover'; e.t2 = 1.4; e.hitP = false; Audio.play('slam'); shock(e.x, e.y, e.z, 3, 0xffffff, .4); vx = vz = 0; }
  }
  else if (e.state === 'recover') { e.t2 -= dt; faceA = e.ry; burst(e.x, e.y + 2.6 * e.sc, e.z, 0xffd34a, Math.random() < .1 ? 1 : 0, 1, .4, .06, 0, 'star'); if (e.t2 <= 0) { e.state = 'chase'; e.cool = 1.5; } }
  else if (e.state === 'slam') { ringO = 1; e.ring.scale.setScalar(1 + (1 - e.t2 / .9) * 7); e.t2 -= dt; if (e.t2 <= 0) { e.state = 'chase'; e.cool = 3; e.ring.scale.setScalar(1); Audio.play('slam'); shock(e.x, e.y, e.z, 8, 0xffd34a, .6); if (S.shake) P.shake = .5; if (d < 8 && P.y - hq(P.x, P.z) < .6) hurtPlayer(24, e.x, e.z); } }
  else if (e.state === 'aim') {
    // lookout: red line first, then the shot
    e.t2 -= dt; ringO = .6; const o = aimAtPlayer(e, 1, 0); aim = { pitch: Math.atan2(o.vy, Math.hypot(o.vx, o.vz)) };
    e.aimPt = e.aimPt || { x: P.x, y: P.y + 1.3, z: P.z }; const lk = Math.min(1, dt * 3.5); e.aimPt.x = lerp(e.aimPt.x, P.x, lk); e.aimPt.y = lerp(e.aimPt.y, P.y + 1.3, lk); e.aimPt.z = lerp(e.aimPt.z, P.z, lk);
    if (e.laser) { _lm.set(o.ox, o.oy, o.oz); e.laser.position.copy(_lm); _v.set(e.aimPt.x, e.aimPt.y, e.aimPt.z); const L = _lm.distanceTo(_v); e.laser.scale.set(1, 1, L); e.laser.lookAt(_v); e.laser.material.opacity = .35 + (1 - e.t2 / 1.5) * .55; }
    if (e.t2 <= 0) {
      if (e.laser) e.laser.material.opacity = 0; Audio.play('enemyShot', { kind: 'rifle' }); e.state = 'chase'; e.cool = boss ? 1.8 : 3 + Math.random();
      const close = Math.hypot(e.aimPt.x - P.x, e.aimPt.y - (P.y + 1.3), e.aimPt.z - P.z) < 1.3;
      tracer(new T.Vector3(o.ox, o.oy, o.oz), new T.Vector3(e.aimPt.x, e.aimPt.y, e.aimPt.z), 0xff6a5a);
      if (close && sees(e)) hurtPlayer(boss ? 26 : 22, e.x, e.z);
      e.aimPt = null; if (boss === 'ottoline') e.blink = .01;
    }
  }
  else if (e.state === 'chase') {
    if (!alive) { e.state = 'idle'; }
    const los = d < 60 && (e.losT = (e.losT || 0) - dt, e.losT > 0 ? e.losV : (e.losT = .3, e.losV = sees(e)));
    if (e.type === 'grabber') {
      let tx = P.x, tz = P.z; const gp = state.parcel === 'dropped' && state.parcelAt; if (gp && Math.hypot(gp.x - e.x, gp.z - e.z) < d) { tx = gp.x; tz = gp.z; }
      const gx = tx - e.x, gz = tz - e.z, gd = Math.hypot(gx, gz) || 1; vx = gx / gd * e.speed; vz = gz / gd * e.speed; faceA = Math.atan2(gx, gz);
      if (gp && Math.hypot(gp.x - e.x, gp.z - e.z) < 1.2) { state.parcel = 'stolen'; state.parcelAt = null; groundParcel.visible = false; e.carry = 'parcel'; e.g.userData.parcel.visible = true; e.state = 'flee'; e.t = 0; Audio.play('alarm'); toast('A grabber snatched the parcel off the ground!'); }
      else if (d < 1.5 + e.r && e.cool <= 0 && alive) {
        e.cool = 1.3;
        if (P.iframe > 0) { }
        else if (state.parcel === 'carried' && !done('main5')) { state.parcel = 'stolen'; e.carry = 'parcel'; e.g.userData.parcel.visible = true; e.state = 'flee'; e.t = 0; Audio.play('alarm'); banner('Parcel stolen!', 'Knock out the thief to get it back'); }
        else if (state.stamps >= 5 && Math.random() < .5) { const n = Math.min(12, state.stamps); state.stamps -= n; e.carry = 'stamps'; e.loot = n; e.state = 'flee'; e.t = 0; Audio.play('coin'); toast(`A grabber pinched ${n} stamps! Knock them out to get them back.`); }
        else hurtPlayer(9, e.x, e.z);
      }
    } else if (e.type === 'slinger' || e.type === 'rook') {
      const want = boss ? 11 : 15; e.sideT = (e.sideT || 0) - dt; if (e.sideT <= 0) { e.sideT = 1.5 + Math.random() * 2; e.side = Math.random() < .5 ? -1 : 1; }
      const nx = dx / (d || 1), nz = dz / (d || 1); let fwdS = d > want + 4 ? 1 : d < want - 5 ? -.8 : 0; if (!los) fwdS = 1;
      vx = (nx * fwdS + -nz * e.side * .7) * e.speed; vz = (nz * fwdS + nx * e.side * .7) * e.speed;
      if (e.cool <= 0 && los && d < 34 && alive) {
        if (boss === 'grist') { for (let k = -1; k <= 1; k++) { const o = aimAtPlayer(e, 1, .8); const fl = Math.hypot(o.vx, o.vz), t = Math.max(.6, (o.d) / 14); const a = Math.atan2(o.vx, o.vz) + k * .25; enemyShot(o.ox, o.oy + .5, o.oz, Math.sin(a) * o.d / t, 7 + (P.y - e.y) / t, Math.cos(a) * o.d / t, 18, 'lob'); } e.cool = phase2 ? 1.7 : 2.4; Audio.play('enemyShot', { kind: 'lob' }); }
        else if (boss === 'rook') { const n = phase2 ? 7 : 5; const o = aimAtPlayer(e, 20, .3); const a0 = Math.atan2(o.vx, o.vz); for (let k = 0; k < n; k++) { const a = a0 + (k - (n - 1) / 2) * .13; enemyShot(o.ox, o.oy, o.oz, Math.sin(a) * 20, o.vy, Math.cos(a) * 20, 11); } e.cool = phase2 ? 1.3 : 1.9; Audio.play('enemyShot', { kind: 'scatter' }); if (phase2 && Math.random() < .35) e.blink = .01; }
        else { const o = aimAtPlayer(e, 18, .4); enemyShot(o.ox, o.oy, o.oz, o.vx, o.vy, o.vz, 10); e.cool = 1.6 + Math.random() * .8; Audio.play('sling'); }
        e.throwT = .3;
      }
      if (e.throwT > 0) { e.throwT -= dt; aim = { pitch: .4 }; }
      faceA = Math.atan2(dx, dz);
      if (boss === 'grist' && d < 6 && e.cool < 1 && alive) { e.state = 'slam'; e.t2 = .9; Audio.play('charge'); }
    } else if (e.type === 'brute') {
      const nx = dx / (d || 1), nz = dz / (d || 1); vx = nx * e.speed; vz = nz * e.speed; faceA = Math.atan2(dx, dz);
      if (boss === 'barnaby' && d < 7 && e.cool <= 0 && alive) { e.state = 'slam'; e.t2 = .9; Audio.play('charge'); vx = vz = 0; }
      else if (d > 5 && d < 16 && e.cool <= 0 && los && alive) { e.state = 'wind'; e.t2 = boss ? .55 : .75; vx = vz = 0; }
      else if (d < 2 + e.r && e.cool <= 0 && alive) { e.cool = 1.6; hurtPlayer(boss ? 20 : 16, e.x, e.z); Audio.play('slam'); }
    } else if (e.type === 'lookout') {
      if (!e.perch) { const want = boss ? 22 : 26, nx = dx / (d || 1), nz = dz / (d || 1); let s = d > want + 8 || !los ? 1 : d < want - 8 ? -.9 : 0; vx = nx * s * e.speed; vz = nz * s * e.speed; }
      faceA = Math.atan2(dx, dz); aim = { pitch: 0 };
      if (e.cool <= 0 && los && d < 70 && alive) { e.state = 'aim'; e.t2 = boss ? 1.1 : 1.5; Audio.play('target'); }
    }
  }
  // Ottoline and Rook vanish in smoke and reappear somewhere else
  if (e.blink && e.alive) {
    puff(e.x, e.y + 1.2, e.z, 14, 0x6a6a7a, .8); Audio.play('smoke'); const c = Enc.cur ? ENC[Enc.cur].center() : { x: e.x, z: e.z };
    for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, r = 10 + Math.random() * 10, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; if (hq(x, z) > .5 && collide(x, z, 1)[0] === x && Math.hypot(x - P.x, z - P.z) > 8) { e.x = x; e.z = z; break; } }
    e.blink = 0; e.state = 'chase'; e.cool = .8; puff(e.x, hq(e.x, e.z) + 1.2, e.z, 14, 0x6a6a7a, .8); if (e.laser) e.laser.material.opacity = 0;
  }
  if (e.stun > 0) vx = vz = 0;
  if (!e.perch && (vx || vz)) moveEnemy(e, vx, vz, dt); else e.spd = 0;
  if (!e.perch) e.y = Math.max(hq(e.x, e.z), -.6);
  e.ry += angDiff(e.ry, faceA) * Math.min(1, dt * (e.state === 'charge' ? 2 : 9));
  e.g.position.set(e.x, e.y, e.z); e.g.rotation.y = e.ry;
  const sc = e.sc * (e.flash > 0 ? 1.08 : 1); e.g.scale.setScalar(sc);
  e.ring.material.opacity = lerp(e.ring.material.opacity, ringO, .3);
  if (e.state !== 'aim' && e.laser) e.laser.material.opacity = 0;
  e.leanK = damp(e.leanK || 0, e.state === 'charge' ? .35 : 0, 8, dt);
  animPerson(e.g, e.spd || 0, e.anim, aim || (e.type === 'brute' ? { pitch: .3, both: true } : null), { dt, lean: e.leanK });
}
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i], p = s.m.position; s.life -= dt; if (s.kind === 'lob') s.vy -= 14 * dt;
    const ox = p.x, oy = p.y, oz = p.z; p.x += s.vx * dt; p.y += s.vy * dt; p.z += s.vz * dt; s.m.rotation.x += dt * 8;
    let gone = s.life <= 0;
    const hit = Math.hypot(p.x - P.x, (p.y - (P.y + 1.1)) * .8, p.z - P.z) < (s.kind === 'lob' ? 1.1 : .75);
    if (hit && P.dead <= 0) { if (hurtPlayer(s.dmg, ox - s.vx, oz - s.vz)) burst(p.x, p.y, p.z, s.kind === 'lob' ? 0xff8a3a : 0xc07aff, 8, 3, .35, .1); gone = true; if (s.kind === 'lob') shock(p.x, hq(p.x, p.z), p.z, 3.5, 0xff8a3a, .5); }
    else if (p.y < hq(p.x, p.z) || segBlock(ox, oy, oz, p.x, p.y, p.z) < Infinity) {
      gone = true; burst(p.x, p.y, p.z, s.kind === 'lob' ? 0xff8a3a : 0xc07aff, 6, 2.5, .3, .08);
      if (s.kind === 'lob') { shock(p.x, hq(p.x, p.z), p.z, 3.5, 0xff8a3a, .5); Audio.play('slam'); if (Math.hypot(p.x - P.x, p.z - P.z) < 3.2) hurtPlayer(s.dmg * .7, p.x, p.z); }
    }
    if (gone) { scene.remove(s.m); shots.splice(i, 1); }
  }
}

/* ---------------- Roaming patrols and camps ---------------- */
let roamT = 25;
function updateRoamers(dt) {
  const roamers = enemies.filter(e => !e.enc && e.camp == null && !e.boss);
  for (const e of roamers) if (e.alive && !e.carry && Math.hypot(e.x - P.x, e.z - P.z) > 135) removeEnemy(e);
  if (Enc.cur || !done('main1') || done('main5') && Math.random() < .5 * dt) return;
  roamT -= dt; if (roamT > 0) return; roamT = 38 + Math.random() * 30;
  if (Math.hypot(P.x - VILLAGE.x, P.z - VILLAGE.z) < 70 || roamers.filter(e => e.alive).length >= 4) return;
  const reg = regionAt(P.x, P.z), group = { meadow: ['grabber', 'slinger'], snow: ['grabber', 'lookout', 'grabber'], ruins: ['slinger', 'brute', 'grabber'], coast: ['grabber', 'slinger', 'slinger'], peak: ['brute', 'lookout', 'slinger'] }[reg] || ['grabber', 'slinger'];
  for (let k = 0; k < 12; k++) {
    const a = P.yaw + Math.PI + (Math.random() - .5) * 2.4, r = 48 + Math.random() * 18, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
    if (hq(x, z) < 1 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 60 || Math.abs(x) > SIZE / 2 - 12 || Math.abs(z) > SIZE / 2 - 12) continue;
    group.forEach((t, i) => { const e = spawnEnemy(t, x + (i - 1) * 2.2, z + (i % 2) * 2, { state: 'patrol' }); e.tx = P.x; e.tz = P.z; });
    break;
  }
}
function updateCamps() {
  if (Enc.cur || Enc.cool > 0 || P.dead > 0) return;
  CAMPS.forEach((c, i) => { const s = state.camps[i]; if (s && s.cleared) return; if (Math.hypot(P.x - c.x, P.z - c.z) < 30) { startEnc('camp' + i); banner(c.name, 'A Rookery camp. Clear it and open the lockbox'); } });
}
function openLockbox(i) {
  const c = CAMPS[i]; state.camps[i] = { ...(state.camps[i] || {}), cleared: true, opened: true }; c.box.lid.rotation.x = -1.2;
  state.stamps += 25; if (state.weapons.scatter) state.res.scatter = Math.min(WEAPONS.scatter.resMax, state.res.scatter + 12); if (state.weapons.rifle) state.res.rifle = Math.min(WEAPONS.rifle.resMax, state.res.rifle + 5);
  state.tonics = Math.min(5, state.tonics + 1); Audio.play('coin'); burst(c.box.x, hq(c.box.x, c.box.z) + 1, c.box.z, 0xffd34a, 16, 4, .8, .12, -6, 'star');
  addRP(RP.camp, 'camp cleared'); toast(`Lockbox opened: +25 stamps, a tonic and ammo. Stolen letters will find their way home. (${Object.values(state.camps).filter(x => x.opened).length}/4 camps)`); autosave();
}

/* ---------------- People, pup and interactions ---------------- */
function faceEachOther(n) { n.g.rotation.y = Math.atan2(P.x - n.x, P.z - n.z); P.ry = Math.atan2(n.x - P.x, n.z - P.z); hero.rotation.y = P.ry; }
function talkTargets() { const s = new Set(); for (const id of Object.keys(state.quests)) { const st = stageOf(id); if (st && st.talk) s.add(st.talk); } if (done('main1') && !qs('camps')) s.add('tamsin'); return s; }
function nearestInteract() {
  if (!inGame || P.dead > 0) return null; let best = null, bd = 3;
  for (const n of npcs) { if (n.hidden) continue; const d = Math.hypot(n.x - P.x, n.z - P.z); if (d < bd) { bd = d; best = { text: 'Talk to ' + n.name, go: () => talkTo(n.id) }; } }
  const pup = world.pup; if (pup && !pup.follow && !pup.home) { const d = Math.hypot(pup.x - P.x, pup.z - P.z); if (d < bd) { bd = d; best = { text: 'Pet Biscuit', go: () => petPup() }; } }
  CAMPS.forEach((c, i) => { const s = state.camps[i]; if (s && s.cleared && !s.opened) { const d = Math.hypot(c.box.x - P.x, c.box.z - P.z); if (d < bd + .5) { bd = d; best = { text: 'Open the lockbox', go: () => openLockbox(i) }; } } });
  if (world.rookNpc) { const r = world.rookNpc, d = Math.hypot(r.x - P.x, r.z - P.z); if (d < bd) { bd = d; best = { text: 'Talk to Rook Corvin', go: () => say('rook', done('main5') ? (state.ending === 'mercy' ? ["I'm going. Really. I hear the bakery in Thimblewick needs someone to knead the dough.", "Thank you, courier. Nobody ever gave me a second chance before."] : ["..."]) : ["Go on. Take it to the old man. You won."]) }; } }
  return best;
}
function doInteract() { const it = nearestInteract(); if (it) { Audio.play('ui'); it.go(); } }
function petPup() {
  const p = world.pup; Audio.play('talk', { pitch: 2 }); burst(p.x, hq(p.x, p.z) + 1, p.z, 0xff8fb0, 6, 2, .8, .1, 1);
  if (at('pup', 0)) { p.follow = true; toast('Biscuit wags and trots after you. Take him home to Kip.'); }
  else toast('Biscuit wags his tail happily.');
}
function updatePeople(dt, t) {
  const marks = talkTargets();
  for (const n of npcs) {
    const d = Math.hypot(n.x - P.x, n.z - P.z); n.mark.visible = marks.has(n.id); n.mark.rotation.y += dt * 2; n.mark.position.y = 3.6 / (n.look.scale || 1) + Math.sin(t * 3) * .1;
    n.tag.visible = d < 14; if (d > 70) continue;
    if (d < 5 && !dlg) n.g.rotation.y += angDiff(n.g.rotation.y, Math.atan2(P.x - n.x, P.z - n.z)) * Math.min(1, dt * 4);
    n.t += dt; const talking = dlg && dlg.speaker === n.id; animPerson(n.g, 0, n.t, null, { dt, look: d < 9 ? lookAngle(n.g, P.x, P.z) : undefined, talk: talking && dlg.typing });
  }
  // townsfolk
  for (const f of world.folk || []) {
    f.t += dt; const fear = enemies.some(e => e.alive && e.state !== 'idle' && Math.hypot(e.x - f.x, e.z - f.z) < 14);
    if (fear) { f.tx = VILLAGE.x + (f.x - VILLAGE.x) * .3; f.tz = VILLAGE.z + (f.z - VILLAGE.z) * .3; f.wait = 0; }
    const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz), sp = fear ? 5 : 1.5;
    if (d < .5) { f.wait -= dt; if (f.wait <= 0) { const a = Math.random() * 6.28, r = 4 + Math.random() * 18; f.tx = VILLAGE.x + Math.cos(a) * r; f.tz = VILLAGE.z + Math.sin(a) * r; f.wait = 2 + Math.random() * 6; if (hq(f.tx, f.tz) < .5) { f.tx = f.x; f.tz = f.z; } } animPerson(f.g, 0, f.t, null, { dt }); }
    else { let nx = f.x + dx / d * sp * dt, nz = f.z + dz / d * sp * dt; [nx, nz] = collide(nx, nz, .4); if (Math.hypot(nx - f.x, nz - f.z) < sp * dt * .3) { f.tx = f.x; f.tz = f.z; } f.x = nx; f.z = nz; f.g.rotation.y += angDiff(f.g.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 6); animPerson(f.g, sp, f.t, null, { dt }); }
    f.g.position.set(f.x, hq(f.x, f.z), f.z);
  }
  // Biscuit the pup
  const p = world.pup; if (p) {
    p.t += dt; let tx = p.x, tz = p.z, sp = 0;
    if (p.follow) { const f = fwd(); tx = P.x - f.x * 2 + Math.sin(p.t) * .5; tz = P.z - f.z * 2; }
    else if (p.home) { tx = NPCS.kip.where.x + 1.5 + Math.sin(p.t * .4) * 2; tz = NPCS.kip.where.z + 1.5 + Math.cos(p.t * .4) * 2; }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (p.follow && d > 40) { p.x = P.x - 2; p.z = P.z - 2; }
    if (d > .4) { sp = Math.min(p.follow ? 11 : 3, d * 2.5); let nx = p.x + dx / d * sp * dt, nz = p.z + dz / d * sp * dt; [nx, nz] = collide(nx, nz, .3); p.x = nx; p.z = nz; p.g.rotation.y += angDiff(p.g.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 8); }
    p.g.position.set(p.x, hq(p.x, p.z), p.z); const u = p.g.userData; u.tail.rotation.z = Math.sin(p.t * 14) * .6;
    u.legs.forEach((l, i) => l.rotation.x = Math.sin(p.t * 14 + i * 1.6) * Math.min(.7, sp * .1)); p.tag.visible = Math.hypot(p.x - P.x, p.z - P.z) < 10;
  }
  if (world.rookNpc) { const r = world.rookNpc; r.g.rotation.y += angDiff(r.g.rotation.y, Math.atan2(P.x - r.x, P.z - r.z)) * Math.min(1, dt * 3); animPerson(r.g, 0, t, null, { dt, look: lookAngle(r.g, P.x, P.z) }); }
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; p.t += dt; const gy = hq(p.x, p.z) + .7;
    if (p.vy) { p.vy -= 14 * dt; p.y += p.vy * dt; if (p.y <= gy) { p.y = gy; p.vy = 0; } }
    p.g.position.set(p.x, p.y + (p.vy ? 0 : Math.sin(p.t * 2.5) * .12), p.z); p.g.rotation.y += dt * 1.8;
    if (p.life) { p.life -= dt; if (p.life <= 0) { removePickup(p); continue; } }
    const d = Math.hypot(p.x - P.x, p.z - P.z); if (P.dead > 0) continue;
    if (d < 6 && (p.kind === 'stamp' || p.kind === 'ammo') && !p.vy) { p.x += (P.x - p.x) * Math.min(1, dt * 4); p.z += (P.z - p.z) * Math.min(1, dt * 4); }
    if (d < 1.4 && Math.abs(p.y - (P.y + .7)) < 2.5) collect(p);
  }
}
function collect(p) {
  const k = p.kind;
  if (k === 'stamp') { state.stamps += p.amt; Audio.play('coin'); dmgNum(P.x, P.y + 2.4, P.z, '+' + p.amt, 'gold'); }
  else if (k === 'ammo') { let got = false; if (state.weapons.scatter && state.res.scatter < WEAPONS.scatter.resMax) { state.res.scatter = Math.min(WEAPONS.scatter.resMax, state.res.scatter + 6); got = true; } if (state.weapons.rifle && state.res.rifle < WEAPONS.rifle.resMax) { state.res.rifle = Math.min(WEAPONS.rifle.resMax, state.res.rifle + 3); got = true; } if (!got) state.stamps += 3; Audio.play('pickup'); }
  else if (k === 'tonic') { if (state.tonics < 5) { state.tonics++; toast('+1 tonic'); } else { state.stamps += 8; toast('Tonic pouch full: +8 stamps'); } Audio.play('pickup'); }
  else { if (p.id) state.got[p.id] = true; if (k === 'kite') state.got.kite = true; if (k === 'shell' || k === 'page') addRP(RP.find, 'found'); Audio.play('quest'); toast('Found: ' + PICK[k].txt + (k === 'shell' ? ` (${shellCount()}/5)` : k === 'page' ? ` (${pageCount()}/4)` : '')); autosave(true); }
  burst(p.x, p.y, p.z, PICK[k].c, 8, 3, .5, .1, -4); removePickup(p);
}

/* ---------------- Day, night and weather ---------------- */
function nightness() { const h = state.time / 60; if (h < 5 || h > 20.5) return 1; if (h < 7) return 1 - (h - 5) / 2; if (h > 18.5) return (h - 18.5) / 2; return 0; }
const COL = { dayTop: new T.Color(0x3f8fe0), dayHor: new T.Color(0xcdeaf5), duskTop: new T.Color(0x5a6ac0), duskHor: new T.Color(0xffb98a), nightTop: new T.Color(0x0a1430), nightHor: new T.Color(0x2a3a6a),
  fogDay: new T.Color(0xbfe3f2), fogDusk: new T.Color(0xeab9a0), fogNight: new T.Color(0x1e2c4c), snowFog: new T.Color(0xe4eef6), ruinFog: new T.Color(0xc4e2c8), sunDay: new T.Color(0xfff0d0), sunDusk: new T.Color(0xffa860), moon: new T.Color(0x8aa8ff) };
const regionFog = new T.Color(), tmpF = new T.Color();
function environment(dt, t) {
  const h = state.time / 60, n = nightness(), dusk = Math.max(0, 1 - Math.abs(h - 19) / 1.6) + Math.max(0, 1 - Math.abs(h - 6) / 1.4);
  const a = (h - 6) / 12 * Math.PI, el = Math.sin(a), day = el > -.05;
  const sd = day ? new T.Vector3(Math.cos(a) * .7, Math.max(.12, el), .45) : new T.Vector3(-Math.cos(a) * .5, .55, -.4); sd.normalize();
  skyU.sunDir.value.copy(sd);
  skyU.top.value.copy(COL.dayTop).lerp(COL.duskTop, Math.min(1, dusk)).lerp(COL.nightTop, n);
  skyU.hor.value.copy(COL.dayHor).lerp(COL.duskHor, Math.min(1, dusk)).lerp(COL.nightHor, n);
  skyU.sunCol.value.copy(day ? COL.sunDay : COL.moon).lerp(COL.sunDusk, day ? Math.min(1, dusk) : 0);
  const reg = regionAt(P.x, P.z); regionFog.copy(reg === 'snow' || reg === 'peak' ? COL.snowFog : reg === 'ruins' ? COL.ruinFog : COL.fogDay);
  tmpF.copy(regionFog).lerp(COL.fogDusk, Math.min(1, dusk) * .7).lerp(COL.fogNight, n); scene.fog.color.lerp(tmpF, Math.min(1, dt * 2));
  const far = Q.fog * (reg === 'snow' || reg === 'peak' ? .75 : 1) * (1 - n * .35); scene.fog.far = lerp(scene.fog.far, far, Math.min(1, dt)); scene.fog.near = scene.fog.far * .18;
  sun.color.copy(skyU.sunCol.value); sun.intensity = day ? 3.1 * Math.min(1, el * 3 + .25) : .55; hemi.intensity = lerp(1.5, .5, n);
  hemi.color.setHex(n > .5 ? 0x5a70b0 : 0xd6ecff);
  sun.position.set(P.x + sd.x * 120, P.y + sd.y * 120, P.z + sd.z * 120); sun.target.position.set(P.x, P.y, P.z);
  renderer.toneMappingExposure = lerp(1.08, .95, n);
  M.win.emissiveIntensity = n * 1.6; plazaLight.intensity = n * 900;
  // nearest campfire
  let fbest = null, fd = 1e9; for (const f of world.fires || []) { const d = Math.hypot(f.x - P.x, f.z - P.z); if (d < fd) { fd = d; fbest = f; } }
  if (fbest && fd < 40) { fireLight.position.set(fbest.x, fbest.y + 1, fbest.z); fireLight.intensity = (120 + n * 500) * (1 + Math.sin(t * 17) * .1 + Math.sin(t * 7) * .08); } else fireLight.intensity = 0;
  if (P.flash > 0) { P.flash -= dt; if (P.flash <= 0) flashLight.intensity = 0; }
  sky.position.copy(camera.position);
  // water
  if (world.water && Math.hypot(P.x, P.z) > -1) { const pa = world.water.geometry.attributes.position, b = world.waterBase; for (let i = 0; i < pa.count; i++) { const x = b[i * 3], z = b[i * 3 + 2]; pa.array[i * 3 + 1] = Math.sin(x * .05 + t * 1.1) * .12 + Math.cos(z * .07 + t * .8) * .1; } pa.needsUpdate = true; }
  for (const c of clouds) { c.position.x += dt * 2.2; if (c.position.x > 400) c.position.x = -400; }
  for (const f of anims) f(dt, t);
  if (world.bell && world.bellSwing > 0) { world.bellSwing -= dt; world.bell.rotation.z = Math.sin(t * 5) * Math.min(.5, world.bellSwing * .1); }
  // particles near the camera
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, snowy = reg === 'snow' || reg === 'peak';
  fx.snow.visible = snowy; if (snowy) { const pa = fx.snow.geometry.attributes.position; for (let i = 0; i < fx.snowD.length; i++) { const s = fx.snowD[i]; s[1] -= dt * 2.2 * s[3]; s[0] += Math.sin(t + i) * dt * .6; if (s[1] < -6) s[1] += 40; pa.array[i * 3] = cx + ((s[0] - cx * .0) % 80 + 120) % 80 - 40; pa.array[i * 3 + 1] = cy - 8 + s[1]; pa.array[i * 3 + 2] = cz + (s[2] % 80 + 120) % 80 - 40; } pa.needsUpdate = true; }
  fx.motes.visible = !snowy; if (!snowy) { fx.motes.material.color.setHex(n > .4 ? 0xd8ff7a : 0xfff2b0); fx.motes.material.opacity = n > .4 ? .95 : .5; const pa = fx.motes.geometry.attributes.position; for (let i = 0; i < fx.moteD.length; i++) { const m = fx.moteD[i]; const x = P.x + ((m[0] + Math.sin(t * .3 + m[3]) * 3) % 70 + 105) % 70 - 35, z = P.z + ((m[2] + Math.cos(t * .27 + m[3]) * 3) % 70 + 105) % 70 - 35; pa.array[i * 3] = x; pa.array[i * 3 + 1] = hq(x, z) + m[1] + Math.sin(t * 1.3 + m[3]) * .4; pa.array[i * 3 + 2] = z; } pa.needsUpdate = true; }
  const src = (world.chimneys || []).concat((world.fires || []).map(f => new T.Vector3(f.x, f.y, f.z))).filter(v => Math.abs(v.x - P.x) + Math.abs(v.z - P.z) < 90);
  { const pa = fx.smoke.geometry.attributes.position; for (let i = 0; i < fx.smokeD.length; i++) { const s = fx.smokeD[i]; s[3] += dt; if (s[3] > 6) s[3] = 0; const c = src[i % Math.max(1, src.length)]; if (!c) { pa.array[i * 3 + 1] = -99; continue; } const k = s[3]; pa.array[i * 3] = c.x + Math.sin(i * 7.1) * .4 + k * .6; pa.array[i * 3 + 1] = c.y + k * 1.4; pa.array[i * 3 + 2] = c.z + Math.cos(i * 3.3) * .4 + k * .3; } pa.needsUpdate = true; }
}
function updateFx(dt) {
  updateFlash(dt);
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { scene.remove(p.m); partPool.push(p.m); parts.splice(i, 1); continue; } p.vy += p.grav * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; const k = p.life / p.max; p.m.material.opacity = Math.min(1, k * 1.5); p.m.scale.setScalar(p.size * (p.grav > 0 ? 2 - k : .4 + k * .6)); p.m.rotation.x += dt * 4; }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.life; r.m.scale.setScalar(.5 + k * r.maxR); r.m.material.opacity = 1 - k; if (k >= 1) { scene.remove(r.m); r.m.geometry.dispose(); rings.splice(i, 1); } }
  for (let i = tracers.length - 1; i >= 0; i--) { const tr = tracers[i]; tr.t -= dt; tr.l.material.opacity = Math.max(0, tr.t / .09); if (tr.t <= 0) { scene.remove(tr.l); tr.l.geometry.dispose(); tracers.splice(i, 1); } }
  const W = innerWidth, H = innerHeight;
  updateBubbles(dt, W, H, (x, y, z) => _pv.set(x, y, z).project(camera));
  for (let i = nums.length - 1; i >= 0; i--) { const n = nums[i]; n.t += dt; _pv.set(n.x, n.y + n.t * 1.4, n.z).project(camera); if (n.t > 1 || _pv.z > 1) { n.el.remove(); nums.splice(i, 1); continue; } n.el.style.transform = `translate(${(_pv.x * .5 + .5) * W}px,${(-_pv.y * .5 + .5) * H}px) translate(-50%,-50%)`; n.el.style.opacity = 1 - n.t * n.t; }
  if (hitmT > 0) { hitmT -= dt; if (hitmT <= 0) $('hitm').style.opacity = 0; }
  const v = $('vign'); if (+v.style.opacity > 0) v.style.opacity = Math.max(0, +v.style.opacity - dt * 1.2) + (state.hp < maxHp() * .3 && inGame ? .25 : 0) * 0;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('on'); }
}

/* ---------------- Camera ---------------- */
const camTarget = new T.Vector3();
function updateCamera(dt) {
  const rifleScope = inGame && aimHeld && state.cur === 'rifle' && P.dead <= 0 && P.roll <= 0 && !paused;
  P.scoped = rifleScope; P.aimK = lerp(P.aimK, aimHeld && inGame && !rifleScope ? 1 : 0, Math.min(1, dt * 10));
  $('scope').style.opacity = rifleScope ? 1 : 0; $('xh').style.opacity = rifleScope ? 0 : 1;
  const fov = rifleScope ? WEAPONS.rifle.zoom : S.fov * (1 - P.aimK * .22);
  if (Math.abs(camera.fov - fov) > .05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 14)); camera.updateProjectionMatrix(); }
  const cp = Math.cos(P.pitch), dir = { x: Math.sin(P.yaw) * cp, y: Math.sin(P.pitch), z: Math.cos(P.yaw) * cp }, rx = -Math.cos(P.yaw), rz = Math.sin(P.yaw);
  P.camY = P.camY === undefined || Math.abs(P.camY - P.y) > 6 ? P.y : damp(P.camY, P.y, P.ground ? 14 : 7, dt);
  const hx = P.x, hy = P.camY + 1.85, hz = P.z;
  if (rifleScope) { camera.position.set(hx + rx * .1, hy + .3, hz + rz * .1); }
  else {
    const want = lerp(4.3, 2.4, P.aimK), sh = lerp(.75, .85, P.aimK), ox = hx + rx * sh, oz = hz + rz * sh, oy = hy + .25;
    let dist = want; const tx = ox - dir.x * want, ty = oy - dir.y * want, tz = oz - dir.z * want;
    const b = segBlock(ox, oy, oz, tx, ty, tz); if (b < dist) dist = Math.max(.6, b - .3);
    for (let s = .5; s <= dist; s += .5) { const x = ox - dir.x * s, y = oy - dir.y * s, z = oz - dir.z * s; if (y < hq(x, z) + .35) { dist = Math.max(.6, s - .4); break; } }
    P.camD = dist < P.camD ? dist : lerp(P.camD, dist, Math.min(1, dt * 4));
    camera.position.set(ox - dir.x * P.camD, Math.max(oy - dir.y * P.camD, hq(ox - dir.x * P.camD, oz - dir.z * P.camD) + .35), oz - dir.z * P.camD);
  }
  if (P.shake > 0) { P.shake = Math.max(0, P.shake - dt * 1.6); const s = P.shake * P.shake * 1.1 + P.shake * .12; camera.position.x += (Math.sin(gT * 53) + Math.sin(gT * 31) * .6) * s * .5; camera.position.y += (Math.sin(gT * 47 + 1) + Math.sin(gT * 23) * .6) * s * .5; }
  camTarget.set(camera.position.x + dir.x * 10, camera.position.y + dir.y * 10, camera.position.z + dir.z * 10); camera.lookAt(camTarget);
  // crosshair: red over a Rookery member
  camera.getWorldDirection(_d); let over = false; for (const e of enemies) { if (!e.alive) continue; if (raySphere(camera.position, _d, e.x, e.y + 1.4 * e.sc, e.z, e.r * 1.6 + .2) < WEAPONS[state.cur].range) { over = true; break; } }
  const xh = $('xh'); xh.classList.toggle('enemy', over); const spr = WEAPONS[state.cur].spread * (aimHeld ? .35 : 1) * (P.sp > 2 ? 1.7 : 1); xh.style.transform = `scale(${1 + spr * 9 + P.kick})`; P.kick = Math.max(0, P.kick - dt * 1.5);
}
function titleCamera(t) { const a = t * .05; camera.position.set(VILLAGE.x + Math.sin(a) * 40, hq(VILLAGE.x, VILLAGE.z) + 16, VILLAGE.z + Math.cos(a) * 40); camTarget.set(VILLAGE.x, hq(VILLAGE.x, VILLAGE.z) + 4, VILLAGE.z - 4); camera.lookAt(camTarget); if (Math.abs(camera.fov - S.fov) > .1) { camera.fov = S.fov; camera.updateProjectionMatrix(); } }

/* ---------------- Main loop ---------------- */
let gT = 0, qT = 0, hudT = 0;
function step(dt) {
  gT += dt; WIND.value = gT;
  const live = inGame && !paused;
  if (live) {
    state.stats.time += dt;
    state.time += dt * 1440 / (S.dayLen * 60); if (state.time >= 1440) { state.time -= 1440; state.day++; }
    P.fireCd -= dt; if (P.reload > 0) { P.reload -= dt; if (P.reload <= 0) finishReload(); }
    if (fireHeld && state.cur !== 'rifle' && P.fireCd <= 0 && !touchOn || fireHeld && touchOn && P.fireCd <= 0) fire();
    playerUpdate(dt);
    for (let i = enemies.length - 1; i >= 0; i--) { const e = enemies[i]; if (e.alive && Math.hypot(e.x - P.x, e.z - P.z) > 150 && !e.enc) continue; enemyUpdate(e, dt); }
    updateShots(dt); updateEnc(dt); updatePickups(dt); updateTargets(dt); updateRoamers(dt); updateCamps();
    if (state.parcel === 'stolen' && !enemies.some(e => e.alive && e.carry === 'parcel')) { state.parcel = 'carried'; }
    qT -= dt; if (qT <= 0) { qT = .25; checkQuests(); }
    const fighting = enemies.some(e => e.alive && (e.state !== 'idle' && e.state !== 'patrol' && e.state !== 'guard') && Math.hypot(e.x - P.x, e.z - P.z) < 50);
    Audio.combatTarget = Enc.cur || fighting ? 1 : 0;
    if (!fighting && !Enc.cur) autosave(true);
    checkPromo(dt, !fighting && !Enc.cur);
    if (Math.hypot(P.x - grass.cx, P.z - grass.cz) > Q.bladeR * .18) layGrass(P.x, P.z);
  }
  if (inGame && !live && P.dead > 0 && !overlay) playerUpdate(dt);
  typeDialog(dt);
  if (inGame) updatePeople(live ? dt : 0, gT);
  environment(dt, gT); updateFx(dt);
  if (inGame) { updateCamera(dt); hudT -= dt; if (hudT <= 0) { hudT = .1; updateHud(); } TitleArt.off(); } else { titleCamera(gT); TitleArt.frame(dt); }
  Audio.update(regionAt(P.x, P.z), nightness() > .5, clamp(1 - (hq(P.x, P.z) - .5) / 6, 0, 1) * (regionAt(P.x, P.z) === 'coast' ? 1 : .3), dt);
}
let last = performance.now(), fpsN = 0, fpsT = 0, loopErr = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
  try { step(dt); if (inGame) renderer.render(scene, camera); }
  catch (e) { console.error(e); if (!loopErr++) toast('Something went wrong: ' + e.message); }
  fpsN++; fpsT += dt; if (fpsT > .5) { if (S.fps) $('fps').textContent = Math.round(fpsN / fpsT) + ' fps'; fpsN = 0; fpsT = 0; }
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
// run the game while paused in the background tab only lightly
addEventListener('beforeunload', () => autosave());
document.addEventListener('visibilitychange', () => { if (document.hidden) { autosave(); if (inGame && !overlay && !dlg && $('ending').classList.contains('hide')) openPause(); } });

/* ---------------- Boot ---------------- */
function boot() {
  buildStructures(); buildTerrain(); buildVegetation(); buildGrass(); buildParticles(); buildNPCs(); buildHero(); scene.add(groundParcel);
  P.y = hq(P.x, P.z); layGrass(P.x, P.z); drawMapImage(); applySettings(); showWeapon();
  hero.visible = true; hide('loading'); showTitle(); Cloud.detect(); $('ver').textContent = 'Version 3.0 · Courier\'s Run'; Voice.init();
  requestAnimationFrame(t => { last = t; loop(t); });
}
// a small window for automated tests
window.__wayfern = { get state() { return state; }, P, enemies, npcs, pickups, shots, world, ENC, Enc, CAMPS, QUESTS, SPOTS, S, Trial, step, startNewGame, talkTo, choose, nextLine, get dlg() { return dlg; }, get overlay() { return overlay; }, get inGame() { return inGame; }, get paused() { return paused; },
  fire, swapTo, startReload, hitEnemy, knockOut, spawnEnemy, startEnc, endEnc, advance, startQuest, finishGame, hitTarget, serialize, applySave, saveSlot, loadSlot, readSave, openSettings, openSaves, openJournal, openMap, openBag, openShop, openPause, closeOverlay, handleKey, doInteract, nearestInteract, collect, keys, nightness, openLockbox, applySettings, rebindKey, get rebinding() { return rebinding; },
  setAim(v) { aimHeld = v; }, setFire(v) { fireHeld = v; }, pose(x, z, yaw, pitch) { P.x = x; P.z = z; P.y = hq(x, z); if (yaw !== undefined) P.yaw = yaw; if (pitch !== undefined) P.pitch = pitch; }, render() { renderer.render(scene, camera); }, renderer, scene, camera, hq, addRP, RANKS, rankBonus, maxHp, promoQueue, showTitle, get hero() { return hero; }, hurtPlayer, useTonic, roll, jump, castShot, shotOrigin, lineOfSight, segBlock, terrainHit, sees };
setTimeout(boot, 30);
})();
