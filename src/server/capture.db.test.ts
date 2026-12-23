import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { boardWithTeam, column } from "../../test/db/team";
import { type Board, createBoard, getBoard } from "./boards";
import { captureCard } from "./capture";
import { createCard } from "./cards";
import { listMyDayByPart, pickForMyDay } from "./my-day";

/** The board as `db` sees it now. */
async function reread(db: Parameters<typeof getBoard>[0], board: Board) {
  return (await getBoard(db, board.code)) as Board;
}

function plan(title: string, more: Partial<Parameters<typeof captureCard>[2]> = {}) {
  return { title, pickFor: null, due: null, repeats: null, someday: false, boardId: null, ...more };
}

describe("Capturing a card from Home", () => {
  it("adds the card to the chosen column, then sets its due day and puts it in This evening", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const toDo = column(board, "To do");

    const captured = await captureCard(
      member.db,
      toDo.id,
      plan("Call mum", { pickFor: "evening", due: addDays(today, 2) }),
    );

    expect(captured).toMatchObject({ ask: null, where: `${board.name} · To do`, notes: [] });
    const card = (await reread(member.db, board)).cards.find((each) => each.title === "Call mum");
    expect(card).toMatchObject({ columnId: toDo.id, dueOn: addDays(today, 2) });
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [], evening: [card?.id] });
  });

  it("makes the card repeat when its words say so", async () => {
    const { member, board } = await boardWithTeam();

    const captured = await captureCard(member.db, column(board, "To do").id, plan("Water plants", { repeats: "weekly" }));

    expect(captured).toMatchObject({ ask: null, notes: [] });
    const card = (await reread(member.db, board)).cards.find((each) => each.title === "Water plants");
    expect(card).toMatchObject({ repeats: "weekly" });
  });

  it("still adds the card when My Day is full, with a note saying it isn't in today", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const toDo = column(board, "To do").id;
    for (const title of ["One", "Two", "Three"]) {
      await pickForMyDay(member.db, (await createCard(member.db, toDo, title)).id);
    }

    const captured = await captureCard(member.db, toDo, plan("Pay rent", { pickFor: "day" }));

    expect(captured).toMatchObject({
      ask: null,
      where: `${board.name} · To do`,
      notes: ["My Day already holds three, so it isn't in today."],
    });
    expect((await reread(member.db, board)).cards.map((each) => each.title)).toContain("Pay rent");
    expect((await listMyDayByPart(member.db, today)).day).toHaveLength(3);
  });

  it("says the same of a full This evening", async () => {
    const { member, board } = await boardWithTeam();
    const toDo = column(board, "To do").id;
    for (const title of ["One", "Two"]) {
      await pickForMyDay(member.db, (await createCard(member.db, toDo, title)).id, { part: "evening" });
    }

    const captured = await captureCard(member.db, toDo, plan("Stretch", { pickFor: "evening" }));

    expect(captured).toMatchObject({ notes: ["This evening already holds two, so it isn't in tonight."] });
  });

  it("adds a someday card straight to the board's first set-aside column, without picking it", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);

    const captured = await captureCard(
      member.db,
      column(board, "To do").id,
      plan("Learn the cello", { someday: true }),
    );

    expect(captured).toMatchObject({ ask: null, where: `${board.name} · Not doing`, notes: [], added: null });
    const card = (await reread(member.db, board)).cards.find((each) => each.title === "Learn the cello");
    expect(card?.columnId).toBe(column(board, "Not doing").id);
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [], evening: [] });
  });

  it("asks before adding anything when a someday card's board has no set-aside column", async () => {
    const { member, board } = await boardWithoutSomeday();

    const captured = await captureCard(
      member.db,
      column(board, "To do").id,
      plan("Learn the cello", { someday: true }),
    );

    expect(captured).toEqual({
      ask: {
        card: { title: "Learn the cello" },
        columnName: "To do",
        board: { name: board.name, icon: board.icon, colour: board.colour },
        columns: [
          { name: "To do", type: "todo" },
          { name: "Doing", type: "doing" },
          { name: "Done", type: "done" },
        ],
      },
    });
    expect((await reread(member.db, board)).cards).toEqual([]);
  });

  it("adds a Someday column for the card once the person says so", async () => {
    const { member, board } = await boardWithoutSomeday();

    const captured = await captureCard(
      member.db,
      column(board, "To do").id,
      plan("Learn the cello", { someday: true }),
      { addSomedayColumn: true },
    );

    const now = await reread(member.db, board);
    const someday = column(now, "Someday");
    expect(someday.type).toBe("set_aside");
    expect(now.cards.map((each) => [each.title, each.columnId])).toEqual([["Learn the cello", someday.id]]);
    expect(captured).toMatchObject({
      ask: null,
      where: `${board.name} · Someday`,
      notes: [],
      added: { columnId: someday.id, moveId: expect.any(Number) },
    });
  });

  it("refuses a blank title before asking anything", async () => {
    const { member, board } = await boardWithoutSomeday();

    await expect(
      captureCard(member.db, column(board, "To do").id, plan("", { someday: true })),
    ).rejects.toMatchObject({ code: "22023" });
  });
});

/** A team's board with To do, Doing and Done, and no set-aside column. */
async function boardWithoutSomeday() {
  const team = await boardWithTeam();
  const created = await createBoard(team.member.db, team.workspace.id, "Personal to-dos", {
    columns: [
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Done", type: "done" },
    ],
  });
  return { ...team, board: (await getBoard(team.member.db, created.code)) as Board };
}
