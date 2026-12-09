import {
  state,
  setState,
  syncBackgroundInert,
  handleDialogFocusTrap,
} from "./store.js";
import { esc } from "./render-default.js";

let lastFocusedEl = null;
let lastRenderedProjectId = null;
let openedViaInAppPush = false;
let pendingDirection = null;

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
      <div class="drawer-content" id="drawer-content"></div>
    </article>
  `;

  mount.appendChild(backdrop);

  const panel = backdrop.querySelector(".drawer-panel");

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeCaseStudy();
  });

  panel.addEventListener("keydown", (e) => {
    if (state.activeCaseStudyId && !state.paletteOpen) {
      handleDialogFocusTrap(panel, e);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.activeCaseStudyId && !state.paletteOpen) {
      e.preventDefault();
      closeCaseStudy();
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

export function closeCaseStudy() {
  if (!state.activeCaseStudyId) return;

  if (openedViaInAppPush && window.location.hash.startsWith("#case-study/")) {
    openedViaInAppPush = false;
    history.back();
    return;
  }

  if (window.location.hash.startsWith("#case-study/")) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  setState({ activeCaseStudyId: null });
  restoreFocus();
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
  const hasExtLinks = Boolean(project.links?.live || project.links?.repo);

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
      <button type="button" class="btn" id="drawer-close-btn" aria-label="Close case study">
        Close <kbd class="kbd">ESC</kbd>
      </button>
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
                  ${project.links?.live ? `<a href="${esc(project.links.live)}" target="_blank" rel="noopener noreferrer">Live &nearr;</a>` : ""}
                  ${project.links?.repo ? `<a href="${esc(project.links.repo)}" target="_blank" rel="noopener noreferrer">Repo &nearr;</a>` : ""}
                </div>`
              : ""
          }
        </div>
      </div>

      <!-- 01. Problem -->
      <section class="cs-section">
        <h3 class="cs-heading"><span class="mono">01</span> Problem</h3>
        <p class="cs-prose">${esc(cs.problem)}</p>
      </section>

      <!-- 02. Data Model / ERD -->
      <section class="cs-section">
        <h3 class="cs-heading"><span class="mono">02</span> Data Model / ERD</h3>
        <div class="erd-grid">
          ${cs.erd
            .map(
              (entity) => `
              <div class="erd-card">
                <div class="erd-table-name">${esc(entity.table)}</div>
                <ul class="erd-fields">
                  ${entity.fields
                    .map((f) => `<li class="erd-field">${formatFieldBadges(f)}</li>`)
                    .join("")}
                </ul>
              </div>
            `
            )
            .join("")}
        </div>
      </section>

      <!-- 03. Architecture -->
      <section class="cs-section">
        <h3 class="cs-heading"><span class="mono">03</span> Architecture Flow</h3>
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
      <section class="cs-section">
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
      <section class="cs-section">
        <h3 class="cs-heading"><span class="mono">05</span> Outcome</h3>
        <div class="cs-outcome-box">
          <p class="cs-prose" style="margin:0">${esc(cs.outcome)}</p>
        </div>
      </section>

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
  }

  content.querySelector("#drawer-close-btn")?.addEventListener("click", closeCaseStudy);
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
