import type { ReactNode } from "react";
import { dayNumber, longDay, weekdayOf } from "@/lib/calendar/calendar";
import type { WorkCard } from "@/server/work";

/** A week side by side: each day holds its cards, and takes one dropped on it. */
export function CalendarWeek({
  days,
  today,
  byDay,
  card,
  add,
}: {
  days: string[];
  today: string;
  byDay: Map<string, WorkCard[]>;
  card: (card: WorkCard) => ReactNode;
  add: (day: string) => ReactNode;
}) {
  return (
    <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-[10px]">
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
              data-day={day}
              className={`cal-day flex min-h-[360px] flex-1 flex-col gap-[6px] rounded-[14px] p-[6px] ${isToday ? "bg-column-today" : "bg-column"}`}
            >
              {byDay.get(day)?.map(card)}
              {add(day)}
            </div>
          </section>
        );
      })}
    </div>
  );
}
