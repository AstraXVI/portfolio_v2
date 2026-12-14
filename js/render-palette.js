import {
  state,
  setState,
  shortcutLabel,
  announceStatus,
  syncBackgroundInert,
  handleDialogFocusTrap,
} from "./store.js";
import { esc } from "./render-default.js";
import { openCaseStudy, closeCaseStudy } from "./render-case-study.js";

let query = "";
let selectedIndex = 0;
let lastFocusedEl = null;
let mobileMenuOpen = false;
let mobileMenuCloseTimer = null;
let resizeBound = false;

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
    }, 150);
  }
}

/**
 * Updates the active segment highlight inside the Developer toolbar without rebuilding DOM.
 */
export function syncAudienceSwitch(data, instant = false) {
  const switchEl = document.getElementById("audience-switch");
  const overlayEl = document.getElementById("audience-active-overlay");
  if (switchEl && overlayEl) {
    const buttons = Array.from(switchEl.querySelectorAll("[data-audience]"));
    let activeBtn = null;
    buttons.forEach((btn) => {
      const isActive = btn.getAttribute("data-audience") === state.audience;
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      if (isActive) activeBtn = btn;
    });

    if (activeBtn) {
      const totalW = overlayEl.offsetWidth || switchEl.clientWidth - 4;
      const left = Math.max(0, activeBtn.offsetLeft - 2);
      const right = Math.max(0, totalW - (left + activeBtn.offsetWidth));
      overlayEl.classList.toggle("is-instant", instant);
      overlayEl.style.clipPath = `inset(0 ${right}px 0 ${left}px round 4px)`;
      if (instant) {
        requestAnimationFrame(() => overlayEl.classList.remove("is-instant"));
      }
    }
  }

  const compactSelect = document.getElementById("audience-select-compact");
  if (compactSelect) compactSelect.value = state.audience;
}

/**
 * Renders the Developer View toolbar (hidden in the default recruiter-first view).
 * Holds the demoted advanced features: Audience toggle, Explore as system, Command Palette.
 */
export function renderDevToolbar(data) {
  const slot = document.getElementById("dev-toolbar-slot");
  if (!slot || !data?.audiences) return;

  if (!state.devView) {
    slot.hidden = true;
    slot.innerHTML = "";
    renderMobileNavPanel(data);
    return;
  }

  slot.hidden = false;

  if (slot.querySelector("#audience-switch")) {
    syncAudienceSwitch(data, false);
    renderMobileNavPanel(data);
    return;
  }

  const audienceKeys = Object.keys(data.audiences);

  slot.innerHTML = `
    <div class="container dev-toolbar-inner">
      <span class="dev-toolbar-tag">Developer view</span>

      <div class="dev-toolbar-controls">
        <div class="audience-switch" id="audience-switch" role="group" aria-label="Audience perspective">
          ${audienceKeys
            .map((key) => {
              const item = data.audiences[key];
              const active = state.audience === key;
              return `
                <button
                  type="button"
                  class="audience-btn"
                  data-audience="${esc(key)}"
                  aria-pressed="${active ? "true" : "false"}"
                >${esc(item.label)}</button>
              `;
            })
            .join("")}
          <div class="audience-active-overlay is-instant" id="audience-active-overlay" aria-hidden="true">
            ${audienceKeys
              .map((key) => `<span class="audience-active-label">${esc(data.audiences[key].label)}</span>`)
              .join("")}
          </div>
        </div>

        <div class="audience-select-wrap">
          <label class="sr-only" for="audience-select-compact">Audience view</label>
          <select class="audience-select" id="audience-select-compact" aria-label="Audience view">
            ${audienceKeys
              .map((key) => {
                const item = data.audiences[key];
                return `<option value="${esc(key)}" ${state.audience === key ? "selected" : ""}>${esc(item.label)}</option>`;
              })
              .join("")}
          </select>
        </div>

        <button
          type="button"
          class="btn dev-tool-btn"
          id="enter-system-btn"
        >Explore as system</button>

        <button
          type="button"
          class="btn dev-tool-btn"
          id="open-palette-btn"
          aria-label="Open command palette (${shortcutLabel})"
          aria-haspopup="dialog"
        >
          <span>Commands</span>
          <kbd class="kbd kbd-pointer-only">${shortcutLabel}</kbd>
        </button>

        <button
          type="button"
          class="btn btn-ghost dev-tool-btn"
          id="exit-dev-view-btn"
        >Exit</button>
      </div>
    </div>
  `;

  slot.querySelectorAll("[data-audience]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-audience");
      if (next && next !== state.audience) {
        setState({ audience: next });
        announceStatus(`Switched to ${data.audiences[next].label} perspective`);
      }
    });
  });

  slot.querySelector("#audience-select-compact")?.addEventListener("change", (e) => {
    const next = e.target.value;
    if (next && next !== state.audience) {
      setState({ audience: next });
      announceStatus(`Switched to ${data.audiences[next].label} perspective`);
    }
  });

  slot.querySelector("#enter-system-btn")?.addEventListener("click", () => {
    closeMobileMenu();
    setState({ mode: "system" });
    announceStatus("Switched to System Console");
  });

  slot.querySelector("#open-palette-btn")?.addEventListener("click", () => {
    openPalette({ instant: false });
  });

  slot.querySelector("#exit-dev-view-btn")?.addEventListener("click", () => {
    setState({
      devView: false,
      mode: "default",
      audience: "recruiter",
      selectedSchemaNode: null,
      selectedSchemaEdge: null,
    });
    announceStatus("Returned to standard view");
  });

  renderMobileNavPanel(data);
  requestAnimationFrame(() => syncAudienceSwitch(data, true));
  document.fonts?.ready?.then(() => syncAudienceSwitch(data, true));

  if (!resizeBound) {
    resizeBound = true;
    window.addEventListener("resize", () => {
      if (state.devView) syncAudienceSwitch(state.data, true);
    });
  }
}

