import { redirect } from "next/navigation";
import { Suspense } from "react";
import { COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import { mondayOf, todayIn } from "@/lib/calendar/calendar";
import { greeting, todaySections } from "@/lib/home/today";
import { isLookBackDay, weekLookBack } from "@/lib/home/week";
import { personFromClaims } from "@/lib/people/person";
import { createRequestDb } from "@/lib/supabase/server";
import { listMyBoards } from "@/server/boards";
import { listMyDay } from "@/server/my-day";
import { listAddTargets, listMyWork } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";
import { BoardTiles } from "./board-tiles";
import { FirstRun } from "./first-run";
import { HomeQuickAdd } from "./home-quick-add";
import { HomeCard, MyDayProvider, MyDaySection, WeekLookBack } from "./my-day";
import { OnThisDay } from "./on-this-day";
import { PageLoading } from "./page-loading";
import { SomedayShelf } from "./someday-shelf";

const PAGE = "flex w-full flex-col px-4 pt-5 pb-10 md:px-12 md:pt-10";
const H1 =
  "text-[24px] leading-[30px] font-bold tracking-[-0.02em] md:text-[30px] md:leading-9";

// Home: what the person picked for today, what they're doing, waiting on, and could start next,
// across all their boards; on Fridays, a look back at their week.
// Someone with no boards yet is asked what they'd like to keep track of instead.
export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Today />
    </Suspense>
  );
}

async function Today() {
  const today = await readToday();

  if (today.boards.length === 0) {
    return (
      <div className={`${PAGE} max-w-[880px] gap-7`}>
        <div className="flex flex-col gap-2">
          <h1 className={H1}>What do you want to keep track of?</h1>
          <p className="text-[15px] leading-6 text-ink-muted">
            Pick a starting point. You can rename the columns, add your own and
            change everything later.
          </p>
        </div>
        <FirstRun defaultName={today.person.name ?? ""} />
      </div>
    );
  }

  const { boards, work, targets, timeZone, now, person, picks, day } = today;
  const hello = greeting(now, timeZone, person.name);
  const sections = todaySections(work, now);
  const more = sections.toDoCount - sections.upNext.length;

  return (
    <MyDayProvider picked={picks}>
      <div className={`${PAGE} max-w-[1080px] gap-6`}>
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold text-ink-muted">
            {hello.day}
          </span>
          <h1 className={H1}>{hello.hello}</h1>
        </div>

        <HomeQuickAdd targets={targets} />

        {isLookBackDay(day) && (
          <WeekLookBack
            week={mondayOf(day)}
            days={weekLookBack(work, day, timeZone)}
          />
        )}

        <div className="flex flex-wrap items-start gap-8">
          <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-7">
            <MyDaySection work={work} timeZone={timeZone} />
            <SomedayShelf />
            <Section
              title="Doing now"
              type="doing"
              empty="Nothing in progress. Pick something from Up next."
            >
              {sections.doing.map((card) => (
                <HomeCard key={card.id} card={card} timeZone={timeZone} />
              ))}
            </Section>
            {sections.waiting.length > 0 && (
              <Section title="Waiting" type="waiting">
                {sections.waiting.map((card) => (
                  <HomeCard key={card.id} card={card} timeZone={timeZone} />
                ))}
              </Section>
            )}
            <Section
              title="Up next"
              type="todo"
              hint={more > 0 ? `${more} more on your boards` : undefined}
              empty="Nothing waiting to start."
            >
              {sections.upNext.map((card) => (
                <HomeCard key={card.id} card={card} timeZone={timeZone} />
              ))}
            </Section>
            <Section
              title="Done this week"
              type="done"
              empty="Nothing finished yet this week."
            >
              {sections.doneThisWeek.map((card) => (
                <HomeCard key={card.id} card={card} timeZone={timeZone} />
              ))}
            </Section>
          </div>

          <aside className="hidden min-w-0 flex-[1_1_260px] flex-col gap-[10px] md:flex">
            <OnThisDay day={day} timeZone={timeZone} />
            <h2 className="text-[15px] font-bold">Your boards</h2>
            <BoardTiles boards={boards} work={work} />
          </aside>
        </div>
      </div>
    </MyDayProvider>
  );
}

/** Everything Home shows, read for the signed-in person in their workspace's time zone. */
async function readToday() {
  const db = await createRequestDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims.email) redirect("/sign-in");
  const person = personFromClaims(data.claims);
  const workspace = await ensureMyWorkspace(db);
  const [boards, work, targets] = await Promise.all([
    listMyBoards(db, workspace.id),
    listMyWork(db, workspace.id),
    listAddTargets(db, workspace.id),
  ]);
  // Read after the request's own data, so the page is rendered for this visit, not prerendered.
  const now = new Date();
  const day = todayIn(now, workspace.timeZone);
  const picks = await listMyDay(db, day);
  return {
    person,
    boards,
    work,
    targets,
    timeZone: workspace.timeZone,
    now,
    day,
    picks,
  };
}

function Section({
  title,
  type,
  hint,
  empty,
  children,
}: {
  title: string;
  type: ColumnType;
  hint?: string;
  empty?: string;
  children: React.ReactNode[];
}) {
  return (
    <section className="flex flex-col gap-[10px]">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="size-2 rounded-full"
          style={{ background: COLUMN_TYPES[type].accent }}
        />
        <h2 className="text-[15px] font-bold">{title}</h2>
        {hint && <span className="text-[13px] text-ink-faint">{hint}</span>}
      </div>
      {children.length === 0 ? (
        <p className="rounded-xl bg-column p-[14px] text-[14px] text-ink-muted">
          {empty}
        </p>
      ) : (
        <div className="grid gap-[10px] md:grid-cols-2">{children}</div>
      )}
    </section>
  );
}
