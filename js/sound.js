// Rice Sort sounds, all synthesized with Web Audio (no sound files).
// - rustle: many tiny noise ticks plus a soft hiss, louder the more grain movement there is
// - tap: the chopstick touching the table
// - landings: grains of a new wave hitting the table (ticks again, so a pour sounds like a pour)
// - chime: a soft two-note bell when everything is sorted
// Browsers only allow audio after a click or key press, so init() is called from the Start button.
window.RiceSound = (() => {
  'use strict';
  let ac = null, master = null, bed = null, bedGain = null, noise = null;
  let muted = localStorage.getItem('riceSortMuted') === '1';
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
    bed.connect(bp).connect(bedGain).connect(master);
    bed.start();
  }

  // One grain click: a few milliseconds of high-passed noise at a random pitch and level.
  function tick(t, level) {
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 0.6 + Math.random() * 0.9;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800 + Math.random() * 2500;
    const g = ac.createGain();
    const len = 0.004 + Math.random() * 0.01;
    g.gain.setValueAtTime(level * (0.3 + Math.random() * 0.7), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(hp).connect(g).connect(master);
    src.start(t, Math.random() * 0.9, len + 0.01);
  }

  // Called every frame with the total speed of moving grains (px/s summed) and the frame time.
  function rustle(energy, dt) {
    if (!ac || muted) return;
    const now = ac.currentTime;
    const target = Math.min(0.09, energy / 90000);
    bedGain.gain.setTargetAtTime(target, now, 0.05);
    tickBudget += Math.min(450, energy / 25) * dt;   // ticks per second grows with movement
    let n = Math.min(14, Math.floor(tickBudget));
    tickBudget -= n;
    if (tickBudget > 3) tickBudget = 3;
    for (let i = 0; i < n; i++) tick(now + Math.random() * dt, 0.05 + Math.min(0.1, energy / 120000));
  }

  // Grains of a wave landing on the table.
  function landed(count) {
    if (!ac || muted || count <= 0) return;
    const now = ac.currentTime;
    for (let i = 0; i < Math.min(count, 10); i++) tick(now + Math.random() * 0.03, 0.06);
  }

  // The chopstick touching the table: a short, dull wooden knock.
  function tap() {
    if (!ac || muted) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.05);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.1);
    const src = ac.createBufferSource(); src.buffer = noise;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500;
    const g2 = ac.createGain();
    g2.gain.setValueAtTime(0.08, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    src.connect(lp).connect(g2).connect(master); src.start(t, Math.random() * 0.9, 0.04);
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
    localStorage.setItem('riceSortMuted', muted ? '1' : '0');
    if (master) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ac.currentTime, 0.02);
    if (muted && bedGain) bedGain.gain.setTargetAtTime(0, ac.currentTime, 0.02);
    return muted;
  }

  return { init, rustle, landed, tap, chime, toggleMute, get muted() { return muted; } };
})();
