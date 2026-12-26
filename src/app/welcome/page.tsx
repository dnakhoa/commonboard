import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/logo-mark";
import { Art, GardenScene } from "@/components/pixel-art/garden-scene";
import { PixelSprite } from "@/components/pixel-art/pixel-sprite";
import { tea } from "@/components/pixel-art/sprites";
import { askForAccessUrl } from "@/lib/auth/invite-only";
import { HomePreview } from "./home-preview";

// The public face of CommonBoard: what signed-out visitors see at `/` (the proxy shows them this
// page there) and at /welcome. It reads no data and no cookies, so it is built once and served
// as a static file. Matches the landing page mockup approved on 9 Dec 2026. Its words come from
// the README; keep the two saying the same thing.
//
// On an invite-only site (ASK_FOR_ACCESS_URL is set; see lib/auth/invite-only) the page offers
// "Ask for access" where it would offer "Get started", per the prototype approved the same day.
// The setting is read when the page is built, so changing it takes a new deployment.
//
// The page is one day, top to bottom (prototype approved 15 Dec 2026): it opens on the garden in
// daylight with Home's window rising over it, its background walks through dusk, and it ends on
// the same garden at night, the lantern lit. The garden is Home's own (garden-scene.tsx).

export const metadata: Metadata = {
  title: "CommonBoard · A task board you can fork",
  description:
    "A simple task board: name your own columns, plan your day, and close it when you’re done. MIT licensed, so fork it.",
  keywords: [
    "task board",
    "kanban board",
    "custom columns",
    "personal productivity",
    "Next.js",
    "Supabase",
    "open source",
    "MIT license",
    "Khoa Doan",
  ],
  authors: [{ name: "Khoa Doan", url: "https://dnakhoa.github.io" }],
  creator: "Khoa Doan",
  // The page is served at `/` (proxy) and `/welcome`; the root is the canonical address.
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "CommonBoard",
    url: "/",
    title: "CommonBoard · A task board you can fork",
    description:
      "A simple task board: name your own columns, plan your day, and close it when you’re done. MIT licensed, so fork it.",
    images: [
      {
        url: "/link-picture.png",
        width: 1200,
        height: 630,
        alt: "CommonBoard. A task board anyone can pick up, over a pixel-art garden with a mountain, a pond and a red gate.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CommonBoard · A task board you can fork",
    description:
      "A simple task board: name your own columns, plan your day, and close it when you’re done. MIT licensed, so fork it.",
    images: ["/link-picture.png"],
  },
};

const SITE = "https://commonboard-pi.vercel.app";
const REPO = "https://github.com/dnakhoa/commonboard";
const GITHUB = "https://github.com/dnakhoa";
const LINKEDIN = "https://www.linkedin.com/in/kay-doan";
const WEBSITE = "https://dnakhoa.github.io";

/**
 * Structured data for search engines: what the app is, and the person behind it, so "who made
 * this" is answerable from the page itself. Only facts the page already states are included.
 */
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "CommonBoard",
      url: SITE,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any (web app)",
      description:
        "A simple task board: name your own columns, plan your day, and close it when you’re done. MIT licensed, so fork it.",
      codeRepository: REPO,
      license: "https://opensource.org/licenses/MIT",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      author: { "@id": "#khoa-doan" },
    },
    {
      "@type": "Person",
      "@id": "#khoa-doan",
      name: "Khoa Doan",
      url: WEBSITE,
      jobTitle: "Senior AI/ML engineer",
      alumniOf: { "@type": "CollegeOrUniversity", name: "Auckland University of Technology" },
      address: { "@type": "PostalAddress", addressLocality: "Auckland", addressCountry: "NZ" },
      sameAs: [LINKEDIN, GITHUB, WEBSITE],
    },
  ],
};

const SECTION = "mx-auto w-full max-w-[1160px] px-6";
const H2 = "m-0 font-glyph text-[clamp(30px,3.6vw,44px)] leading-[1.08] font-semibold tracking-[-0.02em]";
const KICKER = "text-[13px] font-semibold tracking-[0.06em] text-accent uppercase";

const FOUR_WAYS = [
  ["A spreadsheet", "Easy to start. A month later nobody knows which row is current."],
  ["A quick vibe-coded app", "Fast to make, and it falls over the first week people really use it."],
  ["A tool for software teams", "Sprints, ticket types and pages of settings. Fine for engineers, tiring for everyone else."],
  ["A friendly all-rounder", "Nice to use until you want it to work your way."],
] as const;

