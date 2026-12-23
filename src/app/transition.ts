/* Screen changes glide instead of cutting, using the browser's own View Transitions (transform and opacity only, on
   the compositor). Browsers without them, and people who asked for less motion, get the instant change. */
import { flushSync } from "react-dom";
import { reducedMotion } from "../lib/util";

type Doc = Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void>; ready: Promise<void> } };

export function glide(change: () => void, dir: "in" | "out" | "fade" = "fade") {
  const d = document as Doc;
  if (!d.startViewTransition || reducedMotion() || document.visibilityState === "hidden") return change();
  const root = document.documentElement;
  root.dataset.glide = dir;
  const t = d.startViewTransition(() => flushSync(change));
  t.ready.catch(() => undefined);
  t.finished.catch(() => undefined).then(() => delete root.dataset.glide);
}
