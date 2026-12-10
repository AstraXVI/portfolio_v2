import { state, setState, shortcutLabel } from "./store.js";
import { showToast } from "./render-palette.js";

/**
 * Escapes HTML special characters for safe template interpolation.
 */
export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Guards against empty strings or literal placeholder strings like "null".
 */
export function isValidExternalUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

/**
 * Copies text to clipboard with blur-masked label swap and toast confirmation.
 */
export async function copyWithFeedback(btn, text, toastMessage, fallbackSlot = null) {
  const label = btn?.querySelector(".copy-btn-label");
  const defaultText = btn?.getAttribute("data-copy-default") || label?.textContent || "Copy";

  const swapLabel = (nextText) => {
    if (!label || !label.isConnected) return;
    label.classList.add("is-swapping");
    setTimeout(() => {
      if (!label.isConnected) return;
      label.textContent = nextText;
      label.classList.remove("is-swapping");
    }, 90);
  };

  try {
    await navigator.clipboard.writeText(text);
    swapLabel("Copied");
    showToast(toastMessage);
    clearTimeout(btn._copyResetTimer);
    btn._copyResetTimer = setTimeout(() => swapLabel(defaultText), 2000);
    return true;
  } catch (_) {
    if (fallbackSlot) {
      fallbackSlot.innerHTML = `<textarea readonly class="copy-fallback-box" aria-label="Copyable text">${esc(text)}</textarea>`;
      const ta = fallbackSlot.querySelector("textarea");
      ta?.focus();
      ta?.select();
    } else {
      showToast("Copy unavailable — use the mail link directly");
    }
    return false;
  }
}

let clockTimer = null;

export function formatManilaTime() {
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
    return `${formatted} PHT`;
  } catch (_) {
    return "UTC+8";
  }
}

function updateLiveClocks() {
  const timeText = formatManilaTime();
  document.querySelectorAll("[data-live-clock]").forEach((el) => {
    if (el.textContent !== timeText) el.textContent = timeText;
  });
}

export function startLocalClock() {
  updateLiveClocks();
  if (clockTimer) return;
  clockTimer = setInterval(() => {
    if (!document.hidden) updateLiveClocks();
  }, 15000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateLiveClocks();
  });
}

let scrollNavBound = false;

/**
 * Binds GPU-composited scroll progress bar and desktop section scroll-spy.
 */
