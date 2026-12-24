// A card's history says which app made a change, and says nothing when no app did.

import { describe, expect, inject, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { allowedAppDb } from "../../test/db/allowed-app";
import { type Person, seedDb, seedPerson } from "../../test/db/harness";
import { todayIn } from "@/lib/calendar/calendar";
import type { Database } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/db";
import { createBoard } from "@/server/boards";
import { bringBackRepeatingCards, createCard, finishCard, listCardHistory, renameCard, setCardRepeat } from "@/server/cards";
import { ensureMyWorkspace } from "@/server/workspaces";
import { fetchAs } from "./app-name";

async function personWithCard() {
  const person = await seedPerson("history");
  const workspace = await ensureMyWorkspace(person.db);
  await createBoard(person.db, workspace.id, "Office move");
  const { data } = await person.db.from("board_columns").select("id").eq("type", "todo").single();
  const card = await createCard(person.db, data!.id, "Book the movers");
  return { person, workspace, card };
}

/** The person's own session, with an app's name sent beside it. */
async function sayingItIs(person: Person, name: string): Promise<Db> {
  const { url, publishableKey } = inject("supabase");
  const { data } = await person.db.auth.getSession();
  return createClient<Database>(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${data.session!.access_token}` }, fetch: fetchAs(() => name) },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

const appsIn = async (db: Db, cardId: string) => (await listCardHistory(db, cardId)).map((entry) => entry.appName);

describe("a card's history", () => {
  it("names the app that made a change for the person, and who the person is", async () => {
    const { person, card } = await personWithCard();
    await renameCard(await sayingItIs(person, "Claude Code"), card.id, "Book two movers");
    await renameCard(await allowedAppDb(person), card.id, "Book three movers");

    const history = await listCardHistory(person.db, card.id);
    expect(history.map((entry) => entry.appName)).toEqual([null, "Claude Code", "Test agent"]);
    expect(new Set(history.map((entry) => entry.actorId))).toEqual(new Set([person.id]));
  });

  it("doesn't give an app credit for a repeating card whose day came", async () => {
    const { person, workspace, card } = await personWithCard();
    await setCardRepeat(person.db, card.id, "daily");
    await finishCard(person.db, card.id, true);
    const { error } = await seedDb()
      .from("cards")
      .update({ comes_back_on: todayIn(new Date(), workspace.timeZone) })
      .eq("id", card.id);
    if (error) throw error;

    expect(await bringBackRepeatingCards(await allowedAppDb(person), workspace.id)).toBe(1);
    expect((await listCardHistory(person.db, card.id)).at(-1)).toMatchObject({ event: "came_back", appName: null });
  });

  it("keeps a long name short, and a blank one out", async () => {
    const { person, card } = await personWithCard();
    const said = createClient<Database>(inject("supabase").url, inject("supabase").publishableKey, {
      global: {
        headers: {
          Authorization: `Bearer ${(await person.db.auth.getSession()).data.session!.access_token}`,
          "x-app-name": "a".repeat(200),
        },
      },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    await renameCard(said, card.id, "Book two movers");
    await renameCard(await sayingItIs(person, "   "), card.id, "Book three movers");
    expect(await appsIn(person.db, card.id)).toEqual([null, "a".repeat(60), null]);
  });
});
