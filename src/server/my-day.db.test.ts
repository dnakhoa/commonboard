import { describe, expect, it } from "vitest";
import { todayIn } from "@/lib/calendar/calendar";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { createCard } from "./cards";
import { listMyDay, pickForMyDay, unpickFromMyDay } from "./my-day";

describe("My Day", () => {
  it("holds three picks a day, each once, and lets one go to make room", async () => {
    const { member, otherMember, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [a, b, c, d] = await Promise.all(["A", "B", "C", "D"].map((t) => createCard(member.db, todo, t)));

    await pickForMyDay(member.db, a.id);
    await pickForMyDay(member.db, a.id);
    await pickForMyDay(member.db, b.id);
    await pickForMyDay(member.db, c.id);
    expect(await refusal(pickForMyDay(member.db, d.id))).toBe("My Day holds three. Take one off to add another.");

    await unpickFromMyDay(member.db, b.id);
    await pickForMyDay(member.db, d.id);
    expect(await listMyDay(member.db, today)).toEqual([a.id, c.id, d.id]);

    // Picks are each person's own.
    expect(await listMyDay(otherMember.db, today)).toEqual([]);
  });

  it("refuses a card the person can't open", async () => {
    const { member, stranger, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "A");
    expect(await refusal(pickForMyDay(stranger.db, card.id))).toBeDefined();
  });
});
