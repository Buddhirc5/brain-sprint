/* After a new release, a tab that was open since before it may ask for a file that no longer exists.
   Reload once to pick up the new version (never in a loop). */
const KEY = "aa.reloaded";

export function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

export function recoverFromOldBuild() {
  window.addEventListener("vite:preloadError", (e) => {
    if (navigator.onLine !== false && reloadOnce()) e.preventDefault();
  });
}
