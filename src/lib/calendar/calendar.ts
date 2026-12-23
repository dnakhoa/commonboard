// The calendar's days. A due date is a day on the calendar, not an instant, so days here are
// plain "2026-12-09" strings worked out in UTC, the frame they are parsed in. Only "today"
// depends on where the workspace is. Weeks start on Monday.

import type { ColumnType } from "@/lib/boards/column-types";
import { cardsText } from "@/lib/cards/card-moves";

export type CalendarView = "week" | "month";

/** What the calendar shows, read from its link: `?view=month&date=2026-12-01&board=PHD`. */
export type CalendarQuery = {
  view: CalendarView;
  /** The first day shown: a Monday for a week, the 1st for a month. */
  start: string;
  /** The code of the one board shown, or null for every board. */
  board: string | null;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Monday to Sunday, as the month grid's column heads. */
export const WEEKDAY_HEADS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** A real day written "YYYY-MM-DD", such as "2026-12-09" (and not "2026-02-30" or "2026-13-01"). */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toDate(value);
  // A month or day out of range makes no date at all; 30 February makes 2 March.
  return !Number.isNaN(date.getTime()) && toDay(date) === value;
}

/** The day it is at `now` where the workspace is. */
export function todayIn(now: Date, timeZone: string): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(day: string, days: number): string {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + days);
  return toDay(date);
}

/** The Monday of the week `day` is in. */
export function mondayOf(day: string): string {
  return addDays(day, -((toDate(day).getUTCDay() + 6) % 7));
}

