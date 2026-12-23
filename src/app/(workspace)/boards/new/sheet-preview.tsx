import { CardTile } from "@/components/card-tile";
import { BOARD_COLOURS } from "@/lib/boards/colours";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { type BoardField, fieldFacts } from "@/lib/boards/fields";
import { cardFace } from "@/lib/cards/card-face";
import type { SheetBoard } from "@/lib/csv/sheet-plan";

/** The most cards a small column draws; the number beside its name has them all. */
const MOST_DRAWN = 7;

/** The board a spreadsheet would make, small: its columns, and how many cards land in each. */
export function SmallBoard({ board }: { board: SheetBoard }) {
  const firstToDo = Math.max(0, board.columns.findIndex((column) => column.type === "todo"));
  const counts = board.columns.map((_, i) => board.cards.filter((card) => (card.column ?? firstToDo) === i).length);
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="text-[15px] leading-5 font-semibold">The board it makes</h2>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
        {board.columns.map((column, i) => (
          <li
            key={column.name}
            className="flex min-h-[112px] w-[108px] flex-none flex-col gap-2 rounded-[14px] bg-lane p-2 shadow-[inset_0_0_0_1px_var(--color-lane-line)]"
          >
            <span className="flex items-center gap-[6px] px-[2px] pt-[2px]">
              <span
                aria-hidden="true"
                className="size-2 flex-none rounded-[3px] transition-colors duration-200 motion-reduce:transition-none"
                style={{ background: COLUMN_TYPES[column.type].accent }}
              />
              <span className="min-w-0 flex-1 truncate text-[12px] leading-4 font-semibold" title={column.name}>
                {column.name}
              </span>
              <span className="text-[12px] leading-4 text-ink-faint tabular-nums">{counts[i]}</span>
            </span>
            {Array.from({ length: Math.min(counts[i], MOST_DRAWN) }, (_, n) => (
              <span
                key={n}
                aria-hidden="true"
                className="sheet-mini flex h-[18px] items-center rounded-[6px] bg-surface px-[6px] shadow-tile"
                style={{ animationDelay: `${i * 60 + n * 45}ms` }}
              >
                <span className="h-[4px] rounded-full bg-line" style={{ width: `${46 + ((i * 3 + n * 5) % 7) * 7}%` }} />
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The first card as it will look on the board. */
export function FirstCard({ board, row }: { board: SheetBoard; row: number }) {
  const [card] = board.cards;
  const column = board.columns[card.column ?? 0] ?? board.columns[0];
  const fields: BoardField[] = board.fields.map((field, i) => ({
    id: String(i),
    name: field.name,
    type: field.type,
    options: field.options.map((name, n) => ({ id: name, name, colour: BOARD_COLOURS[n % BOARD_COLOURS.length] })),
  }));
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[15px] leading-5 font-semibold">Your first card</h2>
      <p className="text-[13px] leading-[18px] text-ink-muted">From row {row}.</p>
      <div className="flex flex-col gap-3 rounded-lane bg-lane p-3 shadow-[inset_0_0_0_1px_var(--color-lane-line)]">
        <div className="flex items-center gap-2 px-[6px] pt-1">
          <span aria-hidden="true" className="size-[10px] flex-none rounded-[4px]" style={{ background: COLUMN_TYPES[column.type].accent }} />
          <span className="truncate text-[15px] leading-5 font-semibold">{column.name}</span>
        </div>
        <CardTile
          variant="board"
          title={card.title}
          face={cardFace({ finishedAt: null, dueOn: card.dueOn ?? null }, column, "UTC")}
          labels={card.labels?.map((name, i) => ({ id: name, name, colour: BOARD_COLOURS[i % BOARD_COLOURS.length] }))}
          facts={fieldFacts(fields, card.fields ?? {}, () => undefined)}
          checklist={card.checklist && { done: card.checklist.filter((item) => item.done).length, total: card.checklist.length }}
        />
      </div>
      {card.notes && (
        <p className="line-clamp-2 text-[13px] leading-[18px] text-ink-muted">Its notes will say “{card.notes}”.</p>
      )}
    </section>
  );
}
