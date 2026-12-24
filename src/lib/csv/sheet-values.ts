// What a cell of somebody's spreadsheet says, when it may be written any of the ways people write a
// day or a number. One cell can be read two ways; the rest of the file usually settles it.

import { isDay, todayIn } from "@/lib/calendar/calendar";

/** Cells people leave as good as empty. */
export function isBlankCell(cell: string): boolean {
  return /^(?:|[-–—.?]+|n\/?a|#n\/a|none|null|tbc|tbd)$/i.test(cell);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const WEEKDAY = "(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?,?\\s+)?";
// A time after the day ("T09:30", " 09:30 AM") is dropped: a card is due on a day.
const TIME = "(?:[T,\\s]+\\d{1,2}[:.]\\d{2}.*)?";
const YEAR_FIRST = new RegExp(`^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})${TIME}$`, "i");
const NUMBERS = new RegExp(`^${WEEKDAY}(\\d{1,2})[-/. ](\\d{1,2})[-/. ](\\d{4}|\\d{2})${TIME}$`, "i");
const DAY_MONTH = new RegExp(`^${WEEKDAY}(\\d{1,2})(?:st|nd|rd|th)?[-/ ]+(?:of )?${MONTH}[-/, ]+(\\d{4}|\\d{2})${TIME}$`, "i");
const MONTH_DAY = new RegExp(`^${WEEKDAY}${MONTH}[-/ ]+(\\d{1,2})(?:st|nd|rd|th)?[-/, ]+(\\d{4}|\\d{2})${TIME}$`, "i");

/** "24/12/2026", "24 Dec 26" or "Dec 24, 2026" as "2026-12-24"; null when it isn't a day. */
export function readDayText(text: string, dayFirst: boolean): string | null {
  const yearFirst = YEAR_FIRST.exec(text);
  if (yearFirst) return dayFrom(yearFirst[1], Number(yearFirst[2]), yearFirst[3]);
  const named = DAY_MONTH.exec(text);
  if (named) return dayFrom(named[3], monthOf(named[2]), named[1]);
  const american = MONTH_DAY.exec(text);
  if (american) return dayFrom(american[3], monthOf(american[1]), american[2]);
  const numbers = NUMBERS.exec(text);
  if (!numbers) return null;
  const [, first, second, year] = numbers;
  return dayFirst ? dayFrom(year, Number(second), first) : dayFrom(year, Number(first), second);
}

const MOMENT = /^\d{4}-\d\d-\d\dT(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/;

/**
 * A moment as another app writes it ("2026-12-24T22:00:00Z") as the day and time it was in
 * `timeZone` ("2026-12-25 11:00"); any other cell as it is. Midnight is left too: that is how many
 * apps write a day that has no time.
 */
export function momentIn(cell: string, timeZone: string): string {
  const time = MOMENT.exec(cell)?.[1];
  const at = new Date(cell);
  if (!time || time === "00:00" || Number.isNaN(at.getTime())) return cell;
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  return `${todayIn(at, timeZone)} ${clock.format(at)}`;
}

const monthOf = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

function dayFrom(year: string, month: number, day: string): string | null {
  const text = [year.length === 2 ? `20${year}` : year, String(month).padStart(2, "0"), day.padStart(2, "0")].join("-");
  return isDay(text) ? text : null;
}

/** Which way round days like 08/01/2027 are, and one of them to ask about when the file doesn't say. */
export type DayOrder = { dayFirst: boolean | null; example: string | null };

/** Looks for a day that can only be read one way: 24/12 has the day first, 12/24 the month. */
export function dayOrder(cells: readonly string[]): DayOrder {
  let example: string | null = null;
  for (const cell of cells) {
    const [, first, second] = NUMBERS.exec(cell) ?? [];
    if (!first || first === second) continue;
    if (Number(first) > 12 && Number(second) <= 12) return { dayFirst: true, example: null };
    if (Number(second) > 12 && Number(first) <= 12) return { dayFirst: false, example: null };
    example ??= cell;
  }
  return { dayFirst: null, example };
}

const MONEY = /[$€£¥₹₫₱฿]|^(?:nzd|aud|usd|vnd|eur|gbp)|(?:nzd|aud|usd|vnd|eur|gbp|đ)$/gi;
/** The most digits a number keeps exactly. */
const MOST_DIGITS = 15;

/** A number without its currency, or the spaces and apostrophes some people put between thousands. */
function bare(text: string): string {
  return text
    .replace(MONEY, "")
    .trim()
    .replace(/^([+-])\s+/, "$1")
    .replace(/(\d)[\s'’](?=\d{3}(?!\d))/g, "$1");
}

/**
 * Whether a column writes a thousand and a half as 1.000,5 rather than 1,000.5. Only a number that
 * can't be read the other way says so.
 */
export function usesCommaDecimals(cells: readonly string[]): boolean {
  return cells.some((cell) => /^[+-]?(?:\d{1,3}(?:\.\d{3}){2,}|\d{1,3}(?:\.\d{3})+,\d+|\d+,(?:\d{1,2}|\d{4,}))$/.test(bare(cell)));
}

/**
 * "$2,400", "2 400" or "(12.50)" as a number; null when it isn't one. Text a number would change is
 * no number either: a phone number or a postcode that starts with 0, or a reference too long to keep
 * every digit of. A percentage is left as text.
 */
export function readNumberText(text: string, commaDecimals: boolean): number | null {
  const owed = /^\((.+)\)$/.exec(bare(text));
  const clean = owed ? `-${owed[1]}` : bare(text);
  const plain = commaDecimals
    ? /^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/.test(clean) && clean.replaceAll(".", "").replace(",", ".")
    : /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d*)(?:\.\d+)?$/.test(clean) && clean.replaceAll(",", "");
  if (!plain || !/\d/.test(plain) || /^[+-]?0\d/.test(plain)) return null;
  return plain.replace(/\D/g, "").length > MOST_DIGITS ? null : Number(plain);
}

/** Digits that stand for something, like a phone number, and don't count anything. */
export function isCode(cell: string): boolean {
  return /^\+?[\d\s]+$/.test(cell) && readNumberText(cell, false) === null;
}