/**
 * Simple mobile navigation drawer (no audience/mode clutter in default view).
 */
export function renderMobileNavPanel(data) {
  const panel = document.getElementById("mobile-nav-panel");
  if (!panel || !data) return;

  panel.innerHTML = `
    <nav class="mobile-nav-list" aria-label="Mobile navigation">
      <a class="mobile-nav-link" href="#projects" data-mobile-close>Projects</a>
      ${state.devView ? `<a class="mobile-nav-link" href="#stack" data-mobile-close>Stack Map</a>` : ""}
      <a class="mobile-nav-link" href="#experience" data-mobile-close>Experience</a>
      <a class="mobile-nav-link" href="#contact" data-mobile-close>Contact</a>
      <a
        class="btn btn-primary mobile-nav-cta"
        href="${esc(data.profile.resumeUrl)}"
        download="${esc(data.profile.resumeFilename)}"
        data-mobile-close
      >Download Resume</a>
      <button type="button" class="btn mobile-nav-theme" id="mobile-toggle-theme">
        Switch to ${state.theme === "dark" ? "light" : "dark"} theme
      </button>
    </nav>
  `;

  panel.querySelectorAll("[data-mobile-close]").forEach((link) => {
    link.addEventListener("click", closeMobileMenu);
  });

  panel.querySelector("#mobile-toggle-theme")?.addEventListener("click", () => {
    setState({ theme: state.theme === "dark" ? "light" : "dark" });
    renderMobileNavPanel(data);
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
}

/**
 * Builds searchable commands for the Command Palette (Ctrl/Cmd+K).
 */
function buildCommands(data) {
  if (!data) return [];

  const jumpToSection = (id, requireDevView = false) => {
    if (state.activeCaseStudyId) closeCaseStudy();
    const patch = {};
    if (state.mode !== "default") patch.mode = "default";
    if (requireDevView && !state.devView) patch.devView = true;
    if (Object.keys(patch).length) setState(patch);

    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    });
  };

  const navCommands = [
    {
      id: "nav-top",
      group: "Navigate",
      title: "Overview",
      sub: "Top of page and summary",
      meta: "Section",
      keywords: "hero top home summary overview",
      run: () => jumpToSection("top"),
    },
    {
      id: "nav-projects",
      group: "Navigate",
      title: "Selected Projects",
      sub: "Top 3 projects and results",
      meta: "Section",
      keywords: "projects work portfolio case study",
      run: () => jumpToSection("projects"),
    },
    {
      id: "nav-stack",
      group: "Navigate",
      title: "Architecture & Stack Map",
      sub: "Interactive technology dependency map (Developer view)",
      meta: "Developer",
      keywords: "stack tech skills schema architecture map",
      run: () => jumpToSection("stack", true),
    },
    {
      id: "nav-experience",
      group: "Navigate",
      title: "Experience",
      sub: "Work history timeline",
      meta: "Section",
      keywords: "experience jobs work history timeline",
      run: () => jumpToSection("experience"),
    },
    {
      id: "nav-contact",
      group: "Navigate",
      title: "Contact",
      sub: "Email, LinkedIn, GitHub, and resume",
      meta: "Section",
      keywords: "contact email linkedin github hire",
      run: () => jumpToSection("contact"),
    },
  ];

  const projectCommands = data.projects.map((p) => ({
    id: `proj-${p.id}`,
    group: "Project Details",
    title: `${p.name} — Technical Breakdown`,
    sub: p.result || p.outcome,
    meta: p.year,
    keywords: `${p.name} ${p.stack.join(" ")} ${p.role} case study erd teardown`,
    run: () => {
      openCaseStudy(p.id);
    },
  }));

  const audienceCommands = Object.entries(data.audiences || {}).map(
    ([key, cfg]) => ({
      id: `aud-${key}`,
      group: "Audience View",
      title: `Switch to ${cfg.label} view`,
      sub: cfg.heroNote,
      meta: state.audience === key ? "Active" : "View",
      keywords: `audience perspective ${cfg.label} ${key}`,
      run: () => {
        setState({ devView: true, audience: key });
        announceStatus(`Tailored for ${cfg.label}`);
      },
    })
  );

  const actionCommands = [
    {
      id: "act-dev-view",
      group: "Actions",
      title: state.devView ? "Exit Developer View" : "Enable Developer View",
      sub: state.devView
        ? "Return to the recruiter-first view"
        : "Unlock audience switcher, stack map, and system console",
      meta: "View",
      keywords: "developer view recruiter simple standard mode",
      run: () => {
        if (state.devView) {
          setState({
            devView: false,
            mode: "default",
            audience: "recruiter",
            selectedSchemaNode: null,
            selectedSchemaEdge: null,
          });
          announceStatus("Returned to standard view");
        } else {
          setState({ devView: true });
          announceStatus("Developer view enabled");
        }
      },
    },
    {
      id: "act-mode",
      group: "Actions",
      title:
        state.mode === "system"
          ? "Exit System Console"
          : "Explore as System (Admin Console)",
      sub:
        state.mode === "system"
          ? "Return to scrolling page"
          : "Sidebar, filterable projects table, and detail inspector",
      meta: "Console",
      keywords: "system admin console dashboard table mode explore",
      run: () => {
        if (state.activeCaseStudyId) closeCaseStudy();
        const next = state.mode === "system" ? "default" : "system";
        setState({ devView: true, mode: next });
        announceStatus(next === "system" ? "Switched to System Console" : "Exited System Console");
      },
    },
    {
      id: "act-theme",
      group: "Actions",
      title: `Switch to ${state.theme === "dark" ? "Light" : "Dark"} theme`,
      sub: "Toggle light and dark color appearance",
      meta: "Theme",
      keywords: "theme dark light mode color",
      run: () => {
        const next = state.theme === "dark" ? "light" : "dark";
        setState({ theme: next });
        announceStatus(`Theme set to ${next}`);
      },
    },
    {
      id: "act-email",
      group: "Actions",
      title: "Copy email address",
      sub: data.profile.contact.email,
      meta: "Copy",
      keywords: "copy email mail contact",
      run: async () => {
        try {
          await navigator.clipboard.writeText(data.profile.contact.email);
          announceStatus(`Copied ${data.profile.contact.email}`);
        } catch (_) {
          window.location.href = `mailto:${data.profile.contact.email}`;
        }
      },
    },
    {
      id: "act-resume",
      group: "Actions",
      title: "Download Resume (PDF)",
      sub: data.profile.resumeFilename || "Resume.pdf",
      meta: "PDF",
      keywords: "resume cv pdf download open",
      run: () => {
        const a = document.createElement("a");
        a.href = data.profile.resumeUrl;
        a.download = data.profile.resumeFilename || "Resume.pdf";
        document.body.appendChild(a);
        a.click();
        a.remove();
      },
    },
  ];

  return [
    ...navCommands,
    ...projectCommands,
    ...audienceCommands,
    ...actionCommands,
  ];
}

