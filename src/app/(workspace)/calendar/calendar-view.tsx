"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type DragEvent, startTransition, useOptimistic, useState } from "react";
import { toast } from "sonner";
import { CardTile, type DueChoice } from "@/components/card-tile";
import { BoardMark } from "@/components/board-mark";
import { answered } from "@/lib/answered";
import { cardPath } from "@/lib/boards/board-link";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import {
  addDays,
  addMonths,
  type CalendarQuery,
  calendarHref,
  cardsByDay,
  dayNumber,
  dueChoices,
  dueText,
  firstOfMonth,
  isOverdue,
  longDay,
  mondayOf,
  monthGrid,
  monthLabel,
  shortDay,
  undatedCards,
  WEEKDAY_HEADS,
  weekDays,
  weekdayOf,
  weekLabel,
} from "@/lib/calendar/calendar";
import { type CardFace, cardFace } from "@/lib/cards/card-face";
import type { BoardSummary } from "@/server/boards";
import type { AddTarget, WorkCard } from "@/server/work";
import { addDueCardAction, setDueAction } from "./actions";

/** How long the toast after a change of day stays up, as on the board. */
const TOAST_MS = 10_000;
/** How many cards a month day lists before "+2 more". */
const MONTH_ROWS = 3;
/** The drop target for "no date". */
const NO_DATE = "none";
/** One toast for changes of day: the next change replaces it, and with it the last Undo. */
const TOAST_ID = "calendar-due";

const ICON_BUTTON =
  "flex size-9 items-center justify-center rounded-[10px] border border-line bg-surface text-ink-soft hover:bg-ghost-hover";

type Change =
  | { kind: "due"; cardId: string; due: string | null }
  | { kind: "add"; card: WorkCard };

