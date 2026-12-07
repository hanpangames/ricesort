// Rice Sort sounds, all synthesized with Web Audio (no sound files).
// - rustle: many tiny noise ticks plus a soft hiss, louder the more grain movement there is
// - tap: a soft, muffled touch when a chopstick reaches the table
// - landings: grains of a new wave hitting the table (ticks again, so a pour sounds like a pour)
// - chime: a soft two-note bell when everything is sorted
// Browsers only allow audio after a click or key press, so init() is called from the Start button.
window.RiceSound = (() => {
  'use strict';
  let ac = null, master = null, bed = null, bedGain = null, bedFilter = null, noise = null;
  // Storage can be blocked (embedded on another site such as itch.io with third-party storage off):
  // then the mute setting just isn't remembered, instead of the game failing to start.
  let muted = false;
  try { muted = localStorage.getItem('riceSortMuted') === '1'; } catch (e) {}
  const VOLUME = 0.7;
  let tickBudget = 0; // fractional ticks carried over between frames

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ac.destination);

    // one second of white noise, reused by every sound
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // soft continuous hiss under the ticks, opened up while grains slide
    bed = ac.createBufferSource(); bed.buffer = noise; bed.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4200; bp.Q.value = 0.8;
    bedGain = ac.createGain(); bedGain.gain.value = 0;
    bedFilter = bp;
    bed.connect(bp).connect(bedGain).connect(master);
    bed.start();
  }

  // One grain click: a few milliseconds of high-passed noise at a random pitch and level.
  // `low` (0..1) lowers the filter so dense pushes get more body and less fizz.
  function tick(t, level, low = 0) {
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 0.6 + Math.random() * 0.9;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass';
    hp.frequency.value = (1800 + Math.random() * 2500) * (1 - 0.5 * low);
    const g = ac.createGain();
    const len = 0.004 + Math.random() * 0.01;
    g.gain.setValueAtTime(level * (0.3 + Math.random() * 0.7), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(hp).connect(g).connect(master);
    src.start(t, Math.random() * 0.9, len + 0.01);
  }

  // Called every frame with the total speed of moving grains (px/s summed) and the frame time.
  // Small pushes: a few crisp ticks (unchanged). Big pushes used to turn into a loud, bright hiss,
  // so above SMALL the sound is compressed: ticks get more numerous but each one quieter and
  // lower, and the hiss stays faint and warmer, so a big sweep sounds like a dense, soft pour.
  const SMALL = 4000;
  function rustle(energy, dt) {
    if (!ac || muted) return;
    const now = ac.currentTime;
    const big = energy > SMALL ? Math.min(1, Math.log2(energy / SMALL) / 4) : 0; // 0 small .. 1 huge (16x)
    bedGain.gain.setTargetAtTime(Math.min(0.03, energy / 150000), now, 0.08);
    bedFilter.frequency.setTargetAtTime(4200 - 2000 * big, now, 0.08);
    const rate = energy <= SMALL ? energy / 25 : SMALL / 25 + 220 * big;  // ticks per second
    const level = energy <= SMALL ? 0.05 + energy / 120000 : (0.05 + SMALL / 120000) * (1 - 0.45 * big);
    tickBudget += rate * dt;
    let n = Math.min(10, Math.floor(tickBudget));
    tickBudget -= n;
    if (tickBudget > 3) tickBudget = 3;
    for (let i = 0; i < n; i++) tick(now + Math.random() * dt, level, big);
  }

  // Grains of a wave landing on the table.
  function landed(count) {
    if (!ac || muted || count <= 0) return;
    const now = ac.currentTime;
    for (let i = 0; i < Math.min(count, 10); i++) tick(now + Math.random() * 0.03, 0.06);
  }

  // The chopstick touching the table: a soft, muffled touch rather than a clear knock. Low-passed
  // noise only (no pitched tone), quiet and a little different each time, plus a couple of faint
  // grain ticks so it blends into the rustle.
  function tap() {
    if (!ac || muted) return;
    const t = ac.currentTime;
    const src = ac.createBufferSource(); src.buffer = noise;
    src.playbackRate.value = 0.7 + Math.random() * 0.3;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + Math.random() * 300; lp.Q.value = 0.5;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.02, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(lp).connect(g).connect(master); src.start(t, Math.random() * 0.9, 0.07);
    for (let i = 0; i < 2; i++) tick(t + Math.random() * 0.02, 0.025);
  }

  // Everything sorted: two quiet bell notes.
  function chime() {
    if (!ac || muted) return;
    const t = ac.currentTime;
    [[880, 0], [1318.5, 0.09]].forEach(([f, d]) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.07, t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.9);
      o.connect(g).connect(master); o.start(t + d); o.stop(t + d + 1);
    });
  }

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('riceSortMuted', muted ? '1' : '0'); } catch (e) {}
    if (master) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ac.currentTime, 0.02);
    if (muted && bedGain) bedGain.gain.setTargetAtTime(0, ac.currentTime, 0.02);
    return muted;
  }

  return { init, rustle, landed, tap, chime, toggleMute, get muted() { return muted; } };
})();
