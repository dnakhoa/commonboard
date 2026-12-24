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
    <div className="sticky top-14 z-20 px-4 pt-3 md:hidden print:hidden">
      <div
        role="group"
        aria-label="Columns"
        className="no-scrollbar flex gap-[2px] overflow-x-auto rounded-[13px] bg-surface/85 p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)] backdrop-blur-md"
      >
        {columns.map((column) => {
          const shown = column.id === shownId;
          const count = cards.filter((card) => card.columnId === column.id).length;
          return (
            <button
              key={column.id}
              // A column can be picked, or finished into, while its tab is past the edge of the row.
              ref={shown ? bringIntoRow : undefined}
              type="button"
              aria-pressed={shown}
              data-column-tab={column.id}
              onClick={() => onShow(column.id)}
              className={`flex h-11 flex-[1_0_auto] items-center justify-center gap-1 rounded-[10px] px-3 text-[13px] font-semibold whitespace-nowrap transition-[background-color,color] duration-150 motion-reduce:transition-none ${shown ? "bg-surface text-ink shadow-segment-on" : "text-ink-muted"}`}
            >
              {column.name}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{count}</span>
              <span className="sr-only">{count === 1 ? " card" : " cards"}</span>
            </button>
          );
        })}
      </div>
      {/* The row scrolls, which would cut the petals off at its edge, so they fall beside it. */}
      {petalsId && (
        <span key={petalsId} ref={standOverTab} data-over={petalsId} className="pointer-events-none absolute top-3 h-11">
          <Petals />
        </span>
      )}
    </div>
  );
}

function bringIntoRow(tab: HTMLElement | null) {
  const row = tab?.parentElement;
  if (!tab || !row) return;
  const [around, own] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  row.scrollBy({
    left: own.left + own.width / 2 - (around.left + around.width / 2),
    behavior: still ? "instant" : "smooth",
  });
}

/** Puts the petals over their tab, or at the row's edge when the tab is past it. */
function standOverTab(petals: HTMLElement | null) {
  const row = petals?.parentElement;
  const tab = row?.querySelector<HTMLElement>(`[data-column-tab="${petals?.dataset.over}"]`);
  if (!petals || !row || !tab) return;
  const [edge, over] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
  const left = Math.min(Math.max(over.left - edge.left, 0), edge.width - over.width);
  petals.style.left = `${left}px`;
  petals.style.width = `${over.width}px`;
}
