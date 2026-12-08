import { COLUMN_TYPES, columnTypeNote } from "@/lib/boards/column-types";
import { cardFace } from "@/lib/cards/card-face";
import type { Board, Column } from "@/server/boards";
import type { Card } from "@/server/cards";
import { CardTile } from "./card-tile";
import { ColumnCards } from "./column-cards";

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

      <div className="flex items-stretch gap-[14px] overflow-x-auto pb-3">
        {board.columns.map((column) => (
          <BoardColumn
            key={column.id}
            column={column}
            cards={board.cards.filter((card) => card.columnId === column.id)}
          />
        ))}
      </div>
    </>
  );
}

function BoardColumn({ column, cards }: { column: Column; cards: Card[] }) {
  const { accent } = COLUMN_TYPES[column.type];
  const note = columnTypeNote(column);
  const count = cards.length;

  return (
    <section
      aria-label={column.name}
      className="flex min-w-[220px] flex-[1_1_250px] flex-col rounded-xl border border-t-[3px] border-line bg-column"
      style={{ borderTopColor: accent }}
    >
      <div className="flex flex-col gap-1 border-b border-line py-3 pr-[10px] pl-[14px]">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-2 flex-none rounded-full"
            style={{ background: accent }}
          />
          <h2 className="text-[13px] leading-5 font-bold">{column.name}</h2>
          <span
            className="inline-flex h-5 items-center rounded-[10px] bg-white px-2 text-[12px] font-bold text-ink-soft tabular-nums"
            aria-label={cardCountLabel(count, column.limit)}
          >
            {column.limit ? `${count} / ${column.limit}` : count}
          </span>
        </div>
        {note && <span className="text-[12px] leading-4 text-ink-muted">{note}</span>}
      </div>
      <ColumnCards columnId={column.id} columnName={column.name} empty={count === 0}>
        {cards.map((card) => (
          <CardTile
            key={card.id}
            title={card.title}
            state={card.state}
            face={cardFace(card, TIME_ZONE)}
          />
        ))}
      </ColumnCards>
    </section>
  );
}

function cardCountLabel(count: number, limit: number | null): string {
  const cards = `${count} ${count === 1 ? "card" : "cards"}`;
  return limit ? `${cards}, limit ${limit}` : cards;
}
