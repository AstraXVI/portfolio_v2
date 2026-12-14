/**
 * Calm Motion — Progressive Enhancement Utilities
 * Respects prefers-reduced-motion across all animations and pointer effects.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_TILT_DEG = 2.5;
const SWAP_CLEANUP_MS = 260;
const DIFF_CLEANUP_MS = 760;
const INTRO_SESSION_KEY = "portfolio_intro_seen";
const HALFTONE_CARD_SELECTOR = ".project-card[data-project-id], .contact-card";
const TRACE_STATES = [
  "read context",
  "compose layout",
  "hydrate components",
  "verify a11y",
];

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const fineHoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

let introPlayed = false;
let introTimers = [];
let activeIntroCleanup = null;
let motionInitialized = false;
let heroHalftoneController = null;

function prefersReducedMotion() {
  return reducedMotionQuery.matches;
}

function el(tag, className, attrs = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, v);
    }
  }
  return node;
}

/**
 * 1. Skeleton Loader — matches real hero and project card layout to avoid CLS.
 */
export function showSkeleton() {
  const main = document.getElementById("main-content");
  if (main) {
    main.setAttribute("aria-busy", "true");
  }

  const heroMount = document.getElementById("hero-mount");
  if (heroMount) {
    const group = el("div", "sk-group", { "aria-hidden": "true" });

    group.append(
      el("span", "sk-block sk-status"),
      el("span", "sk-block sk-hero-name"),
      el("span", "sk-block sk-hero-role"),
      el("span", "sk-block sk-hero-line"),
      el("span", "sk-block sk-hero-line-short")
    );

    const ctas = el("div", "hero-ctas");
    ctas.append(
      el("span", "sk-block sk-cta-primary"),
      el("span", "sk-block sk-cta-secondary")
    );
    group.append(ctas);

    const proof = el("dl", "proof-strip");
    for (let i = 0; i < 4; i++) {
      const item = el("div", "proof-item");
      const dt = el("dt", "proof-label");
      dt.append(el("span", "sk-block sk-proof-label"));
      const dd = el("dd", "proof-value");
      dd.append(el("span", "sk-block sk-proof-value"));
      item.append(dt, dd);
      proof.append(item);
    }
    group.append(proof);

    heroMount.replaceChildren(group);
  }

  const projectsMount = document.getElementById("projects-mount");
  if (projectsMount) {
    const group = el("div", "sk-group", { "aria-hidden": "true" });

    const header = el("div", "section-header");
    const headerInner = document.createElement("div");
    headerInner.append(
      el("span", "sk-block sk-section-title"),
      el("span", "sk-block sk-section-desc")
    );
    header.append(headerInner);
    group.append(header);

    const list = el("div", "project-cards");
    for (let i = 0; i < 3; i++) {
      const card = el("article", "project-card");

      const head = el("div", "project-card-head");
      head.append(
        el("span", "sk-block sk-card-name"),
        el("span", "sk-block sk-card-meta")
      );

      const resultWrap = document.createElement("div");
      resultWrap.append(
        el("span", "sk-block sk-card-result"),
        el("span", "sk-block sk-card-result-short")
      );

      const details = el("dl", "project-details");
      for (let r = 0; r < 2; r++) {
        const row = el("div", "project-detail-row");
        const dt = document.createElement("dt");
        dt.append(el("span", "sk-block sk-detail-dt"));
        const dd = document.createElement("dd");
        dd.append(el("span", "sk-block sk-detail-dd"));
        row.append(dt, dd);
        details.append(row);
      }

      const foot = el("div", "project-card-foot");
      const tags = el("ul", "tag-list");
      for (let t = 0; t < 4; t++) {
        const li = document.createElement("li");
        li.append(el("span", "sk-block sk-tag"));
        tags.append(li);
      }
      const actions = el("div", "project-card-actions");
      actions.append(el("span", "sk-block sk-card-btn"));
      foot.append(tags, actions);

      card.append(head, resultWrap, details, foot);
      list.append(card);
    }

    group.append(list);
    projectsMount.replaceChildren(group);
  }
}

