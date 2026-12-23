"use client";

import "./calendar.css";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ComponentProps, type ReactNode, startTransition, useOptimistic, useRef, useState, ViewTransition } from "react";
import { toast } from "sonner";
import { CardGlide } from "@/components/drag/card-glide";
import { CardHand } from "@/components/drag/card-hand";
import { answered } from "@/lib/answered";
import {
  addDays,
  addMonths,
  type CalendarQuery,
  calendarHref,
  cardsByDay,
  dueText,
  firstOfMonth,
  longDay,
  mondayOf,
  monthLabel,
  shortDay,
  undatedCards,
  weekDays,
  weekLabel,
} from "@/lib/calendar/calendar";
import type { BoardSummary } from "@/server/boards";
import type { AddTarget, WorkCard } from "@/server/work";
import { addDueCardAction, setDueAction } from "./actions";
import { AddOnDay } from "./add-on-day";
import { CalendarCard } from "./calendar-card";
import { CalendarMonth } from "./calendar-month";
import { CalendarStrip } from "./calendar-strip";
import { CalendarWeek } from "./calendar-week";
import { NO_DATE, type Turn, useDayDrag } from "./use-day-drag";

/** How long the toast after a change of day stays up, as on the board. */
const TOAST_MS = 10_000;
/** One toast for changes of day: the next change replaces it, and with it the last Undo. */
const TOAST_ID = "calendar-due";

/**
 * How the days move as the calendar turns (page-turns.css): sideways through time, in towards a
 * week and out to a month. The links and the drag say which.
 */
const TURNS = {
  earlier: "turn-earlier",
  later: "turn-later",
  closer: "turn-closer",
  wider: "turn-wider",
  default: "none",
};

type Change =
  | { kind: "due"; cardId: string; due: string | null }
  | { kind: "add"; card: WorkCard };

/**
 * The calendar. On a wide screen: a week of days side by side holding the cards due on each,
 * or a month of days listing them one line each, and a No date tray below. On a phone: a strip of
 * the week's days, the picked day's cards, then No date.
 *
 * A card is dragged to another day, or onto No date to take its day off (by finger after a
 * press-and-hold); its ⋯ menu does the same without a drag. Each change shows at once, and lands
 * with a toast that offers Undo. Add on a day makes a card already due that day, and pressing a
 * card opens it on its board.
 */
