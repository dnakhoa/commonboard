import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { backdateLatestHistory, seedDb } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { type Board, getBoard } from "./boards";
import { createCard, moveCard, setCardRepeat } from "./cards";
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
