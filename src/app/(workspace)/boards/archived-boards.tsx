"use client";

import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";
import { BoardMark } from "@/components/board-mark";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { dateIn } from "@/lib/calendar/calendar";
import type { ArchivedBoard } from "@/server/boards";
import { restoreBoardAction } from "../b/[board]/board-edit-actions";

/** The workspace's archived boards, under the rest, each with Restore. Nothing when there are none. */
export function ArchivedBoards({
  boards,
  timeZone,
  today,
}: {
  boards: ArchivedBoard[];
  timeZone: string;
  today: string;
}) {
  const [shown, hide] = useOptimistic(boards, (current: ArchivedBoard[], id: string) =>
    current.filter((board) => board.id !== id),
  );
  if (shown.length === 0) return null;

  function restore(board: ArchivedBoard) {
    startTransition(async () => {
      hide(board.id);
      const { reason } = await answered(restoreBoardAction(board.id));
      if (reason) toast.error(reason);
      else toast(`Restored “${board.name}”`);
    });
  }

  return (
    <section aria-labelledby="archived-boards" className="flex max-w-[640px] flex-col gap-1">
      <h2
        id="archived-boards"
        className="m-0 px-[10px] text-[12px] leading-4 font-semibold tracking-[0.02em] text-ink-muted uppercase"
      >
        Archived
      </h2>
      {shown.map((board) => {
        const colour = BOARD_COLOUR_CLASSES[board.colour];
        return (
          <div key={board.id} className="flex items-center gap-3 rounded-xl p-[10px]">
            <span
              aria-hidden="true"
              className={`flex size-11 flex-none items-center justify-center rounded-[14px] opacity-60 ${colour.fill}`}
            >
              {board.icon ? <BoardMark icon={board.icon} scale={2} /> : <span className={`size-4 rounded-[5px] ${colour.mark}`} />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[14px] leading-5 font-semibold text-ink-soft">{board.name}</span>
              <span className="mt-px text-[12px] leading-4 text-ink-muted">
                Archived {dateIn(board.archivedAt, timeZone, today)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => restore(board)}
              aria-label={`Restore ${board.name}`}
              className="flex h-11 flex-none items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink hover:bg-ghost-hover md:pointer-fine:h-9"
            >
              Restore
            </button>
          </div>
        );
      })}
    </section>
  );
}
