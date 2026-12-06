// Rice Sort prototype: two chopsticks pushing red and white rice grains apart, top-down view.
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
    friction: 20,          // table friction: velocity decays as exp(-friction * t)
    maxSpeed: 450,         // px/s cap so a fast flick nudges grains instead of flinging them
    angFriction: 16,
    stickLength: 560,      // the whole chopstick touches the table when lowered
    stickTipHalf: 3.2,     // half width at the tip (drawn and collision)
    stickEndHalf: 9,       // half width at the back end
    stickAngle: 20 * Math.PI / 180, // fixed lean: left stick leans right (/), right stick leans left (\)
    lowerTime: 0.07,       // seconds to lower / raise
    returnTime: 0.08,      // time constant of the glide back to the rest spot after release
    beltWidth: 26,         // conveyor strip along each side wall (px)
    beltSpeed: 120,        // px/s the belts carry grains upward
    beltPullZone: 50,      // just inside the belt, grains drift toward the wall onto it...
    beltPull: 45,          // ...at this speed (px/s), so piles against the wall get carried off too
    beltTop: 100,          // belts stop here; grains collect in the top corners below the HUD
  };

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const hudLeft = document.getElementById('remain');
  let W = 0, H = 0, dpr = 1;
  let showContact = false;

  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- grains ----------
  const grains = [];   // on the table, simulated
  const falling = [];  // dropping in from above, not simulated until they land
  const INV_I = 1 / (CFG.grainHalf * CFG.grainHalf / 3 + CFG.grainRad * CFG.grainRad / 2); // rod-ish inertia, mass 1
  const LEFT = 1, RIGHT = 0;  // grain color slots: LEFT-colored grains go left, RIGHT-colored go right

  // Only colors real rice comes in.
  const RICE = {
    black:  { name: '흑미',   rgb: [46, 32, 42],    shine: 'rgba(255,255,255,0.22)', dark: true },
    white:  { name: '백미',   rgb: [244, 239, 226], shine: 'rgba(255,255,255,0.6)' },
    red:    { name: '적미',   rgb: [176, 62, 50],   shine: 'rgba(255,185,165,0.4)' },
    yellow: { name: '황금쌀', rgb: [236, 192, 78],  shine: 'rgba(255,250,215,0.5)' },
    brown:  { name: '현미',   rgb: [178, 134, 82],  shine: 'rgba(255,232,195,0.4)' },
    green:  { name: '녹미',   rgb: [146, 172, 98],  shine: 'rgba(238,255,205,0.4)' },
  };
  // Dark table for light rice; mid-gray table when black rice is in play so it stays visible.
  const TABLES = {
    dark: { edge: '#16181c', center: '#2b2f37', page: '#1c1f24', line: 'rgba(232,226,212,0.18)', shadow: 'rgba(0,0,0,0.35)', tint: 0.09 },
    gray: { edge: '#3f4247', center: '#686c73', page: '#4a4d53', line: 'rgba(255,255,255,0.3)', shadow: 'rgba(0,0,0,0.3)', tint: 0.05 },
  };
  // C cycles through these, left color first. The first one is the default.
  const COMBOS = [
    ['black', 'white'], ['red', 'white'], ['red', 'yellow'], ['yellow', 'white'],
    ['black', 'yellow'], ['brown', 'white'], ['green', 'white'],
  ];

  function rgba(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
  function topicMark(word) { // 은/는 by whether the last syllable has a final consonant
    const code = word.charCodeAt(word.length - 1) - 0xAC00;
    return code >= 0 && code % 28 !== 0 ? '은' : '는';
  }
  function makePalette(lk, rk) {
    const L = RICE[lk], R = RICE[rk], t = L.dark || R.dark ? TABLES.gray : TABLES.dark;
    const tint = c => c.dark ? 'rgba(0,0,0,0.14)' : rgba(c.rgb, t.tint);
    const labelColor = c => c.dark ? 'rgba(232,226,212,0.7)' : rgba(c.rgb, 0.85);
    return {
      leftName: L.name, rightName: R.name,
      label: `← ${L.name}`, rightLabel: `${R.name} →`, labelColor: labelColor(L), rightLabelColor: labelColor(R),
      left: L.rgb, leftShine: L.shine, right: R.rgb, rightShine: R.shine,
      bgEdge: t.edge, bgCenter: t.center, page: t.page,
      leftTint: tint(L), rightTint: tint(R), line: t.line, grainShadow: t.shadow,
    };
  }

  let comboIndex = 0, pal = makePalette(...COMBOS[0]), comboShownAt = -1e9;
  function setCombo(i) {
    comboIndex = (i + COMBOS.length) % COMBOS.length;
    pal = makePalette(...COMBOS[comboIndex]);
    comboShownAt = performance.now();
    document.body.style.background = pal.page;
    document.getElementById('goal').textContent =
      `${pal.leftName}${topicMark(pal.leftName)} 왼쪽, ${pal.rightName}${topicMark(pal.rightName)} 오른쪽으로`;
  }

  let wave = 0, sortedTime = 0;

  function dropWave(count) {
    const cx = W / 2, cy = Math.max(110, H * 0.28);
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
    for (let i = falling.length - 1; i >= 0; i--) {
      const g = falling[i];
      if (g.delay > 0) { g.delay -= dt; continue; }
      g.vz += CFG.gravity * dt; g.z -= g.vz * dt;
      if (g.z <= 0) { g.z = 0; falling.splice(i, 1); grains.push(g); }
    }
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
      if (sortedTime >= CFG.sortedHold) nextWave();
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

  function ends(g) {
    const ux = Math.cos(g.a) * CFG.grainHalf, uy = Math.sin(g.a) * CFG.grainHalf;
    return [g.x - ux, g.y - uy, g.x + ux, g.y + uy];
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
    const ea = ends(A), eb = ends(B);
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
    const angle = side * CFG.stickAngle;  // side -1 = left stick, +1 = right stick
    const s = {
      side, x: 0, y: 0, tx: 0, ty: 0, returning: false,
      angle, down: false, height: 1,      // height 1 = raised, 0 = touching the table
      sides: new Int8Array(0),            // which side of this stick each grain is on (see recordSides)
    };
    [s.x, s.y] = restPos(s); s.tx = s.x; s.ty = s.y;
    return s;
  }
  const sticks = [makeStick(-1), makeStick(1)];
  function stickDir(s) { return [Math.sin(s.angle), Math.cos(s.angle)]; }
  function touching(s) { return s.height < 0.15; }

  // Which side of the chopstick each grain is on, taken before the stick moves this substep.
  // A grain is always pushed back to that side, so a fast sweep can never pass through it.
  function recordSides(s) {
    if (s.sides.length !== grains.length) s.sides = new Int8Array(grains.length);
    const sides = s.sides;
    const [dx, dy] = stickDir(s);
    const reach = CFG.stickLength + CFG.grainHalf + CFG.stickEndHalf + CFG.grainRad;
    const on = touching(s);
    for (let i = 0; i < grains.length; i++) {
      const g = grains[i], ox = g.x - s.x, oy = g.y - s.y;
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
    for (let i = 0; i < grains.length; i++) {
      const g = grains[i];
      const ox = g.x - ax, oy = g.y - ay;
      if (ox * ox + oy * oy > reach * reach) continue;
      const e = ends(g);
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

  // Conveyor belts along the left and right walls: grains on them are carried up to the top
  // corners, out of the way of the long chopsticks that hang down from the tip.

  // Carry a grain without giving it momentum: the previous position moves too, so the
  // velocity worked out at the end of the substep doesn't include this push.
  function carry(g, dx, dy) { g.x += dx; g.y += dy; g.px += dx; g.py += dy; }

  function applyBelts(h) {
    const step = CFG.beltSpeed * h, pull = CFG.beltPull * h, top = CFG.beltTop;
    const bw = CFG.beltWidth, reach = bw + CFG.beltPullZone;
    for (const g of grains) {
      if (g.y <= top) continue;
      const d = Math.min(g.x, W - g.x);            // distance to the nearer side wall
      if (d < bw) carry(g, 0, -Math.min(step, g.y - top));      // on the belt: ride up
      else if (d < reach) carry(g, g.x < W / 2 ? -pull : pull, 0); // next to it: drift onto the belt
    }
  }

  function solveBounds() {
    const m = CFG.grainHalf + CFG.grainRad;
    for (const g of grains) {
      if (g.x < m) g.x = m; else if (g.x > W - m) g.x = W - m;
      if (g.y < m) g.y = m; else if (g.y > H - m) g.y = H - m;
    }
  }

  // ---------- simulation step ----------
  function step(dt) {
    if (!(dt > 0)) return;
    const dh = dt / CFG.lowerTime;
    for (const s of sticks) {
      const target = s.down ? 0 : 1;
      s.height = target < s.height ? Math.max(target, s.height - dh) : Math.min(target, s.height + dh);
    }
    updateFalling(dt);
    // Released sticks glide back to their rest spot once they are off the table (so they push nothing).
    for (const s of sticks) {
      if (s.down || !s.returning || touching(s)) continue;
      const [rx, ry] = restPos(s), k = 1 - Math.exp(-dt / CFG.returnTime);
      s.tx += (rx - s.tx) * k; s.ty += (ry - s.ty) * k;
      if (Math.hypot(rx - s.tx, ry - s.ty) < 0.5) { s.tx = rx; s.ty = ry; s.returning = false; }
    }

    // More substeps when a stick moves far this frame, so each sweep step stays under ~3px.
    const from = sticks.map(s => [s.x, s.y]);
    let travel = 0;
    for (const s of sticks) travel = Math.max(travel, Math.hypot(s.tx - s.x, s.ty - s.y));
    const S = Math.min(CFG.maxSubsteps, Math.max(CFG.substeps, Math.ceil(travel / 3))), h = dt / S;
    const lin = Math.exp(-CFG.friction * h), ang = Math.exp(-CFG.angFriction * h);
    for (let k = 1; k <= S; k++) {
      sticks.forEach((s, i) => {
        recordSides(s);
        s.x = from[i][0] + (s.tx - from[i][0]) * k / S; // sweep the stick through the substeps
        s.y = from[i][1] + (s.ty - from[i][1]) * k / S;
      });
      for (const g of grains) {
        g.px = g.x; g.py = g.y; g.pa = g.a;
        g.x += g.vx * h; g.y += g.vy * h; g.a += g.va * h;
      }
      for (const s of sticks) solveStick(s);
      solveGrainPairs();
      for (const s of sticks) solveStick(s); // the sticks win over grain-grain pushes
      applyBelts(h);
      solveBounds();
      for (const g of grains) {
        g.vx = (g.x - g.px) / h * lin; g.vy = (g.y - g.py) / h * lin; g.va = (g.a - g.pa) / h * ang;
        const sp = Math.hypot(g.vx, g.vy);
        if (sp > CFG.maxSpeed) { g.vx *= CFG.maxSpeed / sp; g.vy *= CFG.maxSpeed / sp; }
        if (g.va > 25) g.va = 25; else if (g.va < -25) g.va = -25;
      }
    }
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
    ctx.beginPath(); ctx.moveTo(W / 2, 60); ctx.lineTo(W / 2, H - 40); ctx.stroke();
    ctx.setLineDash([]);
    // which color goes where
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right'; ctx.fillStyle = pal.labelColor;
    ctx.fillText(pal.label, W / 2 - 18, 70);
    ctx.textAlign = 'left'; ctx.fillStyle = pal.rightLabelColor;
    ctx.fillText(pal.rightLabel, W / 2 + 18, 70);
  }

  function drawBelts(now) {
    const w = CFG.beltWidth, top = CFG.beltTop - 8;
    const gap = 22, off = (now / 1000 * CFG.beltSpeed) % gap; // arrows move at belt speed
    for (const x0 of [0, W - w]) {
      // pull zone: a faint fade toward the belt
      const pz = CFG.beltPullZone, gx0 = x0 === 0 ? w : x0, gx1 = x0 === 0 ? w + pz : x0 - pz;
      const fade = ctx.createLinearGradient(gx0, 0, gx1, 0);
      fade.addColorStop(0, 'rgba(255,255,255,0.03)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(Math.min(gx0, gx1), top, pz, H - top);
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(x0, top, w, H - top);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const edge = x0 === 0 ? w + 0.5 : x0 - 0.5;
      ctx.moveTo(edge, top); ctx.lineTo(edge, H);
      ctx.stroke();
      // upward chevrons
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.lineWidth = 2;
      const cx = x0 + w / 2;
      ctx.beginPath();
      for (let y = H + gap - off; y > top + 6; y -= gap) {
        ctx.moveTo(cx - 6, y + 4); ctx.lineTo(cx, y - 2); ctx.lineTo(cx + 6, y + 4);
      }
      ctx.stroke();
    }
  }

  function grainColor(g) {
    const s = g.shade, c = g.color === LEFT ? pal.left : pal.right;
    return `rgb(${Math.round(c[0] * s)},${Math.round(c[1] * s)},${Math.round(c[2] * s)})`;
  }

  function drawGrains() {
    const L = CFG.grainHalf, r = CFG.grainRad;
    // shadows
    ctx.fillStyle = pal.grainShadow;
    for (const g of grains) capsulePath(g.x + 0.9, g.y + 1.3, g.a, L, r), ctx.fill();
    for (const g of grains) {
      ctx.fillStyle = grainColor(g);
      capsulePath(g.x, g.y, g.a, L, r); ctx.fill();
      ctx.fillStyle = g.color === LEFT ? pal.leftShine : pal.rightShine;
      capsulePath(g.x - 0.6, g.y - 0.7, g.a, L * 0.7, r * 0.35); ctx.fill();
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

    if (showContact) {
      // where a grain's centerline can't go: the stick shape grown by the grain radius
      const r = CFG.grainRad, a = w0 + r, b = w1 + r;
      ctx.strokeStyle = touching(stick) ? 'rgba(255,90,90,0.85)' : 'rgba(120,200,255,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tipX + px * a, tipY + py * a);
      ctx.lineTo(tipX + dx * len + px * b, tipY + dy * len + py * b);
      ctx.moveTo(tipX + dx * len - px * b, tipY + dy * len - py * b);
      ctx.lineTo(tipX - px * a, tipY - py * a);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(tipX, tipY, a, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function updateHud() {
    let wrong = falling.length;
    for (const g of grains) if (!onCorrectSide(g)) wrong++;
    hudLeft.textContent = wrong ? `남은 쌀알 ${wrong}` : '분리 완료!';
  }

  // Name of the color combo, shown for a moment after pressing C.
  function drawComboBanner(now) {
    const t = (now - comboShownAt) / 1000;
    if (t > 1.6) return;
    const a = t < 1.1 ? 1 : 1 - (t - 1.1) / 0.5;
    const text = `${comboIndex + 1}/${COMBOS.length}  ${pal.leftName} · ${pal.rightName}`;
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 36, x = W / 2, y = H * 0.5;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 24, w, 48, 12); ctx.fill();
    ctx.fillStyle = '#f2ecdc';
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
  }

  // ---------- input ----------
  // Left mouse button = left chopstick, right mouse button = right chopstick (both can be held).
  // A pressed stick jumps to the cursor and lowers; on release it lifts and goes back to its rest spot.
  const held = [false, false];
  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function syncButtons(e) {
    const [x, y] = pointerPos(e);
    const want = [(e.buttons & 1) !== 0, (e.buttons & 2) !== 0];
    for (let i = 0; i < 2; i++) {
      const s = sticks[i];
      if (want[i] && !held[i]) {             // just pressed
        s.x = s.tx = x; s.y = s.ty = y;      // jump to the cursor while raised, then lower
        s.height = 1; s.down = true; s.returning = false;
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
  window.addEventListener('keydown', e => {
    if (e.key === 'r' || e.key === 'R') restart();
    if (e.key === 'd' || e.key === 'D') showContact = !showContact;
    if (e.key === 'c' || e.key === 'C') setCombo(comboIndex + 1);
  });

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    if (!window.__rice.paused) step(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTable();
    drawBelts(now);
    drawGrains();
    // the one higher off the table is drawn on top
    for (const s of [...sticks].sort((a, b) => a.height - b.height)) drawStick(s);
    drawFalling();
    drawComboBanner(now);
    updateHud();
    requestAnimationFrame(frame);
  }
  setCombo(0); comboShownAt = -1e9;
  restart();
  window.__rice = { grains, falling, sticks, CFG, step, restart, nextWave, onCorrectSide, get wave() { return wave; }, paused: false }; // for debugging in the console
  requestAnimationFrame(frame);
})();
