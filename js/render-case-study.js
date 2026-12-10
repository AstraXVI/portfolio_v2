import {
  state,
  setState,
  syncBackgroundInert,
  handleDialogFocusTrap,
} from "./store.js";
import {
  esc,
  isValidExternalUrl,
  copyWithFeedback,
  prefillContactForProject,
} from "./render-default.js";

let lastFocusedEl = null;
let lastRenderedProjectId = null;
let openedViaInAppPush = false;
let pendingDirection = null;
let currentPrevId = null;
let currentNextId = null;

function bindMobileSwipeDismiss(panel) {
  let activePointerId = null;
  let startY = 0;
  let startTime = 0;
  let deltaY = 0;
  let dragging = false;

  const resetPanelTransform = () => {
    panel.style.transition = "";
    panel.style.transform = "";
  };

  panel.addEventListener("pointerdown", (e) => {
    if (window.innerWidth > 640) return;
    if (activePointerId !== null) return;
    if (panel.scrollTop > 2) return;
    if (e.target.closest("button, a, input, select, textarea")) return;
    activePointerId = e.pointerId;
    startY = e.clientY;
    startTime = Date.now();
    deltaY = 0;
    dragging = false;
  });

  panel.addEventListener("pointermove", (e) => {
    if (e.pointerId !== activePointerId) return;
    const rawDy = e.clientY - startY;

    if (!dragging) {
      if (rawDy < 8) return;
      if (panel.scrollTop > 2) {
        activePointerId = null;
        return;
      }
      dragging = true;
      panel.setPointerCapture?.(e.pointerId);
      panel.style.transition = "none";
    }

    deltaY = rawDy;
    const visualY =
      rawDy >= 0 ? rawDy : -Math.pow(Math.abs(rawDy), 0.72) * 0.45;
    panel.style.transform = `translateY(${visualY.toFixed(1)}px)`;
  });

  const finishDrag = (e) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    if (!dragging) return;
    dragging = false;

    const elapsed = Math.max(1, Date.now() - startTime);
    const velocity = deltaY / elapsed;

    if (deltaY >= 110 || velocity > 0.35) {
      resetPanelTransform();
      closeCaseStudy();
    } else {
      panel.style.transition = "transform 220ms var(--ease-drawer)";
      panel.style.transform = "translateY(0)";
      setTimeout(resetPanelTransform, 230);
    }
  };

  panel.addEventListener("pointerup", finishDrag);
  panel.addEventListener("pointercancel", finishDrag);
}

function ensureDrawerDom() {
  let backdrop = document.getElementById("case-drawer-backdrop");
  if (backdrop) return backdrop;

  const mount = document.getElementById("overlays-mount") || document.body;
  backdrop = document.createElement("div");
  backdrop.id = "case-drawer-backdrop";
  backdrop.className = "drawer-backdrop";
  backdrop.setAttribute("aria-hidden", "true");

  backdrop.innerHTML = `
    <article
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      tabindex="-1"
    >
      <div class="drawer-grab-bar" aria-hidden="true"><span class="drawer-grab-pill"></span></div>
      <div class="drawer-content" id="drawer-content"></div>
    </article>
  `;

  mount.appendChild(backdrop);

  const panel = backdrop.querySelector(".drawer-panel");

  let scrollRaf = false;
  panel.addEventListener(
    "scroll",
    () => {
      if (scrollRaf) return;
      scrollRaf = true;
      requestAnimationFrame(() => {
        scrollRaf = false;
        const bar = document.getElementById("drawer-scroll-progress");
        if (!bar) return;
        const max = Math.max(1, panel.scrollHeight - panel.clientHeight);
        const ratio = Math.min(1, Math.max(0, panel.scrollTop / max));
        bar.classList.toggle("is-active", panel.scrollTop > 8);
        bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      });
    },
    { passive: true }
  );

  bindMobileSwipeDismiss(panel);

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeCaseStudy();
  });

  panel.addEventListener("keydown", (e) => {
    if (state.activeCaseStudyId && !state.paletteOpen) {
      handleDialogFocusTrap(panel, e);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (!state.activeCaseStudyId || state.paletteOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeCaseStudy();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "ArrowLeft" && currentPrevId) {
      e.preventDefault();
      openCaseStudy(currentPrevId, "prev");
    } else if (e.key === "ArrowRight" && currentNextId) {
      e.preventDefault();
      openCaseStudy(currentNextId, "next");
    }
  });

  return backdrop;
}

function formatFieldBadges(fieldText) {
  return esc(fieldText).replace(
    /\((PK|FK|UNIQUE|ENUM|INT|BIGINT|JSONB)\)/g,
    '<span class="erd-badge">$1</span>'
  );
}

