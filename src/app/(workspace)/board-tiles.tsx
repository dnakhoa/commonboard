import { Plus } from "lucide-react";
import Link from "next/link";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { boardProgress } from "@/lib/boards/progress";
import type { BoardSummary } from "@/server/boards";
import type { WorkCard } from "@/server/work";

/**
 * A row per board: its icon on a tile of the board's pastel, its name, a line saying how its cards
 * stand and a bar; then New board.
 */
export function BoardTiles({ boards, work }: { boards: BoardSummary[]; work: WorkCard[] }) {
  return (
    <div className="flex flex-col gap-1">
      {boards.map((board) => {
        const progress = boardProgress(
          work.filter((card) => card.board.id === board.id).map((card) => ({ type: card.column.type })),
        );
        const colour = BOARD_COLOUR_CLASSES[board.colour];
        return (
          <Link
            key={board.id}
            href={boardPath(board)}
            className="flex items-center gap-3 rounded-[18px] p-[10px] transition-colors duration-150 hover:bg-ghost-hover motion-reduce:transition-none"
          >
            <span aria-hidden="true" className={`flex size-11 flex-none items-center justify-center rounded-[14px] text-[20px] leading-none ${colour.fill}`}>
              {board.icon ?? <span className={`size-4 rounded-[5px] ${colour.mark}`} />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[14px] leading-5 font-bold text-ink">{board.name}</span>
              <span className="mt-px text-[12px] leading-4 text-ink-muted">{progress.summary}</span>
              <span aria-hidden="true" className="mt-[7px] flex h-[5px] w-full gap-[3px]">
                {progress.segments.length === 0 ? (
                  <span className="flex-1 rounded-full bg-line-soft" />
                ) : (
                  progress.segments.map((segment) => (
                    <span
                      key={segment.type}
                      className="rounded-full"
                      style={{ flex: segment.share, background: COLUMN_TYPES[segment.type].accent }}
                    />
                  ))
                )}
              </span>
            </span>
          </Link>
        );
      })}
      <Link
        href="/boards/new"
        className="flex items-center gap-3 rounded-[18px] p-[10px] text-[14px] font-bold text-ink-muted hover:bg-ghost-hover hover:text-ink"
      >
        <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-[14px] border-2 border-dashed border-field-line">
          <Plus size={18} strokeWidth={2.2} />
        </span>
        New board
      </Link>
    </div>
  );
}
