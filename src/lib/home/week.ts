// Home's Friday look-back: what the person finished this week, Monday to today, by day. It lists
// the cards; it never counts them.

import { addDays, longDay, mondayOf } from "@/lib/calendar/calendar";

/** Whether the look-back shows on `today`: Friday, and through the weekend. */
export function isLookBackDay(today: string): boolean {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  return weekday === 5 || weekday === 6 || weekday === 0;
}

/**
 * The days from this week's Monday to `today` on which something was finished, each with what,
 * in the order it was finished. `timeZone` decides which day an instant falls on.
 */
export function weekLookBack<T extends { finishedAt: string | null }>(
  cards: T[],
  today: string,
  timeZone: string,
): { day: string; name: string; cards: T[] }[] {
  const monday = mondayOf(today);
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const days: { day: string; name: string; cards: T[] }[] = [];
  for (let day = monday; day <= today; day = addDays(day, 1)) {
    const finished = cards
      .filter((card) => card.finishedAt && format.format(new Date(card.finishedAt)) === day)
      .toSorted((a, b) => Date.parse(a.finishedAt!) - Date.parse(b.finishedAt!));
    if (finished.length > 0) days.push({ day, name: longDay(day).split(",")[0], cards: finished });
  }
  return days;
}
