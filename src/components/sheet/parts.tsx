"use client";

import type { ReactNode } from "react";
import { shortDay } from "@/lib/calendar/calendar";
import { askDayOrder, type Sheet, type SheetCards } from "@/lib/csv/sheet-plan";
import { readDayText } from "@/lib/csv/sheet-values";

// What checking a spreadsheet looks like, whether it becomes a board or goes on one.

/** The most one request can carry, with room to spare. */
const MOST_BYTES = 3_500_000;

/** Whether this is more than one request can carry. */
export const isTooMuch = (input: unknown) => new Blob([JSON.stringify(input)]).size > MOST_BYTES;

/** Whether people here write the day before the month: 24/12, not 12/24. */
export function dayFirstHere(): boolean {
  const parts = new Intl.DateTimeFormat().formatToParts(new Date()).map((part) => part.type);
  return parts.indexOf("day") < parts.indexOf("month");
}

export const count = (n: number, thing: string) => `${n.toLocaleString("en-GB")} ${thing}${n === 1 ? "" : "s"}`;

export function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="flex flex-col">
      <h2 className="text-[15px] leading-5 font-semibold">{title}</h2>
      <p className="pt-[2px] pb-[10px] text-[13px] leading-[18px] text-ink-muted">{hint}</p>
      {children}
    </section>
  );
}

/** A column of the file, some of what is in it, and what it becomes. */
export function SheetColumn({
  heading,
  examples,
  days,
  dayFirst,
  leftOut,
  children,
}: {
  heading: string;
  examples: string[];
  /** Whether its cells are read as days, and so shown as one: "Thu 24 Dec". */
  days: boolean;
  dayFirst: boolean;
  leftOut: boolean;
  children: ReactNode;
}) {
  const shown = examples.slice(0, 3).map((cell) => {
    const day = days ? readDayText(cell, dayFirst) : null;
    return day ? shortDay(day) : cell;
  });
  return (
    <div className="grid items-center gap-x-3 gap-y-1 border-t border-line-soft py-[10px] sm:grid-cols-[minmax(0,1fr)_200px]">
      <span className={`flex min-w-0 flex-col transition-opacity duration-150 motion-reduce:transition-none ${leftOut ? "opacity-55" : ""}`}>
        <span className="truncate text-[14px] leading-5 font-semibold">{heading}</span>
        <span className="truncate text-[13px] leading-[18px] text-ink-muted">{shown.join(" · ") || "Empty"}</span>
      </span>
      {children}
    </div>
  );
}

const NUMBERS = ["", "One thing", "Two things", "Three things"];

type Answers = { dayFirst: boolean; keepUntitled: boolean; keepRepeated?: boolean };

/** The few things only the file's owner can say, each with a first answer picked. Nothing when there are none. */
export function SheetQuestions({
  sheet,
  plan,
  read,
  readsDays,
  onAnswer,
}: {
  sheet: Sheet;
  plan: Answers & { roles: readonly string[] };
  read: Pick<SheetCards<unknown>, "untitled" | "repeated">;
  /** Whether any column is read as days. */
  readsDays: boolean;
  onAnswer: (answer: Partial<Answers>) => void;
}) {
  const titleAt = plan.roles.indexOf("title");
  const unclearDay = readsDays ? askDayOrder(sheet) : null;
  const untitled = titleAt < 0 ? [] : read.untitled;
  const { repeated } = read;
  const them = (rows: number[]) => (rows.length === 1 ? "it" : "them");
  const questions = [unclearDay !== null, untitled.length > 0, repeated.length > 0].filter(Boolean).length;
  if (questions === 0) return null;
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-sun-soft p-4">
      <h2 className="text-[15px] leading-5 font-semibold text-sun-ink">{NUMBERS[questions]} to check</h2>
      {unclearDay && (
        <Question
          asks={`Some days could be read two ways. What is ${unclearDay}?`}
          answers={[longDay(unclearDay, true), longDay(unclearDay, false)]}
          first={plan.dayFirst}
          onAnswer={(first) => onAnswer({ dayFirst: first })}
        />
      )}
      {untitled.length > 0 && (
        <Question
          asks={`${rowsText(untitled)} ${untitled.length === 1 ? "has" : "have"} no “${sheet.headings[titleAt]}”.`}
          answers={[`Leave ${them(untitled)} out`, `Bring ${them(untitled)} in as “No title”`]}
          first={!plan.keepUntitled}
          onAnswer={(first) => onAnswer({ keepUntitled: !first })}
        />
      )}
      {repeated.length > 0 && (
        <Question
          asks={`The board has ${repeated.length === 1 ? "a card" : "cards"} with the same title as ${rowsText(repeated).replace("Row", "row")}.`}
          answers={[`Leave ${them(repeated)} out`, `Bring ${them(repeated)} in again`]}
          first={!plan.keepRepeated}
          onAnswer={(first) => onAnswer({ keepRepeated: !first })}
        />
      )}
    </div>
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

/** The cells that don't fit what their column became, and where they go instead. */
export function CellsInNotes({ cells }: { cells: SheetCards<unknown>["inNotes"] }) {
  if (cells.length === 0) return null;
  const one = cells.length === 1;
  return (
    <div className="flex flex-col gap-1 text-[13px] leading-[18px] text-ink-muted">
      <p>
        {one ? "One cell doesn't" : `${cells.length} cells don't`} fit what {one ? "its" : "their"} column becomes, so {one ? "it goes" : "they go"} in the
        card&rsquo;s notes:
      </p>
      <ul className="flex flex-col">
        {cells.slice(0, 4).map((cell) => (
          <li key={`${cell.row}-${cell.heading}`} className="truncate">
            Row {cell.row}, {cell.heading}: “{cell.text}”
          </li>
        ))}
        {cells.length > 4 && <li>and {cells.length - 4} more</li>}
      </ul>
    </div>
  );
}

/** "Row 17", "Rows 17 and 32", "Rows 3, 4 and 9 more". */
function rowsText(rows: number[]): string {
  if (rows.length === 1) return `Row ${rows[0]}`;
  if (rows.length === 2) return `Rows ${rows[0]} and ${rows[1]}`;
  if (rows.length === 3) return `Rows ${rows[0]}, ${rows[1]} and ${rows[2]}`;
  return `Rows ${rows[0]}, ${rows[1]} and ${rows.length - 2} more`;
}

/** "8 January", read whichever way round. */
function longDay(text: string, dayFirst: boolean): string {
  const day = readDayText(text, dayFirst);
  if (!day) return text;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** The number of the row the first card comes from: the first that isn't left out. */
export function firstRow(sheet: Sheet, read: Pick<SheetCards<unknown>, "untitled" | "repeated">, plan: Answers): number {
  const out = new Set([...(plan.keepUntitled ? [] : read.untitled), ...(plan.keepRepeated ? [] : read.repeated)]);
  return (sheet.rows.find(({ number }) => !out.has(number)) ?? sheet.rows[0]).number;
}