export function initScrollNavigation() {
  if (scrollNavBound) return;
  scrollNavBound = true;

  const progressEl = document.getElementById("scroll-progress");
  const navLinks = Array.from(document.querySelectorAll("[data-section-link]"));
  const sections = navLinks
    .map((link) => document.getElementById(link.getAttribute("data-section-link")))
    .filter(Boolean);

  const setActiveSection = (id) => {
    navLinks.forEach((link) => {
      const isMatch = link.getAttribute("data-section-link") === id;
      link.classList.toggle("is-active", isMatch);
      if (isMatch) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };

  let rafPending = false;
  const syncScrollState = () => {
    rafPending = false;
    if (state.mode !== "default") {
      if (progressEl) {
        progressEl.classList.remove("is-active");
        progressEl.style.transform = "scaleX(0)";
      }
      return;
    }

    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const ratio = Math.min(1, Math.max(0, scrollTop / maxScroll));

    if (progressEl) {
      progressEl.classList.toggle("is-active", scrollTop > 12);
      progressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    if (scrollTop < 180) {
      setActiveSection(null);
      return;
    }

    const probeY = scrollTop + window.innerHeight * 0.28;
    let activeId = null;
    for (const sec of sections) {
      if (sec.offsetTop <= probeY) {
        activeId = sec.id;
      }
    }
    setActiveSection(activeId);
  };

  const onScroll = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(syncScrollState);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  requestAnimationFrame(syncScrollState);
}

/**
 * Renders the sticky topbar identity, availability, and resume link.
 */
export function renderTopbar(data) {
  const { profile } = data;
  const brandEl = document.getElementById("brand-name");
  const statusEl = document.getElementById("availability-text");
  const pillEl = document.getElementById("availability-pill");
  const resumeEl = document.getElementById("resume-link");
  const footerEl = document.getElementById("footer-identity");
  const footerClockEl = document.getElementById("footer-clock");
  const footerShortcutEl = document.getElementById("footer-shortcut");

  if (brandEl) brandEl.textContent = profile.name;
  if (statusEl) statusEl.textContent = profile.availability.status;
  if (pillEl) pillEl.title = profile.availability.detail;
  if (resumeEl) {
    resumeEl.href = profile.resumeUrl;
  }
  if (footerEl) {
    footerEl.textContent = `${profile.name} · ${profile.title}`;
  }
  if (footerClockEl) {
    footerClockEl.setAttribute("data-live-clock", "");
    footerClockEl.textContent = formatManilaTime();
  }
  if (footerShortcutEl) {
    footerShortcutEl.innerHTML = `<span>Quick jump</span> <kbd class="kbd">${esc(shortcutLabel)}</kbd>`;
  }

  document.title = `${profile.name} — ${profile.title}`;
  syncThemeIcon();
  startLocalClock();
}

export function syncThemeIcon() {
  const sun = document.getElementById("theme-icon-sun");
  const moon = document.getElementById("theme-icon-moon");
  const btn = document.getElementById("theme-toggle");
  const isDark = state.theme === "dark";
  if (sun) sun.hidden = !isDark;
  if (moon) moon.hidden = isDark;
  if (btn) {
    const label = isDark ? "Switch to light theme" : "Switch to dark theme";
    btn.setAttribute("aria-label", label);
    btn.title = label;
  }
}

let hasHeroEntered = false;

/**
 * 2. Hero
 */
export function renderHero(data, animate = false) {
  const mount = document.getElementById("hero-mount");
  if (!mount) return;

  const { profile, audiences } = data;
  const audienceCfg = audiences?.[state.audience];
  const statement = audienceCfg?.valueStatement || profile.valueStatement;
  const heroNote = audienceCfg?.heroNote || "";
  const swapClass = animate ? " audience-swap" : "";

  if (!hasHeroEntered) {
    mount.classList.add("hero-enter");
    hasHeroEntered = true;
  } else {
    mount.classList.remove("hero-enter");
  }

  mount.innerHTML = `
    <p class="hero-meta">
      <span>${esc(profile.name)}</span>
      <span class="hero-meta-sep" aria-hidden="true">/</span>
      <span>${esc(profile.title)}</span>
      <span class="hero-meta-sep" aria-hidden="true">/</span>
      <span>${esc(profile.location)}</span>
      <span class="hero-meta-sep" aria-hidden="true">·</span>
      <span class="hero-clock" data-live-clock aria-label="Local time in Manila">${esc(formatManilaTime())}</span>
    </p>
    <h1 class="hero-title${swapClass}" id="hero-heading">${esc(statement)}</h1>
    ${heroNote ? `<p class="hero-audience-note${swapClass}">${esc(heroNote)}</p>` : ""}
    <div class="hero-ctas">
      <a class="btn btn-primary btn-lg" href="#projects">View projects</a>
      <a class="btn btn-lg" href="#contact">Contact</a>
    </div>
    <dl class="spec-strip" aria-label="Quick overview">
      ${profile.summaryFacts
        .map(
          (fact) => `
          <div class="spec-item">
            <dt class="spec-label">${esc(fact.label)}</dt>
            <dd class="spec-value" style="margin:0">${esc(fact.value)}</dd>
          </div>
        `
        )
        .join("")}
    </dl>
  `;
}

/**
 * 3. Top 3 Projects
 */
export function renderProjects(data, animate = false) {
  const mount = document.getElementById("projects-mount");
  if (!mount) return;

  const audienceCfg = data.audiences?.[state.audience];
  const order = audienceCfg?.projectOrder;
  const orderedProjects = order
    ? order
        .map((id) => data.projects.find((p) => p.id === id))
        .filter(Boolean)
    : data.projects.slice(0, 3);

  const audienceTag = audienceCfg?.label ? ` · ${audienceCfg.label.toLowerCase()} order` : "";
  const swapClass = animate ? " audience-swap" : "";

  mount.innerHTML = `
    <div class="section-header">
      <h2 class="section-title" id="projects-heading">Selected Projects</h2>
      <span class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">
        ${orderedProjects.length} systems${esc(audienceTag)}
      </span>
    </div>

    <div class="project-list${swapClass}" role="list">
      ${orderedProjects
        .map((project, idx) => {
          const outcome =
            project.audienceOutcomes?.[state.audience] || project.outcome;
          const liveUrl = isValidExternalUrl(project.links?.live) ? project.links.live : null;
          const repoUrl = isValidExternalUrl(project.links?.repo) ? project.links.repo : null;
          const hasExtLinks = Boolean(liveUrl || repoUrl);
          return `
            <article class="project-row" role="listitem" data-project-id="${esc(project.id)}">
              <div class="project-index">
                <span class="project-code">${esc(project.code || `0${idx + 1}`)}</span>
                <span class="project-year">${esc(project.year)}</span>
              </div>

              <div class="project-main">
                <div class="project-head">
                  <h3 class="project-name">${esc(project.name)}</h3>
                  <span class="project-role">${esc(project.role)}</span>
                </div>
                <p class="project-outcome">${esc(outcome)}</p>
                <ul class="tag-list" aria-label="Technology stack">
                  ${project.stack.map((t) => `<li class="tag">${esc(t)}</li>`).join("")}
                </ul>
              </div>

              <div class="project-actions">
                <a
                  class="case-study-link"
                  href="#case-study/${esc(project.id)}"
                  data-open-case-study="${esc(project.id)}"
                >
                  Read teardown <span class="case-study-arrow" aria-hidden="true">&rarr;</span>
                </a>
                ${
                  hasExtLinks
                    ? `<div class="project-ext-links">
                        ${liveUrl ? `<a href="${esc(liveUrl)}" target="_blank" rel="noopener noreferrer">Live</a>` : ""}
                        ${repoUrl ? `<a href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">Repo</a>` : ""}
                      </div>`
                    : ""
                }
              </div>
            </article>
          `;
        })
        .join("")}
    </div>
  `;
}

const LAYER_KEYWORDS = {
  ui: ["html", "css", "js", "javascript", "typescript", "react", "jquery", "design", "tailwind", "vue", "frontend"],
  api: ["go", "node", "laravel", "php", "rest", "api", "sse", "sap", "graphql", "http", "queue"],
  data: ["postgres", "postgresql", "mysql", "sql", "redis", "sqlite", "database", "migration"],
  infra: ["docker", "linux", "github actions", "ci", "opentelemetry", "aws", "nginx"],
  quality: ["playwright", "test", "wcag", "a11y", "audit"],
};

function getProjectsForStackNode(node, projects = []) {
  const itemTokens = node.items
    .flatMap((i) => i.name.toLowerCase().split(/[\s/,]+/))
    .filter((t) => t.length >= 2);
  const extraTokens = LAYER_KEYWORDS[node.id] || [];
  const tokenSet = new Set([...itemTokens, ...extraTokens]);

  return projects.filter((p) => {
    const stackTokens = (p.stack || [])
      .join(" ")
      .toLowerCase()
      .split(/[\s/,]+/)
      .filter(Boolean);
    const fullStack = (p.stack || []).join(" ").toLowerCase();
    for (const kw of tokenSet) {
      if (kw.includes(" ") ? fullStack.includes(kw) : stackTokens.includes(kw)) {
        return true;
      }
    }
    return false;
  });
}

/**
 * 4. Stack: Relationship / Schema-Style Map (semantic markup + in-place focus-safe updates)
 */
export function renderStackSchema(data) {
  const mount = document.getElementById("stack-mount");
  if (!mount) return;

  const { stackSchema } = data;

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="stack-heading">Stack Schema</h2>
        <p class="section-desc">${esc(stackSchema.description)}</p>
      </div>
    </div>

    <div class="schema-wrap">
      <div class="schema-toolbar">
        <span>SCHEMA: PRODUCTION_STACK · ${stackSchema.nodes.length} ENTITIES · ${stackSchema.edges.length} RELATIONS</span>
        <div id="schema-toolbar-action">
          <span>Select any entity or relation to trace dependencies</span>
        </div>
      </div>

      <div class="schema-canvas">
        <div class="schema-grid">
          ${stackSchema.nodes
            .map((node) => {
              const matchedProjects = getProjectsForStackNode(node, data.projects);
              return `
              <article class="schema-node" data-schema-card="${esc(node.id)}">
                <button
                  type="button"
                  class="schema-node-btn"
                  data-schema-node="${esc(node.id)}"
                  aria-pressed="false"
                >
                  <span class="schema-node-head-left">
                    <span class="schema-node-layer">${esc(node.layer)}</span>
                    <span class="schema-dir-badge" data-dir-badge="${esc(node.id)}" hidden></span>
                  </span>
                  <span class="schema-node-title">${esc(node.title)}</span>
                </button>
                <ul class="schema-fields">
                  ${node.items
                    .map(
                      (item) => `
                      <li class="schema-field">
                        <span class="schema-field-name">${esc(item.name)}</span>
                        <span class="schema-field-role">${esc(item.role)}</span>
                      </li>
                    `
                    )
                    .join("")}
                </ul>
                ${
                  matchedProjects.length
                    ? `<div class="schema-node-projects">
                        <span class="schema-proj-label">Applied in</span>
                        <div class="schema-proj-links">
                          ${matchedProjects
                            .map(
                              (p) =>
                                `<a class="schema-proj-pill" href="#case-study/${esc(p.id)}" data-open-case-study="${esc(p.id)}">${esc(p.name)}</a>`
                            )
                            .join("")}
                        </div>
                      </div>`
                    : ""
                }
              </article>
            `;
            })
            .join("")}
        </div>

        <div class="schema-edges" role="group" aria-label="Layer relationships">
          ${stackSchema.edges
            .map((edge) => {
              const key = `${edge.from}->${edge.to}`;
              return `
              <button
                type="button"
                class="edge-chip"
                data-edge-key="${esc(key)}"
                data-edge-from="${esc(edge.from)}"
                data-edge-to="${esc(edge.to)}"
                aria-pressed="false"
              >
                <span>${esc(edge.from.toUpperCase())}</span>
                <span aria-hidden="true">&rarr;</span>
                <span>${esc(edge.to.toUpperCase())}</span>
                <span class="edge-chip-label">(${esc(edge.label)})</span>
              </button>
            `;
            })
            .join("")}
        </div>
      </div>
    </div>
  `;

  mount.querySelectorAll("[data-schema-node]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-schema-node");
      setState({
        selectedSchemaNode: state.selectedSchemaNode === id ? null : id,
        selectedSchemaEdge: null,
      });
    });
  });

  mount.querySelectorAll("[data-edge-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-edge-key");
      setState({
        selectedSchemaEdge: state.selectedSchemaEdge === key ? null : key,
        selectedSchemaNode: null,
      });
    });
  });

  updateStackSchemaSelection(data);
}

