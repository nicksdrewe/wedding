"use client";

import { useState, useTransition } from "react";
import { Check, Undo2, X } from "lucide-react";
import { setOptionStatus, type LineStatus } from "@/lib/options/line-items";

// Winner / Considering / Rejected for one option. Winners count toward the
// budget (and their dates go in the diary); considering is on the board but
// not counted; rejected stays visible, greyed, and never counts. Rejecting
// asks for an optional short reason; any status is one click from any other.
export function StatusControl({
  optionId,
  status,
  reason,
  revalidate,
  disabled = false,
  size = "md",
}: {
  optionId: string;
  status: LineStatus;
  reason?: string | null;
  revalidate?: string;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState("");
  // Shown straight away; the server confirms.
  const [shown, setShown] = useState<LineStatus>(status);
  const [seen, setSeen] = useState(status);
  if (seen !== status) {
    setSeen(status);
    setShown(status);
  }

  function go(next: LineStatus, nextReason: string | null = null) {
    setError(null);
    setAsking(false);
    const before = shown;
    setShown(next);
    start(async () => {
      const r = await setOptionStatus(optionId, next, nextReason, revalidate);
      if (r.error) {
        setShown(before);
        setError(r.error);
      }
    });
  }

  const pad = size === "sm" ? "h-8 px-2.5 text-[11px]" : "h-9 px-3 text-[12px]";
  const seg = (on: boolean, tone: "win" | "mid" | "out") =>
    `inline-flex items-center gap-1 font-serif tracking-[0.02em] transition-colors duration-150 disabled:cursor-not-allowed ${pad} ${
      on
        ? tone === "win"
          ? "bg-accent text-cream"
          : tone === "out"
            ? "bg-ink/70 text-cream"
            : "bg-sec-tint text-ink"
        : "text-ink-soft hover:bg-ink/5 hover:text-ink"
    }`;

  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="radiogroup"
        aria-label="Status"
        className={`inline-flex w-fit overflow-hidden rounded-full border border-ink/15 bg-paper ${pending ? "opacity-70" : ""}`}
      >
        <button
          type="button"
          role="radio"
          aria-checked={shown === "winner"}
          disabled={disabled || pending}
          onClick={() => shown !== "winner" && go("winner")}
          className={seg(shown === "winner", "win")}
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
          Winner
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={shown === "considering"}
          disabled={disabled || pending}
          onClick={() => shown !== "considering" && go("considering")}
          className={`${seg(shown === "considering", "mid")} border-x border-ink/10`}
        >
          {shown === "rejected" && <Undo2 className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />}
          Considering
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={shown === "rejected"}
          disabled={disabled || pending}
          onClick={() => shown !== "rejected" && setAsking((a) => !a)}
          className={seg(shown === "rejected", "out")}
        >
          <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
          {shown === "rejected" ? "Rejected" : "Reject"}
        </button>
      </div>
      {asking && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            go("rejected", why);
            setWhy("");
          }}
        >
          <input
            autoFocus
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            maxLength={300}
            placeholder="Why? (optional) e.g. self-sourcing cheaper"
            aria-label="Reason for rejecting"
            className="field h-9 min-w-[14rem] flex-1 !py-1 text-[13px]"
          />
          <button type="submit" className="btn btn-quiet btn-sm">
            Reject
          </button>
          <button type="button" onClick={() => setAsking(false)} className="btn btn-ghost btn-sm">
            Cancel
          </button>
        </form>
      )}
      {shown === "rejected" && reason && !asking && (
        <p className="font-reading text-[12px] text-ink-soft italic">&ldquo;{reason}&rdquo;</p>
      )}
      {error && <p className="font-reading text-[12px] text-alert">{error}</p>}
    </div>
  );
}
