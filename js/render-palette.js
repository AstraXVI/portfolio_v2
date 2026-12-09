import {
  state,
  setState,
  shortcutLabel,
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

// Sonner-inspired toast timer state (pauses on hover & when browser tab is hidden)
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

/**
 * Updates Emil's clip-path active tab indicator smoothly without rebuilding DOM.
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
      overlayEl.style.clipPath = `inset(0 ${right}px 0 ${left}px round 3px)`;
      if (instant) {
        requestAnimationFrame(() => overlayEl.classList.remove("is-instant"));
      }
    }
  }

  const tabletSelect = document.getElementById("audience-select-tablet");
  if (tabletSelect) tabletSelect.value = state.audience;

  renderMobileNavPanel(data);
}

/**
 * Renders desktop Top Bar controls + responsive Mobile Menu Panel once,
 * then updates clip-path indicator in place for interruptible tab glides.
 */
export function renderTopbarControls(data) {
  const slot = document.getElementById("topbar-controls-slot");
  if (!slot || !data?.audiences) return;

  if (slot.querySelector("#audience-switch")) {
    syncAudienceSwitch(data, false);
    return;
  }

  const audienceKeys = Object.keys(data.audiences);

  slot.className = "topbar-controls";
  slot.innerHTML = `
    <div class="audience-switch" id="audience-switch" role="group" aria-label="View tailored for audience">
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
      <label class="sr-only" for="audience-select-tablet">Audience view</label>
      <select class="audience-select" id="audience-select-tablet" aria-label="Audience view">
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
      class="btn palette-trigger"
      id="enter-system-btn"
      title="Explore portfolio as an admin system console"
    >
      <span>System</span>
    </button>

    <button
      type="button"
      class="btn palette-trigger"
      id="open-palette-btn"
      aria-label="Open command palette (${shortcutLabel})"
      aria-haspopup="dialog"
    >
      <span class="palette-trigger-label">Jump</span>
      <kbd class="kbd">${shortcutLabel}</kbd>
    </button>
  `;

  slot.querySelectorAll("[data-audience]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-audience");
      if (next && next !== state.audience) {
        setState({ audience: next });
        showToast(`Tailored for ${data.audiences[next].label}`);
      }
    });
  });

  slot.querySelector("#audience-select-tablet")?.addEventListener("change", (e) => {
    const next = e.target.value;
    if (next && next !== state.audience) {
      setState({ audience: next });
      showToast(`Tailored for ${data.audiences[next].label}`);
    }
  });

  slot.querySelector("#enter-system-btn")?.addEventListener("click", () => {
    closeMobileMenu();
    setState({ mode: "system" });
    showToast("Switched to System Console");
  });

  slot.querySelector("#open-palette-btn")?.addEventListener("click", () => {
    openPalette({ instant: false });
  });

  renderMobileNavPanel(data);
  requestAnimationFrame(() => syncAudienceSwitch(data, true));
  document.fonts?.ready?.then(() => syncAudienceSwitch(data, true));
  window.addEventListener("resize", () => syncAudienceSwitch(data, true));
}

