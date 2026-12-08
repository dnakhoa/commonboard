import { Plus } from "lucide-react";
import Link from "next/link";
import { boardPath } from "@/lib/boards/board-link";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { boardProgress } from "@/lib/boards/progress";
import type { BoardSummary } from "@/server/boards";
import type { WorkCard } from "@/server/work";
import { BoardIcon } from "./workspace-nav";

/** A tile per board, with a bar and a line saying how its cards stand, then New board. */
export function BoardTiles({ boards, work }: { boards: BoardSummary[]; work: WorkCard[] }) {
  return (
    <div className="flex flex-col gap-[10px]">
      {boards.map((board) => {
        const progress = boardProgress(
          work.filter((card) => card.board.id === board.id).map((card) => ({ type: card.column.type })),
        );
        return (
          <Link
            key={board.id}
            href={boardPath(board)}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-[14px] transition-[border-color,box-shadow] duration-150 hover:border-accent hover:shadow-[0_4px_14px_rgba(67,83,217,0.12)] motion-reduce:transition-none"
          >
            <span className="flex items-center gap-[10px] text-[15px] font-bold">
              <BoardIcon icon={board.icon} size={18} />
              <span className="min-w-0 truncate">{board.name}</span>
            </span>
            <span aria-hidden="true" className="flex h-[6px] w-full overflow-hidden rounded-full bg-line-soft">
              {progress.segments.map((segment) => (
                <span
                  key={segment.type}
                  style={{ width: `${segment.share * 100}%`, background: COLUMN_TYPES[segment.type].accent }}
                />
              ))}
            </span>
            <span className="text-[13px] text-ink-muted">{progress.summary}</span>
          </Link>
        );
      })}
      <Link
        href="/boards/new"
        className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-dashed border-field-line text-[14px] font-semibold text-ink-muted hover:bg-ghost-hover hover:text-ink"
      >
        <Plus size={16} aria-hidden="true" />
        New board
      </Link>
    </div>
  );
}
