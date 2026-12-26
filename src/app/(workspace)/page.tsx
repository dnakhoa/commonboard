import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { SettlingCairn } from "@/components/pixel-art/pixel-sprite";
import { COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import { mondayOf, todayIn } from "@/lib/calendar/calendar";
import { planOrder } from "@/lib/home/evening";
import { leftOpen, leftOpenHeading } from "@/lib/home/left-open";
import { todaySections } from "@/lib/home/today";
import { isLookBackDay, weekLookBack } from "@/lib/home/week";
import { personFromClaims } from "@/lib/people/person";
import { createRequestDb } from "@/lib/supabase/server";
import { listMyBoards } from "@/server/boards";
import { readClosedStreak } from "@/server/day-closings";
import { listLeftOpenPicks, listMyDayByPart, myDayEstimateTotal } from "@/server/my-day";
import { listAddTargets, listMyWork, type WorkCard } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";
import { RailBoards, ThisWeek } from "./board-tiles";
import { DayClosed } from "./day-closed";
import { FirstRun } from "./first-run";
import { HomeQuickAdd } from "./home-quick-add";
import { KoiPond } from "./koi-pond";
import { LeftOpen } from "./left-open";
import { EveningSection, FromTodaySection, HomeCard, MyDayProvider, MyDaySection, WeekLookBack } from "./my-day";
import { readMyClosing } from "./my-closing";
import { OnThisDay } from "./on-this-day";
import { PageLoading } from "./page-loading";
import { SomedayShelf } from "./someday-shelf";

const PAGE = "flex w-full flex-col px-4 pt-5 pb-10 md:px-12 md:pt-10";
// The first-run question's heading. The greeting on the sky is Home's one h1, so this is an h2.
const FIRST_RUN_HEADING =
  "text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[30px] md:leading-9";

// Home: what the person picked for today and for this evening, what they're doing, waiting on,
// and could start next, across all their boards; on Fridays, a look back at their week. The
// greeting stands on the sky above the window (the layout's head slot, @head/page.tsx).
// Someone with no boards yet is asked what they'd like to keep track of instead. Once the day is
// closed, Home is Day closed until the next day.
export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Today />
    </Suspense>
  );
}

async function Today() {
  const { closing } = await readMyClosing();
  if (closing) return <DayClosed closing={closing} />;
  const today = await readToday();

  if (today.boards.length === 0) {
    return (
      <div className={`${PAGE} max-w-[880px] gap-7`}>
        <div className="flex flex-col gap-2">
          <h2 className={FIRST_RUN_HEADING}>What do you want to keep track of?</h2>
          <p className="text-[15px] leading-6 text-ink-muted">
            Pick a starting point. You can rename the columns, add your own and
            change everything later.
          </p>
        </div>
        <FirstRun defaultName={today.person.name ?? ""} />
      </div>
    );
  }

  const { me, boards, work, targets, timeZone, now, picks, leftOpenPicks, day, streak, estimateTotal } = today;
  const sections = todaySections(work, now, me);
  const more = sections.toDoCount - sections.upNext.length;
  const stillOpen = leftOpen(work, leftOpenPicks, [...picks.day, ...picks.evening]);
  // The work column's sections settle in one after another, after My Day and This evening.
  const settle = sectionDelays(sections.waiting.length > 0);
  // With nothing in progress and nothing to start, Doing now and Up next share one quiet row.
  const quiet = sections.doing.length === 0 && sections.upNext.length === 0;
  const stillOpenStrip =
    stillOpen.length > 0 ? (
      <LeftOpen
        {...leftOpenHeading(
          stillOpen.map((open) => open.day),
          day,
        )}
        cards={stillOpen.map(({ card, meta }) => ({ id: card.id, title: card.title, colour: card.board.colour, meta }))}
      />
    ) : null;

  return (
    <MyDayProvider picked={picks}>
      <div className={`${PAGE} max-w-[1080px] gap-6`}>
        <HomeQuickAdd targets={targets} allowInbox />

        {streak > 0 && (
          <p className="m-0 flex items-center gap-1.5 text-[13px] font-medium text-ink-muted">
            <PixelIcon name="star" scale={1} />
            {streak === 1 ? "1 day closed in a row" : `${streak} days closed in a row`}
          </p>
        )}

        {isLookBackDay(day) && (
          <WeekLookBack
            week={mondayOf(day)}
            days={weekLookBack(work, day, timeZone)}
          />
        )}

        <div className="flex flex-wrap items-start gap-8">
          <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-7">
            <TodayPlan work={work} timeZone={timeZone} now={now} day={day} stillOpen={stillOpenStrip} estimateTotal={estimateTotal} />
            <h2 className="mt-2 text-[15px] font-semibold text-ink-muted">My work</h2>
            {quiet ? (
              <QuietWork delay={settle.doing} />
            ) : (
              <Section
                title="Doing now"
                type="doing"
                delay={settle.doing}
                empty="Nothing in progress. Pick something from Up next."
              >
                {sections.doing.map((card) => (
                  <HomeCard key={card.id} card={card} timeZone={timeZone} today={day} />
                ))}
              </Section>
            )}
            {sections.waiting.length > 0 && (
              <Section title="Waiting" type="waiting" delay={settle.waiting}>
                {sections.waiting.map((card) => (
                  <HomeCard key={card.id} card={card} timeZone={timeZone} today={day} />
                ))}
              </Section>
            )}
            {!quiet && (
              <Section
                title="Up next"
                type="todo"
                delay={settle.upNext}
                hint={more > 0 ? `${more} more on your boards` : undefined}
                empty="Nothing waiting to start."
              >
                {sections.upNext.map((card) => (
                  <HomeCard key={card.id} card={card} timeZone={timeZone} today={day} />
                ))}
              </Section>
            )}
            <Section
              title="Done this week"
              type="done"
              delay={settle.done}
              empty="Nothing finished yet this week."
            >
              {sections.doneThisWeek.map((card) => (
                <HomeCard key={card.id} card={card} timeZone={timeZone} today={day} />
              ))}
            </Section>
          </div>

          <aside style={{ animationDelay: "0.19s" }} className="zen-rise hidden min-w-0 flex-[1_1_260px] flex-col gap-[10px] md:flex">
            {planOrder(now, timeZone)[0] === "evening" && <SomedayShelf hint={false} />}
            <details className="flex flex-col gap-2">
              <summary className="cursor-pointer rounded-lg px-2 py-1 text-[13px] font-semibold text-ink-muted hover:bg-ghost-hover hover:text-ink">
                Garden &amp; memories
              </summary>
              <OnThisDay day={day} timeZone={timeZone} />
            </details>
            <ThisWeek work={work} today={day} />
            <h2 className="text-[15px] font-semibold">Your boards</h2>
            <RailBoards boards={boards} work={work} today={day} />
            <KoiPond />
          </aside>
        </div>
      </div>
    </MyDayProvider>
  );
}

