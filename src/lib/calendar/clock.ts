// The time on the workspace's clock. Home, the sky and the nudge all read the time where the
// workspace is, never where the server or the computer is.

/**
 * The hour, on the workspace's clock, at which the day turns to evening: the dusk sky, This
 * evening leading Home, the evening greeting and the Close the day link all start here.
 */
export const EVENING_FROM = 17;

/** The time of `now` on the workspace's clock: the hour (0 to 23), the minute, and minutes since midnight. */
export function clockIn(now: Date, timeZone: string): { hour: number; minute: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone })
    .formatToParts(now);
  const part = (type: "hour" | "minute") => Number(parts.find((p) => p.type === type)?.value);
  const hour = part("hour");
  const minute = part("minute");
  return { hour, minute, minutes: hour * 60 + minute };
}
