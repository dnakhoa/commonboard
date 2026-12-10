import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { type Person, seedDb } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { createCard } from "./cards";
import { listLeftOpenPicks, listMyDayByPart, pickForMyDay, settleLeftOpen } from "./my-day";

// Picks are made for today or tomorrow only, so earlier days are seeded directly.
async function pickedOn(person: Person, cardId: string, day: string, part: "day" | "evening" = "day") {
  const { error } = await seedDb().from("my_day_picks").insert({ user_id: person.id, card_id: cardId, picked_on: day, part });
  if (error) throw error;
}

async function closedOn(person: Person, day: string) {
  const { error } = await seedDb().from("day_closings").insert({ user_id: person.id, closed_on: day });
  if (error) throw error;
}

describe("Picks left open on an earlier day", () => {
  it("lists the picks of the last week's days that were not closed, newest day first", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [a, b, c, d, e] = await Promise.all(["A", "B", "C", "D", "E"].map((t) => createCard(member.db, todo, t)));
    await pickedOn(member, b.id, addDays(today, -3));
    await pickedOn(member, a.id, addDays(today, -1));
    await pickedOn(member, c.id, addDays(today, -2)); // a closed day
    await closedOn(member, addDays(today, -2));
    await pickedOn(member, d.id, addDays(today, -8)); // more than a week ago
    await pickForMyDay(member.db, e.id); // today

    expect(await listLeftOpenPicks(member.db, today)).toEqual([
      { cardId: a.id, day: addDays(today, -1) },
      { cardId: b.id, day: addDays(today, -3) },
    ]);
  });

  it("brings a card back to today and lets another go, leaving neither open", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [rent, dentist] = await Promise.all(["Pay rent", "Book a dentist check-up"].map((t) => createCard(member.db, todo, t)));
    await pickedOn(member, rent.id, addDays(today, -1));
    await pickedOn(member, rent.id, addDays(today, -2));
    await pickedOn(member, dentist.id, addDays(today, -1));

    const settled = await settleLeftOpen(member.db, [
      { card: rent.id, choice: "today" },
      { card: dentist.id, choice: "let_go" },
    ]);

    expect(settled).toEqual({ didNotFit: [] });
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [rent.id], evening: [] });
    expect(await listLeftOpenPicks(member.db, today)).toEqual([]);
  });

  it("keeps a card left open when today's My Day is full, and says which", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [a, b, c, late] = await Promise.all(["A", "B", "C", "Late"].map((t) => createCard(member.db, todo, t)));
    for (const card of [a, b, c]) await pickForMyDay(member.db, card.id);
    await pickedOn(member, late.id, addDays(today, -1));

    expect(await settleLeftOpen(member.db, [{ card: late.id, choice: "today" }])).toEqual({ didNotFit: [late.id] });
    expect(await listLeftOpenPicks(member.db, today)).toEqual([{ cardId: late.id, day: addDays(today, -1) }]);
  });

  it("only settles the person's own picks on open days", async () => {
    const { member, otherMember, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [closed, theirs] = await Promise.all(["Closed", "Theirs"].map((t) => createCard(member.db, todo, t)));
    await pickedOn(member, closed.id, addDays(today, -1));
    await closedOn(member, addDays(today, -1));
    await pickedOn(otherMember, theirs.id, addDays(today, -1));

    expect(await refusal(settleLeftOpen(member.db, [{ card: closed.id, choice: "let_go" }]))).toBe(
      "That card is no longer left open.",
    );
    expect(await refusal(settleLeftOpen(member.db, [{ card: theirs.id, choice: "let_go" }]))).toBe(
      "That card is no longer left open.",
    );
    expect(await listLeftOpenPicks(otherMember.db, today)).toEqual([{ cardId: theirs.id, day: addDays(today, -1) }]);
  });
});
