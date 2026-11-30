import Link from "next/link";
import { LogoMark } from "@/components/LogoMark";
import { Botanical } from "@/components/Botanical";
import { siteBase } from "@/lib/commercial/base";
import { SITE_NAME, SITE_URL } from "@/lib/commercial/pricing";
import { SiteHeader, SiteFooter } from "./_components/Chrome";
import { FAQ } from "./_components/faq";
import { SystemDemo } from "./_components/SystemDemo";
import { Magnetic, Reveal } from "./_components/Interactive";
import { getCopy } from "@/lib/commercial/copy";
import { Meadow } from "./_components/Meadow";
import { ScrollBuild } from "./_components/ScrollBuild";
import { SignedLogo } from "./_components/SignedLogo";
import { Inked } from "./_components/Ink";
import { RoleCycle } from "./_components/RoleCycle";
import { Breadth } from "./_components/Breadth";
import { FaqChat } from "./_components/FaqChat";
import { GalaxyButton } from "@/components/auth/GalaxyButton";
import { BoardScene, BudgetScene, DayScene, GuestsScene, MessagesScene, PartyScene, TreeScene } from "./_components/Scenes";

export const dynamic = "force-dynamic";

const CHAPTERS = [
  {
    key: "board",
    ink: "side by side",
    colour: "sage",
    kicker: "Planning boards",
    points: ["Photos, prices and map pins", "Votes and comments from family", "Winners lock into the budget"],
    Scene: BoardScene,
  },
  {
    key: "tree",
    ink: "entire wedding",
    colour: "plum",
    kicker: "The whole picture",
    points: ["Decided, deciding, not started", "Costs rolled up at every level", "Branches for the stag and hen too"],
    Scene: TreeScene,
  },
  {
    key: "budget",
    ink: "before your bank does",
    colour: "gold",
    kicker: "Budget",
    points: ["Estimates, then actuals", "Who's contributing what", "Group costs split fairly"],
    Scene: BudgetScene,
  },
  {
    key: "guests",
    ink: "every dietary need",
    colour: "rose",
    kicker: "Guests & RSVPs",
    points: ["RSVPs per event", "Plus ones and dietary needs", "No passwords for guests"],
    Scene: GuestsScene,
  },
  {
    key: "party",
    ink: "kept",
    colour: "plum",
    kicker: "The wedding party",
    points: ["Private boards for stag and hen", "Access by role or by person", "Prices shown only where you want"],
    Scene: PartyScene,
  },
  {
    key: "messages",
    ink: "your own address",
    colour: "teal",
    kicker: "Messages",
    points: ["Your names, your address", "Send to exactly the right people", "Replies collected in one inbox"],
    Scene: MessagesScene,
  },
  {
    key: "day",
    ink: "nobody needs to ask",
    colour: "blue",
    kicker: "The day itself",
    points: ["A running order on every phone", "Notifications when plans change", "Works like an app, no download"],
    Scene: DayScene,
  },
] as const;

const BREADTH = [
  "Diary and deadlines",
  "Tasks with reminders",
  "Phone notifications",
  "Add to your home screen",
  "Idea boards",
  "A gift list guests can claim",
  "Your wedding fund details",
  "Engagement party pages",
  "An access code for the whole site",
  "Couple, family, wedding party and guest roles",
  "Page-by-page permissions",
  "Hide prices from some people",
  "See the site as any guest",
  "One sign-in for every wedding you're part of",
  "Your names on every page",
  "Your own web address",
  "Map pins for every venue",
  "Comments on every option",
  "Expense splitting",
  "Day and night looks",
];

const THEM = ["A page about the two of you", "An RSVP form", "A link to a gift list", "Then you’re back in the spreadsheet"];

const US = [
  "All of that, at your own address",
  "RSVPs for every event, with dietary needs",
  "Planning boards with votes, comments and winners",
  "A budget that fills itself as you decide",
  "Tasks, deadlines and reminders for the people helping",
  "Private boards for the stag and hen",
  "Emails from your own address, replies collected",
  "The running order on every phone on the day",
];

const ROLES = [
  {
    who: "The two of you",
    line: "Everything, everywhere.",
    detail: "Every board, every cost, every guest and every setting. You decide what everyone else sees.",
  },
  {
    who: "Family",
    line: "In on the planning, if you want them.",
    detail: "Options, votes, comments and the budget, without the parts you'd rather keep to yourselves.",
  },
  {
    who: "Wedding party",
    line: "Their own corner.",
    detail: "Private boards for the stag and hen, their tasks, their bit of the day. Their surprises stay surprises.",
  },
  {
    who: "Guests",
    line: "Exactly what they need.",
    detail: "Reply for each event, see the plan for the day, find the gift list. Nothing to install, nothing to remember.",
  },
];

