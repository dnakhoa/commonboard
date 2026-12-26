"use server";

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import { setReminderPreferences } from "@/server/settings";

export type ReminderPreferencesState = { reason: string | null };

export async function setReminderPreferencesAction(
  _previous: ReminderPreferencesState,
  form: FormData,
): Promise<ReminderPreferencesState> {
  try {
    await setReminderPreferences(
      await createRequestDb(),
      form.get("due") === "on",
      form.get("plan") === "on",
    );
    refresh();
    return { reason: null };
  } catch (error) {
    console.error("Saving reminder preferences failed", error);
    return { reason: "Couldn't save reminder preferences. Try again." };
  }
}
