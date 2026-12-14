import { state, setState, subscribe } from "./store.js";
import {
  renderDefaultPage,
  syncThemeIcon,
  renderMobileNavPanel,
  bindMobileMenuToggle,
} from "./render-default.js";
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
        renderMobileNavPanel(nextState.data);
      }
    }
    if ("activeCaseStudyId" in patch && nextState.data) {
      renderCaseStudyDrawer(nextState.data);
    }
  });

  try {
    const data = await loadPortfolioData();
    setState({ data });
    renderDefaultPage(data);
    syncCaseStudyHash();
  } catch (err) {
    const main = document.getElementById("main-content");
    if (main) {
      main.innerHTML = `
        <div class="container" style="padding-block:4rem">
          <p class="mono" style="color:var(--accent)">Unable to load data/portfolio.json</p>
          <p style="color:var(--text-muted);font-size:var(--text-sm)">
            Serve this folder over HTTP (for example <code>npx serve .</code> or <code>python -m http.server</code>) so the browser can load portfolio data.
          </p>
        </div>
      `;
    }
    console.error(err);
  }
}

init();
