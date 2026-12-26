import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { boardWithTeam, column } from "../../test/db/team";
import { getBoard } from "./boards";
import { captureInboxCard, deleteInboxCard, listInboxCards, triageInboxCard } from "./inbox";

function capture(title: string, more: Partial<Parameters<typeof captureInboxCard>[1]> = {}) {
  return { title, pickFor: null, due: null, repeats: null, someday: false, boardId: null, ...more };
}

describe("Inbox capture and triage", () => {
  it("captures without a board and triages everything into a normal card", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const inboxId = await captureInboxCard(
      member.db,
      capture("Read the paper", { due: addDays(today, 1), pickFor: "day" }),
      { note: "A note", link: "https://example.com/paper", linkTitle: "Paper" },
    );

    expect(await listInboxCards(member.db)).toHaveLength(1);
    const cardId = await triageInboxCard(member.db, inboxId, column(board, "To do").id);
    const now = await getBoard(member.db, board.code);
    if (!now) throw new Error("Expected the board after triage");
    const card = now.cards.find((each) => each.id === cardId);
    expect(card).toMatchObject({ title: "Read the paper", dueOn: addDays(today, 1) });
    expect(await listInboxCards(member.db)).toEqual([]);

    const { data: details } = await member.db
      .from("cards")
      .select("description, card_links(url, title)")
      .eq("id", cardId)
      .single();
    expect(details?.description).toBe("A note");
    expect(details?.card_links).toEqual([{ url: "https://example.com/paper", title: "Paper" }]);
  });

  it("deletes an inbox row without making a card", async () => {
    const { member } = await boardWithTeam();
    const inboxId = await captureInboxCard(member.db, capture("Later"));
    await deleteInboxCard(member.db, inboxId);
    expect(await listInboxCards(member.db)).toEqual([]);
  });
});
