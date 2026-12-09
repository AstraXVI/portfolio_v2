import { state, setState } from "./store.js";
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
 * Renders the sticky topbar identity, availability, and resume link.
 */
export function renderTopbar(data) {
  const { profile } = data;
  const brandEl = document.getElementById("brand-name");
  const statusEl = document.getElementById("availability-text");
  const pillEl = document.getElementById("availability-pill");
  const resumeEl = document.getElementById("resume-link");
  const footerEl = document.getElementById("footer-identity");

  if (brandEl) brandEl.textContent = profile.name;
  if (statusEl) statusEl.textContent = profile.availability.status;
  if (pillEl) pillEl.title = profile.availability.detail;
  if (resumeEl) {
    resumeEl.href = profile.resumeUrl;
  }
  if (footerEl) {
    footerEl.textContent = `${profile.name} · ${profile.title} · ${profile.location}`;
  }

  document.title = `${profile.name} — ${profile.title}`;
  syncThemeIcon();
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
          const hasExtLinks = Boolean(project.links?.live || project.links?.repo);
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
                        ${project.links?.live ? `<a href="${esc(project.links.live)}" target="_blank" rel="noopener noreferrer">Live</a>` : ""}
                        ${project.links?.repo ? `<a href="${esc(project.links.repo)}" target="_blank" rel="noopener noreferrer">Repo</a>` : ""}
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
          <span>Select any entity to trace dependencies</span>
        </div>
      </div>

      <div class="schema-canvas">
        <div class="schema-grid">
          ${stackSchema.nodes
            .map(
              (node) => `
              <article class="schema-node" data-schema-card="${esc(node.id)}">
                <button
                  type="button"
                  class="schema-node-btn"
                  data-schema-node="${esc(node.id)}"
                  aria-pressed="false"
                >
                  <span class="schema-node-layer">${esc(node.layer)}</span>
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
              </article>
            `
            )
            .join("")}
        </div>

        <div class="schema-edges" aria-label="Layer relationships">
          ${stackSchema.edges
            .map(
              (edge) => `
              <span class="edge-chip" data-edge-from="${esc(edge.from)}" data-edge-to="${esc(edge.to)}">
                <span>${esc(edge.from.toUpperCase())}</span>
                <span aria-hidden="true">&rarr;</span>
                <span>${esc(edge.to.toUpperCase())}</span>
                <span class="edge-chip-label">(${esc(edge.label)})</span>
              </span>
            `
            )
            .join("")}
        </div>
      </div>
    </div>
  `;

  mount.querySelectorAll("[data-schema-node]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-schema-node");
      setState({ selectedSchemaNode: state.selectedSchemaNode === id ? null : id });
    });
  });

  updateStackSchemaSelection(data);
}

/**
 * Patches active/connected/dimmed states in place without rebuilding DOM or dropping focus.
 */
export function updateStackSchemaSelection(data) {
  const mount = document.getElementById("stack-mount");
  if (!mount || !data?.stackSchema) return;

  const { stackSchema } = data;
  const activeId = state.selectedSchemaNode;

  const connectedIds = new Set();
  if (activeId) {
    connectedIds.add(activeId);
    for (const edge of stackSchema.edges) {
      if (edge.from === activeId) connectedIds.add(edge.to);
      if (edge.to === activeId) connectedIds.add(edge.from);
    }
  }

  mount.querySelectorAll("[data-schema-card]").forEach((card) => {
    const id = card.getAttribute("data-schema-card");
    const isActive = activeId === id;
    const isConnected = Boolean(activeId && !isActive && connectedIds.has(id));
    const isDimmed = Boolean(activeId && !connectedIds.has(id));

    card.classList.toggle("is-active", isActive);
    card.classList.toggle("is-connected", isConnected);
    card.classList.toggle("is-dimmed", isDimmed);

    const btn = card.querySelector("[data-schema-node]");
    if (btn) btn.setAttribute("aria-pressed", isActive ? "true" : "false");
  });

  mount.querySelectorAll(".edge-chip").forEach((chip) => {
    const from = chip.getAttribute("data-edge-from");
    const to = chip.getAttribute("data-edge-to");
    const isHit = Boolean(activeId && (from === activeId || to === activeId));
    chip.classList.toggle("is-highlighted", isHit);
  });

  const actionEl = mount.querySelector("#schema-toolbar-action");
  if (actionEl) {
    if (activeId) {
      actionEl.innerHTML = `<button type="button" class="schema-reset-btn" id="schema-reset">Clear focus (${esc(activeId.toUpperCase())})</button>`;
      actionEl.querySelector("#schema-reset")?.addEventListener("click", () => {
        setState({ selectedSchemaNode: null });
      });
    } else {
      actionEl.innerHTML = `<span>Select any entity to trace dependencies</span>`;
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

/**
 * 6. Contact: "New Request" Ticket
 */
export function renderContact(data) {
  const mount = document.getElementById("contact-mount");
  if (!mount) return;

  const { profile, ticketOptions } = data;
  const ticketRef = `REQ-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 899))}`;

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
          <span id="ticket-status-label">Status: Draft</span>
        </div>

        <form class="ticket-form" id="request-ticket-form" novalidate>
          <fieldset class="field-group">
            <legend class="field-label">Request type</legend>
            <div class="radio-row">
              ${ticketOptions.types
                .map(
                  (type, i) => `
                  <label class="radio-pill">
                    <input type="radio" name="type" value="${esc(type)}" ${i === 0 ? "checked" : ""}>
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
                  .map((b) => `<option value="${esc(b)}">${esc(b)}</option>`)
                  .join("")}
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" for="ticket-timeline">Timeline</label>
              <select class="select" id="ticket-timeline" name="timeline">
                ${ticketOptions.timelines
                  .map((t) => `<option value="${esc(t)}">${esc(t)}</option>`)
                  .join("")}
              </select>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field-group">
              <label class="field-label" for="ticket-name">Your name *</label>
              <input class="input" id="ticket-name" name="name" type="text" required placeholder="Alex Rivera" autocomplete="name" enterkeyhint="next" aria-describedby="err-ticket-name">
              <p class="field-error" id="err-ticket-name" role="alert" hidden></p>
            </div>

            <div class="field-group">
              <label class="field-label" for="ticket-email">Email *</label>
              <input class="input" id="ticket-email" name="email" type="email" required placeholder="alex@company.example" autocomplete="email" autocapitalize="none" enterkeyhint="next" aria-describedby="err-ticket-email">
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
            ></textarea>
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
          <li class="channel-item">
            <span class="channel-label">Email</span>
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

  // Sync budget default sensibly when switching Request Type
  form?.querySelectorAll('input[name="type"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      resetStagedState();
      if (!budgetSelect) return;
      const val = radio.value;
      if (val === "Full-time role") {
        budgetSelect.value = "Not applicable (Full-time)";
      } else if (budgetSelect.value === "Not applicable (Full-time)") {
        budgetSelect.value = "To be scoped";
      }
    });
  });

  form?.querySelectorAll("input, select, textarea").forEach((el) => {
    el.addEventListener("input", () => {
      resetStagedState();
      if (el.id && ["ticket-name", "ticket-email", "ticket-message"].includes(el.id)) {
        setFieldError(el.id, `err-${el.id}`, "");
      }
    });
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
          <button type="button" class="btn" id="copy-ticket-btn"><span class="copy-btn-label">Copy request text</span></button>
        </div>
        <div id="copy-fallback-slot"></div>
      </div>
    `;

    const copyBtn = feedbackSlot.querySelector("#copy-ticket-btn");
    const copyLabel = copyBtn?.querySelector(".copy-btn-label");
    const fallbackSlot = feedbackSlot.querySelector("#copy-fallback-slot");

    const swapCopyLabel = (nextText) => {
      if (!copyLabel || !copyLabel.isConnected) return;
      copyLabel.classList.add("is-swapping");
      setTimeout(() => {
        if (!copyLabel.isConnected) return;
        copyLabel.textContent = nextText;
        copyLabel.classList.remove("is-swapping");
      }, 90);
    };

    copyBtn?.addEventListener("click", async () => {
      const fullText = `${subject}\n\n${body}`;
      try {
        await navigator.clipboard.writeText(fullText);
        swapCopyLabel("Copied");
        showToast("Request text copied to clipboard");
        setTimeout(() => swapCopyLabel("Copy request text"), 2000);
      } catch (_) {
        if (fallbackSlot) {
          fallbackSlot.innerHTML = `<textarea readonly class="copy-fallback-box" aria-label="Copyable request text">${esc(fullText)}</textarea>`;
          const ta = fallbackSlot.querySelector("textarea");
          ta?.focus();
          ta?.select();
        }
      }
    });
  });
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
}
