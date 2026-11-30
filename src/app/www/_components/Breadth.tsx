"use client";

import { useRef } from "react";

// "And the rest": two rows of small features drifting past, and a lens that
// ticks each one off as it passes through. The lens is a second, coloured copy
// of the same rows, clipped to a window; both copies run on the same clock so
// they line up exactly. It drifts on its own and follows the pointer when
// there is one, and the rows pause while you read.

export function Breadth({ items }: { items: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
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
    <div
      ref={ref}
      className="ww-lens-stack"
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el || e.pointerType === "touch") return;
        const r = el.getBoundingClientRect();
        el.classList.add("is-following");
        el.style.setProperty("--lx", `${Math.round(e.clientX - r.left)}px`);
      }}
      onPointerLeave={() => ref.current?.classList.remove("is-following")}
    >
      <Rows />
      <Rows lens />
      <span className="ww-lens-frame" aria-hidden="true">
        <span className="ww-lens-tag">Included</span>
      </span>
    </div>
  );
}
