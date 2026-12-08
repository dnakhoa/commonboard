// What a card's face says, worked out from the card alone so it reads the same everywhere.

import type { CardState } from "@/lib/boards/column-types";

export type CardFace = {
  /** Finished and set-aside cards read as history: a muted title. */
  history: boolean;
  /** The words on the meta line ("Done 3 Dec", "Not doing"), or null for none. */
  metaLabel: string | null;
};

export function cardFace(
  card: { state: CardState; finishedAt: string | null },
  timeZone: string,
): CardFace {
  switch (card.state) {
    case "done":
      return {
        history: true,
        metaLabel: card.finishedAt ? `Done ${dayAndMonth(card.finishedAt, timeZone)}` : "Done",
      };
    case "set_aside":
      return { history: true, metaLabel: "Not doing" };
    case "open":
      return { history: false, metaLabel: null };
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
