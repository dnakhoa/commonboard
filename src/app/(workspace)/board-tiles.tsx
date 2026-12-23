import { Plus } from "lucide-react";
import Link from "next/link";
import { BoardMark } from "@/components/board-mark";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { type BoardProgress, boardProgress } from "@/lib/boards/progress";
import { calendarHref, mondayOf } from "@/lib/calendar/calendar";
import { type NextDue, nextDueLabel, quietNote, railGroups, showsGroupLabels, weekStrip } from "@/lib/home/rail";
import type { BoardSummary } from "@/server/boards";
import type { WorkCard } from "@/server/work";

/** When the nth row of the rail settles in, and its bar grows, as the page first shows. */
const rowDelay = (n: number) => `${(0.22 + n * 0.04).toFixed(2)}s`;
const barDelay = (n: number) => `${(0.3 + n * 0.05).toFixed(2)}s`;

/**
 * This week, Monday to Sunday on the workspace's clock: today marked, and under each day a dot in
 * its board's colour for each open card due then (at most four). Each day opens the calendar on
 * this week, which is as close as the calendar's link goes.
 */
export function ThisWeek({ work, today }: { work: WorkCard[]; today: string }) {
  const calendar = calendarHref({ view: "week", start: mondayOf(today), board: null }, today);
  const week = weekStrip(work, today);
  // The dots pop in one after another across the week: each day's first dot's place in that run.
  const firstDot = week.map((_, i) => week.slice(0, i).reduce((sum, day) => sum + day.dots.length, 0));
  return (
    <section aria-labelledby="this-week" className="mb-[14px] flex flex-col gap-[10px]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="this-week" className="text-[15px] font-semibold">
          This week
        </h2>
        <Link
          href={calendar}
          className="-mr-1 rounded-md px-1 py-0.5 text-[12px] leading-4 font-semibold text-ink-muted hover:bg-ghost-hover hover:text-ink"
        >
          Calendar
        </Link>
      </div>
      <ol className="m-0 grid list-none grid-cols-7 gap-1 p-0">
        {week.map((day, d) => (
          <li key={day.day}>
            <Link
              href={calendar}
              aria-label={day.label}
              aria-current={day.today ? "date" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-xl pt-2 pb-[9px] transition-colors duration-150 hover:bg-ghost-hover motion-reduce:transition-none ${day.today ? "bg-soft shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--color-sun)_60%,transparent)]" : ""}`}
            >
              <span className={`text-[11px] leading-[14px] font-medium ${day.today ? "text-sun-ink" : "text-ink-muted"}`}>
                {day.weekday}
              </span>
              <span
                className={`text-[14px] leading-5 font-semibold tabular-nums ${day.today ? "text-sun-ink" : day.weekend ? "text-ink-muted" : "text-ink"}`}
              >
                {day.number}
              </span>
              <span aria-hidden="true" className="mt-[3px] flex h-1.5 gap-[3px]">
                {day.dots.map((colour, i) => (
                  <i
                    key={i}
                    className={`zr-pop size-1.5 rounded-full ${BOARD_COLOUR_CLASSES[colour].mark}`}
                    style={{ animationDelay: `${(0.5 + (firstDot[d] + i) * 0.07).toFixed(2)}s` }}
                  />
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Every board's full row, in the order given, then New board (the Boards page). */
export function BoardTiles({ boards, work }: { boards: BoardSummary[]; work: WorkCard[] }) {
  return (
    <div className="flex flex-col gap-1">
      {boards.map((board) => (
        <BoardTile key={board.id} board={board} progress={progressOf(board, work)} />
      ))}
      <NewBoard />
    </div>
  );
}

/**
 * Home's rail: the boards under labels that say how each stands. In motion (something in a doing
 * column, or due by Sunday or late): the full row, with the next due day beside the name, soonest
 * due first. Quiet (the rest): one line each, the board's name and the first part of its summary.
 * With every board in one group there are no labels and every board gets the full row. Then New
 * board. The rows settle in one after another as the page first shows.
 */
export function RailBoards({ boards, work, today }: { boards: BoardSummary[]; work: WorkCard[]; today: string }) {
  const groups = railGroups(boards, work, today);

  if (!showsGroupLabels(groups)) {
    const rows = [...groups.inMotion, ...groups.quiet.map((board) => ({ board, nextDue: null }))];
    return (
      <div className="flex flex-col gap-1">
        {rows.map(({ board, nextDue }, n) => (
          <BoardTile key={board.id} board={board} progress={progressOf(board, work)} nextDue={nextDue} settle={n} />
        ))}
        <NewBoard />
      </div>
    );
  }

  const moving = groups.inMotion.length;
  return (
    <>
      <GroupLabel dot={COLUMN_TYPES.doing.accent}>In motion</GroupLabel>
      <div className="flex flex-col gap-1">
        {groups.inMotion.map(({ board, nextDue }, n) => (
          <BoardTile key={board.id} board={board} progress={progressOf(board, work)} nextDue={nextDue} settle={n} />
        ))}
      </div>
      <GroupLabel dot={COLUMN_TYPES.todo.accent}>Quiet</GroupLabel>
      <div className="flex flex-col">
        {groups.quiet.map((board, i) => {
          const colour = BOARD_COLOUR_CLASSES[board.colour];
          return (
            <Link
              key={board.id}
              href={boardPath(board)}
              style={{ animationDelay: rowDelay(moving + i) }}
              className="zr-in flex items-center gap-[22px] rounded-[10px] py-1.5 pr-[10px] pl-5 transition-colors duration-150 hover:bg-ghost-hover motion-reduce:transition-none"
            >
              <span aria-hidden="true" className={`flex size-6 flex-none items-center justify-center rounded-lg ${colour.fill}`}>
                <i className={`size-[9px] rounded-[3px] ${colour.mark}`} />
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] leading-5 font-semibold text-ink">{board.name}</span>
              <span className="flex-none text-[12px] leading-4 text-ink-muted tabular-nums">
                {quietNote(progressOf(board, work).summary)}
              </span>
            </Link>
          );
        })}
      </div>
      <div className="mt-1.5 flex flex-col gap-1">
        <NewBoard />
      </div>
    </>
  );
}

function progressOf(board: BoardSummary, work: WorkCard[]): BoardProgress {
  return boardProgress(work.filter((card) => card.board.id === board.id).map((card) => ({ type: card.column.type })));
}

function NewBoard() {
  return (
    <Link
      href="/boards/new"
      className="flex items-center gap-3 rounded-xl p-[10px] text-[14px] font-semibold text-ink-muted hover:bg-ghost-hover hover:text-ink"
    >
      <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-[14px] border-2 border-dashed border-field-line">
        <Plus size={18} strokeWidth={2.2} />
      </span>
      New board
    </Link>
  );
}

function GroupLabel({ dot, children }: { dot: string; children: React.ReactNode }) {
  return (
    <h3 className="mt-[10px] ml-[10px] flex items-center gap-[7px] text-[12px] leading-4 font-semibold text-ink-muted">
      <i aria-hidden="true" className="size-1.5 flex-none rounded-full" style={{ background: dot }} />
      {children}
    </h3>
  );
}

/**
 * A board's full row: its icon on a tile of the board's pastel, its name (on Home's rail, with the
 * next due day beside it when one is due this week or late), a line saying how its cards stand
 * and a bar. Given `settle`, its place on the rail, it settles in and its bar grows in turn.
 */
function BoardTile({
  board,
  progress,
  nextDue = null,
  settle,
}: {
  board: BoardSummary;
  progress: BoardProgress;
  nextDue?: NextDue | null;
  settle?: number;
}) {
  const colour = BOARD_COLOUR_CLASSES[board.colour];
  const delay = settle === undefined ? null : { row: rowDelay(settle), bar: barDelay(settle) };
  return (
    <Link
      href={boardPath(board)}
      style={delay ? { animationDelay: delay.row } : undefined}
      className={`${delay ? "zr-in" : ""} flex items-center gap-3 rounded-xl p-[10px] transition-colors duration-150 hover:bg-ghost-hover motion-reduce:transition-none`}
    >
      <span aria-hidden="true" className={`flex size-11 flex-none items-center justify-center rounded-[14px] ${colour.fill}`}>
        {board.icon ? <BoardMark icon={board.icon} scale={2} /> : <span className={`size-4 rounded-[5px] ${colour.mark}`} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[14px] leading-5 font-semibold text-ink">{board.name}</span>
          {nextDue && (
            <span
              title={nextDueLabel(nextDue).full}
              className={`flex-none rounded-full px-2 py-px text-[11px] leading-4 font-semibold ${
                nextDue.late
                  ? "bg-sun-soft text-sun-ink"
                  : nextDue.today
                    ? "bg-[color-mix(in_srgb,var(--color-sun)_18%,transparent)] text-sun-ink"
                    : "bg-soft text-ink-soft"
              }`}
            >
              <span aria-hidden="true">{nextDueLabel(nextDue).short}</span>
              <span className="sr-only">{nextDueLabel(nextDue).full}</span>
            </span>
          )}
        </span>
        <span className="mt-px truncate text-[12px] leading-4 text-ink-muted">{progress.summary}</span>
        <span aria-hidden="true" className="mt-[7px] flex h-[5px] w-full gap-[3px]">
          {progress.segments.length === 0 ? (
            <span className="flex-1 rounded-full bg-line-soft" />
          ) : (
            progress.segments.map((segment) => (
              <span
                key={segment.type}
                className={`rounded-full ${delay ? "zr-grow" : ""}`}
                style={{
                  flex: segment.share,
                  background: COLUMN_TYPES[segment.type].accent,
                  ...(delay ? { animationDelay: delay.bar } : {}),
                }}
              />
            ))
          )}
        </span>
      </span>
    </Link>
  );
}