/** The three moments of a day on the board, each with its pixel scene on its own sky. */
const MOMENTS = [
  ["Morning", "My Day", "Pick three things from any board. Put one off to this evening or someday.", "zl-dawn"],
  ["Evening", "This evening", "Up to two small things, kept apart from the day’s work.", "zl-dusk"],
  ["Night", "Close the day", "Move what’s left in one go, and stop on time.", "zl-night"],
] as const;

const FEATURES = [
  ["Your own columns", "To do, doing, waiting, done, set aside: name them your way."],
  ["Calendar, List, Timeline", "Other ways to look at the same cards. Drag one to another day."],
  ["Share a board", "Add someone by email. They see that board, and nothing else of yours."],
  ["Bring an agent", "Connect Claude and it can read and work your boards as you, until you disconnect it."],
] as const;

const RULES = [
  ["The column is the status.", "A card is done because it sits in a done column. There is no separate status field to get out of sync."],
  ["It doesn’t rank people.", "There are no leaderboards, no per-person velocity and no workload bars."],
  ["Warnings don’t block you.", "Limits and late dates show a warning. You can still do what you decided."],
  ["You can link to any view.", "The filters and the open card are in the address bar, so you can send someone exactly what you see."],
] as const;

const STACK = ["Next.js", "TypeScript", "Supabase", "Postgres + row-level security", "Tailwind CSS"];

const TEXT_LINK = "inline-flex min-h-11 items-center font-semibold text-accent hover:text-accent-hover";

/**
 * The page's main button: "Get started" on an open site, "Ask for access" on an invite-only one.
 * At the page's end it stands on the night sky, so it turns light there, with lamplight round it.
 */
function MainAction({ askUrl, night = false }: { askUrl: string | null; night?: boolean }) {
  const className = `inline-flex h-12 items-center rounded-[14px] px-[22px] text-[15px] font-semibold ${
    night
      ? "bg-[#f5f6f8] text-[#26303b] shadow-[0_0_0_6px_rgb(246_207_115/0.12)] hover:bg-white"
      : "bg-accent text-on-accent shadow-[0_8px_24px_var(--color-accent-ring)] hover:bg-accent-hover"
  }`;
  return askUrl ? (
    <a href={askUrl} className={className}>
      Ask for access
    </a>
  ) : (
    <Link href="/sign-in" className={className}>
      Get started
    </Link>
  );
}

function ForkOnGitHub({ className = "" }: { className?: string }) {
  return (
    <a href={`${REPO}/fork`} className={`inline-flex h-12 items-center rounded-[14px] px-5 text-[15px] font-semibold ${className}`}>
      Fork on GitHub
    </a>
  );
}

