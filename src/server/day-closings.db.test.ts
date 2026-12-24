import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { backdateLatestHistory } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { createBoard, getBoard, type Board } from "./boards";
import { createCard, moveCard, undoLastMove } from "./cards";
import { closeDay, listDoneToday, readDayClosing, reopenDay } from "./day-closings";
import { listMyDayByPart, pickForMyDay } from "./my-day";
import { addEmptySomedayColumn, removeEmptySomedayColumn } from "./someday";

describe("Closing the day", () => {
  it("keeps cards for tomorrow, lets cards go, and records how the day felt", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [rent, dentist, mum] = await Promise.all(
      ["Pay rent", "Book a dentist check-up", "Call mum"].map((t) => createCard(member.db, todo, t)),
    );
    await pickForMyDay(member.db, rent.id);
    await pickForMyDay(member.db, dentist.id);
    await pickForMyDay(member.db, mum.id, { part: "evening" });

    const closed = await closeDay(member.db, {
      day: today,
      choices: [
        { card: rent.id, choice: "tomorrow" },
        { card: dentist.id, choice: "let_go" },
        { card: mum.id, choice: "tomorrow" },
      ],
      feeling: "calm",
      line: "Slow morning, good walk at lunch.",
    });

    expect(closed).toEqual({ didNotFit: [] });
    expect(await listMyDayByPart(member.db, addDays(today, 1))).toEqual({ day: [rent.id, mum.id], evening: [] });
    // Let it go takes the card off today only; Tomorrow leaves today's pick as it was.
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [rent.id], evening: [mum.id] });
    expect(await readDayClosing(member.db, today)).toEqual({
      day: today,
      feeling: "calm",
      line: "Slow morning, good walk at lunch.",
      closedAt: expect.any(String),
    });
  });

  it("keeps cards on their boards when tomorrow's My Day would hold four, and says which", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const tomorrow = addDays(today, 1);
    const todo = column(board, "To do").id;
    const [a, b, c, d, e] = await Promise.all(["A", "B", "C", "D", "E"].map((t) => createCard(member.db, todo, t)));
    await pickForMyDay(member.db, a.id, { day: tomorrow });
    await pickForMyDay(member.db, b.id, { day: tomorrow });
    await pickForMyDay(member.db, c.id);
    await pickForMyDay(member.db, d.id);
    await pickForMyDay(member.db, e.id, { part: "evening" });

    const closed = await closeDay(member.db, {
      day: today,
      choices: [
        { card: c.id, choice: "tomorrow" },
        { card: d.id, choice: "tomorrow" },
        { card: e.id, choice: "tomorrow" },
      ],
      feeling: null,
      line: "",
    });

    expect(closed).toEqual({ didNotFit: [d.id, e.id] });
    expect((await listMyDayByPart(member.db, tomorrow)).day).toEqual([a.id, b.id, c.id]);
    expect(await columnOf(member.db, board, d.id)).toBe("To do");
  });

  it("sends a card to its board's Someday column and off the day", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Learn the cello");
    await pickForMyDay(member.db, card.id);

    await closeDay(member.db, { day: today, choices: [{ card: card.id, choice: "someday" }], feeling: null, line: "" });

    expect(await columnOf(member.db, board, card.id)).toBe("Not doing");
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [], evening: [] });
  });

  it("applies nothing when one choice is refused", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const plain = await boardWithoutSomeday(member, board);
    const kept = await createCard(member.db, column(board, "To do").id, "Pay rent");
    const parked = await createCard(member.db, column(plain, "To do").id, "Learn the cello");
    await pickForMyDay(member.db, kept.id);
    await pickForMyDay(member.db, parked.id);

    expect(
      await refusal(
        closeDay(member.db, {
          day: today,
          choices: [
            { card: kept.id, choice: "tomorrow" },
            { card: parked.id, choice: "someday" },
          ],
          feeling: "tired",
          line: "",
        }),
      ),
    ).toBe("That board has no Someday column yet.");

    expect(await listMyDayByPart(member.db, addDays(today, 1))).toEqual({ day: [], evening: [] });
    expect(await readDayClosing(member.db, today)).toBeNull();
  });

  it("refuses cards that are not the person's own picks for the day", async () => {
    const { member, otherMember, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const theirs = await createCard(member.db, todo, "Their card");
    const unpicked = await createCard(member.db, todo, "Not picked");
    await pickForMyDay(member.db, theirs.id);

    for (const db of [otherMember.db, member.db]) {
      const card = db === member.db ? unpicked.id : theirs.id;
      expect(
        await refusal(closeDay(db, { day: today, choices: [{ card, choice: "let_go" }], feeling: null, line: "" })),
      ).toBe("Close the day sorts only your own picks for the day.");
    }
    expect((await listMyDayByPart(member.db, today)).day).toEqual([theirs.id]);
  });

  it("closes a day once, and only today", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const close = (day: string) => closeDay(member.db, { day, choices: [], feeling: "good", line: "" });

    await close(today);
    expect(await refusal(close(today))).toBe("This day is already closed.");
    expect(await refusal(close(addDays(today, 1)))).toBe("Only today can be closed.");
    expect(await refusal(close(addDays(today, -1)))).toBe("Only today can be closed.");
    expect(await refusal(close(addDays(today, -2)))).toBe("Only today can be closed.");
    expect(
      await refusal(closeDay(member.db, { day: addDays(today, -1), choices: [], feeling: null, line: "x".repeat(81) })),
    ).toBe("Keep the line to 80 characters.");
  });
});

