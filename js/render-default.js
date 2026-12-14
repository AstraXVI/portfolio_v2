import { state, setState, announceStatus } from "./store.js";
import { swapLabel } from "./motion.js";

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
 * Guards against empty strings or literal placeholder strings.
 */
export function isValidExternalUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

/**
 * Formats an external URL into a clean readable handle (e.g. linkedin.com/in/jpgaita).
 */
export function shortUrlLabel(url) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`;
  } catch (_) {
    return url;
  }
}

/**
 * Copies text to clipboard with quiet inline button confirmation (no popups).
 */
export async function copyWithFeedback(btn, text, announcement, fallbackSlot = null) {
  const label = btn?.querySelector(".copy-btn-label") || btn;
  const defaultText = btn?.getAttribute("data-copy-default") || label?.textContent || "Copy";

  try {
    await navigator.clipboard.writeText(text);
    if (label && label.isConnected) {
      swapLabel(label, "Copied", { check: true });
    }
    btn?.classList.add("is-copied");
    announceStatus(announcement || "Copied to clipboard");
    clearTimeout(btn._copyResetTimer);
    btn._copyResetTimer = setTimeout(() => {
      if (label && label.isConnected) {
        swapLabel(label, defaultText, { check: false });
      }
      btn?.classList.remove("is-copied");
    }, 2000);
    return true;
  } catch (_) {
    if (fallbackSlot) {
      fallbackSlot.innerHTML = `<textarea readonly class="copy-fallback-box" aria-label="Copyable text">${esc(text)}</textarea>`;
      const ta = fallbackSlot.querySelector("textarea");
      ta?.focus();
      ta?.select();
    }
    announceStatus("Clipboard unavailable. Select and copy manually.");
    return false;
  }
}

let scrollSpyBound = false;

/**
 * Quiet desktop section highlight as the visitor scrolls.
 */
function initScrollSpy() {
  if (scrollSpyBound) return;
  scrollSpyBound = true;

  let rafPending = false;
  const syncActiveSection = () => {
    rafPending = false;
    const navLinks = Array.from(document.querySelectorAll("[data-section-link]")).filter(
      (link) => !link.hidden
    );
    const setActive = (id) => {
      navLinks.forEach((link) => {
        const match = link.getAttribute("data-section-link") === id;
        link.classList.toggle("is-active", match);
        if (match) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    };

    if (state.mode !== "default") {
      setActive(null);
      return;
    }

    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollTop < 160) {
      setActive(null);
      return;
    }

    const atBottom =
      scrollTop + window.innerHeight >= document.documentElement.scrollHeight - 24;
    if (atBottom && navLinks.length) {
      setActive(navLinks[navLinks.length - 1].getAttribute("data-section-link"));
      return;
    }

    const probeY = scrollTop + window.innerHeight * 0.28;
    let activeId = null;
    for (const link of navLinks) {
      const id = link.getAttribute("data-section-link");
      const sec = document.getElementById(id);
      if (sec && !sec.hidden && sec.offsetTop <= probeY) {
        activeId = id;
      }
    }
    setActive(activeId);
  };

  const onScroll = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(syncActiveSection);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  requestAnimationFrame(syncActiveSection);
}

/**
 * Syncs topbar identity, footer links, optional Stack nav link, and theme icon.
 */
export function renderTopbar(data) {
  const { profile } = data;
  const brandEl = document.getElementById("brand-name");
  const footerEl = document.getElementById("footer-identity");
  const navStackEl = document.getElementById("nav-stack-link");
  const stackSec = document.getElementById("stack");
  const devToggleEl = document.getElementById("dev-view-toggle");

  if (brandEl) brandEl.textContent = profile.name;
  if (footerEl) {
    footerEl.textContent = `${profile.name} · ${profile.location}`;
  }
  if (navStackEl) {
    navStackEl.hidden = !state.devView;
  }
  if (stackSec) {
    stackSec.hidden = !state.devView;
  }
  if (devToggleEl) {
    devToggleEl.textContent = state.devView ? "Exit developer view" : "Developer view";
    devToggleEl.setAttribute("aria-pressed", state.devView ? "true" : "false");
  }

  document.title = `${profile.name} — ${profile.title}`;
  syncThemeIcon();
}

export function syncThemeIcon() {
  const sun = document.getElementById("theme-icon-sun");
  const moon = document.getElementById("theme-icon-moon");
  const btn = document.getElementById("theme-toggle");
  const isDark = state.theme === "dark";
  if (sun) sun.toggleAttribute("hidden", !isDark);
  if (moon) moon.toggleAttribute("hidden", isDark);
  if (btn) {
    btn.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
  }
}

/**
 * 1. Recruiter-First Hero + Compact Proof Strip
 */
export function renderHero(data) {
  const mount = document.getElementById("hero-mount");
  if (!mount) return;

  const { profile, audiences } = data;
  const showAudienceOverride = state.devView && state.audience !== "recruiter";
  const audienceCfg = audiences?.[state.audience];
  const statement = showAudienceOverride
    ? audienceCfg?.valueStatement || profile.valueStatement
    : profile.valueStatement;
  const heroNote = showAudienceOverride ? audienceCfg?.heroNote || "" : "";
  const proofItems = profile.proofStrip || [];

  mount.innerHTML = `
    ${
      profile.availability?.isOpen
        ? `<p class="hero-status">
            <span class="status-dot" aria-hidden="true"></span>
            <span>${esc(profile.availability.status)}</span>
          </p>`
        : ""
    }
    <h1 class="hero-name" id="hero-heading">${esc(profile.name)}</h1>
    <p class="hero-role">${esc(profile.title)}</p>
    <p class="hero-summary">${esc(statement)}</p>
    ${heroNote ? `<p class="hero-note">${esc(heroNote)}</p>` : ""}

    <div class="hero-ctas">
      <a
        class="btn btn-primary btn-lg"
        href="${esc(profile.resumeUrl)}"
        download="${esc(profile.resumeFilename)}"
      >Download Resume</a>
      <a class="btn btn-lg" href="#contact">Get in touch</a>
    </div>

    <dl class="proof-strip" aria-label="Quick facts">
      ${proofItems
        .map(
          (item) => `
          <div class="proof-item">
            <dt class="proof-label">${esc(item.label)}</dt>
            <dd class="proof-value">${esc(item.value)}</dd>
          </div>
        `
        )
        .join("")}
    </dl>
  `;
}

/**
 * 2. Selected Projects — at most 3 simple, outcome-first cards.
 * Deep system teardown lives behind "View details".
 */
export function renderProjects(data) {
  const mount = document.getElementById("projects-mount");
  if (!mount) return;

  const audienceCfg = state.devView ? data.audiences?.[state.audience] : null;
  const order = audienceCfg?.projectOrder;
  const orderedProjects = (
    order
      ? order.map((id) => data.projects.find((p) => p.id === id)).filter(Boolean)
      : data.projects
  ).slice(0, 3);

  const showDevOrderNote = state.devView && audienceCfg?.label;

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="projects-heading">Selected Projects</h2>
        <p class="section-desc">Recent software projects with the problem solved, my role, and the result.</p>
      </div>
      ${
        showDevOrderNote
          ? `<span class="dev-meta-label">${esc(audienceCfg.label)} view order</span>`
          : ""
      }
    </div>

    <div class="project-cards" role="list">
      ${orderedProjects
        .map((project) => {
          const leadOutcome =
            state.devView && state.audience !== "recruiter"
              ? project.audienceOutcomes?.[state.audience] || project.result || project.outcome
              : project.result || project.outcome;
          const tags = (
            state.devView ? project.stack : project.plainStack || project.stack || []
          ).slice(0, 4);
          const liveUrl = isValidExternalUrl(project.links?.live) ? project.links.live : null;
          const repoUrl = isValidExternalUrl(project.links?.repo) ? project.links.repo : null;

          return `
            <article class="project-card" role="listitem" data-project-id="${esc(project.id)}">
              <div class="project-card-head">
                <h3 class="project-name">${esc(project.name)}</h3>
                <span class="project-meta">${esc(project.role)} · ${esc(project.year)}</span>
              </div>

              <p class="project-result">${esc(leadOutcome)}</p>

              <dl class="project-details">
                <div class="project-detail-row">
                  <dt>Problem</dt>
                  <dd>${esc(project.problem)}</dd>
                </div>
                <div class="project-detail-row">
                  <dt>What I did</dt>
                  <dd>${esc(project.whatIDid)}</dd>
                </div>
              </dl>

              <div class="project-card-foot">
                <ul class="tag-list" aria-label="Technologies used">
                  ${tags.map((t) => `<li class="tag">${esc(t)}</li>`).join("")}
                </ul>

                <div class="project-card-actions">
                  ${
                    liveUrl
                      ? `<a class="project-text-link" href="${esc(liveUrl)}" target="_blank" rel="noopener noreferrer">Live site</a>`
                      : ""
                  }
                  ${
                    repoUrl
                      ? `<a class="project-text-link" href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">Source</a>`
                      : ""
                  }
                  <a
                    class="btn"
                    href="#case-study/${esc(project.id)}"
                    data-open-case-study="${esc(project.id)}"
                  >Read case study <span class="btn-arrow" aria-hidden="true">&rarr;</span></a>
                </div>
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
 * Developer View Only: Interactive Stack Schema Map (hidden in recruiter view)
 */
