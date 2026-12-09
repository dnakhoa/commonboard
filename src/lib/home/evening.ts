// Home plans the day in two parts: My Day (three things) and This evening (two small things).
// Which comes first follows the clock where the workspace is: from five in the afternoon the
// evening leads, as a big night card; before that the day does, with the evening small below it.

import { clockIn, EVENING_FROM } from "@/lib/calendar/clock";

export type PlanPart = "day" | "evening";

/** Home's two planning sections in the order they show at `now`. */
export function planOrder(now: Date, timeZone: string): [PlanPart, PlanPart] {
  return clockIn(now, timeZone).hour >= EVENING_FROM ? ["evening", "day"] : ["day", "evening"];
}
