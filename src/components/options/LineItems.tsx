"use client";

import { useMemo, useState, useTransition } from "react";
import { CalendarDays, ChevronDown, Link2, Minus, Plus, Trash2, Unlink, Users } from "lucide-react";
import type { Currency } from "@/lib/currency/convert";
import { deleteOption } from "@/lib/options/actions";
import { linkOptionHeadcount, saveLineItem, setOptionQuantity, type LineStatus } from "@/lib/options/line-items";
import { StatusControl } from "./StatusControl";

// The priced lines on a category board: unit price × quantity, a status each
// (winner counts, considering doesn't, rejected stays greyed and never
// counts), where each line came from, and quantities that can follow a
// planner-wide headcount. Line totals are worked out by the database
// (0066_line_items.sql); this only shows them and writes the inputs.

export type Headcount = { key: string; label: string; value: number };

export type LineItem = {
  id: string;
  name: string;
  notes: string | null;
  status: LineStatus;
  statusReason: string | null;
  quantity: number | null;
  unitLabel: string | null;
  headcountKey: string | null;
  multiplier: number;
  source: string | null;
  sourceRef: string | null;
  optionDate: string | null;
  optionEndDate: string | null;
  unitPrice: number | null;
  lineTotal: number | null;
  currency: Currency;
  costsHidden: boolean;
};

const ORDER: Record<LineStatus, number> = { winner: 0, considering: 1, rejected: 2 };

function money(n: number, currency: Currency) {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
}

function sumBy(lines: LineItem[], status: LineStatus) {
  const by = new Map<Currency, number>();
  for (const l of lines) {
    if (l.status !== status || l.costsHidden || l.lineTotal == null) continue;
    by.set(l.currency, (by.get(l.currency) ?? 0) + l.lineTotal);
  }
  return [...by.entries()].map(([c, n]) => money(n, c)).join(" + ");
}

function niceQty(n: number | null) {
  if (n == null) return "";
  return String(Math.round(n * 1000) / 1000);
}

function dateRange(a: string | null, b: string | null) {
  if (!a) return null;
  const f = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return b && b > a ? `${f(a)} – ${f(b)}` : f(a);
}

