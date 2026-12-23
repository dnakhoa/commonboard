"use server";

import { refresh } from "next/cache";
import { isDay } from "@/lib/calendar/calendar";
import type { Capture, CaptureRepeat } from "@/lib/home/capture";
import { createRequestDb } from "@/lib/supabase/server";
import { type Captured, captureCard } from "@/server/capture";
import { isRefusal } from "@/lib/supabase/refusal";

const REPEATS: CaptureRepeat[] = ["daily", "weekdays", "weekly"];

export type CaptureResult = { reason: string | null; captured: Captured | null };

/**
 * Home's quick add: adds the captured card to `columnId` and plans it (see `captureCard`). A
 * refusal of the card itself comes back as `reason`; what didn't happen after it was added comes
 * back in `captured.notes`. With `addSomedayColumn`, the person has answered the Someday question.
 */
export async function captureCardAction(
  columnId: string,
  capture: Capture,
  addSomedayColumn = false,
): Promise<CaptureResult> {
  const plan: Capture = {
    title: String(capture.title),
    pickFor: capture.pickFor === "day" || capture.pickFor === "evening" ? capture.pickFor : null,
    due: typeof capture.due === "string" && isDay(capture.due) ? capture.due : null,
    repeats: REPEATS.find((rule) => rule === capture.repeats) ?? null,
    someday: capture.someday === true,
    boardId: null, // The column says which board.
  };
  try {
    const captured = await captureCard(await createRequestDb(), columnId, plan, { addSomedayColumn });
    if (!captured.ask) refresh(); // Home and the board show the new card
    return { reason: null, captured };
  } catch (error) {
    // The database writes its refusals (blank or long title, a column out of reach) for people.
    if (isRefusal(error)) return { reason: error.message, captured: null };
    console.error("Capture failed", error);
    return { reason: "Couldn't add the card. Try again.", captured: null };
  }
}
