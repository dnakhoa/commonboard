import { describe, expect, it } from "vitest";
import { seedDb, signedOutDb } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { getBoard } from "./boards";
import { createCard, setCardDue } from "./cards";

async function dueRow(cardId: string) {
  const { data, error } = await seedDb().from("cards").select("due_on, first_due_on").eq("id", cardId).single();
  if (error) throw error;
  return data;
}

async function dueHistory(cardId: string) {
  const { data, error } = await seedDb()
    .from("card_history")
    .select("event, field, old_value, new_value")
    .eq("card_id", cardId)
    .eq("event", "field_changed")
    .order("id");
  if (error) throw error;
  return data;
}

describe("a card's due day", () => {
  it("gives a card a day, moves it to another and takes it off", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Pay rent");

    await setCardDue(member.db, card.id, "2026-12-12");
    expect((await getBoard(member.db, board.code))?.cards[0].dueOn).toBe("2026-12-12");

    await setCardDue(member.db, card.id, "2026-12-14");
    expect((await getBoard(member.db, board.code))?.cards[0].dueOn).toBe("2026-12-14");

    await setCardDue(member.db, card.id, null);
    expect((await getBoard(member.db, board.code))?.cards[0].dueOn).toBeNull();
  });

  it("keeps the first day the card was ever given", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Draft chapter 2");

    await setCardDue(member.db, card.id, "2026-12-15");
    await setCardDue(member.db, card.id, "2026-12-22");
    await setCardDue(member.db, card.id, null);

    expect(await dueRow(card.id)).toEqual({ due_on: null, first_due_on: "2026-12-15" });
  });

  it("writes each change of day to the card's history, and nothing for the same day", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Pay rent");

    await setCardDue(member.db, card.id, "2026-12-12");
    await setCardDue(member.db, card.id, "2026-12-12");
    await setCardDue(member.db, card.id, "2026-12-14");
    await setCardDue(member.db, card.id, null);

    expect(await dueHistory(card.id)).toEqual([
      { event: "field_changed", field: "due_on", old_value: null, new_value: "2026-12-12" },
      { event: "field_changed", field: "due_on", old_value: "2026-12-12", new_value: "2026-12-14" },
      { event: "field_changed", field: "due_on", old_value: "2026-12-14", new_value: null },
    ]);
  });

  it("refuses people who can't change the board as if the card didn't exist", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Pay rent");

    for (const person of [otherMember, stranger]) {
      expect(await refusal(setCardDue(person.db, card.id, "2026-12-12"))).toBe("That card doesn't exist.");
    }
    expect(await refusal(setCardDue(signedOutDb(), card.id, "2026-12-12"))).toBeDefined();
    expect((await dueRow(card.id)).due_on).toBeNull();
  });

  it("refuses an archived card", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Pay rent");
    // Seeded: no public call archives a card yet.
    const { error } = await seedDb().from("cards").update({ archived_at: new Date().toISOString() }).eq("id", card.id);
    if (error) throw error;

    expect(await refusal(setCardDue(member.db, card.id, "2026-12-12"))).toBe("That card doesn't exist.");
  });
});
