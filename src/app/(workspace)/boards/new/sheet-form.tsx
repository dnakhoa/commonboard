"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { RowSelect } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { answered } from "@/lib/answered";
import { COLUMN_TYPE_ORDER, COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import { shortDay } from "@/lib/calendar/calendar";
import {
  askDayOrder,
  boardFromSheet,
  canBe,
  fieldFor,
  guessPlan,
  guessStatuses,
  ONE_ONLY,
  type Role,
  type Sheet,
  type SheetPlan,
  valuesIn,
} from "@/lib/csv/sheet-plan";
import { readDayText } from "@/lib/csv/sheet-values";
import { archiveBoardAction } from "../../b/[board]/board-edit-actions";
import { type MadeFromSheet, makeSheetBoardAction } from "./sheet-actions";
import { FirstCard, SmallBoard } from "./sheet-preview";
import "./sheet.css";

const PARTS: [Role, string][] = [
  ["title", "Card title"],
  ["column", "Board column"],
  ["due", "Due date"],
  ["start", "Start date"],
  ["notes", "Notes"],
  ["labels", "Labels"],
  ["checklist", "Checklist"],
];
const NEW_FIELDS: [Role, string][] = [
  ["text", "New field: text"],
  ["number", "New field: number"],
  ["date", "New field: date"],
  ["choice", "New field: choice"],
  ["link", "New field: link"],
  ["checkbox", "New field: checkbox"],
];

/** The most one request can carry, with room to spare. */
const MOST_BYTES = 3_500_000;

/** Whether people here write the day before the month: 24/12, not 12/24. */
function dayFirstHere(): boolean {
  const parts = new Intl.DateTimeFormat().formatToParts(new Date()).map((part) => part.type);
  return parts.indexOf("day") < parts.indexOf("month");
}

/**
 * A spreadsheet, checked before it becomes a board: what each of its columns turns into, what each
 * status means, and the few things only its owner can say. The board it would make shows beside it
 * and follows every change. Nothing is saved until the button is pressed.
 */
export function SheetForm({
  sheet,
  fileName,
  startName,
  onBack,
}: {
  sheet: Sheet;
  /** Null for cells that were pasted. */
  fileName: string | null;
  startName: string;
  onBack: () => void;
}) {
  const [plan, setPlan] = useState<SheetPlan>(() => guessPlan(sheet, dayFirstHere()));
  const [name, setName] = useState(startName);
  const [reason, setReason] = useState<string | null>(null);
  const [made, setMade] = useState<MadeFromSheet["board"]>(null);
  const [making, startMaking] = useTransition();
  const board = useMemo(() => boardFromSheet(sheet, plan), [sheet, plan]);
  const examples = useMemo(() => sheet.headings.map((_, at) => valuesIn(sheet, at)), [sheet]);

  const titleAt = plan.roles.indexOf("title");
  const statusAt = plan.roles.indexOf("column");
  const unclearDay = plan.roles.some((role) => role === "due" || role === "start" || role === "date") ? askDayOrder(sheet) : null;
  const questions = Number(unclearDay !== null) + Number(titleAt >= 0 && board.untitled.length > 0);
  const problem =
    titleAt < 0
      ? "Choose which column is the card title first."
      : board.cards.length === 0
        ? "There are no cards to make: every row's title is empty."
        : board.fields.length > 20
          ? "A board holds 20 fields. Leave a few columns out."
          : null;

  /** Only one column can be the title, say; the one that was goes back to what it looks like. */
  function become(at: number, role: Role) {
    setPlan((now) => {
      const roles = now.roles.map((each, i) => {
        if (i === at) return role;
        return each === role && ONE_ONLY.includes(role) ? fieldFor(sheet, i) : each;
      });
      return { ...now, roles, statuses: role === "column" ? guessStatuses(sheet, at) : now.statuses };
    });
  }

  function make() {
    const { columns, fields, cards } = board;
    const input = { name, icon: "🗂️", columns, fields, cards };
    if (new Blob([JSON.stringify(input)]).size > MOST_BYTES) {
      setReason("That's more writing than one board can take in at once. Leave out the longest column and try again.");
      return;
    }
    setReason(null);
    startMaking(async () => {
      const result = await answered(makeSheetBoardAction(input), { board: null });
      if (result.reason) setReason(result.reason);
      else setMade(result.board);
    });
  }

  function undo(id: string) {
    startMaking(async () => {
      const { reason: refused } = await answered(archiveBoardAction(id));
      if (refused) toast.error(refused);
      else setMade(null);
    });
  }

  if (made) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 px-4 py-24 text-center">
        <span aria-hidden="true" className="sheet-sprout relative">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="sheet-petal absolute" style={{ left: `${-26 + i * 34}px`, animationDelay: `${i * 0.35}s` }}>
              <PixelIcon name="petal" scale={2} />
            </span>
          ))}
          <PixelIcon name="sprout" scale={4} />
        </span>
        <h1 className="max-w-[24ch] text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-balance">{made.name} is ready</h1>
        <p className="max-w-[44ch] text-[15px] leading-6 text-ink-muted">
          {count(board.cards.length, "card")} {statusAt < 0 ? `in ${board.columns[0].name}` : `in ${count(board.columns.length, "column")}`}. Only you can see
          it until you share it.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Link href={made.href} className="flex h-11 items-center rounded-[10px] bg-accent px-5 text-[15px] font-medium text-on-accent hover:bg-accent-hover">
            Open the board
          </Link>
          <button
            type="button"
            disabled={making}
            onClick={() => undo(made.id)}
            className="flex h-11 items-center rounded-[10px] border border-line bg-surface px-4 text-[15px] font-medium text-ink hover:bg-soft disabled:opacity-70"
          >
            Undo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-[1120px] flex-col gap-7 px-4 pt-5 pb-10 md:px-12 md:pt-10">
      <div className="flex items-start gap-[14px]">
        <PixelIcon name="sheet" scale={2} className="mt-[2px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[28px] md:leading-[34px]">Start from a spreadsheet</h1>
          <p className="text-[15px] leading-6 text-ink-muted [overflow-wrap:anywhere]">
            {fileName ?? "The cells you pasted"}, {count(sheet.rows.length, "row")}. Check how {fileName ? "it was" : "they were"} read, then make the
            board.{fileName && " Your file stays as it is."}
          </p>
        </div>
      </div>

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-12">
        <div className={`flex flex-col gap-7 lg:sticky lg:top-6 lg:order-2 ${making ? "sheet-making" : ""}`}>
          <SmallBoard board={board} />
          {board.cards.length > 0 && <FirstCard board={board} row={firstRow(sheet, plan)} />}
        </div>

        <div className="flex min-w-0 flex-col gap-7">
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="sheet-name" className="text-[13px] font-medium">
              Name
            </label>
            <input
              id="sheet-name"
              required
              maxLength={80}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-11 max-w-[420px] rounded-[10px] border border-field-line bg-surface px-3 text-[16px] md:text-[15px]"
            />
          </div>

          {questions > 0 && (
            <div className="flex flex-col gap-4 rounded-2xl bg-sun-soft p-4">
              <h2 className="text-[15px] leading-5 font-semibold text-sun-ink">{questions === 1 ? "One thing to check" : "Two things to check"}</h2>
              {unclearDay && (
                <Question
                  asks={`Some days could be read two ways. What is ${unclearDay}?`}
                  answers={[longDay(unclearDay, true), longDay(unclearDay, false)]}
                  first={plan.dayFirst}
                  onAnswer={(first) => setPlan({ ...plan, dayFirst: first })}
                />
              )}
              {titleAt >= 0 && board.untitled.length > 0 && (
                <Question
                  asks={`${rowsText(board.untitled)} no “${sheet.headings[titleAt]}”.`}
                  answers={board.untitled.length === 1 ? ["Leave it out", "Bring it in as “No title”"] : ["Leave them out", "Bring them in as “No title”"]}
                  first={!plan.keepUntitled}
                  onAnswer={(first) => setPlan({ ...plan, keepUntitled: !first })}
                />
              )}
            </div>
          )}

          <Section title="What each column becomes" hint="A guess from the headings and what is in them. Change any of them.">
            {sheet.headings.map((heading, at) => {
              const role = plan.roles[at];
              return (
                <div
                  key={at}
                  className="grid items-center gap-x-3 gap-y-1 border-t border-line-soft py-[10px] sm:grid-cols-[minmax(0,1fr)_200px]"
                >
                  <span className={`flex min-w-0 flex-col transition-opacity duration-150 motion-reduce:transition-none ${role === "skip" ? "opacity-55" : ""}`}>
                    <span className="truncate text-[14px] leading-5 font-semibold">{heading}</span>
                    <span className="truncate text-[13px] leading-[18px] text-ink-muted">{examples[at].slice(0, 3).map((cell) => shown(cell, role, plan.dayFirst)).join(" · ") || "Empty"}</span>
                  </span>
                  <RowSelect
                    aria-label={`What ${heading} becomes`}
                    value={role}
                    onChange={(event) => become(at, event.target.value as Role)}
                    className="w-full"
                  >
                    {[...PARTS, ...NEW_FIELDS].map(([value, label]) => (
                      <option key={value} value={value} disabled={!canBe(value, examples[at].length)}>
                        {label}
                      </option>
                    ))}
                    <option value="skip">Leave it out</option>
                  </RowSelect>
                </div>
              );
            })}
          </Section>

          {statusAt >= 0 && (
            <Section title={`What each ${sheet.headings[statusAt].toLowerCase()} means`} hint="Each one becomes a column on the board.">
              {examples[statusAt].map((status) => {
                const type = plan.statuses[status.toLowerCase()] ?? "todo";
                return (
                  <div key={status} className="grid grid-cols-[minmax(0,1fr)_140px] items-center gap-3 border-t border-line-soft py-[10px] sm:grid-cols-[minmax(0,1fr)_200px]">
                    <span className="flex min-w-0 items-center gap-2 text-[14px] font-semibold">
                      <span
                        aria-hidden="true"
                        className="size-[10px] flex-none rounded-[4px] transition-colors duration-200 motion-reduce:transition-none"
                        style={{ background: COLUMN_TYPES[type].accent }}
                      />
                      <span className="truncate">{status}</span>
                    </span>
                    <RowSelect
                      aria-label={`What ${status} means`}
                      value={type}
                      onChange={(event) =>
                        setPlan({ ...plan, statuses: { ...plan.statuses, [status.toLowerCase()]: event.target.value as ColumnType } })
                      }
                      className="w-full"
                    >
                      {COLUMN_TYPE_ORDER.map((each) => (
                        <option key={each} value={each}>
                          {COLUMN_TYPES[each].label}
                        </option>
                      ))}
                    </RowSelect>
                  </div>
                );
              })}
            </Section>
          )}

          {board.inNotes.length > 0 && (
            <div className="flex flex-col gap-1 text-[13px] leading-[18px] text-ink-muted">
              <p>
                {board.inNotes.length === 1 ? "One cell doesn't" : `${board.inNotes.length} cells don't`} fit what {board.inNotes.length === 1 ? "its" : "their"} column
                becomes, so {board.inNotes.length === 1 ? "it goes" : "they go"} in the card&rsquo;s notes:
              </p>
              <ul className="flex flex-col">
                {board.inNotes.slice(0, 4).map((cell) => (
                  <li key={`${cell.row}-${cell.heading}`} className="truncate">
                    Row {cell.row}, {cell.heading}: “{cell.text}”
                  </li>
                ))}
                {board.inNotes.length > 4 && <li>and {board.inNotes.length - 4} more</li>}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {board.left > 0 && (
              <p className="text-[13px] leading-[18px] text-ink-muted">
                One file brings in up to 500 cards. The last {count(board.left, "row")} would stay behind.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={make}
                disabled={making || problem !== null || !name.trim()}
                className="flex h-11 items-center rounded-[10px] bg-accent px-5 text-[15px] font-medium text-on-accent hover:bg-accent-hover disabled:opacity-60"
              >
                {making ? "Making your board…" : problem ? "Make a board" : `Make a board with ${count(board.cards.length, "card")}`}
              </button>
              <button
                type="button"
                onClick={onBack}
                disabled={making}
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

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col">
      <h2 className="text-[15px] leading-5 font-semibold">{title}</h2>
      <p className="pt-[2px] pb-[10px] text-[13px] leading-[18px] text-ink-muted">{hint}</p>
      {children}
    </section>
  );
}

/** A question with two answers, one of them already picked. */
function Question({
  asks,
  answers,
  first,
  onAnswer,
}: {
  asks: string;
  answers: [string, string];
  first: boolean;
  onAnswer: (first: boolean) => void;
}) {
  return (
    <fieldset className="flex flex-col">
      <legend className="mb-2 text-[14px] leading-5">{asks}</legend>
      <div className="flex flex-wrap gap-2">
        {answers.map((answer, i) => {
          const picked = first === (i === 0);
          return (
            <label
              key={answer}
              className={`inline-flex h-11 cursor-pointer items-center rounded-full px-4 text-[13px] font-medium transition-[background-color,box-shadow] duration-150 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent motion-reduce:transition-none md:pointer-fine:h-9 ${picked ? "bg-surface shadow-[inset_0_0_0_2px_var(--color-accent)]" : "shadow-[inset_0_0_0_1px_var(--color-field-line)] hover:bg-surface/60"}`}
            >
              <input type="radio" name={asks} checked={picked} onChange={() => onAnswer(i === 0)} className="sr-only" />
              {answer}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const count = (n: number, thing: string) => `${n.toLocaleString("en-GB")} ${thing}${n === 1 ? "" : "s"}`;

/** "Row 17 has", "Rows 17 and 32 have", "Rows 3, 4 and 9 more have". */
function rowsText(rows: number[]): string {
  if (rows.length === 1) return `Row ${rows[0]} has`;
  if (rows.length === 2) return `Rows ${rows[0]} and ${rows[1]} have`;
  if (rows.length === 3) return `Rows ${rows[0]}, ${rows[1]} and ${rows[2]} have`;
  return `Rows ${rows[0]}, ${rows[1]} and ${rows.length - 2} more have`;
}

/** A cell as the board would show it: a day as "Thu 24 Dec". */
function shown(cell: string, role: Role, dayFirst: boolean): string {
  const day = role === "due" || role === "start" || role === "date" ? readDayText(cell, dayFirst) : null;
  return day ? shortDay(day) : cell;
}

/** "8 January", read whichever way round. */
function longDay(text: string, dayFirst: boolean): string {
  const day = readDayText(text, dayFirst);
  if (!day) return text;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** The row the first card comes from. */
function firstRow(sheet: Sheet, plan: SheetPlan): number {
  const at = plan.roles.indexOf("title");
  return (sheet.rows.find(({ cells }) => plan.keepUntitled || cells[at]) ?? sheet.rows[0]).number;
}
