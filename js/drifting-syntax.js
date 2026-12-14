/**
 * Drifting Syntax — Ambient HTML5 Canvas background reserved for Developer View.
 * Inactive (zero CPU, hidden canvas) in the default recruiter-first view.
 * Uses calm neutral + single-accent palette and honors prefers-reduced-motion.
 */

const PALETTES = {
  dark: {
    accent: "#f07c36",
    muted: "#8296a8",
    minOpacity: 0.04,
    maxOpacity: 0.14,
    glowBoost: 0.24,
    maxGlowOpacity: 0.42,
  },
  light: {
    accent: "#b8440c",
    muted: "#5f748c",
    minOpacity: 0.04,
    maxOpacity: 0.12,
    glowBoost: 0.20,
    maxGlowOpacity: 0.34,
  },
};

const TOKENS = [
  { text: "<?php",    tone: "accent" },
  { text: "=>",       tone: "muted"  },
  { text: "$this->",  tone: "muted"  },
  { text: "artisan",  tone: "accent" },
  { text: "[]",       tone: "muted"  },
  { text: "::class",  tone: "muted"  },
  { text: "Route::",  tone: "accent" },
  { text: "fn()",     tone: "muted"  },
  { text: "return",   tone: "muted"  },
  { text: "->",       tone: "muted"  },
  { text: "{}",       tone: "muted"  },
  { text: "migrate",  tone: "accent" },
  { text: "SELECT",   tone: "accent" },
  { text: "===",      tone: "muted"  },
  { text: "async",    tone: "muted"  },
  { text: "</>",      tone: "muted"  },
  { text: "Eloquent", tone: "accent" },
];

const DEPTH_LAYERS = [
  { fontSize: 11, blur: 2.2 },
  { fontSize: 14, blur: 1.2 },
  { fontSize: 16, blur: 0.4 },
  { fontSize: 18, blur: 0.0 },
];

const CONFIG = {
  fontFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  minParticles: 18,
  maxParticles: 48,
  areaPerParticle: 36000,
  repulsionRadius: 150,
  repulsionStrength: 340,
  velocityDamping: 3.6,
  maxRepelSpeed: 200,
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
    return { setTheme() {}, setActive() {}, destroy() {} };
  }

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return { setTheme() {}, setActive() {}, destroy() {} };
  }

  let currentTheme = resolveTheme(initialTheme);
  let palette = PALETTES[currentTheme];
  let isActive = false;
  let listenersBound = false;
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
      const color = palette[token.tone] || palette.muted;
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
      riseSpeed: 8 + z * 18,
      swayAmp: 6 + z * 12,
      swayFreq1: 0.22 + Math.random() * 0.28,
      swayFreq2: 0.52 + Math.random() * 0.40,
      phase1: Math.random() * Math.PI * 2,
      phase2: Math.random() * Math.PI * 2,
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

      const organicVx =
        Math.sin(elapsed * p.swayFreq1 + p.phase1) * p.swayAmp +
        Math.cos(elapsed * p.swayFreq2 + p.phase2) * (p.swayAmp * 0.42);
      const verticalBob =
        Math.sin(elapsed * p.swayFreq2 + p.phase2) * (2.2 + p.z * 4.0);
      const organicVy = -(p.riseSpeed + verticalBob);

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

      const glowRate = targetGlow > p.glow ? 10 : 3.0;
      p.glow += (targetGlow - p.glow) * (1 - Math.exp(-glowRate * dt));

      p.x += (organicVx + p.vx) * dt;
      p.y += (organicVy + p.vy) * dt;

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
    if (!isActive || prefersReducedMotion) {
      rafId = null;
      return;
    }
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;
    elapsed += dt;

    update(dt);
    render();

    rafId = requestAnimationFrame(tick);
  }

  function resize() {
    if (!isActive) return;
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
    render();
  }

  function start() {
    if (!isActive || rafId !== null || prefersReducedMotion) return;
    lastTimestamp = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  const onPointerMove = (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  };

  const onPointerOut = (e) => {
    if (!e.relatedTarget) mouse.active = false;
  };

  const onBlur = () => {
    mouse.active = false;
  };

  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  };

  const onVisibilityChange = () => {
    if (!isActive) return;
    if (document.hidden) stop();
    else start();
  };

  const onReducedMotionChange = (e) => {
    prefersReducedMotion = e.matches;
    if (!isActive) return;
    if (prefersReducedMotion) {
      stop();
      ctx.clearRect(0, 0, width, height);
      canvas.hidden = true;
    } else {
      canvas.hidden = false;
      resize();
      start();
    }
  };

  function bindListeners() {
    if (listenersBound) return;
    listenersBound = true;
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotionQuery.addEventListener("change", onReducedMotionChange);
  }

  function unbindListeners() {
    if (!listenersBound) return;
    listenersBound = false;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerout", onPointerOut);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
  }

  function setActive(enabled) {
    const next = Boolean(enabled);
    if (next === isActive) return;
    isActive = next;

    if (!isActive) {
      stop();
      clearTimeout(resizeTimer);
      unbindListeners();
      ctx.clearRect(0, 0, width, height);
      canvas.hidden = true;
      return;
    }

    bindListeners();
    if (prefersReducedMotion) {
      canvas.hidden = true;
      return;
    }

    canvas.hidden = false;
    resize();
    start();

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!isActive || !canvas.isConnected) return;
        buildSpriteCache();
        render();
      });
    }
  }

  function setTheme(theme) {
    const nextTheme = resolveTheme(theme);
    if (nextTheme === currentTheme) return;
    currentTheme = nextTheme;
    palette = PALETTES[currentTheme];
    if (isActive && !prefersReducedMotion) {
      buildSpriteCache();
      render();
    }
  }

  // Stay completely dormant on default recruiter view
  canvas.hidden = true;

  return {
    setTheme,
    setActive,
    destroy() {
      setActive(false);
    },
  };
}
