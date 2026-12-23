/* Company (tenant) context: public brand info, live data, the signed-in player,
   the admin's role, and helpers shared by the player app and the admin portal. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Api, TenantData } from "../api/Api";
import { normalizeCfg } from "../api/engine";
import type { Features, Labels, OrgConfig, Player, Role, Tenant, TenantPublic } from "../types";
import { statsOf, type Stats } from "../lib/scoring";
import { Modal } from "../components/ui";
import { useApi, errMsg } from "./ApiCtx";
import { LS, randHex } from "../lib/util";
import { pushDisable } from "../lib/pwa";
import { glide } from "./transition";
import { LobbySkeleton } from "../components/Skeleton";

export type PView =
  | { v: "welcome" }
  | { v: "setup"; editing?: boolean }
  | { v: "lobby" }
  | { v: "play"; gid: string }
  | { v: "results"; gid: string; fresh?: boolean }
  | { v: "retry"; gid: string }
  | { v: "board" }
  | { v: "store" }
  | { v: "guide" }
  | { v: "login" }
  | { v: "email" }
  | { v: "certs" }
  | { v: "map" }
  | { v: "profile"; gid: string };

export interface ConfirmReq {
  label: string;
  yes?: string;
  danger?: boolean;
  run: () => void | Promise<void>;
}

export interface Data extends Omit<TenantData, "tenant"> {
  tenant: Tenant | null; // live copy (brand/labels edits show without a reload); null until loaded
  cfg: OrgConfig;
  loaded: boolean;
}

interface Ctx {
  api: Api;
  pub: TenantPublic;
  tid: string;
  slug: string;
  labels: Labels;
  features: Features;
  d: Data;
  me: Player | undefined;
  players: Player[];
  stats: Record<string, Stats>;
  view: PView;
  go: (v: PView) => void;
  toast: (msg: string) => void;
  run: <T>(fn: () => Promise<T>, ok?: string) => Promise<T | undefined>;
  /** Confirmation dialog for destructive or sensitive actions. */
  approve: (req: ConfirmReq) => void;
  /* identity */
  role: Role | null; // admin role in this company (admin portal only)
  can: (min: Role) => boolean;
  superUser: boolean; // a super admin: can approve their own changes (maker-checker)
  area: "player" | "admin";
  setMe: (p: Player | null) => void;
  signOut: (msg?: string) => Promise<void>;
  refresh: () => void;
  download: (filename: string, text: string, mime?: string) => void;
}

const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);
const RANK: Record<Role, number> = { viewer: 0, host: 1, editor: 2, admin: 3, owner: 4 };

function emptyData(pub: TenantPublic): Data {
  return {
    tenant: null,
    cfg: normalizeCfg({ ...pub.pubCfg, features: pub.features, signIn: pub.signIn }, pub.template),
    games: {}, players: {}, gifts: {}, dq: { runs: {} }, keys: {}, roster: null, audit: [], admins: [], polls: {}, live: [], loaded: false,
  };
}

