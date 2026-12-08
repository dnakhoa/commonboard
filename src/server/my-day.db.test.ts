import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { createCard } from "./cards";
import { listMyDay, listMyDayByPart, pickForMyDay, unpickFromMyDay } from "./my-day";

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

  it("holds two for this evening, apart from the three for the day", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [a, b, c, d, e, f] = await Promise.all(
      ["A", "B", "C", "D", "E", "F"].map((t) => createCard(member.db, todo, t)),
    );

    await pickForMyDay(member.db, a.id);
    await pickForMyDay(member.db, b.id);
    await pickForMyDay(member.db, c.id);
    await pickForMyDay(member.db, d.id, { part: "evening" });
    await pickForMyDay(member.db, e.id, { part: "evening" });
    expect(await refusal(pickForMyDay(member.db, f.id, { part: "evening" }))).toBe(
      "Two is plenty. Evenings are for resting.",
    );

    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [a.id, b.id, c.id], evening: [d.id, e.id] });
    // Both parts are today's picks.
    expect(await listMyDay(member.db, today)).toEqual([a.id, b.id, c.id, d.id, e.id]);
  });

  it("moves a card between My Day and This evening when there is room", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [a, b, c, d] = await Promise.all(["A", "B", "C", "D"].map((t) => createCard(member.db, todo, t)));

    await pickForMyDay(member.db, a.id);
    await pickForMyDay(member.db, b.id);
    await pickForMyDay(member.db, a.id, { part: "evening" });
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [b.id], evening: [a.id] });

    // A full evening keeps the card where it was.
    await pickForMyDay(member.db, c.id, { part: "evening" });
    expect(await refusal(pickForMyDay(member.db, b.id, { part: "evening" }))).toBe(
      "Two is plenty. Evenings are for resting.",
    );
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [b.id], evening: [a.id, c.id] });

    // Back to the day, which frees an evening place; it joins the end of the day.
    await pickForMyDay(member.db, a.id, { part: "day" });
    await pickForMyDay(member.db, d.id, { part: "evening" });
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [b.id, a.id], evening: [c.id, d.id] });
  });

  it("plans tomorrow apart from today, and no other day", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const tomorrow = addDays(today, 1);
    const todo = column(board, "To do").id;
    const [a, b, c, d] = await Promise.all(["A", "B", "C", "D"].map((t) => createCard(member.db, todo, t)));

    await pickForMyDay(member.db, a.id);
    await pickForMyDay(member.db, b.id);
    await pickForMyDay(member.db, c.id);
    // Today is full, tomorrow is not; the same card can be in both.
    await pickForMyDay(member.db, d.id, { day: tomorrow });
    await pickForMyDay(member.db, a.id, { day: tomorrow, part: "evening" });
    expect(await listMyDayByPart(member.db, tomorrow)).toEqual({ day: [d.id], evening: [a.id] });
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [a.id, b.id, c.id], evening: [] });

    for (const day of [addDays(today, -1), addDays(today, 2)]) {
      expect(await refusal(pickForMyDay(member.db, d.id, { day }))).toBe("My Day can be planned for today or tomorrow.");
      expect(await listMyDay(member.db, day)).toEqual([]);
    }
  });

  it("refuses a card the person can't open", async () => {
    const { member, stranger, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "A");
    const tomorrow = addDays(todayIn(new Date(), board.timeZone), 1);
    expect(await refusal(pickForMyDay(stranger.db, card.id))).toBeDefined();
    expect(await refusal(pickForMyDay(stranger.db, card.id, { part: "evening" }))).toBeDefined();
    expect(await refusal(pickForMyDay(stranger.db, card.id, { day: tomorrow }))).toBeDefined();
    expect(await listMyDay(stranger.db, tomorrow)).toEqual([]);
  });
});
