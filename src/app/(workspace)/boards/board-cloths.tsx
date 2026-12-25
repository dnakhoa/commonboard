import Link from "next/link";
import { BoardCloth } from "@/components/board-cloth";
import { BoardMark } from "@/components/board-mark";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { type NextDue, railGroups } from "@/lib/home/rail";
import type { BoardSummary } from "@/server/boards";
import type { WorkCard } from "@/server/work";
import { NextDueChip, ProgressBar, progressOf } from "../board-tiles";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

const settle = (n: number, from = 0) => `${(from + n * 0.05).toFixed(2)}s`;

/**
 * Every board, in the order given, each a folded cloth in its own colour and weave with its mark
 * pinned on; then New board. Side by side on a wide screen, one under another on a phone.
 */
export function BoardCloths({ boards, work, today }: { boards: BoardSummary[]; work: WorkCard[]; today: string }) {
  const due = new Map(railGroups(boards, work, today).inMotion.map(({ board, nextDue }) => [board.id, nextDue]));
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] md:gap-4">
      {boards.map((board, n) => (
        <li key={board.id} className="zr-in" style={{ animationDelay: settle(n) }}>
          <Cloth board={board} work={work} nextDue={due.get(board.id) ?? null} delay={settle(n, 0.15)} />
        </li>
      ))}
      <li className="zr-in" style={{ animationDelay: settle(boards.length) }}>
        <Link
          href="/boards/new"
          className="flex h-full min-h-16 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-field-line p-4 text-[14px] font-semibold text-ink-muted transition-colors duration-150 hover:border-accent hover:text-ink motion-reduce:transition-none md:min-h-[196px] md:flex-col"
        >
          <PixelIcon name="plus" scale={1} />
          New board
        </Link>
      </li>
    </ul>
  );
}

function Cloth({ board, work, nextDue, delay }: { board: BoardSummary; work: WorkCard[]; nextDue: NextDue | null; delay: string }) {
  const progress = progressOf(board, work);
  return (
    <Link
      href={boardPath(board)}
      className="group/cloth zen-lift flex h-full rounded-2xl bg-surface shadow-tile hover:shadow-tile-hover md:flex-col"
    >
      <span aria-hidden="true" className="relative flex w-20 flex-none items-center justify-center rounded-l-2xl md:h-[104px] md:w-auto md:items-end md:justify-start md:rounded-t-2xl md:rounded-bl-none md:px-4">
        <BoardCloth colour={board.colour} />
        <span className="relative flex size-12 items-center justify-center rounded-[14px] bg-surface shadow-tile md:size-14 md:translate-y-4">
          {board.icon ? (
            <BoardMark icon={board.icon} scale={2} />
          ) : (
            <span className={`size-5 rounded-[6px] ${BOARD_COLOUR_CLASSES[board.colour].mark}`} />
          )}
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center p-4 md:justify-start md:pt-7">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[16px] leading-[22px] font-semibold text-ink">{board.name}</span>
          {nextDue && <NextDueChip due={nextDue} />}
        </span>
        <span className="mt-px truncate text-[13px] leading-[18px] text-ink-muted">{progress.summary}</span>
        <ProgressBar segments={progress.segments} delay={delay} className="mt-[10px]" />
      </span>
    </Link>
  );
}
