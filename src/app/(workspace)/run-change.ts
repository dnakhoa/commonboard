import { refresh } from "next/cache";
import type { Db } from "@/lib/supabase/db";
import { isRefusal } from "@/lib/supabase/refusal";
import { createRequestDb } from "@/lib/supabase/server";

/** Why a change didn't happen, in words for the person; null when it did. */
export type ChangeResult = { reason: string | null };

/**
 * Runs one change for a server action: the database's refusal comes back as words, any other failure
 * as "Couldn't <what>. Try again.", and either way the page that is showing is read again.
 */
export async function runChange(what: string, change: (db: Db) => Promise<unknown>): Promise<ChangeResult> {
  try {
    await change(await createRequestDb());
    return { reason: null };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message };
    console.error(`${what} failed`, error);
    return { reason: `Couldn't ${what}. Try again.` };
  } finally {
    refresh();
  }
}
