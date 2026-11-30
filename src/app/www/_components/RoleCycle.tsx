"use client";

import { useEffect, useRef, useState } from "react";

// The four views of a wedding, lit one at a time, slowly, once the row is on
// screen, so you can read them in turn. Pointing at (or tapping) a card lights
// that one and holds it there until the pointer leaves.

type Role = { who: string; line: string; detail: string };
const STEP = 3200;

export function RoleCycle({ roles }: { roles: Role[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  const [on, setOn] = useState(-1);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      setInView(e.isIntersecting);
      if (e.isIntersecting) setSeen(true);
    }, { rootMargin: "0px 0px -20% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || held) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const first = setTimeout(() => setOn((i) => (i < 0 ? 0 : i)), 900);
    const id = setInterval(() => setOn((i) => (i + 1) % roles.length), STEP);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [inView, held, roles.length]);

  return (
    <div ref={ref} className="ww-roles" style={{ "--step": `${STEP}ms` } as React.CSSProperties} onPointerLeave={() => setHeld(false)}>
      {roles.map((r, i) => (
        <div
          key={r.who}
          className={`ww-role ww-reveal ${seen ? "is-in" : ""} ${on === i ? "is-lit" : ""} ${on === i && !held ? "is-timing" : ""}`}
          style={{ transitionDelay: seen && on < 0 ? `${i * 80}ms` : undefined }}
          onPointerEnter={() => {
            setHeld(true);
            setOn(i);
          }}
          onClick={() => {
            setHeld(true);
            setOn(i);
          }}
        >
          <p className="ww-role-who">{r.who}</p>
          <p className="ww-role-line">{r.line}</p>
          <p className="ww-role-detail">{r.detail}</p>
          <span className="ww-role-timer" aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}
