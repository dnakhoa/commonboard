// My Day: up to three cards a person picks to do today, and This evening: up to two small things
// for after work. Each pick is the person's own and lasts the day it was made for, in the time
// zone of the card's workspace; the next morning starts empty. Picks of a day left unclosed are
// offered back on Home for a week (listLeftOpenPicks, settleLeftOpen).

import { addDays, mondayOf } from "@/lib/calendar/calendar";
import { LEFT_OPEN_DAYS, type LeftOpenPick } from "@/lib/home/left-open";
import { sumEstimates } from "@/lib/home/estimates";
import type { Db } from "@/lib/supabase/db";
import type { Database } from "@/lib/supabase/database.types";

/** The part of the day a pick is for: My Day ("day") or This evening ("evening"). */
export type MyDayPart = Database["public"]["Enums"]["my_day_part"];

/** How many cards My Day holds. The database refuses a fourth with this many in the message. */
export const MY_DAY_SIZE = 3;

/** How many cards This evening holds. */
export const EVENING_SIZE = 2;

/**
 * Puts a card on the signed-in person's My Day (or This evening, with `part: "evening"`) for
 * today, or for `day` when that is tomorrow. Picking it twice is the same as once; picking a card
 * already in the other part that day moves it there. Throws a pick past the part's cap or for
 * another day (22023, written for people) or a card out of reach (P0002).
 */
export async function pickForMyDay(
  db: Db,
  cardId: string,
  { part, day }: { part?: MyDayPart; day?: string } = {},
): Promise<void> {
  const { error } = await db.rpc("pick_for_my_day", { target_card: cardId, pick_part: part, pick_day: day });
  if (error) throw error;
}

/** Takes a card off the signed-in person's My Day for today. */
export async function unpickFromMyDay(db: Db, cardId: string): Promise<void> {
  const { error } = await db.rpc("unpick_from_my_day", { target_card: cardId });
  if (error) throw error;
}

/** The ids of the cards the signed-in person picked on `day` ("2026-12-09"), both parts, in the order picked. */
export async function listMyDay(db: Db, day: string): Promise<string[]> {
  const { data, error } = await db
    .from("my_day_picks")
    .select("card_id")
    .eq("picked_on", day)
    .order("created_at")
    .order("card_id");
  if (error) throw error;
  return data.map((row) => row.card_id);
}

/** The signed-in person's picks for `day`, My Day and This evening apart, each in the order picked. */
export async function listMyDayByPart(db: Db, day: string): Promise<Record<MyDayPart, string[]>> {
  const { data, error } = await db
    .from("my_day_picks")
    .select("card_id, part")
    .eq("picked_on", day)
    .order("created_at")
    .order("card_id");
  if (error) throw error;
  return {
    day: data.filter((row) => row.part === "day").map((row) => row.card_id),
    evening: data.filter((row) => row.part === "evening").map((row) => row.card_id),
  };
}

/** The total of the optional estimates on the signed-in person's My Day for `day`. */
export async function myDayEstimateTotal(db: Db, day: string): Promise<number> {
  const { data, error } = await db
    .from("my_day_picks")
    .select("cards!inner(estimate_minutes)")
    .eq("picked_on", day)
    .eq("part", "day");
  if (error) throw error;
  return sumEstimates(data.map((row) => ({ estimateMinutes: row.cards.estimate_minutes })));
}

/**
 * When each card on the signed-in person's My Day for `day` was finished, or null for one still
 * open, in the order picked. Archived cards are left out, as Home leaves them out.
 */
export async function listMyDayFinishes(db: Db, day: string): Promise<(string | null)[]> {
  const { data, error } = await db
    .from("my_day_picks")
    .select("card_id, cards!inner(finished_at)")
    .eq("picked_on", day)
    .eq("part", "day")
    .is("cards.archived_at", null)
    .order("created_at")
    .order("card_id");
  if (error) throw error;
  return data.map((row) => row.cards.finished_at);
}

/**
 * The signed-in person's picks on the days in the week before `today` that they did not close,
 * newest day first and then in the order picked, both parts. A card can be on more than one day.
 */
export async function listLeftOpenPicks(db: Db, today: string): Promise<LeftOpenPick[]> {
  const from = addDays(today, -LEFT_OPEN_DAYS);
  const [picks, closings] = await Promise.all([
    db
      .from("my_day_picks")
      .select("card_id, picked_on")
      .gte("picked_on", from)
      .lt("picked_on", today)
      .order("picked_on", { ascending: false })
      .order("created_at")
      .order("card_id"),
    db.from("day_closings").select("closed_on").gte("closed_on", from).lt("closed_on", today),
  ]);
  if (picks.error) throw picks.error;
  if (closings.error) throw closings.error;
  const closed = new Set(closings.data.map((row) => row.closed_on));
  return picks.data.filter((row) => !closed.has(row.picked_on)).map((row) => ({ cardId: row.card_id, day: row.picked_on }));
}

/** What happens to a card left open on an earlier day: back on today's My Day, or let go. */
export type LeftOpenChoice = "today" | "let_go";

/**
 * Settles left-open picks in the order given, all at once: Today picks the card for today's My
 * Day (unless it is already in today's plan), Let it go drops the pick, and either way the card
 * leaves every open day it was left on. Returns the cards Today had no room for; their picks stay
 * left open. Throws a refusal written for people (22023) for a card that is no longer left open,
 * or a card out of reach for Today (P0002).
 */
export async function settleLeftOpen(
  db: Db,
  choices: { card: string; choice: LeftOpenChoice }[],
): Promise<{ didNotFit: string[] }> {
  const { data, error } = await db.rpc("settle_left_open", { choices });
  if (error) throw error;
  return { didNotFit: data.map((row) => row.did_not_fit) };
}

/**
 * When each My Day card picked this week was finished (null while still open): the week's finishes,
 * which grow the garden's bloom bed in Home's head.
 */
export async function listWeekFinishes(db: Db, today: string): Promise<(string | null)[]> {
  const { data, error } = await db
    .from("my_day_picks")
    .select("cards!inner(finished_at)")
    .eq("part", "day")
    .gte("picked_on", mondayOf(today))
    .lte("picked_on", today)
    .is("cards.archived_at", null);
  if (error) throw error;
  return data.map((row) => row.cards.finished_at);
}
