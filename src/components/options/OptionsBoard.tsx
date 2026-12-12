import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/EmptyState";
import { AddOptionForm } from "./AddOptionForm";
import { OptionCard, type OptionDetail } from "./OptionCard";
import { LineItems, type Headcount, type LineItem } from "./LineItems";
import type { LineStatus } from "@/lib/options/line-items";
import { categoryPathLabels } from "@/lib/categories/tree";
import { optionFieldsFor } from "@/lib/options/kinds";
import type { CostItemRow, CostItemLinkInfo } from "./CostItemsPanel";
import { readOptionCosts } from "@/lib/options/costs";
import { getCurrentProfile } from "@/lib/auth/roles";
import { loadFeedback } from "@/lib/feedback/load";

// The visual option board for a category page: every page_option in the
// group, shown as an image-first card that expands (via Disclosure) into
// the full detail — all images, description, web link, contact info, its
// cost breakdown (option_cost_items — see 0026_option_cost_items.sql), and
// the mark-as-winner action. This is deliberately separate from
// OptionGroupPanel/OptionsGrid (the compare-and-commit ritual used here
// previously, and still used as-is by Project Management's standalone
// groups at /project) rather than a shared rewrite of it, since the two
// screens now want different interactions over the same page_options rows.
export async function OptionsBoard({
  groupId,
  categoryPageId,
  revalidate,
  isCouple,
  isRealCouple = isCouple,
  costAccess,
  showCommsLink = false,
  optionKind = null,
  categoryChoices,
}: {
  // Other categories this board's options could be moved or linked to,
  // labelled by full path. Defaults to every category the viewer can see.
  categoryChoices?: { id: string; title: string }[];
  // The category's kind of options (0046); null shows every box.
  optionKind?: string | null;
  groupId: string;
  categoryPageId: string | null;
  revalidate: string;
  // "May add and edit options on this board" — true for the couple and for
  // anyone given Can edit on the category (0033_party_planner_access.sql).
  isCouple: boolean;
  // The couple themselves: the only ones who may delete a category option,
  // choose the winner, or link a cost line into another category.
  isRealCouple?: boolean;
  // Whether this viewer may see prices on this board (the page's resolved
  // cost_access) — decides whether the add-option form offers cost inputs.
  // Each card additionally hides its own costs when RLS withheld them.
  costAccess: boolean;
  // Offer each option's link to its organising-comms entries (0043).
  showCommsLink?: boolean;
}) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("page_options")
    .select(
      "id, name, description, web_link, option_date, option_end_date, contact_name, contact_phone, contact_email, latitude, longitude, nights, sleeps, is_winner, status, status_reason, quantity, unit_label, headcount_key, headcount_multiplier, source, source_ref, page_option_images(id, image_url, sort_order), page_option_costs(predicted_cost_min, predicted_cost_max, actual_cost, currency, unit_price)"
    )
    .eq("option_group_id", groupId)
    .order("created_at")
    .order("sort_order", { referencedTable: "page_option_images", ascending: true });

  const optionIds = (data ?? []).map((o) => o.id);

  // Votes and comments for every card on the board, in two queries.
  const profile = await getCurrentProfile();
  const feedbackByOption = await loadFeedback(supabase, "page_option", optionIds, profile?.id ?? null);

  const { data: costItemRows } = optionIds.length > 0
    ? await supabase
        .from("option_cost_items")
        .select("id, page_option_id, name, kind, quantity, rate, amount")
        .in("page_option_id", optionIds)
        .order("created_at")
    : { data: [] };

  const costItemsByOption: Record<string, CostItemRow[]> = {};
  for (const item of costItemRows ?? []) {
    const list = costItemsByOption[item.page_option_id] ?? [];
    list.push({ id: item.id, name: item.name, kind: item.kind, quantity: item.quantity, rate: item.rate, amount: item.amount });
    costItemsByOption[item.page_option_id] = list;
  }

  // Linking a cost line into another category (0026_option_cost_items.sql)
  // only makes sense from a real category board, not Project Management's
  // standalone comparisons — categoryPageId is null there.
  let otherCategories: { id: string; title: string }[] = [];
  let linksByItem: Record<string, CostItemLinkInfo[]> = {};
  if (categoryPageId && isRealCouple) {
    const costItemIds = (costItemRows ?? []).map((i) => i.id);
    const [{ data: categories }, { data: links }] = await Promise.all([
      supabase.from("category_pages").select("id, title, parent_id").order("title"),
      costItemIds.length > 0
        ? supabase
            .from("cost_item_links")
            .select("id, source_cost_item_id, category_pages!linked_category_page_id (title)")
            .in("source_cost_item_id", costItemIds)
        : Promise.resolve({ data: [] }),
    ]);
    // Labelled by full path so two "Breakfast"s are told apart.
    const labelled = categoryPathLabels(categories ?? []);
    otherCategories = categoryChoices ?? labelled.filter((c) => c.id !== categoryPageId).map((c) => ({ id: c.id, title: c.label }));
    linksByItem = (links ?? []).reduce<Record<string, CostItemLinkInfo[]>>((acc, l) => {
      const category = Array.isArray(l.category_pages) ? l.category_pages[0] : l.category_pages;
      const entry = { id: l.id, categoryTitle: category?.title ?? "Unknown" };
      acc[l.source_cost_item_id] = [...(acc[l.source_cost_item_id] ?? []), entry];
      return acc;
    }, {});
  }

  // Priced lines (a unit price, a quantity or a source: 0066) are listed
  // compactly; everything else keeps its picture card.
  const unitPriceOf = (o: { page_option_costs?: unknown }) => {
    const raw = o.page_option_costs;
    const c = (Array.isArray(raw) ? raw[0] : raw) as { unit_price?: number | string | null } | null | undefined;
    return c?.unit_price == null ? null : Number(c.unit_price);
  };
  const isLine = (o: { quantity: unknown; source: unknown; page_option_costs?: unknown }) =>
    o.quantity != null || o.source != null || unitPriceOf(o) != null;
  const lineRows = (data ?? []).filter(isLine);
  const cardRows = (data ?? []).filter((o) => !isLine(o));

  const lines: LineItem[] = lineRows.map((o) => {
    const costs = readOptionCosts(o);
    return {
      id: o.id,
      name: o.name,
      notes: o.description,
      status: (o.status ?? (o.is_winner ? "winner" : "considering")) as LineStatus,
      statusReason: o.status_reason ?? null,
      quantity: o.quantity == null ? null : Number(o.quantity),
      unitLabel: o.unit_label ?? null,
      headcountKey: o.headcount_key ?? null,
      multiplier: o.headcount_multiplier == null ? 1 : Number(o.headcount_multiplier),
      source: o.source ?? null,
      sourceRef: o.source_ref ?? null,
      optionDate: o.option_date ?? null,
      optionEndDate: o.option_end_date ?? null,
      unitPrice: unitPriceOf(o),
      lineTotal: costs.actual_cost == null ? null : Number(costs.actual_cost),
      currency: costs.currency,
      costsHidden: costs.costs_hidden,
    };
  });

  // Planner-wide headcounts, and every source already in use (suggestions).
  const [{ data: headcountRows }, { data: sourceRows }] = await Promise.all([
    supabase.from("planner_headcounts").select("key, label, value").order("sort_order"),
    supabase.from("page_options").select("source").not("source", "is", null).limit(1000),
  ]);
  const headcounts: Headcount[] = (headcountRows ?? []).map((h) => ({ key: h.key, label: h.label, value: Number(h.value) }));
  const sources = [...new Set(["Self-sourced", ...(sourceRows ?? []).map((r) => r.source as string)])].sort((a, b) => a.localeCompare(b));

  const options: OptionDetail[] = cardRows.map((o) => ({
    id: o.id,
    name: o.name,
    description: o.description,
    web_link: o.web_link,
    ...readOptionCosts(o),
    option_date: o.option_date,
    contact_name: o.contact_name,
    contact_phone: o.contact_phone,
    contact_email: o.contact_email,
    latitude: o.latitude,
    longitude: o.longitude,
    nights: o.nights,
    sleeps: o.sleeps,
    is_winner: o.is_winner,
    status: (o.status ?? (o.is_winner ? "winner" : "considering")) as LineStatus,
    status_reason: o.status_reason ?? null,
    images: (o.page_option_images ?? []).map(
      (img: { id: string; image_url: string; sort_order: number }) => ({
        id: img.id,
        image_url: img.image_url,
        sort_order: img.sort_order,
      })
    ),
  }));

  return (
    <div className="mt-3 flex flex-col gap-4">
      {(lines.length > 0 || isCouple) && (
        <LineItems
          lines={lines}
          headcounts={headcounts}
          sources={sources}
          groupId={groupId}
          revalidate={revalidate}
          canEdit={isCouple}
          canDecide={isRealCouple}
          canDelete={isRealCouple}
          showCosts={costAccess}
        />
      )}
      {options.length === 0 && lines.length > 0 ? null : options.length === 0 ? (
        <EmptyState
          title="No options yet"
          hint={
            isCouple
              ? "Add the first option below to start the board."
              : "Nothing has been added here yet."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {options.map((option) => (
            <OptionCard
              key={option.id}
              option={option}
              isCouple={isCouple}
              canDelete={isRealCouple}
              canPickWinner={isRealCouple}
              feedback={feedbackByOption[option.id]}
              canInteract={!!profile && profile.role !== "guest"}
              canModerateFeedback={isRealCouple}
              revalidate={revalidate}
              showCommsLink={showCommsLink}
              moveTargets={otherCategories}
              fields={optionFieldsFor(optionKind)}
              costItems={costItemsByOption[option.id] ?? []}
              linkableCategories={otherCategories}
              linksByItem={linksByItem}
            />
          ))}
        </div>
      )}
      {isCouple && (
        <div>
          <AddOptionForm groupId={groupId} revalidate={revalidate} showCosts={costAccess} fields={optionFieldsFor(optionKind)} />
        </div>
      )}
    </div>
  );
}