export function renderStackSchema(data) {
  const mount = document.getElementById("stack-mount");
  if (!mount || !data?.stackSchema) return;

  const { stackSchema } = data;

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="stack-heading">Architecture &amp; Stack Map</h2>
        <p class="section-desc">${esc(stackSchema.description)}</p>
      </div>
    </div>

    <div class="schema-wrap">
      <div class="schema-toolbar">
        <span>${stackSchema.nodes.length} layers · ${stackSchema.edges.length} connections</span>
        <div id="schema-toolbar-action">
          <span>Select a layer or connection to trace dependencies</span>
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
                        <span class="schema-proj-label">Used in</span>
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
 * Updates active/connected/dimmed states in place without dropping keyboard focus.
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
          badgeText = "Both ways";
          badgeType = "both";
        } else if (isOut) {
          badgeText = "Connects to";
          badgeType = "out";
        } else if (isIn) {
          badgeText = "Depends on";
          badgeType = "in";
        }
      } else if (activeEdge) {
        if (activeEdge.from === id) {
          badgeText = "Source";
          badgeType = "out";
        } else if (activeEdge.to === id) {
          badgeText = "Target";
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
      actionEl.innerHTML = `<button type="button" class="schema-reset-btn" id="schema-reset">Clear selection</button>`;
      actionEl.querySelector("#schema-reset")?.addEventListener("click", () => {
        setState({ selectedSchemaNode: null, selectedSchemaEdge: null });
      });
    } else if (activeEdge) {
      actionEl.innerHTML = `<button type="button" class="schema-reset-btn" id="schema-reset">Clear selection</button>`;
      actionEl.querySelector("#schema-reset")?.addEventListener("click", () => {
        setState({ selectedSchemaNode: null, selectedSchemaEdge: null });
      });
    } else {
      actionEl.innerHTML = `<span>Select a layer or connection to trace dependencies</span>`;
    }
  }
}

