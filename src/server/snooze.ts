import { addDays, todayIn } from "@/lib/calendar/calendar";
import type { Db } from "@/lib/supabase/db";
import { moveCard, setCardDue } from "./cards";
import { addSomedayColumn } from "./someday";

export const SNOOZE_CHOICES = [
  { id: "tomorrow", label: "Tomorrow" },
  { id: "next_week", label: "Next week" },
  { id: "someday", label: "Someday" },
] as const;

export type SnoozeChoice = (typeof SNOOZE_CHOICES)[number]["id"];
export type SnoozePrevious = { dueOn: string | null; columnId: string };

/**
 * Snoozes a card and returns enough prior state to undo it. Tomorrow and Next week move the due
 * day in the card's workspace; Someday uses the board's set-aside column and takes the due day off.
 */
export async function snoozeCard(db: Db, cardId: string, choice: SnoozeChoice): Promise<SnoozePrevious> {
  const { data: card, error } = await db
    .from("cards")
    .select("due_on, column_id, boards!inner(workspaces(time_zone))")
    .eq("id", cardId)
    .maybeSingle();
  if (error) throw error;
  if (!card) throw { code: "P0002", message: "That card isn't here any more." };
  const previous = { dueOn: card.due_on, columnId: card.column_id };

  if (choice === "someday") {
    await addSomedayColumn(db, cardId);
    await setCardDue(db, cardId, null);
  } else {
    const today = todayIn(new Date(), card.boards.workspaces.time_zone);
    await setCardDue(db, cardId, addDays(today, choice === "tomorrow" ? 1 : 7));
  }
  return previous;
}

/** Restores the due day and column saved by `snoozeCard`. */
export async function undoSnooze(db: Db, cardId: string, previous: SnoozePrevious): Promise<void> {
  const { data: card, error } = await db.from("cards").select("column_id").eq("id", cardId).maybeSingle();
  if (error) throw error;
  if (!card) throw { code: "P0002", message: "That card isn't here any more." };
  if (card.column_id !== previous.columnId) {
    await moveCard(db, cardId, { columnId: previous.columnId });
  }
  await setCardDue(db, cardId, previous.dueOn);
}
