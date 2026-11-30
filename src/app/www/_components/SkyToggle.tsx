"use client";

import { useEffect, useRef, useState } from "react";

// Day and night for the commercial site, the same switch as "Your weddings".
// Night swaps the bands round: the cream sections go dark and the dark
// sections come up light. The look is set before the page paints by the
// script in www/layout.tsx; this just flips it and remembers the choice.

export const SKY_KEY = "ww-sky";

export function SkyToggle() {
  const [sky, setSky] = useState<"day" | "night">("day");
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const site = ref.current?.closest<HTMLElement>(".ww-site");
    if (site?.dataset.sky === "night") setSky("night");
  }, []);

  const flip = () => {
    const site = ref.current?.closest<HTMLElement>(".ww-site");
    if (!site) return;
    const next = sky === "day" ? "night" : "day";
    const apply = () => {
      site.dataset.sky = next;
      setSky(next);
    };
    try {
      localStorage.setItem(SKY_KEY, next);
    } catch {}
    // the new look spreads out in a circle from the switch, where browsers can
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (doc.startViewTransition && !reduce && ref.current) {
      const r = ref.current.getBoundingClientRect();
      document.documentElement.style.setProperty("--sky-x", `${r.left + r.width / 2}px`);
      document.documentElement.style.setProperty("--sky-y", `${r.top + r.height / 2}px`);
      doc.startViewTransition(apply);
    } else apply();
  };

  return (
    <button
      ref={ref}
      type="button"
      className="ww-sky"
      data-sky={sky}
      onClick={flip}
      aria-label={sky === "day" ? "Switch to night" : "Switch to day"}
      title={sky === "day" ? "Night" : "Day"}
    >
      <span className="ww-sky-track" aria-hidden="true">
        <span className="ww-sky-stars" />
        <span className="ww-sky-knob" />
      </span>
    </button>
  );
}
