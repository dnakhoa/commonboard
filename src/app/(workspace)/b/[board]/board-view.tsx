import type { Board } from "@/server/boards";
import { BoardColumns } from "./board-columns";

/**
 * The board as columns of cards, under its name, or as a timeline. An empty column is just its
 * Add a card row. `myDay` is the cards the person picked for today, on any board.
 */
export function BoardView({ board, today, myDay }: { board: Board; today: string; myDay: string[] }) {
  return <BoardColumns board={board} today={today} myDay={myDay} />;
}