function renderMobileNavPanel(data) {
  const panel = document.getElementById("mobile-nav-panel");
  if (!panel || !data) return;

  const audienceKeys = Object.keys(data.audiences || {});

  panel.innerHTML = `
    <div class="mobile-nav-group">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span class="mobile-nav-label">Status</span>
        <span class="status-pill" style="padding:3px 10px">
          <span class="status-dot" aria-hidden="true"></span>
          <span>${esc(data.profile.availability.status)}</span>
        </span>
      </div>
    </div>

    <div class="mobile-nav-group">
      <span class="mobile-nav-label">Jump to section</span>
      <div class="mobile-nav-links">
        <a class="btn" href="#projects" data-mobile-close>Projects</a>
        <a class="btn" href="#stack" data-mobile-close>Stack Schema</a>
        <a class="btn" href="#experience" data-mobile-close>Experience</a>
        <a class="btn" href="#contact" data-mobile-close>Contact</a>
      </div>
    </div>

    <div class="mobile-nav-group">
      <span class="mobile-nav-label">Audience perspective</span>
      <div class="mobile-nav-row" role="group" aria-label="Audience perspective">
        ${audienceKeys
          .map((key) => {
            const item = data.audiences[key];
            const active = state.audience === key;
            return `
              <button
                type="button"
                class="btn ${active ? "btn-primary" : ""}"
                data-mobile-audience="${esc(key)}"
                aria-pressed="${active ? "true" : "false"}"
              >${esc(item.label)}</button>
            `;
          })
          .join("")}
      </div>
    </div>

    <div class="mobile-nav-group">
      <span class="mobile-nav-label">Workspace &amp; display</span>
      <div class="mobile-nav-row">
        <button type="button" class="btn" id="mobile-enter-system">Explore as System</button>
        <button type="button" class="btn" id="mobile-toggle-theme">
          Theme: ${state.theme === "dark" ? "Dark" : "Light"}
        </button>
      </div>
    </div>
  `;

  panel.querySelectorAll("[data-mobile-close]").forEach((link) => {
    link.addEventListener("click", closeMobileMenu);
  });

  panel.querySelectorAll("[data-mobile-audience]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-mobile-audience");
      if (next && next !== state.audience) {
        setState({ audience: next });
        showToast(`Tailored for ${data.audiences[next].label}`);
      }
      closeMobileMenu();
    });
  });

  panel.querySelector("#mobile-enter-system")?.addEventListener("click", () => {
    closeMobileMenu();
    setState({ mode: "system" });
    showToast("Switched to System Console");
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
 * Builds the searchable command list from portfolio data + live app state.
 */
function buildCommands(data) {
  if (!data) return [];

  const jumpToSection = (id) => {
    if (state.activeCaseStudyId) closeCaseStudy();
    if (state.mode !== "default") {
      setState({ mode: "default" });
    }
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    });
  };

  const navCommands = [
    {
      id: "nav-top",
      group: "Navigate",
      title: "Overview / Hero",
      sub: "Top of page & summary facts",
      meta: "Section",
      keywords: "hero top home summary",
      run: () => jumpToSection("top"),
    },
    {
      id: "nav-projects",
      group: "Navigate",
      title: "Selected Projects",
      sub: "Top 3 systems & outcomes",
      meta: "Section",
      keywords: "projects work portfolio case study",
      run: () => jumpToSection("projects"),
    },
    {
      id: "nav-stack",
      group: "Navigate",
      title: "Stack Schema",
      sub: "Interactive architecture & layer dependencies",
      meta: "Section",
      keywords: "stack tech skills schema architecture",
      run: () => jumpToSection("stack"),
    },
    {
      id: "nav-experience",
      group: "Navigate",
      title: "Experience Changelog",
      sub: "Versioned career history",
      meta: "Section",
      keywords: "experience changelog jobs work history",
      run: () => jumpToSection("experience"),
    },
    {
      id: "nav-contact",
      group: "Navigate",
      title: "Open a Request (Contact)",
      sub: "Prepare a new role or project inquiry",
      meta: "Section",
      keywords: "contact email hire ticket request",
      run: () => jumpToSection("contact"),
    },
  ];

  const projectCommands = data.projects.map((p) => ({
    id: `proj-${p.id}`,
    group: "Case Studies",
    title: `${p.name} — System Teardown`,
    sub: p.outcome,
    meta: p.code || p.year,
    keywords: `${p.name} ${p.stack.join(" ")} ${p.role} case study erd`,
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
      meta: state.audience === key ? "Active" : "Audience",
      keywords: `audience perspective ${cfg.label} ${key}`,
      run: () => {
        setState({ audience: key });
        showToast(`Tailored for ${cfg.label}`);
      },
    })
  );

  const actionCommands = [
    {
      id: "act-mode",
      group: "Actions",
      title:
        state.mode === "system"
          ? "Exit System Mode (Return to Default View)"
          : "Explore as System (Admin Console)",
      sub:
        state.mode === "system"
          ? "Back to the single scrolling page"
          : "Sidebar, inventory cards, filterable table & inspector",
      meta: "Mode",
      keywords: "system admin console dashboard table mode explore",
      run: () => {
        if (state.activeCaseStudyId) closeCaseStudy();
        const next = state.mode === "system" ? "default" : "system";
        setState({ mode: next });
        showToast(next === "system" ? "Switched to System Console" : "Returned to default view");
      },
    },
    {
      id: "act-theme",
      group: "Actions",
      title: `Switch to ${state.theme === "dark" ? "Light" : "Dark"} theme`,
      sub: "Switch between light and dark architectural slate",
      meta: "Theme",
      keywords: "theme dark light mode color",
      run: () => {
        const next = state.theme === "dark" ? "light" : "dark";
        setState({ theme: next });
        showToast(`Theme set to ${next}`);
      },
    },
    {
      id: "act-email",
      group: "Actions",
      title: "Copy email address",
      sub: data.profile.contact.email,
      meta: "Clipboard",
      keywords: "copy email mail contact",
      run: async () => {
        try {
          await navigator.clipboard.writeText(data.profile.contact.email);
          showToast(`Copied ${data.profile.contact.email}`);
        } catch (_) {
          window.location.href = `mailto:${data.profile.contact.email}`;
        }
      },
    },
    {
      id: "act-resume",
      group: "Actions",
      title: "Open Resume (PDF)",
      sub: data.profile.resumeFilename || "Resume.pdf",
      meta: "PDF",
      keywords: "resume cv pdf download open",
      run: () => {
        window.open(data.profile.resumeUrl, "_blank", "noopener,noreferrer");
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
        <svg class="palette-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8"></circle>
          <path d="m21 21-4.3-4.3"></path>
        </svg>
        <input
          type="text"
          id="palette-input"
          class="palette-input"
          aria-label="Search commands"
          placeholder="Jump to section, case study, audience, or action..."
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
          <span><kbd class="kbd">&uarr;</kbd><kbd class="kbd">&darr;</kbd> Navigate</span>
          <span><kbd class="kbd">&crarr;</kbd> Run</span>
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
    countEl.textContent = `${items.length} command${items.length === 1 ? "" : "s"}`;
  }

  if (!items.length) {
    resultsEl.innerHTML = `
      <div class="palette-empty">
        <span>No matching commands for "${esc(query)}".</span>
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
