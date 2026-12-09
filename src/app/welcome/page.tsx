import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LogoMark } from "@/components/logo-mark";
import { askForAccessUrl } from "@/lib/auth/invite-only";

// The public face of CommonBoard: what signed-out visitors see at `/` (the proxy shows them this
// page there) and at /welcome. It reads no data and no cookies, so it is built once and served
// as a static file. Matches the landing page mockup approved on 9 Dec 2026. Its words come from
// the README; keep the two saying the same thing.
//
// On an invite-only site (ASK_FOR_ACCESS_URL is set; see lib/auth/invite-only) the page offers
// "Ask for access" where it would offer "Get started", per the prototype approved the same day.
// The setting is read when the page is built, so changing it takes a new deployment.

export const metadata: Metadata = {
  title: "CommonBoard · A task board for every team",
  description:
    "A task board plain enough for anyone to pick up on day one, built properly underneath. Open source: fork it and make it yours.",
};

const REPO = "https://github.com/dnakhoa/commonboard";
const GITHUB = "https://github.com/dnakhoa";
const LINKEDIN = "https://www.linkedin.com/in/kay-doan";
const WEBSITE = "https://dnakhoa.github.io";

const SECTION = "mx-auto w-full max-w-[1160px] px-6";
const H2 = "m-0 font-display text-[clamp(30px,3.6vw,44px)] leading-[1.08] font-extrabold tracking-[-0.02em]";
const KICKER = "text-[13px] font-bold tracking-[0.06em] text-accent uppercase";

const FOUR_WAYS = [
  ["A spreadsheet", "Everyone can open it, nobody knows which row is current, and history is whatever someone remembered to type."],
  ["A vibe-coded app", "Quick to make, but built on guesses about how tracking work should behave, so it breaks the first time a real team uses it."],
  ["A tool for software teams", "Powerful, full of sprints, tickets and jargon, and hard going for the rest of the company."],
  ["A friendly all-rounder", "Pleasant to use, until you need it to work the way your team does and it won’t bend."],
] as const;

const FEATURES = [
  ["Your own columns", "To do, doing, waiting, done, set aside: name them your way."],
  ["My Day", "Pick three things. Put one off to this evening or someday."],
  ["Close the day", "Move what’s left in one go, and stop on time."],
  ["Calendar, List, Timeline", "The same cards, seen the way you need."],
] as const;

const RULES = [
  ["The column is the status.", "A card is open, done or set aside because of the column it is in. No second field can disagree."],
  ["No figure describes a person.", "No leaderboards, no per-person velocity, no workload bars. A tool for the work, not for watching the workers."],
  ["Inform, never enforce.", "Limits and late dates warn; nothing stops you doing what you decided."],
  ["Every view is a link.", "Filters, grouping and the open card live in the address bar, so you can share exactly what you see."],
] as const;

const STACK = ["Next.js", "TypeScript", "Supabase", "Postgres + row-level security", "Tailwind CSS"];

const TEXT_LINK = "inline-flex min-h-11 items-center font-bold text-accent hover:text-accent-hover";

/** The page's main button: "Get started" on an open site, "Ask for access" on an invite-only one. */
function MainAction({ askUrl }: { askUrl: string | null }) {
  const className =
    "inline-flex h-12 items-center rounded-[14px] bg-accent px-[22px] text-[15px] font-bold text-white shadow-[0_8px_24px_var(--color-accent-ring)] hover:bg-accent-hover";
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
    <a href={`${REPO}/fork`} className={`inline-flex h-12 items-center rounded-[14px] px-5 text-[15px] font-bold ${className}`}>
      Fork on GitHub
    </a>
  );
}

