import type { Board } from "@/server/boards";
import { BoardColumns } from "./board-columns";
import type { BoardSharing } from "./share-board";

/**
 * The board as columns of cards, under its name, or as a timeline. An empty column is just its
 * Add a card row. `myDay` is the cards the person picked for today, on any board. `sharing` is
 * who is on the board and what the signed-in person may do there; `letters` is the cards with a
 * letter waiting for them.
 */
export function BoardView({
  board,
  today,
  myDay,
  sharing,
  letters,
}: {
  board: Board;
  today: string;
  myDay: string[];
  sharing: BoardSharing;
  letters: string[];
}) {
  return <BoardColumns board={board} today={today} myDay={myDay} sharing={sharing} letters={letters} />;
}