/**
 * Patches active/connected/dimmed states & direction badges in place without dropping focus.
 */
export function updateStackSchemaSelection(data) {
  const mount = document.getElementById("stack-mount");
  if (!mount || !data?.stackSchema) return;

  const { stackSchema } = data;
  const activeId = state.selectedSchemaNode;
  const activeEdgeKey = state.selectedSchemaEdge;
  const activeEdge = activeEdgeKey
    ? stackSchema.edges.find((e) => `${e.from}->${e.to}` === activeEdgeKey)
    : null;

  const outboundIds = new Set();
  const inboundIds = new Set();
  const connectedIds = new Set();

  if (activeId) {
    connectedIds.add(activeId);
    for (const edge of stackSchema.edges) {
      if (edge.from === activeId) {
        outboundIds.add(edge.to);
        connectedIds.add(edge.to);
      }
      if (edge.to === activeId) {
        inboundIds.add(edge.from);
        connectedIds.add(edge.from);
      }
    }
  } else if (activeEdge) {
    connectedIds.add(activeEdge.from);
    connectedIds.add(activeEdge.to);
  }

  const hasFilter = Boolean(activeId || activeEdge);

  mount.querySelectorAll("[data-schema-card]").forEach((card) => {
    const id = card.getAttribute("data-schema-card");
    const isActive = activeId
      ? activeId === id
      : Boolean(activeEdge && (activeEdge.from === id || activeEdge.to === id));
    const isConnected = Boolean(activeId && !isActive && connectedIds.has(id));
    const isDimmed = Boolean(hasFilter && !connectedIds.has(id));

    card.classList.toggle("is-active", isActive);
    card.classList.toggle("is-connected", isConnected);
    card.classList.toggle("is-dimmed", isDimmed);

    const btn = card.querySelector("[data-schema-node]");
    if (btn) btn.setAttribute("aria-pressed", activeId === id ? "true" : "false");

    const badge = card.querySelector(`[data-dir-badge="${id}"]`);
    if (badge) {
      let badgeText = "";
      let badgeType = "";
      if (activeId && id !== activeId) {
        const isOut = outboundIds.has(id);
        const isIn = inboundIds.has(id);
        if (isOut && isIn) {
          badgeText = "↔ BOTH";
          badgeType = "both";
        } else if (isOut) {
          badgeText = "OUTBOUND →";
          badgeType = "out";
        } else if (isIn) {
          badgeText = "← INBOUND";
          badgeType = "in";
        }
      } else if (activeEdge) {
        if (activeEdge.from === id) {
          badgeText = "SOURCE →";
          badgeType = "out";
        } else if (activeEdge.to === id) {
          badgeText = "→ TARGET";
          badgeType = "in";
        }
      }
      badge.textContent = badgeText;
      badge.hidden = !badgeText;
      badge.setAttribute("data-dir-type", badgeType);
    }
  });

  mount.querySelectorAll(".edge-chip").forEach((chip) => {
    const key = chip.getAttribute("data-edge-key");
    const from = chip.getAttribute("data-edge-from");
    const to = chip.getAttribute("data-edge-to");
    const isHit = activeId
      ? from === activeId || to === activeId
      : Boolean(activeEdgeKey && key === activeEdgeKey);
    chip.classList.toggle("is-highlighted", isHit);
    chip.setAttribute("aria-pressed", activeEdgeKey === key ? "true" : "false");
  });

  const actionEl = mount.querySelector("#schema-toolbar-action");
  if (actionEl) {
    if (activeId) {
      actionEl.innerHTML = `<button type="button" class="schema-reset-btn" id="schema-reset">Clear focus (${esc(activeId.toUpperCase())})</button>`;
      actionEl.querySelector("#schema-reset")?.addEventListener("click", () => {
        setState({ selectedSchemaNode: null, selectedSchemaEdge: null });
      });
    } else if (activeEdge) {
      actionEl.innerHTML = `<button type="button" class="schema-reset-btn" id="schema-reset">Clear relation (${esc(activeEdge.from.toUpperCase())} &rarr; ${esc(activeEdge.to.toUpperCase())})</button>`;
      actionEl.querySelector("#schema-reset")?.addEventListener("click", () => {
        setState({ selectedSchemaNode: null, selectedSchemaEdge: null });
      });
    } else {
      actionEl.innerHTML = `<span>Select any entity or relation to trace dependencies</span>`;
    }
  }
}