export default function WelcomePage() {
  const askUrl = askForAccessUrl();

  return (
    <div className="min-h-screen overflow-hidden bg-[linear-gradient(180deg,var(--color-sky-morning-top)_0px,var(--color-sky-morning-middle)_900px,var(--color-sky-morning-bottom)_2200px)] text-ink dark:bg-[linear-gradient(180deg,var(--color-sky-night-top)_0px,var(--color-sky-night-middle)_1200px,var(--color-sky-night-bottom)_100%)]">
      <nav className={`${SECTION} flex items-center justify-between gap-4 py-[22px]`}>
        <span className="flex items-center gap-[10px] text-[16px] font-extrabold">
          <LogoMark size={30} />
          CommonBoard
        </span>
        <span className="flex items-center gap-[22px] text-[14px] font-semibold">
          <a href="#why" className="text-ink-soft hover:text-ink max-sm:hidden">
            Why
          </a>
          <a href="#fork" className="text-ink-soft hover:text-ink max-sm:hidden">
            Fork it
          </a>
          <Link href="/sign-in" className="inline-flex h-11 items-center rounded-xl bg-ink px-4 font-bold text-canvas sm:h-[38px]">
            {askUrl ? "Sign in" : "Get started"}
          </Link>
        </span>
      </nav>

      <header className={`${SECTION} flex flex-col items-center gap-[22px] pt-14 text-center`}>
        <span aria-hidden="true" className="text-[52px] leading-none">
          🌤️
        </span>
        <h1 className="m-0 max-w-[900px] font-display text-[clamp(38px,6.2vw,76px)] leading-[1.02] font-extrabold tracking-[-0.02em]">
          A task board for every team, not just engineers.
        </h1>
        <p className="m-0 max-w-[620px] text-[clamp(16px,1.6vw,19px)] leading-[1.55] text-ink-soft">
          Plain enough for anyone to pick up on day one. Built properly underneath, so whatever you build on top stands on
          solid ground.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <MainAction askUrl={askUrl} />
          <ForkOnGitHub className="glass-window text-ink" />
        </div>
        {askUrl ? (
          <p className="m-0 flex flex-wrap items-center justify-center gap-x-[6px] text-[13px] text-ink-muted">
            <span>Invite-only while it’s early.</span>
            <Link href="/sign-in" className={TEXT_LINK}>
              Already invited? Sign in
            </Link>
          </p>
        ) : (
          <p className="m-0 text-[13px] text-ink-muted">Sign in with your email. Nothing to remember.</p>
        )}
      </header>

      <div className={`${SECTION} pt-14`}>
        <div className="glass-window rounded-window p-[10px]">
          <Image
            src="/landing/home.jpg"
            width={800}
            height={500}
            priority
            alt="CommonBoard’s Home: today’s greeting, My Day, This evening and Someday"
            className="hidden w-full rounded-[22px] sm:block"
          />
          <Image
            src="/landing/phone.jpg"
            width={508}
            height={1100}
            alt="CommonBoard’s Home on a phone"
            className="mx-auto block w-full max-w-[300px] rounded-[22px] sm:hidden"
          />
        </div>
      </div>

      <section id="why" className={`${SECTION} flex flex-col gap-7 pt-28`}>
        <div className="flex max-w-[640px] flex-col gap-3">
          <span className={KICKER}>Why I made it</span>
          <h2 className={H2}>Most teams still track work in one of four ways.</h2>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          {FOUR_WAYS.map(([title, text]) => (
            <div key={title} className="glass-window flex flex-col gap-2 rounded-[22px] p-[22px] pb-6">
              <h3 className="m-0 font-display text-[19px] font-bold tracking-[-0.02em]">{title}</h3>
              <p className="m-0 text-[15px] leading-[23px] text-ink-soft">{text}</p>
            </div>
          ))}
        </div>
        <p className="m-0 max-w-[760px] text-[clamp(18px,2vw,22px)] leading-normal font-semibold">
          CommonBoard sits in the gap: easy on day one, and designed properly where it counts, in how cards move and what
          the board shows and refuses to show.
        </p>
      </section>

      <section className={`${SECTION} pt-28`}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-center gap-10">
          <div className="flex flex-col gap-[22px]">
            <h2 className={H2}>Calm by design.</h2>
            <p className="m-0 text-[16px] leading-relaxed text-ink-soft">
              Your own columns, each with a type, so the board knows what “done” means. A day you plan in the morning and
              close in the evening.
            </p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-[18px]">
              {FEATURES.map(([title, text]) => (
                <div key={title} className="flex flex-col gap-1">
                  <span className="text-[15px] font-bold">{title}</span>
                  <span className="text-[14px] leading-[21px] text-ink-soft">{text}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="glass-window rounded-[26px] p-2">
            <Image
              src="/landing/board.jpg"
              width={800}
              height={500}
              alt="A team board with To do, Doing, Waiting, Done and Not doing columns"
              className="block w-full rounded-[19px]"
            />
          </div>
        </div>
      </section>

      <section className={`${SECTION} flex flex-col gap-3 pt-28`}>
        <h2 className={`${H2} pb-2`}>A few rules it never breaks.</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-8">
          {RULES.map(([title, text], i) => (
            <div key={title} className="flex flex-col gap-2 border-t border-ink/10 py-[22px]">
              <span className="text-[13px] font-bold text-accent">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="m-0 font-display text-[21px] font-bold tracking-[-0.02em]">{title}</h3>
              <p className="m-0 text-[15px] leading-[23px] text-ink-soft">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="fork" className={`${SECTION} pt-28`}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-center gap-9 rounded-window bg-ink p-[clamp(28px,5vw,56px)] text-canvas">
          <div className="flex flex-col gap-4">
            <h2 className={H2}>Fork it. Make it yours.</h2>
            <p className="m-0 text-[16px] leading-relaxed opacity-75">
              Open source under the MIT licence. A clean, documented Postgres schema and a typed Next.js app you can extend
              without fighting it, whether you write the code or prompt it.
            </p>
            <div className="flex flex-wrap gap-2 text-[13px] font-semibold">
              {STACK.map((item) => (
                <span key={item} className="rounded-full bg-canvas/10 px-3 py-[6px]">
                  {item}
                </span>
              ))}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-[14px]">
            <pre className="m-0 overflow-x-auto rounded-[18px] border border-canvas/15 bg-canvas/[0.07] p-5 font-mono text-[13px] leading-6">
              {`git clone ${REPO}\ncd commonboard && npm install\nsupabase start && npm run dev`}
            </pre>
            <ForkOnGitHub className="h-11 self-start bg-canvas px-[18px] text-[14px] text-ink" />
          </div>
        </div>
      </section>

      <section className={`${SECTION} pt-28`}>
        <div className="glass-window flex flex-wrap items-center gap-7 rounded-window p-[clamp(24px,4vw,44px)]">
          <span
            aria-hidden="true"
            className="flex size-24 flex-none items-center justify-center rounded-full bg-ink font-display text-[36px] font-extrabold text-canvas"
          >
            K
          </span>
          <div className="flex min-w-60 flex-1 flex-col gap-[10px]">
            <span className={KICKER}>Made by</span>
            <h2 className="m-0 font-display text-[30px] font-extrabold tracking-[-0.02em]">Khoa Doan</h2>
            <p className="m-0 text-[14px] leading-[1.5] font-semibold text-ink">
              PhD student in AI at Auckland University of Technology · Senior AI/ML engineer · Auckland, New Zealand
            </p>
            <p className="m-0 max-w-[620px] text-[16px] leading-relaxed text-ink-soft">
              I build AI products end to end, usually on my own, and CommonBoard is the board I plan my own days on. I
              build it in the open: fork it, change it, or tell me what your team would want from it.
            </p>
            <div className="flex flex-wrap gap-x-[22px] text-[15px]">
              <a href={LINKEDIN} className={TEXT_LINK}>
                LinkedIn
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

      <section className={`${SECTION} flex flex-col items-center gap-[18px] pt-[120px] pb-10 text-center`}>
        <h2 className="m-0 max-w-[720px] font-display text-[clamp(32px,4.2vw,52px)] leading-[1.05] font-extrabold tracking-[-0.02em]">
          Start with a board that already behaves.
        </h2>
        <p className="m-0 text-[16px] text-ink-soft">
          {askUrl ? "Invite-only while it’s early. The code is open today." : "Sign in with your email. Nothing to remember."}
        </p>
        <MainAction askUrl={askUrl} />
      </section>

      <footer className={`${SECTION} flex flex-wrap justify-between gap-3 pt-10 pb-9 text-[13px] text-ink-muted`}>
        <span>© 2026 Khoa Doan · MIT licence</span>
        <span className="flex items-center gap-[18px]">
          <a href={LINKEDIN} className="inline-flex min-h-11 items-center hover:text-ink">
            LinkedIn
          </a>
          <a href={REPO} className="inline-flex min-h-11 items-center hover:text-ink">
            GitHub
          </a>
          <Link href="/sign-in" className="inline-flex min-h-11 items-center hover:text-ink">
            Sign in
          </Link>
        </span>
      </footer>
    </div>
  );
}
