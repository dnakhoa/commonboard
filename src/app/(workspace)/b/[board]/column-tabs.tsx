"use client";

import type { Column } from "@/server/boards";
import type { Card } from "@/server/cards";
import { Petals } from "./board-life";

/**
 * On a phone one column shows at a time, picked here. A card held for a moment over another
 * column's tab goes to that column (use-card-drag.ts reads `data-column-tab`).
 */
export function ColumnTabs({
  columns,
  cards,
  shownId,
  onShow,
  petalsId,
}: {
  columns: Column[];
  cards: Card[];
  shownId: string | undefined;
  onShow: (columnId: string) => void;
  /** The column a card out of sight was just finished in: its petals fall from this tab. */
  petalsId: string | null;
}) {
  return (
    <div className="sticky top-14 z-20 px-4 pt-3 md:hidden">
      <div
        role="tablist"
        aria-label="Columns"
        className="no-scrollbar flex gap-[2px] overflow-x-auto rounded-[13px] bg-surface/85 p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)] backdrop-blur-md"
      >
        {columns.map((column) => {
          const selected = column.id === shownId;
          return (
            <button
              key={column.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-column-tab={column.id}
              onClick={() => onShow(column.id)}
              className={`flex h-11 flex-[1_0_auto] items-center justify-center gap-1 rounded-[10px] px-3 text-[13px] font-semibold whitespace-nowrap ${selected ? "bg-surface text-ink shadow-segment-on" : "text-ink-muted"}`}
            >
              {column.name}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{cards.filter((card) => card.columnId === column.id).length}</span>
            </button>
          );
        })}
      </div>
      {/* The row of tabs scrolls, which would cut the petals off at its edge, so they fall beside it. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[19px] top-3 flex h-11 gap-[2px] px-[3px]">
        {columns.map((column) => (
          <span key={column.id} className="relative flex-1">
            {column.id === petalsId && <Petals />}
          </span>
        ))}
      </div>
    </div>
  );
}
