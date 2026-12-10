// How a board's cards stand, for a board's tile: a bar split by column type and one line of
// counts. It counts cards, never people. Set-aside cards are out of play, so they're left out.

import type { ColumnType } from "./column-types";

const BAR_ORDER: ColumnType[] = ["todo", "doing", "waiting", "done"];
/** Doing first: what's under way is what a person looks for. */
const SUMMARY_ORDER: { type: ColumnType; words: string }[] = [
  { type: "doing", words: "doing" },
  { type: "waiting", words: "waiting" },
  { type: "todo", words: "to do" },
  { type: "done", words: "done" },
];

export type BoardProgress = { summary: string; segments: { type: ColumnType; share: number }[] };

export function boardProgress(cards: { type: ColumnType }[]): BoardProgress {
  const counts = new Map<ColumnType, number>();
  for (const card of cards) counts.set(card.type, (counts.get(card.type) ?? 0) + 1);
  const inPlay = BAR_ORDER.reduce((sum, type) => sum + (counts.get(type) ?? 0), 0);
  if (inPlay === 0) return { summary: "No cards yet", segments: [] };

  return {
    summary: SUMMARY_ORDER.filter(({ type }) => counts.get(type))
      .map(({ type, words }) => `${counts.get(type)} ${words}`)
      .join(" · "),
    segments: BAR_ORDER.filter((type) => counts.get(type)).map((type) => ({
      type,
      share: counts.get(type)! / inPlay,
    })),
  };
}
