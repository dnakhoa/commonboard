// My Day: up to three cards a person picks to do today. Each pick is the person's own and lasts
// the day it was made on, in the time zone of the card's workspace; the next morning starts empty.

import type { Db } from "@/lib/supabase/db";

/** How many cards My Day holds. The database refuses a fourth with this many in the message. */
export const MY_DAY_SIZE = 3;

/**
 * Puts a card on the signed-in person's My Day for today. Picking it twice is the same as once.
 * Throws a fourth pick (22023, written for people) or a card out of reach (P0002).
 */
export async function pickForMyDay(db: Db, cardId: string): Promise<void> {
  const { error } = await db.rpc("pick_for_my_day", { target_card: cardId });
  if (error) throw error;
}

/** Takes a card off the signed-in person's My Day for today. */
export async function unpickFromMyDay(db: Db, cardId: string): Promise<void> {
  const { error } = await db.rpc("unpick_from_my_day", { target_card: cardId });
  if (error) throw error;
}

/** The ids of the cards the signed-in person picked on `day` ("2026-12-09"), in the order picked. */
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
