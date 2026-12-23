import { dayNumber, longDay, weekdayOf } from "@/lib/calendar/calendar";
import type { WorkCard } from "@/server/work";

/** A phone's week: seven days to pick from, a dot under those with cards. A held card can be dropped on one. */
export function CalendarStrip({
  days,
  today,
  picked,
  byDay,
  onPick,
}: {
  days: string[];
  today: string;
  picked: string;
  byDay: Map<string, WorkCard[]>;
  onPick: (day: string) => void;
}) {
  return (
    <div role="group" aria-label="Days this week" className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1">
      {days.map((day) => {
        const isPicked = day === picked;
        const isToday = day === today;
        const count = byDay.get(day)?.length ?? 0;
        return (
          <button
            key={day}
            type="button"
            data-day={day}
            onClick={() => onPick(day)}
            aria-pressed={isPicked}
            aria-label={`${longDay(day)}${isToday ? ", today" : ""}, ${count === 0 ? "nothing due" : `${count} ${count === 1 ? "card" : "cards"}`}`}
            className={`cal-day flex h-16 flex-col items-center justify-center gap-[2px] rounded-[14px] transition-colors duration-150 motion-reduce:transition-none ${isPicked ? "bg-ink text-canvas" : isToday ? "bg-accent-soft text-accent-hover" : "text-ink"}`}
          >
            <span className="text-[11px] font-medium opacity-80">{weekdayOf(day)}</span>
            <span className="text-[17px] font-semibold tabular-nums">{dayNumber(day)}</span>
            <span
              aria-hidden="true"
              className={`size-[5px] rounded-full ${count === 0 ? "bg-transparent" : isPicked ? "bg-surface" : "bg-accent"}`}
            />
          </button>
        );
      })}
    </div>
  );
}
