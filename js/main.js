import { state, setState, subscribe, announceStatus } from "./store.js";
import {
  renderDefaultPage,
  renderTopbar,
  renderHero,
  renderProjects,
  updateStackSchemaSelection,
  syncThemeIcon,
} from "./render-default.js";
import {
  renderDevToolbar,
  renderMobileNavPanel,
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
import {
  showSkeleton,
  endLoading,
  playIntro,
  cancelIntro,
  triggerDiffSweep,
  setHalftoneSuspended,
  initMotion,
} from "./motion.js";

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

  const devToggleBtn = document.getElementById("dev-view-toggle");
  devToggleBtn?.addEventListener("click", () => {
    if (!state.devView) {
      setState({ devView: true });
      announceStatus("Developer view enabled. Audience switcher, system console, and stack map are now shown.");
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    } else {
      setState({
        devView: false,
        mode: "default",
        audience: "recruiter",
        selectedSchemaNode: null,
        selectedSchemaEdge: null,
      });
      announceStatus("Returned to standard view.");
    }
  });

  bindPaletteShortcut();
  bindMobileMenuToggle();
}

async function init() {
  showSkeleton();
  initMotion();
  const driftingSyntax = initDriftingSyntax(state.theme);
  bindGlobalControls();
  const syncCaseStudyHash = bindCaseStudyTriggers();

  const syncHalftoneSuspension = (nextState) => {
    setHalftoneSuspended(
      Boolean(nextState.devView || nextState.mode === "system" || nextState.activeCaseStudyId)
    );
  };

  subscribe((nextState, patch) => {
    if ("devView" in patch || "mode" in patch || "activeCaseStudyId" in patch) {
      syncHalftoneSuspension(nextState);
    }

    if ("theme" in patch) {
      driftingSyntax.setTheme(nextState.theme);
      syncThemeIcon();
      if (nextState.data) {
        renderMobileNavPanel(nextState.data);
      }
      if (nextState.mode === "system" && nextState.data) {
        renderSystemShell(nextState.data);
      }
    }

    if ("devView" in patch && nextState.data) {
      cancelIntro();
      driftingSyntax.setActive(nextState.devView);
      renderTopbar(nextState.data);
      renderDevToolbar(nextState.data);
      renderHero(nextState.data);
      renderProjects(nextState.data);
      if (nextState.devView) {
        triggerDiffSweep(document.getElementById("projects-mount"));
      }
    }

    if ("audience" in patch && nextState.data) {
      cancelIntro();
      if (nextState.devView) {
        syncAudienceSwitch(nextState.data, false);
      }
      renderHero(nextState.data);
      renderProjects(nextState.data);
      if (nextState.devView) {
        triggerDiffSweep(document.getElementById("projects-mount"));
      }
      if (nextState.mode === "system") {
        renderSystemShell(nextState.data);
      }
      if (nextState.activeCaseStudyId) {
        renderCaseStudyDrawer(nextState.data);
      }
    }

    if ("mode" in patch && nextState.data) {
      if (nextState.mode === "system") {
        cancelIntro();
      }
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
    renderDevToolbar(data);
    playIntro();
    syncCaseStudyHash();
  } catch (err) {
    endLoading();
    const main = document.getElementById("main-content");
    if (main) {
      main.innerHTML = `
        <div class="container" style="padding-block:4rem">
          <p style="font-weight:600;color:var(--text)">Unable to load portfolio data.</p>
          <p style="color:var(--text-muted);font-size:var(--text-sm)">
            Open this site over HTTP (for example <code>npx serve .</code> or <code>python -m http.server</code>) so the browser can load <code>data/portfolio.json</code>.
          </p>
        </div>
      `;
    }
    console.error(err);
  }
}

init();