export function CalendarView({
  query,
  today,
  timeZone,
  boards,
  cards,
  targets,
}: {
  query: CalendarQuery;
  today: string;
  timeZone: string;
  boards: BoardSummary[];
  cards: WorkCard[];
  targets: AddTarget[];
}) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const [shown, change] = useOptimistic(cards, (current: WorkCard[], next: Change) =>
    next.kind === "add"
      ? [...current, next.card]
      : current.map((card) => (card.id === next.cardId ? { ...card, dueOn: next.due } : card)),
  );
  const [changing, setChanging] = useState<string[]>([]);

  const byDay = cardsByDay(shown);
  const undated = undatedCards(shown);
  const target = targets[0] ?? null;
  const isMonth = query.view === "month";
  const href = (next: Partial<CalendarQuery>) => calendarHref({ ...query, ...next }, today);

  // The week in focus: the one asked for, or in a month view the week holding today (or the
  // month's 1st). The phone shows it; Week opens it from a month.
  const focusMonday = isMonth ? mondayOf(firstOfMonth(today) === query.start ? today : query.start) : query.start;
  const phoneDays = weekDays(focusMonday);
  const [pickedDay, setPickedDay] = useState(phoneDays.includes(today) ? today : focusMonday);
  const phoneDay = phoneDays.includes(pickedDay) ? pickedDay : phoneDays.includes(today) ? today : focusMonday;
  const phoneCards = byDay.get(phoneDay) ?? [];

  /** Gives `card` the day `due` (null: no day), with a toast offering Undo unless it's an undo. */
  function setDue(card: WorkCard, due: string | null, announce = true) {
    if (card.dueOn === due) return;
    const before = card.dueOn;
    setChanging((current) => [...current, card.id]);
    startTransition(async () => {
      change({ kind: "due", cardId: card.id, due });
      const { reason } = await answered(setDueAction(card.id, due));
      startTransition(() => {
        setChanging((current) => current.filter((id) => id !== card.id));
        if (reason) {
          toast.error(reason, { id: TOAST_ID, duration: TOAST_MS });
        } else if (announce) {
          toast(dueText(card.title, due), {
            id: TOAST_ID,
            duration: TOAST_MS,
            action: { label: "Undo", onClick: () => setDue({ ...card, dueOn: due }, before, false) },
          });
        }
      });
    });
  }

  /** Adds a card due on `day`, shown at once. Answers with the reason if it was refused. */
  function addCard({ board, columnId, columnName }: AddTarget, title: string, day: string): Promise<string | null> {
    const card: WorkCard = {
      id: `new-${crypto.randomUUID()}`,
      title,
      finishedAt: null,
      dueOn: day,
      startOn: null,
      assigneeId: null,
      repeats: null,
      repeatDays: null,
      comesBackOn: null,
      checklist: null,
      board,
      column: { id: columnId, name: columnName, type: "todo" },
    };
    return new Promise((resolve) => {
      startTransition(async () => {
        change({ kind: "add", card });
        const { reason } = await answered(addDueCardAction(columnId, title, day));
        if (!reason) toast(`Added to ${board.name} · ${columnName}, due ${shortDay(day)}`);
        startTransition(() => resolve(reason));
      });
    });
  }

  /** The week or month before or after the one shown; a phone always shows a week. */
  function turned(way: Turn, view = query.view): string {
    const by = way === "later" ? 1 : -1;
    return href({ view, start: view === "month" ? addMonths(query.start, by) : addDays(focusMonday, by * 7) });
  }

  const drag = useDayDrag({
    root,
    onDrop: (cardId, day) => {
      const card = shown.find((each) => each.id === cardId);
      if (!card || card.dueOn === day) return false;
      setDue(card, day);
      return true;
    },
    onTurn: (way) => {
      const isWide = window.matchMedia("(min-width: 80rem)").matches;
      router.push(turned(way, isWide ? query.view : "week"), { transitionTypes: [way], scroll: false });
    },
  });
  const { held, handRef, noteRef } = drag;
  const heldCard = held && shown.find((card) => card.id === held.id);

  /** Draws a card with the look of the place it is in. */
  const cardIn = (look: Pick<ComponentProps<typeof CalendarCard>, "compact" | "named" | "className">) =>
    function draw(card: WorkCard) {
      return (
        <CalendarCard
          key={card.id}
          card={card}
          today={today}
          timeZone={timeZone}
          isChanging={changing.includes(card.id)}
          onDue={setDue}
          onPress={drag.start}
          {...look}
        />
      );
    };
  const addOn = (day: string, place: "week" | "month" | "phone", label?: string) =>
    target && (
      <AddOnDay
        key={`add-${day}`}
        day={day}
        target={target}
        place={place}
        label={label}
        onAdd={(title) => addCard(target, title, day)}
      />
    );

  return (
    <CardGlide root={root} except={drag.landing}>
      <div ref={root} className="flex w-full flex-col gap-5 px-4 pt-4 pb-10 md:px-8 md:pt-7 print:p-0">
        {/* -------- Wide screens: header, week or month, No date -------- */}
        <div className="hidden flex-wrap items-end gap-4 xl:flex print:flex">
          <div className="flex min-w-[260px] flex-1 flex-col gap-[2px]">
            <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em]">Calendar</h1>
            <span className="text-[15px] text-ink-muted">{isMonth ? monthLabel(query.start) : weekLabel(query.start)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-[10px] print:hidden">
            <BoardFilter boards={boards} value={query.board} onChange={(board) => router.push(href({ board }))} />
            <div role="group" aria-label="View" className="flex gap-[2px] rounded-[10px] bg-column p-[3px]">
              {(["week", "month"] as const).map((view) => (
                <Link
                  key={view}
                  href={href({ view, start: view === "month" ? firstOfMonth(query.start) : focusMonday })}
                  transitionTypes={[view === "month" ? "wider" : "closer"]}
                  aria-current={query.view === view ? "page" : undefined}
                  className={`flex h-[30px] items-center rounded-lg px-3 text-[13px] font-medium capitalize ${query.view === view ? "bg-surface text-ink shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "text-ink-muted hover:text-ink"}`}
                >
                  {view}
                </Link>
              ))}
            </div>
            <div className="flex gap-1">
              <TurnLink way="earlier" href={turned("earlier")} unit={query.view} className={ICON_BUTTON} />
              <TodayLink
                href={href({ start: isMonth ? firstOfMonth(today) : mondayOf(today) })}
                shown={query.start}
                now={isMonth ? firstOfMonth(today) : mondayOf(today)}
                className="h-9 hover:bg-ghost-hover"
              />
              <TurnLink way="later" href={turned("later")} unit={query.view} className={ICON_BUTTON} />
            </div>
          </div>
        </div>

        <Turning id={`${query.view}-${query.start}`} className="hidden xl:block print:block">
          {isMonth ? (
            <CalendarMonth
              first={query.start}
              today={today}
              byDay={byDay}
              weekHref={(day) => href({ view: "week", start: mondayOf(day) })}
              onPress={drag.start}
              add={(day) => addOn(day, "month")}
            />
          ) : (
            <CalendarWeek
              days={weekDays(query.start)}
              today={today}
              byDay={byDay}
              card={cardIn({ compact: true, named: "column" })}
              add={(day) => addOn(day, "week", "Add")}
            />
          )}
        </Turning>

        <section
          aria-label="Cards with no date"
          data-day={NO_DATE}
          className="cal-day hidden flex-col gap-[10px] rounded-2xl border border-dashed border-field-line p-[14px] xl:flex print:flex print:break-inside-avoid"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold">No date</h2>
            <span className="text-[13px] font-medium text-ink-faint tabular-nums">{undated.length}</span>
            <span className="text-[13px] text-ink-muted print:hidden">
              Drag a card onto a day to give it one, or drop one here to take its date off.
            </span>
          </div>
          {undated.length === 0 ? (
            <p className="text-[13px] text-ink-muted">Every open card has a day.</p>
          ) : (
            <div className="flex flex-wrap gap-[10px]">{undated.map(cardIn({ compact: true, className: "w-[260px]" }))}</div>
          )}
        </section>

        {/* -------- Phones and narrow windows: a week strip and one day -------- */}
        <div className="flex w-full max-w-[640px] flex-col gap-[14px] xl:hidden print:hidden">
          <h1 className="sr-only text-[28px] leading-[34px] font-semibold tracking-[-0.02em] md:not-sr-only">Calendar</h1>
          <div className="flex items-center gap-1">
            <span className="flex-1 text-[17px] font-semibold tracking-[-0.01em]">{monthLabel(phoneDay)}</span>
            <TurnLink way="earlier" href={turned("earlier", "week")} unit="week" className={PHONE_ARROW} />
            <TodayLink
              href={href({ view: "week", start: mondayOf(today) })}
              shown={focusMonday}
              now={mondayOf(today)}
              onClick={() => setPickedDay(today)}
              className="h-11"
            />
            <TurnLink way="later" href={turned("later", "week")} unit="week" className={PHONE_ARROW} />
          </div>

          <Turning id={focusMonday}>
            <CalendarStrip days={phoneDays} today={today} picked={phoneDay} byDay={byDay} onPick={setPickedDay} />
          </Turning>

          <div data-day={phoneDay} className="cal-day -m-2 flex flex-col gap-[14px] rounded-2xl p-2">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold">{longDay(phoneDay)}</h2>
              {phoneDay === today && (
                <span className="inline-flex h-[22px] items-center rounded-full bg-accent-soft px-2 text-[12px] font-semibold text-accent-hover">
                  Today
                </span>
              )}
            </div>
            {phoneCards.length === 0 && (
              <p className="rounded-xl bg-column p-[14px] text-[14px] text-ink-muted">
                Nothing due. A good day to pick something from No date.
              </p>
            )}
            <div className="flex flex-col gap-2">
              {phoneCards.map(cardIn({}))}
              {addOn(phoneDay, "phone", "Add for this day")}
            </div>
          </div>

          <section
            aria-label="Cards with no date"
            data-day={NO_DATE}
            className="cal-day -mx-2 flex flex-col gap-2 rounded-2xl border-t border-sidebar-line px-2 pt-[14px] pb-2"
          >
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold">No date</h2>
              <span className="text-[13px] font-medium text-ink-faint tabular-nums">{undated.length}</span>
            </div>
            {undated.length === 0 && <p className="text-[14px] text-ink-muted">Every open card has a day.</p>}
            {undated.map(cardIn({}))}
          </section>
        </div>

        {held && heldCard && (
          <CardHand ref={handRef} width={held.width}>
            <CalendarCard card={heldCard} today={today} timeZone={timeZone} compact named="column" />
            <span ref={noteRef} className="cal-note" />
          </CardHand>
        )}
      </div>
    </CardGlide>
  );
}