describe("Someday while closing, on a board with no Someday column", () => {
  it("adds only the empty column on choosing, and moves the card when the day closes", async () => {
    const { member, board: beside } = await boardWithTeam();
    const board = await boardWithoutSomeday(member, beside);
    const today = todayIn(new Date(), board.timeZone);
    const card = await createCard(member.db, column(board, "To do").id, "Learn the cello");
    await pickForMyDay(member.db, card.id);

    const someday = await addEmptySomedayColumn(member.db, card.id);

    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.columns.map((c) => [c.name, c.type])).toEqual([
      ["To do", "todo"],
      ["Done", "done"],
      ["Someday", "set_aside"],
    ]);
    expect(someday).toEqual({ columnId: column(now, "Someday").id, added: true });
    expect(await columnOf(member.db, board, card.id)).toBe("To do");

    await closeDay(member.db, { day: today, choices: [{ card: card.id, choice: "someday" }], feeling: null, line: "" });

    expect(await columnOf(member.db, board, card.id)).toBe("Someday");
    expect(await listMyDayByPart(member.db, today)).toEqual({ day: [], evening: [] });
  });

  it("is undone by removing the empty column, the card never having moved", async () => {
    const { member, board: beside } = await boardWithTeam();
    const board = await boardWithoutSomeday(member, beside);
    const card = await createCard(member.db, column(board, "To do").id, "Learn the cello");
    await pickForMyDay(member.db, card.id);

    const someday = await addEmptySomedayColumn(member.db, card.id);
    await removeEmptySomedayColumn(member.db, card.id, someday.columnId);

    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.columns.map((c) => c.name)).toEqual(["To do", "Done"]);
    expect(await columnOf(member.db, board, card.id)).toBe("To do");
  });

  it("leaves the card exactly where it was when the choice turns to Let it go", async () => {
    const { member, board: beside } = await boardWithTeam();
    const board = await boardWithoutSomeday(member, beside);
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const before = await createCard(member.db, todo, "Pay rent");
    const card = await createCard(member.db, todo, "Learn the cello");
    const after = await createCard(member.db, todo, "Call mum");
    await pickForMyDay(member.db, card.id);

    await addEmptySomedayColumn(member.db, card.id);
    await closeDay(member.db, { day: today, choices: [{ card: card.id, choice: "let_go" }], feeling: null, line: "" });

    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.cards.filter((c) => c.columnId === todo).map((c) => c.title)).toEqual([
      before.title,
      card.title,
      after.title,
    ]);
    expect(now.cards.filter((c) => c.columnId === column(now, "Someday").id)).toEqual([]);
  });

  it("adds no second column when the board has one by then, and says so", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Learn the cello");

    const someday = await addEmptySomedayColumn(member.db, card.id);

    expect(someday).toEqual({ columnId: column(board, "Not doing").id, added: false });
    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.columns.map((c) => c.name)).toEqual(board.columns.map((c) => c.name));
    expect(await columnOf(member.db, board, card.id)).toBe("To do");
  });
});

