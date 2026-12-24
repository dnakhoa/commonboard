"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { MAX_IMPORT_CARDS } from "@/lib/csv/board-csv";
import { isRefusal } from "@/lib/supabase/refusal";
import { createRequestDb } from "@/lib/supabase/server";
import { importCards } from "@/server/csv";

// The shape only: whether a column is on the board, or a day is a day, is the database's to say.
const CARDS = z
  .array(
    z.object({
      title: z.string(),
      notes: z.string().optional(),
      columnId: z.uuid(),
      startOn: z.string().optional(),
      dueOn: z.string().optional(),
      assigneeId: z.uuid().optional(),
      labels: z.array(z.string()).max(50).optional(),
      checklist: z.array(z.object({ text: z.string(), done: z.boolean() })).max(50).optional(),
      fields: z.record(z.uuid(), z.union([z.string(), z.number(), z.literal(true)])).optional(),
    }),
  )
  .min(1)
  .max(MAX_IMPORT_CARDS);

export type BroughtIn = { cardIds: string[]; reason: string | null };

/** Puts the cards of a spreadsheet that has been checked on the screen on a board, all of them or none. */
export async function bringInCardsAction(boardId: string, input: z.input<typeof CARDS>): Promise<BroughtIn> {
  const read = CARDS.safeParse(input);
  if (!read.success) {
    console.error("a spreadsheet's cards came in an unexpected shape", z.prettifyError(read.error));
    return { cardIds: [], reason: "Something in this file couldn't be read. Choose it again and try once more." };
  }
  try {
    const cardIds = await importCards(await createRequestDb(), boardId, read.data);
    refresh(); // the sidebar counts the board's cards
    return { cardIds, reason: null };
  } catch (error) {
    if (isRefusal(error)) return { cardIds: [], reason: error.message };
    console.error("bringing a spreadsheet's cards in failed", error);
    return { cardIds: [], reason: "Couldn't bring the cards in. Try again." };
  }
}
