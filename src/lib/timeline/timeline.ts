// A board's timeline: four weeks of days, each card a bar from its start day to its due day, a
// diamond on the day when it has only a due day, and a list of the cards with neither.

import { addDays, shortDay } from "@/lib/calendar/calendar";

export const TIMELINE_DAYS = 28;

export type TimelineMark =
  /** From `from` to `to` (day offsets into the window, `to` exclusive), cut at the window's edges. */
  | { kind: "bar"; from: number; to: number; cutStart: boolean; cutEnd: boolean }
  /** A due day only, at `at`. */
  | { kind: "diamond"; at: number }
  /** Dated, but nowhere in this window. */
  | { kind: "outside" };

/** Days between two "YYYY-MM-DD" days: 3 from the 9th to the 12th. */
function between(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Where a card with `startOn` and `dueOn` sits in the window that begins on `windowStart`. */
export function timelineMark(card: CardDays, windowStart: string): TimelineMark | null {
  const { startOn, dueOn } = card;
  if (!startOn && !dueOn) return null;
  if (!startOn) {
    const at = between(windowStart, dueOn!);
    return at >= 0 && at < TIMELINE_DAYS ? { kind: "diamond", at } : { kind: "outside" };
  }
  const first = between(windowStart, startOn);
  // A start after the due day is drawn as the single start day.
  const last = dueOn ? Math.max(first, between(windowStart, dueOn)) : first;
  if (last < 0 || first >= TIMELINE_DAYS) return { kind: "outside" };
  return {
    kind: "bar",
    from: Math.max(0, first),
    to: Math.min(TIMELINE_DAYS, last + 1),
    cutStart: first < 0,
    cutEnd: last >= TIMELINE_DAYS,
  };
}

/** The days a card starts and is due. */
export type CardDays = { startOn: string | null; dueOn: string | null };

/** What is held of a card on the timeline: all of it, or one of its ends. */
export type Grip = "all" | "start" | "due";

/**
 * The days a card has once `grip` has gone `by` days along. Neither end passes the other. A card
 * with only one of its days gets the other by having that end pulled out from it.
 */
export function daysAfter({ startOn, dueOn }: CardDays, grip: Grip, by: number): CardDays {
  const go = (day: string | null) => day && addDays(day, by);
  if (grip === "all") return { startOn: go(startOn), dueOn: go(dueOn) };
  if (grip === "start") {
    const to = go(startOn ?? dueOn);
    if (!to || !dueOn || to < dueOn) return { startOn: to, dueOn };
    return { startOn: startOn && dueOn, dueOn };
  }
  const to = go(dueOn ?? startOn);
  if (!to || !startOn || to > startOn) return { startOn, dueOn: to };
  return { startOn, dueOn: dueOn && startOn };
}

export function sameDays(a: CardDays, b: CardDays): boolean {
  return a.startOn === b.startOn && a.dueOn === b.dueOn;
}

/** "Mon 4 Jan to Fri 8 Jan", "Due Fri 8 Jan" or "Starts Mon 4 Jan". */
export function daysText({ startOn, dueOn }: CardDays): string {
  if (startOn && dueOn) return startOn === dueOn ? `On ${shortDay(dueOn)}` : `${shortDay(startOn)} to ${shortDay(dueOn)}`;
  return dueOn ? `Due ${shortDay(dueOn)}` : startOn ? `Starts ${shortDay(startOn)}` : "No dates";
}

/** The window's days, first to last. */
export function timelineDays(windowStart: string): string[] {
  return Array.from({ length: TIMELINE_DAYS }, (_, i) => addDays(windowStart, i));
}