describe("Opening the day again", () => {
  it("removes the closing and keeps the choices already applied", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const [kept, gone] = await Promise.all(["Pay rent", "Stretch"].map((t) => createCard(member.db, todo, t)));
    await pickForMyDay(member.db, kept.id);
    await pickForMyDay(member.db, gone.id);
    await closeDay(member.db, {
      day: today,
      choices: [
        { card: kept.id, choice: "tomorrow" },
        { card: gone.id, choice: "let_go" },
      ],
      feeling: "meh",
      line: "Long one.",
    });

    await reopenDay(member.db, today);

    expect(await readDayClosing(member.db, today)).toBeNull();
    expect((await listMyDayByPart(member.db, addDays(today, 1))).day).toEqual([kept.id]);
    expect((await listMyDayByPart(member.db, today)).day).toEqual([kept.id]);
    // Open again, the day can be closed again.
    await closeDay(member.db, { day: today, choices: [], feeling: "good", line: "Better." });
    expect((await readDayClosing(member.db, today))?.feeling).toBe("good");
  });
});

describe("A closing's privacy", () => {
  it("keeps the feeling and the line from everyone else on the person's boards", async () => {
    const { admin, member, otherMember, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    await closeDay(member.db, { day: today, choices: [], feeling: "stressed", line: "Rough day." });

    for (const someone of [admin, otherMember]) {
      expect(await readDayClosing(someone.db, today)).toBeNull();
      const { data } = await someone.db.from("day_closings").select("line");
      expect(data).toEqual([]);
    }
    // Nobody can open someone else's day for them either.
    await reopenDay(otherMember.db, today);
    expect((await readDayClosing(member.db, today))?.line).toBe("Rough day.");
  });
});

describe("Done today", () => {
  it("lists the cards the person moved into a done column today, from card history", async () => {
    const { admin, member, workspace, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const done = column(board, "Done").id;
    const [stretch, plants, yesterday, notMine] = await Promise.all(
      ["Stretch", "Water the plants", "Yesterday's", "Someone else's", "Still open"].map((t) =>
        createCard(member.db, todo, t),
      ),
    );
    await moveCard(member.db, stretch.id, { columnId: done });
    await moveCard(member.db, plants.id, { columnId: done });
    await moveCard(member.db, yesterday.id, { columnId: done });
    backdateLatestHistory(yesterday.id, new Date(Date.now() - 2 * 24 * 60 * 60 * 1000));
    // The admin can work on every board; their finishes are theirs, not the member's.
    await moveCard(admin.db, notMine.id, { columnId: done });

    expect(await listDoneToday(member.db, workspace.id, today, member.id)).toEqual([
      { id: stretch.id, title: "Stretch" },
      { id: plants.id, title: "Water the plants" },
    ]);
  });

  it("leaves out a card the person put back, and keeps one somebody else moved on", async () => {
    const { admin, member, workspace, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const done = column(board, "Done").id;
    const [undone, reopened, again, reviewed] = await Promise.all(
      ["Undone", "Reopened", "Finished twice", "Sent back by the admin"].map((t) => createCard(member.db, todo, t)),
    );
    const { moveId } = await moveCard(member.db, undone.id, { columnId: done });
    await undoLastMove(member.db, undone.id, moveId!);
    await moveCard(member.db, reopened.id, { columnId: done });
    await moveCard(member.db, reopened.id, { columnId: todo });
    await moveCard(member.db, again.id, { columnId: done });
    await moveCard(member.db, again.id, { columnId: todo });
    await moveCard(member.db, again.id, { columnId: done });
    await moveCard(member.db, reviewed.id, { columnId: done });
    await moveCard(admin.db, reviewed.id, { columnId: todo });

    expect((await listDoneToday(member.db, workspace.id, today, member.id)).map((card) => card.title)).toEqual([
      "Finished twice",
      "Sent back by the admin",
    ]);
  });
});

/** A board of the member's with no set-aside column, so Someday has nowhere to go. */
async function boardWithoutSomeday(member: { db: Parameters<typeof createBoard>[0] }, beside: Board) {
  const created = await createBoard(member.db, beside.workspaceId, "Personal to-dos", {
    columns: [
      { name: "To do", type: "todo" },
      { name: "Done", type: "done" },
    ],
  });
  return (await getBoard(member.db, created.code)) as Board;
}

/** The name of the column `cardId` is in now, as `db` sees the board. */
async function columnOf(db: Parameters<typeof getBoard>[0], board: Board, cardId: string) {
  const now = (await getBoard(db, board.code)) as Board;
  const card = now.cards.find((c) => c.id === cardId);
  return now.columns.find((c) => c.id === card?.columnId)?.name;
}
