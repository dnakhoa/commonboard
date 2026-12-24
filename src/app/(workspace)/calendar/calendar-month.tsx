import Link from "next/link";
import type { PointerEvent, ReactNode } from "react";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { dayNumber, firstOfMonth, isOverdue, longDay, monthGrid, WEEKDAY_HEADS } from "@/lib/calendar/calendar";
import type { WorkCard } from "@/server/work";
import { isNew } from "./calendar-card";

/** How many cards a day lists before "+2 more". */
const ROWS = 3;

/** A month of days, each listing its cards one line each. A line opens its week, or is dragged to another day. */
export function CalendarMonth({
  first,
  today,
  byDay,
  weekHref,
  onPress,
  add,
}: {
  /** The 1st of the month. */
  first: string;
  today: string;
  byDay: Map<string, WorkCard[]>;
  weekHref: (day: string) => string;
  onPress: (event: PointerEvent<HTMLElement>, cardId: string) => void;
  add: (day: string) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-[6px]">
      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-[6px]">
        {WEEKDAY_HEADS.map((head) => (
          <span key={head} className="px-2 text-[12px] font-medium text-ink-faint">
            {head}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-[6px]">
        {monthGrid(first).map((day) => {
          const cards = byDay.get(day) ?? [];
          const inMonth = firstOfMonth(day) === first;
          const isToday = day === today;
          const count = cards.length ? `, ${cards.length} ${cards.length === 1 ? "card" : "cards"}` : "";
          return (
            <div
              key={day}
              role="group"
              data-day={day}
              aria-label={`${longDay(day)}${isToday ? ", today" : ""}${count}`}
              className={`cal-day group/day relative flex min-h-[100px] min-w-0 flex-col gap-[2px] rounded-xl border border-sidebar-line p-[6px] ${inMonth ? "bg-surface" : "bg-soft"}`}
            >
              <span
                className={`flex h-[22px] min-w-[22px] items-center justify-center self-start rounded-full px-1 text-[12px] font-semibold tabular-nums ${isToday ? "bg-accent text-on-accent" : inMonth ? "text-ink" : "text-ink-faint"}`}
              >
                {dayNumber(day)}
              </span>
              {cards.slice(0, ROWS).map((card) => {
                const isDone = card.column.type === "done";
                const isLate = isOverdue(card, today);
                return (
                  <Link
                    key={card.id}
                    href={weekHref(day)}
                    transitionTypes={["closer"]}
                    draggable={false}
                    data-card-id={card.id}
                    onPointerDown={isNew(card) ? undefined : (event) => onPress(event, card.id)}
                    aria-label={`${card.title}, ${card.board.name} · ${card.column.name}${isLate ? ", overdue" : ""}. Open its week`}
                    className={`cal-card flex h-[22px] items-center print:h-auto gap-[6px] rounded-md px-1 hover:bg-soft ${isNew(card) ? "opacity-60" : ""}`}
                  >
                    <span
                      aria-hidden="true"
                      className="size-[7px] flex-none rounded-full"
                      style={{ background: COLUMN_TYPES[card.column.type].accent }}
                    />
                    <span
                      className={`min-w-0 flex-1 truncate text-[12px] font-medium print:whitespace-normal ${isDone ? "text-ink-muted line-through" : isLate ? "text-danger" : "text-ink"}`}
                    >
                      {card.title}
                    </span>
                  </Link>
                );
              })}
              {cards.length > ROWS && (
                <Link
                  href={weekHref(day)}
                  transitionTypes={["closer"]}
                  className="flex h-5 items-center rounded-md px-1 text-[12px] font-medium text-accent hover:bg-soft"
                >
                  +{cards.length - ROWS} more
                </Link>
              )}
              {add(day)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
