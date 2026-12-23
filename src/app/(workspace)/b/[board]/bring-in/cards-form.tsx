"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { RowSelect } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { CellsInNotes, count, dayFirstHere, firstRow, isTooMuch, Section, SheetColumn, SheetQuestions } from "@/components/sheet/parts";
import { FirstCard, SmallBoard } from "@/components/sheet/preview";
import { answered } from "@/lib/answered";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { type BoardRole, type CardsPlan, cardsFromSheet, guessCardsPlan, guessColumns, leftOver, takesOne } from "@/lib/csv/sheet-cards";
import { canBe, type Sheet, valuesIn } from "@/lib/csv/sheet-plan";
import { archiveCardsAction } from "../actions";
import { bringInCardsAction } from "./actions";
import type { BringInBoard } from "./bring-in";
import { putSheetAway } from "./picked-sheet";

const PARTS: [BoardRole, string][] = [
  ["title", "Card title"],
  ["column", "Board column"],
  ["assignee", "Who has it"],
  ["due", "Due date"],
  ["start", "Start date"],
  ["notes", "Notes"],
  ["labels", "Labels"],
  ["checklist", "Checklist"],
];

/** How many cards one request takes off the board again. */
const AT_ONCE = 200;
const UNDO_MS = 15_000;

/**
 * A spreadsheet, checked before its rows go on a board: what each of its columns is there, which
 * column of the board each status means, and the few things only its owner can say. Where the cards
 * land shows beside it and follows every change.
 */
