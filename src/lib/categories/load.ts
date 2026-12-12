import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWeddingId } from "@/lib/wedding/current";
import type { Profile } from "@/lib/auth/role-types";
import { normalizeTags } from "@/lib/tags";
import { getFxRates } from "@/lib/currency/rates";
import { convertToGBP, type Currency } from "@/lib/currency/convert";
import { computeOptionTotals, type CostItem } from "@/lib/options/totals";
import { readOptionCosts } from "@/lib/options/costs";
import { coverImageOf } from "@/lib/options/cover";
import { categoryKeyChain, resolvePermission, type ResolvedPermission } from "@/lib/permissions/resolve";
import { fetchCategoryRows } from "./rows";
import type { BoardKey } from "./boards";
import { buildCategoryTree, type CategoryInput, type CategoryNode, type OptionStatus } from "./tree";

// Server-only: loads every category this person can see, with its options'
// figures, and returns the tree with costs rolled up (see ./tree.ts). One set
// of queries for the whole tree, whatever its size.
//
// What the viewer may see is decided by the database (the queries run as
// them): a category they can't open isn't returned, and an option's prices
// they can't see come back empty. The access rules are resolved once here for
// every category so pages don't ask one at a time.

export type CategoryTree = {
  roots: CategoryNode[];
  permissions: Map<string, ResolvedPermission>; // by category id
};

type CostEmbed = {
  predicted_cost_min: number | null;
  predicted_cost_max: number | null;
  actual_cost: number | null;
  currency: Currency | null;
};

