import { cache } from "react";
import { todayIn } from "@/lib/calendar/calendar";
import { readDayClosing } from "@/server/day-closings";
import { readSignedIn } from "./signed-in";

/**
 * Today on the workspace's clock and the signed-in person's closing of it (null while the day is
 * open), read once per request: Home's head and Home, and Close the day's head and page, share it.
 */
export const readMyClosing = cache(async () => {
  const { db, workspace } = await readSignedIn();
  // Read after the request's own data, so the day is this visit's, not prerendered.
  const now = new Date();
  const day = todayIn(now, workspace.timeZone);
  return { now, day, closing: await readDayClosing(db, day) };
});
