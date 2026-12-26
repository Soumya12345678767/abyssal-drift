/* ==========================================================================
   Abyssal Drift — an underwater roaming game (vanilla canvas, no deps)
   --------------------------------------------------------------------------
   Swim through a sunken trench, harvest glowing sea-light pearls, keep
   your air topped up from vent bubbles and the surface, and try not to
   get bitten by what lives deeper than you should go.
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------ setup ------------------------------ */

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });

  let W = 0;
  let H = 0;
  let DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const hud = {
    root: document.getElementById('hud'),
    oxygenFill: document.getElementById('oxygen-fill'),
    oxygenText: document.getElementById('oxygen-text'),
    healthFill: document.getElementById('health-fill'),
    healthText: document.getElementById('health-text'),
    staminaFill: document.getElementById('stamina-fill'),
    staminaText: document.getElementById('stamina-text'),
    depth: document.getElementById('depth-text'),
    pearl: document.getElementById('pearl-text'),
    toast: document.getElementById('toast'),
    overlay: document.getElementById('overlay')
  };

  /* ------------------------------ helpers ----------------------------- */

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mixRGB(a, b, t) {
    return [
      Math.round(lerp(a[0], b[0], t)),
      Math.round(lerp(a[1], b[1], t)),
      Math.round(lerp(a[2], b[2], t))
    ];
  }
  const rgb = (c, alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;

  const PALETTE = {
    shallow: [24, 133, 165],
    midway: [7, 61, 98],
    abyss: [3, 11, 28]
  };

  function waterColor(depth) {
    const t = clamp(depth / 1500, 0, 1);
    return t < 0.5
      ? mixRGB(PALETTE.shallow, PALETTE.midway, t / 0.5)
      : mixRGB(PALETTE.midway, PALETTE.abyss, (t - 0.5) / 0.5);
  }

  /* ------------------------------ world ------------------------------ */

  const WORLD = {
    width: 7600,
    floor: 1560,
    pearlCount: 14
  };

  const floorY = (x) =>
    WORLD.floor + Math.sin(x * 0.0011) * 105 + Math.sin(x * 0.0031 + 1.3) * 52 + Math.sin(x * 0.0007 + 2.1) * 78;

  const rng = mulberry32(0x5eaf10);

  const pearls = [];
  for (let i = 0; i < WORLD.pearlCount; i++) {
    const x = 520 + (i * (WORLD.width - 1150)) / (WORLD.pearlCount - 1) + (rng() - 0.5) * 320;
    const y = clamp(220 + rng() * 1120, 180, floorY(x) - 150);
    pearls.push({ x, y, r: 14, taken: false, phase: rng() * TAU });
  }

  const vents = [];
  for (let i = 0; i < 30; i++) {
    const x = 180 + rng() * (WORLD.width - 360);
    vents.push({ x, y: floorY(x) - 6, rate: 0.5 + rng() * 1.1, t: rng() });
  }

  const kelp = [];
  for (let i = 0; i < 120; i++) {
    const x = rng() * WORLD.width;
    kelp.push({
      x,
      base: floorY(x) + 6,
      height: 90 + rng() * 260,
      phase: rng() * TAU,
      hue: 140 + rng() * 70,
      sway: 0.6 + rng() * 0.9
    });
  }

  const plankton = [];
  for (let i = 0; i < 420; i++) {
    plankton.push({
      x: rng() * WORLD.width,
      y: rng() * (WORLD.floor + 120),
      r: 0.6 + rng() * 1.6,
      a: 0.12 + rng() * 0.4,
      p: rng() * TAU
    });
  }

  const fish = [];
  for (let s = 0; s < 14; s++) {
    const cx = 300 + rng() * (WORLD.width - 600);
    const cy = 150 + rng() * 900;
    const count = 7 + Math.floor(rng() * 9);
    const hue = 20 + rng() * 190;
    for (let i = 0; i < count; i++) {
      fish.push({
        x: cx + (rng() - 0.5) * 300,
        y: cy + (rng() - 0.5) * 200,
        vx: (rng() - 0.5) * 70,
        vy: (rng() - 0.5) * 40,
        phase: rng() * TAU,
        size: 5 + rng() * 6,
        hue: hue + rng() * 24
      });
    }
  }

  const jellies = [];
  for (let i = 0; i < 26; i++) {
    const x = 300 + rng() * (WORLD.width - 600);
    jellies.push({
      x,
      baseY: 260 + rng() * 1100,
      y: 0,
      r: 16 + rng() * 16,
      phase: rng() * TAU,
      hue: 175 + rng() * 100,
      drift: (rng() - 0.5) * 14
    });
    jellies[jellies.length - 1].y = jellies[jellies.length - 1].baseY;
  }

  const anglers = [];
  for (let i = 0; i < 6; i++) {
    anglers.push({
      x: 600 + rng() * (WORLD.width - 1200),
      y: 820 + rng() * 560,
      vx: (rng() - 0.5) * 60,
      homeX: 0,
      size: 30 + rng() * 16,
      dir: rng() < 0.5 ? 1 : -1,
      phase: rng() * TAU
    });
    anglers[anglers.length - 1].homeX = anglers[anglers.length - 1].x;
  }

  const bubbles = [];

  /* ------------------------------ player ----------------------------- */

  const player = {
    x: 320,
    y: 260,
    vx: 0,
    vy: 0,
    r: 15,
    facing: 1,
    oxygen: 100,
    health: 100,
    stamina: 100,
    hurt: 0,
    boosting: false,
    trail: [],
    pearls: 0,
    deepest: 0
  };

  const cam = { x: 0, y: 0 };

  const input = {
    left: false,
    right: false,
    up: false,
    down: false,
    boost: false,
    pointer: { active: false, x: 0, y: 0 }
  };

  let mode = 'menu';
  let toastTimer = 0;
  let time = 0;

  /* ------------------------------ input ------------------------------ */

  const KEYMAP = {
    ArrowLeft: 'left',
    a: 'left',
    A: 'left',
    ArrowRight: 'right',
    d: 'right',
    D: 'right',
    ArrowUp: 'up',
    w: 'up',
    W: 'up',
    ArrowDown: 'down',
    s: 'down',
    S: 'down'
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const mapped = KEYMAP[e.key];
    if (mapped) {
      input[mapped] = true;
      e.preventDefault();
      return;
    }
    if (e.key === 'Shift') input.boost = true;
    if (e.key === ' ' || e.key === 'Enter') {
      if (mode === 'menu' || mode === 'over' || mode === 'won') startRun();
      e.preventDefault();
    }
    if (e.key === 'p' || e.key === 'P') togglePause();
  });

  window.addEventListener('keyup', (e) => {
    const mapped = KEYMAP[e.key];
    if (mapped) input[mapped] = false;
    if (e.key === 'Shift') input.boost = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    input.pointer.active = true;
    input.pointer.x = e.clientX;
    input.pointer.y = e.clientY;
  });

  canvas.addEventListener('pointermove', (e) => {
    input.pointer.x = e.clientX;
    input.pointer.y = e.clientY;
  });

  const release = () => {
    input.pointer.active = false;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', release);

  window.addEventListener('blur', () => {
    for (const k in input) {
      if (typeof input[k] === 'boolean') input[k] = false;
    }
    input.pointer.active = false;
  });

  /* ---------------------------- game flow ---------------------------- */

  function toast(text, seconds = 2.4) {
    hud.toast.textContent = text;
    hud.toast.classList.remove('hidden');
    toastTimer = seconds;
  }

  function resetWorld() {
    Object.assign(player, {
      x: 320,
      y: 260,
      vx: 0,
      vy: 0,
      facing: 1,
      oxygen: 100,
      health: 100,
      stamina: 100,
      hurt: 0,
      boosting: false,
      pearls: 0,
      deepest: 0
    });
    player.trail.length = 0;
    bubbles.length = 0;
    for (const p of pearls) p.taken = false;
    cam.x = player.x - W / 2;
    cam.y = player.y - H / 2;
  }

  function startRun() {
    resetWorld();
    mode = 'playing';
    hud.overlay.classList.add('hidden');
    hud.root.classList.remove('hidden');
    hud.toast.classList.add('hidden');
    input.left = input.right = input.up = input.down = false;
    input.boost = false;
    input.pointer.active = false;
    toast('Find the scattered sea-light.', 3.2);
  }

  function togglePause() {
    if (mode === 'playing') {
      mode = 'paused';
      showPanel('paused');
    } else if (mode === 'paused') {
      mode = 'playing';
      hud.overlay.classList.add('hidden');
    }
  }

  function endRun(won) {
    mode = won ? 'won' : 'over';
    showPanel(won ? 'won' : 'over');
  }

  function showPanel(kind) {
    const score = player.pearls * 100 + Math.round(player.deepest);
    const titles = {
      paused: ['Paused', 'The current is waiting.'],
      over: ['Ran out of air', 'The trench kept what you found.'],
      won: ['You surfaced', 'Every pearl of sea-light is accounted for.']
    };
    const [title, line] = titles[kind] || ['', ''];
    hud.overlay.innerHTML = `
      <div class="panel">
        <p class="eyebrow">${kind === 'paused' ? 'Standing still' : 'Dive report'}</p>
        <h1>${title}</h1>
        <p class="blurb">${line}</p>
        <div class="stats">
          <div><b>${player.pearls}/${WORLD.pearlCount}</b><small>sea-light</small></div>
          <div><b>${Math.round(player.deepest)}m</b><small>deepest</small></div>
          <div><b>${score}</b><small>score</small></div>
        </div>
        <button id="start-btn" class="cta">${kind === 'paused' ? 'Resume' : 'Dive again'}</button>
        <p class="hint">${kind === 'paused' ? 'Press P to continue' : 'Press Space to dive again'}</p>
      </div>`;
    hud.overlay.classList.remove('hidden');
    const btn = document.getElementById('start-btn');
    btn.addEventListener('click', () => {
      if (kind === 'paused') togglePause();
      else startRun();
    });
  }

  document.getElementById('start-btn').addEventListener('click', startRun);

  /* ------------------------------ update ----------------------------- */

  function spawnBubble(x, y, r, vy) {
    bubbles.push({ x, y, r, vy, seed: Math.random() * TAU, life: 0 });
  }

  function updatePlayer(dt) {
    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);

    if (input.pointer.active) {
      const targetX = input.pointer.x + cam.x;
      const targetY = input.pointer.y + cam.y;
      const px = targetX - player.x;
      const py = targetY - player.y;
      const d = Math.hypot(px, py);
      if (d > 30) {
        dx += (px / d) * 0.85;
        dy += (py / d) * 0.85;
      }
    }

    const mag = Math.hypot(dx, dy);
    if (mag > 0) {
      dx /= mag;
      dy /= mag;
    }

    player.boosting = input.boost && player.stamina > 0.5 && mag > 0 && player.oxygen > 0;

    const accel = player.boosting ? 1180 : 660;
    player.vx += dx * accel * dt;
    player.vy += dy * accel * dt;

    // water drag + a touch of buoyancy so drifting feels alive
    const drag = Math.exp(-2.7 * dt);
    player.vx *= drag;
    player.vy *= drag;
    player.vy -= 16 * dt;

    // neutral buoyancy trim: sink very slightly when still
    if (mag === 0) player.vy += 22 * dt;

    const maxSpeed = player.boosting ? 640 : 430;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > maxSpeed) {
      player.vx = (player.vx / speed) * maxSpeed;
      player.vy = (player.vy / speed) * maxSpeed;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // world bounds
    player.x = clamp(player.x, 40, WORLD.width - 40);
    if (player.y < 34) {
      player.y = 34;
      if (player.vy < 0) player.vy *= -0.3;
    }
    const ground = floorY(player.x) - player.r * 0.6;
    if (player.y > ground) {
      player.y = ground;
      if (player.vy > 0) player.vy *= -0.28;
      player.vx *= 0.88;
    }

    if (Math.abs(player.vx) > 40) player.facing = player.vx > 0 ? 1 : -1;

    // --- air ---
    const depthPressure = 1 + Math.max(0, player.y - 500) / 1500;
    let drain = (player.boosting ? 3.5 : 1.5) * depthPressure;
    if (player.y < 70) drain -= 30;
    player.oxygen = clamp(player.oxygen - drain * dt, 0, 100);

    if (player.oxygen <= 0) {
      player.health -= 10 * dt;
    }

    // --- burst stamina ---
    if (player.boosting) player.stamina = clamp(player.stamina - 32 * dt, 0, 100);
    else player.stamina = clamp(player.stamina + 19 * dt, 0, 100);

    // --- health ---
    player.hurt = Math.max(0, player.hurt - dt);
    if (player.hurt <= 0 && player.oxygen > 5) {
      player.health = clamp(player.health + 2.4 * dt, 0, 100);
    }

    if (player.health <= 0) {
      player.health = 0;
      endRun(false);
      return;
    }

    player.deepest = Math.max(player.deepest, player.y);

    // trail bubbles when moving fast
    if (player.boosting && Math.random() < 0.65) {
      player.trail.push({
        x: player.x - player.facing * 18 + rand(-4, 4),
        y: player.y + rand(-8, 8),
        r: rand(1.5, 3.5),
        life: 0.9
      });
    }
    for (let i = player.trail.length - 1; i >= 0; i--) {
      const t = player.trail[i];
      t.life -= dt;
      t.y -= 34 * dt;
      t.x += rand(-6, 6) * dt;
      if (t.life <= 0) player.trail.splice(i, 1);
    }
  }

  function damage(amount, fromX, fromY) {
    if (player.hurt > 0) return;
    player.health -= amount;
    player.hurt = 0.95;
    const dx = player.x - fromX;
    const dy = player.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    player.vx += (dx / d) * 260;
    player.vy += (dy / d) * 260;
    toast('Ouch — mind the locals.', 1.4);
  }

  function updateWorld(dt) {
    time += dt;

    /* vent bubbles */
    for (const v of vents) {
      v.t += dt * v.rate;
      while (v.t >= 1) {
        v.t -= 1;
        spawnBubble(v.x + rand(-8, 8), v.y - rand(0, 30), rand(2, 5), rand(55, 95));
      }
    }

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.life += dt;
      b.y -= b.vy * dt;
      b.x += Math.sin(b.life * 2.4 + b.seed) * 12 * dt;
      if (b.y < -30) {
        bubbles.splice(i, 1);
        continue;
      }
      const d = Math.hypot(b.x - player.x, b.y - player.y);
      if (d < b.r + player.r + 6) {
        player.oxygen = clamp(player.oxygen + 13, 0, 100);
        bubbles.splice(i, 1);
      }
    }

    /* fish */
    for (const f of fish) {
      const dx = f.x - player.x;
      const dy = f.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 230) {
        const push = (1 - d / 230) * 460;
        f.vx += (dx / d) * push * dt;
        f.vy += (dy / d) * push * dt;
      } else {
        f.phase += dt;
        f.vx += Math.cos(f.phase * 0.8) * 26 * dt;
        f.vy += Math.sin(f.phase * 1.4) * 20 * dt;
      }
      const damp = Math.exp(-1.1 * dt);
      f.vx *= damp;
      f.vy *= damp;
      f.x = clamp(f.x + f.vx * dt, 20, WORLD.width - 20);
      f.y = clamp(f.y + f.vy * dt, 60, floorY(f.x) - 20);
    }

    /* jellyfish */
    for (const j of jellies) {
      j.phase += dt * 0.7;
      j.y = j.baseY + Math.sin(j.phase) * 42;
      j.x += j.drift * dt;
      if (j.x < 40) j.x = WORLD.width - 40;
      if (j.x > WORLD.width - 40) j.x = 40;

      const d = Math.hypot(j.x - player.x, j.y - player.y);
      if (d < j.r + player.r - 4) damage(13, j.x, j.y);
    }

    /* anglerfish */
    for (const a of anglers) {
      const dx = player.x - a.x;
      const dy = player.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      a.phase += dt;

      if (d < 430 && player.y > 700) {
        a.vx += (dx / d) * 260 * dt;
        a.vx *= Math.exp(-0.7 * dt);
        a.y += (dy / d) * 62 * dt;
      } else {
        // lazy patrol around their home
        if (a.x < a.homeX - 420) a.dir = 1;
        if (a.x > a.homeX + 420) a.dir = -1;
        a.vx = lerp(a.vx, a.dir * 46, 1 - Math.exp(-1.5 * dt));
        a.y += Math.sin(a.phase * 0.8) * 10 * dt;
      }

      a.x = clamp(a.x + a.vx * dt, 40, WORLD.width - 40);
      a.y = clamp(a.y, 620, floorY(a.x) - 40);

      const hit = Math.hypot(a.x - player.x, a.y - player.y);
      if (hit < a.size * 0.95 + player.r) damage(26, a.x, a.y);
    }

    /* pearls */
    for (const p of pearls) {
      if (p.taken) continue;
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d < p.r + player.r) {
        p.taken = true;
        player.pearls++;
        player.oxygen = clamp(player.oxygen + 14, 0, 100);
        for (let i = 0; i < 10; i++) spawnBubble(p.x + rand(-12, 12), p.y + rand(-12, 12), rand(1.2, 3), rand(30, 70));
        toast(`Sea-light ${player.pearls}/${WORLD.pearlCount}`, 1.6);
        if (player.pearls === WORLD.pearlCount) toast('All sea-light found — surface now!', 4);
      }
    }

    /* return to the surface to win */
    if (player.pearls === WORLD.pearlCount && player.y < 60) {
      endRun(true);
    }
  }

  function updateCamera(dt) {
    const targetX = player.x - W / 2 + player.vx * 0.18;
    const targetY = player.y - H / 2 + player.vy * 0.12;
    const k = 1 - Math.exp(-4.2 * dt);
    cam.x = lerp(cam.x, targetX, k);
    cam.y = lerp(cam.y, targetY, k);
    cam.x = clamp(cam.x, 0, WORLD.width - W);
    cam.y = clamp(cam.y, 0, WORLD.floor + 260 - H);
  }

  /* ------------------------------ render ----------------------------- */

  function drawBackground() {
    const top = waterColor(cam.y);
    const bottom = waterColor(cam.y + H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(top));
    g.addColorStop(1, rgb(bottom));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // sun shafts, only near the surface
    const surfaceVis = clamp(1 - cam.y / 900, 0, 1);
    if (surfaceVis > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const bx = ((i * 337) % 2000) * 1.6 - cam.x * 0.12;
        const sway = Math.sin(time * 0.25 + i) * 40;
        const x = ((bx + sway) % (W + 500)) - 200;
        const width = 60 + (i % 3) * 46;
        const beam = ctx.createLinearGradient(x, 0, x + width, H * 0.75);
        beam.addColorStop(0, `rgba(180, 250, 255, ${0.14 * surfaceVis})`);
        beam.addColorStop(1, 'rgba(180, 250, 255, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + width, 0);
        ctx.lineTo(x + width + 130, H * 0.85);
        ctx.lineTo(x + 110, H * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawRidge(parallax, baseY, amp, freq, seed, color) {
    ctx.beginPath();
    const yShift = -cam.y * parallax * 0.55;
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 24; x += 24) {
      const wx = x + cam.x * parallax;
      const y = baseY + yShift + Math.sin(wx * freq + seed) * amp + Math.sin(wx * freq * 2.4 + seed * 1.7) * amp * 0.4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawTerrain() {
    const x0 = cam.x - 60;
    const x1 = cam.x + W + 60;

    ctx.beginPath();
    ctx.moveTo(x0, floorY(x0));
    for (let x = x0; x <= x1; x += 22) ctx.lineTo(x, floorY(x));
    ctx.lineTo(x1, cam.y + H + 200);
    ctx.lineTo(x0, cam.y + H + 200);
    ctx.closePath();

    const g = ctx.createLinearGradient(0, cam.y + 900, 0, cam.y + H + 100);
    g.addColorStop(0, '#0a2b3d');
    g.addColorStop(1, '#04101c');
    ctx.fillStyle = g;
    ctx.fill();

    // rim light along the sand
    ctx.beginPath();
    ctx.moveTo(x0, floorY(x0));
    for (let x = x0; x <= x1; x += 22) ctx.lineTo(x, floorY(x));
    ctx.strokeStyle = 'rgba(90, 210, 220, 0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // kelp silhouettes
    for (const k of kelp) {
      if (k.x < cam.x - 200 || k.x > cam.x + W + 200) continue;
      const sway = Math.sin(time * 0.8 * k.sway + k.phase) * 26;
      ctx.beginPath();
      ctx.moveTo(k.x, k.base);
      ctx.quadraticCurveTo(k.x + sway * 0.5, k.base - k.height * 0.6, k.x + sway, k.base - k.height);
      ctx.strokeStyle = `hsla(${k.hue}, 55%, 32%, 0.85)`;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function drawPlankton() {
    for (const p of plankton) {
      const sx = p.x - cam.x;
      const sy = p.y - cam.y;
      if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
      const twinkle = 0.6 + Math.sin(time * 1.6 + p.p) * 0.4;
      const nearLight = clamp(1 - Math.hypot(p.x - player.x, p.y - player.y) / 520, 0, 1);
      ctx.fillStyle = `rgba(190, 245, 255, ${p.a * twinkle * (0.35 + nearLight)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, p.r, 0, TAU);
      ctx.fill();
    }
  }

  function drawPearls() {
    for (const p of pearls) {
      if (p.taken) continue;
      if (p.x < cam.x - 80 || p.x > cam.x + W + 80 || p.y < cam.y - 80 || p.y > cam.y + H + 80) continue;
      const pulse = 1 + Math.sin(time * 2.2 + p.phase) * 0.12;
      const x = p.x - cam.x;
      const y = p.y - cam.y;

      const glow = ctx.createRadialGradient(x, y, 0, x, y, p.r * 4.4 * pulse);
      glow.addColorStop(0, 'rgba(255, 226, 150, 0.55)');
      glow.addColorStop(0.4, 'rgba(255, 196, 96, 0.18)');
      glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, p.r * 4.4 * pulse, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(x, y, p.r * 0.55 * pulse, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawBubbles() {
    for (const b of bubbles) {
      const x = b.x - cam.x;
      const y = b.y - cam.y;
      if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      ctx.beginPath();
      ctx.arc(x, y, b.r, 0, TAU);
      ctx.strokeStyle = 'rgba(190, 245, 255, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x - b.r * 0.3, y - b.r * 0.3, Math.max(0.4, b.r * 0.28), 0, TAU);
      ctx.fillStyle = 'rgba(230, 252, 255, 0.7)';
      ctx.fill();
    }
  }

  function drawFish() {
    for (const f of fish) {
      const x = f.x - cam.x;
      const y = f.y - cam.y;
      if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
      const angle = Math.atan2(f.vy, f.vx);
      const s = f.size;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, s, s * 0.48, 0, 0, TAU);
      ctx.fillStyle = `hsla(${f.hue}, 78%, 62%, 0.92)`;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.9, 0);
      ctx.lineTo(-s * 1.9, -s * 0.55);
      ctx.lineTo(-s * 1.9, s * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s * 0.45, -s * 0.12, Math.max(0.7, s * 0.13), 0, TAU);
      ctx.fillStyle = '#05141d';
      ctx.fill();
      ctx.restore();
    }
  }

  function drawJellies() {
    for (const j of jellies) {
      const x = j.x - cam.x;
      const y = j.y - cam.y;
      if (x < -80 || x > W + 80 || y < -80 || y > H + 80) continue;
      const bell = ctx.createRadialGradient(x, y - j.r * 0.3, 0, x, y, j.r * 1.8);
      bell.addColorStop(0, `hsla(${j.hue}, 90%, 78%, 0.55)`);
      bell.addColorStop(1, `hsla(${j.hue}, 90%, 60%, 0)`);
      ctx.fillStyle = bell;
      ctx.beginPath();
      ctx.arc(x, y, j.r * 1.8, 0, TAU);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, j.r, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = `hsla(${j.hue}, 85%, 72%, 0.5)`;
      ctx.fill();

      for (let i = 0; i < 4; i++) {
        const tx = x - j.r * 0.6 + i * j.r * 0.4;
        ctx.beginPath();
        ctx.moveTo(tx, y);
        ctx.quadraticCurveTo(tx + Math.sin(time * 2 + i + j.phase) * 8, y + j.r, tx + Math.cos(time * 1.7 + i) * 6, y + j.r * 1.9);
        ctx.strokeStyle = `hsla(${j.hue}, 80%, 74%, 0.45)`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }

  function drawAnglers() {
    for (const a of anglers) {
      const x = a.x - cam.x;
      const y = a.y - cam.y;
      if (x < -120 || x > W + 120 || y < -120 || y > H + 120) continue;
      const s = a.size;

      // lure
      const lx = x + Math.cos(time * 1.6 + a.phase) * s * 0.5;
      const ly = y - s * 1.15;
      const lure = ctx.createRadialGradient(lx, ly, 0, lx, ly, s * 1.1);
      lure.addColorStop(0, 'rgba(160, 255, 235, 0.85)');
      lure.addColorStop(1, 'rgba(120, 255, 220, 0)');
      ctx.fillStyle = lure;
      ctx.beginPath();
      ctx.arc(lx, ly, s * 1.1, 0, TAU);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, s, 0, TAU);
      ctx.fillStyle = '#07151f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 200, 200, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // jaw
      ctx.beginPath();
      ctx.moveTo(x + s * 0.35, y - s * 0.25);
      ctx.lineTo(x + s * 1.35, y + s * 0.1);
      ctx.lineTo(x + s * 0.35, y + s * 0.42);
      ctx.closePath();
      ctx.fillStyle = '#0a1e2b';
      ctx.fill();

      // eye
      ctx.beginPath();
      ctx.arc(x + s * 0.35, y - s * 0.4, 2.6, 0, TAU);
      ctx.fillStyle = '#9ff5e6';
      ctx.fill();
    }
  }

  function drawPlayer() {
    const x = player.x - cam.x;
    const y = player.y - cam.y;

    // glow around the diver
    const halo = ctx.createRadialGradient(x, y, 0, x, y, 300);
    halo.addColorStop(0, 'rgba(120, 235, 240, 0.12)');
    halo.addColorStop(1, 'rgba(120, 235, 240, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, 300, 0, TAU);
    ctx.fill();

    // trail bubbles
    for (const t of player.trail) {
      ctx.beginPath();
      ctx.arc(t.x - cam.x, t.y - cam.y, t.r, 0, TAU);
      ctx.strokeStyle = `rgba(190, 245, 255, ${t.life * 0.6})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clamp(player.vy / 900, -0.35, 0.35));
    ctx.scale(player.facing, 1);

    // fins
    ctx.beginPath();
    ctx.moveTo(-10, 6);
    ctx.lineTo(-30, 18);
    ctx.lineTo(-24, 0);
    ctx.closePath();
    ctx.fillStyle = '#1a6f86';
    ctx.fill();

    // tank
    ctx.beginPath();
    ctx.roundRect(-12, -16, 22, 12, 4);
    ctx.fillStyle = '#9ad4ff';
    ctx.fill();

    // body
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 11, 0, 0, TAU);
    ctx.fillStyle = '#ffb454';
    ctx.fill();

    // head + mask
    ctx.beginPath();
    ctx.arc(13, -7, 9.5, 0, TAU);
    ctx.fillStyle = '#ffe0b0';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(16, -8, 6, 4.6, 0.2, 0, TAU);
    ctx.fillStyle = '#0a2b38';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(17.5, -9, 2, 1.4, 0.2, 0, TAU);
    ctx.fillStyle = 'rgba(160, 240, 255, 0.9)';
    ctx.fill();

    ctx.restore();

    // hurt flash ring
    if (player.hurt > 0) {
      ctx.beginPath();
      ctx.arc(x, y, 30 + (1 - player.hurt) * 26, 0, TAU);
      ctx.strokeStyle = `rgba(255, 110, 110, ${player.hurt * 0.8})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  function drawDarkness() {
    const x = player.x - cam.x;
    const y = player.y - cam.y;
    const depth = clamp(player.y / 1400, 0, 1);
    const alpha = lerp(0.05, 0.8, depth);
    const radius = lerp(760, 330, depth);

    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, 'rgba(1, 8, 20, 0)');
    g.addColorStop(0.55, `rgba(1, 8, 20, ${alpha * 0.5})`);
    g.addColorStop(1, `rgba(1, 8, 20, ${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // low-air / low-hull vignette
    const stress = Math.max(1 - player.oxygen / 25, 1 - player.health / 35, 0);
    if (stress > 0) {
      const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
      v.addColorStop(0, 'rgba(255, 40, 60, 0)');
      v.addColorStop(1, `rgba(255, 40, 60, ${stress * 0.35})`);
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function updateHUD() {
    hud.oxygenFill.style.width = player.oxygen + '%';
    hud.oxygenText.textContent = Math.round(player.oxygen) + '%';
    hud.healthFill.style.width = player.health + '%';
    hud.healthText.textContent = Math.round(player.health) + '%';
    hud.staminaFill.style.width = player.stamina + '%';
    hud.staminaText.textContent = Math.round(player.stamina) + '%';
    hud.depth.textContent = Math.round(player.y);
    hud.pearl.textContent = `${player.pearls}/${WORLD.pearlCount}`;
  }

  function draw() {
    drawBackground();
    drawRidge(0.35, H * 0.55, 55, 0.0016, 1.3, 'rgba(4, 26, 42, 0.55)');
    drawRidge(0.6, H * 0.72, 70, 0.0022, 4.1, 'rgba(3, 18, 32, 0.75)');

    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawTerrain();
    ctx.restore();

    drawPlankton();

    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawPearls();
    drawFish();
    drawJellies();
    drawAnglers();
    drawPlayer();
    drawBubbles();
    ctx.restore();

    drawDarkness();
  }

  /* ------------------------------ loop ------------------------------- */

  let last = performance.now();

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    if (mode === 'playing') {
      updatePlayer(dt);
      if (mode === 'playing') updateWorld(dt);
      updateCamera(dt);
      updateHUD();
      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) hud.toast.classList.add('hidden');
      }
    } else if (mode === 'menu') {
      // gentle idle camera drift behind the title card
      time += dt;
      updateCamera(dt);
    }

    draw();
    requestAnimationFrame(frame);
  }

  /* ---------------------------- boot -------------------------------- */

  resetWorld();
  cam.x = player.x - W / 2;
  cam.y = player.y - H / 2;
  requestAnimationFrame(frame);
})();
