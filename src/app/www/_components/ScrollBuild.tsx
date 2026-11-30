"use client";

import { useEffect, useRef, useState } from "react";

// "One system, not a pile of features", built a piece at a time. The stage
// pins in place while you scroll; each stretch of scrolling brings the next
// part in, and the parts already shown stack up behind it, so by the end the
// whole system is sitting there in a pile you watched being made.
//
// On phones, short screens and for people who ask for reduced motion it falls
// back to the plain list (CSS decides; see .ww-build in www.css).

export type BuildStep = { key: string; colour: string; label: string; art: React.ReactNode; copy: React.ReactNode };

const HEADER = 64;

export function ScrollBuild({ steps }: { steps: BuildStep[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(0);
  const n = steps.length;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const stage = el.querySelector<HTMLElement>(".ww-build-stage");
      if (!stage || getComputedStyle(stage).position !== "sticky") return;
      const r = el.getBoundingClientRect();
      const run = r.height - stage.offsetHeight;
      const p = Math.min(1, Math.max(0, (HEADER - r.top) / Math.max(1, run)));
      el.style.setProperty("--p", p.toFixed(4));
      setOn(Math.min(n - 1, Math.floor(p * n * 0.9999)));
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [n]);

  const jump = (i: number) => {
    const el = ref.current;
    const stage = el?.querySelector<HTMLElement>(".ww-build-stage");
    if (!el || !stage) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const run = el.offsetHeight - stage.offsetHeight;
    window.scrollTo({ top: top - HEADER + ((i + 0.5) / n) * run, behavior: "smooth" });
  };

  return (
    <div ref={ref} className="ww-build" style={{ "--n": n } as React.CSSProperties}>
      <div className="ww-build-stage">
        <nav className="ww-build-rail" aria-label="Parts of the system">
          <p className="ww-build-count">
            <b>{on + 1}</b> of {n}
          </p>
          <ol>
            {steps.map((s, i) => (
              <li key={s.key} className={`tone-${s.colour} ${i < on ? "is-done" : ""} ${i === on ? "is-on" : ""}`}>
                <button type="button" onClick={() => jump(i)} aria-current={i === on ? "step" : undefined}>
                  <span className="ww-build-dot" aria-hidden="true" />
                  {s.label}
                </button>
              </li>
            ))}
          </ol>
          <span className="ww-build-line" aria-hidden="true">
            <i />
          </span>
        </nav>
        <div className="ww-build-steps">
          {steps.map((s, i) => {
            const state = i < on ? "past" : i === on ? "on" : "next";
            return (
              <div key={s.key} className="ww-build-step" data-state={state} style={{ "--k": Math.max(0, on - i) } as React.CSSProperties}>
                <div className={`ww-chapter-art ww-build-art tone-${s.colour}`}>{s.art}</div>
                <div className={`ww-chapter-copy ww-build-copy tone-${s.colour}`}>{s.copy}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
