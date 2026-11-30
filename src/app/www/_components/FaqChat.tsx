"use client";

import { useState } from "react";

// Questions as a conversation: open one and it's asked as a message, the
// other side types for a moment, and the answer arrives as a reply. Several
// can be open at once. The answers are in the page from the start (and in the
// FAQPage data), so nothing is hidden from search engines or screen readers.

export function FaqChat({ items }: { items: readonly { q: string; a: string }[] }) {
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  const toggle = (i: number) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <div className="ww-chat">
      {items.map((f, i) => {
        const on = open.has(i);
        return (
          <div key={f.q} className={`ww-chat-item ${on ? "is-open" : ""}`} style={{ "--i": i } as React.CSSProperties}>
            <h3 className="ww-chat-q">
              <button type="button" aria-expanded={on} aria-controls={`faq-${i}`} id={`faq-q-${i}`} onClick={() => toggle(i)}>
                <span className="ww-chat-mark" aria-hidden="true">
                  ?
                </span>
                <span className="ww-chat-text">{f.q}</span>
                <span className="ww-chat-plus" aria-hidden="true" />
              </button>
            </h3>
            <div className="ww-chat-body" id={`faq-${i}`} role="region" aria-labelledby={`faq-q-${i}`}>
              <div className="ww-chat-inner">
                <div className="ww-thread">
                  <p className="ww-bubble ww-bubble-them">{f.q}</p>
                  <span className="ww-typing" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <p className="ww-bubble ww-bubble-us">{f.a}</p>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
