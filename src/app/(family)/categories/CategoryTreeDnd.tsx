"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moveOptionToCategory } from "@/lib/options/line-items";
import { moveCategoryPage, placeCategoryPage } from "./actions";

// Drag and drop on the category tree (couple / board admin), as on the Big
// Day board:
// * the middle of a card: put the held one inside it;
// * near a card's edge: put it just before / after that card (and under the
//   same parent). Hold it there a moment and the two cards either side ease
//   apart to make room;
// * the "top level" strip: stand it on its own.
// An option tablet inside a card can be picked up too and dropped on another
// category, which moves the option there (BBQ lines into the BBQ category).
// The card lifts off when picked up and settles with a little bounce where it lands.

type Zone = "inside" | "before" | "after";
type Axis = "x" | "y";
type Hover = { id: string; zone: Zone; axis: Axis } | null;
type Gap = { back: string | null; fwd: string | null; axis: Axis } | null;
type Neighbours = { prev: string | null; next: string | null };

type Ctx = {
  enabled: boolean;
  dragId: string | null;
  dragOptionId: string | null;
  movingId: string | null;
  landedId: string | null;
  hover: Hover;
  topOver: boolean;
  gap: Gap;
  register: (id: string, el: HTMLElement | null, n: Neighbours) => void;
  start: (id: string, e: React.DragEvent<HTMLElement>, option?: { from: string }) => void;
  end: () => void;
  overCard: (id: string, e: React.DragEvent<HTMLElement>) => boolean;
  leaveCard: (id: string) => void;
  overTop: (on: boolean) => boolean;
  drop: (to: { top: true } | { hover: true }) => void;
};

const TreeDnd = createContext<Ctx | null>(null);
const HOLD_MS = 650;
const EDGE = 0.28;

