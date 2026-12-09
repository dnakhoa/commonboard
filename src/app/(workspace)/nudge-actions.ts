"use server";

import { refresh } from "next/cache";
import type { NudgeAt } from "@/lib/home/nudge";
import { isRefusal } from "@/lib/supabase/refusal";
import { createRequestDb } from "@/lib/supabase/server";
import { setNudgeTime } from "@/server/settings";

/**
 * Sets when Home nudges the person to close the day, or no nudge (null). Returns the database's
 * refusal as words for the person, or null when it went through.
 */
export async function setNudgeTimeAction(nudgeAt: NudgeAt): Promise<{ reason: string | null }> {
  try {
    await setNudgeTime(await createRequestDb(), nudgeAt);
    return { reason: null };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message };
    console.error("setting the nudge time failed", error);
    return { reason: "Couldn't change the nudge. Try again." };
  } finally {
    refresh();
  }
}
