// Home plans the day in two parts: My Day (three things) and This evening (two small things).
// Which comes first follows the clock where the workspace is: from five in the afternoon the
// evening leads, as a big night card; before that the day does, with the evening small below it.

export type PlanPart = "day" | "evening";

/** The hour, on the workspace's clock, from which This evening comes first. */
export const EVENING_FROM = 17;

/** The hour of `now` (0 to 23) on the workspace's clock. */
export function hourIn(now: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
}

/** Home's two planning sections in the order they show at `now`. */
export function planOrder(now: Date, timeZone: string): [PlanPart, PlanPart] {
  return hourIn(now, timeZone) >= EVENING_FROM ? ["evening", "day"] : ["day", "evening"];
}