export function TreeDndProvider({
  enabled,
  parents,
  children,
}: {
  enabled: boolean;
  // Every category's parent (null at the top level).
  parents: Record<string, string | null>;
  children: React.ReactNode;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOptionId, setDragOptionId] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [hover, setHover] = useState<Hover>(null);
  const [topOver, setTopOver] = useState(false);
  const [gap, setGap] = useState<Gap>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const dragging = useRef<string | null>(null);
  // Set while an option tablet (not a category) is held: the category it came from.
  const optionFrom = useRef<string | null>(null);
  const hoverRef = useRef<Hover>(null);
  const els = useRef(new Map<string, { el: HTMLElement; n: Neighbours }>());
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  const reset = useCallback(() => {
    clearHold();
    dragging.current = null;
    optionFrom.current = null;
    hoverRef.current = null;
    setDragId(null);
    setDragOptionId(null);
    setHover(null);
    setGap(null);
    setTopOver(false);
  }, []);

  useEffect(() => () => clearHold(), []);

  // Once the move has landed (the page has refreshed), the card settles.
  useEffect(() => {
    if (!landedId) return;
    const t = setTimeout(() => setLandedId(null), 900);
    return () => clearTimeout(t);
  }, [landedId]);

  const ctx = useMemo<Ctx>(() => {
    // Inside the dragged card's own branch (itself included)?
    const within = (id: string | null, root: string) => {
      for (let at = id; at; at = parents[at] ?? null) if (at === root) return true;
      return false;
    };

    // Which way this card's row of siblings runs: side by side (wide-screen
    // org chart, the grid) or stacked (the indented tree on phones).
    const axisOf = (id: string): Axis => {
      const me = els.current.get(id);
      if (!me) return "y";
      const other = els.current.get(me.n.next ?? "") ?? els.current.get(me.n.prev ?? "");
      if (other) {
        const a = me.el.getBoundingClientRect();
        const b = other.el.getBoundingClientRect();
        return Math.abs(b.left - a.left) > Math.abs(b.top - a.top) ? "x" : "y";
      }
      return "y";
    };

    const setHoverBoth = (h: Hover) => {
      const cur = hoverRef.current;
      if (cur?.id === h?.id && cur?.zone === h?.zone) return;
      hoverRef.current = h;
      setHover(h);
      clearHold();
      setGap(null);
      if (h && h.zone !== "inside") {
        // Held near the edge for a moment: open a gap between the two cards.
        holdTimer.current = setTimeout(() => {
          const n = els.current.get(h.id)?.n;
          setGap(
            h.zone === "before"
              ? { back: n?.prev ?? null, fwd: h.id, axis: h.axis }
              : { back: h.id, fwd: n?.next ?? null, axis: h.axis }
          );
        }, HOLD_MS);
      }
    };

    const commit = (id: string, run: () => Promise<{ error: string | null } | undefined>) => {
      setMovingId(id);
      startTransition(async () => {
        const result = await run();
        if (result?.error) {
          setError(result.error);
          setMovingId(null);
          return;
        }
        router.refresh();
        setMovingId(null);
        setLandedId(id);
      });
    };

    return {
      enabled,
      dragId,
      dragOptionId,
      movingId,
      landedId,
      hover,
      topOver,
      gap,
      register: (id, el, n) => {
        if (el) els.current.set(id, { el, n });
        else els.current.delete(id);
      },
      start: (id, e, option) => {
        dragging.current = id;
        optionFrom.current = option?.from ?? null;
        setError(null);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", id);
        // Picked up: the ghost under the pointer tilts and casts a deeper shadow.
        const card = e.currentTarget;
        const rect = card.getBoundingClientRect();
        const lift = document.createElement("div");
        lift.className = "cat-dnd-lift";
        const copy = card.cloneNode(true) as HTMLElement;
        copy.removeAttribute("data-dragging");
        copy.style.width = `${rect.width}px`;
        lift.appendChild(copy);
        document.body.appendChild(lift);
        e.dataTransfer.setDragImage(lift, e.clientX - rect.left + 28, e.clientY - rect.top + 28);
        setTimeout(() => lift.remove(), 0);
        // Leave the card's own spot faded a frame later, after the ghost is taken.
        requestAnimationFrame(() => (option ? setDragOptionId(id) : setDragId(id)));
      },
      end: reset,
      overCard: (id, e) => {
        const held = dragging.current;
        if (!held) return false;
        if (optionFrom.current) {
          // An option goes into whichever category it's dropped on.
          if (optionFrom.current === id) return false;
          setHoverBoth({ id, zone: "inside", axis: "y" });
          return true;
        }
        if (within(id, held)) return false;
        const axis = axisOf(id);
        const r = e.currentTarget.getBoundingClientRect();
        const f = axis === "x" ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
        let zone: Zone = f < EDGE ? "before" : f > 1 - EDGE ? "after" : "inside";
        if (zone === "inside" && parents[held] === id) {
          // Already inside this one: treat the middle as "next to it" instead.
          zone = f < 0.5 ? "before" : "after";
        }
        setHoverBoth({ id, zone, axis });
        return true;
      },
      leaveCard: (id) => {
        // An edge (and its gap) stays live while the pointer crosses the gap.
        if (hoverRef.current?.id === id && hoverRef.current.zone === "inside") setHoverBoth(null);
      },
      overTop: (on) => {
        const held = dragging.current;
        const ok = !!held && !optionFrom.current && parents[held] != null;
        if (on && ok) setHoverBoth(null);
        setTopOver(on && ok);
        return ok;
      },
      drop: (to) => {
        const held = dragging.current;
        const h = hoverRef.current;
        const isOption = optionFrom.current != null;
        reset();
        if (!held) return;
        if (isOption) {
          if (h && h.zone === "inside") commit(h.id, () => moveOptionToCategory(held, h.id));
          return;
        }
        if ("top" in to) {
          const fd = new FormData();
          fd.set("id", held);
          fd.set("parentId", "");
          commit(held, () => moveCategoryPage(fd));
          return;
        }
        if (!h || h.id === held) return;
        if (h.zone === "inside") {
          const fd = new FormData();
          fd.set("id", held);
          fd.set("parentId", h.id);
          commit(held, () => moveCategoryPage(fd));
        } else {
          commit(held, () => placeCategoryPage(held, h.id, h.zone as "before" | "after"));
        }
      },
    };
  }, [enabled, dragId, dragOptionId, movingId, landedId, hover, topOver, gap, parents, router, reset]);

  const showTop = enabled && dragId != null && parents[dragId] != null;

  return (
    <TreeDnd.Provider value={ctx}>
      {enabled && (
        <p className="cat-dnd-hint" aria-live="polite">
          {pending ? (
            "Moving…"
          ) : error ? (
            <span className="text-alert">{error}</span>
          ) : (
            "Drag a card onto another to put it inside, or between two to change the order."
          )}
        </p>
      )}
      {showTop && (
        <div
          className="cat-dnd-top"
          data-drop={topOver}
          onDragOver={(e) => {
            if (!ctx.overTop(true)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) ctx.overTop(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            ctx.drop({ top: true });
          }}
        >
          Drop here to make it a top-level category
        </div>
      )}
      <div
        // Between cards (in the gap they opened) still counts as the edge.
        onDragOver={(e) => {
          if (ctx.hover && ctx.hover.zone !== "inside") {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(e) => {
          if (ctx.hover && ctx.hover.zone !== "inside") {
            e.preventDefault();
            ctx.drop({ hover: true });
          }
        }}
      >
        {children}
      </div>
    </TreeDnd.Provider>
  );
}

// The .cat-node wrapper around one card: picks it up, takes drops, and eases
// aside to make room.
export function DragNode({
  id,
  prev = null,
  next = null,
  className,
  children,
}: {
  id: string;
  // The cards either side of it in its row (same parent), for opening a gap.
  prev?: string | null;
  next?: string | null;
  className: string;
  children: React.ReactNode;
}) {
  const ctx = useContext(TreeDnd);
  const register = ctx?.register;
  const ref = useCallback(
    (el: HTMLDivElement | null) => register?.(id, el, { prev, next }),
    [register, id, prev, next]
  );
  if (!ctx?.enabled) return <div className={className}>{children}</div>;

  const h = ctx.hover?.id === id ? ctx.hover : null;
  const shift = ctx.gap?.back === id ? "back" : ctx.gap?.fwd === id ? "fwd" : undefined;
  return (
    <div
      ref={ref}
      className={className}
      draggable={ctx.movingId == null}
      data-dragging={ctx.dragId === id || undefined}
      data-moving={ctx.movingId === id || undefined}
      data-landed={ctx.landedId === id || undefined}
      data-drop={h?.zone === "inside" || undefined}
      data-edge={h && h.zone !== "inside" ? h.zone : undefined}
      data-shift={shift}
      data-axis={h?.axis ?? (shift ? ctx.gap?.axis : undefined)}
      onDragStart={(e) => {
        // Only the card itself, not a field being typed into inside it.
        if ((e.target as HTMLElement).closest("input, textarea, select")) {
          e.preventDefault();
          return;
        }
        e.stopPropagation();
        ctx.start(id, e);
      }}
      onDragEnd={() => ctx.end()}
      onDragOver={(e) => {
        if (!ctx.overCard(id, e)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) ctx.leaveCard(id);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        ctx.drop({ hover: true });
      }}
    >
      {children}
    </div>
  );
}

// Props for an option tablet inside a category card: it can be picked up and
// dropped on another category. Nothing when drag and drop is off.
export function useOptionDrag(optionId: string, categoryId: string): React.HTMLAttributes<HTMLDivElement> & {
  draggable?: boolean;
  "data-dragging"?: boolean;
} {
  const ctx = useContext(TreeDnd);
  if (!ctx?.enabled) return {};
  return {
    draggable: ctx.movingId == null,
    "data-dragging": ctx.dragOptionId === optionId || undefined,
    className: "cat-opt-drag",
    onDragStart: (e) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) {
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      ctx.start(optionId, e, { from: categoryId });
    },
    onDragEnd: (e) => {
      e.stopPropagation();
      ctx.end();
    },
  };
}