/**
 * Clears loading busy state on #main-content.
 */
export function endLoading() {
  const main = document.getElementById("main-content");
  if (main) {
    main.removeAttribute("aria-busy");
  }
}

function getIntroMode() {
  const params = new URLSearchParams(window.location.search);
  const introParam = params.get("intro");
  const speedParam = params.get("speed");
  const forceIntro = introParam === "1" || introParam === "inspect" || introParam === "fast";
  const isFast = introParam === "fast" || speedParam === "fast" || speedParam === "production";
  const speed = isFast ? "production" : "inspect";
  return { forceIntro, speed };
}

function shouldSkipIntro(forceIntro) {
  if (prefersReducedMotion()) return true;

  if (!forceIntro) {
    const hash = (window.location.hash || "").trim();
    if (hash && hash !== "#top") return true;
    if ((window.scrollY || 0) > 80) return true;

    try {
      if (sessionStorage.getItem(INTRO_SESSION_KEY) === "1") {
        return true;
      }
    } catch (_) {}
  }

  return false;
}

function createWireframeOverlay(tagText) {
  const overlay = el("div", "asm-wireframe", { "aria-hidden": "true" });
  const scan = el("div", "asm-wireframe-scan");
  const tag = el("span", "asm-blueprint-tag");
  tag.textContent = tagText;
  overlay.append(scan, tag);
  return overlay;
}

function createTracePill() {
  const pill = el("div", "agent-trace-pill", { "aria-hidden": "true" });
  const dot = el("span", "trace-dot");
  const prefix = el("span", "trace-prefix");
  prefix.textContent = "agent:";
  const text = el("span", "trace-text");
  text.textContent = TRACE_STATES[0];
  pill.append(dot, prefix, text);
  return { pill, prefix, text };
}

/**
 * Cancels any active Agent Assembly intro and restores settled DOM immediately.
 */
export function cancelIntro() {
  if (activeIntroCleanup) {
    activeIntroCleanup();
  }
}

/**
 * Effect #4: Git-Diff Sweep Micro-Interaction on Project Cards.
 * Runs a 3px vertical left-edge sweep + brief "+ rendered" badge, then cleans up.
 */
export function triggerDiffSweep(target, { stagger = 55, showBadge = true } = {}) {
  if (!target || prefersReducedMotion()) return;

  let cards = [];
  if (target instanceof Element) {
    if (target.matches(".project-card[data-project-id]")) {
      cards = [target];
    } else {
      cards = Array.from(target.querySelectorAll(".project-card[data-project-id]"));
    }
  } else if (typeof target[Symbol.iterator] === "function") {
    cards = Array.from(target).filter(
      (node) => node instanceof Element && node.matches(".project-card[data-project-id]")
    );
  }

  cards.forEach((card, index) => {
    const run = () => {
      if (!card.isConnected || prefersReducedMotion()) return;

      clearTimeout(card._diffCleanupTimer);
      card.classList.remove("is-diff-flash");
      card.querySelectorAll(":scope > .diff-bar, :scope > .diff-status-badge").forEach((n) => n.remove());

      const bar = el("div", "diff-bar", { "aria-hidden": "true" });
      card.append(bar);

      let badge = null;
      if (showBadge) {
        badge = el("span", "diff-status-badge", { "aria-hidden": "true" });
        badge.textContent = "+ rendered";
        card.append(badge);
      }

      // Force reflow so the keyframe restarts reliably on repeated triggers
      void card.offsetWidth;
      card.classList.add("is-diff-flash");

      card._diffCleanupTimer = setTimeout(() => {
        card.classList.remove("is-diff-flash");
        if (bar.isConnected) bar.remove();
        if (badge?.isConnected) badge.remove();
      }, DIFF_CLEANUP_MS);
    };

    if (stagger > 0 && index > 0) {
      setTimeout(run, index * stagger);
    } else {
      run();
    }
  });
}

