"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/roles";
import { notifyWinnerChosen } from "@/lib/push/send";
import { demoteRivalCards } from "./rivals";

// Line items (0066_line_items.sql): an option's status (winner / considering
// / rejected), its quantity × unit price, the headcount a quantity can follow,
// and where it came from. The database works out each line's total and keeps
// the diary in step; these actions only write the inputs.

const STATUSES = ["winner", "considering", "rejected"] as const;
export type LineStatus = (typeof STATUSES)[number];

function refreshPlanner(revalidate?: string) {
  if (revalidate) revalidatePath(revalidate);
  revalidatePath("/categories", "layout");
  revalidatePath("/budget");
  revalidatePath("/diary");
  revalidatePath("/project", "layout");
}

// A write that RLS quietly refuses comes back with no rows rather than an
// error; say so instead of pretending it worked.
function refused(rows: unknown[] | null, what: string) {
  return !rows || rows.length === 0 ? `You can't change ${what} here.` : null;
}

export async function setOptionStatus(optionId: string, status: LineStatus, reason: string | null, revalidate?: string) {
  const parsed = z
    .object({ id: z.string().uuid(), status: z.enum(STATUSES), reason: z.string().max(300).nullable() })
    .parse({ id: optionId, status, reason: reason?.trim() || null });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("page_options")
    .update({ status: parsed.status, status_reason: parsed.status === "rejected" ? parsed.reason : null })
    .eq("id", parsed.id)
    .select("id");
  if (error) return { error: error.message };
  const no = refused(data, "this option's status");
  if (no) return { error: no };

  if (parsed.status === "winner") {
    const rivalError = await demoteRivalCards(supabase, parsed.id);
    if (rivalError) return { error: rivalError };
    const actorId = (await getCurrentProfile())?.id ?? null;
    after(() => notifyWinnerChosen(parsed.id, actorId));
  }
  refreshPlanner(revalidate);
  return { error: null };
}

// Typing a number (or using − / +) sets the quantity by hand, which unlinks it
// from any headcount it was following.
export async function setOptionQuantity(optionId: string, quantity: number, revalidate?: string) {
  const parsed = z.object({ id: z.string().uuid(), quantity: z.number().min(0).max(1_000_000) }).parse({ id: optionId, quantity });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("page_options")
    .update({ quantity: Math.round(parsed.quantity * 1000) / 1000, headcount_key: null })
    .eq("id", parsed.id)
    .select("id");
  if (error) return { error: error.message };
  const no = refused(data, "this quantity");
  if (no) return { error: no };
  refreshPlanner(revalidate);
  return { error: null };
}

// Tie a quantity to a headcount (× multiplier), or untie it (key null), which
// keeps the number it had.
export async function linkOptionHeadcount(optionId: string, key: string | null, multiplier: number, revalidate?: string) {
  const parsed = z
    .object({ id: z.string().uuid(), key: z.string().regex(/^[a-z0-9_]+$/).nullable(), multiplier: z.number().min(0).max(1000) })
    .parse({ id: optionId, key, multiplier });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("page_options")
    .update(parsed.key ? { headcount_key: parsed.key, headcount_multiplier: parsed.multiplier } : { headcount_key: null })
    .eq("id", parsed.id)
    .select("id");
  if (error) return { error: error.message };
  const no = refused(data, "this quantity");
  if (no) return { error: no };
  refreshPlanner(revalidate);
  return { error: null };
}

const num = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v.trim().replace(/,/g, "") : "";
  return s === "" ? null : s;
};

const lineSchema = z
  .object({
    id: z.string().uuid().nullable(),
    groupId: z.string().uuid().nullable(),
    name: z.string().trim().min(1, "Give the line a name."),
    notes: z.string().trim().max(2000),
    unitPrice: z.coerce.number().min(0).max(10_000_000).nullable(),
    quantity: z.coerce.number().min(0).max(1_000_000).nullable(),
    unitLabel: z.string().trim().max(40),
    currency: z.enum(["GBP", "EUR"]),
    source: z.string().trim().max(120),
    sourceRef: z.string().trim().max(60),
    optionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    optionEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    status: z.enum(STATUSES),
    revalidate: z.string(),
  })
  .refine((v) => v.id || v.groupId, { message: "Missing board." })
  .refine((v) => !v.optionEndDate || !v.optionDate || v.optionEndDate >= v.optionDate, {
    message: "The end date can't be before the start date.",
  });