export function TenantProvider({ pub, area, role, superUser = false, children }: { pub: TenantPublic; area: "player" | "admin"; role: Role | null; superUser?: boolean; children: ReactNode }) {
  const { api, toast, run } = useApi();
  const [d, setD] = useState<Data>(() => emptyData(pub));
  const [meUid, setMeUid] = useState<string | null>(null);
  const [meCard, setMeCard] = useState<Player | null>(null);
  const meRef = useRef<string | null>(null);
  const [checked, setChecked] = useState(area === "admin");
  const [slow, setSlow] = useState(false);
  const [view, setView] = useState<PView>({ v: "lobby" });
  const [confirm, setConfirm] = useState<ConfirmReq | null>(null);
  const tid = pub.id;

  // who am I in this company (players)?
  useEffect(() => {
    if (area !== "player") return;
    let live = true;
    let known = false; // has the server answered yet?
    let again: ReturnType<typeof setTimeout> | undefined;
    let wait = 1500;
    const check = () =>
      api.myPlayer(tid).then(
        (p) => {
          if (!live) return;
          known = true;
          if (meRef.current && !p) toast("You were signed in on another device, or an admin signed you out.");
          meRef.current = p?.uid || null;
          setMeUid(p?.uid || null);
          setMeCard(p);
          setChecked(true);
        },
        () => {
          if (!live || known) return;
          // no connection at the start: someone who's signed in must not land on the sign-in page, so keep trying
          if (!api.user()) return setChecked(true);
          setSlow(true);
          clearTimeout(again);
          again = setTimeout(check, (wait = Math.min(15_000, wait * 1.6)));
        },
      );
    /** The regular check only asks for the card's id; the whole card is read when that changed. */
    const recheck = () => api.myPlayerId(tid).then((id) => void (live && (id ?? null) !== meRef.current && check()), () => undefined);
    check();
    // one device at a time: re-check every 30 s while the tab is showing, and whenever it comes back
    const t = setInterval(() => document.visibilityState !== "hidden" && void recheck(), 30_000);
    const onVis = () => document.visibilityState === "visible" && void (known ? recheck() : check());
    window.addEventListener("online", onVis);
    document.addEventListener("visibilitychange", onVis);
    const un = api.onAuth(() => check());
    return () => {
      live = false;
      clearInterval(t);
      clearTimeout(again);
      window.removeEventListener("online", onVis);
      document.removeEventListener("visibilitychange", onVis);
      un();
    };
  }, [api, tid, area, toast]);

  // live data once there's someone to show it to
  const canWatch = area === "admin" ? !!role : !!meUid;
  useEffect(() => {
    if (!canWatch) {
      setD(emptyData(pub));
      return;
    }
    return api.watchTenant(
      tid,
      (td) => setD({ ...td, cfg: td.tenant.cfg, loaded: true }),
      (e) => toast(errMsg(e)),
    );
  }, [api, tid, canWatch, pub, toast]);

  const players = useMemo(() => Object.values(d.players), [d.players]);
  const stats = useMemo(() => Object.fromEntries(players.map((p) => [p.uid, statsOf(p, d.dq)])), [players, d.dq]);
  const me = meUid ? d.players[meUid] || (meCard ?? undefined) : undefined;

  // Screens inside the player app aren't addresses, but the phone's Back button should still work: leaving the
  // lobby adds one step to the browser's history, and Back (the phone's or ours) returns to the lobby.
  const deep = useRef(false);
  const inPlay = useRef(false);
  const skipPop = useRef(0);
  const lobbyY = useRef(0);
  const show = useCallback((v: PView) => {
    const home = v.v === "lobby" || v.v === "welcome";
    if (home === !deep.current && home) window.scrollTo(0, 0);
    if (!home && !deep.current) lobbyY.current = window.scrollY;
    const dir = home ? (deep.current ? "out" : "fade") : deep.current ? "fade" : "in";
    deep.current = !home;
    inPlay.current = v.v === "play";
    glide(() => {
      setView(v);
      window.scrollTo(0, dir === "out" ? lobbyY.current : 0); // back in the lobby: where they left it
    }, dir);
  }, []);
  const go = useCallback(
    (v: PView) => {
      const home = v.v === "lobby" || v.v === "welcome";
      if (area === "player") {
        if (!home && !deep.current) history.pushState({ aaDeep: 1 }, "", location.href);
        else if (home && deep.current && (history.state as { aaDeep?: number } | null)?.aaDeep) {
          skipPop.current++;
          history.back();
        }
      }
      show(v);
    },
    [area, show],
  );
  useEffect(() => {
    if (area !== "player") return;
    // reloaded while on an inner screen: we start in the lobby again, so that history step isn't one of ours any more
    if ((history.state as { aaDeep?: number } | null)?.aaDeep) history.replaceState(null, "", location.href);
    const f = () => {
      if (skipPop.current) return void skipPop.current--;
      if (deep.current && inPlay.current) {
        // Back in the middle of a quiz: stay, and ask first (the clock keeps running)
        history.pushState({ aaDeep: 1 }, "", location.href);
        window.dispatchEvent(new Event("aa:leave"));
        return;
      }
      if (deep.current && !(history.state as { aaDeep?: number } | null)?.aaDeep) show({ v: "lobby" });
    };
    window.addEventListener("popstate", f);
    return () => window.removeEventListener("popstate", f);
  }, [area, show]);
  const approve = useCallback((req: ConfirmReq) => setConfirm(req), []);
  const can = useCallback((min: Role) => !!role && RANK[role] >= RANK[min], [role]);
  const setMe = useCallback((p: Player | null) => {
    meRef.current = p?.uid || null;
    setMeUid(p?.uid || null);
    setMeCard(p);
  }, []);
  const signOut = useCallback(
    async (msg?: string) => {
      // this phone stops getting the player's reminders once they sign out of it
      if (area === "player") await pushDisable(api, tid).catch(() => undefined);
      await api.signOut().catch(() => undefined);
      meRef.current = null;
      setMeUid(null);
      setMeCard(null);
      go({ v: "welcome" });
      if (msg) toast(msg);
    },
    [api, toast, area, tid, go],
  );
  const refresh = useCallback(() => api.refresh(tid), [api, tid]);
  const download = useCallback((f: string, t: string, m?: string) => api.download(f, t, m), [api]);

  // keep brand, labels and sign-in settings current when an admin edits them
  const livePub: TenantPublic = useMemo(
    () => (d.tenant ? { ...pub, name: d.tenant.name, branding: d.tenant.branding, labels: d.tenant.labels, features: d.cfg.features, signIn: d.cfg.signIn } : pub),
    [pub, d.tenant, d.cfg],
  );
  const value: Ctx = useMemo(() => ({
    api, pub: livePub, tid, slug: pub.slug, labels: livePub.labels, features: d.loaded ? d.cfg.features : pub.features, d, me, players, stats, view, go, toast, run, approve,
    role, can, superUser, area, setMe, signOut, refresh, download,
  }), [api, livePub, tid, pub.slug, pub.features, d, me, players, stats, view, go, toast, run, approve, role, can, superUser, area, setMe, signOut, refresh, download]);
  if (!checked) return <LobbySkeleton note={slow ? "Connecting…" : undefined} />;
  return (
    <C.Provider value={value}>
      {children}
      {confirm && <ConfirmModal req={confirm} onDone={() => setConfirm(null)} />}
    </C.Provider>
  );
}

function ConfirmModal({ req, onDone }: { req: ConfirmReq; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const { toast } = useApi();
  const go = async () => {
    setBusy(true);
    try {
      await req.run();
      onDone();
    } catch (e) {
      toast(errMsg(e));
      setBusy(false);
    }
  };
  return (
    <Modal label="Please confirm" onClose={onDone}>
      <div className="stack">
        <h3>Are you sure?</h3>
        <p>{req.label}</p>
        <div className="row end">
          <button type="button" className="btn ghost small" onClick={onDone}>
            Cancel
          </button>
          <button type="button" className={`btn ${req.danger ? "orange" : "primary"} small`} data-autofocus disabled={busy} onClick={go}>
            {busy ? "Working…" : req.yes || "Confirm"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** "Chrome on Windows · 3fa1" — a readable label plus a random id for this browser. */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const b = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const o = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "device";
  let id = LS.get("bs.dev");
  if (!id) {
    id = randHex(2);
    LS.set("bs.dev", id);
  }
  return `${b} on ${o} · ${id}`;
}

/** Hook for components that just need a ref to stay mounted (avoids setState after unmount). */
export function useMounted() {
  const m = useRef(true);
  useEffect(() => () => void (m.current = false), []);
  return m;
}
