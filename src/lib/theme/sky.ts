// The sky behind the app follows the time of day where the workspace is: morning from 05:00,
// dusk from 17:00 and night from 20:00. Dark mode always shows the night sky (in CSS, not here).

export type Sky = "morning" | "dusk" | "night";

/** Which sky shows at `now` on the workspace's clock. */
export function skyFor(now: Date, timeZone: string): Sky {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  if (hour >= 5 && hour < 17) return "morning";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}
