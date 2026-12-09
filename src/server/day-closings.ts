// Closing the day: the person sorts what is still open on today's My Day and This evening, says
// how the day felt and writes one line. The closing is theirs alone; row-level security keeps it
// from everyone else on their boards. Days are "YYYY-MM-DD" on the workspace's clock.

import type { Db } from "@/lib/supabase/db";
import type { Feeling } from "@/lib/home/close-day";
import type { Database } from "@/lib/supabase/database.types";

/** How the day felt, as stored. */
export type { Feeling };

/** What happens to one open card when the day closes. */
export type CloseChoice = "tomorrow" | "someday" | "let_go";

export type DayClosing = {
  day: string;
  feeling: Feeling | null;
  /** The person's one line, empty when they wrote none. */
  line: string;
  closedAt: string;
};

/**
 * Closes `day` for the signed-in person in one go: every choice applied and the closing recorded,
 * or nothing at all. Someday needs the card's board to have a Someday column already. Returns the
 * cards kept for tomorrow that did not fit its My Day (they stay where they are). Throws a refusal
 * written for people (22023): a card that isn't one of their picks that day, a day already
 * closed, a day other than today, or a line over 80 characters.
 */
export async function closeDay(
  db: Db,
  {
    day,
    choices,
    feeling,
    line,
  }: { day: string; choices: { card: string; choice: CloseChoice }[]; feeling: Feeling | null; line: string },
): Promise<{ didNotFit: string[] }> {
  const { data, error } = await db.rpc("close_day", {
    closing_day: day,
    choices,
    closing_feeling: feeling ?? undefined,
    closing_line: line,
  });
  if (error) throw error;
  return { didNotFit: data.map((row) => row.did_not_fit) };
}

/** The signed-in person's closing of `day`, or null while that day is open. */
export async function readDayClosing(db: Db, day: string): Promise<DayClosing | null> {
  const { data, error } = await db
    .from("day_closings")
    .select("closed_on, feeling, line, closed_at")
    .eq("closed_on", day)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { day: data.closed_on, feeling: data.feeling, line: data.line, closedAt: data.closed_at };
}

/** Opens `day` again for the signed-in person. The choices the closing applied stay applied. */
export async function reopenDay(db: Db, day: string): Promise<void> {
  const { error } = await db.rpc("reopen_day", { closing_day: day });
  if (error) throw error;
}

/**
 * The cards in `workspaceId` the signed-in person moved into a done column on `day`, in the
 * order they finished them. Read from card history, so a card moved on again still counts.
 */
export async function listDoneToday(db: Db, workspaceId: string, day: string): Promise<{ id: string; title: string }[]> {
  const { data, error } = await db.rpc("my_done_cards", { target_workspace: workspaceId, target_day: day });
  if (error) throw error;
  return data;
}
