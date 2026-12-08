"use server";

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import { createCard } from "@/server/cards";

export type QuickAddResult = { reason: string | null };

/** Adds a card at the foot of a column. A refusal comes back as words for the person. */
export async function quickAddCardAction(columnId: string, title: string): Promise<QuickAddResult> {
  try {
    await createCard(await createRequestDb(), columnId, title);
  } catch (error) {
    // The database writes its refusals (blank or long title, a column out of reach) for people.
    if (isRefusal(error)) return { reason: error.message };
    console.error("Quick add failed", error);
    return { reason: "Couldn't add the card. Try again." };
  }

  refresh(); // the board shows the new card
  return { reason: null };
}

function isRefusal(error: unknown): error is { message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "22023" || error.code === "P0002")
  );
}