function getFilteredCommands() {
  const all = buildCommands(state.data);
  const q = query.trim().toLowerCase();
  if (!q) return all;

  return all.filter((cmd) => {
    const haystack = `${cmd.title} ${cmd.sub} ${cmd.group} ${cmd.keywords || ""}`.toLowerCase();
    return q.split(/\s+/).every((term) => haystack.includes(term));
  });
}

function ensurePaletteDom() {
  let backdrop = document.getElementById("palette-backdrop");
  if (backdrop) return backdrop;

  const mount = document.getElementById("overlays-mount") || document.body;
  backdrop = document.createElement("div");
  backdrop.id = "palette-backdrop";
  backdrop.className = "palette-backdrop";
  backdrop.setAttribute("aria-hidden", "true");

  backdrop.innerHTML = `
    <div
      class="palette-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div class="palette-input-row">
        <svg class="palette-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8"></circle>
          <path d="m21 21-4.3-4.3"></path>
        </svg>
        <input
          type="text"
          id="palette-input"
          class="palette-input"
          aria-label="Search commands"
          placeholder="Search sections, projects, or views"
          autocomplete="off"
          autocapitalize="none"
          autocorrect="off"
          enterkeyhint="search"
          spellcheck="false"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
        >
        <button type="button" class="btn btn-ghost palette-close-btn" id="palette-close-btn" aria-label="Close command palette">
          Close
        </button>
      </div>
      <div class="palette-results" id="palette-results" role="listbox"></div>
      <div class="palette-footer">
        <div class="palette-hints">
          <span><kbd class="kbd">&uarr;</kbd><kbd class="kbd">&darr;</kbd> Move</span>
          <span><kbd class="kbd">&crarr;</kbd> Open</span>
        </div>
        <span id="palette-count"></span>
      </div>
    </div>
  `;

  mount.appendChild(backdrop);

  const dialog = backdrop.querySelector(".palette-dialog");
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closePalette();
  });

  backdrop.querySelector("#palette-close-btn")?.addEventListener("click", closePalette);

  dialog.addEventListener("keydown", (e) => {
    if (state.paletteOpen) handleDialogFocusTrap(dialog, e);
  });

  const input = backdrop.querySelector("#palette-input");
  input.addEventListener("input", (e) => {
    query = e.target.value;
    selectedIndex = 0;
    renderPaletteList();
  });

  input.addEventListener("keydown", (e) => {
    const items = getFilteredCommands();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (items.length) {
        selectedIndex = (selectedIndex + 1) % items.length;
        syncPaletteSelection(items, true);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length) {
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
        syncPaletteSelection(items, true);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = items[selectedIndex];
      if (target) executeCommand(target);
    }
  });

  return backdrop;
}

