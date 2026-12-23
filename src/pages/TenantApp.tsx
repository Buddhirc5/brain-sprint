import "../styles/admin.css";
import { useApp, TenantProvider } from "../app/ctx";
import { Gone } from "../components/Gone";
import { LogoMark } from "../components/Logo";
import { Welcome, Setup } from "../player/Setup";
import { Lobby } from "../player/Lobby";
import { Login, EmailLogin } from "../player/Login";
import { LobbySkeleton } from "../components/Skeleton";
import { lazyView, whenIdle } from "../app/lazyView";
import { useTenantPub } from "./useTenantPub";
import { useApi } from "../app/ApiCtx";
import { isDemo } from "../api/demo/guard";
import { Suspense, useEffect, useRef } from "react";
import { nav } from "../app/router";
import { cleanJoinKey, setJoinKey } from "../app/joinKey";
import { takeReturnTo } from "../app/returnTo";
import { pushResync, rememberTenant, showLocal, useAppManifest } from "../lib/pwa";

// The lobby comes first; the other screens load right after it, while the player looks around.
const Play = lazyView(() => import("../player/Play").then((m) => m.Play));
const Results = lazyView(() => import("../player/Results").then((m) => m.Results));
const Board = lazyView(() => import("../player/Board").then((m) => m.Board));
const Store = lazyView(() => import("../player/Store").then((m) => m.Store));
const Guide = lazyView(() => import("../player/Guide").then((m) => m.Guide));
const Certs = lazyView(() => import("../player/Certs").then((m) => m.Certs));
const Retry = lazyView(() => import("../player/Retry").then((m) => m.Retry));
const ArenaMap = lazyView(() => import("../player/ArenaMap").then((m) => m.ArenaMap));
const ProfilePlay = lazyView(() => import("../player/Profile").then((m) => m.ProfilePlay));

export function TenantApp({ slug, joinKey }: { slug: string; joinKey?: string }) {
  // private invite link: remember the key on this device, then drop it from the address bar
  useEffect(() => {
    if (!joinKey) return;
    setJoinKey(slug, cleanJoinKey(joinKey));
    nav({ r: "tenant", slug }, true);
  }, [slug, joinKey]);
  const { pub, error } = useTenantPub(slug);
  // signed in already: ask for the lobby's data now, alongside "who am I" instead of after it
  const { api } = useApi();
  const pid = pub?.id;
  const warmed = useRef("");
  if (pid && warmed.current !== pid) {
    warmed.current = pid;
    if (api.user()) api.warmTenant?.(pid);
  }
  if (error) return <Gone title="Can't load" text={error} />;
  if (pub === undefined) return <LobbySkeleton />;
  if (!pub) return <Gone title="Company not found" text="Check the link you were given." />;
  if (pub.status !== "active") return <Gone title="Paused" text={`${pub.branding.productName} is paused for ${pub.name}. Please contact your admin.`} />;
  return (
    <TenantProvider pub={pub} area="player" role={null}>
      <PlayerShell />
    </TenantProvider>
  );
}

function PlayerShell() {
  const { d, me, view, pub } = useApp();
  const { api } = useApi();
  useAppManifest(pub.slug);
  // phone app: open this company next time, and keep this device's notification address current
  const hasMe = !!me;
  useEffect(() => {
    if (!hasMe || !d.loaded) return;
    return whenIdle(() => [Play, Results, Board, Store, Certs, Guide, ArenaMap, ProfilePlay, Retry].forEach((v) => void v.preload()));
  }, [hasMe, d.loaded]);
  useEffect(() => {
    if (!hasMe) return;
    rememberTenant(pub.slug);
    void pushResync(api, pub.id);
  }, [hasMe, api, pub.slug, pub.id]);
  // the demo has no push server: the open app shows what an admin sends
  useEffect(() => {
    if (!hasMe || !api.watchPushDemo) return;
    return api.watchPushDemo(pub.id, (m) => void showLocal(m.title, m.body, m.id, `/#/t/${pub.slug}`));
  }, [hasMe, api, pub.id, pub.slug]);
  // came here from a live game (QR / PIN) to sign in or register: go back to the game once the card exists
  useEffect(() => {
    if (!me) return;
    const to = takeReturnTo(pub.slug);
    if (to) location.hash = to;
  }, [me, pub.slug]);
  let screen: JSX.Element;
  if (!me) {
    if (view.v === "setup") screen = <Setup />;
    else if (view.v === "guide") screen = <Guide />;
    else if (view.v === "login" && pub.signIn.empId) screen = <Login />;
    else if (view.v === "email") screen = <EmailLogin />;
    else screen = <Welcome />;
  } else if (!d.loaded) {
    screen = <LobbySkeleton />;
  } else {
    switch (view.v) {
      case "setup":
        screen = <Setup editing />;
        break;
      case "play":
        screen = <Play key={view.gid} gid={view.gid} />;
        break;
      case "results":
        screen = <Results gid={view.gid} fresh={view.fresh} />;
        break;
      case "retry":
        screen = <Retry key={view.gid} gid={view.gid} />;
        break;
      case "board":
        screen = <Board />;
        break;
      case "store":
        screen = <Store />;
        break;
      case "guide":
        screen = <Guide />;
        break;
      case "certs":
        screen = <Certs />;
        break;
      case "map":
        screen = <ArenaMap />;
        break;
      case "profile":
        screen = <ProfilePlay key={view.gid} gid={view.gid} />;
        break;
      default:
        screen = <Lobby />;
    }
  }
  return (
    <>
      {isDemo(api) && view.v !== "play" && (
        <div className="phone" style={{ marginBottom: 12 }}>
          <div className="banner blue">
            <b>Demo</b> — everything is saved in this browser only. {me ? "" : "Try Employee ID DEMO-101."}{" "}
            <a className="link" href="#/experience">Demo tour</a>
          </div>
        </div>
      )}
      <Suspense fallback={<LobbySkeleton />}>{screen}</Suspense>
      {view.v !== "play" && (
        <div className="phone" style={{ marginTop: 24, justifyItems: "center" }}>
          <p className="fine" style={{ textAlign: "center" }}>
            {pub.name} · <span className="powered"><LogoMark size={18} still /> powered by Ant Arena</span>
          </p>
        </div>
      )}
    </>
  );
}
