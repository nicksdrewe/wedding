import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentContactTags, getCurrentProfile } from "@/lib/auth/roles";
import { getEffectivePermission } from "@/lib/permissions/actions";
import { OPTION_COSTS_EMBED, readOptionCosts } from "@/lib/options/costs";
import { loadFeedback } from "@/lib/feedback/load";
import { PageHeader } from "@/components/PageHeader";
import { OPTION_COVER_EMBED, coverImageOf } from "@/lib/options/cover";
import { IdeaPortal, portalThumbs } from "@/components/ui/IdeaPortal";
import { loadAssignees } from "@/lib/tasks/assignees";
import { TaskBoard } from "./TaskBoard";
import { TASK_SELECT, toBoardTask } from "@/lib/tasks/priority";
import { BoardPlans } from "@/components/ui/BoardPlans";
import { loadCategoryTree } from "@/lib/categories/load";
import { OptionsCompareGroup, type CompareGroup } from "./OptionsCompareGroup";

export default async function ProjectPage() {
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  // The (party) layout now admits couple, wedding_party, AND family — this
  // page_access check is what actually blocks a PLAIN wedding_party member
  // (page_access=false on "project" per 0028's seeded permissions) while
  // still letting best_man/maid_of_honour and family through.
  // Everything below that doesn't depend on the permission answer starts now,
  // all at once, instead of one query after another.
  const permissionP = getEffectivePermission("project", profile);
  const treeP = loadCategoryTree(profile);
  const tagsP = getCurrentContactTags(profile);
  const otherPermsP = Promise.all([
    getEffectivePermission("project:groomsmen", profile),
    getEffectivePermission("project:bridesmaids", profile),
  ]);
  const dataP = Promise.all([
    supabase
      .from("idea_boards")
      .select("id, title, body, tags, created_at, created_by, idea_board_images(id, image_url, sort_order)")
      .eq("tier", "wedding_party")
      // Stag/hen ideas and tasks live on their own boards — without these
      // filters they also appeared here for anyone able to see them.
      .is("visible_tag", null)
      .order("created_at", { ascending: false })
      .order("sort_order", { referencedTable: "idea_board_images", ascending: true }),
    supabase
      .from("tasks")
      .select(TASK_SELECT)
      .is("visible_tag", null)
      .order("status")
      .order("due_date", { ascending: true, nullsFirst: false }),
    loadAssignees(null),
    // Every comparison running anywhere — category-linked (Venue, Flowers...)
    // and standalone (stag/hen...) alike — skimmed to title + cost here.
    // Full detail (description, images) lives on the category board; this
    // is the fast pick-a-winner surface across all of them at once.
    supabase
      .from("option_groups")
      .select(
        `id, title, category_page_id, visible_tag, category_pages(title, slug), page_options(id, name, is_winner, status, ${OPTION_COVER_EMBED}, ${OPTION_COSTS_EMBED})`
      )
      // The stag and hen boards are separate projects: their comparisons never
      // appear here.
      .is("visible_tag", null)
      .order("created_at", { ascending: false })
      .order("created_at", { ascending: true, referencedTable: "page_options" }),
  ]);
  const permission = await permissionP;
  if (!permission.pageAccess) redirect("/no-access");
  const isCouple = profile?.role === "couple";
  // IdeaForm/TaskForm/NewOptionGroupForm are creation forms — family gets
  // read-only boards here (edit_access=false on "project" for family, per
  // 0028), so their visibility follows edit_access rather than "anyone who
  // reached this page can post".
  const canEdit = permission.editAccess;

  const [{ data: ideas }, { data: tasks }, { data: contacts }, { data: optionGroups }] = await dataP;

  // A standalone comparison's prices follow the board it belongs to: the
  // groomsmen/bridesmaids board for a tagged group, otherwise this page.
  // (Category-linked groups add options on their own category page.)
  const [groomsmenPermission, bridesmaidsPermission] = await otherPermsP;
  // Who runs a comparison shown here: a stag/hen one belongs to that
  // project's admin (0034); an untagged standalone one to whoever can edit
  // this page; a category one's winner is the couple's alone.
  const myTags = await tagsP;
  const isAdminForTag = (visibleTag: string | null) =>
    isCouple ||
    (visibleTag === "groomsman" && myTags.includes("best_man")) ||
    (visibleTag === "bridesmaid" && myTags.includes("maid_of_honour"));
  const canManageStandalone = (visibleTag: string | null) => (visibleTag ? isAdminForTag(visibleTag) : canEdit);

  const costAccessForTag = (visibleTag: string | null) =>
    visibleTag === "groomsman"
      ? groomsmenPermission.costAccess
      : visibleTag === "bridesmaid"
        ? bridesmaidsPermission.costAccess
        : permission.costAccess;

  // Votes and comments for everything shown on this page, in a handful of
  // queries. The database only returns feedback the viewer may see.
  const optionIds = (optionGroups ?? []).flatMap((g) =>
    (Array.isArray(g.page_options) ? g.page_options : g.page_options ? [g.page_options] : []).map((o) => o.id)
  );
  const [taskFeedback, optionFeedback] = await Promise.all([
    loadFeedback(supabase, "task", (tasks ?? []).map((t) => t.id), profile?.id ?? null),
    loadFeedback(supabase, "page_option", optionIds, profile?.id ?? null),
  ]);
  const feedbackPath = "/project";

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
      showCosts: costAccessForTag(g.visible_tag ?? null),
      canPickWinner: category ? isCouple : canManageStandalone(g.visible_tag ?? null),
      canManageGroup: !category && canManageStandalone(g.visible_tag ?? null),
      revalidate: feedbackPath,
      // The couple anywhere; a stag/hen comparison's admin on their own (the
      // database enforces the same rule).
      canModerateFeedback: isCouple || (!!g.visible_tag && isAdminForTag(g.visible_tag)),
      canInteractFeedback: true,
    };
  });

  const standalone = compareGroups.filter((g) => !g.categorySlug);
  const { roots } = await treeP;

  return (
    <div>
      <PageHeader
        eyebrow="Planning"
        title="Wedding Planning"
        infoText="Everything in one place: ideas, tasks, and every plan with its options, costs and choices, plus expense splitting."
      />

      <div className="flex flex-col gap-8">
        <IdeaPortal
          href="/project/ideas"
          title="The Idea Board"
          count={(ideas ?? []).length}
          thumbs={portalThumbs((ideas ?? []).map((i) => ({ images: i.idea_board_images ?? [] })))}
          blurb="Photos, links and notes from everyone. Add yours, and vote on theirs."
        />

        <TaskBoard
          tasks={(tasks ?? []).map(toBoardTask)}
          contacts={contacts ?? []}
          canAdd
          feedback={taskFeedback}
          canModerate={isCouple}
          revalidate={feedbackPath}
        />
      </div>

      <div className="mt-12">
        <BoardPlans
          board={null}
          roots={roots}
          isAdmin={isCouple}
          profileId={profile?.id ?? null}
          canInteract={!!profile && profile.role !== "guest"}
        />
      </div>

      {/* Standalone comparisons started before plans existed stay available. */}
      {standalone.length > 0 && (
        <section className="mb-10">
          <div className="section-head"><h2 className="section-head__title">Earlier comparisons</h2><span className="section-head__rule" /></div>
          <div className="mt-5 flex flex-col gap-5">
            {standalone.map((g) => (
              <OptionsCompareGroup key={g.id} group={g} showCommsLink={true} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