/**
 * 5. Experience: Changelog (Version-Style Entries)
 */
export function renderExperience(data) {
  const mount = document.getElementById("experience-mount");
  if (!mount) return;

  mount.innerHTML = `
    <div class="section-header">
      <h2 class="section-title" id="experience-heading">Experience Changelog</h2>
      <span class="mono" style="font-size:var(--text-xs);color:var(--text-muted)">
        ${data.experience.length} releases
      </span>
    </div>

    <div class="changelog">
      ${data.experience
        .map(
          (entry) => `
          <article class="changelog-entry">
            <div class="changelog-meta">
              <div class="changelog-ver-row">
                <span class="version-id">${esc(entry.version)}</span>
                <span class="version-badge ${entry.tag === "CURRENT" ? "is-current" : ""}">
                  ${esc(entry.tag)}
                </span>
              </div>
              <span class="changelog-period">${esc(entry.period)}</span>
              <span class="changelog-period">${esc(entry.location)}</span>
            </div>

            <div>
              <h3 class="changelog-role">${esc(entry.role)}</h3>
              <p class="changelog-company">${esc(entry.company)}</p>
              <ul class="changelog-items">
                ${entry.changes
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
          </article>
        `
        )
        .join("")}
    </div>
  `;
}

const CONTACT_DRAFT_KEY = "portfolio_contact_draft";

function loadContactDraft() {
  try {
    const raw = sessionStorage.getItem(CONTACT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function saveContactDraft(draft) {
  try {
    sessionStorage.setItem(CONTACT_DRAFT_KEY, JSON.stringify(draft));
  } catch (_) {}
}

function clearContactDraft() {
  try {
    sessionStorage.removeItem(CONTACT_DRAFT_KEY);
  } catch (_) {}
}

/**
 * 6. Contact: "New Request" Ticket
 */
export function renderContact(data) {
  const mount = document.getElementById("contact-mount");
  if (!mount) return;

  const { profile, ticketOptions } = data;
  const savedDraft = loadContactDraft();
  const ticketRef =
    savedDraft?.ref ||
    `REQ-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 899))}`;
  const selectedType = ticketOptions.types.includes(savedDraft?.type)
    ? savedDraft.type
    : ticketOptions.types[0];
  const selectedBudget = ticketOptions.budgets.includes(savedDraft?.budget)
    ? savedDraft.budget
    : ticketOptions.budgets[0];
  const selectedTimeline = ticketOptions.timelines.includes(savedDraft?.timeline)
    ? savedDraft.timeline
    : ticketOptions.timelines[0];
  const savedName = savedDraft?.name || "";
  const savedEmail = savedDraft?.email || "";
  const savedMessage = savedDraft?.message || "";
  const hasDraftContent = Boolean(savedName || savedEmail || savedMessage);

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="contact-heading">Open a Request</h2>
        <p class="section-desc">
          Share the role, scope, or problem. Prepares a formatted email draft; replies go out within 24 hours.
        </p>
      </div>
    </div>

    <div class="contact-layout">
      <div class="ticket-card">
        <div class="ticket-head">
          <span><span class="ticket-id">New request</span> · ${esc(ticketRef)}</span>
          <span class="ticket-draft-bar">
            <span id="ticket-status-label">Status: Draft</span>
            <button type="button" class="btn btn-ghost ticket-clear-btn" id="ticket-clear-btn" ${hasDraftContent ? "" : "hidden"}>Clear</button>
          </span>
        </div>

        <form class="ticket-form" id="request-ticket-form" novalidate>
          <fieldset class="field-group">
            <legend class="field-label">Request type</legend>
            <div class="radio-row">
              ${ticketOptions.types
                .map(
                  (type) => `
                  <label class="radio-pill">
                    <input type="radio" name="type" value="${esc(type)}" ${type === selectedType ? "checked" : ""}>
                    <span>${esc(type)}</span>
                  </label>
                `
                )
                .join("")}
            </div>
          </fieldset>

          <div class="form-grid-2">
            <div class="field-group">
              <label class="field-label" for="ticket-budget">Budget or compensation</label>
              <select class="select" id="ticket-budget" name="budget">
                ${ticketOptions.budgets
                  .map(
                    (b) =>
                      `<option value="${esc(b)}" ${b === selectedBudget ? "selected" : ""}>${esc(b)}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" for="ticket-timeline">Timeline</label>
              <select class="select" id="ticket-timeline" name="timeline">
                ${ticketOptions.timelines
                  .map(
                    (t) =>
                      `<option value="${esc(t)}" ${t === selectedTimeline ? "selected" : ""}>${esc(t)}</option>`
                  )
                  .join("")}
              </select>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field-group">
              <label class="field-label" for="ticket-name">Your name *</label>
              <input class="input" id="ticket-name" name="name" type="text" required placeholder="Alex Rivera" autocomplete="name" enterkeyhint="next" aria-describedby="err-ticket-name" value="${esc(savedName)}">
              <p class="field-error" id="err-ticket-name" role="alert" hidden></p>
            </div>

            <div class="field-group">
              <label class="field-label" for="ticket-email">Email *</label>
              <input class="input" id="ticket-email" name="email" type="email" required placeholder="alex@company.example" autocomplete="email" autocapitalize="none" enterkeyhint="next" aria-describedby="err-ticket-email" value="${esc(savedEmail)}">
              <p class="field-error" id="err-ticket-email" role="alert" hidden></p>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="ticket-message">Message or project scope *</label>
            <textarea
              class="textarea"
              id="ticket-message"
              name="message"
              required
              placeholder="Briefly describe the role, system, or problem you want to solve."
              enterkeyhint="enter"
              aria-describedby="err-ticket-message"
            >${esc(savedMessage)}</textarea>
            <p class="field-error" id="err-ticket-message" role="alert" hidden></p>
          </div>

          <div id="ticket-feedback-slot" aria-live="polite"></div>

          <div class="ticket-footer">
            <span class="ticket-hint">Prepares email draft for ${esc(profile.contact.email)}</span>
            <button type="submit" class="btn btn-primary btn-lg">Prepare email draft</button>
          </div>
        </form>
      </div>

      <aside class="contact-aside" aria-label="Direct contact channels">
        <h3 class="aside-title">Direct channels</h3>
        <ul class="channel-list">
          <li class="channel-item is-stacked">
            <div class="channel-item-top">
              <span class="channel-label">Email</span>
              <button
                type="button"
                class="btn copy-inline-btn"
                id="copy-direct-email"
                data-copy-default="Copy"
                aria-label="Copy email address"
              ><span class="copy-btn-label">Copy</span></button>
            </div>
            <a class="channel-link" href="mailto:${esc(profile.contact.email)}">${esc(profile.contact.email)}</a>
          </li>
          <li class="channel-item">
            <span class="channel-label">GitHub</span>
            <a class="channel-link" href="${esc(profile.contact.github)}" target="_blank" rel="noopener noreferrer">GitHub &nearr;</a>
          </li>
          <li class="channel-item">
            <span class="channel-label">LinkedIn</span>
            <a class="channel-link" href="${esc(profile.contact.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn &nearr;</a>
          </li>
          <li class="channel-item">
            <span class="channel-label">Resume</span>
            <a class="channel-link" href="${esc(profile.resumeUrl)}" download="${esc(profile.resumeFilename)}">Download PDF</a>
          </li>
        </ul>
      </aside>
    </div>
  `;

  const form = mount.querySelector("#request-ticket-form");
  const feedbackSlot = mount.querySelector("#ticket-feedback-slot");
  const statusLabel = mount.querySelector("#ticket-status-label");
  const budgetSelect = mount.querySelector("#ticket-budget");
  const clearBtn = mount.querySelector("#ticket-clear-btn");

  mount.querySelector("#copy-direct-email")?.addEventListener("click", (e) => {
    copyWithFeedback(e.currentTarget, profile.contact.email, `Copied ${profile.contact.email}`);
  });

  const setFieldError = (inputId, errId, message) => {
    const input = mount.querySelector(`#${inputId}`);
    const errEl = mount.querySelector(`#${errId}`);
    if (!input || !errEl) return;
    if (message) {
      input.setAttribute("aria-invalid", "true");
      errEl.textContent = message;
      errEl.hidden = false;
    } else {
      input.removeAttribute("aria-invalid");
      errEl.textContent = "";
      errEl.hidden = true;
    }
  };

  const resetStagedState = () => {
    if (feedbackSlot && feedbackSlot.innerHTML) {
      feedbackSlot.innerHTML = "";
    }
    if (statusLabel) statusLabel.textContent = "Status: Draft";
  };

  const persistCurrentDraft = () => {
    if (!form) return;
    const fd = new FormData(form);
    const draft = {
      ref: ticketRef,
      type: String(fd.get("type") || ticketOptions.types[0]),
      budget: String(fd.get("budget") || ticketOptions.budgets[0]),
      timeline: String(fd.get("timeline") || ticketOptions.timelines[0]),
      name: String(fd.get("name") || ""),
      email: String(fd.get("email") || ""),
      message: String(fd.get("message") || ""),
    };
    const hasContent = Boolean(draft.name.trim() || draft.email.trim() || draft.message.trim());
    if (clearBtn) clearBtn.hidden = !hasContent;
    if (hasContent || draft.type !== ticketOptions.types[0]) {
      saveContactDraft(draft);
    } else {
      clearContactDraft();
    }
  };

  clearBtn?.addEventListener("click", () => {
    clearContactDraft();
    form?.reset();
    if (budgetSelect) budgetSelect.value = ticketOptions.budgets[0];
    setFieldError("ticket-name", "err-ticket-name", "");
    setFieldError("ticket-email", "err-ticket-email", "");
    setFieldError("ticket-message", "err-ticket-message", "");
    resetStagedState();
    clearBtn.hidden = true;
    showToast("Draft cleared");
  });

  // Sync budget default sensibly when switching Request Type
  form?.querySelectorAll('input[name="type"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      resetStagedState();
      if (budgetSelect) {
        const val = radio.value;
        if (val === "Full-time role") {
          budgetSelect.value = "Not applicable (Full-time)";
        } else if (budgetSelect.value === "Not applicable (Full-time)") {
          budgetSelect.value = "To be scoped";
        }
      }
      persistCurrentDraft();
    });
  });

  form?.querySelectorAll("input, select, textarea").forEach((el) => {
    const onFieldChange = (ev) => {
      if (ev?.isTrusted && el.dataset.autoPrefill) {
        delete el.dataset.autoPrefill;
      }
      resetStagedState();
      if (el.id && ["ticket-name", "ticket-email", "ticket-message"].includes(el.id)) {
        setFieldError(el.id, `err-${el.id}`, "");
      }
      persistCurrentDraft();
    };
    el.addEventListener("input", onFieldChange);
    if (el.tagName === "SELECT") el.addEventListener("change", onFieldChange);
  });

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get("name") || "").trim();
    const email = String(fd.get("email") || "").trim();
    const message = String(fd.get("message") || "").trim();

    let firstInvalid = null;
    if (!name) {
      setFieldError("ticket-name", "err-ticket-name", "Enter your name so I know who to reply to.");
      firstInvalid = firstInvalid || mount.querySelector("#ticket-name");
    } else {
      setFieldError("ticket-name", "err-ticket-name", "");
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError("ticket-email", "err-ticket-email", "Enter a valid email address (for example name@company.com).");
      firstInvalid = firstInvalid || mount.querySelector("#ticket-email");
    } else {
      setFieldError("ticket-email", "err-ticket-email", "");
    }

    if (!message) {
      setFieldError("ticket-message", "err-ticket-message", "Add a short note about the role, project, or timeline.");
      firstInvalid = firstInvalid || mount.querySelector("#ticket-message");
    } else {
      setFieldError("ticket-message", "err-ticket-message", "");
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const payload = {
      ref: ticketRef,
      type: fd.get("type"),
      budget: fd.get("budget"),
      timeline: fd.get("timeline"),
      name,
      email,
      message,
    };

    const subject = `[${payload.ref}] ${payload.type} — ${payload.name}`;
    const body = [
      `Reference: ${payload.ref}`,
      `Type: ${payload.type}`,
      `Budget / Comp: ${payload.budget}`,
      `Timeline: ${payload.timeline}`,
      `From: ${payload.name} <${payload.email}>`,
      "",
      payload.message,
    ].join("\n");

    const mailtoHref = `mailto:${encodeURIComponent(profile.contact.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (statusLabel) statusLabel.textContent = "Status: Ready to send";

    feedbackSlot.innerHTML = `
      <div class="ticket-feedback">
        <strong>Email draft ${esc(payload.ref)} is ready.</strong>
        Open your mail client or copy the formatted request text below.
        <div class="ticket-feedback-actions">
          <a class="btn btn-primary" href="${esc(mailtoHref)}">Open mail client</a>
          <button type="button" class="btn" id="copy-ticket-btn" data-copy-default="Copy request text"><span class="copy-btn-label">Copy request text</span></button>
        </div>
        <div id="copy-fallback-slot"></div>
      </div>
    `;

    const copyBtn = feedbackSlot.querySelector("#copy-ticket-btn");
    const fallbackSlot = feedbackSlot.querySelector("#copy-fallback-slot");

    copyBtn?.addEventListener("click", () => {
      const fullText = `${subject}\n\n${body}`;
      copyWithFeedback(copyBtn, fullText, "Request text copied to clipboard", fallbackSlot);
    });
  });
}

/**
 * Pre-fills the contact ticket message with a case-study reference without overwriting custom drafts.
 */
export function prefillContactForProject(project) {
  if (!project) return;
  const msgEl = document.getElementById("ticket-message");
  const nameEl = document.getElementById("ticket-name");
  if (msgEl) {
    const current = msgEl.value.trim();
    const isAutoPrefill = msgEl.dataset.autoPrefill === "true";
    if (!current || isAutoPrefill) {
      msgEl.value = `Hi Jhon Paolo — I reviewed the ${project.name} (${project.code}) teardown and would like to discuss a similar role or system:\n\n`;
      msgEl.dataset.autoPrefill = "true";
      msgEl.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  const contactSec = document.getElementById("contact");
  contactSec?.scrollIntoView({ behavior: "smooth" });
  setTimeout(() => {
    if (nameEl && !nameEl.value.trim()) {
      nameEl.focus({ preventScroll: true });
    } else if (msgEl) {
      msgEl.focus({ preventScroll: true });
      msgEl.setSelectionRange(msgEl.value.length, msgEl.value.length);
    }
  }, 350);
  showToast(`Prepared inquiry for ${project.name}`);
}

/**
 * Renders the full default scroll page.
 */
export function renderDefaultPage(data) {
  renderTopbar(data);
  renderHero(data);
  renderProjects(data);
  renderStackSchema(data);
  renderExperience(data);
  renderContact(data);
  initScrollNavigation();
}
