// Closing the day: the person sorts what is still open on today's My Day and This evening, says
// how the day felt and writes one line. The closing is theirs alone; row-level security keeps it
// from everyone else on their boards. Days are "YYYY-MM-DD" on the workspace's clock.

import { addDays } from "@/lib/calendar/calendar";
import type { Db } from "@/lib/supabase/db";
import { closedStreak, type Feeling } from "@/lib/home/close-day";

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
 * The cards in `workspaceId` the signed-in person (`me`) moved into a done column on `day`, in the
 * order they finished them. Read from card history, so a card someone else has moved on since
 * still counts. One they put back themselves doesn't.
 */
export async function listDoneToday(
  db: Db,
  workspaceId: string,
  day: string,
  me: string,
): Promise<{ id: string; title: string }[]> {
  const { data: finished, error } = await db.rpc("my_done_cards", { target_workspace: workspaceId, target_day: day });
  if (error) throw error;
  if (finished.length === 0) return [];

  const { data: moves, error: movesError } = await db
    .from("card_history")
    .select("card_id, to:board_columns!card_history_to_column_id_fkey(type)")
    .in("card_id", finished.map((card) => card.id))
    .eq("actor_id", me)
    .in("event", ["created", "moved", "move_undone"])
    // From early enough for the day to have begun in every time zone.
    .gte("happened_at", `${addDays(day, -1)}T00:00:00Z`)
    .order("id");
  if (movesError) throw movesError;
  const lastTo = new Map(moves.map((move) => [move.card_id, move.to?.type]));
  // A done column that has been removed since has no type, and what went there was finished.
  return finished.filter((card) => (lastTo.get(card.id) ?? "done") === "done");
}

/**
 * How many days in a row have a closing, up to `today`: the streak Home shows and Day closed
 * celebrates. Row-level security keeps it to the signed-in person's own closings.
 */
export async function readClosedStreak(db: Db, today: string): Promise<number> {
  const { data, error } = await db
    .from("day_closings")
    .select("closed_on")
    .order("closed_on", { ascending: false })
    .limit(400);
  if (error) throw error;
  return closedStreak(data.map((row) => row.closed_on), today);
}
