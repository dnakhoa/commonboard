import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { seedDb } from "../../test/db/harness";
import { boardWithTeam, column } from "../../test/db/team";
import { getBoard } from "./boards";
import { createCard, readCard, setCardDue, setCardEstimate } from "./cards";
import { myDayEstimateTotal, pickForMyDay } from "./my-day";
import { listNotifications } from "./notifications";
import { readReminderPreferences, setReminderPreferences } from "./settings";
import { snoozeCard, undoSnooze } from "./snooze";

describe("Card estimates", () => {
  it("stores an estimate and totals it on My Day", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Estimate me");
    await setCardEstimate(member.db, card.id, 45);
    await pickForMyDay(member.db, card.id);

    expect((await readCard(member.db, card.id)).estimateMinutes).toBe(45);
    expect(await myDayEstimateTotal(member.db, today)).toBe(45);
    await setCardEstimate(member.db, card.id, null);
    expect(await myDayEstimateTotal(member.db, today)).toBe(0);
  });
});

describe("Snooze", () => {
  it("moves the due day and undoes it", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Snooze me");
    const initialDue = addDays(today, 3);
    await setCardDue(member.db, card.id, initialDue);

    const previous = await snoozeCard(member.db, card.id, "tomorrow");
    expect((await readCard(member.db, card.id)).dueOn).toBe(addDays(today, 1));
    await undoSnooze(member.db, card.id, previous);
    expect((await readCard(member.db, card.id)).dueOn).toBe(initialDue);
  });

  it("moves to Someday and restores the prior column and due day", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const card = await createCard(member.db, todo, "Park me");
    const initialDue = addDays(today, 2);
    await setCardDue(member.db, card.id, initialDue);

    const previous = await snoozeCard(member.db, card.id, "someday");
    const parked = await getBoard(member.db, board.code);
    if (!parked) throw new Error("Expected the board after snoozing");
    expect(parked.cards.find((each) => each.id === card.id)).toMatchObject({
      columnId: column(parked, "Not doing").id,
      dueOn: null,
    });
    await undoSnooze(member.db, card.id, previous);
    expect(await readCard(member.db, card.id)).toMatchObject({ columnId: todo, dueOn: initialDue });
  });
});

describe("Reminders", () => {
  it("generates due and overdue reminders once", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const due = await createCard(member.db, column(board, "To do").id, "Due today");
    const late = await createCard(member.db, column(board, "To do").id, "Overdue");
    await setCardDue(member.db, due.id, today);
    await setCardDue(member.db, late.id, addDays(today, -1));

    const first = await listNotifications(member.db);
    expect(first.some((note) => note.kind === "due" && note.card.id === due.id)).toBe(true);
    expect(first.some((note) => note.kind === "overdue" && note.card.id === late.id)).toBe(true);
    const second = await listNotifications(member.db);
    expect(second).toHaveLength(first.length);
  });

  it("reminds about the latest unclosed earlier plan and keeps preferences separate", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Unfinished plan");
    const { error } = await seedDb().from("my_day_picks").insert({
      user_id: member.id,
      card_id: card.id,
      picked_on: addDays(today, -1),
      part: "day",
    });
    if (error) throw error;

    expect((await listNotifications(member.db)).some((note) => note.kind === "plan" && note.card.id === card.id)).toBe(true);
    await setReminderPreferences(member.db, false, true);
    expect(await readReminderPreferences(member.db)).toEqual({ remindDue: false, remindPlan: true });
  });
});