/**
 * The calendar. On a wide screen: a week of days side by side holding the cards due on each,
 * or a month of days listing them one line each, and a No date tray below. A card is dragged with
 * the mouse to another day (or onto No date to take its day off); its ⋯ menu does the same
 * without a drag. Each change shows at once, and lands with a toast that offers Undo. Add on a
 * day makes a card already due that day, and pressing a card opens it on its board. On a phone: a strip of the week's days, the picked
 * day's cards, then No date; the ⋯ menu moves cards, since a drag would fight the scroll.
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
  const [shown, change] = useOptimistic(cards, (current: WorkCard[], next: Change) =>
    next.kind === "add"
      ? [...current, next.card]
      : current.map((card) => (card.id === next.cardId ? { ...card, dueOn: next.due } : card)),
  );
  const [changing, setChanging] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [addReason, setAddReason] = useState<string | null>(null);

  const byDay = cardsByDay(shown);
  const undated = undatedCards(shown);
  const target = targets[0] ?? null;
  const href = (next: Partial<CalendarQuery>) => calendarHref({ ...query, ...next }, today);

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

  function startAdding(day: string) {
    setAdding(day);
    setDraft("");
    setAddReason(null);
  }

  function addCard(day: string) {
    const title = draft.trim();
    if (!title || !target) return;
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
      board: target.board,
      column: { id: target.columnId, name: target.columnName, type: "todo" },
    };
    setDraft("");
    setAddReason(null);
    startTransition(async () => {
      change({ kind: "add", card });
      const { reason } = await answered(addDueCardAction(target.columnId, title, day));
      startTransition(() => {
        if (reason) {
          setAddReason(reason);
          setDraft(title);
        } else {
          toast(`Added to ${target.board.name} · ${target.columnName}, due ${shortDay(day)}`);
        }
      });
    });
  }

  function dueMenu(card: WorkCard): { choices: DueChoice[]; onPick: (day: string | null) => void } | undefined {
    if (card.id.startsWith("new-")) return undefined;
    return {
      choices: dueChoices(today)
        .filter((choice) => choice.day !== card.dueOn)
        .map((choice) => ({ ...choice, hint: choice.day ? shortDay(choice.day) : "" })),
      onPick: (day) => setDue(card, day),
    };
  }

  function face(card: WorkCard): CardFace {
    const plain = cardFace(card, card.column, timeZone);
    if (plain.meta?.kind !== "due") return plain;
    // On the calendar the day is the column, so an open card's meta line only says it's late.
    return {
      ...plain,
      meta: isOverdue(card, today) ? { kind: "overdue", label: `Was due ${shortDay(card.dueOn!)}` } : null,
    };
  }

  /** The card, open on its board; nowhere yet for one still being added. */
  const hrefOf = (card: WorkCard) => (card.id.startsWith("new-") ? undefined : cardPath(card.board, card.id));

  /** Where a card sits, for lists that mix boards: "PhD Year 1 · To do", or the board when done. */
  function whereLong(card: WorkCard) {
    const done = card.column.type === "done";
    return {
      icon: card.board.icon,
      label: done ? card.board.name : `${card.board.name} · ${card.column.name}`,
      colour: card.board.colour,
    };
  }

  // Dragging (a mouse only: touch screens move cards from the ⋯ menu).
  function dragProps(card: WorkCard) {
    if (card.id.startsWith("new-")) return {};
    return {
      draggable: true,
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.setData("text/plain", card.title);
        event.dataTransfer.effectAllowed = "move";
        setDragId(card.id);
      },
      onDragEnd: () => {
        setDragId(null);
        setOver(null);
      },
    };
  }

  function dropProps(key: string, due: string | null) {
    return {
      onDragOver: (event: DragEvent) => {
        if (!dragId) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (over !== key) setOver(key);
      },
      onDragLeave: (event: DragEvent) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        if (over === key) setOver(null);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        const card = shown.find((each) => each.id === dragId);
        setDragId(null);
        setOver(null);
        if (card) setDue(card, due);
      },
    };
  }

  const lit = (key: string) => dragId !== null && over === key;

  const addForm = (day: string, big = false) => (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        addCard(day);
      }}
      className="flex flex-col gap-[6px] rounded-xl border border-accent bg-surface p-2 shadow-[0_0_0_3px_var(--color-accent-glow)]"
    >
      <label className="sr-only" htmlFor={`add-${day}`}>
        New card due {longDay(day)}
      </label>
      <input
        id={`add-${day}`}
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setAdding(null);
        }}
        enterKeyHint="done"
        maxLength={200}
        placeholder="What's due?"
        className={`border-0 bg-transparent p-[2px] outline-none focus-visible:shadow-none ${big ? "text-[16px] leading-[22px]" : "text-[13px] leading-[18px]"}`}
      />
      {addReason ? (
        <span role="alert" className="text-[12px] leading-4 font-medium text-danger">
          {addReason}
        </span>
      ) : (
        target && (
          <span className="flex items-center gap-1 text-[11px] leading-4 text-ink-muted">
            <span className="flex-none">Goes into</span>
            {target.board.icon && <BoardMark icon={target.board.icon} />}
            <span className="min-w-0 truncate">
              {target.board.name} · {target.columnName}
            </span>
          </span>
        )
      )}
    </form>
  );

  const addButton = (day: string, label: string, big = false) =>
    target && (
      <button
        type="button"
        onClick={() => startAdding(day)}
        aria-label={big ? undefined : `Add a card due ${longDay(day)}`}
        className={`flex items-center gap-[6px] rounded-lg px-2 text-left font-normal text-ink-muted hover:bg-ghost-hover hover:text-ink ${big ? "h-11 text-[14px]" : "h-8 text-[13px]"}`}
      >
        <Plus size={big ? 16 : 14} aria-hidden="true" />
        {label}
      </button>
    );

  // The week in focus: the one asked for, or in a month view the week holding today (or the
  // month's 1st). The phone shows it; Week opens it from a month.
  const focusMonday =
    query.view === "week"
      ? query.start
      : mondayOf(firstOfMonth(today) === query.start ? today : query.start);
  const phoneDays = weekDays(focusMonday);
  const [pickedDay, setPickedDay] = useState(phoneDays.includes(today) ? today : focusMonday);
  const phoneDay = phoneDays.includes(pickedDay) ? pickedDay : phoneDays.includes(today) ? today : focusMonday;
  const phoneCards = byDay.get(phoneDay) ?? [];

  const days = query.view === "week" ? weekDays(query.start) : [];
  const grid = query.view === "month" ? monthGrid(query.start) : [];
  const step = query.view === "month" ? addMonths(query.start, 1) : addDays(query.start, 7);
  const back = query.view === "month" ? addMonths(query.start, -1) : addDays(query.start, -7);

  return (
    <div className="flex w-full flex-col gap-5 px-4 pt-4 pb-10 md:px-8 md:pt-7">
      {/* -------- Wide screens: header, week or month, No date -------- */}
      <div className="hidden flex-wrap items-end gap-4 xl:flex">
        <div className="flex min-w-[260px] flex-1 flex-col gap-[2px]">
          <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em]">Calendar</h1>
          <span className="text-[15px] text-ink-muted">
            {query.view === "month" ? monthLabel(query.start) : weekLabel(query.start)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-[10px]">
          <BoardFilter
            boards={boards}
            value={query.board}
            onChange={(board) => router.push(href({ board }))}
          />
          <div role="group" aria-label="View" className="flex gap-[2px] rounded-[10px] bg-column p-[3px]">
            {(["week", "month"] as const).map((view) => (
              <Link
                key={view}
                href={href({ view, start: view === "month" ? firstOfMonth(query.start) : focusMonday })}
                aria-current={query.view === view ? "page" : undefined}
                className={`flex h-[30px] items-center rounded-lg px-3 text-[13px] font-medium capitalize ${query.view === view ? "bg-surface text-ink shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "text-ink-muted hover:text-ink"}`}
              >
                {view}
              </Link>
            ))}
          </div>
          <div className="flex gap-1">
            <Link href={href({ start: back })} aria-label={query.view === "month" ? "Previous month" : "Previous week"} className={ICON_BUTTON}>
              <ChevronLeft size={16} strokeWidth={2.2} aria-hidden="true" />
            </Link>
            <Link
              href={href({ start: query.view === "month" ? firstOfMonth(today) : mondayOf(today) })}
              className="flex h-9 items-center rounded-[10px] border border-line bg-surface px-[14px] text-[13px] font-medium hover:bg-ghost-hover"
            >
              Today
            </Link>
            <Link href={href({ start: step })} aria-label={query.view === "month" ? "Next month" : "Next week"} className={ICON_BUTTON}>
              <ChevronRight size={16} strokeWidth={2.2} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {query.view === "week" && (
        <div className="hidden grid-cols-[repeat(7,minmax(0,1fr))] gap-[10px] xl:grid">
          {days.map((day) => {
            const isToday = day === today;
            return (
              <section key={day} aria-label={`${longDay(day)}${isToday ? ", today" : ""}`} className="flex min-w-0 flex-col gap-2">
                <div className="flex h-8 items-center gap-2 px-1">
                  <span className={`text-[13px] font-medium ${isToday ? "text-accent" : "text-ink-muted"}`}>
                    {isToday ? "Today" : weekdayOf(day)}
                  </span>
                  <span
                    className={`flex h-[26px] min-w-[26px] items-center justify-center rounded-full px-1 text-[14px] font-semibold tabular-nums ${isToday ? "bg-accent text-on-accent" : "text-ink"}`}
                  >
                    {dayNumber(day)}
                  </span>
                </div>
                <div
                  {...dropProps(day, day)}
                  className={`flex min-h-[360px] flex-1 flex-col gap-[6px] rounded-[14px] p-[6px] ${lit(day) ? "bg-accent-soft shadow-[inset_0_0_0_2px_var(--color-accent)]" : isToday ? "bg-column-today" : "bg-column"}`}
                >
                  {(byDay.get(day) ?? []).map((card) => (
                    <div key={card.id} {...dragProps(card)} className={`cursor-grab ${dragId === card.id ? "opacity-45" : ""}`}>
                      <CardTile
                        compact
                        title={card.title}
                        face={face(card)}
                        href={hrefOf(card)}
                        pending={card.id.startsWith("new-")}
                        moving={changing.includes(card.id)}
                        where={card.column.type === "done" ? undefined : { icon: card.board.icon, label: card.column.name, colour: card.board.colour }}
                        dueTo={dueMenu(card)}
                      />
                    </div>
                  ))}
                  {adding === day && addForm(day)}
                  {addButton(day, "Add")}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {query.view === "month" && (
        <div className="hidden flex-col gap-[6px] xl:flex">
          <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-[6px]">
            {WEEKDAY_HEADS.map((head) => (
              <span key={head} className="px-2 text-[12px] font-medium text-ink-faint">
                {head}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-[6px]">
            {grid.map((day) => {
              const list = byDay.get(day) ?? [];
              const inMonth = firstOfMonth(day) === query.start;
              const isToday = day === today;
              const week = href({ view: "week", start: mondayOf(day) });
              return (
                <div
                  key={day}
                  role="group"
                  aria-label={`${longDay(day)}${isToday ? ", today" : ""}${list.length ? `, ${list.length} ${list.length === 1 ? "card" : "cards"}` : ""}`}
                  {...dropProps(day, day)}
                  className={`flex min-h-[100px] min-w-0 flex-col gap-[2px] rounded-xl border border-sidebar-line p-[6px] ${lit(day) ? "bg-accent-soft shadow-[inset_0_0_0_2px_var(--color-accent)]" : inMonth ? "bg-surface" : "bg-soft"}`}
                >
                  <span
                    className={`flex h-[22px] min-w-[22px] items-center justify-center self-start rounded-full px-1 text-[12px] font-semibold tabular-nums ${isToday ? "bg-accent text-on-accent" : inMonth ? "text-ink" : "text-ink-faint"}`}
                  >
                    {dayNumber(day)}
                  </span>
                  {list.slice(0, MONTH_ROWS).map((card) => {
                    const done = card.column.type === "done";
                    const late = isOverdue(card, today);
                    return (
                      <Link
                        key={card.id}
                        href={week}
                        {...dragProps(card)}
                        aria-label={`${card.title}, ${card.board.name} · ${card.column.name}${late ? ", overdue" : ""}. Open its week`}
                        className={`flex h-[22px] items-center gap-[6px] rounded-md px-1 hover:bg-soft ${dragId === card.id ? "opacity-45" : ""}`}
                      >
                        <span
                          aria-hidden="true"
                          className="size-[7px] flex-none rounded-full"
                          style={{ background: COLUMN_TYPES[card.column.type].accent }}
                        />
                        <span
                          className={`min-w-0 flex-1 truncate text-[12px] font-medium ${done ? "text-ink-muted line-through" : late ? "text-danger" : "text-ink"}`}
                        >
                          {card.title}
                        </span>
                      </Link>
                    );
                  })}
                  {list.length > MONTH_ROWS && (
                    <Link href={week} className="flex h-5 items-center rounded-md px-1 text-[12px] font-medium text-accent hover:bg-soft">
                      +{list.length - MONTH_ROWS} more
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <section
        aria-label="Cards with no date"
        {...dropProps(NO_DATE, null)}
        className={`hidden flex-col gap-[10px] rounded-2xl border border-dashed p-[14px] xl:flex ${lit(NO_DATE) ? "border-accent bg-accent-soft" : "border-field-line"}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-semibold">No date</h2>
          <span className="text-[13px] font-medium text-ink-faint tabular-nums">{undated.length}</span>
          <span className="text-[13px] text-ink-muted">
            Drag a card onto a day to give it one, or drop one here to take its date off.
          </span>
        </div>
        {undated.length === 0 ? (
          <p className="text-[13px] text-ink-muted">Every open card has a day.</p>
        ) : (
          <div className="flex flex-wrap gap-[10px]">
            {undated.map((card) => (
              <div key={card.id} {...dragProps(card)} className={`w-[260px] cursor-grab ${dragId === card.id ? "opacity-45" : ""}`}>
                <CardTile
                  compact
                  title={card.title}
                  face={face(card)}
                  href={hrefOf(card)}
                  moving={changing.includes(card.id)}
                  where={whereLong(card)}
                  dueTo={dueMenu(card)}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* -------- Phones and narrow windows: a week strip and one day -------- */}
      <div className="flex w-full max-w-[640px] flex-col gap-[14px] xl:hidden">
        <h1 className="sr-only text-[28px] leading-[34px] font-semibold tracking-[-0.02em] md:not-sr-only">Calendar</h1>
        <div className="flex items-center gap-1">
          <span className="flex-1 text-[17px] font-semibold tracking-[-0.01em]">{monthLabel(phoneDay)}</span>
          <Link href={href({ view: "week", start: addDays(focusMonday, -7) })} aria-label="Previous week" className="flex size-11 items-center justify-center rounded-[10px] text-ink-soft hover:bg-ghost-hover">
            <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
          </Link>
          <Link
            href={href({ view: "week", start: mondayOf(today) })}
            onClick={() => setPickedDay(today)}
            className="flex h-11 items-center rounded-[10px] border border-line bg-surface px-[14px] text-[13px] font-medium"
          >
            Today
          </Link>
          <Link href={href({ view: "week", start: addDays(focusMonday, 7) })} aria-label="Next week" className="flex size-11 items-center justify-center rounded-[10px] text-ink-soft hover:bg-ghost-hover">
            <ChevronRight size={18} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>

        <div role="group" aria-label="Days this week" className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1">
          {phoneDays.map((day) => {
            const picked = day === phoneDay;
            const isToday = day === today;
            const count = byDay.get(day)?.length ?? 0;
            return (
              <button
                key={day}
                type="button"
                onClick={() => {
                  setPickedDay(day);
                  setAdding(null);
                }}
                aria-pressed={picked}
                aria-label={`${longDay(day)}${isToday ? ", today" : ""}, ${count === 0 ? "nothing due" : `${count} ${count === 1 ? "card" : "cards"}`}`}
                className={`flex h-16 flex-col items-center justify-center gap-[2px] rounded-[14px] ${picked ? "bg-ink text-canvas" : isToday ? "bg-accent-soft text-accent-hover" : "text-ink"}`}
              >
                <span className="text-[11px] font-medium opacity-80">{weekdayOf(day)}</span>
                <span className="text-[17px] font-semibold tabular-nums">{dayNumber(day)}</span>
                <span
                  aria-hidden="true"
                  className={`size-[5px] rounded-full ${count === 0 ? "bg-transparent" : picked ? "bg-surface" : "bg-accent"}`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold">{longDay(phoneDay)}</h2>
          {phoneDay === today && (
            <span className="inline-flex h-[22px] items-center rounded-full bg-accent-soft px-2 text-[12px] font-semibold text-accent-hover">
              Today
            </span>
          )}
        </div>
        {phoneCards.length === 0 && adding !== phoneDay && (
          <p className="rounded-xl bg-column p-[14px] text-[14px] text-ink-muted">
            Nothing due. A good day to pick something from No date.
          </p>
        )}
        <div className="flex flex-col gap-2">
          {phoneCards.map((card) => (
            <CardTile
              key={card.id}
              title={card.title}
              face={face(card)}
              href={hrefOf(card)}
              pending={card.id.startsWith("new-")}
              moving={changing.includes(card.id)}
              where={whereLong(card)}
              dueTo={dueMenu(card)}
            />
          ))}
          {adding === phoneDay && addForm(phoneDay, true)}
          {addButton(phoneDay, "Add for this day", true)}
        </div>

        <section aria-label="Cards with no date" className="flex flex-col gap-2 border-t border-sidebar-line pt-[14px]">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold">No date</h2>
            <span className="text-[13px] font-medium text-ink-faint tabular-nums">{undated.length}</span>
          </div>
          {undated.length === 0 && <p className="text-[14px] text-ink-muted">Every open card has a day.</p>}
          {undated.map((card) => (
            <CardTile
              key={card.id}
              title={card.title}
              face={face(card)}
              href={hrefOf(card)}
              moving={changing.includes(card.id)}
              where={whereLong(card)}
              dueTo={dueMenu(card)}
            />
          ))}
        </section>
      </div>
    </div>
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
