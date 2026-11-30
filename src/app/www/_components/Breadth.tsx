"use client";

// "And the rest": two rows of small features drifting past, and a lens that
// ticks each one off as it passes through. The lens is a second, coloured copy
// of the same rows, clipped to a window; both copies run on the same clock so
// they line up exactly. The glass drifts slowly back and forth on its own.

export function Breadth({ items }: { items: string[] }) {
  const half = Math.ceil(items.length / 2);
  const rows = [items.slice(0, half), items.slice(half)];

  const Rows = ({ lens }: { lens?: boolean }) => (
    <div className={`ww-marquee ${lens ? "is-lens" : ""}`} aria-hidden="true">
      {rows.map((row, r) => (
        <div key={r} className={`ww-marquee-row ${r ? "rev" : ""}`}>
          {[...row, ...row].map((b, i) => (
            <span key={i}>{b}</span>
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <div className="ww-lens-stack">
      <Rows />
      <Rows lens />
      <span className="ww-lens-frame" aria-hidden="true">
        <span className="ww-lens-tag">Included</span>
      </span>
    </div>
  );
}
