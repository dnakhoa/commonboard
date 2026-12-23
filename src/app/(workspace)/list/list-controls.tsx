"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { type ListGrouping, type ListQuery, listHref } from "@/lib/list/list";

const GROUPINGS: { value: ListGrouping; label: string }[] = [
  { value: "board", label: "Board" },
  { value: "type", label: "Column" },
  { value: "due", label: "Due date" },
];

/**
 * What the list shows: its grouping, one board or all, and whether finished cards are in it.
 * Each change goes into the link, so the list a person sees is the one they can share; the
 * controls show the change at once while the rows catch up. Wide screens get one row; a phone
 * gets the grouping full width, then the board and the switch, all at least 44px tall.
 */
export function ListControls({
  query,
  boards,
}: {
  query: ListQuery;
  boards: { code: string; name: string; icon: string | null }[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(query);

  function show(change: Partial<ListQuery>) {
    const next = { ...shown, ...change };
    startTransition(() => {
      setShown(next);
      router.push(listHref(next), { scroll: false });
    });
  }

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-[10px]">
      <span aria-hidden="true" className="hidden text-[13px] font-medium text-ink-muted lg:inline">
        Group by
      </span>
      <div role="group" aria-label="Group by" className="flex gap-[2px] rounded-[10px] bg-column p-[3px]">
        {GROUPINGS.map(({ value, label }) => {
          const pressed = shown.group === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={pressed}
              onClick={() => show({ group: value })}
              className={`h-11 flex-1 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap lg:h-[30px] lg:flex-none ${pressed ? "bg-surface text-ink shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "text-ink-muted hover:text-ink"}`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 lg:contents">
        {boards.length > 1 && (
          <>
            <label className="sr-only" htmlFor="list-board">
              Boards to show
            </label>
            <select
              id="list-board"
              value={shown.board ?? ""}
              onChange={(event) => show({ board: event.target.value || null })}
              className="h-11 min-w-0 flex-1 rounded-[10px] border border-field-line bg-surface px-2 text-[16px] font-medium text-ink md:text-[15px] lg:ml-2 lg:h-9 lg:flex-none lg:text-[13px]"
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
        )}
        <button
          type="button"
          role="switch"
          aria-checked={shown.finished}
          onClick={() => show({ finished: !shown.finished })}
          className="flex h-11 flex-none items-center gap-2 rounded-[10px] px-[10px] text-[14px] font-medium text-ink-soft hover:bg-ghost-hover lg:h-9 lg:text-[13px]"
        >
          <span
            aria-hidden="true"
            className={`relative h-[18px] w-[30px] flex-none rounded-full transition-colors duration-150 motion-reduce:transition-none ${shown.finished ? "bg-accent" : "bg-field-line"}`}
          >
            <span
              className={`absolute top-[2px] left-[2px] size-[14px] rounded-full bg-on-accent transition-transform duration-150 motion-reduce:transition-none ${shown.finished ? "translate-x-[12px]" : ""}`}
            />
          </span>
          <span className="lg:hidden">Finished</span>
          <span className="hidden lg:inline">Show finished</span>
        </button>
      </div>
    </div>
  );
}
