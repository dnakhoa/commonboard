import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { backdateLatestHistory, psqlRows, seedDb } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { type Board, getBoard } from "./boards";
import { createCard, listCardHistory, moveCard, setCardDue, setCardRepeat, setCardStart } from "./cards";
import { listMyWork } from "./work";

describe("repeating cards", () => {
  it("waits in Done until its next day, then comes back to the column it was done from", async () => {
    const { member, board, workspace } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const doing = column(board, "Doing");
    const card = await createCard(member.db, doing.id, "Stretch");
    await setCardRepeat(member.db, card.id, "daily");

    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    let read = ((await getBoard(member.db, board.code)) as Board).cards[0];
    expect(read).toMatchObject({ state: "done", repeats: "daily", comesBackOn: addDays(today, 1) });
    expect(read.doneDays).toEqual([today]);

    // The next morning: seeded, since the database's clock can't be moved.
    const { error } = await seedDb().from("cards").update({ comes_back_on: today }).eq("id", card.id);
    if (error) throw error;

    const work = await listMyWork(member.db, workspace.id);
    expect(work.find((k) => k.id === card.id)).toMatchObject({ column: { id: doing.id }, comesBackOn: null });
    read = ((await getBoard(member.db, board.code)) as Board).cards[0];
    expect(read).toMatchObject({ columnId: doing.id, state: "open", finishedAt: null });
  });

  it("says in its history that it came back, on one line and by nobody", async () => {
    const { member, board, workspace } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "Doing").id, "Stretch");
    await setCardDue(member.db, card.id, today);
    await setCardStart(member.db, card.id, today);
    await setCardRepeat(member.db, card.id, "daily");
    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    const before = (await listCardHistory(member.db, card.id)).length;

    const { error } = await seedDb().from("cards").update({ comes_back_on: today }).eq("id", card.id);
    if (error) throw error;
    await listMyWork(member.db, workspace.id);

    const history = await listCardHistory(member.db, card.id);
    expect(history).toHaveLength(before + 1);
    const cameBack = history.filter((entry) => entry.event === "came_back");
    expect(cameBack).toMatchObject([{ fromColumn: "Done", toColumn: "Doing", actorId: null, appName: null }]);
  });

  it("comes back the given number of days after it was finished", async () => {
    const { member, board, workspace } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const doing = column(board, "Doing");
    const card = await createCard(member.db, doing.id, "Water the plants");
    await setCardRepeat(member.db, card.id, "after", 5);

    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    const read = ((await getBoard(member.db, board.code)) as Board).cards[0];
    expect(read).toMatchObject({ state: "done", repeats: "after", repeatDays: 5, comesBackOn: addDays(today, 5) });

    const { error } = await seedDb().from("cards").update({ comes_back_on: today }).eq("id", card.id);
    if (error) throw error;
    const work = await listMyWork(member.db, workspace.id);
    expect(work.find((k) => k.id === card.id)).toMatchObject({ column: { id: doing.id }, comesBackOn: null });
  });

  it("needs from 1 to 365 days to repeat after it's done, and no days for any other rule", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Descale the kettle");

    expect(await refusal(setCardRepeat(member.db, card.id, "after"))).toBe("Pick from 1 to 365 days.");
    expect(await refusal(setCardRepeat(member.db, card.id, "after", 0))).toBe("Pick from 1 to 365 days.");
    expect(await refusal(setCardRepeat(member.db, card.id, "after", 366))).toBe("Pick from 1 to 365 days.");
    await setCardRepeat(member.db, card.id, "after", 365);
    await setCardRepeat(member.db, card.id, "weekly", 9);
    expect(((await getBoard(member.db, board.code)) as Board).cards[0]).toMatchObject({
      repeats: "weekly",
      repeatDays: null,
    });
  });

  it("re-plans a card resting in Done when its days or rule change, counting from the day it was finished", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Call Grandma");
    await setCardRepeat(member.db, card.id, "after", 7);
    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    // Finished three days ago: seeded, since the database's clock can't be moved.
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const { error } = await seedDb().from("cards").update({ finished_at: threeDaysAgo }).eq("id", card.id);
    if (error) throw error;

    await setCardRepeat(member.db, card.id, "after", 5);
    const comesBackOn = async () => ((await getBoard(member.db, board.code)) as Board).cards[0].comesBackOn;
    expect(await comesBackOn()).toBe(addDays(today, 2));

    await setCardRepeat(member.db, card.id, "daily");
    expect(await comesBackOn()).toBe(addDays(today, 1));
    await setCardRepeat(member.db, card.id, "after", 14);
    expect(await comesBackOn()).toBe(addDays(today, 11));
  });

  it("reads the days it was done from long ago for a card that repeats after it's done", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Change the bed");
    await setCardRepeat(member.db, card.id, "after", 30);
    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    backdateLatestHistory(card.id, new Date(Date.now() - 40 * 24 * 60 * 60 * 1000));

    const read = ((await getBoard(member.db, board.code)) as Board).cards[0];
    expect(read.doneDays).toEqual([addDays(today, -40)]);
  });

  it("comes back due on its next day, its start day moved with it", async () => {
    const { member, board, workspace } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Bins out");
    await setCardRepeat(member.db, card.id, "weekly");
    // Due four days ago, and started the day before that.
    await setCardDue(member.db, card.id, addDays(today, -4));
    await setCardStart(member.db, card.id, addDays(today, -5));
    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });

    const read = async () => ((await getBoard(member.db, board.code)) as Board).cards[0];
    // Back by the next such weekday, three days on, and not a week after it was done late.
    expect(await read()).toMatchObject({ comesBackOn: addDays(today, 3), dueOn: addDays(today, -4) });

    const { error } = await seedDb().from("cards").update({ comes_back_on: today }).eq("id", card.id);
    if (error) throw error;
    await listMyWork(member.db, workspace.id);
    expect(await read()).toMatchObject({ state: "open", dueOn: addDays(today, 3), startOn: addDays(today, 2) });
  });

  it("comes back with no due day when it had none", async () => {
    const { member, board, workspace } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Stretch");
    await setCardRepeat(member.db, card.id, "daily");
    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    const { error } = await seedDb().from("cards").update({ comes_back_on: today }).eq("id", card.id);
    if (error) throw error;
    await listMyWork(member.db, workspace.id);
    expect(((await getBoard(member.db, board.code)) as Board).cards[0]).toMatchObject({ state: "open", dueOn: null });
  });

  it("finds the next due day by each rule", () => {
    const next = (rule: string, due: string, back: string, days = "null") =>
      psqlRows(`select private.next_due('${rule}', '${due}', '${back}', ${days});`)[0];
    // Friday 1 January 2027.
    expect(next("weekly", "2027-01-01", "2027-01-08")).toBe("2027-01-08");
    expect(next("weekly", "2027-01-01", "2027-01-25")).toBe("2027-01-29");
    expect(next("daily", "2027-01-01", "2027-01-09")).toBe("2027-01-09");
    expect(next("weekdays", "2027-01-01", "2027-01-04")).toBe("2027-01-04");
    expect(next("weekdays", "2027-01-01", "2027-01-09")).toBe("2027-01-11"); // looked at on a Saturday
    expect(next("after", "2027-01-01", "2027-01-19", "14")).toBe("2027-01-19");
  });

  it("stays done once it stops repeating", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Stretch");
    await setCardRepeat(member.db, card.id, "weekdays");
    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });

    await setCardRepeat(member.db, card.id, null);
    expect(((await getBoard(member.db, board.code)) as Board).cards[0]).toMatchObject({
      repeats: null,
      comesBackOn: null,
      state: "done",
    });
  });
});
