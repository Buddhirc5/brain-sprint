/* Placeholders in the shape of the screen that's coming, so nothing jumps when the data arrives. */
export function LobbySkeleton({ note }: { note?: string }) {
  return (
    <div className="phone sk-wrap" role="status" aria-label={note || "Loading"}>
      <div className="topbar">
        <i className="sk" style={{ width: 96, height: 38, borderRadius: 999 }} />
        <span className="grow" />
        <i className="sk" style={{ width: 84, height: 38, borderRadius: 999 }} />
        <i className="sk" style={{ width: 44, height: 44, borderRadius: 999 }} />
      </div>
      <i className="sk tint" style={{ height: 300, borderRadius: "var(--r-xl)" }} />
      <div className="sk-row">
        {[0, 1, 2, 3].map((k) => (
          <i key={k} className="sk" style={{ height: 74 }} />
        ))}
      </div>
      <i className="sk" style={{ height: 96 }} />
      <i className="sk" style={{ height: 180, borderRadius: "var(--r-lg)" }} />
      {note && <p className="sk-note">{note}</p>}
    </div>
  );
}

export function AdminSkeleton() {
  return (
    <div className="sk-wrap sk-admin" role="status" aria-label="Loading">
      <div className="sk-row">
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <i key={k} className="sk" style={{ height: 104 }} />
        ))}
      </div>
      <div className="sk-row two">
        <i className="sk" style={{ height: 320 }} />
        <i className="sk" style={{ height: 320 }} />
      </div>
    </div>
  );
}
