/**
 * Jump to My Heart — Kawaii Pastel 2D Platformer Engine
 */
(function () {
  "use strict";

  const STORAGE_KEY = "jump_to_my_heart_cfg_v1";

  // --- Platformer Physics Tuning (buttery Nintendo-style feel!) ---
  const GRAVITY = 1520;
  const MAX_FALL = 760;
  const MOVE_ACCEL = 2250;
  const AIR_ACCEL = 1650;
  const FRICTION = 1950;
  const MAX_SPEED = 290;
  const JUMP_VEL = -590;
  const DOUBLE_JUMP_VEL = -530;
  const SPRING_VEL = -840;
  const BOP_VEL = -520;
  const COYOTE_TIME = 0.125;
  const JUMP_BUFFER_TIME = 0.13;

  // --- Modern Web Guidance: Top-layer dialog close helper & fallbacks ---
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
      return false;
    }
    const probe = document.createElement("div");
    probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = "none";
    supportsDisplayTransition = getComputedStyle(probe).display === "block";
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
  }

  async function closeTopLayer(dialog, val = "") {
    if (!dialog.open) return;
    if (!supportsTopLayerExit()) {
      dialog.setAttribute("data-closing", "");
      const anims = dialog.getAnimations({ subtree: true });
      if (anims.length) {
        await Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 500)),
        ]);
      }
      if (!dialog.hasAttribute("data-closing")) return;
      dialog.removeAttribute("data-closing");
    }
    dialog.close(val);
  }

  function setupDialogFallbacks() {
    document.querySelectorAll("dialog").forEach((dialog) => {
      dialog.addEventListener("cancel", (e) => {
        if (!supportsTopLayerExit()) {
          e.preventDefault();
          closeTopLayer(dialog);
        }
      });
      dialog.addEventListener("close", () => {
        dialog.removeAttribute("data-closing");
        dialog.returnValue = "";
      });
    });

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e, d) => {
        const r = d.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        let downOut = false;
        dialog.addEventListener("pointerdown", (e) => {
          downOut = outside(e, dialog);
        });
        dialog.addEventListener("pointerup", (e) => {
          if (downOut && outside(e, dialog)) closeTopLayer(dialog);
        });
      });
    }
  }

  // --- Config & Shareable URL Hash (#love=...) ---
  function defaultConfig() {
    return JSON.parse(JSON.stringify(window.LOVE_GAME_CONFIG));
  }

  function encodeCfg(cfg) {
    const bytes = new TextEncoder().encode(JSON.stringify(cfg));
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeCfg(str) {
    const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function mergeConfig(base, patch) {
    return {
      ...base,
      herName: patch.herName || base.herName,
      yourName: patch.yourName || base.yourName,
      gameTitle: patch.gameTitle || base.gameTitle,
      tagline: patch.tagline || base.tagline,
      finale: { ...base.finale, ...(patch.finale || {}) },
      levels: base.levels.map((lv, i) => ({
        ...lv,
        ...((patch.levels && patch.levels[i]) || {}),
      })),
    };
  }

  function loadConfig() {
    const base = defaultConfig();
    if (window.location.hash.startsWith("#love=")) {
      try {
        return mergeConfig(base, decodeCfg(window.location.hash.slice(6)));
      } catch (_) {}
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return mergeConfig(base, JSON.parse(saved));
    } catch (_) {}
    return base;
  }

  // --- DOM ---
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  const MAX_PARTICLES = isTouchDevice ? 55 : 110;

  let viewCssW = window.innerWidth;
  let viewCssH = window.innerHeight;
  let cachedDpr = 1;
  let cachedSkyGrad = null;
  let cachedSkyKey = "";

  function syncCanvasSize() {
    viewCssW = canvas.clientWidth || window.innerWidth;
    viewCssH = canvas.clientHeight || window.innerHeight;
    // Smart DPR cap on mobile cuts GPU pixel fill by ~55% while staying crisp
    cachedDpr = isTouchDevice
      ? Math.min(window.devicePixelRatio || 1, 1.35)
      : Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(viewCssW * cachedDpr));
    const ph = Math.max(1, Math.round(viewCssH * cachedDpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      cachedSkyKey = "";
    }
  }

  // --- Pre-rendered Offscreen Sprite Cache (fast hardware drawImage on mobile!) ---
  const spriteCache = {
    collectHeart: null,
    bgCloud: null,
    particleHearts: new Map(),
  };

  function renderHeartPath(c, x, y, size) {
    c.beginPath();
    c.moveTo(x, y + size * 0.32);
    c.bezierCurveTo(x, y - size * 0.35, x - size, y - size * 0.35, x - size, y + size * 0.28);
    c.bezierCurveTo(x - size, y + size * 0.85, x, y + size * 1.2, x, y + size * 1.42);
    c.bezierCurveTo(x, y + size * 1.2, x + size, y + size * 0.85, x + size, y + size * 0.28);
    c.bezierCurveTo(x + size, y - size * 0.35, x, y - size * 0.35, x, y + size * 0.32);
  }

  function buildSpriteCache() {
    // 1. Glossy collectible pink heart stamp
    const hc = document.createElement("canvas");
    hc.width = 48;
    hc.height = 48;
    const hctx = hc.getContext("2d");
    hctx.scale(1.5, 1.5);
    renderHeartPath(hctx, 16, 10, 9.5);
    hctx.fillStyle = "#ff5b9f";
    hctx.fill();
    hctx.strokeStyle = "#ffffff";
    hctx.lineWidth = 2;
    hctx.stroke();
    hctx.fillStyle = "rgba(255,255,255,0.85)";
    hctx.beginPath();
    hctx.arc(12.5, 12, 2.2, 0, Math.PI * 2);
    hctx.fill();
    spriteCache.collectHeart = hc;

    // 2. Fluffy pastel background cloud stamp
    const cc = document.createElement("canvas");
    cc.width = 180;
    cc.height = 84;
    const cctx = cc.getContext("2d");
    cctx.fillStyle = "rgba(255, 210, 232, 0.45)";
    cctx.beginPath();
    cctx.roundRect(14, 34, 152, 34, 17);
    cctx.fill();
    cctx.fillStyle = "#ffffff";
    cctx.beginPath();
    cctx.roundRect(12, 28, 156, 34, 17);
    cctx.arc(38, 30, 18, 0, Math.PI * 2);
    cctx.arc(72, 24, 22, 0, Math.PI * 2);
    cctx.arc(110, 24, 21, 0, Math.PI * 2);
    cctx.arc(140, 31, 17, 0, Math.PI * 2);
    cctx.fill();
    spriteCache.bgCloud = cc;

    // 3. Particle heart stamps by color
    for (const col of ["#ff5b9f", "#ff6aa8", "#ff9cd0", "#ffc6e5", "#ffd4ec", "#ffd54f", "#ffe066", "#ffe39a", "#ff8ac4", "#ff7bb5", "#ffffff"]) {
      const pc = document.createElement("canvas");
      pc.width = 24;
      pc.height = 24;
      const pctx = pc.getContext("2d");
      renderHeartPath(pctx, 12, 6, 7.5);
      pctx.fillStyle = col;
      pctx.fill();
      spriteCache.particleHearts.set(col, pc);
    }
  }

  const hud = document.getElementById("hud");
  const worldPill = document.getElementById("world-pill");
  const heartsCountEl = document.getElementById("hearts-count");
  const lettersCountEl = document.getElementById("letters-count");
  const comboPill = document.getElementById("combo-pill");
  const comboText = document.getElementById("combo-text");

  const letterToast = document.getElementById("letter-toast");
  const letterToastText = document.getElementById("letter-toast-text");
  const desktopTip = document.getElementById("desktop-tip");
  const touchControls = document.getElementById("touch-controls");
  const finaleBar = document.getElementById("finale-bar");

  const titleOverlay = document.getElementById("title-overlay");
  const titleFor = document.getElementById("title-for");
  const titleHeading = document.getElementById("title-heading");
  const titleTagline = document.getElementById("title-tagline");
  const playBtn = document.getElementById("play-btn");

  const musicBtn = document.getElementById("music-btn");
  const sfxBtn = document.getElementById("sfx-btn");
  const sfxUse = document.getElementById("sfx-use");
  const restartLevelBtn = document.getElementById("restart-level-btn");
  const customizeHudBtn = document.getElementById("customize-hud-btn");
  const customizeIntroBtn = document.getElementById("customize-intro-btn");

  const touchDpad = document.getElementById("touch-dpad");
  const btnLeft = document.getElementById("btn-left");
  const btnRight = document.getElementById("btn-right");
  const btnJump = document.getElementById("btn-jump");

  const clearDialog = document.getElementById("clear-dialog");
  const clearWorldBadge = document.getElementById("clear-world-badge");
  const clearTitle = document.getElementById("clear-title");
  const clearNote = document.getElementById("clear-note");
  const clearHearts = document.getElementById("clear-hearts");
  const clearClouds = document.getElementById("clear-clouds");
  const clearLetterStatus = document.getElementById("clear-letter-status");
  const nextWorldLabel = document.getElementById("next-world-label");

  const finaleDialog = document.getElementById("finale-dialog");
  const finaleTitle = document.getElementById("finale-title");
  const finaleMessage = document.getElementById("finale-message");
  const finaleClosing = document.getElementById("finale-closing");
  const finaleSigner = document.getElementById("finale-signer");
  const finHearts = document.getElementById("fin-hearts");
  const finClouds = document.getElementById("fin-clouds");
  const finLetters = document.getElementById("fin-letters");
  const modalHugBtn = document.getElementById("modal-hug-btn");
  const modalHugLabel = document.getElementById("modal-hug-label");
  const extraHugBtn = document.getElementById("extra-hug-btn");
  const openCardBtn = document.getElementById("open-card-btn");
  const replayAllBtn = document.getElementById("replay-all-btn");

  const customizeDialog = document.getElementById("customize-dialog");
  const customizeForm = document.getElementById("customize-form");
  const cfgHer = document.getElementById("cfg-her");
  const cfgYou = document.getElementById("cfg-you");
  const cfgBanner = document.getElementById("cfg-banner");
  const cfgL1 = document.getElementById("cfg-l1");
  const cfgL2 = document.getElementById("cfg-l2");
  const cfgL3 = document.getElementById("cfg-l3");
  const cfgFinale = document.getElementById("cfg-finale");
  const copyLinkBtn = document.getElementById("copy-link-btn");
  const resetBtn = document.getElementById("reset-btn");
  const shareMsg = document.getElementById("share-msg");

  // --- Game State ---
  let config = loadConfig();
  let mode = "title"; // title | playing | level_clear | reunion
  let levelIndex = 0;
  let totalHearts = 0;
  let totalCloudsCheered = 0;
  let lettersFound = [false, false, false];
  let levelHearts = 0;
  let levelCloudsCheered = 0;

  let comboCount = 0;
  let comboTimer = 0;
  let letterToastTimer = null;

  let reunionTimer = 0;
  let hugBounce = 0;
  let screenShake = 0;

  // Input state
  const input = { left: false, right: false, jumpHeld: false };
  let jumpBuffer = 0;

  // Active level runtime entities
  let level = null;
  let platforms = [];
  let springs = [];
  let checkpoints = [];
  let enemies = [];
  let hearts = [];
  let goldenLetter = null;
  let particles = [];
  let popups = [];
  let ambientPetals = [];
  let bgClouds = [];
  let bgStars = [];

  // Player state
  const player = {
    x: 80,
    y: 480,
    w: 34,
    h: 38,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    coyote: 0,
    canDoubleJump: true,
    scaleX: 1,
    scaleY: 1,
    runCycle: 0,
    blinkTimer: 2.5,
    checkpoint: { x: 80, y: 480 },
    rescueBubble: null, // { startX, startY, targetX, targetY, t }
    standingPlatform: null,
  };

  // Partner character waiting at the Castle Terrace in World 3!
  const partner = {
    x: 3250,
    y: 395 - 38,
    w: 34,
    h: 38,
    facing: -1,
    hopPhase: 0,
  };

  const camera = { x: 0, y: 0 };

  function getWorldScale() {
    // Ensure phones in portrait OR landscape always see plenty of upcoming jumps & sky!
    return Math.min(1, Math.max(0.55, Math.min(viewCssW / 640, viewCssH / 500)));
  }

  function haptic(pattern) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  function initBgProps() {
    bgClouds = Array.from({ length: 12 }, (_, i) => ({
      u: (i + 0.35 * (i % 3)) / 12,
      y: 78 + (i % 4) * 58 + (i % 2) * 14,
      s: 0.68 + (i % 3) * 0.28,
      speed: 0.005 + (i % 4) * 0.002,
    }));
    bgStars = Array.from({ length: 70 }, (_, i) => ({
      x: (i * 197) % 1000 / 1000,
      y: ((i * 89) % 450) / 1000,
      r: 1.2 + (i % 3) * 0.9,
      p: i * 0.7,
    }));
    ambientPetals = Array.from({ length: 24 }, (_, i) => ({
      x: (i * 173) % 1400,
      y: (i * 97) % 700,
      vx: -28 - (i % 5) * 7,
      vy: 26 + (i % 4) * 8,
      rot: i,
      s: 4 + (i % 3) * 2,
    }));
  }

  function applyConfigUI() {
    document.title = `${config.gameTitle} - For ${config.herName}`;
    titleFor.textContent = `Made With Love For ${config.herName}`;
    titleHeading.textContent = config.gameTitle;
    titleTagline.textContent = config.tagline;

    finaleTitle.textContent = `${config.finale.cardHeading}, ${config.herName}!`;
    finaleMessage.textContent = config.finale.message;
    finaleClosing.textContent = config.finale.closing;
    finaleSigner.textContent = config.yourName;

    if (level) {
      const lvMeta = config.levels[levelIndex];
      worldPill.textContent = lvMeta ? lvMeta.name : `World ${levelIndex + 1}`;
    }
  }

  function loadLevel(idx, keepTotals = true) {
    levelIndex = idx;
    const raw = window.LOVE_GAME_LEVELS[idx];
    level = raw;
    levelHearts = 0;
    levelCloudsCheered = 0;
    comboCount = 0;
    comboTimer = 0;

    if (!keepTotals) {
      totalHearts = 0;
      totalCloudsCheered = 0;
      lettersFound = [false, false, false];
    }

    platforms = raw.platforms.map((p) => ({
      ...p,
      baseX: p.x,
      baseY: p.y,
      dx: 0,
      dy: 0,
      phase: 0,
      puffState: "solid", // solid | shaking | gone
      puffTimer: 0,
    }));

    springs = raw.springs.map((s) => ({
      x: s.x,
      y: s.y,
      compress: 0,
    }));

    checkpoints = raw.checkpoints.map((c) => ({
      x: c.x,
      y: c.y,
      activated: false,
      anim: 0,
    }));

    enemies = raw.enemies.map((e) => ({
      x: e.x,
      y: e.y,
      w: 44,
      h: 32,
      minX: e.minX,
      maxX: e.maxX,
      vx: e.speed,
      happy: false,
      happyTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
    }));

    hearts = raw.hearts.map((h, i) => ({
      x: h.x,
      y: h.y,
      collected: false,
      phase: i * 0.45,
    }));

    goldenLetter = {
      x: raw.goldenLetter.x,
      y: raw.goldenLetter.y,
      collected: lettersFound[idx],
    };

    particles = [];
    popups = [];

    player.x = raw.spawn.x;
    player.y = raw.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.grounded = false;
    player.coyote = 0;
    player.canDoubleJump = true;
    player.scaleX = 1;
    player.scaleY = 1;
    player.checkpoint = { x: raw.spawn.x, y: raw.spawn.y };
    player.rescueBubble = null;
    player.standingPlatform = null;

    partner.x = raw.goal.x + 85;
    partner.y = raw.goal.y - partner.h;
    partner.facing = -1;

    reunionTimer = 0;
    hugBounce = 0;
    finaleBar.hidden = true;

    const lvMeta = config.levels[idx];
    worldPill.textContent = lvMeta ? lvMeta.name : `World ${idx + 1}`;
    updateHUD();
  }

  function updateHUD() {
    heartsCountEl.textContent = String(totalHearts);
    const foundCount = lettersFound.filter(Boolean).length;
    lettersCountEl.textContent = `${foundCount} / 3`;

    if (comboCount >= 2 && comboTimer > 0) {
      comboPill.hidden = false;
      const word =
        comboCount >= 10
          ? "Soulmate!"
          : comboCount >= 7
          ? "Adorable!"
          : comboCount >= 4
          ? "Lovely!"
          : "Sweet!";
      comboText.textContent = `${comboCount}x ${word}`;
    } else {
      comboPill.hidden = true;
    }
  }

  function showLetterToast(text) {
    letterToastText.textContent = text;
    letterToast.hidden = false;
    clearTimeout(letterToastTimer);
    letterToastTimer = setTimeout(() => {
      letterToast.hidden = true;
    }, 5600);
  }

  // --- Particles & Juice ---
  function spawnParticles(x, y, count, colors, { speed = 130, upBias = 50, kind = "spark", size = 5 } = {}) {
    const actualCount = isTouchDevice ? Math.max(4, Math.ceil(count * 0.65)) : count;
    for (let i = 0; i < actualCount; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = (Math.PI * 2 * i) / actualCount + (Math.random() - 0.5) * 0.5;
      const sp = speed * (0.45 + Math.random() * 0.75);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - upBias,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.5,
        color: colors[i % colors.length],
        kind,
        size: size * (0.75 + Math.random() * 0.5),
        gravity: kind === "confetti" ? 260 : kind === "heart" ? -25 : 90,
      });
    }
  }

  function spawnPopup(x, y, text, color = "#ff4c93", icon = null) {
    popups.push({ x, y, text, color, icon, life: 0, maxLife: 0.95 });
  }

  function triggerBigHugBurst() {
    hugBounce = 0.55;
    screenShake = 0.2;
    haptic([18, 40, 24]);
    window.KawaiiAudio.playHugFinale();
    const cx = (player.x + partner.x) * 0.5 + 16;
    const cy = player.y - 10;
    spawnParticles(cx, cy, 26, ["#ff5b9f", "#ff9cd0", "#ffd54f", "#ffffff"], {
      speed: 220,
      upBias: 90,
      kind: "heart",
      size: 8,
    });
    spawnParticles(cx - 120, cy - 130, 24, ["#ff7bb5", "#ffe066", "#8ef2cf", "#c4a8ff"], {
      speed: 210,
      upBias: 60,
      kind: "confetti",
      size: 6,
    });
    spawnParticles(cx + 120, cy - 140, 24, ["#ff7bb5", "#ffe066", "#8ef2cf", "#c4a8ff"], {
      speed: 210,
      upBias: 60,
      kind: "confetti",
      size: 6,
    });
  }

  // --- Gameplay Triggers ---
  function triggerJumpPress() {
    if (mode !== "playing" || player.rescueBubble) return;
    jumpBuffer = JUMP_BUFFER_TIME;
  }

  function executeJump(isDouble) {
    player.vy = isDouble ? DOUBLE_JUMP_VEL : JUMP_VEL;
    player.grounded = false;
    player.standingPlatform = null;
    player.coyote = 0;
    jumpBuffer = 0;
    player.scaleX = 0.78;
    player.scaleY = 1.28;

    if (isDouble) {
      player.canDoubleJump = false;
      haptic(10);
      window.KawaiiAudio.playDoubleJump();
      spawnParticles(player.x + player.w * 0.5, player.y + player.h, 10, ["#ffffff", "#ffc6e5", "#ffe39a"], {
        speed: 110,
        upBias: 20,
        kind: "heart",
        size: 5,
      });
    } else {
      haptic(8);
      window.KawaiiAudio.playJump();
      spawnParticles(player.x + player.w * 0.5, player.y + player.h, 6, ["#ffffff", "#ffe2f0"], {
        speed: 75,
        upBias: 15,
        kind: "puff",
        size: 5,
      });
    }
  }

  function rescuePlayerToCheckpoint() {
    if (player.rescueBubble) return;
    window.KawaiiAudio.playBubbleRescue();
    comboCount = 0;
    comboTimer = 0;
    updateHUD();
    player.vx = 0;
    player.vy = 0;
    player.rescueBubble = {
      startX: player.x,
      startY: Math.min(player.y, level.height - 20),
      targetX: player.checkpoint.x,
      targetY: player.checkpoint.y - 30,
      t: 0,
    };
  }

  function finishLevel() {
    if (levelIndex < window.LOVE_GAME_LEVELS.length - 1) {
      mode = "level_clear";
      window.KawaiiAudio.playLevelClear();
      spawnParticles(player.x + 16, player.y, 26, ["#ff6aa8", "#ffd54f", "#8ef2cf", "#ffffff"], {
        speed: 200,
        upBias: 90,
        kind: "confetti",
        size: 6,
      });

      const lvMeta = config.levels[levelIndex];
      clearWorldBadge.textContent = `World ${levelIndex + 1} Clear!`;
      clearTitle.textContent = lvMeta.clearHeadline;
      clearNote.textContent = lvMeta.clearNote;
      clearHearts.textContent = String(levelHearts);
      clearClouds.textContent = String(levelCloudsCheered);
      clearLetterStatus.textContent = lettersFound[levelIndex] ? "Found!" : "Missed";
      nextWorldLabel.textContent = `Go to World ${levelIndex + 2}`;

      setTimeout(() => {
        clearDialog.showModal();
      }, 450);
    } else {
      // WORLD 3 GRAND REUNION!!
      mode = "reunion";
      reunionTimer = 0;
      input.left = false;
      input.right = false;
      touchControls.hidden = true;
      desktopTip.hidden = true;
      triggerBigHugBurst();

      finHearts.textContent = String(totalHearts);
      finClouds.textContent = String(totalCloudsCheered);
      finLetters.textContent = `${lettersFound.filter(Boolean).length} / 3`;
      finaleBar.hidden = false;

      setTimeout(() => {
        if (!finaleDialog.open) {
          finaleDialog.showModal();
        }
      }, 2700);
    }
  }

  // --- Update Loop ---
  function isModalOpen() {
    return clearDialog.open || finaleDialog.open || customizeDialog.open;
  }

  function update(dt, nowSec) {
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt);
    if (hugBounce > 0) hugBounce = Math.max(0, hugBounce - dt);

    // Ambient clouds & petals always gently drift
    for (const c of bgClouds) {
      c.u = (c.u + c.speed * dt) % 1;
    }
    for (const p of ambientPetals) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += dt * 1.6;
      if (p.x < -40) p.x = 1500;
      if (p.y > 820) {
        p.y = -30;
        p.x = Math.random() * 1500;
      }
    }

    // Update particles & popups even during celebration
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.vx *= 0.98;
      if (pt.life >= pt.maxLife) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];
      pp.life += dt;
      pp.y -= 42 * dt;
      if (pp.life >= pp.maxLife) popups.splice(i, 1);
    }

    if (!level) return;

    // Reunion Cutscene
    if (mode === "reunion") {
      reunionTimer += dt;
      const meetX = level.goal.x + 24;
      player.x += (meetX - player.x) * Math.min(1, dt * 6);
      partner.x += (meetX + 30 - partner.x) * Math.min(1, dt * 6);
      player.y = level.goal.y - player.h - Math.abs(Math.sin(reunionTimer * 5.2)) * (hugBounce > 0 ? 28 : 10);
      partner.y = level.goal.y - partner.h - Math.abs(Math.sin(reunionTimer * 5.2 + 0.3)) * (hugBounce > 0 ? 28 : 10);
      player.facing = 1;
      partner.facing = -1;

      if (Math.random() < dt * 1.4) {
        spawnParticles(
          meetX + (Math.random() - 0.5) * 420,
          level.goal.y - 160 - Math.random() * 140,
          18,
          ["#ff6aa8", "#ffd54f", "#8ef2cf", "#c4a8ff", "#ffffff"],
          { speed: 170, upBias: 40, kind: Math.random() > 0.45 ? "heart" : "confetti", size: 6 }
        );
      }

      const scale = getWorldScale();
      const viewW = viewCssW / scale;
      const viewH = viewCssH / scale;
      const targetCamX = meetX - viewW * 0.48;
      const targetCamY = level.goal.y - viewH * 0.68;
      camera.x += (targetCamX - camera.x) * Math.min(1, dt * 4.5);
      camera.y += (targetCamY - camera.y) * Math.min(1, dt * 4.5);
      return;
    }

    if (mode !== "playing" || isModalOpen()) return;

    // Combo decay
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        comboCount = 0;
        updateHUD();
      }
    }

    // 1. Update Platforms (moving & cotton-candy puff clouds)
    for (const p of platforms) {
      const oldX = p.x;
      const oldY = p.y;
      if (p.type === "moving") {
        p.phase += dt * p.speed;
        if (p.axis === "x") {
          p.x = p.baseX + Math.sin(p.phase) * p.range;
        } else {
          p.y = p.baseY + Math.sin(p.phase) * p.range;
        }
      }
      p.dx = p.x - oldX;
      p.dy = p.y - oldY;

      if (p.type === "puff") {
        if (p.puffState === "shaking") {
          p.puffTimer -= dt;
          if (p.puffTimer <= 0) {
            p.puffState = "gone";
            p.puffTimer = 2.4;
            spawnParticles(p.x + p.w * 0.5, p.y + 16, 12, ["#ffffff", "#ffd7ec", "#ffe8a3"], {
              speed: 95,
              upBias: 30,
              kind: "puff",
              size: 6,
            });
          }
        } else if (p.puffState === "gone") {
          p.puffTimer -= dt;
          if (p.puffTimer <= 0) {
            p.puffState = "solid";
          }
        }
      }
    }

    // 2. Rescue Bubble Animation (cozy zero-stress respawn!)
    if (player.rescueBubble) {
      const rb = player.rescueBubble;
      rb.t += dt * 1.45;
      const ease = 1 - Math.pow(1 - Math.min(1, rb.t), 3);
      player.x = rb.startX + (rb.targetX - rb.startX) * ease;
      player.y = rb.startY + (rb.targetY - rb.startY) * ease - Math.sin(ease * Math.PI) * 90;
      if (rb.t >= 1) {
        player.rescueBubble = null;
        player.vy = -120;
        player.canDoubleJump = true;
        spawnParticles(player.x + 17, player.y + 19, 10, ["#ffffff", "#ffc6e5"], {
          speed: 100,
          kind: "puff",
          size: 5,
        });
      }
      updateCamera(dt);
      return;
    }

    // 3. Player Horizontal Movement
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const accel = player.grounded ? MOVE_ACCEL : AIR_ACCEL;
    if (dir !== 0) {
      player.vx += dir * accel * dt;
      player.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, player.vx));
      player.facing = dir;
    } else {
      const dec = FRICTION * dt;
      if (Math.abs(player.vx) <= dec) player.vx = 0;
      else player.vx -= Math.sign(player.vx) * dec;
    }

    // Carry player with moving platform
    if (player.grounded && player.standingPlatform) {
      player.x += player.standingPlatform.dx;
      player.y += player.standingPlatform.dy;
    }

    // Coyote time & Jump Buffer
    if (player.grounded) {
      player.coyote = COYOTE_TIME;
      player.canDoubleJump = true;
    } else {
      player.coyote = Math.max(0, player.coyote - dt);
    }

    if (jumpBuffer > 0) {
      jumpBuffer = Math.max(0, jumpBuffer - dt);
      if (player.coyote > 0) {
        executeJump(false);
      } else if (player.canDoubleJump) {
        executeJump(true);
      }
    }

    // Variable jump height (short hop when releasing jump early!)
    if (!input.jumpHeld && player.vy < -220) {
      player.vy += GRAVITY * 0.85 * dt;
    }

    // Gravity
    player.vy = Math.min(MAX_FALL, player.vy + GRAVITY * dt);

    // Move & Collide (X then Y)
    player.x += player.vx * dt;
    player.x = Math.max(8, Math.min(level.width - player.w - 8, player.x));

    const prevBottom = player.y + player.h;
    player.y += player.vy * dt;
    const wasGrounded = player.grounded;
    player.grounded = false;
    player.standingPlatform = null;

    for (const p of platforms) {
      if (p.type === "puff" && p.puffState === "gone") continue;

      const overlapX = player.x + player.w - 4 > p.x && player.x + 4 < p.x + p.w;
      if (!overlapX) continue;

      // Landing on top (one-way cloud/moving/puff platforms, solid top for meadow)
      if (player.vy >= 0 && prevBottom <= p.y + 14 && player.y + player.h >= p.y) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.grounded = true;
        player.standingPlatform = p;

        if (!wasGrounded) {
          player.scaleX = 1.24;
          player.scaleY = 0.78;
          spawnParticles(player.x + player.w * 0.5, player.y + player.h, 5, ["#ffffff", "#ffd9ec"], {
            speed: 65,
            upBias: 10,
            kind: "puff",
            size: 4.5,
          });
        }

        if (p.type === "puff" && p.puffState === "solid") {
          p.puffState = "shaking";
          p.puffTimer = 0.78;
        }
        break;
      }
    }

    // Fall below clouds -> friendly heart-bubble rescue!
    if (player.y > level.height + 90) {
      rescuePlayerToCheckpoint();
      return;
    }

    // Squash & stretch recovery + run cycle + blinking
    player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 14);
    player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 14);
    if (player.grounded && Math.abs(player.vx) > 25) {
      player.runCycle += dt * 13;
    }
    player.blinkTimer -= dt;
    if (player.blinkTimer < -0.14) player.blinkTimer = 2.4 + Math.random() * 2.5;

    // 4. Bouncy Heart Springs
    for (const s of springs) {
      if (s.compress > 0) s.compress = Math.max(0, s.compress - dt * 4.5);
      const hitX = player.x + player.w > s.x - 22 && player.x < s.x + 22;
      const hitY = player.y + player.h >= s.y - 24 && player.y + player.h <= s.y + 12;
      if (hitX && hitY && player.vy >= -40) {
        player.vy = SPRING_VEL;
        player.grounded = false;
        player.canDoubleJump = true;
        player.scaleX = 0.72;
        player.scaleY = 1.36;
        s.compress = 1;
        haptic(15);
        window.KawaiiAudio.playSpring();
        spawnParticles(s.x, s.y - 12, 14, ["#ff5c9e", "#ffc6e5", "#ffe066"], {
          speed: 155,
          upBias: 70,
          kind: "heart",
          size: 6,
        });
        spawnPopup(s.x, s.y - 36, "BOING!", "#ff4c93", "heart");
      }
    }

    // 5. Checkpoints
    for (const cp of checkpoints) {
      if (!cp.activated && Math.abs(player.x + 17 - cp.x) < 34 && Math.abs(player.y + 20 - (cp.y - 28)) < 54) {
        cp.activated = true;
        player.checkpoint = { x: cp.x - 16, y: cp.y - player.h - 4 };
        window.KawaiiAudio.playCheckpoint();
        spawnParticles(cp.x, cp.y - 45, 18, ["#ff6aa8", "#ffe066", "#8ef2cf", "#ffffff"], {
          speed: 165,
          upBias: 60,
          kind: "confetti",
          size: 5.5,
        });
        spawnPopup(cp.x, cp.y - 68, "Checkpoint!", "#d9468f", "sparkle");
      }
      if (cp.activated && cp.anim < 1) cp.anim = Math.min(1, cp.anim + dt * 5);
    }

    // 6. Floating Hearts
    for (const h of hearts) {
      if (h.collected) continue;
      const bobY = h.y + Math.sin(nowSec * 3.8 + h.phase) * 5;
      if (Math.hypot(player.x + 17 - h.x, player.y + 19 - bobY) < 31) {
        h.collected = true;
        totalHearts++;
        levelHearts++;
        comboCount++;
        comboTimer = 2.3;
        window.KawaiiAudio.playHeart(comboCount);
        spawnParticles(h.x, bobY, 8, ["#ff6aa8", "#ffd4ec", "#ffe066"], {
          speed: 105,
          upBias: 35,
          kind: "heart",
          size: 4.5,
        });
        if (comboCount >= 3) {
          spawnPopup(h.x, bobY - 14, `${comboCount}x`, "#ff4c93", "heart");
        }
        updateHUD();
      }
    }

    // 7. Golden Love Letter
    if (goldenLetter && !goldenLetter.collected) {
      const ly = goldenLetter.y + Math.sin(nowSec * 3.2) * 6;
      if (Math.hypot(player.x + 17 - goldenLetter.x, player.y + 19 - ly) < 38) {
        goldenLetter.collected = true;
        lettersFound[levelIndex] = true;
        totalHearts += 5;
        levelHearts += 5;
        window.KawaiiAudio.playGoldenLetter();
        spawnParticles(goldenLetter.x, ly, 24, ["#ffd54f", "#fff2a8", "#ff7bb5", "#ffffff"], {
          speed: 185,
          upBias: 65,
          kind: "heart",
          size: 6.5,
        });
        spawnPopup(goldenLetter.x, ly - 24, "Golden Letter! +5", "#d67b00", "heart");
        showLetterToast(config.levels[levelIndex].goldenLetter);
        updateHUD();
      }
    }

    // 8. Grumpy Rainclouds (Bop from above to turn into happy sunshine clouds!)
    for (const e of enemies) {
      if (e.happy) {
        e.happyTimer += dt;
        e.y -= 14 * dt;
        continue;
      }
      e.x += e.vx * dt;
      if (e.x < e.minX) {
        e.x = e.minX;
        e.vx = Math.abs(e.vx);
      } else if (e.x > e.maxX) {
        e.x = e.maxX;
        e.vx = -Math.abs(e.vx);
      }

      const overlapX = player.x + player.w - 4 > e.x - e.w * 0.5 && player.x + 4 < e.x + e.w * 0.5;
      const overlapY = player.y + player.h > e.y - e.h * 0.5 && player.y < e.y + e.h * 0.5;
      if (overlapX && overlapY) {
        // Generous stomp check: falling downward or feet in upper half of cloud!
        if (player.vy > 0 && player.y + player.h - player.vy * dt <= e.y + 8) {
          e.happy = true;
          player.vy = BOP_VEL;
          player.canDoubleJump = true;
          player.scaleX = 0.8;
          player.scaleY = 1.25;
          totalCloudsCheered++;
          levelCloudsCheered++;
          totalHearts += 3;
          levelHearts += 3;
          comboCount++;
          comboTimer = 2.5;
          screenShake = 0.12;
          haptic(14);
          window.KawaiiAudio.playBopCloud();
          spawnParticles(e.x, e.y, 16, ["#ffe066", "#ff8ac4", "#ffffff"], {
            speed: 165,
            upBias: 65,
            kind: "heart",
            size: 6,
          });
          spawnPopup(e.x, e.y - 26, "Cheered Up! +3", "#e87800", "heart");
          updateHUD();
        } else {
          // Gentle bounce rescue!
          rescuePlayerToCheckpoint();
          return;
        }
      }
    }

    // 9. Goal Gate / Castle Reunion check!
    if (player.x + player.w > level.goal.x - 16 && Math.abs(player.y + player.h - level.goal.y) < 110) {
      finishLevel();
    }

    updateCamera(dt);
  }

  function updateCamera(dt) {
    const scale = getWorldScale();
    const viewW = viewCssW / scale;
    const viewH = viewCssH / scale;
    const lookAhead = player.facing * 65;
    let targetX = player.x + lookAhead - viewW * 0.42;
    let targetY = player.y - viewH * 0.56;

    targetX = Math.max(0, Math.min(Math.max(0, level.width - viewW), targetX));
    targetY = Math.max(-80, Math.min(Math.max(0, level.height - viewH), targetY));

    camera.x += (targetX - camera.x) * Math.min(1, dt * 6.5);
    camera.y += (targetY - camera.y) * Math.min(1, dt * 5.2);
  }

  // --- Rendering ---
  function drawHeart(x, y, size, color, stroke = null) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.32);
    ctx.bezierCurveTo(0, -size * 0.35, -size, -size * 0.35, -size, size * 0.28);
    ctx.bezierCurveTo(-size, size * 0.85, 0, size * 1.2, 0, size * 1.42);
    ctx.bezierCurveTo(0, size * 1.2, size, size * 0.85, size, size * 0.28);
    ctx.bezierCurveTo(size, -size * 0.35, 0, -size * 0.35, 0, size * 0.32);
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFluffyCloud(x, y, w, h, fill, shade) {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 6, w - 4, h - 4, 18);
    ctx.fill();

    // Batch base + all cloud puffs into ONE fast fill call!
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h - 4, 18);
    const puffs = Math.max(3, Math.floor(w / 38));
    for (let i = 0; i < puffs; i++) {
      const px = x + 20 + (i / Math.max(1, puffs - 1)) * (w - 40);
      const r = 15 + (i % 2) * 5;
      ctx.moveTo(px + r, y + 4);
      ctx.arc(px, y + 4, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  function drawCuteCharacter(x, y, w, h, facing, { isPartner = false, scaleX = 1, scaleY = 1, runCycle = 0, blinking = false, nowSec = 0 }) {
    ctx.save();
    const cx = x + w * 0.5;
    const by = y + h;
    ctx.translate(cx, by);
    ctx.scale(scaleX, scaleY);

    const hop = Math.abs(Math.sin(runCycle)) * (runCycle > 0 ? 3.5 : 0);
    ctx.translate(0, -hop);

    // Floppy bunny ears!
    const earTilt = Math.sin(nowSec * 4 + (isPartner ? 1.5 : 0)) * 0.1;
    const earColor = isPartner ? "#e9e1ff" : "#fff9fc";
    const earInner = isPartner ? "#ffb6da" : "#ffc1e0";

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 8, -h + 4);
      ctx.rotate(side * 0.22 + earTilt - facing * 0.08);
      ctx.fillStyle = earColor;
      ctx.strokeStyle = "#70426e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -10, 5.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = earInner;
      ctx.beginPath();
      ctx.ellipse(0, -9, 2.6, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Chubby pastel round body
    ctx.fillStyle = isPartner ? "#f0ecff" : "#fffafd";
    ctx.strokeStyle = "#70426e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-16, -34, 32, 32, 15);
    ctx.fill();
    ctx.stroke();

    // Cute scarf / bow
    ctx.fillStyle = isPartner ? "#72c9ff" : "#ff6aa8";
    ctx.beginPath();
    ctx.roundRect(-13, -11, 26, 7, 4);
    ctx.fill();

    // Little ribbon on head (for hero) or tiny crown/bow-tie (for partner)
    if (!isPartner) {
      drawHeart(8 * facing, -35, 5, "#ff5b9f", "#ffffff");
    } else {
      // Holding a cute bouquet of hearts!
      drawHeart(-18, -22, 6, "#ff4f97", "#ffffff");
      drawHeart(-12, -26, 4.5, "#ffd54f", "#ffffff");
    }

    // Little feet
    const footSwing = Math.sin(runCycle) * 4;
    ctx.fillStyle = isPartner ? "#b99eff" : "#ffb0d6";
    ctx.beginPath();
    ctx.ellipse(-6 + footSwing, -2, 5.5, 3.8, 0, 0, Math.PI * 2);
    ctx.ellipse(6 - footSwing, -2, 5.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expressive kawaii face
    const fx = facing * 3.5;
    ctx.fillStyle = "#4d234a";
    if (blinking) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#4d234a";
      ctx.beginPath();
      ctx.moveTo(-8 + fx, -21);
      ctx.lineTo(-4 + fx, -21);
      ctx.moveTo(4 + fx, -21);
      ctx.lineTo(8 + fx, -21);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-6 + fx, -21, 2.7, 0, Math.PI * 2);
      ctx.arc(6 + fx, -21, 2.7, 0, Math.PI * 2);
      ctx.fill();
      // Eye sparkles
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-6.8 + fx, -22, 1, 0, Math.PI * 2);
      ctx.arc(5.2 + fx, -22, 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheeks
    ctx.fillStyle = "rgba(255, 118, 175, 0.5)";
    ctx.beginPath();
    ctx.ellipse(-10.5 + fx, -17.5, 3.4, 2.1, 0, 0, Math.PI * 2);
    ctx.ellipse(10.5 + fx, -17.5, 3.4, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny happy "w" smile
    ctx.strokeStyle = "#6e3468";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-1.8 + fx, -17.5, 2, 0.1, Math.PI - 0.1);
    ctx.arc(1.8 + fx, -17.5, 2, 0.1, Math.PI - 0.1);
    ctx.stroke();

    ctx.restore();
  }

  function render(nowSec) {
    const w = viewCssW;
    const h = viewCssH;
    const dpr = cachedDpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    const theme = level ? level.theme : window.LOVE_GAME_LEVELS[0].theme;

    // 1. Cached Pastel Sky Gradient (avoids per-frame gradient allocation)
    const skyKey = `${level ? level.id : 0}_${h}`;
    if (cachedSkyKey !== skyKey) {
      cachedSkyKey = skyKey;
      cachedSkyGrad = ctx.createLinearGradient(0, 0, 0, h);
      cachedSkyGrad.addColorStop(0, theme.skyTop);
      cachedSkyGrad.addColorStop(0.56, theme.skyMid);
      cachedSkyGrad.addColorStop(1, theme.skyBot);
    }
    ctx.fillStyle = cachedSkyGrad;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars in World 3
    if (theme.stars) {
      const starLimit = isTouchDevice ? 38 : bgStars.length;
      for (let i = 0; i < starLimit; i++) {
        const s = bgStars[i];
        const tw = 0.45 + 0.55 * Math.sin(nowSec * 3 + s.p);
        ctx.fillStyle = `rgba(255, 250, 226, ${tw.toFixed(2)})`;
        ctx.fillRect(s.x * w, s.y * h, s.r * 1.8, s.r * 1.8);
      }
      // Giant smiling pastel crescent moon!
      const mx = w * 0.82;
      const my = Math.max(85, h * 0.18);
      ctx.fillStyle = "rgba(255, 245, 198, 0.28)";
      ctx.beginPath();
      ctx.arc(mx, my, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff4bd";
      ctx.beginPath();
      ctx.arc(mx, my, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.skyTop;
      ctx.beginPath();
      ctx.arc(mx + 14, my - 8, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pastel Rainbow Arc
    if (theme.hasRainbow) {
      const rx = w * 0.52 - camera.x * 0.08;
      const ry = h * 0.86;
      const bands = ["#ff9ec8", "#ffd0a6", "#fff1a6", "#b6f2d8", "#b9d9ff", "#d8baff"];
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 14;
      for (let i = 0; i < bands.length; i++) {
        ctx.strokeStyle = bands[i];
        ctx.beginPath();
        ctx.arc(rx, ry, 340 - i * 14, Math.PI, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Parallax fluffy background clouds (evenly distributed on mobile & desktop!)
    ctx.save();
    ctx.globalAlpha = 0.72;
    const cloudSpan = w + 260;
    const cloudCount = isTouchDevice ? 6 : bgClouds.length;
    for (let i = 0; i < cloudCount; i++) {
      const c = bgClouds[i];
      const norm = ((c.u - (camera.x * 0.00018)) % 1 + 1) % 1;
      const cx = norm * cloudSpan - 160;
      if (cx > w + 20 || cx + 180 * c.s < -20) continue;
      ctx.drawImage(spriteCache.bgCloud, cx, c.y - 20, 145 * c.s, 68 * c.s);
    }
    ctx.restore();

    // Parallax soft pastel rolling hills
    const hillStep = isTouchDevice ? 90 : 60;
    ctx.fillStyle = theme.hillBack;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + hillStep; x += hillStep) {
      const y = h - 120 + Math.sin((x + camera.x * 0.18) * 0.0065) * 42;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.hillFront;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + hillStep; x += hillStep) {
      const y = h - 62 + Math.sin((x + camera.x * 0.32 + 120) * 0.0085) * 32;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Ambient sakura petals
    if (theme.petals) {
      const petalLimit = isTouchDevice ? 14 : ambientPetals.length;
      ctx.fillStyle = "rgba(255, 198, 228, 0.85)";
      for (let i = 0; i < petalLimit; i++) {
        const p = ambientPetals[i];
        ctx.save();
        ctx.translate(p.x % (w + 40), p.y % (h + 40));
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // --- World Space ---
    if (!level) {
      ctx.restore();
      return;
    }

    const shakeX = screenShake > 0 ? (Math.random() - 0.5) * 8 : 0;
    const shakeY = screenShake > 0 ? (Math.random() - 0.5) * 8 : 0;
    const worldScale = getWorldScale();
    const viewMinX = camera.x - 90;
    const viewMaxX = camera.x + w / worldScale + 90;

    ctx.save();
    ctx.scale(worldScale, worldScale);
    ctx.translate(Math.round(-camera.x + shakeX), Math.round(-camera.y + shakeY));

    // 2. Platforms (frustum culled!)
    for (const p of platforms) {
      if (p.x + p.w < viewMinX || p.x > viewMaxX) continue;
      if (p.type === "meadow") {
        // Pastel storybook hillside block
        ctx.fillStyle = theme.grassBody;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 24);
        ctx.fill();

        // Grass frosting cap
        ctx.fillStyle = theme.grassTop;
        ctx.beginPath();
        ctx.roundRect(p.x - 3, p.y, p.w + 6, 28, 16);
        ctx.fill();

        // Batched tiny daisies along meadow edge (2 fills total instead of 2 per daisy!)
        ctx.fillStyle = "#fff9fc";
        ctx.beginPath();
        for (let fx = p.x + 26; fx < p.x + p.w - 20; fx += 58) {
          ctx.moveTo(fx + 4, p.y + 12);
          ctx.arc(fx, p.y + 12, 4, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.fillStyle = "#ffd54f";
        ctx.beginPath();
        for (let fx = p.x + 26; fx < p.x + p.w - 20; fx += 58) {
          ctx.moveTo(fx + 1.8, p.y + 12);
          ctx.arc(fx, p.y + 12, 1.8, 0, Math.PI * 2);
        }
        ctx.fill();
      } else if (p.type === "cloud") {
        drawFluffyCloud(p.x, p.y, p.w, p.h, theme.cloudFill, theme.cloudShade);
      } else if (p.type === "moving") {
        // Rainbow gliding cloud!
        drawFluffyCloud(p.x, p.y, p.w, p.h, "#fff9fe", "#c5e4ff");
        ctx.strokeStyle = "#ff85c0";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x + 18, p.y + p.h - 7);
        ctx.lineTo(p.x + p.w - 18, p.y + p.h - 7);
        ctx.stroke();
      } else if (p.type === "puff") {
        if (p.puffState === "gone") {
          ctx.save();
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(p.x + 4, p.y + 4, p.w - 8, p.h - 8, 14);
          ctx.stroke();
          ctx.restore();
        } else {
          const jitter = p.puffState === "shaking" ? Math.sin(nowSec * 52) * 3.5 : 0;
          drawFluffyCloud(p.x + jitter, p.y, p.w, p.h, "#ffe0f1", "#ff9ec8");
        }
      }
    }

    // 3. Checkpoints (culled)
    for (const cp of checkpoints) {
      if (cp.x < viewMinX || cp.x > viewMaxX) continue;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y);
      ctx.lineTo(cp.x, cp.y - 64);
      ctx.stroke();

      const flagY = cp.y - 32 - cp.anim * 28;
      ctx.fillStyle = cp.activated ? "#ff5c9e" : "#d8c4e8";
      ctx.beginPath();
      ctx.moveTo(cp.x + 2, flagY);
      ctx.lineTo(cp.x + 34, flagY + 11);
      ctx.lineTo(cp.x + 2, flagY + 22);
      ctx.closePath();
      ctx.fill();

      drawHeart(cp.x, cp.y - 70, 7, cp.activated ? "#ffd54f" : "#ffffff");
    }

    // 4. Bouncy Heart Springs (culled)
    for (const s of springs) {
      if (s.x < viewMinX || s.x > viewMaxX) continue;
      const sq = 1 - s.compress * 0.35;
      const sx = 1 + s.compress * 0.28;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(sx, sq);
      ctx.strokeStyle = "#fff5fa";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(10, -7);
      ctx.lineTo(-10, -12);
      ctx.lineTo(10, -17);
      ctx.stroke();
      drawHeart(0, -34, 15, "#ff5c9e", "#ffffff");
      ctx.restore();
    }

    // 5. Goal Gate OR Cloudberry Castle + Partner!
    if (level.goal.x + 260 >= viewMinX && level.goal.x - 100 <= viewMaxX) {
      drawGoal(nowSec);
    }

    // 6. Floating Hearts (culled + fast cached sprite blit!)
    for (const h of hearts) {
      if (h.collected || h.x < viewMinX || h.x > viewMaxX) continue;
      const bob = Math.sin(nowSec * 3.8 + h.phase) * 5;
      ctx.drawImage(spriteCache.collectHeart, h.x - 16, h.y - 18 + bob, 32, 32);
    }

    // 7. Golden Love Letter (culled)
    if (goldenLetter && !goldenLetter.collected && goldenLetter.x >= viewMinX && goldenLetter.x <= viewMaxX) {
      const ly = goldenLetter.y + Math.sin(nowSec * 3.2) * 6;
      ctx.fillStyle = "rgba(255, 224, 102, 0.36)";
      ctx.beginPath();
      ctx.arc(goldenLetter.x, ly, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(goldenLetter.x, ly);
      ctx.rotate(Math.sin(nowSec * 2.5) * 0.12);
      ctx.fillStyle = "#fff6cf";
      ctx.strokeStyle = "#f2a600";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-18, -13, 36, 26, 6);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-17, -11);
      ctx.lineTo(0, 2);
      ctx.lineTo(17, -11);
      ctx.stroke();

      drawHeart(0, -2, 5, "#ff4f97");
      ctx.restore();
    }

    // 8. Grumpy Rainclouds (culled!)
    for (const e of enemies) {
      if (e.x + 40 < viewMinX || e.x - 40 > viewMaxX) continue;
      const bob = Math.sin(nowSec * 4.5 + e.bobPhase) * 3;
      const ey = e.y + bob;
      const alpha = e.happy ? Math.max(0, 1 - e.happyTimer / 1.8) : 1;
      if (alpha <= 0) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      const fill = e.happy ? "#ffe28a" : "#9aa0c4";
      const shade = e.happy ? "#ffadd4" : "#787ea6";
      drawFluffyCloud(e.x - 24, ey - 16, 48, 28, fill, shade);

      if (e.happy) {
        ctx.strokeStyle = "#7a3b58";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x - 7, ey - 2, 3, Math.PI, 0);
        ctx.arc(e.x + 7, ey - 2, 3, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(e.x, ey + 1, 5, 0.1, Math.PI - 0.1);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#3a3554";
        ctx.beginPath();
        ctx.arc(e.x - 7, ey - 1, 2.5, 0, Math.PI * 2);
        ctx.arc(e.x + 7, ey - 1, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#3a3554";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(e.x - 11, ey - 7);
        ctx.lineTo(e.x - 4, ey - 4);
        ctx.moveTo(e.x + 11, ey - 7);
        ctx.lineTo(e.x + 4, ey - 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 9. Partner character on World 3 Castle Terrace
    if (level.goal.kind === "castle" && partner.x + 60 >= viewMinX && partner.x - 60 <= viewMaxX) {
      const pBob = mode === "reunion" ? 0 : Math.abs(Math.sin(nowSec * 3.2)) * 4;
      drawCuteCharacter(partner.x, partner.y - pBob, partner.w, partner.h, partner.facing, {
        isPartner: true,
        nowSec,
      });

      if (mode === "playing") {
        const bY = partner.y - 34 + Math.sin(nowSec * 3) * 4;
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.beginPath();
        ctx.roundRect(partner.x - 14, bY - 14, 62, 24, 12);
        ctx.fill();
        drawHeart(partner.x + 17, bY - 8, 6.5, "#ff4c93");
      }
    }

    // 10. Hero Player Character (with rescue bubble if rescuing!)
    drawCuteCharacter(player.x, player.y, player.w, player.h, player.facing, {
      scaleX: player.scaleX,
      scaleY: player.scaleY,
      runCycle: player.grounded && Math.abs(player.vx) > 25 ? player.runCycle : 0,
      blinking: player.blinkTimer < 0,
      nowSec,
    });

    if (player.rescueBubble) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.fillStyle = "rgba(255, 198, 229, 0.32)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x + 17, player.y + 16, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 11. Particles (fast sprite stamps for hearts!) & Floating Popups
    for (const pt of particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      if (pt.kind === "heart") {
        const stamp = spriteCache.particleHearts.get(pt.color);
        if (stamp) {
          const s = pt.size * 2.4;
          ctx.drawImage(stamp, pt.x - s * 0.5, pt.y - s * 0.5, s, s);
        } else {
          drawHeart(pt.x, pt.y, pt.size, pt.color);
        }
      } else if (pt.kind === "confetti") {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.life * 8);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size * 0.7, -pt.size * 0.4, pt.size * 1.4, pt.size * 0.8);
        ctx.restore();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    for (const pp of popups) {
      const alpha = Math.max(0, 1 - pp.life / pp.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 17px "Fredoka", sans-serif';
      ctx.textAlign = "center";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
      if (pp.icon) {
        const tw = ctx.measureText(pp.text).width;
        const ix = pp.x + tw * 0.5 + 11;
        const iy = pp.y - 6;
        if (pp.icon === "heart") {
          drawHeart(ix, iy - 5, 6, "#ff4c93", "#ffffff");
        } else if (pp.icon === "sparkle") {
          drawCanvasSparkle(ix, iy, 7, "#ffbe3b");
        }
      }
      ctx.restore();
    }

    // 12. Grand Reunion Sky Banner ("I LOVE YOU SO MUCH, [HER NAME]!")
    if (mode === "reunion") {
      const cx = level.goal.x + 40;
      const cy = level.goal.y - 195;
      const popScale = Math.min(1, reunionTimer * 1.6);
      const bounce = 1 + Math.sin(reunionTimer * 4) * 0.04;

      // Glowing Giant Heart Halo behind the hugging couple!
      drawHeart(cx, level.goal.y - 98, 30 * bounce, "rgba(255, 92, 158, 0.35)");
      drawHeart(cx, level.goal.y - 92, 16 * bounce, "#ff4c93", "#ffffff");

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(popScale * bounce, popScale * bounce);
      ctx.textAlign = "center";
      ctx.font = '700 42px "Fredoka", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(config.finale.skyBanner, 0, 0);
      ctx.fillStyle = "#ff4a93";
      ctx.fillText(config.finale.skyBanner, 0, 0);

      ctx.font = '700 28px "Fredoka", sans-serif';
      ctx.lineWidth = 6;
      const nameW = ctx.measureText(config.herName).width;
      ctx.strokeText(config.herName, 0, 44);
      ctx.fillStyle = "#ffbe3b";
      ctx.fillText(config.herName, 0, 44);

      // Custom handcrafted kawaii glossy hearts & sparkles flanking her name!
      drawHeart(-nameW * 0.5 - 24, 28, 10, "#ff4c93", "#ffffff");
      drawHeart(nameW * 0.5 + 24, 28, 10, "#ff4c93", "#ffffff");
      drawCanvasSparkle(-nameW * 0.5 - 46, 35, 8, "#ffe266");
      drawCanvasSparkle(nameW * 0.5 + 46, 35, 8, "#ffe266");
      ctx.restore();
    }

    ctx.restore(); // world space
    ctx.restore(); // dpr
  }

  function drawCanvasSparkle(x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.34;
      const a = (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawGoal(nowSec) {
    const gx = level.goal.x;
    const gy = level.goal.y;

    if (level.goal.kind === "arch") {
      // Cute Pastel Ribbon Archway
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(gx, gy, 56, Math.PI, 0);
      ctx.stroke();

      ctx.strokeStyle = "#ff7bb5";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(gx, gy, 56, Math.PI, 0);
      ctx.stroke();

      const pulse = 1 + Math.sin(nowSec * 4) * 0.1;
      drawHeart(gx, gy - 68, 12 * pulse, "#ffd54f", "#ffffff");
      ctx.restore();
    } else {
      // Adorable Pastel Cloudberry Castle behind the Terrace!
      const cx = gx + 145;
      ctx.save();
      // Main castle body
      ctx.fillStyle = "#fff3fa";
      ctx.strokeStyle = "#e69ec6";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - 88, gy - 140, 176, 140, 16);
      ctx.fill();
      ctx.stroke();

      // Side turrets
      for (const side of [-1, 1]) {
        const tx = cx + side * 78;
        ctx.fillStyle = "#ffe5f4";
        ctx.beginPath();
        ctx.roundRect(tx - 24, gy - 180, 48, 180, 10);
        ctx.fill();
        ctx.stroke();

        // Pointy pastel pink roof
        ctx.fillStyle = "#ff7bb5";
        ctx.beginPath();
        ctx.moveTo(tx - 30, gy - 178);
        ctx.lineTo(tx, gy - 236);
        ctx.lineTo(tx + 30, gy - 178);
        ctx.closePath();
        ctx.fill();
      }

      // Center spire
      ctx.fillStyle = "#ff5b9f";
      ctx.beginPath();
      ctx.moveTo(cx - 46, gy - 138);
      ctx.lineTo(cx, gy - 220);
      ctx.lineTo(cx + 46, gy - 138);
      ctx.closePath();
      ctx.fill();

      // Castle Heart Gate
      ctx.fillStyle = "#d992d6";
      ctx.beginPath();
      ctx.arc(cx, gy - 32, 32, Math.PI, 0);
      ctx.lineTo(cx + 32, gy);
      ctx.lineTo(cx - 32, gy);
      ctx.closePath();
      ctx.fill();

      drawHeart(cx, gy - 110, 12, "#ff5b9f", "#ffffff");
      ctx.restore();
    }
  }

  // --- Controls & Events ---
  window.addEventListener("keydown", (e) => {
    if (isModalOpen()) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") input.right = true;
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      if (!e.repeat) triggerJumpPress();
      input.jumpHeld = true;
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") input.right = false;
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") input.jumpHeld = false;
  });

  // Smooth multi-touch sliding D-pad: slide thumb smoothly between Left <-> Right without lifting!
  let dpadPointerId = null;
  function updateDpadFromClientX(clientX) {
    const rect = touchDpad.getBoundingClientRect();
    const midX = rect.left + rect.width * 0.5;
    const goLeft = clientX < midX;
    input.left = goLeft;
    input.right = !goLeft;
    btnLeft.classList.toggle("is-pressed", goLeft);
    btnRight.classList.toggle("is-pressed", !goLeft);
  }

  function clearDpad() {
    dpadPointerId = null;
    input.left = false;
    input.right = false;
    btnLeft.classList.remove("is-pressed");
    btnRight.classList.remove("is-pressed");
  }

  touchDpad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    dpadPointerId = e.pointerId;
    touchDpad.setPointerCapture(e.pointerId);
    updateDpadFromClientX(e.clientX);
  });

  touchDpad.addEventListener("pointermove", (e) => {
    if (e.pointerId !== dpadPointerId) return;
    e.preventDefault();
    updateDpadFromClientX(e.clientX);
  });

  touchDpad.addEventListener("pointerup", (e) => {
    if (e.pointerId === dpadPointerId) clearDpad();
  });

  touchDpad.addEventListener("pointercancel", (e) => {
    if (e.pointerId === dpadPointerId) clearDpad();
  });

  // Independent multi-touch Jump button (works simultaneously with the sliding D-pad!)
  let jumpPointerId = null;
  btnJump.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    jumpPointerId = e.pointerId;
    btnJump.setPointerCapture(e.pointerId);
    btnJump.classList.add("is-pressed");
    triggerJumpPress();
    input.jumpHeld = true;
  });

  function clearJump(e) {
    if (jumpPointerId !== null && e.pointerId !== jumpPointerId) return;
    jumpPointerId = null;
    btnJump.classList.remove("is-pressed");
    input.jumpHeld = false;
  }

  btnJump.addEventListener("pointerup", clearJump);
  btnJump.addEventListener("pointercancel", clearJump);

  function showControlsForDevice() {
    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;
    touchControls.hidden = !isTouch;
    desktopTip.hidden = isTouch;
  }

  window.addEventListener("resize", () => {
    syncCanvasSize();
    if (mode === "playing") showControlsForDevice();
  });
  window.addEventListener("orientationchange", () => {
    setTimeout(() => {
      syncCanvasSize();
      if (mode === "playing") showControlsForDevice();
    }, 120);
  });

  playBtn.addEventListener("click", () => {
    window.KawaiiAudio.init();
    window.KawaiiAudio.playHeart(3);
    titleOverlay.hidden = true;
    hud.hidden = false;
    showControlsForDevice();
    mode = "playing";
    loadLevel(0, false);
  });

  clearDialog.addEventListener("close", () => {
    if (mode === "level_clear") {
      mode = "playing";
      loadLevel(levelIndex + 1, true);
    }
  });

  musicBtn.addEventListener("click", () => {
    window.KawaiiAudio.init();
    const on = window.KawaiiAudio.toggleMusic();
    musicBtn.classList.toggle("is-off", !on);
    musicBtn.setAttribute("aria-label", on ? "Mute music" : "Unmute music");
  });

  sfxBtn.addEventListener("click", () => {
    window.KawaiiAudio.init();
    const on = window.KawaiiAudio.toggleSFX();
    sfxBtn.classList.toggle("is-off", !on);
    sfxUse.setAttribute("href", on ? "#ico-sound-on" : "#ico-sound-off");
    sfxBtn.setAttribute("aria-label", on ? "Mute sound effects" : "Unmute sound effects");
  });

  restartLevelBtn.addEventListener("click", () => {
    if (mode === "playing" || mode === "reunion") {
      mode = "playing";
      showControlsForDevice();
      loadLevel(levelIndex, true);
    }
  });

  modalHugBtn.addEventListener("click", () => {
    triggerBigHugBurst();
    modalHugLabel.textContent = "Hugged! So Much Love!";
    setTimeout(() => (modalHugLabel.textContent = "Big Hug & Fireworks!"), 1800);
  });

  extraHugBtn.addEventListener("click", triggerBigHugBurst);
  openCardBtn.addEventListener("click", () => finaleDialog.showModal());
  replayAllBtn.addEventListener("click", () => {
    mode = "playing";
    showControlsForDevice();
    loadLevel(0, false);
  });

  // --- Personalize Editor ---
  function openCustomize() {
    input.left = false;
    input.right = false;
    input.jumpHeld = false;
    cfgHer.value = config.herName;
    cfgYou.value = config.yourName;
    cfgBanner.value = config.finale.skyBanner;
    cfgL1.value = config.levels[0].goldenLetter;
    cfgL2.value = config.levels[1].goldenLetter;
    cfgL3.value = config.levels[2].goldenLetter;
    cfgFinale.value = config.finale.message;
    shareMsg.textContent = "";
    customizeDialog.showModal();
  }

  function readCustomizeForm() {
    const next = JSON.parse(JSON.stringify(config));
    next.herName = cfgHer.value.trim() || config.herName;
    next.yourName = cfgYou.value.trim() || config.yourName;
    next.finale.skyBanner = (cfgBanner.value.trim() || "I LOVE YOU SO MUCH").toUpperCase();
    next.levels[0].goldenLetter = cfgL1.value.trim() || config.levels[0].goldenLetter;
    next.levels[1].goldenLetter = cfgL2.value.trim() || config.levels[1].goldenLetter;
    next.levels[2].goldenLetter = cfgL3.value.trim() || config.levels[2].goldenLetter;
    next.finale.message = cfgFinale.value.trim() || config.finale.message;
    return next;
  }

  customizeHudBtn.addEventListener("click", openCustomize);
  customizeIntroBtn.addEventListener("click", openCustomize);

  customizeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    config = readCustomizeForm();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (_) {}
    applyConfigUI();
    await closeTopLayer(customizeDialog, "saved");
  });

  copyLinkBtn.addEventListener("click", async () => {
    config = readCustomizeForm();
    applyConfigUI();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (_) {}

    const encoded = encodeCfg(config);
    const shareUrl = `${window.location.href.split("#")[0]}#love=${encoded}`;
    try {
      window.history.replaceState(null, "", `#love=${encoded}`);
    } catch (_) {
      window.location.hash = `love=${encoded}`;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      shareMsg.textContent = "Shareable love link copied! Send it to her anytime.";
    } catch (_) {
      shareMsg.textContent = "URL updated in your address bar - copy and send it to her!";
    }
  });

  resetBtn.addEventListener("click", () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch (_) {}
    config = defaultConfig();
    applyConfigUI();
    openCustomize();
    shareMsg.textContent = "Restored default messages.";
  });

  // --- Boot ---
  setupDialogFallbacks();
  buildSpriteCache();
  syncCanvasSize();
  initBgProps();
  applyConfigUI();
  loadLevel(0, false); // Load World 1 behind the title screen so the background is alive!

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    update(dt, now / 1000);
    render(now / 1000);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

