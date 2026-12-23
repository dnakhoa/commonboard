// What changed on a board between two readings of it, so a change made elsewhere can be seen.

import type { Card } from "@/server/cards";

/** The parts of a card its tile shows. A change to one of them is a change someone would notice. */
type Shown = Pick<Card, "id" | "title" | "columnId" | "dueOn" | "startOn" | "assigneeId" | "labelIds" | "checklist">;

function face(card: Shown): string {
  return JSON.stringify([
    card.title,
    card.columnId,
    card.dueOn,
    card.startOn,
    card.assigneeId,
    [...card.labelIds].sort(),
    card.checklist,
  ]);
}

/** The cards that are new in `after`, or look different from `before`. A card that is gone isn't listed. */
export function changedCards(before: readonly Shown[], after: readonly Shown[]): string[] {
  const was = new Map(before.map((card) => [card.id, face(card)]));
  return after.filter((card) => was.get(card.id) !== face(card)).map((card) => card.id);
}

/** The last thing that happened to a card, as its history has it. */
export type LatestChange = {
  /** The history row. For a move, the id that undoes it. */
  id: number;
  cardId: string;
  event: string;
  /** The app that did it for someone, or null when a person did it on the site. */
  appName: string | null;
  at: string;
};

/** What the crane says it brought, and the move Undo takes back (null when it wasn't a move). */
export type CraneNote = { text: string; moveId: number | null };

/** How far apart this screen's clock and the server's may be. */
const CLOCK_SLACK_MS = 60_000;

/**
 * What an app did to a card since this screen last read the board at `readAt`, or null when a
 * person did it, or it is older than that.
 */
export function craneNote(change: LatestChange, readAt: number): CraneNote | null {
  if (!change.appName) return null;
  if (Date.parse(change.at) < readAt - CLOCK_SLACK_MS) return null;
  const did =
    change.event === "moved" ? "moved" : change.event === "created" ? "added" : change.event === "restored" ? "brought back" : "changed";
  return { text: `${change.appName} ${did} this`, moveId: change.event === "moved" ? change.id : null };
}