/**
 * Resolves a foreign-key column (e.g. "entry_id (FK)") to a matching table name in cs.erd.
 */
function resolveFkTarget(fieldText, tableNames) {
  if (!/\(FK\)/.test(fieldText)) return null;
  const col = fieldText.split(/\s+/)[0].toLowerCase();
  const stem = col.replace(/_id$/, "");
  if (!stem) return null;

  const variants = new Set([
    stem,
    `${stem}s`,
    stem.endsWith("y") ? `${stem.slice(0, -1)}ies` : `${stem}es`,
  ]);

  for (const tbl of tableNames) {
    const low = tbl.toLowerCase();
    if (variants.has(low)) return tbl;
  }
  for (const tbl of tableNames) {
    const low = tbl.toLowerCase();
    for (const v of variants) {
      if (low.endsWith(`_${v}`) || low.includes(v)) return tbl;
    }
  }
  return null;
}

function wrapSvgLines(text, maxChars) {
  const words = String(text || "").trim().split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + " " + w).length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= 2) return lines;
  return [lines[0], `${lines.slice(1).join(" ").slice(0, Math.max(8, maxChars - 1))}…`];
}

/**
 * Renders a crisp theme-aware inline SVG pipeline schematic from cs.architecture strings.
 */
function renderArchitectureSvg(steps = []) {
  if (!steps.length) return "";
  const W = 680;
  const padX = 16;
  const padY = 16;
  const rowH = 62;
  const rowGap = 22;
  const arrowGap = 32;
  const totalH = padY * 2 + steps.length * rowH + Math.max(0, steps.length - 1) * rowGap;

  let nodesSvg = "";

  steps.forEach((step, rowIdx) => {
    const segments = step
      .split(/\s*(?:→|->)\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!segments.length) return;

    const y = padY + rowIdx * (rowH + rowGap);
    const count = segments.length;
    const usableW = W - padX * 2 - arrowGap * (count - 1);
    const boxW = usableW / count;
    const maxChars = count >= 3 ? 20 : 30;

    // Vertical flow connector from previous row
    if (rowIdx > 0) {
      const midX = padX + boxW / 2;
      nodesSvg += `
        <line x1="${midX}" y1="${y - rowGap + 2}" x2="${midX}" y2="${y - 4}"
          stroke="var(--border-strong)" stroke-width="1.25" stroke-dasharray="3 3" marker-end="url(#arch-arrow-muted)" />
      `;
    }

    segments.forEach((seg, segIdx) => {
      const x = padX + segIdx * (boxW + arrowGap);
      const lines = wrapSvgLines(seg, maxChars);
      const isFirst = segIdx === 0;
      const stroke = isFirst ? "var(--border-strong)" : "var(--border)";

      nodesSvg += `
        <g>
          <rect x="${x.toFixed(1)}" y="${y}" width="${boxW.toFixed(1)}" height="${rowH}" rx="4"
            fill="var(--surface)" stroke="${stroke}" stroke-width="1" />
          ${
            isFirst
              ? `<rect x="${(x + 8).toFixed(1)}" y="${y + 8}" width="22" height="14" rx="2" fill="var(--accent-subtle)" />
                 <text x="${(x + 19).toFixed(1)}" y="${y + 18}" text-anchor="middle" fill="var(--accent)" font-family="var(--font-mono)" font-size="9" font-weight="600">0${rowIdx + 1}</text>`
              : ""
          }
          ${lines
            .map((line, li) => {
              const textX = isFirst ? x + 38 : x + 12;
              const baseY = lines.length === 1 ? y + 35 : y + 27 + li * 15;
              return `<text x="${textX.toFixed(1)}" y="${baseY}" fill="var(--text)" font-family="var(--font-mono)" font-size="11" font-weight="${li === 0 ? "500" : "400"}">${esc(line)}</text>`;
            })
            .join("")}
        </g>
      `;

      if (segIdx < count - 1) {
        const ax1 = x + boxW + 4;
        const ax2 = x + boxW + arrowGap - 5;
        const ay = y + rowH / 2;
        nodesSvg += `
          <line x1="${ax1.toFixed(1)}" y1="${ay}" x2="${ax2.toFixed(1)}" y2="${ay}"
            stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arch-arrow-accent)" />
        `;
      }
    });
  });

  return `
    <div class="arch-diagram-wrap" aria-hidden="true">
      <svg class="arch-svg" viewBox="0 0 ${W} ${totalH}" role="presentation">
        <defs>
          <marker id="arch-arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--accent)" />
          </marker>
          <marker id="arch-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--border-strong)" />
          </marker>
        </defs>
        ${nodesSvg}
      </svg>
    </div>
  `;
}

