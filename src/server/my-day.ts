// My Day: up to three cards a person picks to do today, and This evening: up to two small things
// for after work. Each pick is the person's own and lasts the day it was made for, in the time
// zone of the card's workspace; the next morning starts empty.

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