/**
 * 3. Experience — Clean, scannable vertical timeline with 2-3 short bullets per role.
 */
export function renderExperience(data) {
  const mount = document.getElementById("experience-mount");
  if (!mount) return;

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="experience-heading">Experience</h2>
        <p class="section-desc">Work history across enterprise, retail, and public-sector web teams.</p>
      </div>
    </div>

    <ol class="timeline">
      ${data.experience
        .map((entry) => {
          const bullets = (entry.highlights || entry.changes?.map((c) => c.text) || []).slice(0, 3);
          return `
            <li class="timeline-item">
              <div class="timeline-marker" aria-hidden="true"></div>
              <div class="timeline-content">
                <div class="timeline-head">
                  <div>
                    <h3 class="timeline-role">${esc(entry.role)}</h3>
                    <p class="timeline-company">${esc(entry.company)} · ${esc(entry.location)}</p>
                  </div>
                  <span class="timeline-period">${esc(entry.period)}</span>
                </div>
                <ul class="timeline-bullets">
                  ${bullets.map((b) => `<li>${esc(b)}</li>`).join("")}
                </ul>
              </div>
            </li>
          `;
        })
        .join("")}
    </ol>
  `;
}

/**
 * 4. Contact — Direct email, LinkedIn, GitHub, and Resume download.
 */
export function renderContact(data) {
  const mount = document.getElementById("contact-mount");
  if (!mount) return;

  const { profile } = data;
  const email = profile.contact.email;
  const linkedin = profile.contact.linkedin;
  const github = profile.contact.github;

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="contact-heading">Contact</h2>
        <p class="section-desc">
          ${esc(profile.availability.detail)}. Reach out directly by email or LinkedIn — I reply within 24 hours.
        </p>
      </div>
    </div>

    <div class="contact-grid">
      <div class="contact-card contact-card-email">
        <div class="contact-card-top">
          <span class="contact-label contact-label-primary">Email · Fastest reply</span>
          <button
            type="button"
            class="btn copy-inline-btn"
            id="copy-direct-email"
            data-copy-default="Copy"
            aria-label="Copy email address"
          ><span class="copy-btn-label">Copy</span></button>
        </div>
        <a class="contact-value" href="mailto:${esc(email)}">${esc(email)}</a>
        <div id="contact-copy-fallback"></div>
      </div>

      <a
        class="contact-card contact-card-link"
        href="${esc(linkedin)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span class="contact-label">LinkedIn</span>
        <span class="contact-value">${esc(shortUrlLabel(linkedin))} <span aria-hidden="true">&nearr;</span></span>
      </a>

      <a
        class="contact-card contact-card-link"
        href="${esc(github)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span class="contact-label">GitHub</span>
        <span class="contact-value">${esc(shortUrlLabel(github))} <span aria-hidden="true">&nearr;</span></span>
      </a>

      <a
        class="contact-card contact-card-link"
        href="${esc(profile.resumeUrl)}"
        download="${esc(profile.resumeFilename)}"
      >
        <span class="contact-label">Resume</span>
        <span class="contact-value">Download Resume (PDF) <span aria-hidden="true">&darr;</span></span>
      </a>
    </div>
  `;

  const fallbackSlot = mount.querySelector("#contact-copy-fallback");
  mount.querySelector("#copy-direct-email")?.addEventListener("click", (e) => {
    copyWithFeedback(
      e.currentTarget,
      email,
      `Copied ${email} to clipboard`,
      fallbackSlot
    );
  });
}

/**
 * Renders the full recruiter-first scroll page.
 */
export function renderDefaultPage(data) {
  renderTopbar(data);
  renderHero(data);
  renderProjects(data);
  renderStackSchema(data);
  renderExperience(data);
  renderContact(data);
  initScrollSpy();
}
