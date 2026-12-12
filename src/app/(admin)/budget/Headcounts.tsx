"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { deleteHeadcount, saveHeadcount } from "@/lib/options/line-items";

type Row = { key: string; label: string; value: number; linked: number };

// Planner-wide headcounts. Any priced line can follow one (× a multiplier);
// change the number here and every line tied to it is recalculated.
export function Headcounts({ rows, canEdit }: { rows: Row[]; canEdit: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(fn: () => Promise<{ error: string | null }>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else {
        after?.();
        router.refresh();
      }
    });
  }

  return (
    <div className="surface px-5 py-4">
      <p className="font-serif text-[11px] font-medium tracking-[0.08em] text-ink-soft uppercase">Headcounts</p>
      <p className="mt-1 font-reading text-[13px] text-ink-soft">
        Lines priced per head can follow these. Change a number and every linked line recalculates.
      </p>
      {rows.length === 0 && !adding && <p className="mt-3 font-reading text-[13px] text-ink-soft/80">None yet.</p>}
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((r) => (
          <HeadcountRow key={r.key} row={r} canEdit={canEdit} pending={pending} run={run} />
        ))}
      </ul>
      {canEdit &&
        (adding ? (
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            action={(fd) =>
              run(
                () => saveHeadcount({ label: String(fd.get("label") ?? ""), value: Number(fd.get("value") || 0) }),
                () => setAdding(false)
              )
            }
          >
            <label className="min-w-[10rem] flex-1">
              <span className="field-label">Name</span>
              <input name="label" required autoFocus className="field" placeholder="e.g. Children" />
            </label>
            <label className="w-24">
              <span className="field-label">Number</span>
              <input name="value" inputMode="numeric" required className="field tabular-nums" />
            </label>
            <button type="submit" disabled={pending} className="btn btn-sec btn-sm mb-1">
              Add
            </button>
            <button type="button" onClick={() => setAdding(false)} className="btn btn-ghost btn-sm mb-1">
              Cancel
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="btn btn-quiet btn-sm mt-3">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Add a headcount
          </button>
        ))}
      {error && <p className="mt-2 font-reading text-[12px] text-alert">{error}</p>}
    </div>
  );
}

function HeadcountRow({
  row,
  canEdit,
  pending,
  run,
}: {
  row: Row;
  canEdit: boolean;
  pending: boolean;
  run: (fn: () => Promise<{ error: string | null }>, after?: () => void) => void;
}) {
  const [text, setText] = useState(String(row.value));
  const [seen, setSeen] = useState(row.value);
  if (seen !== row.value) {
    setSeen(row.value);
    setText(String(row.value));
  }

  function save() {
    const n = Number(text);
    if (text.trim() === "" || !Number.isInteger(n) || n < 0) return setText(String(row.value));
    if (n === row.value) return;
    run(() => saveHeadcount({ key: row.key, label: row.label, value: n }));
  }

  return (
    <li className="flex items-center gap-3">
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-[14px] text-ink">{row.label}</span>
        <span className="block font-reading text-[12px] text-ink-soft">
          {row.linked === 0 ? "No lines linked" : `${row.linked} line${row.linked === 1 ? "" : "s"} linked`}
        </span>
      </span>
      {canEdit ? (
        <>
          <input
            inputMode="numeric"
            value={text}
            disabled={pending}
            onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, ""))}
            onBlur={save}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            aria-label={`${row.label} headcount`}
            className="field h-10 !min-h-0 w-20 !py-1 text-center tabular-nums"
          />
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (window.confirm(`Remove the “${row.label}” headcount? Linked lines keep their current numbers.`))
                run(() => deleteHeadcount(row.key));
            }}
            aria-label={`Remove ${row.label}`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-alert"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </>
      ) : (
        <span className="font-title text-[20px] tabular-nums">{row.value}</span>
      )}
    </li>
  );
}
