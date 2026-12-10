import { state, setState, shortcutLabel } from "./store.js";
import { esc, isValidExternalUrl, copyWithFeedback } from "./render-default.js";
import { openPalette, showToast } from "./render-palette.js";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", short: "Home" },
  { id: "projects", label: "Projects", short: "Projects" },
  { id: "stack", label: "Stack Schema", short: "Stack" },
  { id: "changelog", label: "History", short: "History" },
  { id: "contact", label: "Contact", short: "Contact" },
];

let activeTab = "overview";
let searchQuery = "";
let activeStatus = "ALL";
let selectedProjectId = null;
let shellMounted = false;

function getFilteredProjects(data) {
  const q = searchQuery.trim().toLowerCase();
  return data.projects.filter((p) => {
    const matchesStatus = activeStatus === "ALL" || p.status === activeStatus;
    const matchesQuery =
      !q ||
      `${p.name} ${p.role} ${p.outcome} ${p.stack.join(" ")} ${p.status}`
        .toLowerCase()
        .includes(q);
    return matchesStatus && matchesQuery;
  });
}

function getStatusFilters(data) {
  const set = new Set();
  data.projects.forEach((p) => {
    if (p.status) set.add(p.status);
  });
  return ["ALL", ...Array.from(set)];
}

function shortUrlLabel(url) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`;
  } catch (_) {
    return url;
  }
}

function renderOverviewTab(data) {
  const { profile, projects, stackSchema, experience } = data;
  const audienceCfg = data.audiences?.[state.audience];

  return `
    <div class="sys-stats" aria-label="Portfolio inventory summary">
      <div class="sys-stat-card">
        <span class="sys-stat-label">Availability</span>
        <span class="sys-stat-value is-open">${esc(profile.availability.status)}</span>
        <span class="sys-stat-sub">${esc(profile.location)}</span>
      </div>
      <div class="sys-stat-card">
        <span class="sys-stat-label">Indexed Projects</span>
        <span class="sys-stat-value">${projects.length}</span>
        <span class="sys-stat-sub">With system teardowns</span>
      </div>
      <div class="sys-stat-card">
        <span class="sys-stat-label">Stack Layers</span>
        <span class="sys-stat-value">${stackSchema.nodes.length}</span>
        <span class="sys-stat-sub">${stackSchema.edges.length} mapped relations</span>
      </div>
      <div class="sys-stat-card">
        <span class="sys-stat-label">Career Releases</span>
        <span class="sys-stat-value">${experience.length}</span>
        <span class="sys-stat-sub">Latest: ${esc(experience[0]?.version || "—")}</span>
      </div>
    </div>

    <div class="sys-panel">
      <div class="sys-panel-head">
        <h2 class="sys-panel-title">Active Profile Summary (${esc(audienceCfg?.label || "Default")})</h2>
        <button type="button" class="btn" data-sys-goto="projects">Inspect Projects &rarr;</button>
      </div>
      <div class="sys-detail-body">
        <p style="margin:0;font-family:var(--font-display);font-size:1.375rem;line-height:1.25">
          ${esc(audienceCfg?.valueStatement || profile.valueStatement)}
        </p>
        ${audienceCfg?.heroNote ? `<p style="margin:0;color:var(--text-muted);font-size:var(--text-sm)">${esc(audienceCfg.heroNote)}</p>` : ""}
      </div>
    </div>

    <div class="sys-panel">
      <div class="sys-panel-head">
        <h2 class="sys-panel-title">Latest Experience Entry</h2>
        <button type="button" class="btn" data-sys-goto="changelog">Full History</button>
      </div>
      <div class="sys-detail-body">
        ${
          experience[0]
            ? `
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:baseline">
              <span class="version-id">${esc(experience[0].version)}</span>
              <span class="version-badge is-current">${esc(experience[0].tag)}</span>
              <strong>${esc(experience[0].role)}</strong>
              <span style="color:var(--text-muted);font-size:var(--text-sm)">@ ${esc(experience[0].company)}</span>
            </div>
            <ul class="changelog-items" style="margin-top:8px">
              ${experience[0].changes
                .map(
                  (c) => `
                  <li class="changelog-item">
                    <span class="change-type" data-type="${esc(c.type)}">${esc(c.type)}</span>
                    <span>${esc(c.text)}</span>
                  </li>
                `
                )
                .join("")}
            </ul>
          `
            : ""
        }
      </div>
    </div>
  `;
}

function renderProjectRowsHtml(rows) {
  if (!rows.length) {
    return `
      <tr>
        <td colspan="5" style="text-align:center;color:var(--text-muted);padding:2rem">
          <div style="display:flex;flex-direction:column;align-items:center;gap:12px">
            <span>No projects match the current filter.</span>
            <button type="button" class="btn" id="sys-reset-filters">Reset filters</button>
          </div>
        </td>
      </tr>
    `;
  }

  return rows
    .map(
      (p) => `
      <tr
        class="${p.id === selectedProjectId ? "is-selected" : ""}"
        data-sys-row="${esc(p.id)}"
        aria-selected="${p.id === selectedProjectId ? "true" : "false"}"
        tabindex="0"
      >
        <td class="mono" style="color:var(--text-muted);font-size:var(--text-xs)">${esc(p.code)}</td>
        <td>
          <strong>${esc(p.name)}</strong>
          <div style="font-size:var(--text-xs);color:var(--text-muted)">${esc(p.role)}</div>
        </td>
        <td>
          <span class="sys-status-badge ${p.status === "Production" ? "is-prod" : ""}">
            ${esc(p.status)}
          </span>
        </td>
        <td class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">
          ${esc(p.stack.join(", "))}
        </td>
        <td class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">${esc(p.year)}</td>
      </tr>
    `
    )
    .join("");
}

function renderInspectorHtml(selected) {
  if (!selected) return "";
  return `
    <aside class="sys-panel sys-detail" id="sys-project-inspector" aria-label="Project detail inspector">
      <div class="sys-panel-head">
        <h3 class="sys-panel-title">Inspector · ${esc(selected.code)}</h3>
        <span class="sys-status-badge ${selected.status === "Production" ? "is-prod" : ""}">
          ${esc(selected.status)}
        </span>
      </div>
      <div class="sys-detail-body">
        <div>
          <div class="sys-detail-section-label">System</div>
          <strong style="font-size:var(--text-h3)">${esc(selected.name)}</strong>
          <div style="font-size:var(--text-xs);color:var(--text-muted)">${esc(selected.role)} · ${esc(selected.year)}</div>
        </div>

        <div>
          <div class="sys-detail-section-label">Outcome (${esc(state.audience)})</div>
          <p style="margin:0;font-size:var(--text-sm)">
            ${esc(selected.audienceOutcomes?.[state.audience] || selected.outcome)}
          </p>
        </div>

        <div>
          <div class="sys-detail-section-label">Stack</div>
          <ul class="tag-list" style="margin-top:4px">
            ${selected.stack.map((t) => `<li class="tag">${esc(t)}</li>`).join("")}
          </ul>
        </div>

        ${
          selected.caseStudy
            ? `
            <div>
              <div class="sys-detail-section-label">Data Entities (${selected.caseStudy.erd.length})</div>
              <div class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">
                ${selected.caseStudy.erd.map((t) => esc(t.table)).join(" · ")}
              </div>
            </div>
          `
            : ""
        }

        <div class="sys-detail-actions">
          <a
            class="btn btn-primary"
            href="#case-study/${esc(selected.id)}"
            data-open-case-study="${esc(selected.id)}"
          >Open Case Study</a>
          ${isValidExternalUrl(selected.links?.live) ? `<a class="btn" href="${esc(selected.links.live)}" target="_blank" rel="noopener noreferrer">Live &nearr;</a>` : ""}
          ${isValidExternalUrl(selected.links?.repo) ? `<a class="btn" href="${esc(selected.links.repo)}" target="_blank" rel="noopener noreferrer">Repo &nearr;</a>` : ""}
        </div>
      </div>
    </aside>
  `;
}

function renderProjectsTab(data) {
  const statuses = getStatusFilters(data);
  const rows = getFilteredProjects(data);

  if (!selectedProjectId || !rows.some((p) => p.id === selectedProjectId)) {
    selectedProjectId = rows[0]?.id || null;
  }

  const selected = data.projects.find((p) => p.id === selectedProjectId);

  return `
    <div class="sys-split ${selected ? "" : "is-single"}" id="sys-projects-split">
      <div class="sys-panel">
        <div class="sys-panel-head">
          <h2 class="sys-panel-title" id="sys-proj-count">Projects Table (${rows.length} / ${data.projects.length})</h2>
          <span class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">Select row to inspect</span>
        </div>

        <div class="sys-filters">
          <label class="sr-only" for="sys-proj-search">Filter projects</label>
          <input
            type="search"
            id="sys-proj-search"
            class="sys-search"
            placeholder="Filter by name, role, or stack..."
            enterkeyhint="search"
            value="${esc(searchQuery)}"
          >
          <div class="sys-filter-chips" role="group" aria-label="Filter by status">
            ${statuses
              .map(
                (st) => `
                <button
                  type="button"
                  class="sys-chip"
                  data-sys-status="${esc(st)}"
                  aria-pressed="${activeStatus === st ? "true" : "false"}"
                >${esc(st === "ALL" ? "All" : st)}</button>
              `
              )
              .join("")}
          </div>
        </div>

        <div class="sys-table-wrap">
          <table class="sys-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>System</th>
                <th>Status</th>
                <th>Stack</th>
                <th>Year</th>
              </tr>
            </thead>
            <tbody id="sys-proj-tbody">
              ${renderProjectRowsHtml(rows)}
            </tbody>
          </table>
        </div>
      </div>

      <div id="sys-inspector-slot">${renderInspectorHtml(selected)}</div>
    </div>
  `;
}

function renderStackTab(data) {
  const { stackSchema } = data;
  return `
    <div class="sys-panel">
      <div class="sys-panel-head">
        <h2 class="sys-panel-title">Architecture Layers (${stackSchema.nodes.length})</h2>
        <span class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">${stackSchema.edges.length} directed relations</span>
      </div>
      <div class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th>Layer</th>
              <th>Domain</th>
              <th>Technologies</th>
              <th>Connects To</th>
            </tr>
          </thead>
          <tbody>
            ${stackSchema.nodes
              .map(
                (n) => `
                <tr>
                  <td class="mono" style="font-size:var(--text-xs);color:var(--accent)">${esc(n.layer)}</td>
                  <td><strong>${esc(n.title)}</strong></td>
                  <td class="mono" style="font-size:var(--text-xs)">
                    ${n.items.map((i) => `${esc(i.name)} (${esc(i.role)})`).join("<br>")}
                  </td>
                  <td class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">
                    ${n.connectsTo.map((c) => esc(c.toUpperCase())).join(", ")}
                  </td>
                </tr>
              `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderChangelogTab(data) {
  return `
    <div class="sys-panel">
      <div class="sys-panel-head">
        <h2 class="sys-panel-title">Experience Releases (${data.experience.length})</h2>
      </div>
      <div class="sys-detail-body">
        ${data.experience
          .map(
            (e) => `
            <div style="padding-bottom:var(--space-4);border-bottom:1px solid var(--border)">
              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:baseline">
                <span class="version-id">${esc(e.version)}</span>
                <span class="version-badge ${e.tag === "CURRENT" ? "is-current" : ""}">${esc(e.tag)}</span>
                <strong>${esc(e.role)}</strong>
                <span style="color:var(--text-muted);font-size:var(--text-sm)">${esc(e.company)} · ${esc(e.period)}</span>
              </div>
              <ul class="changelog-items" style="margin-top:10px">
                ${e.changes
                  .map(
                    (c) => `
                    <li class="changelog-item">
                      <span class="change-type" data-type="${esc(c.type)}">${esc(c.type)}</span>
                      <span>${esc(c.text)}</span>
                    </li>
                  `
                  )
                  .join("")}
              </ul>
            </div>
          `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderContactTab(data) {
  const { profile } = data;
  return `
    <div class="sys-panel">
      <div class="sys-panel-head">
        <h2 class="sys-panel-title">Contact &amp; Direct Channels</h2>
      </div>
      <div class="sys-detail-body">
        <p style="margin:0;font-size:var(--text-sm);color:var(--text-muted)">
          ${esc(profile.availability.detail)}. Use the request ticket in the default view or reach out directly below.
        </p>
        <ul class="channel-list">
          <li class="channel-item is-stacked">
            <div class="channel-item-top">
              <span class="channel-label">Email</span>
              <button
                type="button"
                class="btn copy-inline-btn"
                id="sys-copy-email"
                data-copy-default="Copy"
                aria-label="Copy email address"
              ><span class="copy-btn-label">Copy</span></button>
            </div>
            <a class="channel-link" href="mailto:${esc(profile.contact.email)}">${esc(profile.contact.email)}</a>
          </li>
          <li class="channel-item">
            <span class="channel-label">GitHub</span>
            <a class="channel-link" href="${esc(profile.contact.github)}" target="_blank" rel="noopener noreferrer">${esc(shortUrlLabel(profile.contact.github))} &nearr;</a>
          </li>
          <li class="channel-item">
            <span class="channel-label">LinkedIn</span>
            <a class="channel-link" href="${esc(profile.contact.linkedin)}" target="_blank" rel="noopener noreferrer">${esc(shortUrlLabel(profile.contact.linkedin))} &nearr;</a>
          </li>
          <li class="channel-item">
            <span class="channel-label">Resume</span>
            <a class="channel-link" href="${esc(profile.resumeUrl)}" download="${esc(profile.resumeFilename)}">Download PDF</a>
          </li>
        </ul>
        <div class="sys-detail-actions">
          <button type="button" class="btn btn-primary" id="sys-open-ticket">Open Request Form</button>
        </div>
      </div>
    </div>
  `;
}

/**
 * Patches ONLY the Projects table rows & inspector (no full-shell re-render, preserves input focus!).
 */
function patchProjectsSubtree(data, scrollInspectorOnMobile = false) {
  const tbody = document.getElementById("sys-proj-tbody");
  const inspectorSlot = document.getElementById("sys-inspector-slot");
  const countEl = document.getElementById("sys-proj-count");
  const splitEl = document.getElementById("sys-projects-split");
  if (!tbody || !inspectorSlot) return;

  const rows = getFilteredProjects(data);
  if (!selectedProjectId || !rows.some((p) => p.id === selectedProjectId)) {
    selectedProjectId = rows[0]?.id || null;
  }
  const selected = data.projects.find((p) => p.id === selectedProjectId);

  if (countEl) countEl.textContent = `Projects Table (${rows.length} / ${data.projects.length})`;
  if (splitEl) splitEl.classList.toggle("is-single", !selected);

  tbody.innerHTML = renderProjectRowsHtml(rows);
  inspectorSlot.innerHTML = renderInspectorHtml(selected);

  bindProjectRowHandlers(data);

  if (scrollInspectorOnMobile && window.innerWidth <= 1080) {
    inspectorSlot.querySelector("#sys-project-inspector")?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }
}

function bindProjectRowHandlers(data) {
  const tbody = document.getElementById("sys-proj-tbody");
  if (!tbody) return;

  tbody.querySelector("#sys-reset-filters")?.addEventListener("click", () => {
    searchQuery = "";
    activeStatus = "ALL";
    const searchInput = document.getElementById("sys-proj-search");
    if (searchInput) searchInput.value = "";
    document.querySelectorAll("[data-sys-status]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-sys-status") === "ALL" ? "true" : "false");
    });
    patchProjectsSubtree(data, false);
  });

  tbody.querySelectorAll("[data-sys-row]").forEach((row) => {
    const selectRow = (fromTap) => {
      selectedProjectId = row.getAttribute("data-sys-row");
      const shouldRestoreFocus = document.activeElement === row;
      patchProjectsSubtree(data, fromTap);
      if (shouldRestoreFocus) {
        document.querySelector(`[data-sys-row="${selectedProjectId}"]`)?.focus();
      }
    };
    row.addEventListener("click", () => selectRow(true));
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectRow(false);
      }
    });
  });
}

function renderActiveTabBody(data) {
  const bodyMount = document.getElementById("sys-body-mount");
  const crumbEl = document.getElementById("sys-crumb-label");
  if (!bodyMount) return;

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  if (crumbEl) crumbEl.textContent = currentNav.label.toUpperCase();

  document.querySelectorAll("[data-sys-nav]").forEach((btn) => {
    const isCurrent = btn.getAttribute("data-sys-nav") === activeTab;
    btn.setAttribute("aria-current", isCurrent ? "page" : "false");
  });

  if (activeTab === "overview") bodyMount.innerHTML = renderOverviewTab(data);
  else if (activeTab === "projects") bodyMount.innerHTML = renderProjectsTab(data);
  else if (activeTab === "stack") bodyMount.innerHTML = renderStackTab(data);
  else if (activeTab === "changelog") bodyMount.innerHTML = renderChangelogTab(data);
  else bodyMount.innerHTML = renderContactTab(data);

  bodyMount.querySelectorAll("[data-sys-goto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.getAttribute("data-sys-goto");
      renderActiveTabBody(data);
    });
  });

  bodyMount.querySelector("#sys-open-ticket")?.addEventListener("click", () => {
    setState({ mode: "default" });
    requestAnimationFrame(() => {
      document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
    });
  });

  bodyMount.querySelector("#sys-copy-email")?.addEventListener("click", (e) => {
    copyWithFeedback(
      e.currentTarget,
      data.profile.contact.email,
      `Copied ${data.profile.contact.email}`
    );
  });

  if (activeTab === "projects") {
    const searchInput = bodyMount.querySelector("#sys-proj-search");
    searchInput?.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      patchProjectsSubtree(data, false);
    });

    bodyMount.querySelectorAll("[data-sys-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeStatus = btn.getAttribute("data-sys-status");
        bodyMount.querySelectorAll("[data-sys-status]").forEach((b) => {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
        patchProjectsSubtree(data, false);
      });
    });

    bindProjectRowHandlers(data);
  }
}

export function renderSystemShell(data) {
  const mount = document.getElementById("system-shell-mount");
  if (!mount || !data) return;

  const isSystem = state.mode === "system";
  const topbar = document.getElementById("topbar");
  const main = document.getElementById("main-content");
  const footer = document.querySelector(".site-footer");
  const skipLink = document.getElementById("skip-link");

  if (topbar) topbar.hidden = isSystem;
  if (main) main.hidden = isSystem;
  if (footer) footer.hidden = isSystem;
  mount.hidden = !isSystem;
  if (skipLink) skipLink.setAttribute("href", isSystem ? "#sys-main-content" : "#main-content");

  if (!isSystem) {
    shellMounted = false;
    main?.classList.remove("mode-enter");
    void main?.offsetWidth;
    main?.classList.add("mode-enter");
    return;
  }

  // If shell is already mounted, update only dynamic labels & active body (no full-screen flash!)
  if (shellMounted && mount.querySelector(".sys-shell")) {
    const tagEl = mount.querySelector("#sys-brand-tag");
    const themeBtn = mount.querySelector("#sys-theme-btn");
    const mobileThemeBtn = mount.querySelector("#sys-mobile-theme-btn");
    const audSelect = mount.querySelector("#sys-audience-select");

    if (tagEl) tagEl.textContent = `CONSOLE // ${state.audience.toUpperCase()}`;
    if (themeBtn) themeBtn.textContent = `Theme: ${state.theme === "dark" ? "Dark" : "Light"}`;
    if (mobileThemeBtn) {
      const label = state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
      mobileThemeBtn.setAttribute("aria-label", label);
      mobileThemeBtn.title = label;
      mobileThemeBtn.innerHTML =
        state.theme === "dark"
          ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>`
          : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>`;
    }
    if (audSelect) audSelect.value = state.audience;
    renderActiveTabBody(data);
    return;
  }

  shellMounted = true;

  mount.innerHTML = `
    <div class="sys-shell mode-enter">
      <aside class="sys-sidebar" aria-label="System navigation">
        <div class="sys-brand">
          <div class="sys-brand-top">
            <span class="sys-brand-name">${esc(data.profile.name)}</span>
            <span class="status-dot" title="${esc(data.profile.availability.status)}"></span>
          </div>
          <span class="sys-brand-tag" id="sys-brand-tag">CONSOLE // ${esc(state.audience.toUpperCase())}</span>
        </div>

        <nav class="sys-nav">
          <div class="sys-nav-label">Modules</div>
          ${NAV_ITEMS.map((item) => {
            let count = "";
            if (item.id === "projects") count = data.projects.length;
            if (item.id === "stack") count = data.stackSchema.nodes.length;
            if (item.id === "changelog") count = data.experience.length;
            return `
              <button
                type="button"
                class="sys-nav-btn"
                data-sys-nav="${esc(item.id)}"
                aria-current="${activeTab === item.id ? "page" : "false"}"
              >
                <span>${esc(item.label)}</span>
                ${count !== "" ? `<span class="sys-nav-count">${count}</span>` : ""}
              </button>
            `;
          }).join("")}
        </nav>

        <div class="sys-sidebar-foot">
          <a class="btn" href="${esc(data.profile.resumeUrl)}" target="_blank" rel="noopener noreferrer">Open Resume (PDF)</a>
          <button type="button" class="btn" id="sys-palette-btn">Command Palette (${esc(shortcutLabel)})</button>
          <button type="button" class="btn" id="sys-theme-btn">
            Theme: ${state.theme === "dark" ? "Dark" : "Light"}
          </button>
          <button type="button" class="btn btn-primary sys-exit-btn" data-exit-system>
            &larr; Exit system view
          </button>
        </div>
      </aside>

      <div class="sys-main" id="sys-main-content">
        <header class="sys-topbar">
          <div class="sys-breadcrumb">
            <span class="sys-crumb-root">SYSTEM /</span>
            <strong id="sys-crumb-label">OVERVIEW</strong>
          </div>
          <div class="sys-topbar-right">
            <select class="audience-select" id="sys-audience-select" aria-label="Audience perspective">
              ${Object.entries(data.audiences)
                .map(
                  ([key, cfg]) =>
                    `<option value="${esc(key)}" ${state.audience === key ? "selected" : ""}>${esc(cfg.label)}</option>`
                )
                .join("")}
            </select>
            <a class="btn sys-mobile-only" href="${esc(data.profile.resumeUrl)}" target="_blank" rel="noopener noreferrer">Resume</a>
            <button type="button" class="btn sys-mobile-only" id="sys-mobile-palette-btn" aria-label="Open command palette">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.3-4.3"></path>
              </svg>
            </button>
            <button type="button" class="btn sys-mobile-only" id="sys-mobile-theme-btn" aria-label="${state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}" title="${state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}">
              ${
                state.theme === "dark"
                  ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>`
                  : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>`
              }
            </button>
            <button type="button" class="btn sys-mobile-only" data-exit-system>Exit</button>
          </div>
        </header>

        <div class="sys-body" id="sys-body-mount"></div>
      </div>

      <nav class="sys-bottom-nav" aria-label="Mobile system navigation">
        ${NAV_ITEMS.map(
          (item) => `
          <button
            type="button"
            class="sys-bottom-btn"
            data-sys-nav="${esc(item.id)}"
            aria-current="${activeTab === item.id ? "page" : "false"}"
          >${esc(item.short)}</button>
        `
        ).join("")}
      </nav>
    </div>
  `;

  mount.querySelectorAll("[data-sys-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.getAttribute("data-sys-nav");
      renderActiveTabBody(data);
    });
  });

  mount.querySelectorAll("[data-exit-system]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setState({ mode: "default" });
      showToast("Returned to default view");
    });
  });

  const handleOpenPalette = () => openPalette({ instant: false });
  mount.querySelector("#sys-palette-btn")?.addEventListener("click", handleOpenPalette);
  mount.querySelector("#sys-mobile-palette-btn")?.addEventListener("click", handleOpenPalette);

  const toggleTheme = () => {
    setState({ theme: state.theme === "dark" ? "light" : "dark" });
  };
  mount.querySelector("#sys-theme-btn")?.addEventListener("click", toggleTheme);
  mount.querySelector("#sys-mobile-theme-btn")?.addEventListener("click", toggleTheme);

  mount.querySelector("#sys-audience-select")?.addEventListener("change", (e) => {
    setState({ audience: e.target.value });
  });

  renderActiveTabBody(data);
}
