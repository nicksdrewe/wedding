import "server-only";
import type { createClient } from "@/lib/supabase/server";

// Picture cards on a board are alternatives (this venue or that one), so
// choosing one card un-chooses any other winning card. Priced lines (with a
// quantity or a source) are parts of a whole, so any number can win at once.
export async function demoteRivalCards(supabase: Awaited<ReturnType<typeof createClient>>, optionId: string) {
  const { data: o } = await supabase.from("page_options").select("option_group_id, quantity, source").eq("id", optionId).maybeSingle();
  if (!o || o.quantity != null || o.source != null) return null;
  const { error } = await supabase
    .from("page_options")
    .update({ is_winner: false })
    .eq("option_group_id", o.option_group_id)
    .neq("id", optionId)
    .eq("is_winner", true)
    .is("quantity", null)
    .is("source", null);
  return error?.message ?? null;
}
