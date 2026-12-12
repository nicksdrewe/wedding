import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentContactTags, getCurrentProfile } from "@/lib/auth/roles";
import { getEffectivePermission } from "@/lib/permissions/actions";
import { OPTION_COSTS_EMBED, readOptionCosts } from "@/lib/options/costs";
import { loadFeedback } from "@/lib/feedback/load";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { GroupChart } from "@/components/ui/GroupChart";
import { BoardPlans } from "@/components/ui/BoardPlans";
import { loadCategoryTree } from "@/lib/categories/load";
import { loadGroupChart } from "@/lib/party/group";
import { OPTION_COVER_EMBED, coverImageOf } from "@/lib/options/cover";
import { IdeaPortal, portalThumbs } from "@/components/ui/IdeaPortal";
import { loadAssignees } from "@/lib/tasks/assignees";
import { TaskBoard } from "../TaskBoard";
import { TASK_SELECT, toBoardTask } from "@/lib/tasks/priority";
import { OptionsCompareGroup, type CompareGroup } from "../OptionsCompareGroup";

// Near-duplicate of ../page.tsx (Project Management), scoped to
// visible_tag='bridesmaid' instead of tier='wedding_party' — see
// 0028_gendered_pages_and_family_access.sql. Ideas/tasks/standalone option
// groups all gained a nullable visible_tag column there; RLS grants access
// to a tagged row via fn_has_visible_tag, which also cross-grants
// maid_of_honour onto this page. Page-level visibility (this guard) and
// edit gating both come from page_permissions via getEffectivePermission,
// seeded for page_key 'project:bridesmaids' in 0027.

export default async function BridesmaidsProjectPage() {
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  const isCouple = profile?.role === "couple";

  // Start everything that doesn't depend on the permission answer now, all at
  // once, rather than one query after another.
  const permissionP = getEffectivePermission("project:bridesmaids", profile);
  const tagsP = getCurrentContactTags(profile);
  const chartP = loadGroupChart("bridesmaid");
  const treeP = loadCategoryTree(profile, "bridesmaid");
  const hiddenP = supabase.from("tasks").select("id, hidden_from_couple").eq("visible_tag", "bridesmaid");
  const dataP = Promise.all([
    supabase
      .from("idea_boards")
      .select("id, title, body, tags, created_at, created_by, idea_board_images(id, image_url, sort_order)")
      .eq("visible_tag", "bridesmaid")
      .order("created_at", { ascending: false })
      .order("sort_order", { referencedTable: "idea_board_images", ascending: true }),
    supabase
      .from("tasks")
      .select(TASK_SELECT)
      .eq("visible_tag", "bridesmaid")
      .order("status")
      .order("due_date", { ascending: true, nullsFirst: false }),
    loadAssignees("bridesmaid"),
    supabase
      .from("option_groups")
      .select(
        `id, title, category_page_id, category_pages(title, slug), page_options(id, name, is_winner, status, ${OPTION_COVER_EMBED}, ${OPTION_COSTS_EMBED})`
      )
      .eq("visible_tag", "bridesmaid")
      .is("category_page_id", null)
      .order("created_at", { ascending: false })
      .order("created_at", { ascending: true, referencedTable: "page_options" }),
  ]);
  const permission = await permissionP;
  if (!permission.pageAccess) redirect("/no-access");

  // This board is a managed project (0034_project_admins_and_budgets.sql):
  // the maid of honour — and the couple — administer it; everyone else on it
  // contributes. RLS enforces the same split; isAdmin only decides which
  // controls are worth showing.
  const myTags = await tagsP;
  const isAdmin = isCouple || myTags.includes("maid_of_honour");

  const [{ data: ideas }, { data: tasks }, { data: contacts }, { data: optionGroups }] = await dataP;

  // Votes and comments for every idea, task and comparison option on this
  // board, in a handful of queries (not one per card). The database only
  // returns feedback the viewer may see.
  const optionIds = (optionGroups ?? []).flatMap((g) =>
    (Array.isArray(g.page_options) ? g.page_options : g.page_options ? [g.page_options] : []).map((o) => o.id)
  );
  const [taskFeedback, optionFeedback] = await Promise.all([
    loadFeedback(supabase, "task", (tasks ?? []).map((t) => t.id), profile?.id ?? null),
    loadFeedback(supabase, "page_option", optionIds, profile?.id ?? null),
  ]);
  // Which tasks are hidden from the couple (0052). Its own query so the page
  // still works before that migration is run.
  const { data: hiddenRows } = await hiddenP;
  const hiddenTaskIds = ((hiddenRows ?? []) as { id: string; hidden_from_couple?: boolean }[]).filter((r) => r.hidden_from_couple).map((r) => r.id);
  const feedbackPath = "/project/bridesmaids";

  const compareGroups: CompareGroup[] = (optionGroups ?? []).map((g) => {
    const category = Array.isArray(g.category_pages) ? g.category_pages[0] : g.category_pages;
    const rawOptions = Array.isArray(g.page_options) ? g.page_options : g.page_options ? [g.page_options] : [];
    const options = rawOptions.map((o) => ({
      id: o.id,
      name: o.name,
      is_winner: o.is_winner,
      rejected: o.status === "rejected",
      feedback: optionFeedback[o.id],
      coverImageUrl: coverImageOf(o),
      ...readOptionCosts(o),
    }));
    return {
      id: g.id,
      title: g.title,
      categoryTitle: category?.title ?? null,
      categorySlug: category?.slug ?? null,
      options,
      showCosts: permission.costAccess,
      canPickWinner: isAdmin,
      canManageGroup: isAdmin,
      revalidate: feedbackPath,
      canModerateFeedback: isAdmin,
      canInteractFeedback: true,
    };
  });

  return (
    <div>
      <Link
        href="/project"
        className="inline-flex items-center gap-1.5 font-serif text-xs tracking-wide text-ink-soft transition hover:text-sec"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        Project
      </Link>

      <PageHeader
        eyebrow="Planning"
        title="Bridesmaids"
        infoText="Ideas, plans, and comparisons just for the bridesmaids."
      >
        <GroupChart kind="bridesmaid" data={await chartP} />
      </PageHeader>

      <div className="flex flex-col gap-8">
        <IdeaPortal
          href="/project/bridesmaids/ideas"
          title="Bridesmaids ideas"
          count={(ideas ?? []).length}
          thumbs={portalThumbs((ideas ?? []).map((i) => ({ images: i.idea_board_images ?? [] })))}
          blurb="Hen plans, dresses, anything the girls have found."
        />

        <TaskBoard
          tasks={(tasks ?? []).map(toBoardTask)}
          contacts={contacts ?? []} visibleTag="bridesmaid"
          canAdd
          canDelete={isAdmin}
          canHide={isAdmin && !isCouple}
          hiddenIds={hiddenTaskIds}
          feedback={taskFeedback}
          canModerate={isAdmin}
          revalidate={feedbackPath}
        />
      </div>

      <div className="mt-12">
        <BoardPlans board="bridesmaid" roots={(await treeP).roots} isAdmin={isAdmin} profileId={profile?.id ?? null} canInteract={!!profile && profile.role !== "guest"} canHide={isAdmin && !isCouple} />
      </div>

      {/* Comparisons started before plans existed stay available, tucked below. */}
      {compareGroups.length > 0 && (
        <section className="mb-10">
          <div className="section-head"><h2 className="section-head__title">Earlier comparisons</h2><span className="section-head__rule" /></div>
          <div className="mt-5 flex flex-col gap-5">
            {compareGroups.map((g) => (
              <OptionsCompareGroup key={g.id} group={g} showCommsLink={isAdmin} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
