// Rice Sort: two chopsticks pushing black and white rice grains apart, top-down view.
// Physics: small position-based solver. Grains are capsules, chopsticks are tapered rods.
(() => {
  'use strict';

  const CFG = {
    grainHalf: 3.5,        // half length of the grain's core segment (px)
    grainRad: 2.2,         // capsule radius -> grain is about 11 x 4.4 px
    firstWave: 40,         // grains in the first wave
    waveStep: 20,          // each later wave brings this many more
    pileSpread: 6.5,       // landing pile radius = pileSpread * sqrt(count)
    dropHeight: 260,       // grains fall from this height (px) onto the table
    gravity: 2200,
    pourTime: 0.9,         // a wave's grains start falling spread over this many seconds
    sortedHold: 0.6,       // stay sorted this long before the next wave drops
    substeps: 8,
    maxSubsteps: 64,
    maxPairPasses: 12,     // grain-grain contacts are solved at most this often per frame (the stick still runs every substep)
    friction: 20,          // table friction: velocity decays as exp(-friction * t)
    maxSpeed: 450,         // px/s cap so a fast flick nudges grains instead of flinging them
    angFriction: 16,
    stickLength: 560,      // the whole chopstick touches the table when lowered
    stickTipHalf: 3.2,     // half width at the tip (drawn and collision)
    stickEndHalf: 9,       // half width at the back end
    stickAngle: 20 * Math.PI / 180, // fixed lean: left stick leans right (/), right stick leans left (\)
    lowerTime: 0.07,       // seconds to lower / raise
    returnTime: 0.08,      // time constant of the glide back to the rest spot after release
    maxLean: 30 * Math.PI / 180, // mobile: the trailing chopstick never leans further than this
  };

  // The version is picked from the device: a touch screen as the main pointer (phones, tablets)
  // gets the mobile version, a mouse or trackpad gets the PC version. ?mobile / ?pc in the URL
  // force one or the other.
  // Mobile version: one chopstick driven by touch. It starts upright where you touch, and its back
  // end trails behind the tip as you drag, so dragging right leans it like the PC left stick ("/")
  // and dragging left like the right one ("\").
  const query = new URLSearchParams(location.search);
  const MOBILE = query.has('mobile') || (!query.has('pc') && window.matchMedia('(pointer: coarse)').matches);
  // Screen language: Korean when the browser is set to Korean, English otherwise.
  // ?ko / ?en in the URL force one or the other.
  const KO = query.has('ko') || (!query.has('en') && /^ko\b/i.test(navigator.language || ''));
  const T = KO ? {
    black: '← 흑미', white: '백미 →',
    sorted: n => `분류 완료 ${n}`, remaining: n => `남은 쌀 ${n}`, allSorted: '다 나눴어요!',
    helpPc: '흑미는 왼쪽, 백미는 오른쪽 · 마우스 왼쪽 / 오른쪽 버튼: 왼쪽 / 오른쪽 젓가락 · R: 다시 시작 · H: 조작법 · ',
    helpMobile: '흑미는 왼쪽, 백미는 오른쪽 · 끌어서 젓가락 움직이기',
    mapPc: '<span class="l">왼쪽 버튼</span> → 왼쪽 젓가락<br><span class="r">오른쪽 버튼</span> → 오른쪽 젓가락',
    mapMobile: '화면을 누른 채 끌어서<br>젓가락을 움직이세요',
    start: '시작', resume: '계속하기', toPc: 'PC 버전으로 바꾸기', toMobile: '모바일 버전으로 바꾸기',
    restartQ: '다시 시작할까요? 탁자 위의 쌀이 모두 사라져요.', restartYes: '다시 시작',
    leaveQ: 'Rice Sort를 나갈까요? 탁자 위의 쌀이 사라져요.', leaveYes: '나가기', keepPlaying: '계속하기',
    muteOn: 'M: 소리 켜기', muteOff: 'M: 소리 끄기', soundOn: '소리 켜짐', soundOff: '소리 꺼짐', restartBtn: '다시 시작',
  } : {
    black: '← Black', white: 'White →',
    sorted: n => `Sorted ${n}`, remaining: n => `Remaining ${n}`, allSorted: 'All sorted!',
    helpPc: 'Black rice to the left, white rice to the right · Left / right mouse button: left / right chopstick · R: restart · H: controls · ',
    helpMobile: 'Black rice to the left, white rice to the right · Drag to move the chopstick',
    mapPc: '<span class="l">Left button</span> → left chopstick<br><span class="r">Right button</span> → right chopstick',
    mapMobile: 'Touch and drag<br>to move the chopstick',
    start: 'Start', resume: 'Resume', toPc: 'Switch to PC version', toMobile: 'Switch to mobile version',
    restartQ: 'Start over? All the rice on the table will be cleared.', restartYes: 'Start over',
    leaveQ: 'Leave Rice Sort? Your table will be lost.', leaveYes: 'Leave', keepPlaying: 'Keep playing',
    muteOn: 'M: sound on', muteOff: 'M: mute', soundOn: 'Sound on', soundOff: 'Sound off', restartBtn: 'Restart',
  };
  if (KO) {
    document.documentElement.lang = 'ko';
    document.getElementById('help').firstChild.textContent = T.helpPc; // keeps the #mute span after it
    document.getElementById('mapText').innerHTML = T.mapPc;
    document.getElementById('confirmNo').textContent = T.keepPlaying;
    document.getElementById('start').textContent = T.start;
    document.getElementById('mRestart').textContent = T.restartBtn;
  }

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const hudLeft = document.getElementById('remain');
  const hudSorted = document.getElementById('sorted');
  // The table is a fixed 1280 x 720 (16:9) area, scaled to fit the window, so every player
  // gets the same room and the same grain sizes. All game coordinates are in these units.
  // Mobile uses a smaller table (1280 x 720 / 1.5), so on a small phone screen everything,
  // grains and chopstick alike, is drawn 1.5x bigger. The physics is unchanged.
  const ZOOM = MOBILE ? 1.5 : 1;
  const W = Math.round(1280 / ZOOM), H = Math.round(720 / ZOOM);
  // Mobile: the chopstick tip sits this many screen px above the finger, so the finger and hand
  // don't hide it.
  const TOUCH_LIFT = 70;
  // Mobile: rice stays above FLOOR. The strip below is empty room for the finger, so the lifted
  // tip can still get under the lowest grains and pull them back up.
  const FLOOR = MOBILE ? H - 100 : H;
  let dpr = 1, dprY = 1;       // canvas pixels per game unit, across and down (screen scale x device pixel ratio)

  // Physics runs in fixed game units; only drawing is scaled. The canvas is sized and placed on
  // whole device pixels, so the browser never resamples (blurs) the finished frame.
  // Mobile plays in landscape only. Where the browser can lock the screen (Android, after Start
  // goes fullscreen) it does; otherwise, while the phone is held upright, the whole stage is
  // turned a quarter turn clockwise so the game still fills the screen sideways.
  // (a stand-in if a cached older index.html has no #stage: the game then just doesn't turn)
  const stage = document.getElementById('stage') || document.createElement('div');
  let rotated = false;
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const vw = window.innerWidth, vh = window.innerHeight;
    rotated = MOBILE && vh > vw;
    const sw = rotated ? vh : vw, sh = rotated ? vw : vh; // stage size, in its own (game-upright) frame
    stage.style.width = `${sw}px`; stage.style.height = `${sh}px`;
    stage.style.transform = rotated ? `translateX(${vw}px) rotate(90deg)` : '';
    const devW = Math.floor(sw * ratio), devH = Math.floor(sh * ratio);
    const scale = Math.min(devW / W, devH / H);
    const bw = Math.floor(W * scale), bh = Math.floor(H * scale);
    canvas.width = bw; canvas.height = bh;
    canvas.style.width = `${bw / ratio}px`; canvas.style.height = `${bh / ratio}px`;
    canvas.style.left = `${Math.floor((devW - bw) / 2) / ratio}px`;
    canvas.style.top = `${Math.floor((devH - bh) / 2) / ratio}px`;
    dpr = bw / W; dprY = bh / H;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- grains ----------
  const grains = [];   // on the table, simulated
  const falling = [];  // dropping in from above, not simulated until they land
  const INV_I = 1 / (CFG.grainHalf * CFG.grainHalf / 3 + CFG.grainRad * CFG.grainRad / 2); // rod-ish inertia, mass 1
  const LEFT = 1, RIGHT = 0;  // grain color slots: black rice goes left, white rice goes right

  // Black rice (left) and white rice (right) on a mid-gray table, so the black grains stay visible.
  const pal = {
    left: [46, 32, 42], leftShine: 'rgba(255,255,255,0.22)',     // black rice: near-black with a purple cast
    right: [244, 239, 226], rightShine: 'rgba(255,255,255,0.6)', // white rice
    label: T.black, rightLabel: T.white,
    labelColor: 'rgba(232,226,212,0.7)', rightLabelColor: 'rgba(244,239,226,0.85)',
    bgEdge: '#3f4247', bgCenter: '#686c73', page: '#2a2c30', // page = around the table
    leftTint: 'rgba(0,0,0,0.14)', rightTint: 'rgba(244,239,226,0.05)',
    line: 'rgba(255,255,255,0.3)', grainShadow: 'rgba(0,0,0,0.3)',
  };

  let wave = 0, sortedTime = 0;

  function dropWave(count, cy = Math.max(110, H * 0.28)) {
    const cx = W / 2;
    const spread = CFG.pileSpread * Math.sqrt(count);
    const reds = Math.round(count * (0.4 + Math.random() * 0.2));
    for (let i = 0; i < count; i++) {
      const r = spread * Math.sqrt(Math.random()), t = Math.random() * Math.PI * 2;
      falling.push({
        x: cx + r * Math.cos(t), y: cy + r * Math.sin(t), a: Math.random() * Math.PI,
        vx: 0, vy: 0, va: 0, px: 0, py: 0, pa: 0,
        z: CFG.dropHeight, vz: 0, delay: Math.random() * CFG.pourTime,
        color: i < reds ? LEFT : RIGHT,
        shade: 0.88 + Math.random() * 0.12,
      });
    }
  }

  function nextWave() {
    wave++;
    sortedTime = 0;
    dropWave(CFG.firstWave + CFG.waveStep * (wave - 1));
  }

  function restart() {
    grains.length = 0; falling.length = 0; wave = 0;
    nextWave();
  }

  function updateFalling(dt) {
    let landed = 0;
    for (let i = falling.length - 1; i >= 0; i--) {
      const g = falling[i];
      if (g.delay > 0) { g.delay -= dt; continue; }
      g.vz += CFG.gravity * dt; g.z -= g.vz * dt;
      if (g.z <= 0) { g.z = 0; falling.splice(i, 1); grains.push(g); landed++; }
    }
    RiceSound.landed(landed);
  }

  // A grain is sorted when its whole body is on its color's side of the center line.
  function onCorrectSide(g) {
    const ext = Math.abs(Math.cos(g.a)) * CFG.grainHalf + CFG.grainRad;
    return g.color === LEFT ? g.x + ext <= W / 2 : g.x - ext >= W / 2;
  }

  function updateWave(dt) {
    if (falling.length) { sortedTime = 0; return; }
    let wrong = 0;
    for (const g of grains) if (!onCorrectSide(g)) wrong++;
    if (wrong === 0) {
      sortedTime += dt;
      if (sortedTime >= CFG.sortedHold) { RiceSound.chime(); nextWave(); }
    } else sortedTime = 0;
  }

  // ---------- geometry ----------
  // Closest points between segments P1Q1 and P2Q2 (Ericson, Real-Time Collision Detection 5.1.9).
  const cp = { s: 0, t: 0, x1: 0, y1: 0, x2: 0, y2: 0 };
  function closestSegSeg(p1x, p1y, q1x, q1y, p2x, p2y, q2x, q2y) {
    const d1x = q1x - p1x, d1y = q1y - p1y, d2x = q2x - p2x, d2y = q2y - p2y;
    const rx = p1x - p2x, ry = p1y - p2y;
    const a = d1x * d1x + d1y * d1y, e = d2x * d2x + d2y * d2y, f = d2x * rx + d2y * ry;
    let s, t;
    if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
    else if (a <= 1e-9) { s = 0; t = clamp01(f / e); }
    else {
      const c = d1x * rx + d1y * ry;
      if (e <= 1e-9) { t = 0; s = clamp01(-c / a); }
      else {
        const b = d1x * d2x + d1y * d2y, den = a * e - b * b;
        s = den > 1e-9 ? clamp01((b * f - c * e) / den) : 0;
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = clamp01(-c / a); }
        else if (t > 1) { t = 1; s = clamp01((b - c) / a); }
      }
    }
    cp.s = s; cp.t = t;
    cp.x1 = p1x + d1x * s; cp.y1 = p1y + d1y * s;
    cp.x2 = p2x + d2x * t; cp.y2 = p2y + d2y * t;
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  // End points of a grain's core segment, written into a reusable array (no allocation in the hot loops).
  const EA = new Float64Array(4), EB = new Float64Array(4);
  function ends(g, out) {
    const ux = Math.cos(g.a) * CFG.grainHalf, uy = Math.sin(g.a) * CFG.grainHalf;
    out[0] = g.x - ux; out[1] = g.y - uy; out[2] = g.x + ux; out[3] = g.y + uy;
    return out;
  }

  // Push grain g by `depth` along normal (nx, ny) at contact point (qx, qy), with generalized inverse mass.
  function applyCorrection(g, nx, ny, qx, qy, lambda) {
    const rx = qx - g.x, ry = qy - g.y;
    g.x += nx * lambda; g.y += ny * lambda;
    g.a += (rx * ny - ry * nx) * lambda * INV_I;
  }
  function wOf(g, nx, ny, qx, qy) {
    const rn = (qx - g.x) * ny - (qy - g.y) * nx;
    return 1 + rn * rn * INV_I;
  }

  // Uniform grid so each grain only checks its neighbours (cell = largest contact distance).
  let gridHead = new Int32Array(0), gridNext = new Int32Array(0), gridCols = 0, gridRows = 0;
  const CELL = 2 * (CFG.grainHalf + CFG.grainRad);
  function buildGrid() {
    gridCols = Math.max(1, Math.ceil(W / CELL)); gridRows = Math.max(1, Math.ceil(H / CELL));
    if (gridHead.length !== gridCols * gridRows) gridHead = new Int32Array(gridCols * gridRows);
    if (gridNext.length < grains.length) gridNext = new Int32Array(grains.length * 2);
    gridHead.fill(-1);
    for (let i = 0; i < grains.length; i++) {
      const c = cellOf(grains[i]);
      gridNext[i] = gridHead[c]; gridHead[c] = i;
    }
  }
  function cellOf(g) {
    const cx = Math.min(gridCols - 1, Math.max(0, Math.floor(g.x / CELL)));
    const cy = Math.min(gridRows - 1, Math.max(0, Math.floor(g.y / CELL)));
    return cy * gridCols + cx;
  }

  function solveGrainPairs() {
    const reach = CELL, reach2 = reach * reach, n = grains.length;
    buildGrid();
    for (let i = 0; i < n; i++) {
      const A = grains[i];
      const cx = Math.min(gridCols - 1, Math.max(0, Math.floor(A.x / CELL)));
      const cy = Math.min(gridRows - 1, Math.max(0, Math.floor(A.y / CELL)));
      for (let oy = -1; oy <= 1; oy++) {
        const yy = cy + oy; if (yy < 0 || yy >= gridRows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox; if (xx < 0 || xx >= gridCols) continue;
          for (let j = gridHead[yy * gridCols + xx]; j !== -1; j = gridNext[j]) {
            if (j > i) solvePair(A, grains[j], reach2);
          }
        }
      }
    }
  }

  function solvePair(A, B, reach2) {
    const R = CFG.grainRad * 2;
    const dx = B.x - A.x, dy = B.y - A.y;
    if (dx * dx + dy * dy > reach2) return;
    const ea = ends(A, EA), eb = ends(B, EB);
    closestSegSeg(ea[0], ea[1], ea[2], ea[3], eb[0], eb[1], eb[2], eb[3]);
    let nx = cp.x2 - cp.x1, ny = cp.y2 - cp.y1;
    let d = Math.hypot(nx, ny);
    if (d >= R) return;
    if (d < 1e-6) { nx = -Math.sin(A.a); ny = Math.cos(A.a); d = 0; } else { nx /= d; ny /= d; }
    const depth = R - d;
    const mx = (cp.x1 + cp.x2) / 2, my = (cp.y1 + cp.y2) / 2; // contact point
    const w = wOf(A, nx, ny, mx, my) + wOf(B, nx, ny, mx, my);
    const lambda = depth / w;
    applyCorrection(A, -nx, -ny, mx, my, lambda);
    applyCorrection(B, nx, ny, mx, my, lambda);
  }

  // ---------- chopsticks ----------
  // Two chopsticks with fixed angles: the left one leans right ("/", back end down-left),
  // the right one leans left ("\", back end down-right). The left mouse button drives the
  // left one, the right button the right one; a stick only touches the table while held.
  // Rest spot each chopstick goes back to when released.
  function restPos(s) { return [W * (0.5 + 0.2 * s.side), H * 0.22]; }
  function makeStick(side) {
    const angle = side * CFG.stickAngle;  // side -1 = left stick, +1 = right stick, 0 = mobile stick
    const s = {
      side, x: 0, y: 0, tx: 0, ty: 0, returning: false,
      angle, ta: angle,                   // angle now, and where it is heading this frame
      trail: side === 0, bx: 0, by: 0,    // mobile stick: its angle comes from a trailing back end
      down: false, height: 1,             // height 1 = raised, 0 = touching the table
      sides: new Int8Array(0),            // which side of this stick each grain is on (see recordSides)
      cand: new Int32Array(0), nCand: 0,  // grains the stick may reach this frame (see findCandidates)
    };
    [s.x, s.y] = restPos(s); s.tx = s.x; s.ty = s.y;
    s.bx = s.x; s.by = s.y + CFG.stickLength;
    return s;
  }
  const sticks = MOBILE ? [makeStick(0)] : [makeStick(-1), makeStick(1)];
  // Mobile stick: the rod points from the tip to its back end, which is dragged behind the tip like
  // a pulled stick. Moving leans it behind the motion, and it stays leaned when you stop.
  function trailStick(s, dt) {
    // The back end never drifts back on its own: it stays where it is and is only dragged along
    // by the tip when the rod would otherwise stretch or lean past maxLean.
    const L = CFG.stickLength;
    const a = Math.max(-CFG.maxLean, Math.min(CFG.maxLean, Math.atan2(s.bx - s.tx, Math.max(1e-3, s.by - s.ty))));
    s.bx = s.tx + Math.sin(a) * L; s.by = s.ty + Math.cos(a) * L; // keep the rod its full length
    s.ta = a;
  }
  function stickDir(s) { return [Math.sin(s.angle), Math.cos(s.angle)]; }
  function touching(s) { return s.height < 0.15; }

  // Which side of the chopstick each grain is on, taken before the stick moves this substep.
  // A grain is always pushed back to that side, so a fast sweep can never pass through it.
  // Grains the stick can reach this frame: inside the band the rod sweeps from (fx, fy) to its
  // target, plus a margin for grains that get pushed along. Only these are checked each substep,
  // so a big pile far from the stick costs nothing extra on a fast sweep.
  function findCandidates(s, fx, fy, fa) {
    if (s.cand.length < grains.length) s.cand = new Int32Array(grains.length * 2);
    s.nCand = 0;
    if (!touching(s)) return;
    if (Math.abs(s.ta - fa) > 1e-4) {
      // Turning this frame (mobile stick): take every grain within reach of the tip, before or after.
      const r = CFG.stickLength + CFG.stickEndHalf + CFG.grainHalf + CFG.grainRad + 40, r2 = r * r;
      for (let i = 0; i < grains.length; i++) {
        const g = grains[i];
        const d1 = (g.x - fx) ** 2 + (g.y - fy) ** 2, d2 = (g.x - s.tx) ** 2 + (g.y - s.ty) ** 2;
        if (d1 <= r2 || d2 <= r2) s.cand[s.nCand++] = i;
      }
      return;
    }
    const [dx, dy] = stickDir(s), px = -dy, py = dx, len = CFG.stickLength;
    const margin = CFG.stickEndHalf + CFG.grainHalf + CFG.grainRad + 40;
    const ma = (s.tx - fx) * dx + (s.ty - fy) * dy;   // motion along the stick
    const mb = (s.tx - fx) * px + (s.ty - fy) * py;   // motion across it
    const bLo = Math.min(0, mb) - margin, bHi = Math.max(0, mb) + margin;
    const aPad = margin + Math.abs(ma) * 0.1;
    for (let i = 0; i < grains.length; i++) {
      const g = grains[i], ox = g.x - fx, oy = g.y - fy;
      const b = ox * px + oy * py;
      if (b < bLo || b > bHi) continue;
      const v = Math.abs(mb) > 1e-6 ? Math.min(1, Math.max(0, b / mb)) : 0; // how far through the sweep
      const a = ox * dx + oy * dy - v * ma;
      if (a < -aPad || a > len + aPad) continue;
      s.cand[s.nCand++] = i;
    }
  }

  function recordSides(s) {
    if (s.sides.length !== grains.length) s.sides = new Int8Array(grains.length);
    const sides = s.sides, cand = s.cand, nc = s.nCand;
    const [dx, dy] = stickDir(s);
    const reach = CFG.stickLength + CFG.grainHalf + CFG.stickEndHalf + CFG.grainRad;
    const on = touching(s);
    for (let k = 0; k < nc; k++) {
      const i = cand[k], g = grains[i], ox = g.x - s.x, oy = g.y - s.y;
      const t = ox * dx + oy * dy;
      if (!on || t < -reach * 0.2 || t > reach) { sides[i] = 0; continue; }
      sides[i] = ox * -dy + oy * dx >= 0 ? 1 : -1; // sign of the distance from the stick line
    }
  }

  function stickHalf(t) { // half width of the chopstick at distance t from the tip
    const u = t <= 0 ? 0 : t >= CFG.stickLength ? 1 : t / CFG.stickLength;
    return CFG.stickTipHalf + (CFG.stickEndHalf - CFG.stickTipHalf) * u;
  }

  function solveStick(st) {
    if (!touching(st)) return;
    const sides = st.sides;
    const [dx, dy] = stickDir(st);
    const px = -dy, py = dx;                   // perpendicular of the stick
    const len = CFG.stickLength;
    const ax = st.x, ay = st.y, bx = ax + dx * len, by = ay + dy * len;
    const Rtip = CFG.stickTipHalf + CFG.grainRad;
    const reach = len + CFG.grainHalf + CFG.stickEndHalf + CFG.grainRad;
    const cand = st.cand, nc = st.nCand;
    for (let k = 0; k < nc; k++) {
      const i = cand[k], g = grains[i];
      const ox = g.x - ax, oy = g.y - ay;
      if (ox * ox + oy * oy > reach * reach) continue;
      const e = ends(g, EA);
      const t = ox * dx + oy * dy;
      const s = sides[i];
      if (s !== 0 && t >= -CFG.grainHalf && t <= len + CFG.grainHalf) {
        // Along the stick's body: keep both grain ends clear of the (tapered) stick on the remembered side.
        const o1 = s * ((e[0] - ax) * px + (e[1] - ay) * py);
        const o2 = s * ((e[2] - ax) * px + (e[3] - ay) * py);
        const need1 = CFG.grainRad + stickHalf((e[0] - ax) * dx + (e[1] - ay) * dy) - o1;
        const need2 = CFG.grainRad + stickHalf((e[2] - ax) * dx + (e[3] - ay) * dy) - o2;
        const first = need1 >= need2, need = first ? need1 : need2;
        if (need <= 0) continue;
        const qx = first ? e[0] : e[2], qy = first ? e[1] : e[3];
        const nx = s * px, ny = s * py;
        if ((first ? o1 : o2) < CFG.grainRad) {
          // Deep overlap: slide straight out. A big spin here could swing the other end across the stick.
          g.x += nx * need; g.y += ny * need;
        } else {
          applyCorrection(g, nx, ny, qx, qy, need / wOf(g, nx, ny, qx, qy));
        }
        continue;
      }
      // Near the tip: plain capsule contact, so a grain can slip around the end.
      closestSegSeg(ax, ay, bx, by, e[0], e[1], e[2], e[3]);
      let nx = cp.x2 - cp.x1, ny = cp.y2 - cp.y1;
      let d = Math.hypot(nx, ny);
      if (d >= Rtip) continue;
      if (d < 1e-6) { nx = px; ny = py; d = 0; } else { nx /= d; ny /= d; }
      const qx = cp.x2 - nx * CFG.grainRad, qy = cp.y2 - ny * CFG.grainRad; // point on the grain's surface
      applyCorrection(g, nx, ny, qx, qy, (Rtip - d) / wOf(g, nx, ny, qx, qy)); // stick is kinematic
    }
  }

  function solveBounds() {
    const m = CFG.grainHalf + CFG.grainRad;
    for (const g of grains) {
      if (g.x < m) g.x = m; else if (g.x > W - m) g.x = W - m;
      if (g.y < m) g.y = m; else if (g.y > FLOOR - m) g.y = FLOOR - m;
    }
  }

  // ---------- simulation step ----------
  function step(dt) {
    if (!(dt > 0)) return;
    const dh = dt / CFG.lowerTime;
    for (const s of sticks) {
      const target = s.down ? 0 : 1, was = touching(s);
      s.height = target < s.height ? Math.max(target, s.height - dh) : Math.min(target, s.height + dh);
      if (!was && touching(s)) RiceSound.tap(); // the chopstick just reached the table
    }
    updateFalling(dt);
    // Released sticks glide back to their rest spot once they are off the table (so they push nothing).
    for (const s of sticks) {
      if (s.down || !s.returning || touching(s)) continue;
      const [rx, ry] = restPos(s), k = 1 - Math.exp(-dt / CFG.returnTime);
      s.tx += (rx - s.tx) * k; s.ty += (ry - s.ty) * k;
      if (Math.hypot(rx - s.tx, ry - s.ty) < 0.5) { s.tx = rx; s.ty = ry; s.returning = false; }
    }
    for (const s of sticks) if (s.trail) trailStick(s, dt);

    // More substeps when a stick moves far this frame, so each sweep step stays under ~3px
    // (turning counts too: the back end of a turning stick moves angle x length).
    const from = sticks.map(s => [s.x, s.y, s.angle]);
    sticks.forEach((s, i) => findCandidates(s, from[i][0], from[i][1], from[i][2]));
    let travel = 0;
    for (const s of sticks) {
      travel = Math.max(travel, Math.hypot(s.tx - s.x, s.ty - s.y), Math.abs(s.ta - s.angle) * CFG.stickLength);
    }
    const S = Math.min(CFG.maxSubsteps, Math.max(CFG.substeps, Math.ceil(travel / 3))), h = dt / S;
    const lin = Math.exp(-CFG.friction * h), ang = Math.exp(-CFG.angFriction * h);
    // Grain-grain contacts are the costly part (all grains, every pass). A fast sweep needs many
    // substeps for the stick, but grains only need a handful of contact passes, so thin them out.
    // Each grain still remembers its own side of the stick, so nothing can tunnel in between.
    const pairEvery = Math.ceil(S / CFG.maxPairPasses);
    for (let k = 1; k <= S; k++) {
      sticks.forEach((s, i) => {
        recordSides(s);
        s.x = from[i][0] + (s.tx - from[i][0]) * k / S; // sweep the stick through the substeps
        s.y = from[i][1] + (s.ty - from[i][1]) * k / S;
        s.angle = from[i][2] + (s.ta - from[i][2]) * k / S;
      });
      for (const g of grains) {
        g.px = g.x; g.py = g.y; g.pa = g.a;
        g.x += g.vx * h; g.y += g.vy * h; g.a += g.va * h;
      }
      for (const s of sticks) solveStick(s);
      if (k % pairEvery === 0 || k === S) {
        solveGrainPairs();
        for (const s of sticks) solveStick(s); // the sticks win over grain-grain pushes
      }
      solveBounds();
      for (const g of grains) {
        g.vx = (g.x - g.px) / h * lin; g.vy = (g.y - g.py) / h * lin; g.va = (g.a - g.pa) / h * ang;
        const sp = Math.hypot(g.vx, g.vy);
        if (sp > CFG.maxSpeed) { g.vx *= CFG.maxSpeed / sp; g.vy *= CFG.maxSpeed / sp; }
        if (g.va > 25) g.va = 25; else if (g.va < -25) g.va = -25;
      }
    }
    // Rustle as loud as the grains are busy: total speed of the grains that are really moving.
    let energy = 0;
    for (const g of grains) {
      const sp = Math.abs(g.vx) + Math.abs(g.vy);
      if (sp > 20) energy += sp;
    }
    RiceSound.rustle(energy, dt);
    updateWave(dt);
  }

  // ---------- drawing ----------
  function drawTable() {
    ctx.fillStyle = pal.page;
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, Math.max(W, H) * 0.7);
    grad.addColorStop(0, pal.bgCenter); grad.addColorStop(1, pal.bgEdge);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // Tint each half with the color that belongs there: left color on the left, white on the right.
    ctx.fillStyle = pal.leftTint;
    ctx.fillRect(0, 0, W / 2, H);
    ctx.fillStyle = pal.rightTint;
    ctx.fillRect(W / 2, 0, W - W / 2, H);
    ctx.strokeStyle = pal.line;
    ctx.setLineDash([8, 10]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2, 60); ctx.lineTo(W / 2, FLOOR - 40); ctx.stroke();
    ctx.setLineDash([]);
    if (FLOOR < H) { // mobile: the strip below the rice area, darker, with a rim along its top
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, FLOOR, W, H - FLOOR);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, FLOOR - 1, W, 2);
    }
    // which color goes where
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right'; ctx.fillStyle = pal.labelColor;
    ctx.fillText(pal.label, W / 2 - 18, 70);
    ctx.textAlign = 'left'; ctx.fillStyle = pal.rightLabelColor;
    ctx.fillText(pal.rightLabel, W / 2 + 18, 70);
  }

  function grainColor(g) {
    const s = g.shade, c = g.color === LEFT ? pal.left : pal.right;
    return `rgb(${Math.round(c[0] * s)},${Math.round(c[1] * s)},${Math.round(c[2] * s)})`;
  }

  // Grains on the table are stamped from a pre-drawn sprite sheet (every color, shade level and
  // angle step) instead of filling three ellipses each: thousands of grains stay cheap to draw.
  // The sheet is drawn for the current screen size (rebuilt when the window is resized), at twice
  // the screen resolution, and every cell is a whole number of pixels, so stamped grains are
  // scaled down cleanly instead of stretched or bled into their neighbours.
  const SPR_ANGLES = 64;          // angle steps over half a turn (a grain looks the same turned 180°)
  const SPR_SHADES = 4;
  const SPR_CELL = 16;            // cell size in game units, big enough for a grain at any angle
  const SPR_SUPER = 2;            // sheet resolution relative to the screen
  let sprites = null, spritesKey = '', sprPx = 0, sprUnits = 0;
  function buildSprites() {
    const L = CFG.grainHalf, r = CFG.grainRad, k0 = dpr * SPR_SUPER;
    const P = Math.ceil(SPR_CELL * k0);  // cell size in sheet pixels (whole number)
    const rows = 1 + 2 * SPR_SHADES;     // row 0: shadow; then each color x shade
    const cv = document.createElement('canvas');
    cv.width = SPR_ANGLES * P; cv.height = rows * P;
    const sx = cv.getContext('2d');
    const ell = (col, row, ox, oy, a, LL, rr) => {
      sx.setTransform(k0, 0, 0, k0, (col + 0.5) * P, (row + 0.5) * P);
      sx.beginPath(); sx.ellipse(ox, oy, LL + rr, rr, a, 0, Math.PI * 2); sx.fill();
    };
    for (let i = 0; i < SPR_ANGLES; i++) {
      const a = i / SPR_ANGLES * Math.PI;
      sx.fillStyle = pal.grainShadow; ell(i, 0, 0, 0, a, L, r);
      for (const col of [LEFT, RIGHT]) {
        const rgb = col === LEFT ? pal.left : pal.right;
        for (let k = 0; k < SPR_SHADES; k++) {
          const row = 1 + col * SPR_SHADES + k, s = 0.88 + 0.12 * (k + 0.5) / SPR_SHADES;
          sx.fillStyle = `rgb(${Math.round(rgb[0] * s)},${Math.round(rgb[1] * s)},${Math.round(rgb[2] * s)})`;
          ell(i, row, 0, 0, a, L, r);
          sx.fillStyle = col === LEFT ? pal.leftShine : pal.rightShine;
          ell(i, row, -0.6, -0.7, a, L * 0.7, r * 0.35);
        }
      }
    }
    sprites = cv; spritesKey = `${dpr}`; sprPx = P; sprUnits = P / k0; // drawn size in game units
  }
  function spriteCol(g) {
    const a = ((g.a % Math.PI) + Math.PI) % Math.PI;
    return Math.round(a / Math.PI * SPR_ANGLES) % SPR_ANGLES;
  }
  function drawGrains() {
    if (spritesKey !== `${dpr}`) buildSprites();
    const P = sprPx, D = sprUnits, h = D / 2;
    for (const g of grains) { // all shadows first, so no shadow falls on top of a grain
      ctx.drawImage(sprites, spriteCol(g) * P, 0, P, P, g.x + 0.9 - h, g.y + 1.3 - h, D, D);
    }
    for (const g of grains) {
      const k = Math.min(SPR_SHADES - 1, Math.floor((g.shade - 0.88) / 0.12 * SPR_SHADES));
      ctx.drawImage(sprites, spriteCol(g) * P, (1 + g.color * SPR_SHADES + k) * P, P, P, g.x - h, g.y - h, D, D);
    }
  }

  // Grains still in the air: bigger the higher they are, with a shadow that closes in as they land.
  function drawFalling() {
    const L = CFG.grainHalf, r = CFG.grainRad;
    for (const g of falling) {
      if (g.delay > 0) continue;
      const k = g.z / CFG.dropHeight;            // 1 = just released, 0 = landed
      ctx.fillStyle = `rgba(0,0,0,${0.35 * (1 - k * 0.7)})`;
      capsulePath(g.x + 0.9 + k * 18, g.y + 1.3 + k * 24, g.a, L, r); ctx.fill();
    }
    for (const g of falling) {
      if (g.delay > 0) continue;
      const s = 1 + (g.z / CFG.dropHeight) * 0.9;
      ctx.globalAlpha = Math.min(1, 1.6 - g.z / CFG.dropHeight);
      ctx.fillStyle = grainColor(g);
      capsulePath(g.x, g.y, g.a, L * s, r * s); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function capsulePath(x, y, a, L, r) {
    ctx.beginPath();
    ctx.ellipse(x, y, L + r, r, a, 0, Math.PI * 2);
  }

  function drawStick(stick) {
    const [dx, dy] = stickDir(stick);
    const px = -dy, py = dx; // perpendicular
    const len = CFG.stickLength, w0 = CFG.stickTipHalf, w1 = CFG.stickEndHalf;
    const lift = stick.height; // 0..1
    const tipX = stick.x, tipY = stick.y;
    const poly = (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(tipX + ox + px * w0, tipY + oy + py * w0);
      ctx.lineTo(tipX + ox + dx * len + px * w1, tipY + oy + dy * len + py * w1);
      ctx.lineTo(tipX + ox + dx * len - px * w1, tipY + oy + dy * len - py * w1);
      ctx.lineTo(tipX + ox - px * w0, tipY + oy - py * w0);
      ctx.closePath();
    };
    // shadow: farther and softer when raised
    ctx.save();
    ctx.filter = `blur(${2 + lift * 5}px)`;
    ctx.fillStyle = `rgba(0,0,0,${0.55 - lift * 0.25})`;
    poly(3 + lift * 22, 4 + lift * 26); ctx.fill();
    ctx.restore();
    // rod
    const g = ctx.createLinearGradient(tipX + px * w1, tipY + py * w1, tipX - px * w1, tipY - py * w1);
    g.addColorStop(0, '#5a3a22'); g.addColorStop(0.45, '#b98a5a'); g.addColorStop(1, '#6b4528');
    ctx.fillStyle = g;
    poly(0, 0); ctx.fill();
    // darker tip that touches the food
    ctx.fillStyle = 'rgba(40,25,15,0.35)';
    ctx.beginPath();
    ctx.moveTo(tipX + px * w0, tipY + py * w0);
    const t = 40, wt = w0 + (w1 - w0) * t / len;
    ctx.lineTo(tipX + dx * t + px * wt, tipY + dy * t + py * wt);
    ctx.lineTo(tipX + dx * t - px * wt, tipY + dy * t - py * wt);
    ctx.lineTo(tipX - px * w0, tipY - py * w0);
    ctx.closePath(); ctx.fill();

  }

  function updateHud() {
    let wrong = falling.length;
    for (const g of grains) if (!onCorrectSide(g)) wrong++;
    hudSorted.textContent = T.sorted(grains.length + falling.length - wrong);
    hudLeft.textContent = wrong || !grains.length ? T.remaining(wrong) : T.allSorted;
  }

  // ---------- input ----------
  // Left mouse button = left chopstick, right mouse button = right chopstick (both can be held).
  // A pressed stick jumps to the cursor and lowers; on release it lifts and goes back to its rest spot.
  const held = [false, false];
  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    // turned stage: game x runs down the screen, game y runs from the right edge to the left
    const lift = MOBILE ? TOUCH_LIFT * H / (rotated ? r.width : r.height) : 0; // TOUCH_LIFT in game units
    if (rotated) return [(e.clientY - r.top) * W / r.height, (r.right - e.clientX) * H / r.width - lift];
    return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height - lift]; // screen px -> game units
  }
  function syncButtons(e) {
    if (MOBILE && e.isPrimary === false) return; // mobile: only the first finger drives the stick
    const [x, y] = pointerPos(e);
    const want = MOBILE ? [(e.buttons & 1) !== 0] : [(e.buttons & 1) !== 0, (e.buttons & 2) !== 0];
    for (let i = 0; i < sticks.length; i++) {
      const s = sticks[i];
      if (want[i] && !held[i]) {             // just pressed
        s.x = s.tx = x; s.y = s.ty = y;      // jump to the cursor while raised, then lower
        s.height = 1; s.down = true; s.returning = false;
        if (s.trail) { s.angle = s.ta = 0; s.bx = x; s.by = y + CFG.stickLength; } // start upright
      } else if (!want[i] && held[i]) {      // just released
        s.down = false; s.returning = true;
      }
      if (want[i]) { s.tx = x; s.ty = y; }
      held[i] = want[i];
    }
  }
  canvas.addEventListener('pointerdown', e => { syncButtons(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', syncButtons);
  canvas.addEventListener('pointerup', syncButtons);
  canvas.addEventListener('pointercancel', e => syncButtons({ clientX: e.clientX, clientY: e.clientY, buttons: 0 }));
  canvas.addEventListener('contextmenu', e => e.preventDefault()); // right button drives a chopstick
  // How-to-play screen: shown at load; Start (or Enter) begins the game, H brings it back (paused).
  const intro = document.getElementById('intro');
  const startBtn = document.getElementById('start');
  let started = false;
  // On a real touch device (not ?mobile on a PC), Start also goes fullscreen and locks the screen
  // to landscape where the browser allows it (Android Chrome). iPhones ignore this and fall back
  // to the turned stage in resize().
  const TOUCH = window.matchMedia('(pointer: coarse)').matches;
  function lockLandscape() {
    const el = document.documentElement;
    if (!TOUCH || document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: 'hide' })
      .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
      .catch(() => {});
  }
  function closeIntro() {
    if (MOBILE) lockLandscape();
    RiceSound.init(); // audio may only start from a click or key press
    intro.hidden = true;
    if (!started) {
      started = true; restart();
      history.pushState({ riceSort: true }, ''); // an extra history step, so Back asks first (see popstate)
    }
  }

  // ---------- "are you sure?" ----------
  // R (start over) and leaving the page (Back button, mouse back button, closing or reloading
  // the tab) ask first, so a slip doesn't throw away a table full of sorted rice.
  const confirmEl = document.getElementById('confirm');
  const confirmText = document.getElementById('confirmText');
  const confirmYes = document.getElementById('confirmYes'), confirmNo = document.getElementById('confirmNo');
  let onConfirmYes = null, onConfirmNo = null, leaving = false;
  function askConfirm(text, yesLabel, onYes, onNo) {
    syncButtons({ clientX: 0, clientY: 0, buttons: 0 }); // lift any held chopstick
    RiceSound.rustle(0, 0);
    confirmText.textContent = text; confirmYes.textContent = yesLabel;
    onConfirmYes = onYes; onConfirmNo = onNo || null;
    confirmEl.hidden = false;
    confirmNo.focus();                  // Enter / Space keep playing; the safe choice is the default
  }
  function closeConfirm(yes) {
    confirmEl.hidden = true;
    const f = yes ? onConfirmYes : onConfirmNo;
    onConfirmYes = onConfirmNo = null;
    if (f) f();
  }
  confirmYes.addEventListener('click', () => closeConfirm(true));
  confirmNo.addEventListener('click', () => closeConfirm(false));
  function hasProgress() { return started && grains.length + falling.length > 0; }
  function askRestart() {
    if (!hasProgress()) { restart(); return; }
    askConfirm(T.restartQ, T.restartYes, restart);
  }
  window.addEventListener('popstate', () => {
    if (leaving || !started) return;
    if (!confirmEl.hidden) { history.pushState({ riceSort: true }, ''); return; }
    askConfirm(T.leaveQ, T.leaveYes,
      () => { leaving = true; history.back(); },              // really go back
      () => history.pushState({ riceSort: true }, ''));       // stay: put the guard step back
  });
  window.addEventListener('beforeunload', e => {
    if (leaving || !hasProgress()) return;
    e.preventDefault(); e.returnValue = ''; // the browser shows its own "Leave site?" box
  });
  // Mouse side buttons (3 = back, 4 = forward) would navigate away mid-game: swallow them.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'auxclick']) {
    window.addEventListener(type, e => { if (e.button === 3 || e.button === 4) e.preventDefault(); });
  }
  function openIntro() {
    syncButtons({ clientX: 0, clientY: 0, buttons: 0 }); // lift any held chopstick
    RiceSound.rustle(0, 0); // hush the hiss while paused
    startBtn.textContent = started ? T.resume : T.start;
    switchBtn.hidden = started;
    intro.hidden = false;
    startBtn.focus();
  }
  startBtn.addEventListener('click', closeIntro);
  // For a device that got the wrong version (a touch laptop, an iPad with a mouse): reload with
  // ?pc or ?mobile. Only on the first card, so it never throws away a table of rice.
  const switchBtn = document.getElementById('switchVer');
  switchBtn.textContent = MOBILE ? T.toPc : T.toMobile;
  switchBtn.addEventListener('click', () => {
    const q = new URLSearchParams(location.search);
    q.delete('mobile'); q.delete('pc');
    q.set(MOBILE ? 'pc' : 'mobile', '');
    location.replace(location.pathname + '?' + q.toString().replace(/=(?=&|$)/g, '') + location.hash);
  });
  window.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); perfEl.hidden = !perfEl.hidden; return; } // performance readout
    if (!confirmEl.hidden) {             // Enter / Space press the focused button by themselves
      if (e.key === 'Escape') closeConfirm(false);
      return;
    }
    if (!intro.hidden) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); closeIntro(); }
      return;
    }
    if (e.key === 'h' || e.key === 'H') openIntro();
    if ((e.key === 'r' || e.key === 'R') && !e.repeat) askRestart();
    if (e.key === 'm' || e.key === 'M') showMute(RiceSound.toggleMute());
  });
  const muteEl = document.getElementById('mute');
  function showMute(muted) { muteEl.textContent = muted ? T.muteOn : T.muteOff; }
  showMute(RiceSound.muted);

  // ---------- performance readout (Tab) ----------
  // Frame rate, physics and drawing time per frame, and grain count, for checking slower PCs.
  const perfEl = document.getElementById('perf');
  let fpsFrames = 0, fpsSince = performance.now(), physMs = 0, drawMs = 0;
  function updateFps(now) {
    fpsFrames++;
    if (now - fpsSince >= 500) {
      if (!perfEl.hidden) perfEl.textContent = `${Math.round(fpsFrames * 1000 / (now - fpsSince))} fps · physics ${(physMs / fpsFrames).toFixed(1)} ms · draw ${(drawMs / fpsFrames).toFixed(1)} ms · ${grains.length + falling.length} grains`;
      fpsFrames = 0; fpsSince = now; physMs = 0; drawMs = 0;
    }
  }

  // ---------- mobile screen texts and buttons ----------
  if (MOBILE) {
    document.getElementById('mouseArt').style.display = 'none';
    document.getElementById('mapText').innerHTML = T.mapMobile;
    document.getElementById('help').textContent = T.helpMobile;
    const mbar = document.getElementById('mbar'), mSound = document.getElementById('mSound');
    const showSound = () => { mSound.textContent = RiceSound.muted ? T.soundOff : T.soundOn; };
    mbar.hidden = false; showSound();
    document.getElementById('mRestart').addEventListener('click', askRestart);
    document.getElementById('mHelp').addEventListener('click', openIntro);
    mSound.addEventListener('click', () => { RiceSound.toggleMute(); showSound(); });
  }

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    updateFps(now);
    const t0 = performance.now();
    if (intro.hidden && confirmEl.hidden && !window.__rice.paused) step(dt); // frozen while a card is up
    const t1 = performance.now();
    ctx.setTransform(dpr, 0, 0, dprY, 0, 0);
    drawTable();
    drawGrains();
    // the one higher off the table is drawn on top
    for (const s of [...sticks].sort((a, b) => a.height - b.height)) drawStick(s);
    drawFalling();
    updateHud();
    physMs += t1 - t0; drawMs += performance.now() - t1; // shown with Tab
    requestAnimationFrame(frame);
  }
  document.body.style.background = pal.page;
  startBtn.focus();
  window.__rice = { grains, falling, sticks, CFG, step, restart, nextWave, onCorrectSide, closeIntro, openIntro, get wave() { return wave; }, paused: false }; // for debugging in the console
  requestAnimationFrame(frame);
})();
