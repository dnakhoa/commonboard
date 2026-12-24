import { answered } from "@/lib/answered";
import { type BroughtIn, bringInCardsAction } from "./actions";

/** The most lines a pasted list may have. Undo takes them all off again in one go. */
const MOST_LINES = 100;

/** A pasted list: a card for each line at the foot of a column, all of them or none. */
export async function addList(boardId: string, columnId: string, titles: string[]): Promise<BroughtIn> {
  if (titles.length > MOST_LINES) {
    const reason = `That's ${titles.length} lines. Paste up to ${MOST_LINES}, or bring them in as a spreadsheet.`;
    return { cardIds: [], reason };
  }
  const cards = titles.map((title) => ({ title, columnId }));
  return answered(bringInCardsAction(boardId, cards), { cardIds: [] });
}