// board = null loads the main wedding's categories; 'groomsman' / 'bridesmaid'
// loads that stag or hen board's own tree (0047_board_categories.sql).
// onlySource keeps just the options from one source (the budget page's
// filter); everything else about the tree is unchanged.
export async function loadCategoryTree(
  profile: Profile | null,
  board: BoardKey | null = null,
  onlySource: string | null = null
): Promise<CategoryTree> {
  const supabase = await createClient();
  const admin = profile && profile.role !== "couple" ? createAdminClient(await getWeddingId()) : null;
  // Everything independent is fetched at once.
  const [{ data: cats }, { data: groups }, rates, allRows, adminData] = await Promise.all([
    supabase
      .from("category_pages")
      .select("id, slug, title, parent_id, sort_order, category_costs(predicted_cost_min, predicted_cost_max, actual_cost, currency)")
      .order("title"),
    supabase
      .from("option_groups")
      .select(
        "id, category_page_id, page_options(id, name, is_winner, status, source, latitude, longitude, page_option_images(image_url, sort_order), page_option_costs(predicted_cost_min, predicted_cost_max, actual_cost, currency), option_cost_items(amount, kind))"
      )
      .not("category_page_id", "is", null),
    getFxRates(),
    // Board, kind, pin, switches: the viewer's own view of every category.
    fetchCategoryRows(supabase),
    admin
      ? Promise.all([
          // The full chain, including parents this person can't see themselves.
          fetchCategoryRows(admin, await getWeddingId()),
          admin
            .from("page_permissions")
            .select("page_key, principal_type, principal_value, page_access, data_access, edit_access, cost_access")
            .eq("wedding_id", (await getWeddingId())!),
          profile!.contact_id
            ? admin.from("contacts").select("tags").eq("id", profile!.contact_id).maybeSingle()
            : Promise.resolve({ data: null }),
        ])
      : Promise.resolve(null),
  ]);

  const rowById = new Map(allRows.map((r) => [r.id, r]));
  const categories = (cats ?? []).filter((c) => (rowById.get(c.id)?.board_tag ?? null) === board);

  // Access rules for every category at once.
  const permissions = new Map<string, ResolvedPermission>();
  if (adminData) {
    const [allCats, { data: rules }, contact] = adminData;
    const tags = normalizeTags((contact.data as { tags?: string[] | null } | null)?.tags);
    for (const c of categories) {
      permissions.set(c.id, resolvePermission(categoryKeyChain(c.slug, allCats), rules ?? [], profile!.role, tags));
    }
  } else {
    const all = profile?.role === "couple";
    for (const c of categories) {
      permissions.set(c.id, { pageAccess: all, dataAccess: all, editAccess: all, costAccess: all });
    }
  }

  const optionsByCategory = new Map<string, CategoryInput["options"]>();
  for (const g of groups ?? []) {
    if (!g.category_page_id) continue;
    const raw = Array.isArray(g.page_options) ? g.page_options : g.page_options ? [g.page_options] : [];
    const list = optionsByCategory.get(g.category_page_id) ?? [];
    for (const o of raw) {
      if (onlySource != null && (o.source ?? "") !== onlySource) continue;
      const costs = readOptionCosts(o);
      const items = ((o.option_cost_items ?? []) as { amount: number | string; kind: "cost" | "income" }[]).map(
        (i): CostItem => ({ amount: Number(i.amount), kind: i.kind })
      );
      const totals = costs.costs_hidden
        ? null
        : computeOptionTotals(
            {
              predicted_cost_min: costs.predicted_cost_min == null ? null : Number(costs.predicted_cost_min),
              predicted_cost_max: costs.predicted_cost_max == null ? null : Number(costs.predicted_cost_max),
              actual_cost: costs.actual_cost == null ? null : Number(costs.actual_cost),
            },
            items
          );
      const gbp = (n: number | null) => (n == null ? null : convertToGBP(n, costs.currency, rates));
      list.push({
        id: o.id,
        name: o.name,
        isWinner: !!o.is_winner,
        status: (o.status ?? (o.is_winner ? "winner" : "considering")) as OptionStatus,
        source: o.source ?? null,
        native:
          totals && (totals.totalActual ?? totals.totalMin) != null
            ? { amount: (totals.totalActual ?? totals.totalMin) as number, currency: costs.currency }
            : null,
        min: gbp(totals?.totalMin ?? null),
        max: gbp(totals?.totalMax ?? null),
        actual: gbp(totals?.totalActual ?? null),
        costsHidden: costs.costs_hidden,
        latitude: o.latitude ?? null,
        longitude: o.longitude ?? null,
        coverImageUrl: coverImageOf(o),
      });
    }
    optionsByCategory.set(g.category_page_id, list);
  }

  const inputs: CategoryInput[] = categories.map((c) => {
    const rawCost = (Array.isArray(c.category_costs) ? c.category_costs[0] : c.category_costs) as CostEmbed | null | undefined;
    const currency: Currency = rawCost?.currency ?? "GBP";
    const num = (v: number | null | undefined) => (v == null ? null : convertToGBP(Number(v), currency, rates));
    const lMin = num(rawCost?.predicted_cost_min);
    const lMax = num(rawCost?.predicted_cost_max);
    const lActual = num(rawCost?.actual_cost);
    const lo = lMin ?? lMax ?? lActual;
    const hi = lMax ?? lMin ?? lActual;
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      parentId: c.parent_id,
      sortOrder: c.sort_order ?? 0,
      optionKind: rowById.get(c.id)?.option_kind ?? null,
      feedbackEnabled: rowById.get(c.id)?.feedback_enabled !== false,
      latitude: rowById.get(c.id)?.latitude ?? null,
      longitude: rowById.get(c.id)?.longitude ?? null,
      // Flagged by the best man / maid of honour; the couple see only its name.
      hidden: rowById.get(c.id)?.hidden_from_couple === true,
      hiddenFromMe: rowById.get(c.id)?.hidden_from_couple === true && profile?.role === "couple",
      costAccess: permissions.get(c.id)?.costAccess ?? false,
      options: optionsByCategory.get(c.id) ?? [],
      // A typed-in figure isn't from any source, so the source filter drops it.
      legacy: onlySource == null && lo != null && hi != null ? { min: lo, max: hi, actual: lActual } : null,
    };
  });

  return { roots: buildCategoryTree(inputs), permissions };
}
