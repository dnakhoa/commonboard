// The cairn in Home's garden counts the day: its base stone always, and one more stone for each
// My Day card finished today, so a full day stands as the whole cairn.

import { todayIn } from "@/lib/calendar/calendar";

/** The stones the cairn can add to its base: one per My Day card, and My Day holds three. */
export const CAIRN_STONES = 3;

/**
 * How many stones stand on the base, given when each of today's My Day cards was finished (null
 * for one still open): those finished on `today` in the workspace's time zone, up to three.
 */
export function cairnStones(finishedAts: (string | null)[], today: string, timeZone: string): number {
  const done = finishedAts.filter((at) => at !== null && todayIn(new Date(at), timeZone) === today);
  return Math.min(CAIRN_STONES, done.length);
}