/**
 * 2. Live Agent Assembly Intro — Wireframe-to-UI resolve, floating trace pill,
 *    token-streamed hero summary, and project card diff-sweep.
 *    Inspect speed (~3.2s) by default, non-blocking, once per session
 *    (?intro=1 or ?intro=inspect to replay, ?intro=fast for ~1.2s).
 */
export function playIntro() {
  endLoading();
  if (introPlayed) return;
  introPlayed = true;

  const { forceIntro, speed } = getIntroMode();
  if (shouldSkipIntro(forceIntro)) {
    startHeroHalftone();
    return;
  }

  const heroMount = document.getElementById("hero-mount");
  if (!heroMount) return;

  try {
    sessionStorage.setItem(INTRO_SESSION_KEY, "1");
  } catch (_) {}

  const isInspect = speed === "inspect";
  const totalDuration = isInspect ? 3100 : 1120;
  const resolveDuration = isInspect ? 620 : 340;
  const initialPause = isInspect ? 240 : 80;
  const nodeStep = isInspect ? 460 : 155;
  const holdReadyMs = isInspect ? 650 : 360;
  const exitFadeMs = 280;

  document.documentElement.style.setProperty("--asm-resolve-dur", `${resolveDuration}ms`);

  // Non-overlapping page regions to resolve top-to-bottom
  const nodeSpecs = [
    { el: document.querySelector("#topbar .topbar-inner"), tag: "node:nav" },
    { el: heroMount, tag: "node:hero" },
    { el: document.getElementById("projects-mount"), tag: "module:projects · diff-aware", isProjects: true },
    { el: document.getElementById("experience-mount"), tag: "node:experience" },
    { el: document.getElementById("contact-mount"), tag: "node:contact" },
  ].filter((spec) => spec.el && spec.el.isConnected && !spec.el.closest("[hidden]"));

  if (!nodeSpecs.length) return;

  const injectedOverlays = [];
  nodeSpecs.forEach((spec) => {
    spec.el.classList.add("asm-node");
    spec.el.classList.remove("is-resolved");
    const overlay = createWireframeOverlay(spec.tag);
    spec.el.append(overlay);
    injectedOverlays.push(overlay);
  });

  // Effect #3: Prepare Token-Streamed Subheadline on .hero-summary (zero CLS)
  const summaryEl = heroMount.querySelector(".hero-summary");
  let originalSummaryText = null;
  let tokenEls = [];
  let caretEl = null;

  if (summaryEl) {
    originalSummaryText = summaryEl.textContent || "";
    const words = originalSummaryText.trim().split(/\s+/).filter(Boolean);
    if (words.length) {
      const frag = document.createDocumentFragment();
      words.forEach((word, idx) => {
        const span = el("span", "stream-token");
        span.textContent = word;
        frag.append(span);
        tokenEls.push(span);
        if (idx < words.length - 1) {
          frag.append(document.createTextNode(" "));
        }
      });
      caretEl = el("span", "stream-caret", { "aria-hidden": "true" });
      frag.append(caretEl);
      summaryEl.replaceChildren(frag);
    }
  }

  // Effect #2: Floating top-right Single-Line Agent Trace Pill
  const { pill, prefix: tracePrefix, text: traceText } = createTracePill();
  document.body.append(pill);

  const schedule = (fn, ms) => {
    const id = setTimeout(fn, ms);
    introTimers.push(id);
  };

  const cleanup = () => {
    introTimers.forEach((id) => clearTimeout(id));
    introTimers = [];
    activeIntroCleanup = null;

    document.documentElement.style.removeProperty("--asm-resolve-dur");

    nodeSpecs.forEach((spec) => {
      if (spec.el.isConnected) {
        spec.el.classList.remove("asm-node", "is-resolved");
      }
    });
    injectedOverlays.forEach((overlay) => {
      if (overlay.isConnected) overlay.remove();
    });
    if (summaryEl && summaryEl.isConnected && originalSummaryText !== null) {
      summaryEl.textContent = originalSummaryText;
    }
    if (pill.isConnected) pill.remove();
    startHeroHalftone();
  };

  activeIntroCleanup = cleanup;

  // Force initial paint of unresolved wireframe & hidden pill before starting transitions
  void pill.offsetWidth;
  requestAnimationFrame(() => {
    if (!activeIntroCleanup) return;
    pill.classList.add("is-visible");

    // 1. Staggered Wireframe-to-UI Resolve (Top to Bottom)
    nodeSpecs.forEach((spec, idx) => {
      schedule(() => {
        if (!spec.el.isConnected) return;
        spec.el.classList.add("is-resolved");
        if (spec.isProjects) {
          schedule(() => {
            if (spec.el.isConnected) {
              triggerDiffSweep(spec.el, { stagger: 60, showBadge: true });
            }
          }, 70);
        }
      }, initialPause + idx * nodeStep);
    });

    // 2. Single-Line Agent Trace Pill Progression
    const traceStep = Math.floor((totalDuration * 0.84) / TRACE_STATES.length);
    TRACE_STATES.forEach((label, idx) => {
      if (idx === 0) return;
      schedule(() => {
        if (traceText.isConnected) traceText.textContent = label;
      }, idx * traceStep);
    });

    schedule(() => {
      if (pill.isConnected) {
        pill.classList.add("is-settled");
        tracePrefix.textContent = "status:";
        traceText.textContent = "ready";
      }
    }, totalDuration);

    schedule(() => {
      if (pill.isConnected) pill.classList.add("is-exiting");
    }, totalDuration + holdReadyMs);

    // 3. Word-by-Word Token Stream for Hero Subheadline
    if (tokenEls.length) {
      const heroIdx = nodeSpecs.findIndex((s) => s.el === heroMount);
      const streamStart = initialPause + Math.max(heroIdx, 0) * nodeStep;
      const streamWindow = isInspect ? 1400 : 540;
      const wordInterval = streamWindow / tokenEls.length;

      tokenEls.forEach((tokenEl, idx) => {
        schedule(() => {
          if (tokenEl.isConnected) tokenEl.classList.add("is-visible");
        }, streamStart + idx * wordInterval);
      });

      schedule(() => {
        if (caretEl?.isConnected) caretEl.classList.add("is-hidden");
      }, streamStart + streamWindow + 200);
    }

    // 4. Clean unmount after pill finishes fading out
    const lastNodeDone = initialPause + (nodeSpecs.length - 1) * nodeStep + resolveDuration + 120;
    const cleanupAt = Math.max(totalDuration + holdReadyMs + exitFadeMs, lastNodeDone);
    schedule(cleanup, cleanupAt);
  });
}

function createCheckIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "copy-check-icon");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("class", "copy-check-path");
  path.setAttribute("d", "M3 8.5L6.5 12L13 4.5");
  svg.append(path);
  return svg;
}

/**
 * 3. Copy Button Label Swap — vertical slide + SVG stroke-dashoffset check.
 */
export function swapLabel(label, text, { check = false } = {}) {
  if (!label || !label.isConnected) return;

  clearTimeout(label._swapCleanupTimer);

  if (prefersReducedMotion()) {
    label.textContent = text;
    return;
  }

  label.querySelectorAll(".copy-swap-out").forEach((node) => node.remove());

  let prevEl = label.querySelector(".copy-swap-item");
  if (!prevEl) {
    const existingText = label.textContent || "";
    prevEl = el("span", "copy-swap-item");
    prevEl.textContent = existingText;
    label.replaceChildren(prevEl);
  }

  prevEl.classList.remove("copy-swap-in");
  prevEl.classList.add("copy-swap-out");
  prevEl.setAttribute("aria-hidden", "true");

  const nextEl = el("span", "copy-swap-item copy-swap-in");
  if (check) {
    nextEl.append(createCheckIcon());
  }
  const textNode = document.createElement("span");
  textNode.textContent = text;
  nextEl.append(textNode);

  label.append(nextEl);

  label._swapCleanupTimer = setTimeout(() => {
    if (prevEl.isConnected) prevEl.remove();
    if (nextEl.isConnected) nextEl.classList.remove("copy-swap-in");
  }, SWAP_CLEANUP_MS);
}

