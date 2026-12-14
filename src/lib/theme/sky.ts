// The sky behind the app follows the time of day where the workspace is: morning from 05:00,
// dusk from 17:00 and night from 20:00. Dark mode always shows the night sky (in CSS, not here).
// The garden on Home's head keeps finer time: its light splits the morning sky into dawn (05:00
// to 08:00) and day.

import { clockIn, EVENING_FROM } from "@/lib/calendar/clock";

export type Sky = "morning" | "dusk" | "night";
export type Light = "dawn" | "day" | "dusk" | "night";

/** The garden's light at `now` on the workspace's clock. */
export function lightFor(now: Date, timeZone: string): Light {
  const { hour } = clockIn(now, timeZone);
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < EVENING_FROM) return "day";
  if (hour >= EVENING_FROM && hour < 20) return "dusk";
  return "night";
}

/** The sky a light stands under: dawn and day share the morning sky. */
export function skyOf(light: Light): Sky {
  return light === "dawn" || light === "day" ? "morning" : light;
}

/** Which sky shows at `now` on the workspace's clock. */
export function skyFor(now: Date, timeZone: string): Sky {
  return skyOf(lightFor(now, timeZone));
}
