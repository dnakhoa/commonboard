// Repeating cards: how often they come back, what their last two weeks look like, and when a
// done one comes back. There is no streak count: the dots show the days, nothing adds them up.

import { addDays, shortDay } from "@/lib/calendar/calendar";

export type RepeatRule = "daily" | "weekdays" | "weekly";

/** How many of the days an "after" card was done its panel lists. */
export const LAST_DONE_DAYS = 5;

export const REPEAT_LABELS: Record<RepeatRule, string> = {
  daily: "Every day",
  weekdays: "Every weekday",
  weekly: "Every week",
};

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
 * it went into a done column; `anchor` is the day it was made, which a weekly card repeats on.
 */
export function repeatDots(
  rule: RepeatRule,
  doneDays: string[],
  today: string,
  anchor: string,
  doneToday: boolean,
): RepeatDot[] {
  const done = new Set(doneDays);
  return Array.from({ length: 14 }, (_, i) => {
    const day = addDays(today, i - 13);
    let kind: RepeatDot["kind"];
    if (day === today) kind = doneToday || done.has(day) ? "done" : "now";
    else if (done.has(day)) kind = "done";
    else if (day < anchor || !isRepeatDay(rule, day, anchor)) kind = "off";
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
