(() => {
  'use strict';

  const OPERATIVES = {
    kairo: {
      name: 'Kairo',
      role: 'Void Gunslinger',
      color: '#ff2a4b',
      muzzleOffset: { x: 46, y: -62 },
      primary: { name: 'Pulse Revolvers', cooldown: 110, mode: 'bullet' },
      skill1: { name: 'Railgun Piercer', cooldown: 3200, mode: 'beam' },
      skill2: { name: 'Ricochet Barrage', cooldown: 6000, mode: 'barrage' },
      sprites: {
        idle: '/assets/sprites/kairo-idle.png',
        aim: '/assets/sprites/kairo-aim.png',
        fire: '/assets/sprites/kairo-fire.png',
        ult: '/assets/sprites/kairo-ult.png',
      },
    },
    nyx: {
      name: 'Nyx',
      role: 'Arcane Cyber-Mage',
      color: '#c084fc',
      muzzleOffset: { x: 38, y: -82 },
      primary: { name: 'Void Bolt', cooldown: 220, mode: 'void' },
      skill1: { name: 'Singularity Rift', cooldown: 4500, mode: 'singularity' },
      skill2: { name: 'Meteor Protocol', cooldown: 6500, mode: 'meteor' },
      sprites: {
        idle: '/assets/sprites/nyx-idle.png',
        aim: '/assets/sprites/nyx-aim.png',
        fire: '/assets/sprites/nyx-fire.png',
        ult: '/assets/sprites/nyx-ult.png',
      },
    },
    raze: {
      name: 'Raze',
      role: 'Mecha-Blade Ronin',
      color: '#22d3ee',
      muzzleOffset: { x: 44, y: -68 },
      primary: { name: 'Phantom Slash', cooldown: 190, mode: 'slash' },
      skill1: { name: 'Judgement Cut', cooldown: 3800, mode: 'judgement' },
      skill2: { name: 'Shockwave Slam', cooldown: 5800, mode: 'slam' },
      sprites: {
        idle: '/assets/sprites/raze-idle.png',
        aim: '/assets/sprites/raze-aim.png',
        fire: '/assets/sprites/raze-fire.png',
        ult: '/assets/sprites/raze-ult.png',
      },
    },
    valkyrie: {
      name: 'Valkyrie-09',
      role: 'Heavy Dragon-Cannon',
      color: '#fb923c',
      muzzleOffset: { x: 54, y: -66 },
      primary: { name: 'Plasma Flak', cooldown: 260, mode: 'flak' },
      skill1: { name: 'Dragonfire Sweep', cooldown: 4200, mode: 'flame' },
      skill2: { name: 'Desolation Core', cooldown: 7500, mode: 'nuke' },
      sprites: {
        idle: '/assets/sprites/valkyrie-idle.png',
        aim: '/assets/sprites/valkyrie-aim.png',
        fire: '/assets/sprites/valkyrie-fire.png',
        ult: '/assets/sprites/valkyrie-ult.png',
      },
    },
  };

  const CHAR_ORDER = ['kairo', 'nyx', 'raze', 'valkyrie'];
  const FX_LEVELS = ['Standard', 'High', 'Overkill'];

  const state = {
    mode: 'landing', // 'landing' | 'arena'
    combatMode: true,
    autoRampage: false,
    audioEnabled: true,
    fxLevelIndex: 2, // Overkill default
    activeChar: 'kairo',
    currentUrl: '',
    strikes: 0,
    combo: 0,
    comboTimer: 0,
    integrity: 100,
    pointer: { x: window.innerWidth * 0.6, y: window.innerHeight * 0.45, down: false, inside: false },
    cooldowns: { primary: 0, skill1: 0, skill2: 0 },
    autoTimer: 0,
  };

  // Preload sprite images for instant pose swaps & canvas afterimages
  const loadedImages = {};
  for (const [key, op] of Object.entries(OPERATIVES)) {
    loadedImages[key] = {};
    for (const [pose, src] of Object.entries(op.sprites)) {
      const img = new Image();
      img.src = src;
      loadedImages[key][pose] = img;
    }
  }

  // DOM Elements
  const body = document.body;
  const landingForm = document.getElementById('landing-search-form');
  const landingInput = document.getElementById('landing-url-input');
  const arenaForm = document.getElementById('arena-url-form');
  const arenaInput = document.getElementById('arena-url-input');
  const brandHome = document.getElementById('brand-home');
  const presetDrawer = document.getElementById('preset-drawer');
  const btnQuickTargets = document.getElementById('btn-quick-targets');
  const ctrlAgent = document.getElementById('ctrl-agent');
  const ctrlAgentName = document.getElementById('ctrl-agent-name');
  const ctrlTargets = document.getElementById('ctrl-targets');
  const ctrlFx = document.getElementById('ctrl-fx');
  const ctrlFxLevel = document.getElementById('ctrl-fx-level');
  const ctrlAudio = document.getElementById('ctrl-audio');
  const ctrlAudioState = document.getElementById('ctrl-audio-state');
  const btnDockAudio = document.getElementById('btn-dock-audio');

  const arenaViewport = document.getElementById('arena-viewport');
  const targetFrame = document.getElementById('target-frame');
  const breachLoader = document.getElementById('breach-loader');
  const loaderTargetName = document.getElementById('loader-target-name');
  const fxCanvas = document.getElementById('fx-canvas');
  const fxCtx = fxCanvas.getContext('2d');
  const scarsCanvas = document.createElement('canvas');
  const scarsCtx = scarsCanvas.getContext('2d');

  const charStage = document.getElementById('character-stage');
  const charSprite = document.getElementById('char-sprite');
  const charAura = document.getElementById('char-aura');
  const reticle = document.getElementById('reticle');
  const reticleTag = document.getElementById('reticle-tag');
  const screenFlash = document.getElementById('screen-flash');

  const hudIntegrity = document.getElementById('hud-integrity');
  const hudStrikes = document.getElementById('hud-strikes');
  const hudCombo = document.getElementById('hud-combo');
  const btnCombatMode = document.getElementById('btn-combat-mode');
  const combatModeLabel = document.getElementById('combat-mode-label');
  const btnAutoRampage = document.getElementById('btn-auto-rampage');
  const btnResetPage = document.getElementById('btn-reset-page');
  const btnClearScars = document.getElementById('btn-clear-scars');

  const abPrimaryName = document.getElementById('ab-primary-name');
  const abSkill1Name = document.getElementById('ab-skill1-name');
  const abSkill2Name = document.getElementById('ab-skill2-name');
  const abSkill1Cd = document.getElementById('ab-skill1-cd');
  const abSkill2Cd = document.getElementById('ab-skill2-cd');

  // Hide preset drawer initially
  presetDrawer.classList.add('hidden');

  // --- Web Audio Synthesizer (Zero external files) ---
  let audioCtx = null;
  function ensureAudio() {
    if (!state.audioEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSfx(kind) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'gun') {
      // Punchy cyber-revolver crack
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210 + Math.random() * 40, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      noiseBurst(ctx, now, 0.08, 1800, 0.15);
    } else if (kind === 'railgun') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.34);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
      noiseBurst(ctx, now, 0.25, 2400, 0.22);
    } else if (kind === 'slash') {
      noiseBurst(ctx, now, 0.14, 3400, 0.18);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1250, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.13);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (kind === 'void') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === 'boom' || kind === 'nuke') {
      const dur = kind === 'nuke' ? 0.65 : 0.34;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'nuke' ? 120 : 150, now);
      osc.frequency.exponentialRampToValueAtTime(24, now + dur);
      gain.gain.setValueAtTime(kind === 'nuke' ? 0.34 : 0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
      noiseBurst(ctx, now, dur, 600, kind === 'nuke' ? 0.32 : 0.2);
    }
  }

  function noiseBurst(ctx, startTime, duration, filterFreq, volume) {
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.8);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(startTime);
  }

  // --- Ambient Ash Canvas (Landing) ---
  const ambientCanvas = document.getElementById('ambient-canvas');
  const ambientCtx = ambientCanvas.getContext('2d');
  const embers = Array.from({ length: 42 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.8 + Math.random() * 1.8,
    vx: -0.00025 + Math.random() * 0.00015,
    vy: -0.0004 - Math.random() * 0.0004,
    red: Math.random() < 0.24,
    a: 0.2 + Math.random() * 0.5,
  }));

  function resizeCanvases() {
    const aw = window.innerWidth;
    const ah = window.innerHeight;
    ambientCanvas.width = aw;
    ambientCanvas.height = ah;

    const rect = arenaViewport.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (fxCanvas.width !== w || fxCanvas.height !== h) {
      // Preserve existing scars on resize
      const temp = document.createElement('canvas');
      temp.width = scarsCanvas.width || 1;
      temp.height = scarsCanvas.height || 1;
      temp.getContext('2d').drawImage(scarsCanvas, 0, 0);

      fxCanvas.width = w;
      fxCanvas.height = h;
      scarsCanvas.width = w;
      scarsCanvas.height = h;
      scarsCtx.drawImage(temp, 0, 0);
    }
  }
  window.addEventListener('resize', resizeCanvases);

  // --- Live Character Animator ---
  const charState = {
    x: 240,
    y: 420,
    tx: 240,
    ty: 420,
    vx: 0,
    vy: 0,
    facing: 1,
    pose: 'idle',
    poseTimer: 0,
    recoilX: 0,
    recoilY: 0,
    scalePop: 1,
    afterimageTimer: 0,
  };

  function setCharacterPose(pose, durationMs = 200) {
    charState.pose = pose;
    charState.poseTimer = durationMs;
    const op = OPERATIVES[state.activeChar];
    if (charSprite.getAttribute('src') !== op.sprites[pose]) {
      charSprite.src = op.sprites[pose];
    }
  }

  function getMuzzleWorldPos() {
    const op = OPERATIVES[state.activeChar];
    return {
      x: charState.x + op.muzzleOffset.x * charState.facing,
      y: charState.y + op.muzzleOffset.y,
    };
  }

  // --- Combat Simulation Collections ---
  const projectiles = [];
  const particles = [];
  const shockwaves = [];
  const beams = [];
  const slashes = [];
  const singularities = [];
  const afterimages = [];
  const nukes = [];
  let shakeTime = 0;
  let shakeIntensity = 0;

  function triggerShake(intensity, ms) {
    const mult = [0.5, 1.0, 1.35][state.fxLevelIndex];
    shakeIntensity = Math.max(shakeIntensity, intensity * mult);
    shakeTime = Math.max(shakeTime, ms);
  }

  function triggerFlash(color = '#ffffff', opacity = 0.25) {
    screenFlash.style.background = color;
    screenFlash.style.opacity = String(opacity);
    screenFlash.style.transition = 'none';
    requestAnimationFrame(() => {
      screenFlash.style.transition = 'opacity 180ms ease-out';
      screenFlash.style.opacity = '0';
    });
  }

  function sendBridgeStrike(x, y, radius, mode) {
    state.strikes++;
    state.combo++;
    state.comboTimer = 1800;
    hudStrikes.textContent = String(state.strikes);
    hudCombo.textContent = `${state.combo}x`;

    if (targetFrame && targetFrame.contentWindow) {
      targetFrame.contentWindow.postMessage(
        { type: 'desolate:strike', x, y, radius, mode },
        '*'
      );
    }
  }

  // --- Persistent Scar Drawing ---
  function drawBulletScar(x, y, accent) {
    scarsCtx.save();
    scarsCtx.translate(x, y);

    // Outer scorch halo
    const grad = scarsCtx.createRadialGradient(0, 0, 2, 0, 0, 22);
    grad.addColorStop(0, 'rgba(8, 10, 14, 0.92)');
    grad.addColorStop(0.35, 'rgba(18, 20, 26, 0.55)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    scarsCtx.fillStyle = grad;
    scarsCtx.beginPath();
    scarsCtx.arc(0, 0, 22, 0, Math.PI * 2);
    scarsCtx.fill();

    // Radiating cracks
    scarsCtx.strokeStyle = 'rgba(14, 16, 22, 0.72)';
    scarsCtx.lineWidth = 1.2;
    const crackCount = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < crackCount; i++) {
      const ang = (i / crackCount) * Math.PI * 2 + Math.random() * 0.4;
      const len = 10 + Math.random() * 18;
      scarsCtx.beginPath();
      scarsCtx.moveTo(0, 0);
      scarsCtx.lineTo(Math.cos(ang + 0.1) * len * 0.5, Math.sin(ang + 0.1) * len * 0.5);
      scarsCtx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
      scarsCtx.stroke();
    }

    // Core dark puncture
    scarsCtx.fillStyle = '#050608';
    scarsCtx.beginPath();
    scarsCtx.arc(0, 0, 4.5 + Math.random() * 2, 0, Math.PI * 2);
    scarsCtx.fill();

    // Glowing ember rim
    scarsCtx.strokeStyle = accent;
    scarsCtx.globalAlpha = 0.55;
    scarsCtx.lineWidth = 1;
    scarsCtx.beginPath();
    scarsCtx.arc(0, 0, 5.5, 0, Math.PI * 2);
    scarsCtx.stroke();

    scarsCtx.restore();
  }

  function drawBlastScar(x, y, radius, glowColor) {
    scarsCtx.save();
    scarsCtx.translate(x, y);

    const grad = scarsCtx.createRadialGradient(0, 0, radius * 0.12, 0, 0, radius);
    grad.addColorStop(0, 'rgba(6, 7, 10, 0.94)');
    grad.addColorStop(0.55, 'rgba(15, 16, 21, 0.72)');
    grad.addColorStop(0.82, 'rgba(30, 18, 16, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    scarsCtx.fillStyle = grad;
    scarsCtx.beginPath();
    scarsCtx.arc(0, 0, radius, 0, Math.PI * 2);
    scarsCtx.fill();

    // Magma / energy fissures
    scarsCtx.strokeStyle = glowColor;
    scarsCtx.globalAlpha = 0.5;
    scarsCtx.lineWidth = 1.4;
    const rays = 9;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + Math.random() * 0.3;
      const r1 = radius * 0.15;
      const r2 = radius * (0.55 + Math.random() * 0.38);
      scarsCtx.beginPath();
      scarsCtx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      scarsCtx.lineTo(Math.cos(ang + 0.08) * (r1 + r2) * 0.5, Math.sin(ang + 0.08) * (r1 + r2) * 0.5);
      scarsCtx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
      scarsCtx.stroke();
    }
    scarsCtx.restore();
  }

  function drawSlashScar(x, y, angle, length, color) {
    scarsCtx.save();
    scarsCtx.translate(x, y);
    scarsCtx.rotate(angle);

    scarsCtx.strokeStyle = 'rgba(6, 8, 12, 0.85)';
    scarsCtx.lineWidth = 6;
    scarsCtx.lineCap = 'round';
    scarsCtx.beginPath();
    scarsCtx.moveTo(-length / 2, 0);
    scarsCtx.lineTo(length / 2, 0);
    scarsCtx.stroke();

    scarsCtx.strokeStyle = color;
    scarsCtx.globalAlpha = 0.65;
    scarsCtx.lineWidth = 1.5;
    scarsCtx.beginPath();
    scarsCtx.moveTo(-length / 2, 0);
    scarsCtx.lineTo(length / 2, 0);
    scarsCtx.stroke();

    scarsCtx.restore();
  }

  function spawnParticles(x, y, color, count, speed = 7, gravity = 0.25, shell = false) {
    const mult = [0.55, 1, 1.5][state.fxLevelIndex];
    const total = Math.max(2, Math.round(count * mult));
    for (let i = 0; i < total; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.9) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (shell ? 3.5 : 1.2),
        size: shell ? 3.2 : 1.8 + Math.random() * 3.2,
        life: 0,
        maxLife: shell ? 42 : 20 + Math.random() * 22,
        color,
        gravity,
        shell,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.35,
      });
    }
  }

  function spawnAfterimage(tint) {
    const img = loadedImages[state.activeChar]?.[charState.pose];
    if (!img || !img.complete) return;
    afterimages.push({
      img,
      x: charState.x,
      y: charState.y,
      facing: charState.facing,
      life: 0,
      maxLife: 16,
      tint,
    });
  }

  // --- Character Combat Actions ---
  function moveCharacterNear(targetX, targetY, offsetDist = 170) {
    const w = fxCanvas.width;
    const h = fxCanvas.height;
    const side = targetX > w * 0.5 ? -1 : 1;
    charState.tx = Math.max(76, Math.min(w - 76, targetX + side * offsetDist));
    charState.ty = Math.max(150, Math.min(h - 70, targetY + 48));
    charState.facing = targetX >= charState.x ? 1 : -1;
  }

  function performPrimary(tx, ty) {
    if (state.cooldowns.primary > 0) return;
    const op = OPERATIVES[state.activeChar];
    state.cooldowns.primary = op.primary.cooldown;

    charState.facing = tx >= charState.x ? 1 : -1;
    moveCharacterNear(tx, ty, state.activeChar === 'raze' ? 54 : 185);
    setCharacterPose('fire', 210);

    const muzzle = getMuzzleWorldPos();
    const dx = tx - muzzle.x;
    const dy = ty - muzzle.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);

    if (state.activeChar === 'kairo') {
      playSfx('gun');
      charState.recoilX = -charState.facing * 9;
      charState.recoilY = -3;
      triggerShake(4, 90);

      // Eject brass shell casing
      spawnParticles(muzzle.x - charState.facing * 14, muzzle.y - 6, '#facc15', 1, 3.5, 0.34, true);

      // Instant tracer projectile + impact
      projectiles.push({
        kind: 'bullet',
        x: muzzle.x,
        y: muzzle.y,
        tx,
        ty,
        vx: (dx / dist) * 38,
        vy: (dy / dist) * 38,
        color: '#ff2a4b',
        radius: 3.5,
        onHit: (hx, hy) => {
          drawBulletScar(hx, hy, '#ff2a4b');
          spawnParticles(hx, hy, '#ff2a4b', 12, 7.5, 0.22);
          spawnParticles(hx, hy, '#fde047', 5, 5, 0.28);
          shockwaves.push({ x: hx, y: hy, r: 4, maxR: 28, color: '#ff2a4b', life: 0, maxLife: 12 });
          sendBridgeStrike(hx, hy, 26, 'bullet');
        },
      });
    } else if (state.activeChar === 'nyx') {
      playSfx('void');
      charState.recoilX = -charState.facing * 5;
      triggerShake(3.5, 90);
      projectiles.push({
        kind: 'orb',
        x: muzzle.x,
        y: muzzle.y,
        tx,
        ty,
        vx: (dx / dist) * 20,
        vy: (dy / dist) * 20,
        color: '#c084fc',
        radius: 8,
        onHit: (hx, hy) => {
          drawBlastScar(hx, hy, 42, '#c084fc');
          spawnParticles(hx, hy, '#c084fc', 16, 6.5, 0.08);
          spawnParticles(hx, hy, '#ff2a4b', 8, 5, 0.1);
          shockwaves.push({ x: hx, y: hy, r: 6, maxR: 54, color: '#c084fc', life: 0, maxLife: 18 });
          sendBridgeStrike(hx, hy, 52, 'blast');
        },
      });
    } else if (state.activeChar === 'raze') {
      playSfx('slash');
      spawnAfterimage('#22d3ee');
      // Rapid dash right beside target
      charState.x = Math.max(70, Math.min(fxCanvas.width - 70, tx - charState.facing * 58));
      charState.y = Math.max(150, Math.min(fxCanvas.height - 60, ty + 32));
      charState.tx = charState.x;
      charState.ty = charState.y;
      spawnAfterimage('#22d3ee');
      triggerShake(5.5, 110);

      const slashAng = ang + (Math.random() - 0.5) * 0.6;
      slashes.push({ x: tx, y: ty, angle: slashAng, len: 135, color: '#22d3ee', life: 0, maxLife: 14 });
      drawSlashScar(tx, ty, slashAng, 110, '#22d3ee');
      spawnParticles(tx, ty, '#22d3ee', 14, 8, 0.14);
      sendBridgeStrike(tx, ty, 54, 'slice');
    } else if (state.activeChar === 'valkyrie') {
      playSfx('boom');
      charState.recoilX = -charState.facing * 13;
      charState.recoilY = -4;
      triggerShake(6.5, 130);
      projectiles.push({
        kind: 'flak',
        x: muzzle.x,
        y: muzzle.y,
        tx,
        ty,
        vx: (dx / dist) * 26,
        vy: (dy / dist) * 26,
        color: '#fb923c',
        radius: 7,
        onHit: (hx, hy) => {
          drawBlastScar(hx, hy, 56, '#fb923c');
          spawnParticles(hx, hy, '#fb923c', 22, 9.5, 0.25);
          spawnParticles(hx, hy, '#ff2a4b', 10, 7, 0.2);
          shockwaves.push({ x: hx, y: hy, r: 8, maxR: 72, color: '#fb923c', life: 0, maxLife: 18 });
          sendBridgeStrike(hx, hy, 64, 'blast');
        },
      });
    }
  }

  function performSkill1(tx, ty) {
    if (state.cooldowns.skill1 > 0) return;
    const op = OPERATIVES[state.activeChar];
    state.cooldowns.skill1 = op.skill1.cooldown;

    charState.facing = tx >= charState.x ? 1 : -1;
    setCharacterPose('ult', 480);
    const muzzle = getMuzzleWorldPos();

    if (state.activeChar === 'kairo') {
      // Railgun Piercer across entire width through cursor
      playSfx('railgun');
      charState.recoilX = -charState.facing * 18;
      triggerShake(11, 240);
      triggerFlash('#ff2a4b', 0.16);

      const ang = Math.atan2(ty - muzzle.y, tx - muzzle.x);
      const ex = muzzle.x + Math.cos(ang) * 1600;
      const ey = muzzle.y + Math.sin(ang) * 1600;
      beams.push({ x1: muzzle.x, y1: muzzle.y, x2: ex, y2: ey, color: '#ff2a4b', width: 22, life: 0, maxLife: 22 });

      // March along beam to scorch & destroy multiple DOM nodes!
      for (let d = 60; d < 1100; d += 95) {
        const bx = muzzle.x + Math.cos(ang) * d;
        const by = muzzle.y + Math.sin(ang) * d;
        if (bx < 0 || bx > fxCanvas.width || by < 0 || by > fxCanvas.height) break;
        drawBlastScar(bx, by, 28, '#ff2a4b');
        spawnParticles(bx, by, '#ff2a4b', 8, 7, 0.16);
        sendBridgeStrike(bx, by, 44, 'blast');
      }
    } else if (state.activeChar === 'nyx') {
      // Singularity Rift
      playSfx('void');
      triggerShake(7, 260);
      singularities.push({
        x: tx,
        y: ty,
        life: 0,
        maxLife: 85,
        radius: 95,
      });
    } else if (state.activeChar === 'raze') {
      // Judgement Cut (8 rapid criss-cross slashes)
      playSfx('slash');
      spawnAfterimage('#22d3ee');
      charState.x = Math.max(80, Math.min(fxCanvas.width - 80, tx));
      charState.y = Math.max(150, Math.min(fxCanvas.height - 60, ty + 20));
      charState.tx = charState.x;
      charState.ty = charState.y;
      triggerFlash('#22d3ee', 0.14);
      triggerShake(10, 260);

      for (let i = 0; i < 8; i++) {
        setTimeout(() => {
          playSfx('slash');
          const ox = tx + (Math.random() - 0.5) * 140;
          const oy = ty + (Math.random() - 0.5) * 110;
          const ang = Math.random() * Math.PI;
          slashes.push({ x: ox, y: oy, angle: ang, len: 210, color: '#22d3ee', life: 0, maxLife: 18 });
          drawSlashScar(ox, oy, ang, 175, '#22d3ee');
          spawnParticles(ox, oy, '#22d3ee', 10, 8, 0.1);
          sendBridgeStrike(ox, oy, 70, 'slice');
        }, i * 52);
      }
    } else if (state.activeChar === 'valkyrie') {
      // Dragonfire Sweep
      playSfx('boom');
      triggerShake(9, 320);
      const baseAng = Math.atan2(ty - muzzle.y, tx - muzzle.x);
      for (let i = -3; i <= 3; i++) {
        const a = baseAng + i * 0.11;
        const dist = 160 + Math.abs(i) * 35;
        const fx = muzzle.x + Math.cos(a) * dist;
        const fy = muzzle.y + Math.sin(a) * dist;
        beams.push({ x1: muzzle.x, y1: muzzle.y, x2: fx, y2: fy, color: '#fb923c', width: 16, life: 0, maxLife: 20 });
        drawBlastScar(fx, fy, 46, '#fb923c');
        spawnParticles(fx, fy, '#fb923c', 12, 8, 0.2);
        sendBridgeStrike(fx, fy, 64, 'blast');
      }
    }
  }

  function performSkill2(tx, ty) {
    if (state.cooldowns.skill2 > 0) return;
    const op = OPERATIVES[state.activeChar];
    state.cooldowns.skill2 = op.skill2.cooldown;

    charState.facing = tx >= charState.x ? 1 : -1;
    setCharacterPose('ult', 600);
    const muzzle = getMuzzleWorldPos();

    if (state.activeChar === 'kairo') {
      // Ricochet Barrage: 10 rapid crimson rounds fanning across target area
      triggerShake(8, 300);
      for (let i = 0; i < 10; i++) {
        setTimeout(() => {
          playSfx('gun');
          const ox = tx + (Math.random() - 0.5) * 260;
          const oy = ty + (Math.random() - 0.5) * 180;
          const m = getMuzzleWorldPos();
          const dx = ox - m.x;
          const dy = oy - m.y;
          const d = Math.hypot(dx, dy) || 1;
          projectiles.push({
            kind: 'bullet',
            x: m.x,
            y: m.y,
            tx: ox,
            ty: oy,
            vx: (dx / d) * 34,
            vy: (dy / d) * 34,
            color: '#ff2a4b',
            radius: 4,
            onHit: (hx, hy) => {
              drawBulletScar(hx, hy, '#ff2a4b');
              spawnParticles(hx, hy, '#ff2a4b', 10, 7, 0.2);
              sendBridgeStrike(hx, hy, 42, 'blast');
            },
          });
        }, i * 48);
      }
    } else if (state.activeChar === 'nyx') {
      // Meteor Protocol: 4 blazing meteors crash down from sky
      for (let i = 0; i < 4; i++) {
        setTimeout(() => {
          const ox = tx + (Math.random() - 0.5) * 260;
          const oy = ty + (Math.random() - 0.5) * 150;
          const sx = ox - 180;
          const sy = -40;
          const dx = ox - sx;
          const dy = oy - sy;
          const d = Math.hypot(dx, dy) || 1;
          projectiles.push({
            kind: 'meteor',
            x: sx,
            y: sy,
            tx: ox,
            ty: oy,
            vx: (dx / d) * 26,
            vy: (dy / d) * 26,
            color: '#ff2a4b',
            radius: 14,
            onHit: (hx, hy) => {
              playSfx('boom');
              triggerShake(11, 220);
              drawBlastScar(hx, hy, 78, '#ff2a4b');
              spawnParticles(hx, hy, '#ff2a4b', 26, 10, 0.22);
              spawnParticles(hx, hy, '#c084fc', 14, 8, 0.14);
              shockwaves.push({ x: hx, y: hy, r: 10, maxR: 115, color: '#ff2a4b', life: 0, maxLife: 22 });
              sendBridgeStrike(hx, hy, 95, 'blast');
            },
          });
        }, i * 130);
      }
    } else if (state.activeChar === 'raze') {
      // Shockwave Slam
      playSfx('boom');
      spawnAfterimage('#22d3ee');
      charState.x = tx;
      charState.y = ty + 26;
      charState.tx = charState.x;
      charState.ty = charState.y;
      triggerFlash('#22d3ee', 0.2);
      triggerShake(14, 340);

      drawBlastScar(tx, ty, 110, '#22d3ee');
      shockwaves.push({ x: tx, y: ty, r: 12, maxR: 185, color: '#22d3ee', life: 0, maxLife: 26 });
      shockwaves.push({ x: tx, y: ty, r: 6, maxR: 120, color: '#ff2a4b', life: 0, maxLife: 20 });
      spawnParticles(tx, ty, '#22d3ee', 34, 11, 0.18);
      sendBridgeStrike(tx, ty, 140, 'blast');
    } else if (state.activeChar === 'valkyrie') {
      // Desolation Core (Tactical Nuke)
      playSfx('void');
      nukes.push({ x: tx, y: ty, life: 0, maxLife: 45 });
    }
  }

  // --- Main Render Loop ---
  let lastTime = performance.now();

  function tick(now) {
    const dt = Math.min(40, now - lastTime);
    lastTime = now;

    // 1. Ambient Landing Embers
    if (state.mode === 'landing') {
      ambientCtx.clearRect(0, 0, ambientCanvas.width, ambientCanvas.height);
      for (const p of embers) {
        p.x += p.vx * (dt / 16);
        p.y += p.vy * (dt / 16);
        if (p.y < -0.02) {
          p.y = 1.02;
          p.x = Math.random();
        }
        if (p.x < -0.02) p.x = 1.02;
        ambientCtx.fillStyle = p.red
          ? `rgba(255, 42, 75, ${p.a})`
          : `rgba(215, 224, 240, ${p.a * 0.45})`;
        ambientCtx.beginPath();
        ambientCtx.arc(p.x * ambientCanvas.width, p.y * ambientCanvas.height, p.r, 0, Math.PI * 2);
        ambientCtx.fill();
      }
    }

    // 2. Arena Simulation
    if (state.mode === 'arena') {
      // Cooldowns & Combo decay
      for (const k of ['primary', 'skill1', 'skill2']) {
        if (state.cooldowns[k] > 0) {
          state.cooldowns[k] = Math.max(0, state.cooldowns[k] - dt);
        }
      }
      abSkill1Cd.textContent = state.cooldowns.skill1 > 0 ? `${(state.cooldowns.skill1 / 1000).toFixed(1)}s` : '';
      abSkill2Cd.textContent = state.cooldowns.skill2 > 0 ? `${(state.cooldowns.skill2 / 1000).toFixed(1)}s` : '';

      if (state.comboTimer > 0) {
        state.comboTimer -= dt;
        if (state.comboTimer <= 0) {
          state.combo = 0;
          hudCombo.textContent = '0x';
        }
      }

      // Auto-Fire when mouse held OR Autonomous Rampage
      if (state.pointer.down && state.combatMode) {
        performPrimary(state.pointer.x, state.pointer.y);
      }

      if (state.autoRampage) {
        state.autoTimer -= dt;
        if (state.autoTimer <= 0) {
          const rx = 120 + Math.random() * Math.max(200, fxCanvas.width - 240);
          const ry = 100 + Math.random() * Math.max(200, fxCanvas.height - 220);
          state.pointer.x = rx;
          state.pointer.y = ry;
          const roll = Math.random();
          if (roll < 0.14 && state.cooldowns.skill2 <= 0) {
            performSkill2(rx, ry);
            state.autoTimer = 540;
          } else if (roll < 0.34 && state.cooldowns.skill1 <= 0) {
            performSkill1(rx, ry);
            state.autoTimer = 440;
          } else {
            performPrimary(rx, ry);
            state.autoTimer = 210 + Math.random() * 140;
          }
        }
      }

      // Character spring physics & pose timer
      if (charState.poseTimer > 0) {
        charState.poseTimer -= dt;
        if (charState.poseTimer <= 0) {
          setCharacterPose(state.pointer.inside ? 'aim' : 'idle', 0);
        }
      }
      charAura.style.opacity = charState.pose === 'ult' ? '1' : '0';

      const prevX = charState.x;
      const prevY = charState.y;
      charState.vx = (charState.tx - charState.x) * 0.11;
      charState.vy = (charState.ty - charState.y) * 0.11;
      charState.x += charState.vx;
      charState.y += charState.vy;
      charState.recoilX *= 0.78;
      charState.recoilY *= 0.78;

      const speed = Math.hypot(charState.x - prevX, charState.y - prevY);
      if (speed > 11) {
        charState.afterimageTimer += dt;
        if (charState.afterimageTimer > 28) {
          charState.afterimageTimer = 0;
          spawnAfterimage(OPERATIVES[state.activeChar].color);
        }
      }

      const hoverBob = Math.sin(now * 0.004) * 4;
      const tilt = Math.max(-7, Math.min(7, charState.vx * 0.32));
      const sx = charState.x - 86 + charState.recoilX;
      const sy = charState.y - 160 + charState.recoilY + hoverBob;
      charStage.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) scaleX(${charState.facing}) rotate(${tilt.toFixed(2)}deg)`;

      // Screen Shake
      let shakeX = 0;
      let shakeY = 0;
      if (shakeTime > 0) {
        shakeTime -= dt;
        shakeX = (Math.random() - 0.5) * shakeIntensity;
        shakeY = (Math.random() - 0.5) * shakeIntensity;
        shakeIntensity *= 0.9;
        arenaViewport.style.transform = `translate3d(${shakeX.toFixed(1)}px, ${shakeY.toFixed(1)}px, 0)`;
      } else if (arenaViewport.style.transform) {
        arenaViewport.style.transform = '';
      }

      // Draw FX Canvas
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      fxCtx.drawImage(scarsCanvas, 0, 0);

      // Afterimages
      for (let i = afterimages.length - 1; i >= 0; i--) {
        const a = afterimages[i];
        a.life++;
        const alpha = 0.32 * (1 - a.life / a.maxLife);
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, alpha);
        fxCtx.translate(a.x, a.y - 74);
        fxCtx.scale(a.facing, 1);
        fxCtx.drawImage(a.img, -86, -86, 172, 172);
        fxCtx.restore();
        if (a.life >= a.maxLife) afterimages.splice(i, 1);
      }

      // Projectiles
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        const prevPx = p.x;
        const prevPy = p.y;
        p.x += p.vx;
        p.y += p.vy;

        // Trail
        fxCtx.save();
        fxCtx.strokeStyle = p.color;
        fxCtx.lineWidth = p.kind === 'meteor' ? 12 : p.radius * 1.4;
        fxCtx.lineCap = 'round';
        fxCtx.beginPath();
        fxCtx.moveTo(prevPx - p.vx * 0.9, prevPy - p.vy * 0.9);
        fxCtx.lineTo(p.x, p.y);
        fxCtx.stroke();

        fxCtx.fillStyle = '#ffffff';
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.radius * 0.7, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();

        const rem = Math.hypot(p.tx - p.x, p.ty - p.y);
        const stepLen = Math.hypot(p.vx, p.vy);
        if (rem <= stepLen * 1.1) {
          p.onHit(p.tx, p.ty);
          projectiles.splice(i, 1);
        }
      }

      // Beams
      for (let i = beams.length - 1; i >= 0; i--) {
        const b = beams[i];
        b.life++;
        const t = 1 - b.life / b.maxLife;
        fxCtx.save();
        fxCtx.globalAlpha = t;
        fxCtx.lineCap = 'round';
        fxCtx.strokeStyle = b.color;
        fxCtx.lineWidth = b.width * t;
        fxCtx.beginPath();
        fxCtx.moveTo(b.x1, b.y1);
        fxCtx.lineTo(b.x2, b.y2);
        fxCtx.stroke();

        fxCtx.strokeStyle = '#ffffff';
        fxCtx.lineWidth = Math.max(2, b.width * 0.35 * t);
        fxCtx.beginPath();
        fxCtx.moveTo(b.x1, b.y1);
        fxCtx.lineTo(b.x2, b.y2);
        fxCtx.stroke();
        fxCtx.restore();
        if (b.life >= b.maxLife) beams.splice(i, 1);
      }

      // Slashes
      for (let i = slashes.length - 1; i >= 0; i--) {
        const s = slashes[i];
        s.life++;
        const t = 1 - s.life / s.maxLife;
        fxCtx.save();
        fxCtx.translate(s.x, s.y);
        fxCtx.rotate(s.angle);
        fxCtx.globalAlpha = t;
        fxCtx.strokeStyle = s.color;
        fxCtx.lineWidth = 10 * t;
        fxCtx.lineCap = 'round';
        fxCtx.beginPath();
        fxCtx.moveTo(-s.len / 2, 0);
        fxCtx.lineTo(s.len / 2, 0);
        fxCtx.stroke();

        fxCtx.strokeStyle = '#ffffff';
        fxCtx.lineWidth = 3 * t;
        fxCtx.beginPath();
        fxCtx.moveTo(-s.len * 0.45, 0);
        fxCtx.lineTo(s.len * 0.45, 0);
        fxCtx.stroke();
        fxCtx.restore();
        if (s.life >= s.maxLife) slashes.splice(i, 1);
      }

      // Singularities
      for (let i = singularities.length - 1; i >= 0; i--) {
        const sg = singularities[i];
        sg.life++;
        const prog = sg.life / sg.maxLife;
        const r = sg.radius * Math.sin(prog * Math.PI);

        fxCtx.save();
        fxCtx.translate(sg.x, sg.y);
        const grad = fxCtx.createRadialGradient(0, 0, 4, 0, 0, Math.max(12, r));
        grad.addColorStop(0, '#050508');
        grad.addColorStop(0.45, 'rgba(192, 132, 252, 0.72)');
        grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
        fxCtx.fillStyle = grad;
        fxCtx.beginPath();
        fxCtx.arc(0, 0, Math.max(12, r), 0, Math.PI * 2);
        fxCtx.fill();

        fxCtx.strokeStyle = '#c084fc';
        fxCtx.lineWidth = 2;
        fxCtx.rotate(sg.life * 0.16);
        fxCtx.beginPath();
        fxCtx.arc(0, 0, Math.max(8, r * 0.65), 0, Math.PI * 1.4);
        fxCtx.stroke();
        fxCtx.restore();

        if (sg.life % 14 === 0) {
          sendBridgeStrike(sg.x, sg.y, 125, 'pull');
        }
        if (sg.life >= sg.maxLife) {
          playSfx('boom');
          triggerShake(12, 250);
          drawBlastScar(sg.x, sg.y, 115, '#c084fc');
          shockwaves.push({ x: sg.x, y: sg.y, r: 10, maxR: 170, color: '#c084fc', life: 0, maxLife: 24 });
          spawnParticles(sg.x, sg.y, '#c084fc', 32, 10, 0.12);
          sendBridgeStrike(sg.x, sg.y, 125, 'blast');
          singularities.splice(i, 1);
        }
      }

      // Desolation Core (Nuke countdown)
      for (let i = nukes.length - 1; i >= 0; i--) {
        const nk = nukes[i];
        nk.life++;
        const p = nk.life / nk.maxLife;
        fxCtx.save();
        fxCtx.translate(nk.x, nk.y);
        fxCtx.strokeStyle = '#fb923c';
        fxCtx.lineWidth = 2;
        fxCtx.beginPath();
        fxCtx.arc(0, 0, 26 * (1 - p * 0.5), 0, Math.PI * 2);
        fxCtx.stroke();
        fxCtx.fillStyle = p > 0.7 ? '#ffffff' : '#ff2a4b';
        fxCtx.beginPath();
        fxCtx.arc(0, 0, 8 + Math.sin(nk.life * 0.6) * 3, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();

        if (nk.life >= nk.maxLife) {
          playSfx('nuke');
          triggerFlash('#fff7ed', 0.48);
          triggerShake(18, 420);
          drawBlastScar(nk.x, nk.y, 175, '#fb923c');
          shockwaves.push({ x: nk.x, y: nk.y, r: 16, maxR: 290, color: '#fb923c', life: 0, maxLife: 32 });
          shockwaves.push({ x: nk.x, y: nk.y, r: 10, maxR: 210, color: '#ff2a4b', life: 0, maxLife: 26 });
          spawnParticles(nk.x, nk.y, '#fb923c', 45, 13, 0.22);
          spawnParticles(nk.x, nk.y, '#ff2a4b', 24, 10, 0.16);
          sendBridgeStrike(nk.x, nk.y, 210, 'nuke');
          nukes.splice(i, 1);
        }
      }

      // Shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.life++;
        const t = sw.life / sw.maxLife;
        const r = sw.r + (sw.maxR - sw.r) * (1 - Math.pow(1 - t, 3));
        fxCtx.save();
        fxCtx.globalAlpha = 1 - t;
        fxCtx.strokeStyle = sw.color;
        fxCtx.lineWidth = Math.max(1, 5 * (1 - t));
        fxCtx.beginPath();
        fxCtx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
        fxCtx.stroke();
        fxCtx.restore();
        if (sw.life >= sw.maxLife) shockwaves.splice(i, 1);
      }

      // Particles & Shell Casings
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life++;
        pt.vy += pt.gravity;
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.rot += pt.vRot;

        const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        fxCtx.save();
        fxCtx.globalAlpha = alpha;
        fxCtx.translate(pt.x, pt.y);
        fxCtx.rotate(pt.rot);
        fxCtx.fillStyle = pt.color;
        if (pt.shell) {
          fxCtx.fillRect(-3, -1.5, 6, 3);
        } else {
          fxCtx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
        }
        fxCtx.restore();
        if (pt.life >= pt.maxLife) particles.splice(i, 1);
      }
    }

    requestAnimationFrame(tick);
  }

  // --- UI Sync & Navigation ---
  function selectOperative(charId) {
    if (!OPERATIVES[charId]) return;
    state.activeChar = charId;
    const op = OPERATIVES[charId];
    ctrlAgentName.textContent = op.name;
    charSprite.src = op.sprites[charState.pose] || op.sprites.idle;

    abPrimaryName.textContent = op.primary.name;
    abSkill1Name.textContent = op.skill1.name;
    abSkill2Name.textContent = op.skill2.name;
    reticleTag.textContent = op.primary.name.toUpperCase();
    reticleTag.style.color = op.color;

    document.querySelectorAll('.roster-card').forEach((el) => {
      el.classList.toggle('active', el.dataset.char === charId);
    });
    document.querySelectorAll('.dock-char').forEach((el) => {
      el.classList.toggle('active', el.dataset.char === charId);
    });
  }

  function openWebsite(rawUrl) {
    const query = (rawUrl || '').trim();
    if (!query) return;

    state.currentUrl = query;
    landingInput.value = query;
    arenaInput.value = query;
    state.mode = 'arena';
    body.classList.remove('mode-landing');
    body.classList.add('mode-arena');

    // Reset scars & counters for fresh target
    scarsCtx.clearRect(0, 0, scarsCanvas.width, scarsCanvas.height);
    state.strikes = 0;
    state.combo = 0;
    state.integrity = 100;
    hudStrikes.textContent = '0';
    hudCombo.textContent = '0x';
    hudIntegrity.textContent = '100%';

    resizeCanvases();
    charState.x = Math.min(240, fxCanvas.width * 0.25);
    charState.y = fxCanvas.height - 110;
    charState.tx = charState.x;
    charState.ty = charState.y;

    loaderTargetName.textContent = query;
    breachLoader.classList.add('active');
    targetFrame.src = `/api/proxy?url=${encodeURIComponent(query)}`;
  }

  function returnToLaunchpad() {
    state.mode = 'landing';
    state.autoRampage = false;
    btnAutoRampage.classList.remove('active');
    body.classList.remove('mode-arena');
    body.classList.add('mode-landing');
    reticle.classList.remove('visible');
    targetFrame.src = 'about:blank';
  }

  function toggleCombatMode(force) {
    state.combatMode = typeof force === 'boolean' ? force : !state.combatMode;
    body.classList.toggle('browse-mode', !state.combatMode);
    btnCombatMode.classList.toggle('active', state.combatMode);
    combatModeLabel.textContent = state.combatMode ? 'Combat' : 'Browse';
  }

  function toggleAudio() {
    state.audioEnabled = !state.audioEnabled;
    ctrlAudioState.textContent = state.audioEnabled ? 'On' : 'Off';
    btnDockAudio.textContent = state.audioEnabled ? 'SFX On' : 'SFX Off';
  }

  // --- Event Listeners ---
  landingForm.addEventListener('submit', (e) => {
    e.preventDefault();
    openWebsite(landingInput.value || 'nexus');
  });

  arenaForm.addEventListener('submit', (e) => {
    e.preventDefault();
    openWebsite(arenaInput.value);
  });

  brandHome.addEventListener('click', () => {
    if (state.mode === 'arena') returnToLaunchpad();
  });

  btnQuickTargets.addEventListener('click', () => presetDrawer.classList.toggle('hidden'));
  ctrlTargets.addEventListener('click', () => presetDrawer.classList.toggle('hidden'));

  document.querySelectorAll('.preset-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const u = chip.dataset.url;
      landingInput.value = u;
      presetDrawer.classList.add('hidden');
      openWebsite(u);
    });
  });

  ctrlAgent.addEventListener('click', () => {
    const idx = CHAR_ORDER.indexOf(state.activeChar);
    selectOperative(CHAR_ORDER[(idx + 1) % CHAR_ORDER.length]);
  });

  ctrlFx.addEventListener('click', () => {
    state.fxLevelIndex = (state.fxLevelIndex + 1) % FX_LEVELS.length;
    ctrlFxLevel.textContent = FX_LEVELS[state.fxLevelIndex];
  });

  ctrlAudio.addEventListener('click', toggleAudio);
  btnDockAudio.addEventListener('click', toggleAudio);

  document.querySelectorAll('.roster-card, .dock-char').forEach((btn) => {
    btn.addEventListener('click', () => selectOperative(btn.dataset.char));
  });

  btnCombatMode.addEventListener('click', () => toggleCombatMode());
  btnAutoRampage.addEventListener('click', () => {
    state.autoRampage = !state.autoRampage;
    btnAutoRampage.classList.toggle('active', state.autoRampage);
  });

  btnResetPage.addEventListener('click', () => {
    scarsCtx.clearRect(0, 0, scarsCanvas.width, scarsCanvas.height);
    state.integrity = 100;
    hudIntegrity.textContent = '100%';
    if (targetFrame.contentWindow) {
      targetFrame.contentWindow.postMessage({ type: 'desolate:reset' }, '*');
    }
  });

  btnClearScars.addEventListener('click', () => {
    scarsCtx.clearRect(0, 0, scarsCanvas.width, scarsCanvas.height);
  });

  document.getElementById('ab-primary').addEventListener('click', () => {
    performPrimary(fxCanvas.width * 0.55, fxCanvas.height * 0.45);
  });
  document.getElementById('ab-skill1').addEventListener('click', () => {
    performSkill1(state.pointer.x || fxCanvas.width * 0.55, state.pointer.y || fxCanvas.height * 0.45);
  });
  document.getElementById('ab-skill2').addEventListener('click', () => {
    performSkill2(state.pointer.x || fxCanvas.width * 0.55, state.pointer.y || fxCanvas.height * 0.45);
  });

  // Arena Pointer Events
  fxCanvas.addEventListener('pointerenter', () => {
    state.pointer.inside = true;
    if (state.combatMode) reticle.classList.add('visible');
  });

  fxCanvas.addEventListener('pointerleave', () => {
    state.pointer.inside = false;
    state.pointer.down = false;
    reticle.classList.remove('visible');
  });

  fxCanvas.addEventListener('pointermove', (e) => {
    const r = fxCanvas.getBoundingClientRect();
    state.pointer.x = e.clientX - r.left;
    state.pointer.y = e.clientY - r.top;
    reticle.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    if (state.combatMode) reticle.classList.add('visible');
    if (charState.poseTimer <= 0) {
      charState.facing = state.pointer.x >= charState.x ? 1 : -1;
      setCharacterPose('aim', 0);
    }
  });

  fxCanvas.addEventListener('pointerdown', (e) => {
    if (!state.combatMode || e.button !== 0) return;
    const r = fxCanvas.getBoundingClientRect();
    state.pointer.x = e.clientX - r.left;
    state.pointer.y = e.clientY - r.top;
    state.pointer.down = true;
    performPrimary(state.pointer.x, state.pointer.y);
  });

  window.addEventListener('pointerup', () => {
    state.pointer.down = false;
  });

  // Pass wheel scroll through to live website while in Combat Mode
  fxCanvas.addEventListener(
    'wheel',
    (e) => {
      if (targetFrame.contentWindow) {
        targetFrame.contentWindow.postMessage({ type: 'desolate:scroll', dy: e.deltaY }, '*');
      }
    },
    { passive: true }
  );

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    if (e.key === '1') selectOperative('kairo');
    else if (e.key === '2') selectOperative('nyx');
    else if (e.key === '3') selectOperative('raze');
    else if (e.key === '4') selectOperative('valkyrie');
    else if (state.mode === 'arena') {
      const tx = state.pointer.x || fxCanvas.width * 0.5;
      const ty = state.pointer.y || fxCanvas.height * 0.45;
      if (e.key === 'q' || e.key === 'Q') performSkill1(tx, ty);
      else if (e.key === 'e' || e.key === 'E') performSkill2(tx, ty);
      else if (e.key === 'a' || e.key === 'A') btnAutoRampage.click();
      else if (e.key === 'c' || e.key === 'C') btnClearScars.click();
      else if (e.key === 'r' || e.key === 'R') btnResetPage.click();
      else if (e.key === 'Tab') {
        e.preventDefault();
        toggleCombatMode();
      }
    }
  });

  // Bridge Messages from Iframe
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'desolate:ready') {
      breachLoader.classList.remove('active');
    } else if (d.type === 'desolate:stats') {
      state.integrity = d.integrity;
      hudIntegrity.textContent = `${d.integrity}%`;
    }
  });

  targetFrame.addEventListener('load', () => {
    // Fallback hide loader in case external page had late load events
    setTimeout(() => breachLoader.classList.remove('active'), 350);
  });

  // Init
  resizeCanvases();
  selectOperative('kairo');
  requestAnimationFrame(tick);
})();