export function openCaseStudy(projectId, direction = null) {
  if (!state.data) return;
  const exists = state.data.projects.some((p) => p.id === projectId);
  if (!exists) return;

  pendingDirection = direction;
  const wasClosed = !state.activeCaseStudyId;
  if (wasClosed) {
    lastFocusedEl = document.activeElement;
  }

  const targetHash = `#case-study/${projectId}`;
  if (window.location.hash !== targetHash) {
    if (wasClosed) {
      history.pushState({ caseStudy: projectId }, "", targetHash);
      openedViaInAppPush = true;
    } else {
      history.replaceState({ caseStudy: projectId }, "", targetHash);
    }
  }

  setState({ activeCaseStudyId: projectId });
}

export function closeCaseStudy({ skipHistoryBack = false, skipRestoreFocus = false } = {}) {
  if (!state.activeCaseStudyId) return;

  if (!skipHistoryBack && openedViaInAppPush && window.location.hash.startsWith("#case-study/")) {
    openedViaInAppPush = false;
    history.back();
    return;
  }

  openedViaInAppPush = false;
  if (window.location.hash.startsWith("#case-study/")) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  setState({ activeCaseStudyId: null });
  if (!skipRestoreFocus) restoreFocus();
}

function restoreFocus() {
  if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
    lastFocusedEl.focus();
  }
}

