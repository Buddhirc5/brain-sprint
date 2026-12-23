// Base styles first, so page styles (imported by the components below) can override them.
import "./styles/base.css";
import "./styles/chibi.css";
import "./styles/logo.css";
import "./styles/player.css";
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App";
import { currentRoute, pathToHash } from "./app/router";
import { initPwa, resolveAppStart } from "./lib/pwa";
import { brandFromCache } from "./app/pubCache";
import { sandboxOn } from "./app/sandbox";
import { recoverFromOldBuild } from "./app/recover";

// /signin, /t/acme … (no #) → #/signin, #/t/acme
pathToHash();
// the installed phone app opens on #/app → this device's company
resolveAppStart();
initPwa();
recoverFromOldBuild();
if (!sandboxOn()) brandFromCache();

const root = document.getElementById("root")!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);
// The landing page is pre-rendered at build time (scripts/prerender.mjs): hydrate it instead of re-drawing.
if (root.firstElementChild && currentRoute().r === "home") hydrateRoot(root, app);
else {
  root.textContent = "";
  createRoot(root).render(app);
}
document.documentElement.classList.remove("deep");
