/**
 * Lightweight reactive state store shared across the default recruiter view,
 * developer toolbar, command palette, system console, and case-study drawer.
 */

const listeners = new Set();

function getInitialTheme() {
  try {
    const saved = localStorage.getItem("portfolio_theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch (_) {}
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");

export const shortcutLabel = isMac ? "⌘K" : "Ctrl K";

export const state = {
  data: null,
  theme: getInitialTheme(),
  devView: false,         // false = recruiter-first default | true = developer view unlocked
  audience: "recruiter",  // recruiter | client | developer
  mode: "default",        // default | system
  paletteOpen: false,
  activeCaseStudyId: null,
  selectedSchemaNode: null,
  selectedSchemaEdge: null,
};

export function setState(patch) {
  Object.assign(state, patch);

  if ("theme" in patch) {
    document.documentElement.setAttribute("data-theme", state.theme);
    const metaTheme = document.getElementById("meta-theme-color");
    if (metaTheme) {
      metaTheme.setAttribute("content", state.theme === "dark" ? "#050e24" : "#f8f7f4");
    }
    try {
      localStorage.setItem("portfolio_theme", state.theme);
    } catch (_) {}
  }

  for (const fn of listeners) {
    fn(state, patch);
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Announces short status messages to screen readers without visual popups.
 */
export function announceStatus(message) {
  const el = document.getElementById("sr-status");
  if (!el) return;
  el.textContent = "";
  requestAnimationFrame(() => {
    el.textContent = message;
  });
}

/**
 * Marks background landmarks inert whenever any modal dialog is open.
 */
export function syncBackgroundInert() {
  const anyModalOpen = Boolean(state.paletteOpen || state.activeCaseStudyId);
  const bgIds = ["topbar", "main-content", "system-shell-mount"];
  for (const id of bgIds) {
    const el = document.getElementById(id);
    if (el) el.inert = anyModalOpen;
  }
  const footer = document.querySelector(".site-footer");
  if (footer) footer.inert = anyModalOpen;
}

/**
 * Traps Tab/Shift+Tab keyboard focus inside a modal container.
 */
export function handleDialogFocusTrap(container, event) {
  if (event.key !== "Tab" || !container) return;
  const focusable = Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.hidden && el.offsetParent !== null);

  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && (document.activeElement === first || document.activeElement === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
