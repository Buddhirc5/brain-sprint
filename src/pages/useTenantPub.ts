import { useEffect, useState } from "react";
import { useApi, errMsg } from "../app/ApiCtx";
import { applyBranding, setTitle } from "../app/theme";
import { cachePub, cachedPub } from "../app/pubCache";
import type { TenantPublic } from "../types";

/** Loads a company's public profile by its web address and applies its brand.
 *  A company seen before on this device shows at once from the saved copy, then is checked in the background. */
export function useTenantPub(slug: string, titleSuffix = "") {
  const { api } = useApi();
  const saved = () => (api.mode === "supabase" ? cachedPub(slug) ?? undefined : undefined);
  const [pub, setPub] = useState<TenantPublic | null | undefined>(saved);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const show = (p: TenantPublic) => {
      applyBranding(p.branding);
      setTitle(p.branding.productName + (titleSuffix ? " · " + titleSuffix : ""));
    };
    const first = saved();
    setPub((cur) => (cur && first && cur.id === first.id ? cur : first));
    setError("");
    if (first) show(first);
    api.tenantBySlug(slug).then(
      (p) => {
        if (!live) return;
        if (api.mode === "supabase") cachePub(slug, p);
        // same as the saved copy: keep the object, so nothing re-loads or re-draws
        if (p && first && JSON.stringify(p) === JSON.stringify(first)) return;
        setPub(p);
        if (p) show(p);
      },
      (e) => live && !first && setError(errMsg(e)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, slug, titleSuffix]);
  return { pub, error };
}