export function LineItems({
  lines,
  headcounts,
  sources,
  groupId,
  revalidate,
  canEdit,
  canDecide,
  canDelete,
  showCosts,
}: {
  lines: LineItem[];
  headcounts: Headcount[];
  // Every source already used on the planner, to suggest when typing one.
  sources: string[];
  groupId: string;
  revalidate: string;
  // May add and edit lines (the couple, or Can edit on the category).
  canEdit: boolean;
  // May set winner / considering / rejected (the couple on a category board).
  canDecide: boolean;
  canDelete: boolean;
  // May see prices here at all.
  showCosts: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const sorted = useMemo(
    () => [...lines].sort((a, b) => ORDER[a.status] - ORDER[b.status]),
    [lines]
  );
  const counted = sumBy(lines, "winner");
  const cut = sumBy(lines, "rejected");
  const listId = `sources-${groupId}`;

  if (lines.length === 0 && !canEdit) return null;

  return (
    <section aria-label="Priced lines" className="surface overflow-hidden">
      {lines.length > 0 && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-ink/8 bg-cream-deep/40 px-4 py-3 sm:px-5">
          <p className="font-serif text-[11px] font-medium tracking-[0.08em] text-ink-soft uppercase">
            {lines.length} line{lines.length === 1 ? "" : "s"}
          </p>
          {showCosts && (
            <p className="font-serif text-[13px] tabular-nums text-ink-soft">
              {counted && (
                <>
                  Counted <span className="font-semibold text-accent">{counted}</span>
                </>
              )}
              {counted && cut && <span aria-hidden="true"> · </span>}
              {cut && (
                <>
                  Rejected <span className="line-through decoration-ink/40">{cut}</span>
                </>
              )}
            </p>
          )}
        </div>
      )}

      <datalist id={listId}>
        {sources.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <ul className="divide-y divide-ink/8">
        {sorted.map((line) => (
          <LineRow
            key={line.id}
            line={line}
            headcounts={headcounts}
            revalidate={revalidate}
            canEdit={canEdit}
            canDecide={canDecide}
            canDelete={canDelete}
            showCosts={showCosts && !line.costsHidden}
            sourceList={listId}
          />
        ))}
      </ul>

      {canEdit && (
        <div className={lines.length > 0 ? "border-t border-ink/8 px-4 py-3 sm:px-5" : "px-4 py-3 sm:px-5"}>
          {adding ? (
            <LineForm
              groupId={groupId}
              revalidate={revalidate}
              showCosts={showCosts}
              sourceList={listId}
              onDone={() => setAdding(false)}
            />
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="btn btn-quiet btn-sm">
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              Add a priced line
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function LineRow({
  line,
  headcounts,
  revalidate,
  canEdit,
  canDecide,
  canDelete,
  showCosts,
  sourceList,
}: {
  line: LineItem;
  headcounts: Headcount[];
  revalidate: string;
  canEdit: boolean;
  canDecide: boolean;
  canDelete: boolean;
  showCosts: boolean;
  sourceList: string;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const rejected = line.status === "rejected";
  const linked = headcounts.find((h) => h.key === line.headcountKey) ?? null;

  // The quantity shown straight away while the server works out the total.
  const [qty, setQty] = useState(niceQty(line.quantity));
  const [seenQty, setSeenQty] = useState(line.quantity);
  if (seenQty !== line.quantity) {
    setSeenQty(line.quantity);
    setQty(niceQty(line.quantity));
  }
  const shownQty = Number(qty);
  const liveTotal =
    line.unitPrice != null && qty !== "" && Number.isFinite(shownQty)
      ? Math.round(line.unitPrice * shownQty * 100) / 100
      : line.lineTotal;

  function commitQty(next: number) {
    if (!Number.isFinite(next) || next < 0) {
      setQty(niceQty(line.quantity));
      return;
    }
    if (next === line.quantity) return;
    setQty(niceQty(next));
    setError(null);
    start(async () => {
      const r = await setOptionQuantity(line.id, next, revalidate);
      if (r.error) {
        setError(r.error);
        setQty(niceQty(line.quantity));
      }
    });
  }

  function link(key: string | null) {
    setError(null);
    start(async () => {
      let multiplier = 1;
      const h = headcounts.find((x) => x.key === key);
      if (h && h.value > 0 && line.quantity != null) {
        const m = line.quantity / h.value;
        if (Number.isInteger(m) && m > 0) multiplier = m;
      }
      const r = await linkOptionHeadcount(line.id, key, multiplier, revalidate);
      if (r.error) setError(r.error);
    });
  }

  function remove() {
    if (!window.confirm(`Delete “${line.name}”? This can't be undone. To keep a record of it, reject it instead.`)) return;
    start(async () => {
      const r = await deleteOption(line.id, revalidate);
      if (r.error) setError(r.error);
    });
  }

  const when = dateRange(line.optionDate, line.optionEndDate);
  const step = line.quantity != null && line.quantity >= 20 ? 5 : 1;

  return (
    <li className={`px-4 py-3.5 transition-colors sm:px-5 ${line.status === "winner" ? "bg-accent/[0.04]" : ""}`}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:gap-5">
        {/* What it is */}
        <div className={`min-w-0 ${rejected ? "opacity-55" : ""}`}>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="group flex max-w-full items-start gap-1.5 text-left"
          >
            <span className={`font-serif text-[14px] font-semibold text-ink ${rejected ? "line-through decoration-ink/40" : ""}`}>{line.name}</span>
            <ChevronDown
              className={`mt-0.5 h-4 w-4 shrink-0 text-ink-soft/60 transition-transform group-hover:text-ink ${open ? "rotate-180" : ""}`}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {line.source && (
              <span className="chip !py-0.5 !text-[11px]" title={line.sourceRef ? `Supplier code ${line.sourceRef}` : undefined}>
                {line.source}
                {line.sourceRef && <span className="text-ink-soft/70">· {line.sourceRef}</span>}
              </span>
            )}
            {when && (
              <span className="inline-flex items-center gap-1 font-reading text-[12px] text-ink-soft">
                <CalendarDays className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                {when}
              </span>
            )}
          </div>
        </div>

        {/* How many */}
        <div className="flex flex-wrap items-center gap-2">
          <div className={`inline-flex items-center rounded-full border border-ink/15 bg-paper ${pending ? "opacity-70" : ""}`}>
            <button
              type="button"
              aria-label={`One fewer ${line.unitLabel ?? ""}`.trim()}
              disabled={!canEdit || pending || shownQty <= 0}
              onClick={() => commitQty(Math.max(0, (line.quantity ?? 0) - step))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" strokeWidth={2.5} />
            </button>
            <input
              inputMode="decimal"
              value={qty}
              disabled={!canEdit || pending}
              onChange={(e) => setQty(e.target.value.replace(/[^0-9.]/g, ""))}
              onBlur={() => commitQty(qty === "" ? NaN : Number(qty))}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
                if (e.key === "Escape") setQty(niceQty(line.quantity));
              }}
              aria-label={`Quantity${line.unitLabel ? ` (${line.unitLabel})` : ""}`}
              title={linked ? `Following ${linked.label}. Typing a number unlinks it.` : undefined}
              className="w-[5ch] bg-transparent text-center font-serif text-[14px] tabular-nums text-ink outline-none disabled:text-ink-soft"
            />
            <button
              type="button"
              aria-label={`One more ${line.unitLabel ?? ""}`.trim()}
              disabled={!canEdit || pending}
              onClick={() => commitQty((line.quantity ?? 0) + step)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
            </button>
          </div>
          <span className="font-reading text-[12px] text-ink-soft">{line.unitLabel ?? ""}</span>
          {linked ? (
            <span className="chip chip-sec !py-0.5 !text-[11px]">
              <Users className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
              {linked.label}
              {line.multiplier !== 1 && ` × ${niceQty(line.multiplier)}`}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => link(null)}
                  disabled={pending}
                  aria-label={`Stop following ${linked.label}`}
                  title="Unlink: keep this number, set it by hand"
                  className="-mr-1 ml-0.5 flex h-5 w-5 items-center justify-center rounded-full hover:bg-ink/10"
                >
                  <Unlink className="h-3 w-3" strokeWidth={2.25} />
                </button>
              )}
            </span>
          ) : (
            canEdit &&
            headcounts.length > 0 && (
              <label className="relative inline-flex items-center">
                <span className="sr-only">Follow a headcount</span>
                <Link2 className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-ink-soft" strokeWidth={2} aria-hidden="true" />
                <select
                  value=""
                  disabled={pending}
                  onChange={(e) => e.target.value && link(e.target.value)}
                  className="h-8 cursor-pointer appearance-none rounded-full border border-dashed border-ink/20 bg-transparent pr-2.5 pl-7 font-reading text-[12px] text-ink-soft hover:border-ink/40"
                >
                  <option value="">Link</option>
                  {headcounts.map((h) => (
                    <option key={h.key} value={h.key}>
                      {h.label} ({h.value})
                    </option>
                  ))}
                </select>
              </label>
            )
          )}
        </div>

        {/* What it costs */}
        {showCosts ? (
          <div className="flex items-baseline justify-between gap-3 md:block md:min-w-[8.5rem] md:text-right">
            <span className="font-reading text-[12px] text-ink-soft tabular-nums">
              {line.unitPrice != null ? `${money(line.unitPrice, line.currency)} each` : "No price"}
            </span>
            <span
              className={`block font-serif text-[16px] font-semibold tabular-nums ${
                rejected ? "text-ink-soft/60 line-through decoration-ink/40" : line.status === "winner" ? "text-ink" : "text-ink-soft"
              }`}
            >
              {liveTotal != null ? money(liveTotal, line.currency) : "—"}
            </span>
          </div>
        ) : (
          <span className="hidden md:block" />
        )}
      </div>

      <div className="mt-2.5">
        <StatusControl
          optionId={line.id}
          status={line.status}
          reason={line.statusReason}
          revalidate={revalidate}
          disabled={!canDecide}
          size="sm"
        />
      </div>

      {open && (
        <div className="mt-3 rounded-xl bg-cream-deep/40 p-4">
          {editing ? (
            <LineForm
              line={line}
              revalidate={revalidate}
              showCosts={showCosts}
              sourceList={sourceList}
              onDone={() => setEditing(false)}
            />
          ) : (
            <>
              <p className="font-reading text-[13px] text-ink">{line.notes || "No notes."}</p>
              {line.unitPrice != null && line.unitPrice !== Math.round(line.unitPrice * 100) / 100 && showCosts && (
                <p className="mt-1 font-reading text-[12px] text-ink-soft">Exact unit price {line.unitPrice} {line.currency}.</p>
              )}
              {canEdit && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEditing(true)} className="btn btn-quiet btn-sm">
                    Edit line
                  </button>
                  {canDelete && (
                    <button type="button" onClick={remove} disabled={pending} className="btn btn-danger btn-sm">
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {error && <p className="mt-2 font-reading text-[12px] text-alert">{error}</p>}
    </li>
  );
}

function LineForm({
  line,
  groupId,
  revalidate,
  showCosts,
  sourceList,
  onDone,
}: {
  line?: LineItem;
  groupId?: string;
  revalidate: string;
  showCosts: boolean;
  sourceList: string;
  onDone: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  return (
    <form
      action={(fd) =>
        start(async () => {
          setError(null);
          const r = await saveLineItem(fd);
          if (r.error) return setError(r.error);
          onDone();
        })
      }
      className="grid grid-cols-2 gap-3 sm:grid-cols-6"
    >
      {line ? <input type="hidden" name="id" value={line.id} /> : <input type="hidden" name="groupId" value={groupId} />}
      <input type="hidden" name="revalidate" value={revalidate} />
      <input type="hidden" name="quantityTouched" value={touched ? "1" : "0"} />
      <label className="col-span-2 sm:col-span-4">
        <span className="field-label">Name</span>
        <input name="name" required defaultValue={line?.name} className="field" placeholder="e.g. Photographer, 14h" />
      </label>
      {!line && (
        <label className="col-span-2">
          <span className="field-label">Status</span>
          <select name="status" defaultValue="considering" className="field">
            <option value="considering">Considering</option>
            <option value="winner">Winner</option>
          </select>
        </label>
      )}
      {showCosts && (
        <>
          <input type="hidden" name="hasCostFields" value="1" />
          <label className="col-span-1 sm:col-span-2">
            <span className="field-label">Unit price</span>
            <input name="unitPrice" inputMode="decimal" defaultValue={line?.unitPrice ?? ""} className="field tabular-nums" placeholder="0.00" />
          </label>
          <label className="col-span-1">
            <span className="field-label">Currency</span>
            <select name="currency" defaultValue={line?.currency ?? "EUR"} className="field">
              <option value="EUR">€ EUR</option>
              <option value="GBP">£ GBP</option>
            </select>
          </label>
        </>
      )}
      <label className="col-span-1">
        <span className="field-label">Quantity</span>
        <input
          name="quantity"
          inputMode="decimal"
          defaultValue={line ? niceQty(line.quantity) : "1"}
          onChange={() => setTouched(true)}
          className="field tabular-nums"
        />
      </label>
      <label className="col-span-1 sm:col-span-2">
        <span className="field-label">Per</span>
        <input name="unitLabel" defaultValue={line?.unitLabel ?? ""} className="field" placeholder="guests, hours, flat…" />
      </label>
      <label className="col-span-2 sm:col-span-4">
        <span className="field-label">Source</span>
        <input name="source" list={sourceList} defaultValue={line?.source ?? ""} className="field" placeholder="e.g. Self-sourced, Aunt (florist)" />
      </label>
      <label className="col-span-2">
        <span className="field-label">Supplier code</span>
        <input name="sourceRef" defaultValue={line?.sourceRef ?? ""} className="field" placeholder="Optional" />
      </label>
      <label className="col-span-1 sm:col-span-3">
        <span className="field-label">Date</span>
        <input type="date" name="optionDate" defaultValue={line?.optionDate ?? ""} className="field" />
      </label>
      <label className="col-span-1 sm:col-span-3">
        <span className="field-label">Until (optional)</span>
        <input type="date" name="optionEndDate" defaultValue={line?.optionEndDate ?? ""} className="field" />
      </label>
      <label className="col-span-2 sm:col-span-6">
        <span className="field-label">Notes</span>
        <textarea name="notes" rows={2} defaultValue={line?.notes ?? ""} className="field" />
      </label>
      <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-6">
        <button type="submit" disabled={pending} className="btn btn-sec btn-sm">
          {pending ? "Saving…" : line ? "Save line" : "Add line"}
        </button>
        <button type="button" onClick={onDone} className="btn btn-ghost btn-sm">
          Cancel
        </button>
        {line?.headcountKey && (
          <span className="font-reading text-[12px] text-ink-soft">Changing the quantity here unlinks it from its headcount.</span>
        )}
        {error && <span className="w-full font-reading text-[12px] text-alert">{error}</span>}
      </div>
    </form>
  );
}
