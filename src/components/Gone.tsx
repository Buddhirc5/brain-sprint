import { Mascot } from "./Chibi";

/** A friendly dead end: a wrong link, a paused company, a page that can't load. */
export function Gone({ title, text }: { title: string; text: string }) {
  return (
    <div className="phone" style={{ paddingTop: 40 }}>
      <div className="card stack" style={{ textAlign: "center", justifyItems: "center" }}>
        <Mascot mood="sad" size={110} />
        <h2>{title}</h2>
        <p className="fine">{text}</p>
        <a className="btn ghost small" href="#/">Home</a>
      </div>
    </div>
  );
}
