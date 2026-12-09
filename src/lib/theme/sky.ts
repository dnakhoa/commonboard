// The sky behind the app follows the time of day where the workspace is: morning from 05:00,
// dusk from 17:00 and night from 20:00. Dark mode always shows the night sky (in CSS, not here).

import { clockIn, EVENING_FROM } from "@/lib/calendar/clock";

export type Sky = "morning" | "dusk" | "night";

/** Which sky shows at `now` on the workspace's clock. */
export function skyFor(now: Date, timeZone: string): Sky {
  const { hour } = clockIn(now, timeZone);
  if (hour >= 5 && hour < EVENING_FROM) return "morning";
  if (hour >= EVENING_FROM && hour < 20) return "dusk";
  return "night";
}
