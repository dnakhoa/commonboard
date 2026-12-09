"use server";

// What Close the day and Day closed change. Each returns the database's refusal as words for the
// person (null when it went through) and has whatever page is showing read again.

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import { type CloseChoice, closeDay, type Feeling, reopenDay } from "@/server/day-closings";

/**
 * Applies every choice and records the closing, all at once. `didNotFit` holds the ids of the
 * cards kept for tomorrow that its My Day had no room for; they stay where they are.
 */
export async function closeDayAction(
  day: string,
  choices: { card: string; choice: CloseChoice }[],
  feeling: Feeling | null,
  line: string,
): Promise<{ reason: string | null; didNotFit: string[] }> {
  try {
    const { didNotFit } = await closeDay(await createRequestDb(), { day, choices, feeling, line });
    return { reason: null, didNotFit };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message, didNotFit: [] };
    console.error("close the day failed", error);
    return { reason: "Couldn't close the day. Try again.", didNotFit: [] };
  } finally {
    refresh();
  }
}

/** "Open the day again": the closing goes; the choices it applied stay. */
export async function reopenDayAction(day: string): Promise<{ reason: string | null }> {
  try {
    await reopenDay(await createRequestDb(), day);
    return { reason: null };
  } catch (error) {
    console.error("open the day again failed", error);
    return { reason: "Couldn't open the day again. Try again." };
  } finally {
    refresh();
  }
}

function isRefusal(error: unknown): error is { message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "22023" || error.code === "P0002")
  );
}