const ICON_BUTTON =
  "flex size-9 items-center justify-center rounded-[10px] border border-line bg-surface text-ink-soft hover:bg-ghost-hover [&>svg]:size-4";
const PHONE_ARROW = "flex size-11 items-center justify-center rounded-[10px] text-ink-soft hover:bg-ghost-hover [&>svg]:size-[18px]";

/** Days that slide away as others come in, when `id` changes by a turn of the calendar. */
function Turning({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <ViewTransition key={id} enter={TURNS} exit={TURNS} default="none">
      <div className={className}>{children}</div>
    </ViewTransition>
  );
}

/** An arrow to the week or month before or after. A card held over it turns the calendar too. */
function TurnLink({ way, href, unit, className }: { way: Turn; href: string; unit: "week" | "month"; className: string }) {
  const Arrow = way === "earlier" ? ChevronLeft : ChevronRight;
  return (
    <Link
      href={href}
      transitionTypes={[way]}
      data-turn={way}
      aria-label={`${way === "earlier" ? "Previous" : "Next"} ${unit}`}
      className={className}
    >
      <Arrow strokeWidth={2.2} aria-hidden="true" />
    </Link>
  );
}

/** Goes to the days that hold today, whichever way that is from the ones shown. */
function TodayLink({
  href,
  shown,
  now,
  onClick,
  className,
}: {
  href: string;
  shown: string;
  now: string;
  onClick?: () => void;
  className: string;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      transitionTypes={shown === now ? undefined : [shown < now ? "later" : "earlier"]}
      className={`flex items-center rounded-[10px] border border-line bg-surface px-[14px] text-[13px] font-medium ${className}`}
    >
      Today
    </Link>
  );
}

/** Which boards the calendar shows: all, or one. */
function BoardFilter({
  boards,
  value,
  onChange,
}: {
  boards: BoardSummary[];
  value: string | null;
  onChange: (board: string | null) => void;
}) {
  if (boards.length < 2) return null;
  return (
    <>
      <label className="sr-only" htmlFor="calendar-board">
        Boards to show
      </label>
      <select
        id="calendar-board"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        className="h-9 rounded-[10px] border border-line bg-surface px-[10px] text-[13px] font-medium text-ink-soft"
      >
        <option value="">All boards</option>
        {boards.map((board) => (
          <option key={board.code} value={board.code}>
            {board.icon ? `${board.icon} ` : ""}
            {board.name}
          </option>
        ))}
      </select>
    </>
  );
}