function syncPaletteSelection(items, shouldScroll) {
  const resultsEl = document.getElementById("palette-results");
  const inputEl = document.getElementById("palette-input");
  if (!resultsEl) return;

  resultsEl.querySelectorAll("[data-pal-idx]").forEach((btn) => {
    const idx = Number(btn.getAttribute("data-pal-idx"));
    const isSel = idx === selectedIndex;
    btn.classList.toggle("is-selected", isSel);
    btn.setAttribute("aria-selected", isSel ? "true" : "false");
    if (isSel && shouldScroll) {
      btn.scrollIntoView({ block: "nearest" });
    }
  });

  const activeCmd = items[selectedIndex];
  if (activeCmd && inputEl) {
    inputEl.setAttribute("aria-activedescendant", `pal-opt-${activeCmd.id}`);
  }
}

function renderPaletteList() {
  const resultsEl = document.getElementById("palette-results");
  const countEl = document.getElementById("palette-count");
  const inputEl = document.getElementById("palette-input");
  if (!resultsEl) return;

  const items = getFilteredCommands();
  if (countEl) {
    countEl.textContent = `${items.length} option${items.length === 1 ? "" : "s"}`;
  }

  if (!items.length) {
    resultsEl.innerHTML = `
      <div class="palette-empty">
        <span>No matches for "${esc(query)}".</span>
        <button type="button" class="btn" id="palette-clear-btn">Clear search</button>
      </div>
    `;
    inputEl?.removeAttribute("aria-activedescendant");
    resultsEl.querySelector("#palette-clear-btn")?.addEventListener("click", () => {
      query = "";
      selectedIndex = 0;
      if (inputEl) {
        inputEl.value = "";
        inputEl.focus();
      }
      renderPaletteList();
    });
    return;
  }

  if (selectedIndex >= items.length) selectedIndex = 0;

  const groups = new Map();
  items.forEach((cmd, idx) => {
    if (!groups.has(cmd.group)) groups.set(cmd.group, []);
    groups.get(cmd.group).push({ cmd, idx });
  });

  let html = "";
  for (const [groupName, entries] of groups.entries()) {
    html += `<div class="palette-group-label">${esc(groupName)}</div>`;
    for (const { cmd, idx } of entries) {
      const isSelected = idx === selectedIndex;
      html += `
        <button
          type="button"
          tabindex="-1"
          id="pal-opt-${esc(cmd.id)}"
          class="palette-item ${isSelected ? "is-selected" : ""}"
          role="option"
          aria-selected="${isSelected ? "true" : "false"}"
          data-pal-idx="${idx}"
        >
          <span class="palette-item-main">
            <span class="palette-item-title">${esc(cmd.title)}</span>
            <span class="palette-item-sub">${esc(cmd.sub)}</span>
          </span>
          <span class="palette-item-meta">${esc(cmd.meta)}</span>
        </button>
      `;
    }
  }

  resultsEl.innerHTML = html;
  syncPaletteSelection(items, false);

  resultsEl.querySelectorAll("[data-pal-idx]").forEach((btn) => {
    btn.addEventListener("mouseenter", () => {
      const idx = Number(btn.getAttribute("data-pal-idx"));
      if (idx !== selectedIndex) {
        selectedIndex = idx;
        syncPaletteSelection(items, false);
      }
    });
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-pal-idx"));
      const cmd = items[idx];
      if (cmd) executeCommand(cmd);
    });
  });
}

