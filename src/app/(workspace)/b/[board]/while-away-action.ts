"use server";

import type { AwayCard } from "@/lib/cards/while-away";
import { isUuid } from "@/lib/uuid";
import { listWhileAway } from "@/server/while-away";
import { readSignedIn } from "../../signed-in";

/** What others did on a board since `since`, and the time to ask from next. It changes nothing. */
export async function whileAwayAction(boardId: string, since: string): Promise<{ now: string; cards: AwayCard[] }> {
  const now = new Date().toISOString();
  const from = new Date(since);
  if (!isUuid(boardId) || Number.isNaN(from.getTime())) return { now, cards: [] };
  const { db, me } = await readSignedIn();
  return { now, cards: await listWhileAway(db, boardId, from, me) };
}