// Add a line to a category's board, or edit one. Prices are written only when
// the form showed them (someone who can't see prices must not blank them).
export async function saveLineItem(formData: FormData) {
  const result = lineSchema.safeParse({
    id: formData.get("id") || null,
    groupId: formData.get("groupId") || null,
    name: formData.get("name") ?? "",
    notes: formData.get("notes") ?? "",
    unitPrice: num(formData.get("unitPrice")),
    quantity: num(formData.get("quantity")),
    unitLabel: formData.get("unitLabel") ?? "",
    currency: formData.get("currency") || "GBP",
    source: formData.get("source") ?? "",
    sourceRef: formData.get("sourceRef") ?? "",
    optionDate: formData.get("optionDate") || null,
    optionEndDate: formData.get("optionEndDate") || null,
    status: formData.get("status") || "considering",
    revalidate: formData.get("revalidate") ?? "",
  });
  if (!result.success) return { error: result.error.issues[0]?.message ?? "Check the line's details." };
  const v = result.data;
  const supabase = await createClient();

  const fields = {
    name: v.name,
    description: v.notes || null,
    unit_label: v.unitLabel || null,
    source: v.source || null,
    source_ref: v.sourceRef || null,
    option_date: v.optionDate,
    option_end_date: v.optionEndDate,
  };

  let optionId = v.id;
  if (optionId) {
    // A quantity typed into the form only replaces a linked one when it was
    // actually changed there (the form sends the linked number back as-is).
    const update: Record<string, unknown> = { ...fields };
    if (formData.get("quantityTouched") === "1") {
      update.quantity = v.quantity;
      update.headcount_key = null;
    }
    const { data, error } = await supabase.from("page_options").update(update).eq("id", optionId).select("id");
    if (error) return { error: error.message };
    const no = refused(data, "this line");
    if (no) return { error: no };
  } else {
    const { data, error } = await supabase
      .from("page_options")
      .insert({ ...fields, option_group_id: v.groupId, quantity: v.quantity ?? 1, status: v.status })
      .select("id")
      .single();
    if (error) return { error: error.message };
    optionId = data.id as string;
  }

  if (formData.get("hasCostFields") === "1") {
    const { data, error } = await supabase
      .from("page_option_costs")
      .update({
        unit_price: v.unitPrice,
        currency: v.currency,
        // With no unit price the line has no worked-out total.
        ...(v.unitPrice == null ? { actual_cost: null } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("page_option_id", optionId)
      .select("page_option_id");
    if (error) return { error: error.message };
    if (!data || data.length === 0) return { error: "The line was saved, but its price couldn't be — you may not have access to prices here." };
  }

  refreshPlanner(v.revalidate);
  return { error: null };
}

// ── Headcounts ────────────────────────────────────────────────────────────
// Planner-wide numbers ("All guests", "On-site guests") that quantities can
// follow. Couple only (enforced by the database).

function keyFor(label: string) {
  return (
    label
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "headcount"
  );
}

export async function saveHeadcount(input: { key?: string | null; label: string; value: number }) {
  const parsed = z
    .object({
      key: z.string().regex(/^[a-z0-9_]+$/).nullable(),
      label: z.string().trim().min(1, "Give the headcount a name.").max(60),
      value: z.number().int("Use a whole number.").min(0).max(100_000),
    })
    .safeParse({ key: input.key ?? null, label: input.label, value: input.value });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the headcount." };
  const supabase = await createClient();

  if (parsed.data.key) {
    const { data, error } = await supabase
      .from("planner_headcounts")
      .update({ label: parsed.data.label, value: parsed.data.value })
      .eq("key", parsed.data.key)
      .select("id");
    if (error) return { error: error.message };
    const no = refused(data, "headcounts");
    if (no) return { error: no };
  } else {
    const { data: existing } = await supabase.from("planner_headcounts").select("key, sort_order");
    const taken = new Set((existing ?? []).map((r) => r.key as string));
    const base = keyFor(parsed.data.label);
    let key = base;
    for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
    const sort = Math.max(-1, ...(existing ?? []).map((r) => Number(r.sort_order) || 0)) + 1;
    const { error } = await supabase
      .from("planner_headcounts")
      .insert({ key, label: parsed.data.label, value: parsed.data.value, sort_order: sort });
    if (error) return { error: error.message.includes("row-level security") ? "Only the couple can add headcounts." : error.message };
  }

  refreshPlanner();
  return { error: null };
}

export async function deleteHeadcount(key: string) {
  const parsed = z.string().regex(/^[a-z0-9_]+$/).parse(key);
  const supabase = await createClient();
  const { data, error } = await supabase.from("planner_headcounts").delete().eq("key", parsed).select("id");
  if (error) return { error: error.message };
  const no = refused(data, "headcounts");
  if (no) return { error: no };
  refreshPlanner();
  return { error: null };
}

// Drag and drop on the planning tree: move an option (a picture card or a
// priced line) into another category's board, keeping its prices, photos,
// votes and status. A winning picture card arriving where another card has
// already won takes over, as choosing it there would.
export async function moveOptionToCategory(optionId: string, categoryId: string) {
  const parsed = z.object({ id: z.string().uuid(), category: z.string().uuid() }).parse({ id: optionId, category: categoryId });
  const supabase = await createClient();

  const { data: cat } = await supabase.from("category_pages").select("id, title").eq("id", parsed.category).maybeSingle();
  if (!cat) return { error: "That category has gone. Refresh the page." };

  let { data: group } = await supabase.from("option_groups").select("id").eq("category_page_id", cat.id).maybeSingle();
  if (!group) {
    const profile = await getCurrentProfile();
    const { data: made, error } = await supabase
      .from("option_groups")
      .insert({ category_page_id: cat.id, title: cat.title, created_by: profile?.id ?? null })
      .select("id")
      .single();
    if (error) return { error: error.message };
    group = made;
  }

  const { data, error } = await supabase
    .from("page_options")
    .update({ option_group_id: group!.id })
    .eq("id", parsed.id)
    .select("id, is_winner");
  if (error) return { error: error.message };
  const no = refused(data, "where this option sits");
  if (no) return { error: no };

  if (data![0].is_winner) {
    const rivalError = await demoteRivalCards(supabase, parsed.id);
    if (rivalError) return { error: rivalError };
  }
  refreshPlanner();
  return { error: null };
}