function executeCommand(cmd) {
  closePalette();
  cmd.run();
}

export function openPalette({ instant = false } = {}) {
  if (state.paletteOpen) return;
  closeMobileMenu();
  const backdrop = ensurePaletteDom();
  lastFocusedEl = document.activeElement;
  state.paletteOpen = true;
  query = "";
  selectedIndex = 0;

  const input = backdrop.querySelector("#palette-input");
  input.value = "";
  renderPaletteList();

  backdrop.classList.toggle("is-instant", Boolean(instant));
  backdrop.classList.add("is-open");
  backdrop.setAttribute("aria-hidden", "false");
  syncBackgroundInert();
  requestAnimationFrame(() => input.focus());
}

export function closePalette({ instant = false } = {}) {
  if (!state.paletteOpen) return;
  const backdrop = document.getElementById("palette-backdrop");
  if (!backdrop) return;
  state.paletteOpen = false;
  backdrop.classList.toggle("is-instant", Boolean(instant));
  backdrop.classList.remove("is-open");
  backdrop.setAttribute("aria-hidden", "true");
  syncBackgroundInert();
  if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
    lastFocusedEl.focus();
  }
}

export function bindPaletteShortcut() {
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (state.paletteOpen) {
        closePalette({ instant: true });
      } else {
        openPalette({ instant: true });
      }
    } else if (e.key === "Escape") {
      if (state.paletteOpen) {
        e.preventDefault();
        closePalette({ instant: true });
      } else if (mobileMenuOpen) {
        e.preventDefault();
        closeMobileMenu();
      }
    }
  });
}