export default function WelcomePage() {
  const askUrl = askForAccessUrl();

  return (
    <div className="zl-page min-h-screen overflow-hidden text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <main>
        <div className="zl-sky">
          <nav className={`${SECTION} flex items-center justify-between gap-4 py-[22px]`}>
            <span className="flex items-center gap-[10px] font-glyph text-[16px] font-semibold">
              <LogoMark size={30} />
              CommonBoard
            </span>
            <span className="flex items-center gap-[22px] text-[14px] font-medium">
              <a href="#why" className="text-ink-soft hover:text-ink max-sm:hidden">
                Why
              </a>
              <a href="#fork" className="text-ink-soft hover:text-ink max-sm:hidden">
                Fork it
              </a>
              <Link href="/sign-in" className="inline-flex h-11 items-center rounded-xl bg-ink px-4 font-semibold text-canvas sm:h-[38px]">
                {askUrl ? "Sign in" : "Get started"}
              </Link>
            </span>
          </nav>

          <header className={`${SECTION} relative z-[1] flex flex-col items-center gap-[18px] pt-7 text-center sm:gap-[22px] sm:pt-16`}>
            <h1 className="m-0 max-w-[350px] font-glyph text-[clamp(36px,6.2vw,76px)] leading-[1.04] font-semibold tracking-[-0.02em] text-balance sm:max-w-[900px]">
              A task board anyone can pick&nbsp;up.
            </h1>
            <p className="m-0 max-w-[620px] text-[clamp(16px,1.6vw,19px)] leading-[1.55] text-pretty text-ink-soft">
              Jira is a pain, so I made my own. Name your own columns, pick three things for today, and close the day when
              you’re done.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <MainAction askUrl={askUrl} />
              <ForkOnGitHub className="glass-window text-ink" />
            </div>
            {askUrl ? (
              <p className="m-0 flex flex-wrap items-center justify-center gap-x-[6px] text-[13px] text-ink-muted">
                <span>Invite-only for now.</span>
                <Link href="/sign-in" className={TEXT_LINK}>
                  Already invited? Sign in
                </Link>
              </p>
            ) : (
              <p className="m-0 text-[13px] text-ink-muted">Sign in with your email. No password.</p>
            )}
          </header>

          <div className="zl-garden" data-light="day">
            <GardenScene sun={[300, 2]} />
          </div>
        </div>

        <div className={`${SECTION} relative -mt-14 md:-mt-24`}>
          <HomePreview />
        </div>

        <section id="why" className={`${SECTION} reveal flex flex-col gap-7 pt-28`}>
          <div className="flex max-w-[640px] flex-col gap-3">
            <span className={KICKER}>Why I made it</span>
            <h2 className={H2}>I tried the usual four first.</h2>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
            {FOUR_WAYS.map(([title, text]) => (
              <div key={title} className="glass-window flex flex-col gap-2 rounded-[22px] p-[22px] pb-6">
                <h3 className="m-0 font-display text-[19px] font-semibold tracking-[-0.02em]">{title}</h3>
                <p className="m-0 text-[15px] leading-[23px] text-ink-soft">{text}</p>
              </div>
            ))}
          </div>
          <p className="m-0 max-w-[760px] text-[clamp(18px,2vw,22px)] leading-normal font-medium">
            So I made a simple board, and took care over the boring parts: how a card moves, what counts as done, and what
            the board never shows.
          </p>
        </section>

        <section className={`${SECTION} reveal flex flex-col gap-8 pt-28`}>
          <div className="flex max-w-[940px] flex-col gap-3">
            <span className={KICKER}>What’s in it</span>
            <h2 className={H2}>A day on the board, in three moments.</h2>
            <p className="m-0 text-[16px] leading-relaxed text-ink-soft">
              Columns you name yourself, each with a type, so the board knows what “done” means. And a Home page for the
              day.
            </p>
          </div>
          <div className="grid gap-9 md:grid-cols-3 md:gap-7">
            {MOMENTS.map(([when, title, text, sky]) => (
              <div key={title} className="flex min-w-0 flex-col gap-[14px]">
                <div aria-hidden="true" className={`${sky} grid h-[180px] place-items-center overflow-hidden rounded-[22px] md:h-[210px]`}>
                  {sky === "zl-dawn" && <Art name="garden/vignette" width={288} height={120} />}
                  {sky === "zl-dusk" && <PixelSprite sprite={tea} className="size-24" />}
                  {sky === "zl-night" && <Art name="garden/lantern-night" width={70} height={119} className="zl-lamp" />}
                </div>
                <span className={`${KICKER} text-ink-muted`}>{when}</span>
                <h3 className="m-0 font-display text-[21px] font-semibold tracking-[-0.02em]">{title}</h3>
                <p className="m-0 text-[15px] leading-[23px] text-ink-soft">{text}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-[18px] border-t border-ink/10 pt-[22px] md:gap-10">
            {FEATURES.map(([title, text]) => (
              <div key={title} className="flex flex-[1_1_240px] flex-col gap-1">
                <span className="text-[15px] font-semibold">{title}</span>
                <span className="text-[14px] leading-[21px] text-ink-soft">{text}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={`${SECTION} reveal flex flex-col gap-3 pt-28`}>
          <h2 className={`${H2} pb-2`}>A few rules it sticks to.</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-8">
            {RULES.map(([title, text], i) => (
              <div key={title} className="flex flex-col gap-2 border-t border-ink/10 py-[22px]">
                <span className="text-[13px] font-semibold text-accent">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="m-0 font-display text-[21px] font-semibold tracking-[-0.02em]">{title}</h3>
                <p className="m-0 text-[15px] leading-[23px] text-ink-soft">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="fork" className={`${SECTION} reveal pt-28`}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-center gap-9 rounded-window border border-white/8 bg-[rgb(17_26_43/0.82)] p-[clamp(28px,5vw,56px)] text-[#f5f6f8] shadow-[0_30px_80px_rgb(0_0_0/0.25)]">
            <div className="flex flex-col gap-4">
              <h2 className={H2}>Fork it.</h2>
              <p className="m-0 text-[16px] leading-relaxed opacity-[0.78]">
                MIT licensed. It’s a typed Next.js app on Supabase and Postgres, and the whole thing runs on your laptop.
                You’ll need Docker, Node and the Supabase CLI.
              </p>
              <div className="flex flex-wrap gap-2 text-[13px] font-medium">
                {STACK.map((item) => (
                  <span key={item} className="rounded-full bg-white/10 px-3 py-[6px]">
                    {item}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-[14px]">
              {/* On a phone the commands break one to a line, so none is cut off. */}
              <pre className="m-0 overflow-x-auto rounded-[18px] border border-white/15 bg-white/[0.07] px-3 py-4 font-mono text-[11px] leading-6 sm:p-5 sm:text-[13px]">
                git clone <span className="sm:hidden">{"\\\n"}</span>
                {REPO}
                {"\n"}cd commonboard<span className="max-sm:hidden"> && </span>
                <br className="sm:hidden" />
                npm install{"\n"}cp .env.example .env.local
                {"\n"}supabase start<span className="max-sm:hidden"> && </span>
                <br className="sm:hidden" />
                npm run dev
              </pre>
              <ForkOnGitHub className="h-11 self-start bg-[#f5f6f8] px-[18px] text-[14px] text-[#26303b]" />
            </div>
          </div>
        </section>

        <section className={`${SECTION} reveal pt-28`}>
          <div className="glass-window flex flex-wrap items-center gap-7 rounded-window p-[clamp(24px,4vw,44px)]">
            <span
              aria-hidden="true"
              className="flex size-24 flex-none items-center justify-center rounded-full bg-ink font-glyph text-[36px] font-semibold text-canvas"
            >
              K
            </span>
            <div className="flex min-w-60 flex-1 flex-col gap-[10px]">
              <span className={KICKER}>Made by</span>
              <h2 className="m-0 font-glyph text-[30px] font-semibold tracking-[-0.02em]">Khoa Doan</h2>
              <p className="m-0 text-[14px] leading-[1.5] font-medium text-ink">
                PhD student in AI at Auckland University of Technology · Senior AI/ML engineer · Auckland, New Zealand
              </p>
              <p className="m-0 max-w-[620px] text-[16px] leading-relaxed text-ink-soft">
                I build AI products, mostly on my own. CommonBoard is the board I plan my days on. I’m open to freelance
                work and collaborations — if you fork it or want something from it, message me.
              </p>
              <div className="flex flex-wrap items-center gap-x-[22px] gap-y-2 text-[15px]">
                <a
                  href={LINKEDIN}
                  className="inline-flex h-11 items-center rounded-[14px] bg-accent px-[18px] font-semibold text-on-accent shadow-[0_8px_24px_var(--color-accent-ring)] hover:bg-accent-hover"
                >
                  Hire me — message me on LinkedIn
                </a>
                <a href={GITHUB} className={TEXT_LINK}>
                  GitHub
                </a>
                <a href={WEBSITE} className={TEXT_LINK}>
                  dnakhoa.github.io
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="zl-night-end mt-[88px] flex flex-col items-center gap-[18px] pt-10 text-center md:mt-[120px] md:pt-20">
          <h2 className="m-0 max-w-[720px] px-6 font-glyph text-[clamp(32px,4.2vw,52px)] leading-[1.05] font-semibold tracking-[-0.02em] text-[#f5f6f8]">
            Try it, or take the code.
          </h2>
          <p className="m-0 px-6 text-[16px] text-balance text-[#f5f6f8]/78">
            {askUrl ? "The site is invite-only for now. The code is open." : "Sign in with your email. No password."}
          </p>
          <MainAction askUrl={askUrl} night />
          <div className="zl-garden mt-5 self-stretch md:mt-[10px]" data-light="night">
            <GardenScene />
          </div>
        </section>
      </main>

      <footer className="zl-ground relative flex flex-wrap items-center justify-between gap-x-[18px] gap-y-[6px] px-6 pb-[30px] text-[13px] text-[#f5f6f8] sm:px-[max(24px,calc((100%-1112px)/2))]">
        <span className="inline-flex min-h-11 items-center">© 2026 Khoa Doan · MIT licence</span>
        <span className="flex items-center gap-[18px]">
          <a href={LINKEDIN} className="inline-flex min-h-11 items-center hover:text-[#f5f6f8]">
            LinkedIn
          </a>
          <a href={REPO} className="inline-flex min-h-11 items-center hover:text-[#f5f6f8]">
            GitHub
          </a>
          <Link href="/sign-in" className="inline-flex min-h-11 items-center hover:text-[#f5f6f8]">
            Sign in
          </Link>
        </span>
      </footer>
    </div>
  );
}
