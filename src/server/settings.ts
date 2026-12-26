// A person's own settings, starting with the nudge time. Row-level security keeps each row to its
// owner; it changes only through `set_nudge_time`. Someone who never chose gets the default.

import { DEFAULT_NUDGE_AT, NUDGE_TIMES, type NudgeAt } from "@/lib/home/nudge";
import type { Db } from "@/lib/supabase/db";

export type MySettings = { nudgeAt: NudgeAt };
export type ReminderPreferences = { remindDue: boolean; remindPlan: boolean };

/** The signed-in person's settings, with the defaults for anything they never set. */
export async function readMySettings(db: Db): Promise<MySettings> {
  const { data, error } = await db.from("person_settings").select("nudge_at").maybeSingle();
  if (error) throw error;
  if (!data) return { nudgeAt: DEFAULT_NUDGE_AT };
  return { nudgeAt: asNudgeAt(data.nudge_at) };
}

/** Due and unfinished-plan reminder preferences, kept separate from the original nudge settings. */
export async function readReminderPreferences(db: Db): Promise<ReminderPreferences> {
  const { data, error } = await db.from("person_settings").select("remind_due, remind_plan").maybeSingle();
  if (error) throw error;
  return { remindDue: data?.remind_due ?? true, remindPlan: data?.remind_plan ?? true };
}

/**
 * Sets when Home nudges the signed-in person to close the day, or no nudge (null). Throws a
 * refusal written for people (22023) for any time but the four on offer.
 */
export async function setNudgeTime(db: Db, nudgeAt: NudgeAt): Promise<void> {
  // A null argument has to be sent as null, not left out, or the function can't be found.
  const { error } = await db.rpc("set_nudge_time", { nudge: nudgeAt as string });
  if (error) throw error;
}

/** Chooses whether due and unfinished-plan reminders are generated for the signed-in person. */
export async function setReminderPreferences(db: Db, remindDue: boolean, remindPlan: boolean): Promise<void> {
  const { error } = await db.rpc("set_reminder_preferences", {
    remind_due: remindDue,
    remind_plan: remindPlan,
  });
  if (error) throw error;
}

/** "21:30:00", as Postgres gives a time, as one of the nudge times. */
function asNudgeAt(time: string | null): NudgeAt {
  if (time === null) return null;
  return NUDGE_TIMES.find((t) => time.startsWith(t)) ?? DEFAULT_NUDGE_AT;
}
