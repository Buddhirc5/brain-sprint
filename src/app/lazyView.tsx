/* Like React.lazy, with a preload: once its code is here the screen draws straight away (React.lazy always shows
   its fallback for a moment first, which flickers during a screen change). */
import type { ComponentType } from "react";

export type LazyView<P> = ComponentType<P> & { preload: () => Promise<void> };

export function lazyView<P extends object>(load: () => Promise<ComponentType<P>>): LazyView<P> {
  let C: ComponentType<P> | null = null;
  let job: Promise<void> | null = null;
  let failed: unknown;
  const preload = () =>
    (job ??= load().then(
      (c) => {
        C = c;
      },
      (e) => {
        job = null; // a dropped connection: the next try starts over
        failed = e;
      },
    ));
  const View = (props: P) => {
    if (C) return <C {...props} />;
    if (failed) {
      const e = failed;
      failed = undefined;
      throw e;
    }
    throw preload();
  };
  return Object.assign(View, { preload });
}

/** Run when the page has nothing better to do (and not at all on a data-saving or very slow connection). */
export function whenIdle(f: () => void, timeout = 3000): () => void {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (c?.saveData || /2g/.test(c?.effectiveType || "")) return () => undefined;
  if ("requestIdleCallback" in window) {
    const id = requestIdleCallback(f, { timeout });
    return () => cancelIdleCallback(id);
  }
  const t = setTimeout(f, 1200);
  return () => clearTimeout(t);
}