export function CardsForm({
  board,
  sheet,
  fileName,
  onBack,
}: {
  board: BringInBoard;
  sheet: Sheet;
  /** Null for cells that were pasted. */
  fileName: string | null;
  onBack: () => void;
}) {
  const router = useRouter();
  const [plan, setPlan] = useState<CardsPlan>(() => guessCardsPlan(sheet, board, dayFirstHere()));
  const [reason, setReason] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const read = useMemo(() => cardsFromSheet(sheet, plan, board), [sheet, plan, board]);
  const examples = useMemo(() => sheet.headings.map((_, at) => valuesIn(sheet, at)), [sheet]);

  const { cards } = read;
  const titleAt = plan.roles.indexOf("title");
  const statusAt = plan.roles.indexOf("column");
  const isDays = (role: BoardRole) =>
    role === "due" || role === "start" || board.fields.some((field) => field.type === "date" && role === `field:${field.id}`);
  const problem =
    titleAt < 0
      ? "Choose which column is the card title first."
      : cards.length > 0
        ? null
        : read.repeated.length > 0
          ? "Every row is on the board already."
          : "There are no cards to add: every row's title is empty.";

  /** Only one column can be the title, say; the one that was goes back to what it would have been. */
  function become(at: number, role: BoardRole) {
    setPlan((now) => {
      const roles = now.roles.map((each, i) => {
        if (i === at) return role;
        return each === role && takesOne(role) ? leftOver(sheet, i) : each;
      });
      return { ...now, roles, statuses: role === "column" ? guessColumns(sheet, at, board) : now.statuses };
    });
  }

  function add() {
    if (isTooMuch(cards)) {
      setReason("That's more writing than a board can take in at once. Leave out the longest column and try again.");
      return;
    }
    setReason(null);
    startAdding(async () => {
      const result = await answered(bringInCardsAction(board.id, cards), { cardIds: [] });
      if (result.reason) return setReason(result.reason);
      putSheetAway();
      router.push(board.path);
      toast(`${count(result.cardIds.length, "card")} added to ${board.name}`, {
        duration: UNDO_MS,
        action: { label: "Undo", onClick: () => void takeOff(result.cardIds) },
      });
    });
  }

  return (
    <div className="flex w-full max-w-[1120px] flex-col gap-7 px-4 pt-5 pb-10 md:px-12 md:pt-10">
      <div className="flex items-start gap-[14px]">
        <PixelIcon name="sheet" scale={2} className="mt-[2px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[28px] md:leading-[34px]">
            Bring cards into {board.name}
          </h1>
          <p className="text-[15px] leading-6 text-ink-muted [overflow-wrap:anywhere]">
            {fileName ?? "The cells you pasted"}, {count(sheet.rows.length, "row")}. Check how {fileName ? "it was" : "they were"} read, then add the
            cards.{fileName && " Your file stays as it is."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-12">
        <div className={`flex flex-col gap-7 lg:sticky lg:top-6 lg:order-2 ${adding ? "sheet-making" : ""}`}>
          <SmallBoard
            heading="Where the cards go"
            columns={board.columns}
            counts={board.columns.map((column) => cards.filter((card) => card.columnId === column.id).length)}
          />
          {cards.length > 0 && (
            <FirstCard
              card={cards[0]}
              column={board.columns.find((column) => column.id === cards[0].columnId) ?? board.columns[0]}
              row={firstRow(sheet, read, plan)}
              fields={board.fields}
              values={cards[0].fields ?? {}}
              colourOf={(name) => board.labels.find((label) => label.name.toLowerCase() === name.toLowerCase())?.colour}
              nameOf={(id) => {
                const person = board.people.find((one) => one.id === id);
                return person && (person.name ?? person.email);
              }}
            />
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-7">
          <SheetQuestions
            sheet={sheet}
            plan={plan}
            read={read}
            readsDays={plan.roles.some(isDays)}
            onAnswer={(answer) => setPlan({ ...plan, ...answer })}
          />

          <Section title="What each column is" hint="Matched by name. What the board has no place for can go in the notes.">
            {sheet.headings.map((heading, at) => {
              const role = plan.roles[at];
              return (
                <SheetColumn
                  key={at}
                  heading={heading}
                  examples={examples[at]}
                  days={isDays(role)}
                  dayFirst={plan.dayFirst}
                  leftOut={role === "skip"}
                >
                  <RowSelect
                    aria-label={`What ${heading} is`}
                    value={role}
                    onChange={(event) => become(at, event.target.value as BoardRole)}
                    className="w-full"
                  >
                    {PARTS.map(([value, label]) => (
                      <option key={value} value={value} disabled={value === "column" && !canBe("column", examples[at].length)}>
                        {label}
                      </option>
                    ))}
                    {board.fields.length > 0 && (
                      <optgroup label="This board's fields">
                        {board.fields.map((field) => (
                          <option key={field.id} value={`field:${field.id}`}>
                            {field.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="aside">A line in the notes</option>
                    <option value="skip">Leave it out</option>
                  </RowSelect>
                </SheetColumn>
              );
            })}
          </Section>

          {statusAt >= 0 ? (
            <Section title={`Where each ${sheet.headings[statusAt].toLowerCase()} goes`} hint={`The columns on ${board.name}.`}>
              {examples[statusAt].map((status) => {
                const columnId = plan.statuses[status.toLowerCase()] ?? plan.columnId;
                return (
                  <div key={status} className="grid grid-cols-[minmax(0,1fr)_140px] items-center gap-3 border-t border-line-soft py-[10px] sm:grid-cols-[minmax(0,1fr)_200px]">
                    <span className="flex min-w-0 items-center gap-2 text-[14px] font-semibold">
                      <Dot board={board} columnId={columnId} />
                      <span className="truncate">{status}</span>
                    </span>
                    <ColumnSelect
                      label={`Where ${status} goes`}
                      board={board}
                      columnId={columnId}
                      onPick={(id) => setPlan({ ...plan, statuses: { ...plan.statuses, [status.toLowerCase()]: id } })}
                    />
                  </div>
                );
              })}
            </Section>
          ) : (
            <Section title="Where they go" hint="Nothing in the file says, so they all go to one column.">
              <div className="flex items-center gap-2 border-t border-line-soft py-[10px]">
                <Dot board={board} columnId={plan.columnId} />
                <ColumnSelect label="Where the cards go" board={board} columnId={plan.columnId} onPick={(columnId) => setPlan({ ...plan, columnId })} />
              </div>
            </Section>
          )}

          <CellsInNotes cells={read.inNotes} />

          <div className="flex flex-col gap-3">
            {read.left > 0 && (
              <p className="text-[13px] leading-[18px] text-ink-muted">
                One file brings in up to 500 cards. The last {count(read.left, "row")} would stay behind.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={add}
                disabled={adding || problem !== null}
                className="flex h-11 items-center rounded-[10px] bg-accent px-5 text-[15px] font-medium text-on-accent hover:bg-accent-hover disabled:opacity-60"
              >
                {adding ? "Adding the cards…" : problem ? "Add the cards" : `Add ${count(cards.length, "card")}`}
              </button>
              <button
                type="button"
                onClick={onBack}
                disabled={adding}
                className="flex h-11 items-center rounded-[10px] px-3 text-[15px] font-medium text-ink-soft hover:bg-soft"
              >
                Back
              </button>
            </div>
            {(problem ?? reason) && (
              <p role={reason && !problem ? "alert" : "status"} className={`text-[13px] leading-[18px] ${reason && !problem ? "font-medium text-danger" : "text-ink-muted"}`}>
                {problem ?? reason}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Takes the cards off the board again, to its archive. */
async function takeOff(cardIds: string[]) {
  for (let at = 0; at < cardIds.length; at += AT_ONCE) {
    const { reason } = await answered(archiveCardsAction(cardIds.slice(at, at + AT_ONCE)));
    if (reason) return void toast.error(reason);
  }
  toast(`${count(cardIds.length, "card")} taken off again`);
}

function Dot({ board, columnId }: { board: BringInBoard; columnId: string }) {
  const column = board.columns.find((one) => one.id === columnId) ?? board.columns[0];
  return (
    <span
      aria-hidden="true"
      className="size-[10px] flex-none rounded-[4px] transition-colors duration-200 motion-reduce:transition-none"
      style={{ background: COLUMN_TYPES[column.type].accent }}
    />
  );
}

function ColumnSelect({
  label,
  board,
  columnId,
  onPick,
}: {
  label: string;
  board: BringInBoard;
  columnId: string;
  onPick: (columnId: string) => void;
}) {
  return (
    <RowSelect aria-label={label} value={columnId} onChange={(event) => onPick(event.target.value)} className="w-full max-w-[240px]">
      {board.columns.map((column) => (
        <option key={column.id} value={column.id}>
          {column.name}
        </option>
      ))}
    </RowSelect>
  );
}
