import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, type Api, type AuthUser } from "../api/Api";
import { trackApi } from "../lib/busy";
import { Busy } from "../components/Busy";

interface Ctx {
  api: Api;
  user: AuthUser | null;
  toast: (msg: string) => void;
  /** Runs an async action and shows its error as a toast. Returns undefined on failure. */
  run: <T>(fn: () => Promise<T>, ok?: string) => Promise<T | undefined>;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApi = () => useContext(C);

export const errMsg = (e: unknown) =>
  e instanceof ApiError ? e.message : e instanceof Error ? (/fetch|network/i.test(e.message) ? "Can't reach the server. Check your connection." : e.message) : "Something went wrong.";

export function ApiProvider({ api: raw, children }: { api: Api; children: ReactNode }) {
  const api = useMemo(() => trackApi(raw), [raw]); // admin writes show the loader
  const [user, setUser] = useState<AuthUser | null>(api.user());
  const say = useRef<(m: string) => void>(() => undefined);
  useEffect(() => {
    setUser(api.user());
    return api.onAuth(setUser);
  }, [api]);
  const toast = useCallback((m: string) => say.current(m), []);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: string) => {
      try {
        const r = await fn();
        if (ok) toast(ok);
        return r;
      } catch (e) {
        toast(errMsg(e));
        return undefined;
      }
    },
    [toast],
  );
  const value = useMemo(() => ({ api, user, toast, run }), [api, user, toast, run]);
  return (
    <C.Provider value={value}>
      {children}
      <Busy />
      <Toast say={say} />
    </C.Provider>
  );
}

/** Keeps its message to itself, so showing one doesn't re-draw the page behind it. */
function Toast({ say }: { say: { current: (m: string) => void } }) {
  const [msg, setMsg] = useState("");
  const [on, setOn] = useState(false);
  useEffect(() => {
    let t: number | undefined;
    say.current = (m) => {
      clearTimeout(t);
      if (!m) return setOn(false);
      setMsg(m);
      setOn(true);
      t = window.setTimeout(() => setOn(false), Math.min(7000, 2600 + m.length * 40)); // longer messages stay longer
    };
    return () => clearTimeout(t);
  }, [say]);
  return (
    <div className={`toast ${on ? "on" : ""}`} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
