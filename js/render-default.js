import { state, setState } from "./store.js";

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
 * Guards against empty strings or non-HTTP(S) URLs.
 */
export function isValidExternalUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

/**
 * Shortens a URL for clean display (e.g. "github.com/AstraXVI").
 */
function shortUrlLabel(url) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`;
  } catch (_) {
    return url;
  }
}

/* --------------------------------------------------------------------------
   Toast Notification (hover-pausing & tab-visibility-aware)
   -------------------------------------------------------------------------- */
let toastTimer = null;
let toastRemaining = 0;
let toastStartedAt = 0;
let toastHovered = false;
let toastVisibilityBound = false;

function scheduleToastHide() {
  clearTimeout(toastTimer);
  if (toastHovered || document.hidden || toastRemaining <= 0) return;
  toastStartedAt = Date.now();
  toastTimer = setTimeout(() => {
    const toast = document.getElementById("app-toast");
    toast?.classList.remove("is-visible");
    toastRemaining = 0;
  }, toastRemaining);
}

function pauseToastHide() {
  if (!toastTimer) return;
  clearTimeout(toastTimer);
  toastTimer = null;
  toastRemaining = Math.max(0, toastRemaining - (Date.now() - toastStartedAt));
}

export function showToast(message, duration = 2400) {
  let toast = document.getElementById("app-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "app-toast";
    toast.className = "toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.addEventListener("mouseenter", () => {
      toastHovered = true;
      pauseToastHide();
    });
    toast.addEventListener("mouseleave", () => {
      toastHovered = false;
      scheduleToastHide();
    });
    document.body.appendChild(toast);
  }
  if (!toastVisibilityBound) {
    toastVisibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pauseToastHide();
      else scheduleToastHide();
    });
  }
  toast.textContent = message;
  toast.classList.add("is-visible");
  toastRemaining = duration;
  scheduleToastHide();
}

/**
 * Copies text to clipboard with blur-masked label swap and toast confirmation.
 */
export async function copyWithFeedback(btn, text, toastMessage) {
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
    showToast("Copy unavailable — use the email link directly");
    return false;
  }
}

/* --------------------------------------------------------------------------
   Mobile Navigation Menu
   -------------------------------------------------------------------------- */
let mobileMenuOpen = false;
let mobileMenuCloseTimer = null;

export function closeMobileMenu() {
  if (!mobileMenuOpen) return;
  mobileMenuOpen = false;
  const panel = document.getElementById("mobile-nav-panel");
  const btn = document.getElementById("mobile-menu-btn");
  if (btn) {
    btn.setAttribute("aria-expanded", "false");
    btn.textContent = "Menu";
  }
  if (panel) {
    panel.classList.remove("is-open");
    clearTimeout(mobileMenuCloseTimer);
    mobileMenuCloseTimer = setTimeout(() => {
      if (!mobileMenuOpen) panel.hidden = true;
    }, 140);
  }
}

export function renderMobileNavPanel(data) {
  const panel = document.getElementById("mobile-nav-panel");
  if (!panel || !data) return;

  const { profile } = data;

  panel.innerHTML = `
    <div class="mobile-nav-group">
      <div class="mobile-nav-links">
        <a class="btn" href="#projects" data-mobile-close>Projects</a>
        <a class="btn" href="#skills" data-mobile-close>Skills</a>
        <a class="btn" href="#experience" data-mobile-close>Experience</a>
        <a class="btn" href="#contact" data-mobile-close>Contact</a>
      </div>
    </div>

    <div class="mobile-nav-group">
      <div class="mobile-nav-row">
        <a class="btn btn-primary" href="mailto:${esc(profile.contact.email)}" data-mobile-close>Email me</a>
        <a class="btn" href="${esc(profile.contact.linkedin)}" target="_blank" rel="noopener noreferrer" data-mobile-close>LinkedIn &nearr;</a>
        <a class="btn" href="${esc(profile.contact.github)}" target="_blank" rel="noopener noreferrer" data-mobile-close>GitHub &nearr;</a>
        <button type="button" class="btn" id="mobile-toggle-theme">
          Theme: ${state.theme === "dark" ? "Dark" : "Light"}
        </button>
      </div>
    </div>
  `;

  panel.querySelectorAll("[data-mobile-close]").forEach((link) => {
    link.addEventListener("click", closeMobileMenu);
  });

  panel.querySelector("#mobile-toggle-theme")?.addEventListener("click", () => {
    setState({ theme: state.theme === "dark" ? "light" : "dark" });
  });
}

export function bindMobileMenuToggle() {
  const btn = document.getElementById("mobile-menu-btn");
  const panel = document.getElementById("mobile-nav-panel");

  btn?.addEventListener("click", () => {
    if (mobileMenuOpen) {
      closeMobileMenu();
      return;
    }
    mobileMenuOpen = true;
    clearTimeout(mobileMenuCloseTimer);
    if (panel) {
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add("is-open"));
    }
    btn.setAttribute("aria-expanded", "true");
    btn.textContent = "Close";
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mobileMenuOpen) {
      e.preventDefault();
      closeMobileMenu();
      btn?.focus();
    }
  });
}

/* --------------------------------------------------------------------------
   Scroll Progress & Section Scroll-Spy
   -------------------------------------------------------------------------- */
let scrollNavBound = false;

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

/* --------------------------------------------------------------------------
   1. Sticky Top Bar & Footer Identity
   -------------------------------------------------------------------------- */
export function renderTopbar(data) {
  const { profile } = data;
  const brandEl = document.getElementById("brand-name");
  const statusEl = document.getElementById("availability-text");
  const pillEl = document.getElementById("availability-pill");
  const resumeEl = document.getElementById("resume-link");
  const footerEl = document.getElementById("footer-identity");
  const footerEmailEl = document.getElementById("footer-email-link");
  const footerLinkedinEl = document.getElementById("footer-linkedin-link");
  const footerGithubEl = document.getElementById("footer-github-link");

  if (brandEl) brandEl.textContent = profile.name;
  if (statusEl) statusEl.textContent = profile.availability.status;
  if (pillEl) pillEl.title = profile.availability.detail;
  if (resumeEl) resumeEl.href = profile.resumeUrl;

  if (footerEl) {
    footerEl.textContent = `${profile.name} · ${profile.title} · ${profile.location}`;
  }
  if (footerEmailEl) footerEmailEl.href = `mailto:${profile.contact.email}`;
  if (footerLinkedinEl) footerLinkedinEl.href = profile.contact.linkedin;
  if (footerGithubEl) footerGithubEl.href = profile.contact.github;

  document.title = `${profile.name} — ${profile.title}`;
  syncThemeIcon();
  renderMobileNavPanel(data);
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

/* --------------------------------------------------------------------------
   2. Hero (10-Second Clarity: Who I Am, Target Role, Immediate Contact)
   -------------------------------------------------------------------------- */
export function renderHero(data) {
  const mount = document.getElementById("hero-mount");
  if (!mount) return;

  const { profile } = data;
  mount.classList.add("hero-enter");

  mount.innerHTML = `
    <div class="hero-status-row">
      <span class="status-pill hero-status-mobile">
        <span class="status-dot" aria-hidden="true"></span>
        <span>${esc(profile.availability.status)}</span>
      </span>
      <span class="hero-location">${esc(profile.targetRole)} · ${esc(profile.location)}</span>
    </div>

    <h1 class="hero-title" id="hero-heading">${esc(profile.headline)}</h1>
    <p class="hero-summary">${esc(profile.summary)}</p>

    <div class="hero-ctas">
      <a class="btn btn-primary btn-lg" href="mailto:${esc(profile.contact.email)}">Email me</a>
      <a class="btn btn-lg" href="${esc(profile.resumeUrl)}" target="_blank" rel="noopener noreferrer">Resume (PDF)</a>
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

  mount.querySelector("#hero-copy-email")?.addEventListener("click", (e) => {
    copyWithFeedback(
      e.currentTarget,
      profile.contact.email,
      `Copied ${profile.contact.email}`
    );
  });
}