export default async function CommercialHome() {
  const base = await siteBase();
  const start = `${base}/start`;
  const c = await getCopy();

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/brand/weddings-weddings-app-icon.svg`,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: SITE_NAME,
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Any (web)",
      url: SITE_URL,
      description:
        "A private website for one wedding that runs the planning as well as the RSVPs: guest list, planning boards with votes and comments, budget, tasks, messages to guests and the running order on the day.",
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader base={base} />

      <main id="top">
        {/* ── hero ─────────────────────────────────────────── */}
        <section className="ww-hero">
          <Meadow tone="light" variant="butterflies" seed={17} glow={false} />
          <Botanical seed={3} stems={4} width={220} height={360} spread={60} className="ww-hero-flora ww-hero-flora-l" />
          <div className="ww-wrap ww-hero-grid">
            <div className="ww-hero-copy">
              <p className="ww-eyebrow">
                <span className="ww-pill">Alpha</span> {c("hero.eyebrow")}
              </p>
              <h1 className="ww-h1">
                {c("hero.title")}
                <em><span className="ww-ink ww-ink-now">{c("hero.titleItalic")}</span></em>
              </h1>
              <p className="ww-lede">{c("hero.lede")}</p>
              <div className="ww-cta-row">
                <Magnetic>
                  <Link href={start} className="ww-btn ww-btn-primary ww-btn-shine">
                    {c("hero.cta")}
                    <span className="ww-arrow" aria-hidden="true">→</span>
                  </Link>
                </Magnetic>
                <a href="#system" className="ww-btn ww-btn-ghost">
                  {c("hero.cta2")}
                </a>
              </div>
              <p className="ww-fine">{c("hero.fine")}</p>
            </div>
            <div id="system">
              <SystemDemo />
            </div>
          </div>
        </section>

        {/* ── the gap ──────────────────────────────────────── */}
        <section className="ww-section ww-dark ww-has-meadow">
          <Meadow tone="dark" seed={11} glowAt="10% -22%" />
          <div className="ww-wrap">
            <Reveal>
              <p className="ww-kicker">Why this exists</p>
              <h2 className="ww-h2">
                <Inked text={c("why.title")} phrase="easy bit" />
              </h2>
              <p className="ww-sub">{c("why.body")}</p>
            </Reveal>
            <div className="ww-compare">
              <Reveal className="ww-compare-col ww-compare-them">
                <p className="ww-compare-head">A typical wedding website</p>
                <ul>
                  {THEM.map((t, i) => (
                    <li key={t} style={{ "--i": i } as React.CSSProperties}>
                      {t}
                    </li>
                  ))}
                </ul>
              </Reveal>
              <Reveal className="ww-compare-col ww-compare-us" delay={120}>
                <p className="ww-compare-head">
                  <LogoMark size={22} tone="light" /> Weddings Weddings
                </p>
                <ul>
                  {US.map((t, i) => (
                    <li key={t} style={{ "--i": i } as React.CSSProperties}>
                      {t}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── the parts ────────────────────────────────────── */}
        <section id="inside" className="ww-section">
          <div className="ww-wrap">
            <Reveal>
              <p className="ww-kicker">What&rsquo;s inside</p>
              <h2 className="ww-h2">
                <Inked text={c("inside.title")} phrase="One system" />
              </h2>
              <p className="ww-sub">{c("inside.body")}</p>
            </Reveal>

          </div>
          <ScrollBuild
            steps={CHAPTERS.map((ch) => ({
              key: ch.key,
              colour: ch.colour,
              label: ch.kicker,
              art: <ch.Scene />,
              copy: (
                <>
                  <p className="ww-chapter-kicker">{ch.kicker}</p>
                  <h3>
                    <Inked text={c(`chapter.${ch.key}.title`)} phrase={ch.ink} colour="var(--c)" />
                  </h3>
                  <p>{c(`chapter.${ch.key}.body`)}</p>
                  <ul>
                    {ch.points.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </>
              ),
            }))}
          />
        </section>

        {/* ── breadth ──────────────────────────────────────── */}
        <section className="ww-section ww-breadth" style={{ "--accent": "var(--w-gold)" } as React.CSSProperties} aria-label="Everything else that's included">
          <div className="ww-wrap">
            <Reveal>
              <p className="ww-kicker">And the rest</p>
              <h2 className="ww-h2">
                <Inked text={c("breadth.title")} phrase="small things" />
              </h2>
            </Reveal>
          </div>
          <Breadth items={BREADTH} />
          <ul className="ww-sr-only">
            {BREADTH.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>

        {/* ── who sees what ────────────────────────────────── */}
        <section className="ww-section ww-section-tint ww-has-festoon" style={{ "--accent": "var(--w-rose)" } as React.CSSProperties}>
          <Meadow tone="light" variant="festoon" seed={29} glowAt="92% -24%" />
          <div className="ww-wrap">
            <Reveal>
              <p className="ww-kicker">For everyone involved</p>
              <h2 className="ww-h2">
                <Inked text={c("roles.title")} phrase="right amount" />
              </h2>
              <p className="ww-sub">One site, four very different views of it. Each lights up in turn; point at one to stay on it.</p>
            </Reveal>
            <RoleCycle roles={ROLES} />
          </div>
        </section>

        {/* ── how it starts ────────────────────────────────── */}
        <section id="how" className="ww-section" style={{ "--accent": "var(--w-plum)" } as React.CSSProperties}>
          <div className="ww-wrap">
            <Reveal>
              <p className="ww-kicker">Getting going</p>
              <h2 className="ww-h2">
                <Inked text={c("steps.title")} phrase="last dance" />
              </h2>
            </Reveal>
            <ol className="ww-steps">
              {[
                ["Claim your address", "Your names make your address, like jonsarah.weddingsweddings.co.uk. It's yours from the moment you sign up."],
                ["Bring your people", "Add your guests, then invite the helpers: parents, the best man, the bridesmaids. Decide what each of them can see."],
                ["Plan it together", "Put the options up, let people weigh in, choose, and watch the budget and the plan take shape around you."],
              ].map(([t, b], i) => (
                <Reveal key={t} delay={i * 100} className="ww-step">
                  <span className="ww-step-n">{i + 1}</span>
                  <h3>{t}</h3>
                  <p>{b}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* ── alpha ────────────────────────────────────────── */}
        <section id="alpha" className="ww-section ww-section-tint ww-has-petals" style={{ "--accent": "var(--w-teal)" } as React.CSSProperties}>
          <Meadow tone="light" variant="petals" seed={5} glowAt="20% -26%" />
          <div className="ww-wrap ww-alpha">
            <Reveal>
              <p className="ww-kicker">The alpha</p>
              <h2 className="ww-h2">
                <Inked text={c("alpha.title")} phrase="small group of couples" />
              </h2>
              <p className="ww-sub">{c("alpha.body")}</p>
            </Reveal>
            <Reveal className="ww-alpha-card" delay={120}>
              <Botanical seed={21} stems={2} width={120} height={180} spread={30} className="ww-alpha-flora" />
              <p className="ww-alpha-title">Got an invite code?</p>
              <p className="ww-alpha-body">Your site is ready in about a minute. You can change the names, date and look whenever you like.</p>
              <Magnetic strength={6}>
                <Link href={start} className="ww-btn ww-btn-primary ww-btn-shine ww-btn-block">
                  Start your wedding site
                </Link>
              </Magnetic>
              <p className="ww-fine ww-center">No code yet? Ask the couple who told you about us.</p>
            </Reveal>
          </div>
        </section>

        {/* ── questions ────────────────────────────────────── */}
        <section id="faq" className="ww-section">
          <div className="ww-wrap">
            <Reveal>
              <p className="ww-kicker">Questions</p>
              <h2 className="ww-h2">
                Good to <span className="ww-ink">know</span>
              </h2>
            </Reveal>
            <Reveal>
              <FaqChat items={FAQ} />
            </Reveal>
          </div>
        </section>

        {/* ── last word ────────────────────────────────────── */}
        <section className="ww-final ww-has-sky">
          <Meadow tone="dark" variant="lanterns" seed={43} glowAt="50% 125%" />
          <div className="ww-wrap ww-final-inner">
            <SignedLogo size={104} />
            <Reveal>
              <h2 className="ww-h2">
                <Inked text={c("final.title")} phrase="somewhere to live" />
              </h2>
            </Reveal>
            <span className="ww-final-cta">
              <GalaxyButton href={start} type="button">
                Start your wedding site
              </GalaxyButton>
            </span>
          </div>
        </section>
      </main>

      <SiteFooter base={base} />
    </>
  );
}
