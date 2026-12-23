/* Safety nets around the whole app: a friendly screen when something breaks, and a note when the connection drops. */
import { Component, useEffect, useState, type ReactNode } from "react";
import { reloadOnce } from "../app/recover";
import { Mascot } from "./Chibi";

const OLD_BUILD = /dynamically imported module|importing a module script|module script failed|preload CSS|ChunkLoad/i;

export class Guard extends Component<{ children: ReactNode; resetKey: string }, { broken: boolean; key: string }> {
  state = { broken: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  // going to another page clears the error
  static getDerivedStateFromProps(p: { resetKey: string }, s: { broken: boolean; key: string }) {
    return p.resetKey !== s.key ? { broken: false, key: p.resetKey } : null;
  }
  componentDidCatch(e: unknown) {
    if (OLD_BUILD.test(String((e as Error)?.message || e)) && navigator.onLine !== false) reloadOnce();
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="phone" style={{ paddingTop: 40 }}>
        <div className="card stack" style={{ textAlign: "center", justifyItems: "center" }} role="alert">
          <Mascot mood="sad" size={110} />
          <h2>Something went wrong</h2>
          <p className="fine">Your answers and points are safe on the server. Reload to carry on where you were.</p>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}

export function Offline() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    let t: number | undefined;
    const f = () => {
      clearTimeout(t);
      // short drop-outs (a lift, a tunnel) pass without a message
      if (navigator.onLine === false) t = window.setTimeout(() => setOff(true), 1200);
      else setOff(false);
    };
    f();
    window.addEventListener("online", f);
    window.addEventListener("offline", f);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", f);
      window.removeEventListener("offline", f);
    };
  }, []);
  return (
    <div className={`offline ${off ? "on" : ""}`} role="status" aria-live="polite">
      {off && "No connection. We'll carry on when it's back."}
    </div>
  );
}