/**
 * 5. Infinite Interactive Waving Hero Halftone — starts after intro settles.
 *    Travels in a calm diagonal wave, swells & deflects around the cursor,
 *    and ripples on click. Auto-pauses when off-screen or tab is hidden.
 */
function createHeroHalftone() {
  const hero = document.querySelector(".hero");
  if (!hero) return null;

  const canvas = el("canvas", "hero-halftone-canvas", { "aria-hidden": "true" });
  hero.prepend(canvas);
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    canvas.remove();
    return null;
  }

  const STEP = 14;
  const POINTER_RADIUS = 175;
  const MAX_RIPPLES = 4;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let dots = [];
  let rafId = 0;
  let running = false;
  let inView = true;
  let elapsed = 0;
  let lastTs = 0;
  let palette = null;

  const pointer = {
    x: -9999,
    y: -9999,
    tx: -9999,
    ty: -9999,
    strength: 0,
    targetStrength: 0,
  };

  const ripples = [];

  function readPalette() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    palette = isDark
      ? {
          ink: [122, 156, 206],
          accent: [240, 124, 54],
          baseAlpha: 0.25,
          accentAlpha: 0.52,
        }
      : {
          ink: [8, 22, 52],
          accent: [184, 68, 12],
          baseAlpha: 0.16,
          accentAlpha: 0.4,
        };
  }

  function rebuildGrid() {
    const rect = hero.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    width = nextW;
    height = nextH;
    dpr = nextDpr;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = width * 0.86;
    const cy = height * 0.24;
    const rx = Math.max(width * 0.58, 300);
    const ry = Math.max(height * 0.84, 240);

    const nextDots = [];
    let row = 0;
    for (let y = STEP * 0.5; y <= height + STEP * 0.5; y += STEP) {
      const offsetX = row % 2 === 1 ? STEP * 0.5 : 0;
      for (let x = offsetX; x <= width + STEP * 0.5; x += STEP) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d = Math.hypot(dx, dy);
        const baseMask = d >= 1 ? 0 : Math.pow(1 - d, 1.5);
        nextDots.push({ x, y, baseMask });
      }
      row++;
    }
    dots = nextDots;
  }

  function render(dt) {
    elapsed += dt;

    // Smoothly track cursor and fade interactive field on leave
    const follow = 1 - Math.exp(-12 * dt);
    if (pointer.targetStrength > 0) {
      if (pointer.x < -9000 || pointer.strength < 0.02) {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
      } else {
        pointer.x += (pointer.tx - pointer.x) * follow;
        pointer.y += (pointer.ty - pointer.y) * follow;
      }
    }
    const fadeRate = pointer.targetStrength > pointer.strength ? 10 : 4.5;
    pointer.strength += (pointer.targetStrength - pointer.strength) * (1 - Math.exp(-fadeRate * dt));

    // Advance click ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.age += dt;
      rp.radius = rp.age * 270;
      if (rp.age >= rp.duration) {
        ripples.splice(i, 1);
      }
    }

    ctx.clearRect(0, 0, width, height);

    const { ink, accent, baseAlpha, accentAlpha } = palette;
    const hasPointer = pointer.strength > 0.01;
    const hasRipples = ripples.length > 0;
    const pRadiusSq = POINTER_RADIUS * POINTER_RADIUS;

    for (let i = 0; i < dots.length; i++) {
      const dot = dots[i];
      let pointerProx = 0;
      let dx = 0;
      let dy = 0;
      let dist = 0;

      if (hasPointer) {
        dx = dot.x - pointer.x;
        dy = dot.y - pointer.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < pRadiusSq) {
          dist = Math.sqrt(distSq);
          const norm = 1 - dist / POINTER_RADIUS;
          pointerProx = norm * norm * pointer.strength;
        }
      }

      let rippleBoost = 0;
      if (hasRipples) {
        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const rDist = Math.hypot(dot.x - rp.x, dot.y - rp.y);
          const band = Math.abs(rDist - rp.radius);
          if (band < 46) {
            const ring = 1 - band / 46;
            const decay = 1 - rp.age / rp.duration;
            rippleBoost = Math.max(rippleBoost, ring * ring * decay);
          }
        }
      }

      const influence = Math.min(1, dot.baseMask + pointerProx * 0.85 + rippleBoost * 0.9);
      if (influence < 0.025) continue;

      const wave =
        Math.sin(dot.x * 0.017 + dot.y * 0.013 - elapsed * 1.55) * 0.65 +
        Math.cos(dot.x * 0.01 - dot.y * 0.015 - elapsed * 0.95) * 0.35;
      const waveNorm = wave * 0.5 + 0.5;

      const radius =
        (0.65 + waveNorm * 1.15) * (0.45 + 0.55 * influence) +
        pointerProx * 1.2 +
        rippleBoost * 1.35;

      let drawX = dot.x;
      let drawY = dot.y;
      if (pointerProx > 0.01 && dist > 0.1) {
        const push = pointerProx * 4.5;
        drawX += (dx / dist) * push;
        drawY += (dy / dist) * push;
      }

      const accentMix = Math.min(1, waveNorm * 0.42 + pointerProx * 0.78 + rippleBoost * 0.85);
      const rCol = Math.round(ink[0] + (accent[0] - ink[0]) * accentMix);
      const gCol = Math.round(ink[1] + (accent[1] - ink[1]) * accentMix);
      const bCol = Math.round(ink[2] + (accent[2] - ink[2]) * accentMix);
      const alpha =
        (baseAlpha + (accentAlpha - baseAlpha) * accentMix) *
        Math.min(1, influence * (0.68 + 0.32 * waveNorm) + pointerProx * 0.35 + rippleBoost * 0.35);

      ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(drawX, drawY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(ts) {
    if (!running || !inView || document.hidden || prefersReducedMotion()) {
      rafId = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    render(dt);
    rafId = requestAnimationFrame(tick);
  }

  function resumeLoop() {
    if (!running || !inView || document.hidden || prefersReducedMotion() || rafId) return;
    lastTs = 0;
    rafId = requestAnimationFrame(tick);
  }

  function pauseLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  const onPointerMove = (e) => {
    if (!running || prefersReducedMotion()) return;
    const rect = hero.getBoundingClientRect();
    pointer.tx = e.clientX - rect.left;
    pointer.ty = e.clientY - rect.top;
    pointer.targetStrength = 1;
  };

  const onPointerLeave = () => {
    pointer.targetStrength = 0;
  };

  const onPointerDown = (e) => {
    if (!running || prefersReducedMotion()) return;
    const rect = hero.getBoundingClientRect();
    ripples.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      radius: 0,
      age: 0,
      duration: 1.15,
    });
    if (ripples.length > MAX_RIPPLES) {
      ripples.shift();
    }
  };

  const onVisibilityChange = () => {
    if (document.hidden) pauseLoop();
    else resumeLoop();
  };

  const themeObserver = new MutationObserver(() => {
    readPalette();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  let resizeTimer = 0;
  const scheduleResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (running) rebuildGrid();
    }, 80);
  };

  const resizeObserver =
    typeof ResizeObserver === "function" ? new ResizeObserver(scheduleResize) : null;
  resizeObserver?.observe(hero);
  window.addEventListener("resize", scheduleResize, { passive: true });

  const intersectionObserver =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(
          (entries) => {
            inView = Boolean(entries[0]?.isIntersecting);
            if (inView) resumeLoop();
            else pauseLoop();
          },
          { threshold: 0.01 }
        )
      : null;
  intersectionObserver?.observe(hero);

  hero.addEventListener("pointermove", onPointerMove, { passive: true });
  hero.addEventListener("pointerleave", onPointerLeave);
  hero.addEventListener("pointercancel", onPointerLeave);
  hero.addEventListener("pointerdown", onPointerDown, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);

  readPalette();

  return {
    start() {
      if (prefersReducedMotion()) return;
      if (running) {
        resumeLoop();
        return;
      }
      running = true;
      rebuildGrid();
      hero.classList.add("has-live-halftone");
      resumeLoop();
    },
    stop() {
      running = false;
      pauseLoop();
      hero.classList.remove("has-live-halftone");
      ctx.clearRect(0, 0, width, height);
    },
  };
}

