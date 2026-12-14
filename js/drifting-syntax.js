/**
 * Drifting Syntax — High-performance HTML5 Canvas background animation.
 *
 * Features:
 * - Organic multi-harmonic sine wave drift (ember-like upward float)
 * - 3D parallax depth tiers with pre-baked CSS `filter: blur()` sprites
 * - Global pointer repulsion with smooth quadratic falloff & phosphor glow
 * - Theme-aware syntax palettes synced with `data-theme` (dark / light)
 * - HiDPI scaling, responsive density, tab-visibility pause, reduced-motion support
 */

const PALETTES = {
  dark: {
    cyan: "#64748b",   // Cool slate — operators, arrows
    purple: "#8091a7", // Muted slate — keywords, PHP tags
    yellow: "#f06a56", // Soft accent vermilion — framework/CLI tokens
    gray: "#4b5a6e",   // Deep slate — brackets, delimiters
    minOpacity: 0.04,
    maxOpacity: 0.13,
    glowBoost: 0.14,
    maxGlowOpacity: 0.28,
  },
  light: {
    cyan: "#64748b",
    purple: "#475569",
    yellow: "#b83220",
    gray: "#94a3b8",
    minOpacity: 0.04,
    maxOpacity: 0.11,
    glowBoost: 0.11,
    maxGlowOpacity: 0.22,
  },
};

const TOKENS = [
  { text: "<?php",    tone: "purple" },
  { text: "=>",       tone: "cyan"   },
  { text: "$this->",  tone: "cyan"   },
  { text: "artisan",  tone: "yellow" },
  { text: "[]",       tone: "gray"   },
  { text: "::class",  tone: "cyan"   },
  { text: "Route::",  tone: "yellow" },
  { text: "fn()",     tone: "purple" },
  { text: "return",   tone: "purple" },
  { text: "->",       tone: "cyan"   },
  { text: "{}",       tone: "gray"   },
  { text: "use",      tone: "purple" },
  { text: "migrate",  tone: "yellow" },
  { text: "SELECT",   tone: "yellow" },
  { text: "===",      tone: "gray"   },
  { text: "async",    tone: "purple" },
  { text: "</>",      tone: "gray"   },
  { text: "Eloquent", tone: "yellow" },
  { text: "null",     tone: "cyan"   },
];

// 4 optical depth-of-field tiers (back -> front) rendered via CSS `filter: blur()`
const DEPTH_LAYERS = [
  { fontSize: 11, blur: 2.6 }, // Far background (strongest depth-of-field blur)
  { fontSize: 14, blur: 1.5 }, // Mid-far
  { fontSize: 17, blur: 0.6 }, // Mid-near
  { fontSize: 20, blur: 0.0 }, // Crisp foreground
];

const CONFIG = {
  fontFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  minParticles: 12,
  maxParticles: 40,
  areaPerParticle: 42000,
  repulsionRadius: 145,
  repulsionStrength: 260,
  velocityDamping: 3.6,
  maxRepelSpeed: 180,
};