export function renderCaseStudyDrawer(data) {
  const backdrop = ensureDrawerDom();
  const content = backdrop.querySelector("#drawer-content");
  const panel = backdrop.querySelector(".drawer-panel");
  const projectId = state.activeCaseStudyId;

  if (!projectId || !data) {
    backdrop.classList.remove("is-open");
    backdrop.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    lastRenderedProjectId = null;
    currentPrevId = null;
    currentNextId = null;
    syncBackgroundInert();
    return;
  }

  // Respect active audience ordering in prev/next pager
  const order = data.audiences?.[state.audience]?.projectOrder;
  const orderedProjects = order
    ? order.map((id) => data.projects.find((p) => p.id === id)).filter(Boolean)
    : data.projects;

  const idx = orderedProjects.findIndex((p) => p.id === projectId);
  const project = orderedProjects[idx] || data.projects.find((p) => p.id === projectId);
  if (!project || !project.caseStudy) return;

  const cs = project.caseStudy;
  const safeIdx = idx >= 0 ? idx : 0;
  const prevProject = orderedProjects[(safeIdx - 1 + orderedProjects.length) % orderedProjects.length];
  const nextProject = orderedProjects[(safeIdx + 1) % orderedProjects.length];
  currentPrevId = prevProject?.id || null;
  currentNextId = nextProject?.id || null;

  const liveUrl = isValidExternalUrl(project.links?.live) ? project.links.live : null;
  const repoUrl = isValidExternalUrl(project.links?.repo) ? project.links.repo : null;
  const hasExtLinks = Boolean(liveUrl || repoUrl);

  const tableNames = cs.erd.map((e) => e.table);
  let hasResolvedFk = false;
  const erdCardsHtml = cs.erd
    .map((entity) => {
      const fieldsHtml = entity.fields
        .map((f) => {
          const fkTarget = resolveFkTarget(f, tableNames);
          if (fkTarget && fkTarget !== entity.table) {
            hasResolvedFk = true;
            return `
              <li class="erd-field is-fk-link" data-fk-target="${esc(fkTarget)}" tabindex="0" title="References ${esc(fkTarget)}">
                <span>${formatFieldBadges(f)}</span>
                <span class="erd-fk-ref">&rarr; ${esc(fkTarget)}</span>
              </li>
            `;
          }
          return `<li class="erd-field">${formatFieldBadges(f)}</li>`;
        })
        .join("");

      return `
        <div class="erd-card" data-erd-table="${esc(entity.table)}">
          <div class="erd-table-name">${esc(entity.table)}</div>
          <ul class="erd-fields">${fieldsHtml}</ul>
        </div>
      `;
    })
    .join("");

  const dirClass =
    pendingDirection === "next"
      ? " is-dir-next"
      : pendingDirection === "prev"
      ? " is-dir-prev"
      : "";
  pendingDirection = null;

  content.innerHTML = `
    <header class="drawer-head">
      <div class="drawer-head-meta">
        <span class="mono">${esc(project.code)} · ${esc(project.year)}</span>
        <span class="sys-status-badge ${project.status === "Production" ? "is-prod" : ""}">
          ${esc(project.status)}
        </span>
      </div>
      <div class="drawer-head-actions">
        <button
          type="button"
          class="btn btn-ghost drawer-copy-btn"
          id="drawer-copy-link"
          data-copy-default="Copy link"
          aria-label="Copy shareable link to ${esc(project.name)} teardown"
        ><span class="copy-btn-label">Copy link</span></button>
        <button type="button" class="btn" id="drawer-close-btn" aria-label="Close case study">
          Close <kbd class="kbd kbd-pointer-only">ESC</kbd>
        </button>
      </div>
      <div class="drawer-scroll-progress" id="drawer-scroll-progress" aria-hidden="true"></div>
    </header>

    <div class="drawer-body${dirClass}">
      <div class="drawer-hero">
        <h2 class="drawer-title" id="drawer-title">${esc(project.name)}</h2>
        <p class="drawer-role">${esc(project.role)}</p>
        <p class="drawer-summary">${esc(project.audienceOutcomes?.[state.audience] || project.outcome)}</p>
        <div class="drawer-hero-bar">
          <ul class="tag-list" style="margin:0">
            ${project.stack.map((t) => `<li class="tag">${esc(t)}</li>`).join("")}
          </ul>
          ${
            hasExtLinks
              ? `<div class="project-ext-links">
                  ${liveUrl ? `<a href="${esc(liveUrl)}" target="_blank" rel="noopener noreferrer">Live &nearr;</a>` : ""}
                  ${repoUrl ? `<a href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">Repo &nearr;</a>` : ""}
                </div>`
              : ""
          }
        </div>
        <nav class="drawer-toc" aria-label="Case study sections">
          <button type="button" class="drawer-toc-btn" data-cs-scroll="cs-sec-problem">01 Problem</button>
          <button type="button" class="drawer-toc-btn" data-cs-scroll="cs-sec-erd">02 ERD</button>
          <button type="button" class="drawer-toc-btn" data-cs-scroll="cs-sec-arch">03 Arch</button>
          <button type="button" class="drawer-toc-btn" data-cs-scroll="cs-sec-adr">04 ADRs</button>
          <button type="button" class="drawer-toc-btn" data-cs-scroll="cs-sec-outcome">05 Outcome</button>
        </nav>
      </div>

      <!-- 01. Problem -->
      <section class="cs-section" id="cs-sec-problem">
        <h3 class="cs-heading"><span class="mono">01</span> Problem</h3>
        <p class="cs-prose">${esc(cs.problem)}</p>
      </section>

      <!-- 02. Data Model / ERD -->
      <section class="cs-section" id="cs-sec-erd">
        <div class="cs-heading-row">
          <h3 class="cs-heading"><span class="mono">02</span> Data Model / ERD</h3>
          ${hasResolvedFk ? `<span class="cs-micro-hint">Hover or focus an FK to trace its target table</span>` : ""}
        </div>
        <div class="erd-grid">${erdCardsHtml}</div>
      </section>

      <!-- 03. Architecture -->
      <section class="cs-section" id="cs-sec-arch">
        <h3 class="cs-heading"><span class="mono">03</span> Architecture Flow</h3>
        ${renderArchitectureSvg(cs.architecture)}
        <ol class="arch-list">
          ${cs.architecture
            .map(
              (step, i) => `
              <li class="arch-step">
                <span class="arch-num">0${i + 1}</span>
                <span class="arch-text">${esc(step)}</span>
              </li>
            `
            )
            .join("")}
        </ol>
      </section>

      <!-- 04. Key Decisions & Trade-offs -->
      <section class="cs-section" id="cs-sec-adr">
        <h3 class="cs-heading"><span class="mono">04</span> Key Decisions &amp; Trade-offs</h3>
        <div class="adr-list">
          ${cs.decisions
            .map(
              (item) => `
              <div class="adr-row">
                <div>
                  <div class="adr-label">Decision</div>
                  <p class="adr-text"><strong>${esc(item.decision)}</strong></p>
                </div>
                <div>
                  <div class="adr-label">Trade-off</div>
                  <p class="adr-text">${esc(item.tradeoff)}</p>
                </div>
              </div>
            `
            )
            .join("")}
        </div>
      </section>

      <!-- 05. Outcome -->
      <section class="cs-section" id="cs-sec-outcome">
        <h3 class="cs-heading"><span class="mono">05</span> Outcome</h3>
        <div class="cs-outcome-box">
          <p class="cs-prose" style="margin:0">${esc(cs.outcome)}</p>
        </div>
      </section>

      <div class="cs-inquire-bar">
        <span class="cs-inquire-text">Hiring for a similar system or want to walk through this architecture?</span>
        <button type="button" class="btn btn-primary" id="drawer-inquire-btn">
          Inquire about ${esc(project.name)}
        </button>
      </div>

      <nav class="drawer-pager" aria-label="Other case studies">
        <button type="button" class="btn" data-cs-jump="${esc(prevProject.id)}" data-cs-dir="prev">
          &larr; ${esc(prevProject.name)}
        </button>
        <span class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">
          ${safeIdx + 1} / ${orderedProjects.length}
        </span>
        <button type="button" class="btn" data-cs-jump="${esc(nextProject.id)}" data-cs-dir="next">
          ${esc(nextProject.name)} &rarr;
        </button>
      </nav>
    </div>
  `;

  const isProjectSwitch = lastRenderedProjectId !== projectId;
  lastRenderedProjectId = projectId;

  backdrop.classList.add("is-open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  syncBackgroundInert();

  if (isProjectSwitch) {
    panel.scrollTop = 0;
    const bar = content.querySelector("#drawer-scroll-progress");
    if (bar) {
      bar.classList.remove("is-active");
      bar.style.transform = "scaleX(0)";
    }
  }

  content.querySelector("#drawer-close-btn")?.addEventListener("click", () => closeCaseStudy());

  content.querySelector("#drawer-copy-link")?.addEventListener("click", (e) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}${window.location.search}#case-study/${project.id}`;
    copyWithFeedback(e.currentTarget, shareUrl, `Copied link to ${project.name}`);
  });

  content.querySelector("#drawer-inquire-btn")?.addEventListener("click", () => {
    closeCaseStudy({ skipHistoryBack: true, skipRestoreFocus: true });
    if (state.mode !== "default") {
      setState({ mode: "default" });
    }
    requestAnimationFrame(() => prefillContactForProject(project));
  });

  content.querySelectorAll("[data-cs-scroll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-cs-scroll");
      const targetEl = content.querySelector(`#${targetId}`);
      if (!targetEl) return;
      const headH = content.querySelector(".drawer-head")?.offsetHeight || 56;
      const top = targetEl.offsetTop - headH - 16;
      panel.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    });
  });

  // Interactive ERD FK -> target table highlighting
  const highlightFk = (fieldEl, active) => {
    const target = fieldEl.getAttribute("data-fk-target");
    content.querySelectorAll(".erd-card.is-fk-target").forEach((c) => c.classList.remove("is-fk-target"));
    content.querySelectorAll(".erd-field.is-fk-source").forEach((f) => f.classList.remove("is-fk-source"));
    if (active && target) {
      fieldEl.classList.add("is-fk-source");
      content.querySelector(`.erd-card[data-erd-table="${target}"]`)?.classList.add("is-fk-target");
    }
  };

  content.querySelectorAll("[data-fk-target]").forEach((fieldEl) => {
    fieldEl.addEventListener("mouseenter", () => highlightFk(fieldEl, true));
    fieldEl.addEventListener("mouseleave", () => highlightFk(fieldEl, false));
    fieldEl.addEventListener("focus", () => highlightFk(fieldEl, true));
    fieldEl.addEventListener("blur", () => highlightFk(fieldEl, false));
    fieldEl.addEventListener("click", () => {
      const wasActive = fieldEl.classList.contains("is-fk-source");
      highlightFk(fieldEl, !wasActive);
    });
  });

  content.querySelectorAll("[data-cs-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openCaseStudy(btn.getAttribute("data-cs-jump"), btn.getAttribute("data-cs-dir"));
    });
  });

  if (isProjectSwitch) {
    requestAnimationFrame(() => panel.focus());
  }
}

/**
 * Delegated click listener for any [data-open-case-study] link + hash sync.
 */
export function bindCaseStudyTriggers() {
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-open-case-study]");
    if (!trigger) return;
    e.preventDefault();
    const id = trigger.getAttribute("data-open-case-study");
    if (id) openCaseStudy(id);
  });

  const syncFromHash = () => {
    const match = window.location.hash.match(/^#case-study\/([a-zA-Z0-9_-]+)$/);
    if (match && state.data) {
      const id = match[1];
      if (state.data.projects.some((p) => p.id === id)) {
        setState({ activeCaseStudyId: id });
        return;
      }
    }
    if (state.activeCaseStudyId) {
      openedViaInAppPush = false;
      setState({ activeCaseStudyId: null });
      restoreFocus();
    }
  };

  window.addEventListener("hashchange", syncFromHash);
  window.addEventListener("popstate", syncFromHash);
  return syncFromHash;
}
