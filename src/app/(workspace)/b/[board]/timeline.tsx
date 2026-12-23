"use client";

import "./timeline.css";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useId, useRef, useState } from "react";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { addDays, mondayOf, shortDay } from "@/lib/calendar/calendar";
import { type CardDays, TIMELINE_DAYS, timelineDays, timelineMark } from "@/lib/timeline/timeline";
import type { Column } from "@/server/boards";
import type { Card } from "@/server/cards";
import { followPointer } from "@/components/drag/follow-pointer";
import { across, TimelineCard } from "./timeline-mark";

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const GRID = { gridTemplateColumns: `repeat(${TIMELINE_DAYS}, minmax(0, 1fr))` };
/** The two parts of a row: the card's name, which stays put when a phone scrolls, and the days. */
const ROW = "grid grid-cols-[160px_1fr] lg:grid-cols-[300px_1fr]";
const NAME_CELL = "sticky left-0 z-[7] flex min-w-0 items-center border-r border-line px-4";

/**
 * Four weeks of the board: each card with a start and due day a bar between them, a card with only
 * a due day a diamond on it, grouped by column. A card is moved, or stretched from an end, right
 * here (timeline-mark.tsx); one with no days waits underneath, and is dragged up to the day it is
 * due. The window starts on a Monday and moves a week at a time.
 */