function startHeroHalftone() {
  if (prefersReducedMotion()) return;
  if (!heroHalftoneController) {
    heroHalftoneController = createHeroHalftone();
  }
  heroHalftoneController?.start();
}

/**
 * 4 & 6. Post-first-paint readiness flag + delegated 3D card tilt & halftone spotlight.
 */
export function initMotion() {
  if (motionInitialized) return;
  motionInitialized = true;

  // Enable theme icon transitions only after first paint
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.documentElement.classList.add("motion-ready");
    });
  });

  const mainContent = document.getElementById("main-content");
  if (!mainContent) return;

  let activeCard = null;
  let pending = null;
  let rafId = 0;

  const resetCard = (card) => {
    if (!card) return;
    card.classList.remove("is-tilting", "is-halftone-hover");
    card.style.removeProperty("--tilt-x");
    card.style.removeProperty("--tilt-y");
  };

  const clearCardEffects = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    pending = null;
    if (activeCard) {
      resetCard(activeCard);
      activeCard = null;
    }
  };

  const applyCardEffects = () => {
    rafId = 0;
    if (!pending) return;
    const { card, clientX, clientY } = pending;
    pending = null;

    if (!card.isConnected || prefersReducedMotion() || !fineHoverQuery.matches) {
      resetCard(card);
      if (activeCard === card) activeCard = null;
      return;
    }

    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const localX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const localY = Math.max(0, Math.min(rect.height, clientY - rect.top));

    card.style.setProperty("--mx", `${localX.toFixed(1)}px`);
    card.style.setProperty("--my", `${localY.toFixed(1)}px`);
    card.classList.add("is-halftone-hover");

    if (card.matches(".project-card[data-project-id]")) {
      const nx = Math.max(-1, Math.min(1, (localX / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, (localY / rect.height) * 2 - 1));

      const rx = (-ny * MAX_TILT_DEG).toFixed(2);
      const ry = (nx * MAX_TILT_DEG).toFixed(2);

      card.style.setProperty("--tilt-x", `${rx}deg`);
      card.style.setProperty("--tilt-y", `${ry}deg`);
      card.classList.add("is-tilting");
    }

    activeCard = card;
  };

  mainContent.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || prefersReducedMotion() || !fineHoverQuery.matches) {
      if (activeCard) clearCardEffects();
      return;
    }

    const card = e.target.closest(HALFTONE_CARD_SELECTOR);
    if (activeCard && activeCard !== card) {
      resetCard(activeCard);
      activeCard = null;
    }
    if (!card) return;

    pending = { card, clientX: e.clientX, clientY: e.clientY };
    if (!rafId) {
      rafId = requestAnimationFrame(applyCardEffects);
    }
  });

  mainContent.addEventListener("pointerout", (e) => {
    if (!activeCard) return;
    if (!e.relatedTarget || !activeCard.contains(e.relatedTarget)) {
      clearCardEffects();
    }
  });

  mainContent.addEventListener("pointerleave", clearCardEffects);
  mainContent.addEventListener("pointercancel", clearCardEffects);

  reducedMotionQuery.addEventListener("change", () => {
    if (prefersReducedMotion()) {
      clearCardEffects();
      if (activeIntroCleanup) activeIntroCleanup();
      heroHalftoneController?.stop();
    } else if (introPlayed) {
      startHeroHalftone();
    }
  });
}
