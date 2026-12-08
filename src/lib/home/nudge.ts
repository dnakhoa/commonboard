// The nudge to close the day: one quiet line on Home's sky at the time the person picks, while the
// day is still open. Nothing is pushed or sent; "Not tonight" hides it until the next day.

import { clockTime } from "./close-day";

/** The times a person can pick for the nudge, on the workspace's clock. */
export const NUDGE_TIMES = ["20:30", "21:00", "21:30", "22:00"] as const;

/** The nudge's time ("21:30"), or null when the person wants no nudge. */
export type NudgeAt = (typeof NUDGE_TIMES)[number] | null;

/** The nudge time for someone who never picked one, as the database starts it. */
export const DEFAULT_NUDGE_AT: NudgeAt = "21:30";

/** The choices for "Nudge me at", in the order the select lists them. */
export const NUDGE_CHOICES: readonly { value: NudgeAt; label: string }[] = [
  { value: null, label: "No nudge" },
  ...NUDGE_TIMES.map((time) => ({ value: time, label: timeLabel(time) })),
];

/** The toast after the nudge time changes. */
export function nudgeSaid(nudgeAt: NudgeAt): string {
  return nudgeAt === null ? "No nudge. Close the day whenever you like." : `Home will nudge you at ${timeLabel(nudgeAt)}.`;
}

/** The nudge's first line: "It’s 9:30 pm", the time now on the workspace's clock. */
export function nudgeTitle(now: Date, timeZone: string): string {
  return `It’s ${clockTime(now, timeZone)}`;
}

/** Whether Home shows the nudge at `now`: from its time until midnight, while the day is open. */
export function nudgeShows(
  now: Date,
  timeZone: string,
  nudgeAt: NudgeAt,
  closedToday: boolean,
  dismissedToday: boolean,
): boolean {
  if (nudgeAt === null || closedToday || dismissedToday) return false;
  return minutesIn(now, timeZone) >= minutesOf(nudgeAt);
}

/** Minutes since midnight of `now` on the workspace's clock. */
function minutesIn(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone })
    .formatToParts(now);
  const part = (type: "hour" | "minute") => Number(parts.find((p) => p.type === type)?.value);
  return part("hour") * 60 + part("minute");
}

function minutesOf(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

/** "21:30" as people say it: "9:30 pm". */
function timeLabel(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}
