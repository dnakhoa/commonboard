"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, mondayOf, shortDay } from "@/lib/calendar/calendar";
import { COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import { TIMELINE_DAYS, timelineDays, timelineMark } from "@/lib/timeline/timeline";
import type { Column } from "@/server/boards";
import type { Card } from "@/server/cards";

const BAR: Record<ColumnType, { bg: string; ink: string; edge: string }> = {
  todo: { bg: "var(--color-bar-todo)", ink: "var(--color-ink-soft)", edge: "var(--color-line)" },
  doing: { bg: "var(--color-bar-doing)", ink: "var(--color-accent-ink)", edge: "transparent" },
  waiting: { bg: "var(--color-bar-waiting)", ink: "var(--color-ink)", edge: "transparent" },
  done: { bg: "var(--color-bar-done)", ink: "var(--color-done)", edge: "transparent" },
  set_aside: { bg: "var(--color-bar-todo)", ink: "var(--color-ink-muted)", edge: "var(--color-line)" },
};

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * Four weeks of the board: each card with a start and due day a bar between them, a card with only
 * a due day a diamond on it, grouped by column. Cards with no days are listed underneath. The
 * window starts on a Monday and moves a week at a time.
 */
export function Timeline({
  columns,
  cards,
  today,
  from,
  onFrom,
  onOpen,
}: {
  columns: Column[];
  cards: Card[];
  today: string;
  /** The window's first day; this week's Monday when null. */
  from: string | null;
  onFrom: (day: string | null) => void;
  onOpen: (cardId: string) => void;
}) {
  const start = from ?? mondayOf(today);
  const days = timelineDays(start);
  const last = days.at(-1)!;
  const todayAt = days.indexOf(today);
  const undated = cards.filter((card) => !card.startOn && !card.dueOn);
  const grid = { gridTemplateColumns: `repeat(${TIMELINE_DAYS}, minmax(0, 1fr))` };
  const groups = columns
    .map((column) => ({ column, rows: cards.filter((card) => card.columnId === column.id && (card.startOn || card.dueOn)) }))
    .filter((group) => group.rows.length > 0);

  return (
    <div className="flex flex-col gap-3 px-4 pt-4 pb-6 md:px-8 md:pt-5">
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

      <div className="overflow-x-auto rounded-[14px] border border-line bg-surface">
        <div className="min-w-[720px] lg:min-w-[1000px]" role="table" aria-label="Timeline">
          <div role="row" className="grid grid-cols-[160px_1fr] border-b border-line lg:grid-cols-[300px_1fr]">
            <div role="columnheader" className="flex h-12 items-center border-r border-line px-4 text-[12px] font-semibold text-ink-faint">
              Card
            </div>
            <div className="grid" style={grid}>
              {days.map((day, i) => {
                const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
                return (
                  <div
                    key={day}
                    role="columnheader"
                    aria-label={shortDay(day)}
                    className={`flex h-12 flex-col items-center justify-center gap-px text-[11px] font-medium text-ink-faint ${weekday === 0 || weekday === 6 ? "bg-soft" : ""}`}
                  >
                    <span aria-hidden="true">{WEEKDAY_LETTERS[weekday]}</span>
                    <b
                      aria-hidden="true"
                      className={`flex size-[22px] items-center justify-center text-[13px] ${i === todayAt ? "rounded-full bg-accent text-on-accent" : "text-ink-soft"}`}
                    >
                      {Number(day.slice(8))}
                    </b>
                  </div>
                );
              })}
            </div>
          </div>

          {groups.map(({ column, rows }) => (
            <div key={column.id} role="rowgroup">
              <div className="flex h-9 items-center gap-2 border-b border-line-soft bg-soft px-4 text-[12px] font-semibold text-ink-muted">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ background: COLUMN_TYPES[column.type].accent }} />
                {column.name}
              </div>
              {rows.map((card) => {
                const mark = timelineMark(card, start);
                const palette = BAR[column.type];
                const tip = card.startOn && card.dueOn ? `${shortDay(card.startOn)} → ${shortDay(card.dueOn)}` : card.dueOn ? `Due ${shortDay(card.dueOn)}` : `Starts ${shortDay(card.startOn!)}`;
                return (
                  <div key={card.id} role="row" className="grid h-11 grid-cols-[160px_1fr] border-b border-line-soft hover:bg-soft lg:grid-cols-[300px_1fr]">
                    <div role="cell" className="flex min-w-0 items-center border-r border-line px-4">
                      <button
                        type="button"
                        onClick={() => onOpen(card.id)}
                        className={`truncate text-left text-[13px] font-medium hover:underline ${column.type === "done" ? "text-ink-muted" : "text-ink"}`}
                      >
                        {card.title}
                      </button>
                    </div>
                    <div role="cell" aria-label={tip} className="relative">
                      <div className="absolute inset-0 grid" style={grid} aria-hidden="true">
                        {days.map((day) => {
                          const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
                          return <div key={day} className={weekday === 0 || weekday === 6 ? "bg-soft" : ""} />;
                        })}
                      </div>
                      {mark?.kind === "bar" && (
                        <div
                          title={tip}
                          aria-hidden="true"
                          className="absolute top-[9px] flex h-[26px] items-center overflow-hidden rounded-lg border px-[10px] text-[12px] font-semibold whitespace-nowrap"
                          style={{
                            left: `${(100 * mark.from) / TIMELINE_DAYS}%`,
                            width: `calc(${(100 * (mark.to - mark.from)) / TIMELINE_DAYS}% - 4px)`,
                            background: palette.bg,
                            color: palette.ink,
                            borderColor: palette.edge,
                            borderTopLeftRadius: mark.cutStart ? 2 : 8,
                            borderBottomLeftRadius: mark.cutStart ? 2 : 8,
                            borderTopRightRadius: mark.cutEnd ? 2 : 8,
                            borderBottomRightRadius: mark.cutEnd ? 2 : 8,
                          }}
                        >
                          {mark.to - mark.from >= 3 && card.dueOn ? `${clip(card.title, 26)} · due ${shortDay(card.dueOn).slice(4)}` : ""}
                        </div>
                      )}
                      {mark?.kind === "diamond" && (
                        <div
                          title={tip}
                          aria-hidden="true"
                          className="absolute top-[15px] size-[14px] -translate-x-[7px] rotate-45 rounded-[3px]"
                          style={{ left: `${(100 * (mark.at + 0.5)) / TIMELINE_DAYS}%`, background: COLUMN_TYPES[column.type].accent }}
                        />
                      )}
                      {todayAt >= 0 && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 z-[2] w-[2px] bg-accent"
                          style={{ left: `calc(${(100 * (todayAt + 0.5)) / TIMELINE_DAYS}% - 1px)` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-[12px]">
            <span className="font-medium text-ink-muted">No dates yet:</span>
            <span className="min-w-0 flex-1 font-normal text-ink-soft">
              {undated.length === 0
                ? "none"
                : undated.map((card, i) => (
                    <span key={card.id}>
                      {i > 0 && ", "}
                      <button type="button" onClick={() => onOpen(card.id)} className="hover:underline">
                        {clip(card.title, 40)}
                      </button>
                    </span>
                  ))}
            </span>
            <span className="font-normal text-ink-faint">Give a card a start and due date to see it here</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const NAV_BUTTON =
  "flex h-11 w-11 items-center justify-center rounded-[10px] border border-line bg-surface text-[13px] font-medium text-ink hover:bg-soft md:h-9 md:w-9";

function clip(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}