/* --------------------------------------------------------------------------
   3. Selected Projects
   -------------------------------------------------------------------------- */
export function renderProjects(data) {
  const mount = document.getElementById("projects-mount");
  if (!mount) return;

  const projects = data.projects || [];

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="projects-heading">Selected Projects</h2>
        <p class="section-desc">
          Web applications and tools I have built. Open any project for architecture details and technical decisions.
        </p>
      </div>
    </div>

    <div class="project-list" role="list">
      ${projects
        .map((project, idx) => {
          const liveUrl = isValidExternalUrl(project.links?.live) ? project.links.live : null;
          const repoUrl = isValidExternalUrl(project.links?.repo) ? project.links.repo : null;
          const hasExtLinks = Boolean(liveUrl || repoUrl);
          const indexLabel = String(idx + 1).padStart(2, "0");

          return `
            <article class="project-row" role="listitem" data-project-id="${esc(project.id)}">
              <div class="project-index">
                <span class="project-code">${esc(indexLabel)}</span>
                <span class="project-year">${esc(project.year)}</span>
              </div>

              <div class="project-main">
                <div class="project-head">
                  <h3 class="project-name">${esc(project.name)}</h3>
                  <span class="project-role">${esc(project.role)}</span>
                  ${
                    project.status
                      ? `<span class="project-status ${project.status === "Production" ? "is-prod" : ""}">${esc(project.status)}</span>`
                      : ""
                  }
                </div>
                <p class="project-outcome">${esc(project.outcome)}</p>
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
                  View case study <span class="case-study-arrow" aria-hidden="true">&rarr;</span>
                </a>
                ${
                  hasExtLinks
                    ? `<div class="project-ext-links">
                        ${liveUrl ? `<a href="${esc(liveUrl)}" target="_blank" rel="noopener noreferrer">Live &nearr;</a>` : ""}
                        ${repoUrl ? `<a href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">Code &nearr;</a>` : ""}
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

/* --------------------------------------------------------------------------
   4. Skills & Tech Stack (Scannable 2x2 Grid — No Click-to-Trace Puzzle)
   -------------------------------------------------------------------------- */
const SKILL_KEYWORDS = {
  ui: ["html", "css", "js", "javascript", "typescript", "react", "jquery", "design", "tailwind", "vue", "frontend"],
  api: ["go", "node", "laravel", "php", "rest", "api", "sse", "sap", "graphql", "http", "queue"],
  data: ["postgres", "postgresql", "mysql", "sql", "redis", "sqlite", "database", "migration"],
  infra: ["docker", "linux", "github actions", "ci", "playwright", "test", "aws", "nginx"],
};

function getProjectsForSkillGroup(group, projects = []) {
  const itemTokens = group.items
    .flatMap((i) => i.name.toLowerCase().split(/[\s/,&]+/))
    .filter((t) => t.length >= 2);
  const extraTokens = SKILL_KEYWORDS[group.id] || [];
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

export function renderSkills(data) {
  const mount = document.getElementById("skills-mount");
  if (!mount) return;

  const groups = data.skills || [];

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="skills-heading">Skills &amp; Tech Stack</h2>
        <p class="section-desc">
          Core technologies grouped by how I use them in production.
        </p>
      </div>
    </div>

    <div class="skills-grid">
      ${groups
        .map((group) => {
          const matchedProjects = getProjectsForSkillGroup(group, data.projects);
          return `
            <article class="skill-card">
              <div class="skill-card-head">
                <h3 class="skill-card-title">${esc(group.title)}</h3>
              </div>
              <ul class="skill-items">
                ${group.items
                  .map(
                    (item) => `
                    <li class="skill-item">
                      <span class="skill-name">${esc(item.name)}</span>
                      <span class="skill-role">${esc(item.role)}</span>
                    </li>
                  `
                  )
                  .join("")}
              </ul>
              ${
                matchedProjects.length
                  ? `<div class="skill-projects">
                      <span class="skill-proj-label">Used in</span>
                      <div class="skill-proj-links">
                        ${matchedProjects
                          .map(
                            (p) =>
                              `<a class="skill-proj-pill" href="#case-study/${esc(p.id)}" data-open-case-study="${esc(p.id)}">${esc(p.name)}</a>`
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
  `;
}

/* --------------------------------------------------------------------------
   5. Experience (Clean Reverse-Chronological Timeline)
   -------------------------------------------------------------------------- */
export function renderExperience(data) {
  const mount = document.getElementById("experience-mount");
  if (!mount) return;

  const entries = data.experience || [];

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="experience-heading">Experience</h2>
        <p class="section-desc">
          Work history and key production contributions.
        </p>
      </div>
    </div>

    <div class="experience-list">
      ${entries
        .map(
          (entry) => `
          <article class="exp-entry">
            <div class="exp-meta">
              <div class="exp-period-row">
                <span class="exp-period">${esc(entry.period)}</span>
                ${entry.current ? `<span class="exp-badge-current">Current</span>` : ""}
              </div>
              <span class="exp-location">${esc(entry.location)}</span>
            </div>

            <div class="exp-body">
              <h3 class="exp-role">${esc(entry.role)}</h3>
              <p class="exp-company">${esc(entry.company)}</p>
              <ul class="exp-highlights">
                ${(entry.highlights || [])
                  .map((text) => `<li>${esc(text)}</li>`)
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

/* --------------------------------------------------------------------------
   6. Contact (Direct, Frictionless Channels — Zero Fake Ticket Forms)
   -------------------------------------------------------------------------- */
export function renderContact(data) {
  const mount = document.getElementById("contact-mount");
  if (!mount) return;

  const { profile } = data;

  mount.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title" id="contact-heading">Get in Touch</h2>
        <p class="section-desc">
          ${esc(profile.availability.detail)}. ${esc(profile.contact.responseTime || "Replies within 24 hours")}.
        </p>
      </div>
    </div>

    <div class="contact-layout">
      <div class="contact-primary-card">
        <div class="contact-primary-eyebrow">Fastest way to reach me</div>
        <a class="contact-email-display" href="mailto:${esc(profile.contact.email)}">
          ${esc(profile.contact.email)}
        </a>
        <p class="contact-primary-note">
          Send a quick note about the role, team, or project—no forms required.
        </p>
        <div class="contact-primary-actions">
          <a class="btn btn-primary btn-lg" href="mailto:${esc(profile.contact.email)}">Send an email</a>
          <button
            type="button"
            class="btn btn-lg"
            id="copy-direct-email"
            data-copy-default="Copy email"
            aria-label="Copy email address"
          ><span class="copy-btn-label">Copy email</span></button>
        </div>
      </div>

      <aside class="contact-aside" aria-label="Other contact links">
        <h3 class="aside-title">Links &amp; Resume</h3>
        <ul class="channel-list">
          <li class="channel-item">
            <span class="channel-label">LinkedIn</span>
            <a class="channel-link" href="${esc(profile.contact.linkedin)}" target="_blank" rel="noopener noreferrer">
              ${esc(shortUrlLabel(profile.contact.linkedin))} &nearr;
            </a>
          </li>
          <li class="channel-item">
            <span class="channel-label">GitHub</span>
            <a class="channel-link" href="${esc(profile.contact.github)}" target="_blank" rel="noopener noreferrer">
              ${esc(shortUrlLabel(profile.contact.github))} &nearr;
            </a>
          </li>
          <li class="channel-item">
            <span class="channel-label">Resume</span>
            <a class="channel-link" href="${esc(profile.resumeUrl)}" download="${esc(profile.resumeFilename)}">
              Download PDF
            </a>
          </li>
          <li class="channel-item">
            <span class="channel-label">Location</span>
            <span class="channel-value">${esc(profile.location)}</span>
          </li>
        </ul>
      </aside>
    </div>
  `;

  mount.querySelector("#copy-direct-email")?.addEventListener("click", (e) => {
    copyWithFeedback(
      e.currentTarget,
      profile.contact.email,
      `Copied ${profile.contact.email}`
    );
  });
}

/**
 * Renders the full portfolio page.
 */
export function renderDefaultPage(data) {
  renderTopbar(data);
  renderHero(data);
  renderProjects(data);
  renderSkills(data);
  renderExperience(data);
  renderContact(data);
  initScrollNavigation();
}
