"use server";

// What Home's "Still open" strip changes. It returns the database's refusal as words for the
// person (null when it went through) and has whatever page is showing read again.

import { refresh } from "next/cache";
import { isRefusal } from "@/lib/supabase/refusal";
import { createRequestDb } from "@/lib/supabase/server";
import { type LeftOpenChoice, settleLeftOpen } from "@/server/my-day";

/**
 * Today or Let it go for cards left open on an earlier day, in order. `didNotFit` holds the cards
 * Today had no room for; they stay in the strip.
 */
export async function settleLeftOpenAction(
  choices: { card: string; choice: LeftOpenChoice }[],
): Promise<{ reason: string | null; didNotFit: string[] }> {
  try {
    const { didNotFit } = await settleLeftOpen(await createRequestDb(), choices);
    return { reason: null, didNotFit };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message, didNotFit: [] };
    console.error("settle left-open picks failed", error);
    return { reason: "Couldn't do that. Try again.", didNotFit: [] };
  } finally {
    refresh();
  }
}