/**
 * My Day and This evening, in the order the clock asks for. Before five: My Day, then This
 * evening as a small night card. From five: This evening as a big night card, then the day's
 * picks as a quiet list. `stillOpen`, the picks left open on an earlier day, sits right above
 * today's picks.
 */
function TodayPlan({
  work,
  timeZone,
  now,
  day,
  stillOpen,
  estimateTotal,
}: {
  work: WorkCard[];
  timeZone: string;
  now: Date;
  day: string;
  stillOpen: React.ReactNode;
  estimateTotal: number;
}) {
  if (planOrder(now, timeZone)[0] === "evening") {
    return (
      <div className="flex flex-col gap-4 md:gap-[22px]">
        <EveningSection work={work} timeZone={timeZone} today={day} big />
        {stillOpen}
        <FromTodaySection work={work} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-[14px] md:gap-[22px]">
      {stillOpen}
      <MyDaySection work={work} timeZone={timeZone} today={day} estimateTotal={estimateTotal} />
      <div className="grid items-start gap-[14px] md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <EveningSection work={work} timeZone={timeZone} today={day} />
        <SomedayShelf />
      </div>
    </div>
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
    listMyBoards(db),
    listMyWork(db, workspace.id),
    listAddTargets(db),
  ]);
  // Read after the request's own data, so the page is rendered for this visit, not prerendered.
  const now = new Date();
  const day = todayIn(now, workspace.timeZone);
  const [picks, leftOpenPicks, streak, estimateTotal] = await Promise.all([
    listMyDayByPart(db, day),
    listLeftOpenPicks(db, day),
    readClosedStreak(db, day),
    myDayEstimateTotal(db, day),
  ]);
  return {
    me: data.claims.sub,
    person,
    boards,
    work,
    targets,
    timeZone: workspace.timeZone,
    now,
    day,
    picks,
    leftOpenPicks,
    streak,
    estimateTotal,
  };
}

/** When each of the work column's sections settles in, 70ms apart; Waiting only when it shows. */
function sectionDelays(waiting: boolean) {
  const at = (step: number) => `${(0.26 + step * 0.07).toFixed(2)}s`;
  const after = waiting ? 1 : 0;
  return { doing: at(0), waiting: at(1), upNext: at(1 + after), done: at(2 + after) };
}

function Section({
  title,
  type,
  hint,
  empty,
  delay,
  children,
}: {
  title: string;
  type: ColumnType;
  hint?: string;
  empty?: string;
  /** When it settles in as the page first shows. */
  delay: string;
  children: React.ReactNode[];
}) {
  return (
    <section style={{ animationDelay: delay }} className="zen-rise flex flex-col gap-[10px]">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="size-2 rounded-full"
          style={{ background: COLUMN_TYPES[type].accent }}
        />
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {hint && <span className="text-[13px] text-ink-faint">{hint}</span>}
      </div>
      {children.length === 0 ? (
        <p className="m-0 flex items-center gap-2 rounded-xl bg-column py-2 pr-[14px] pl-2 text-[14px] leading-5 text-ink-muted md:gap-3 md:pl-[10px]">
          <SettlingCairn className="size-8" />
          {empty}
        </p>
      ) : (
        <div className="grid gap-[10px] md:grid-cols-2">{children}</div>
      )}
    </section>
  );
}

/**
 * Doing now and Up next when both are empty (prototype approved 15 Dec 2026): one heading line
 * naming both, and one quiet row of raked sand round a stone, in place of two rows that each say
 * nothing. A card in either brings both sections back.
 */
function QuietWork({ delay }: { delay: string }) {
  const dot = (type: ColumnType) => (
    <span aria-hidden="true" className="size-2 rounded-full" style={{ background: COLUMN_TYPES[type].accent }} />
  );
  return (
    <section style={{ animationDelay: delay }} className="zen-rise flex flex-col gap-[10px]">
      <h2 className="flex items-center gap-4 text-[15px] font-semibold">
        <span className="flex items-center gap-2">
          {dot("doing")}
          Doing now
        </span>
        <span className="sr-only">and</span>
        <span className="flex items-center gap-2">
          {dot("todo")}
          Up next
        </span>
      </h2>
      <p className="m-0 flex items-center gap-[14px] rounded-xl bg-column py-[18px] pr-[14px] pl-[14px] text-[14px] leading-5 text-ink-muted md:gap-[18px] md:pl-[18px]">
        <PixelIcon name="raked-sand" scale={2} />
        Nothing in progress, and nothing waiting to start.
      </p>
    </section>
  );
}
