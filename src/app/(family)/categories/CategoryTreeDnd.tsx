"use client";

import { createContext, useContext, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moveCategoryPage } from "./actions";

// Drag a category card onto another to put it inside that one, or onto the
// "top level" strip to stand it on its own: the same move as Edit → "Sits
// inside", done by hand (as on the Big Day board). Couple / board admin only.

type Ctx = {
  enabled: boolean;
  dragId: string | null;
  overId: string | null;
  canDropOn: (targetId: string | null) => boolean;
  start: (id: string) => void;
  end: () => void;
  over: (id: string | null) => void;
  drop: (targetId: string | null) => void;
};

const TreeDnd = createContext<Ctx | null>(null);
const TOP = "__top__";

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
  const [overId, setOverId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dragging = useRef<string | null>(null);
  const router = useRouter();

  const ctx = useMemo<Ctx>(() => {
    // Inside the dragged card's own branch (itself included)?
    const within = (id: string, root: string) => {
      for (let at: string | null = id; at; at = parents[at] ?? null) if (at === root) return true;
      return false;
    };
    const canDropOn = (target: string | null) => {
      const id = dragging.current;
      if (!id) return false;
      if (target === null) return parents[id] != null;
      return !within(target, id) && parents[id] !== target;
    };
    return {
      enabled,
      dragId,
      overId,
      canDropOn,
      start: (id) => {
        dragging.current = id;
        setError(null);
        setDragId(id);
      },
      end: () => {
        dragging.current = null;
        setDragId(null);
        setOverId(null);
      },
      over: (id) => setOverId((cur) => (cur === id ? cur : id)),
      drop: (target) => {
        const id = dragging.current;
        dragging.current = null;
        setDragId(null);
        setOverId(null);
        if (!id) return;
        const fd = new FormData();
        fd.set("id", id);
        fd.set("parentId", target ?? "");
        startTransition(async () => {
          const result = await moveCategoryPage(fd);
          if (result?.error) setError(result.error);
          else router.refresh();
        });
      },
    };
  }, [enabled, dragId, overId, parents, router]);

  const showTop = enabled && dragId != null && parents[dragId] != null;

  return (
    <TreeDnd.Provider value={ctx}>
      {enabled && (
        <p className="cat-dnd-hint" aria-live="polite">
          {pending ? "Moving…" : error ? <span className="text-alert">{error}</span> : "Drag a card onto another to put it inside."}
        </p>
      )}
      {showTop && (
        <div
          className="cat-dnd-top"
          data-drop={overId === TOP}
          onDragOver={(e) => {
            if (!ctx.canDropOn(null)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            ctx.over(TOP);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) ctx.over(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            ctx.drop(null);
          }}
        >
          Drop here to make it a top-level category
        </div>
      )}
      {children}
    </TreeDnd.Provider>
  );
}

// The .cat-node wrapper around one card: picks it up and takes drops.
export function DragNode({ id, className, children }: { id: string; className: string; children: React.ReactNode }) {
  const ctx = useContext(TreeDnd);
  if (!ctx?.enabled) return <div className={className}>{children}</div>;
  return (
    <div
      className={className}
      draggable
      data-dragging={ctx.dragId === id || undefined}
      data-drop={ctx.overId === id || undefined}
      onDragStart={(e) => {
        // Only the card itself, not a field being typed into inside it.
        const t = e.target as HTMLElement;
        if (t.closest("input, textarea, select")) {
          e.preventDefault();
          return;
        }
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", id);
        ctx.start(id);
      }}
      onDragEnd={() => ctx.end()}
      onDragOver={(e) => {
        if (!ctx.canDropOn(id)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
        ctx.over(id);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null) && ctx.overId === id) ctx.over(null);
      }}
      onDrop={(e) => {
        if (!ctx.canDropOn(id)) return;
        e.preventDefault();
        e.stopPropagation();
        ctx.drop(id);
      }}
    >
      {children}
    </div>
  );
}
