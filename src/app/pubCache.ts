/* Public company profiles (name, logo, colours, sign-in options: what anyone with the link can see) saved on this
   device, so a returning player sees their company at once. Nothing private is kept here. */
import type { TenantPublic } from "../types";
import { applyBranding } from "./theme";
import { currentRoute } from "./router";

const KEY = "aa.pub."; // also read by the inline script in index.html
const KEEP = 3;

export function cachedPub(slug: string): TenantPublic | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY + slug) || "null") as TenantPublic | null;
    return p && p.id && p.slug === slug && p.branding?.productName && p.features && p.signIn && p.pubCfg && p.labels ? p : null;
  } catch {
    return null;
  }
}

export function cachePub(slug: string, p: TenantPublic | null) {
  try {
    if (!p) return localStorage.removeItem(KEY + slug);
    localStorage.setItem(KEY + slug, JSON.stringify(p));
    const others = Object.keys(localStorage).filter((k) => k.startsWith(KEY) && k !== KEY + slug);
    others.slice(0, Math.max(0, others.length - KEEP + 1)).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* private mode or storage full: it simply loads from the server */
  }
}

/** Before the first paint: a returning visitor's company colours, so the page doesn't flash from ours to theirs. */
export function brandFromCache() {
  const r = currentRoute();
  if (!("slug" in r)) return;
  const p = cachedPub(r.slug);
  if (p) applyBranding(p.branding);
}
