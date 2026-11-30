"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Questions as an index. The questions sit down the left and a highlight
// glides to whichever one you pick; its answer fills the big panel on the
// right at once, the words rising in quickly. There's no waiting between
// questions, so reading several in a row stays easy. On phones each answer
// opens under its own question instead.
//
// Every answer is in the page (hidden ones use `hidden`), and the same text is
// published as FAQPage data, so search engines see all of it.

export function FaqChat({ items }: { items: readonly { q: string; a: string }[] }) {
  const [on, setOn] = useState(0);
  const markRef = useRef<HTMLSpanElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  // the highlight follows the chosen question
  const place = () => {
    const b = tabs.current[on];
    const m = markRef.current;
    if (!b || !m) return;
    m.style.transform = `translateY(${b.offsetTop}px)`;
    m.style.height = `${b.offsetHeight}px`;
  };
  useLayoutEffect(place);
  useEffect(() => {
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  });

  const pick = (i: number, focus = false) => {
    const n = (i + items.length) % items.length;
    setOn(n);
    if (focus) tabs.current[n]?.focus();
  };

  return (
    <div className="ww-faqx" style={{ "--rows": items.length } as React.CSSProperties}>
      <span ref={markRef} className="ww-faqx-mark" aria-hidden="true" />
      {items.map((f, i) => (
        <FaqRow key={f.q} i={i} n={items.length} q={f.q} a={f.a} active={on === i} tabRef={(el) => (tabs.current[i] = el)} onPick={pick} />
      ))}
    </div>
  );
}

function FaqRow({
  i,
  n,
  q,
  a,
  active,
  tabRef,
  onPick,
}: {
  i: number;
  n: number;
  q: string;
  a: string;
  active: boolean;
  tabRef: (el: HTMLButtonElement | null) => void;
  onPick: (i: number, focus?: boolean) => void;
}) {
  const words = a.split(" ");
  return (
    <>
      <button
        ref={tabRef}
        type="button"
        className={`ww-faqx-q ${active ? "is-on" : ""}`}
        style={{ "--i": i } as React.CSSProperties}
        aria-expanded={active}
        aria-controls={`faq-a-${i}`}
        onClick={() => onPick(i)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            onPick(i + 1, true);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            onPick(i - 1, true);
          }
        }}
      >
        <span className="ww-faqx-n" aria-hidden="true">
          {String(i + 1).padStart(2, "0")}
        </span>
        <span>{q}</span>
      </button>
      <div className="ww-faqx-a" id={`faq-a-${i}`} hidden={!active}>
        <p className="ww-faqx-kicker" aria-hidden="true">
          Question {i + 1} of {n}
        </p>
        <h3 className="ww-faqx-title">{q}</h3>
        <p className="ww-faqx-text">
          {words.map((w, k) => (
            <span key={k}>
              <span style={{ "--w": Math.min(k, 60) } as React.CSSProperties}>{w}</span>{" "}
            </span>
          ))}
        </p>
        <button type="button" className="ww-faqx-next" onClick={() => onPick(i + 1, true)}>
          {i + 1 < n ? "Next question" : "Back to the first"} <span aria-hidden="true">→</span>
        </button>
      </div>
    </>
  );
}