/** The 1st of the month `day` is in. */
export function firstOfMonth(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** The 1st of the month `months` after the one `day` is in. */
export function addMonths(day: string, months: number): string {
  const date = toDate(firstOfMonth(day));
  date.setUTCMonth(date.getUTCMonth() + months);
  return toDay(date);
}

/** The seven days of the week starting on `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Whole weeks, Monday to Sunday, covering the month that starts on `first`. */
export function monthGrid(first: string): string[] {
  const start = mondayOf(first);
  const last = addDays(addMonths(first, 1), -1);
  const weeks = Math.ceil((daysBetween(start, last) + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
}

/** A day further from today than this could be taken for the same date in another year. */
const NEAR_DAYS = 300;

/** "Thu 10 Dec"; with `today` given, "Fri 10 Dec 2027" for a day most of a year away or more. */
export function shortDay(day: string, today?: string): string {
  const date = toDate(day);
  const year = today && Math.abs(daysBetween(today, day)) > NEAR_DAYS ? ` ${date.getUTCFullYear()}` : "";
  return `${WEEKDAYS[date.getUTCDay()].slice(0, 3)} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)}${year}`;
}

/** "3 Dec" for the day of `instant` in `timeZone`; "3 Dec 2025" when that is most of a year ago. */
export function dateIn(instant: string, timeZone: string, today?: string): string {
  return shortDay(todayIn(new Date(instant), timeZone), today).slice(4);
}

/** "Wednesday, 9 December". */
export function longDay(day: string): string {
  const date = toDate(day);
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "Wed": the weekday of `day`, short. */
export function weekdayOf(day: string): string {
  return WEEKDAYS[toDate(day).getUTCDay()].slice(0, 3);
}

/** "Wednesday": the weekday of `day`, in full. */
export function weekdayName(day: string): string {
  return WEEKDAYS[toDate(day).getUTCDay()];
}

/** The day of the month: 9 for "2026-12-09". */
export function dayNumber(day: string): number {
  return toDate(day).getUTCDate();
}

/** "December 2026". */
export function monthLabel(day: string): string {
  const date = toDate(day);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** "7 – 13 December 2026", "30 Nov – 6 Dec 2026" or "28 Dec 2026 – 3 Jan 2027". */
export function weekLabel(monday: string): string {
  const from = toDate(monday);
  const to = toDate(addDays(monday, 6));
  const [fromMonth, toMonth] = [MONTHS[from.getUTCMonth()], MONTHS[to.getUTCMonth()]];
  if (from.getUTCFullYear() !== to.getUTCFullYear()) {
    return `${from.getUTCDate()} ${fromMonth.slice(0, 3)} ${from.getUTCFullYear()} – ${to.getUTCDate()} ${toMonth.slice(0, 3)} ${to.getUTCFullYear()}`;
  }
  if (fromMonth !== toMonth) {
    return `${from.getUTCDate()} ${fromMonth.slice(0, 3)} – ${to.getUTCDate()} ${toMonth.slice(0, 3)} ${to.getUTCFullYear()}`;
  }
  return `${from.getUTCDate()} – ${to.getUTCDate()} ${toMonth} ${to.getUTCFullYear()}`;
}

/** What the calendar link asks for, with anything missing or malformed read as this week. */
export function readCalendarQuery(
  query: Record<string, string | string[] | undefined>,
  today: string,
): CalendarQuery {
  const one = (key: string) => {
    const value = query[key];
    return typeof value === "string" ? value : undefined;
  };
  const view: CalendarView = one("view") === "month" ? "month" : "week";
  const date = one("date");
  const day = date && isDay(date) ? date : today;
  const board = one("board")?.trim() || null;
  return { view, start: view === "month" ? firstOfMonth(day) : mondayOf(day), board };
}

/** The calendar's link for `query`, leaving out what is the default. */
export function calendarHref(query: CalendarQuery, today: string): string {
  const search = new URLSearchParams();
  if (query.view === "month") search.set("view", "month");
  const shown = query.view === "month" ? firstOfMonth(today) : mondayOf(today);
  if (query.start !== shown) search.set("date", query.start);
  if (query.board) search.set("board", query.board);
  const rest = search.toString();
  return rest ? `/calendar?${rest}` : "/calendar";
}

/** The days a card's ⋯ menu offers, from `today`: Today, Tomorrow, Next Monday and No date. */
export function dueChoices(today: string): { label: string; day: string | null }[] {
  return [
    { label: "Today", day: today },
    { label: "Tomorrow", day: addDays(today, 1) },
    { label: "Next Monday", day: addDays(mondayOf(today), 7) },
    { label: "No date", day: null },
  ];
}

/** An open card whose due day has passed. Finished and set-aside cards are never overdue. */
export function isOverdue(card: { dueOn: string | null; column: { type: ColumnType } }, today: string): boolean {
  return card.dueOn !== null && card.dueOn < today && OPEN.has(card.column.type);
}

const OPEN = new Set<ColumnType>(["todo", "doing", "waiting"]);

/** The order cards sit in on a day: what's in hand first, history last. */
const DAY_ORDER: Record<ColumnType, number> = { doing: 0, waiting: 1, todo: 2, done: 3, set_aside: 4 };

/**
 * The cards due on each day, keyed by day, each day's cards in hand first (doing, waiting, to do,
 * then done and set aside), otherwise in the order given. Cards with no due day are left out.
 */
export function cardsByDay<T extends { dueOn: string | null; column: { type: ColumnType } }>(
  cards: T[],
): Map<string, T[]> {
  const dated = cards.filter((card) => card.dueOn !== null);
  const ordered = dated.toSorted((a, b) => DAY_ORDER[a.column.type] - DAY_ORDER[b.column.type]);
  return Map.groupBy(ordered, (card) => card.dueOn as string);
}

/** The open cards that have no due day, in the order given. */
export function undatedCards<T extends { dueOn: string | null; column: { type: ColumnType } }>(cards: T[]): T[] {
  return cards.filter((card) => card.dueOn === null && OPEN.has(card.column.type));
}

/** The toast after a card gets another day: "Moved “Pay rent” to Sat 12 Dec", or took it off. */
export function dueText(title: string, day: string | null): string {
  const card = cardsText([title]);
  return day ? `Moved ${card} to ${shortDay(day)}` : `Took the date off ${card}`;
}
