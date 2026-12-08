import type { Board } from "@/server/boards";
import { BoardColumns } from "./board-columns";

// Days on card faces ("Done 3 Dec") are read in this time zone until workspaces have their own.
const TIME_ZONE = "UTC";

/** The board as columns of cards. */
export function BoardView({ board }: { board: Board }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <span className="text-[12px] font-semibold text-ink-muted">Boards / {board.name}</span>
        <h1 className="text-[26px] leading-[34px] font-bold tracking-[-0.02em]">{board.name}</h1>
      </header>

      {board.cards.length === 0 && (
        <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-dash-line bg-white px-6 py-5 text-center">
          <p className="text-[15px] leading-6 font-semibold text-ink">No cards on this board yet.</p>
          <p className="text-[13px] leading-5 text-ink-soft">
            A card is one piece of work: a title, the column it sits in, and who is doing it.
          </p>
        </div>
      )}

      <BoardColumns columns={board.columns} cards={board.cards} timeZone={TIME_ZONE} />
    </>
  );
}
