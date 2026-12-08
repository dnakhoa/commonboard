// What a card's face says, worked out from the card alone so it reads the same everywhere.

import { cardState, type ColumnType } from "@/lib/boards/column-types";

export type CardFace = {
  /** Finished and set-aside cards read as history: a muted title. */
  muted: boolean;
  /**
   * The meta line, or null for none: "Done 3 Dec" for a finished card (shown with a tick),
   * or the name of the set-aside column the card sits in.
   */
  meta: { kind: "finished" | "set_aside"; label: string } | null;
};

/** The face of `card` as it sits in `column`, whose type gives the card's state. */
export function cardFace(
  card: { finishedAt: string | null },
  column: { name: string; type: ColumnType },
  timeZone: string,
): CardFace {
  switch (cardState(column.type)) {
    case "done":
      return {
        muted: true,
        meta: {
          kind: "finished",
          label: card.finishedAt ? `Done ${dayAndMonth(card.finishedAt, timeZone)}` : "Done",
        },
      };
    case "set_aside":
      return { muted: true, meta: { kind: "set_aside", label: column.name } };
    case "open":
      return { muted: false, meta: null };
  }
}

/** "3 Dec": the day of `instant` in `timeZone`. */
function dayAndMonth(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(
    new Date(instant),
  );
}

export function emptyColumnText(columnName: string): string {
  return `Nothing in ${columnName}`;
}