export function Timeline({
  columns,
  cards,
  busy,
  today,
  from,
  canEdit,
  onFrom,
  onOpen,
  onDays,
}: {
  columns: Column[];
  cards: Card[];
  /** The cards with a change on its way to the server. */
  busy: string[];
  today: string;
  /** The window's first day; this week's Monday when null. */
  from: string | null;
  canEdit: boolean;
  onFrom: (day: string | null) => void;
  onOpen: (cardId: string) => void;
  onDays: (card: Card, days: CardDays) => void;
}) {
  const [over, setOver] = useState<CardDays | null>(null);
  const hintId = useId();
  const table = useRef<HTMLDivElement>(null);
  const start = from ?? mondayOf(today);
  const days = timelineDays(start);
  const last = days.at(-1)!;
  const todayAt = days.indexOf(today);
  const undated = cards.filter((card) => !card.startOn && !card.dueOn);
  const groups = columns
    .map((column) => ({ column, rows: cards.filter((card) => card.columnId === column.id && (card.startOn || card.dueOn)) }))
    .filter((group) => group.rows.length > 0);
  const band = over && timelineMark(over, start);

  /** The day at a place on the page, when it is over the days. */
  function dayAt(x: number, y: number): string | null {
    const box = table.current?.getBoundingClientRect();
    if (!box || x < box.left || x >= box.right || y < box.top || y > box.bottom) return null;
    return days[Math.floor(((x - box.left) / box.width) * TIMELINE_DAYS)] ?? null;
  }

  return (
    <div className="flex flex-col gap-3 px-4 pt-4 pb-6 md:px-8 md:pt-5 print:px-0">
      <div className="flex items-center gap-[10px]">
        <span className="flex-1 text-[15px] font-medium text-ink-muted">
          {shortDay(start).slice(4)} – {shortDay(last).slice(4)} {last.slice(0, 4)}
        </span>
        <button type="button" aria-label="Earlier" onClick={() => onFrom(addDays(start, -7))} className={NAV_BUTTON}>
          <ChevronLeft size={16} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => onFrom(null)} className={`${NAV_BUTTON} w-auto px-3 md:w-auto`}>
          Today
        </button>
        <button type="button" aria-label="Later" onClick={() => onFrom(addDays(start, 7))} className={NAV_BUTTON}>
          <ChevronRight size={16} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>

      <div data-print="keep" className="overflow-x-auto rounded-[14px] border border-line bg-surface print:overflow-visible">
        <div className="relative min-w-[720px] lg:min-w-[1000px] print:min-w-0" role="table" aria-label="Timeline">
          <div role="row" className={`${ROW} border-b border-line`}>
            <div role="columnheader" className={`${NAME_CELL} h-12 bg-surface text-[12px] font-semibold text-ink-muted`}>
              Card
            </div>
            <div className="grid" style={GRID}>
              {days.map((day, i) => (
                <div
                  key={day}
                  role="columnheader"
                  aria-label={`${shortDay(day)}${i === todayAt ? ", today" : ""}`}
                  className={`flex h-12 flex-col items-center justify-center gap-px text-[11px] font-medium text-ink-muted ${isWeekend(day) ? "bg-soft" : ""}`}
                >
                  <span aria-hidden="true">{WEEKDAY_LETTERS[weekday(day)]}</span>
                  <b
                    aria-hidden="true"
                    className={`flex size-[22px] items-center justify-center text-[13px] tabular-nums ${i === todayAt ? "rounded-full bg-accent text-on-accent" : "text-ink-soft"}`}
                  >
                    {Number(day.slice(8))}
                  </b>
                </div>
              ))}
            </div>
          </div>

          {/* Behind the rows: the weekends, the days under what is held, and today. */}
          <div ref={table} aria-hidden="true" className="tl-days pointer-events-none absolute top-[49px] right-0 bottom-0">
            {days.map(
              (day, i) => isWeekend(day) && <span key={day} className="absolute inset-y-0 bg-soft" style={across(i, i + 1)} />,
            )}
            {band && band.kind !== "outside" && (
              <span className="tl-band" style={band.kind === "bar" ? across(band.from, band.to) : across(band.at, band.at + 1)} />
            )}
            {todayAt >= 0 && (
              <span className="absolute inset-y-0 w-[2px] bg-accent" style={{ left: `calc(${(100 * (todayAt + 0.5)) / TIMELINE_DAYS}% - 1px)` }} />
            )}
          </div>

          {groups.map(({ column, rows }) => (
            <div key={column.id} role="rowgroup" aria-label={column.name}>
              <div className="relative flex h-9 items-center border-b border-line-soft bg-soft text-[12px] font-semibold text-ink-soft">
                <span className="sticky left-0 flex items-center gap-2 px-4">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: COLUMN_TYPES[column.type].accent }} />
                  {column.name}
                </span>
              </div>
              {rows.map((card) => (
                <div key={card.id} role="row" className={`${ROW} group/row relative h-11 border-b border-line-soft last:border-b-0`}>
                  <div role="cell" className={`${NAME_CELL} bg-surface transition-colors group-hover/row:bg-soft`}>
                    <button
                      type="button"
                      onClick={() => onOpen(card.id)}
                      className={`min-h-9 truncate text-left text-[13px] font-medium hover:underline print:leading-4 print:whitespace-normal ${column.type === "done" ? "text-ink-muted" : "text-ink"}`}
                    >
                      {card.title}
                    </button>
                  </div>
                  <div role="cell" data-days className="relative">
                    <TimelineCard
                      card={card}
                      type={column.type}
                      start={start}
                      canEdit={canEdit}
                      isBusy={busy.includes(card.id)}
                      hintId={hintId}
                      onOpen={() => onOpen(card.id)}
                      onHold={setOver}
                      onDays={(next) => onDays(card, next)}
                    />
                  </div>
                </div>
              ))}
            </div>
          ))}

          {groups.length === 0 && (
            <div className="relative flex flex-col items-center gap-2 px-4 py-9 text-center">
              <PixelIcon name="bridge" scale={2} />
              <p className="m-0 text-[13px] leading-[18px] text-ink-muted">
                {undated.length > 0 && canEdit ? "No card has a day yet. Drag one up here from below." : "Cards show here once they have a day."}
              </p>
            </div>
          )}
        </div>
      </div>

      {undated.length > 0 && (
        <section data-print="keep" aria-labelledby={`${hintId}-undated`} className="flex flex-col gap-[10px] rounded-2xl border border-dashed border-field-line p-[14px]">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h2 id={`${hintId}-undated`} className="text-[15px] font-semibold">
              No dates
            </h2>
            {canEdit && (
              <span className="text-[13px] text-ink-muted print:hidden">
                <span className="pointer-coarse:hidden">Drag a card up to the day it is due.</span>
                <span className="hidden pointer-coarse:inline">Open a card to give it a day.</span>
              </span>
            )}
          </div>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {undated.map((card) => (
              <li key={card.id} className="max-w-full">
                <UndatedCard
                  card={card}
                  canEdit={canEdit}
                  dayAt={dayAt}
                  onOpen={() => onOpen(card.id)}
                  onHold={setOver}
                  onDue={(dueOn) => onDays(card, { startOn: null, dueOn })}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <span id={hintId} hidden>
        Arrow keys move it a day. Shift and an arrow move its due day, Alt and an arrow its start.
      </span>
    </div>
  );
}

const CHIP = "flex max-w-full items-center rounded-[10px] bg-surface px-3 text-[13px] font-medium text-ink shadow-[inset_0_0_0_1px_var(--color-line)]";

/** A card with no days. The mouse carries it up to the day it is due; pressing it opens it. */
function UndatedCard({
  card,
  canEdit,
  dayAt,
  onOpen,
  onHold,
  onDue,
}: {
  card: Card;
  canEdit: boolean;
  dayAt: (x: number, y: number) => string | null;
  onOpen: () => void;
  onHold: (days: CardDays | null) => void;
  onDue: (day: string) => void;
}) {
  const [held, setHeld] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const ghost = useRef<HTMLSpanElement>(null);

  function grab(event: ReactPointerEvent) {
    if (!canEdit || event.pointerType === "touch") return;
    let now: string | null = null;
    const over = (next: string | null) => {
      if (next === now) return;
      now = next;
      setDay(next);
      onHold(next ? { startOn: null, dueOn: next } : null);
    };
    const letGo = () => {
      setHeld(false);
      setDay(null);
      onHold(null);
    };
    followPointer(event, {
      onMove: ({ clientX, clientY }) => {
        setHeld(true);
        // Written straight to the page, so it keeps up with the pointer.
        ghost.current?.style.setProperty("transform", `translate(${clientX + 12}px, ${clientY + 10}px)`);
        over(dayAt(clientX, clientY));
      },
      onDrop: () => {
        const due = now;
        letGo();
        if (due) onDue(due);
      },
      onCancel: letGo,
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        onPointerDown={grab}
        className={`${CHIP} h-11 select-none transition-[box-shadow,opacity] hover:shadow-[inset_0_0_0_1px_var(--color-field-line),0_2px_8px_rgba(16,24,40,0.08)] md:pointer-fine:h-9 ${canEdit ? "md:pointer-fine:cursor-grab" : ""} ${held ? "opacity-45" : ""}`}
      >
        <span className="truncate">{card.title}</span>
      </button>
      {/* Always there and only hidden, so the first move has it to place. */}
      <span ref={ghost} aria-hidden="true" className={`tl-ghost ${CHIP} h-9 gap-2 shadow-[0_10px_26px_rgba(16,24,40,0.22)] ${held ? "" : "invisible"}`}>
        <span className="max-w-[220px] truncate">{card.title}</span>
        {day && <span className="flex-none text-accent">{shortDay(day)}</span>}
      </span>
    </>
  );
}

function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

function isWeekend(day: string): boolean {
  return weekday(day) === 0 || weekday(day) === 6;
}

const NAV_BUTTON =
  "flex h-11 w-11 items-center justify-center rounded-[10px] border border-line bg-surface text-[13px] font-medium text-ink hover:bg-soft md:h-9 md:w-9";