function resolveTheme(theme) {
  if (theme === "dark" || theme === "light") return theme;
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function initDriftingSyntax(initialTheme) {
  const canvas = document.getElementById("syntax-canvas");
  if (!canvas) {
    return { setTheme() {}, destroy() {} };
  }

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return { setTheme() {}, destroy() {} };
  }

  let currentTheme = resolveTheme(initialTheme);
  let palette = PALETTES[currentTheme];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let particles = [];
  let spriteCache = [];
  let rafId = null;
  let lastTimestamp = 0;
  let elapsed = 0;
  let resizeTimer = null;

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let prefersReducedMotion = reducedMotionQuery.matches;

  const mouse = {
    x: -9999,
    y: -9999,
    active: false,
  };

  function buildSpriteCache() {
    const measureCanvas = document.createElement("canvas");
    const mCtx = measureCanvas.getContext("2d");

    spriteCache = TOKENS.map((token) => {
      const color = palette[token.tone] || palette.gray;
      return DEPTH_LAYERS.map((layer) => {
        const font = `500 ${layer.fontSize}px ${CONFIG.fontFamily}`;
        mCtx.font = font;

        const textWidth = mCtx.measureText(token.text).width;
        const pad = Math.ceil(layer.blur * 3) + 6;
        const logicalW = Math.ceil(textWidth) + pad * 2;
        const logicalH = Math.ceil(layer.fontSize * 1.4) + pad * 2;

        const offscreen = document.createElement("canvas");
        offscreen.width = Math.ceil(logicalW * dpr);
        offscreen.height = Math.ceil(logicalH * dpr);

        const sCtx = offscreen.getContext("2d");
        sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sCtx.font = font;
        sCtx.textAlign = "center";
        sCtx.textBaseline = "middle";
        sCtx.fillStyle = color;

        if (layer.blur > 0) {
          sCtx.filter = `blur(${layer.blur}px)`;
        }

        sCtx.fillText(token.text, logicalW / 2, logicalH / 2);

        return {
          canvas: offscreen,
          width: logicalW,
          height: logicalH,
        };
      });
    });
  }

  function createParticle(spawnAtBottom = false) {
    const z = Math.pow(Math.random(), 1.15);
    const layerIndex = Math.min(
      DEPTH_LAYERS.length - 1,
      Math.floor(z * DEPTH_LAYERS.length)
    );
    const tokenIndex = Math.floor(Math.random() * TOKENS.length);
    const scale = 0.92 + Math.random() * 0.16;

    const sprite = spriteCache[tokenIndex][layerIndex];
    const marginY = sprite.height * scale * 0.6 + 20;

    return {
      tokenIndex,
      layerIndex,
      z,
      scale,
      x: Math.random() * width,
      y: spawnAtBottom ? height + marginY : Math.random() * height,

      // Parallax speed (distant = slower, closer = faster)
      riseSpeed: 9 + z * 23,

      // Multi-harmonic sine wander parameters
      swayAmp: 7 + z * 15,
      swayFreq1: 0.22 + Math.random() * 0.30,
      swayFreq2: 0.55 + Math.random() * 0.45,
      phase1: Math.random() * Math.PI * 2,
      phase2: Math.random() * Math.PI * 2,

      // Repulsion velocity & illumination
      vx: 0,
      vy: 0,
      glow: 0,
    };
  }

  function targetParticleCount() {
    const count = Math.round((width * height) / CONFIG.areaPerParticle);
    return Math.max(CONFIG.minParticles, Math.min(CONFIG.maxParticles, count));
  }

  function syncParticles() {
    const desired = targetParticleCount();

    if (particles.length < desired) {
      while (particles.length < desired) {
        particles.push(createParticle(false));
      }
      // Painter's order: draw far blurred glyphs behind crisp foreground glyphs
      particles.sort((a, b) => a.z - b.z);
    } else if (particles.length > desired) {
      const step = particles.length / desired;
      const kept = [];
      for (let i = 0; i < desired; i++) {
        kept.push(particles[Math.floor(i * step)]);
      }
      particles = kept;
    }
  }

  function update(dt) {
    const damping = Math.exp(-CONFIG.velocityDamping * dt);
    const maxSpeedSq = CONFIG.maxRepelSpeed * CONFIG.maxRepelSpeed;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const sprite = spriteCache[p.tokenIndex][p.layerIndex];

      // 1. Organic wandering upward drift using layered sine waves
      const organicVx =
        Math.sin(elapsed * p.swayFreq1 + p.phase1) * p.swayAmp +
        Math.cos(elapsed * p.swayFreq2 + p.phase2) * (p.swayAmp * 0.42);
      const verticalBob =
        Math.sin(elapsed * p.swayFreq2 + p.phase2) * (2.5 + p.z * 4.5);
      const organicVy = -(p.riseSpeed + verticalBob);

      // 2. Global cursor repulsion & temporary illumination
      let targetGlow = 0;

      if (mouse.active) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const radius = CONFIG.repulsionRadius * (0.75 + p.z * 0.45);
        const distSq = dx * dx + dy * dy;

        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq) || 0.001;
          const proximity = 1 - dist / radius;
          const depthFactor = 0.45 + p.z * 0.85;
          const force =
            proximity * proximity * CONFIG.repulsionStrength * depthFactor;

          p.vx += (dx / dist) * force * dt;
          p.vy += (dy / dist) * force * dt;
          targetGlow = proximity;
        }
      }

      const speedSq = p.vx * p.vx + p.vy * p.vy;
      if (speedSq > maxSpeedSq) {
        const clamp = CONFIG.maxRepelSpeed / Math.sqrt(speedSq);
        p.vx *= clamp;
        p.vy *= clamp;
      }

      p.vx *= damping;
      p.vy *= damping;

      // Fast glow attack, gentle phosphor-like decay
      const glowRate = targetGlow > p.glow ? 11 : 3.0;
      p.glow += (targetGlow - p.glow) * (1 - Math.exp(-glowRate * dt));

      // 3. Integrate motion
      p.x += (organicVx + p.vx) * dt;
      p.y += (organicVy + p.vy) * dt;

      // 4. Seamless viewport edge wrapping
      const marginX = sprite.width * p.scale * 0.6 + 24;
      const marginY = sprite.height * p.scale * 0.6 + 24;

      if (p.y < -marginY) {
        p.y = height + marginY;
        p.x = Math.random() * width;
        p.vx *= 0.2;
        p.vy *= 0.2;
      } else if (p.y > height + marginY + 120) {
        p.y = -marginY;
      }

      if (p.x < -marginX) {
        p.x = width + marginX;
      } else if (p.x > width + marginX) {
        p.x = -marginX;
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, width, height);

    const opacitySpan = palette.maxOpacity - palette.minOpacity;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const sprite = spriteCache[p.tokenIndex][p.layerIndex];
      const drawW = sprite.width * p.scale;
      const drawH = sprite.height * p.scale;

      const baseOpacity = palette.minOpacity + p.z * opacitySpan;
      ctx.globalAlpha = Math.min(
        palette.maxGlowOpacity,
        baseOpacity + p.glow * palette.glowBoost
      );

      ctx.drawImage(
        sprite.canvas,
        p.x - drawW * 0.5,
        p.y - drawH * 0.5,
        drawW,
        drawH
      );
    }

    ctx.globalAlpha = 1;
  }

  function tick(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;
    elapsed += dt;

    update(dt);
    render();

    rafId = requestAnimationFrame(tick);
  }

  function resize() {
    const nextWidth = window.innerWidth;
    const nextHeight = window.innerHeight;
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    const dprChanged = nextDpr !== dpr;

    width = nextWidth;
    height = nextHeight;
    dpr = nextDpr;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (dprChanged || spriteCache.length === 0) {
      buildSpriteCache();
    }

    syncParticles();

    if (prefersReducedMotion) {
      render();
    }
  }

  function start() {
    if (rafId !== null || prefersReducedMotion) return;
    lastTimestamp = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setTheme(theme) {
    const nextTheme = resolveTheme(theme);
    if (nextTheme === currentTheme) return;
    currentTheme = nextTheme;
    palette = PALETTES[currentTheme];
    buildSpriteCache();
    if (prefersReducedMotion) {
      render();
    }
  }

  // Event handlers
  const onPointerMove = (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  };

  const onPointerOut = (e) => {
    if (!e.relatedTarget) {
      mouse.active = false;
    }
  };

  const onBlur = () => {
    mouse.active = false;
  };

  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 100);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  };

  const onReducedMotionChange = (e) => {
    prefersReducedMotion = e.matches;
    if (prefersReducedMotion) {
      stop();
      render();
    } else {
      start();
    }
  };

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerout", onPointerOut, { passive: true });
  window.addEventListener("blur", onBlur);
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibilityChange);
  reducedMotionQuery.addEventListener("change", onReducedMotionChange);

  // Re-bake sprites once IBM Plex Mono finishes loading
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (!canvas.isConnected) return;
      buildSpriteCache();
      if (prefersReducedMotion) render();
    });
  }

  resize();
  if (prefersReducedMotion) {
    render();
  } else {
    start();
  }

  return {
    setTheme,
    destroy() {
      stop();
      clearTimeout(resizeTimer);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
    },
  };
}
