// Repeating cards: how often they come back, what their last two weeks look like, and when a
// done one comes back. There is no streak count: the dots show the days, nothing adds them up.

import { addDays, shortDay } from "@/lib/calendar/calendar";

/** How a card repeats. "after" brings it back a set number of days after it was finished. */
export type RepeatRule = "daily" | "weekdays" | "weekly" | "after";

/** How many of the days an "after" card was done its panel lists. */
export const LAST_DONE_DAYS = 5;

/** The rules as the card panel's Repeats select offers them. */
export const REPEAT_LABELS: Record<RepeatRule, string> = {
  daily: "Every day",
  weekdays: "Every weekday",
  weekly: "Every week",
  after: "After it’s done…",
};

/** The days an "after" card may wait, and the quick picks its panel offers. */
export const AFTER_DAYS = { min: 1, max: 365, first: 7 } as const;
export const AFTER_QUICK_PICKS = [
  { days: 3, label: "3 days" },
  { days: 7, label: "A week" },
  { days: 14, label: "Two weeks" },
  { days: 30, label: "A month" },
] as const;

const AFTER_NAMES: Record<number, string> = { 1: "A day", 7: "A week", 14: "Two weeks", 30: "A month" };

const WEEKDAY_NAME = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });

/**
 * "Every weekday", or for an "after" card "5 days after done" / "A week after done". A weekly card
 * that is due on a day says which: "Every Friday".
 */
export function repeatText(rule: RepeatRule, days: number | null, due: string | null = null): string {
  if (rule === "weekly" && due) return `Every ${WEEKDAY_NAME.format(new Date(`${due}T00:00:00Z`))}`;
  if (rule !== "after") return REPEAT_LABELS[rule];
  const n = days ?? AFTER_DAYS.first;
  return `${AFTER_NAMES[n] ?? `${n} days`} after done`;
}

/**
 * When an "after" card is next back. While it isn't done it is ready now, and back `days` after
 * today once ticked ("Mon 14 Dec"); once done, its planned day ("Back tomorrow").
 */
export function afterNext(
  card: { days: number; comesBackOn: string | null },
  today: string,
): { ready: boolean; back: string } {
  if (card.comesBackOn) return { ready: false, back: backText(card.comesBackOn, today) };
  return { ready: true, back: shortDay(addDays(today, card.days)) };
}

/** One day in a repeating card's row of dots. */
export type RepeatDot = {
  day: string;
  /** done: done that day; miss: due and not done; off: not due that day; now: today, not done yet. */
  kind: "done" | "miss" | "off" | "now";
  /** "Mon 7 Dec: done", for people who can't see the dots. */
  label: string;
};

/** Whether a card repeating by `rule` is due on `day`. A weekly card is due on `anchor`'s weekday. */
export function isRepeatDay(rule: RepeatRule, day: string, anchor: string): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  if (rule === "daily") return true;
  if (rule === "weekdays") return weekday !== 0 && weekday !== 6;
  return weekday === new Date(`${anchor}T00:00:00Z`).getUTCDay();
}

/**
 * The last fourteen days of a repeating card, oldest first, ending today. `doneDays` are the days
 * it went into a done column. A weekly card repeats on the weekday it is due, or was made on when
 * it has no due day, and doing it in the week before that day counts: it was early, not missed.
 */
export function repeatDots(
  rule: RepeatRule,
  doneDays: string[],
  today: string,
  card: { made: string; due: string | null },
  doneToday: boolean,
): RepeatDot[] {
  const done = new Set(doneDays);
  const early = (day: string) => rule === "weekly" && doneDays.some((each) => each < day && each > addDays(day, -7));
  return Array.from({ length: 14 }, (_, i) => {
    const day = addDays(today, i - 13);
    let kind: RepeatDot["kind"];
    if (day === today) kind = doneToday || done.has(day) ? "done" : "now";
    else if (done.has(day)) kind = "done";
    else if (day < card.made || !isRepeatDay(rule, day, card.due ?? card.made) || early(day)) kind = "off";
    else kind = "miss";
    const said = { done: "done", miss: "not done", off: "not due", now: "today" }[kind];
    return { day, kind, label: `${shortDay(day)}: ${said}` };
  });
}

/** "Back tomorrow" or "Back Mon 14 Dec": when a done repeating card comes back. */
export function backText(comesBackOn: string, today: string): string {
  if (comesBackOn <= addDays(today, 1)) return "Back tomorrow";
  return `Back ${shortDay(comesBackOn)}`;
}
