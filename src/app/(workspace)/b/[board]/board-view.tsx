import type { Board } from "@/server/boards";
import { BoardColumns } from "./board-columns";

/** The board as columns of cards, under its name. An empty column is just its Add a card row. */
export function BoardView({ board }: { board: Board }) {
  return (
    <BoardColumns
      name={board.name}
      icon={board.icon}
      columns={board.columns}
      cards={board.cards}
      timeZone={board.timeZone}
    />
  );
}
