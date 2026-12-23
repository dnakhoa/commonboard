// What Home says: a greeting in the workspace's own day, and the person's cards grouped by what
// their columns mean, so the page answers "what am I doing, and what's next?".

import type { ColumnType } from "@/lib/boards/column-types";
import { clockIn, EVENING_FROM } from "@/lib/calendar/clock";

const UP_NEXT = 4;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Before this hour the greeting is "Quiet hours" (prototype approved 15 Dec 2026). */
const QUIET_UNTIL = 5;

/**
 * "Tuesday 8 December" and "Good evening, Khoa", read on the workspace's clock. The evening
 * starts when This evening comes first on Home; from midnight to five it is "Quiet hours".
 */
export function greeting(now: Date, timeZone: string, name: string | null) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(now);
  const { hour } = clockIn(now, timeZone);
  const time = hour < 12 ? "morning" : hour < EVENING_FROM ? "afternoon" : "evening";
  const good = name ? `Good ${time}, ${name}` : `Good ${time}`;
  return {
    day: `${part({ weekday: "long" })} ${part({ day: "numeric", month: "long" })}`,
    // Past midnight and before five it is neither morning nor still evening.
    hello: hour < QUIET_UNTIL ? "Quiet hours" : good,
  };
}

type Groupable = { finishedAt: string | null; assigneeId?: string | null; column: { type: ColumnType } };

/**
 * The cards in doing and waiting columns, the first few to do (in board order), and what was
 * finished in the last seven days, newest first. Set-aside cards appear nowhere. Given `me`, a card
 * someone else is doing, or waiting on, is theirs to follow and left out; one nobody has stays.
 */
export function todaySections<T extends Groupable>(cards: T[], now: Date, me?: string) {
  const of = (type: ColumnType) => cards.filter((card) => card.column.type === type);
  const inHand = (type: ColumnType) =>
    of(type).filter((card) => !card.assigneeId || me === undefined || card.assigneeId === me);
  const toDo = of("todo");
  const since = now.getTime() - WEEK_MS;
  return {
    doing: inHand("doing"),
    waiting: inHand("waiting"),
    upNext: toDo.slice(0, UP_NEXT),
    toDoCount: toDo.length,
    doneThisWeek: of("done")
      .filter((card) => card.finishedAt !== null && Date.parse(card.finishedAt) >= since)
      .toSorted((a, b) => Date.parse(b.finishedAt!) - Date.parse(a.finishedAt!)),
  };
}
