import { state, setState, subscribe } from "./store.js";
import {
  renderDefaultPage,
  renderHero,
  renderProjects,
  updateStackSchemaSelection,
  syncThemeIcon,
} from "./render-default.js";
import {
  renderTopbarControls,
  syncAudienceSwitch,
  bindPaletteShortcut,
  bindMobileMenuToggle,
} from "./render-palette.js";
import { renderSystemShell } from "./render-system.js";
import {
  renderCaseStudyDrawer,
  bindCaseStudyTriggers,
} from "./render-case-study.js";
import { initDriftingSyntax } from "./drifting-syntax.js";

async function loadPortfolioData() {
  const response = await fetch("data/portfolio.json");
  if (!response.ok) {
    throw new Error(`Failed to load portfolio.json (${response.status})`);
  }
  return response.json();
}

function bindGlobalControls() {
  const themeBtn = document.getElementById("theme-toggle");
  themeBtn?.addEventListener("click", () => {
    setState({ theme: state.theme === "dark" ? "light" : "dark" });
  });
  bindPaletteShortcut();
  bindMobileMenuToggle();
}

async function init() {
  const driftingSyntax = initDriftingSyntax(state.theme);
  bindGlobalControls();
  const syncCaseStudyHash = bindCaseStudyTriggers();

  subscribe((nextState, patch) => {
    if ("theme" in patch) {
      driftingSyntax.setTheme(nextState.theme);
      syncThemeIcon();
      if (nextState.data) {
        renderTopbarControls(nextState.data);
      }
      if (nextState.mode === "system" && nextState.data) {
        renderSystemShell(nextState.data);
      }
    }
    if ("audience" in patch && nextState.data) {
      syncAudienceSwitch(nextState.data, false);
      renderHero(nextState.data, true);
      renderProjects(nextState.data, true);
      if (nextState.mode === "system") {
        renderSystemShell(nextState.data);
      }
      if (nextState.activeCaseStudyId) {
        renderCaseStudyDrawer(nextState.data);
      }
    }
    if ("mode" in patch && nextState.data) {
      renderSystemShell(nextState.data);
    }
    if (
      ("selectedSchemaNode" in patch || "selectedSchemaEdge" in patch) &&
      nextState.data
    ) {
      updateStackSchemaSelection(nextState.data);
    }
    if ("activeCaseStudyId" in patch && nextState.data) {
      renderCaseStudyDrawer(nextState.data);
    }
  });

  try {
    const data = await loadPortfolioData();
    setState({ data });
    renderDefaultPage(data);
    renderTopbarControls(data);
    syncCaseStudyHash();
  } catch (err) {
    const main = document.getElementById("main-content");
    if (main) {
      main.innerHTML = `
        <div class="container" style="padding-block:4rem">
          <p class="mono" style="color:var(--accent)">ERROR: Unable to load data/portfolio.json</p>
          <p style="color:var(--text-muted);font-size:var(--text-sm)">
            Serve this directory over HTTP (for example <code>npx serve .</code> or <code>python -m http.server</code>) so the browser can fetch JSON modules.
          </p>
        </div>
      `;
    }
    console.error(err);
  }
}

init();
