import { describe, expect, it } from "vitest";
import { seedDb, signedOutDb } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { createBoard } from "./boards";
import { type Board, getBoard } from "./boards";
import { createCard, listCardHistory, moveCard, undoLastMove } from "./cards";

/** Titles per column, left to right, as the person sees the board. */
async function boardTitles(db: Parameters<typeof getBoard>[0], board: Board) {
  const now = (await getBoard(db, board.code)) as Board;
  return Object.fromEntries(
    now.columns.map((c) => [
      c.name,
      now.cards.filter((card) => card.columnId === c.id).map((card) => card.title),
    ]),
  );
}

describe("moving a card to another column", () => {
  it("puts it at the foot of the column when no card is named to land above", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do");
    const doing = column(board, "Doing");
    const card = await createCard(member.db, todo.id, "Book the hall");
    await createCard(member.db, doing.id, "Print flyers");

    await moveCard(member.db, card.id, { columnId: doing.id });

    expect(await boardTitles(member.db, board)).toMatchObject({
      "To do": [],
      Doing: ["Print flyers", "Book the hall"],
    });
  });
});

describe("placing a card among others", () => {
  async function todoWithThree() {
    const team = await boardWithTeam();
    const todo = column(team.board, "To do");
    const a = await createCard(team.member.db, todo.id, "A");
    const b = await createCard(team.member.db, todo.id, "B");
    const c = await createCard(team.member.db, todo.id, "C");
    return { ...team, todo, a, b, c };
  }

  it("lands a card from another column just above the card named", async () => {
    const { member, board, todo, b } = await todoWithThree();
    const x = await createCard(member.db, column(board, "Doing").id, "X");

    await moveCard(member.db, x.id, { columnId: todo.id, beforeCardId: b.id });

    expect((await boardTitles(member.db, board))["To do"]).toEqual(["A", "X", "B", "C"]);
  });

  it("reorders within a column without changing the card's column", async () => {
    const { member, board, todo, a, c } = await todoWithThree();

    await moveCard(member.db, c.id, { columnId: todo.id, beforeCardId: a.id });
    await moveCard(member.db, a.id, { columnId: todo.id });

    expect((await boardTitles(member.db, board))["To do"]).toEqual(["C", "B", "A"]);
  });

  it("records no move and offers no undo for a reorder: only a change of column is a move", async () => {
    const { member, todo, a, c } = await todoWithThree();

    const reorder = await moveCard(member.db, c.id, { columnId: todo.id, beforeCardId: a.id });

    expect(reorder.moveId).toBeNull();
    expect((await listCardHistory(member.db, c.id)).map((h) => h.event)).toEqual(["created"]);
    expect(await refusal(undoLastMove(member.db, c.id))).toBe(
      "This card hasn't been moved, so there's nowhere to put it back.",
    );
  });

  it("changes nothing and records nothing when a card is dropped where it already is", async () => {
    const { member, board, todo, b, c } = await todoWithThree();

    const above = await moveCard(member.db, b.id, { columnId: todo.id, beforeCardId: c.id });
    const atFoot = await moveCard(member.db, c.id, { columnId: todo.id });
    const aboveItself = await moveCard(member.db, b.id, { columnId: todo.id, beforeCardId: b.id });

    expect([above, atFoot].map((m) => m.moveId)).toEqual([null, null]);
    expect((await boardTitles(member.db, board))["To do"]).toEqual(["A", "B", "C"]);
    expect(aboveItself.moveId).toBeNull();
    expect((await listCardHistory(member.db, b.id)).map((h) => h.event)).toEqual(["created"]);
  });

  it("goes to the foot when the card named is no longer in that column", async () => {
    const { member, board, todo, a } = await todoWithThree();
    const doing = column(board, "Doing");
    const x = await createCard(member.db, doing.id, "X");
    await moveCard(member.db, a.id, { columnId: doing.id });

    await moveCard(member.db, x.id, { columnId: todo.id, beforeCardId: a.id });

    expect((await boardTitles(member.db, board))["To do"]).toEqual(["B", "C", "X"]);
  });
});

describe("a moved card's state and history", () => {
  async function cardOf(db: Parameters<typeof getBoard>[0], board: Board, id: string) {
    return ((await getBoard(db, board.code)) as Board).cards.find((card) => card.id === id);
  }

  it("is finished on entering a done column, keeps that time between done columns, and reopens on leaving", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "Doing").id, "Send the invites");
    const before = Date.now();

    await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    const finished = await cardOf(member.db, board, card.id);
    expect(finished?.state).toBe("done");
    expect(Date.parse(finished?.finishedAt ?? "")).toBeGreaterThanOrEqual(before - 5_000);

    // A second done column: the card stays finished, at the time it first got there.
    const { data: shipped } = await seedDbColumn(board.id, "Shipped", "done", "a5");
    await moveCard(member.db, card.id, { columnId: shipped });
    expect((await cardOf(member.db, board, card.id))?.finishedAt).toBe(finished?.finishedAt);

    await moveCard(member.db, card.id, { columnId: column(board, "Waiting").id });
    expect(await cardOf(member.db, board, card.id)).toMatchObject({ state: "open", finishedAt: null });
  });

  it("is set aside without a finished time when it goes to a set-aside column", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "Done").id, "Hire a magician");

    await moveCard(member.db, card.id, { columnId: column(board, "Not doing").id });

    expect(await cardOf(member.db, board, card.id)).toMatchObject({
      state: "set_aside",
      finishedAt: null,
    });
  });

  it("records each move with the column it left and the column it entered", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");

    await moveCard(member.db, card.id, { columnId: column(board, "Doing").id });
    await moveCard(member.db, card.id, { columnId: column(board, "Waiting").id });

    expect(await listCardHistory(member.db, card.id)).toMatchObject([
      { event: "created", fromColumn: null, toColumn: "To do", at: expect.any(String) },
      { event: "moved", fromColumn: "To do", toColumn: "Doing", at: expect.any(String) },
      { event: "moved", fromColumn: "Doing", toColumn: "Waiting", at: expect.any(String) },
    ]);
  });
});

/** A second column made with the secret key: the column editor doesn't exist yet. */
async function seedDbColumn(boardId: string, name: string, type: "done" | "todo", position: string) {
  const { data, error } = await seedDb()
    .from("board_columns")
    .insert({ board_id: boardId, name, type, position })
    .select("id")
    .single();
  if (error) throw error;
  return { data: data.id };
}

describe("who can move cards, and where to", () => {
  it("refuses a column on another board, leaving the card where it was", async () => {
    const { member, workspace, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const other = await createBoard(member.db, workspace.id, "Newsletter");
    const elsewhere = column((await getBoard(member.db, other.code)) as Board, "Doing");

    expect(await refusal(moveCard(member.db, card.id, { columnId: elsewhere.id }))).toBe(
      "A card can only move to a column on its own board.",
    );
    expect((await boardTitles(member.db, board))["To do"]).toEqual(["Book the hall"]);
  });

  it("lets a workspace admin move cards on a board they aren't on", async () => {
    const { admin, member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");

    await moveCard(admin.db, card.id, { columnId: column(board, "Doing").id });

    expect((await boardTitles(member.db, board)).Doing).toEqual(["Book the hall"]);
  });

  it("refuses people who can't open the board as if the card didn't exist", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const doing = column(board, "Doing");

    for (const person of [otherMember, stranger]) {
      expect(await refusal(moveCard(person.db, card.id, { columnId: doing.id }))).toBe(
        "That card doesn't exist.",
      );
    }
    expect(await refusal(moveCard(signedOutDb(), card.id, { columnId: doing.id }))).toBeDefined();
    expect(await boardTitles(member.db, board)).toMatchObject({ "To do": ["Book the hall"], Doing: [] });
    expect((await listCardHistory(member.db, card.id)).map((h) => h.event)).toEqual(["created"]);
  });
});

describe("undoing a move", () => {
  it("puts the card back in its old column and place, and records the undo", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do");
    await createCard(member.db, todo.id, "A");
    const card = await createCard(member.db, todo.id, "B");
    await createCard(member.db, todo.id, "C");

    const { moveId } = await moveCard(member.db, card.id, { columnId: column(board, "Done").id });
    await undoLastMove(member.db, card.id, moveId ?? undefined);

    expect(await boardTitles(member.db, board)).toMatchObject({ "To do": ["A", "B", "C"], Done: [] });
    const after = ((await getBoard(member.db, board.code)) as Board).cards.find((k) => k.id === card.id);
    expect(after).toMatchObject({ state: "open", finishedAt: null });
    expect((await listCardHistory(member.db, card.id)).slice(1)).toMatchObject([
      { event: "moved", fromColumn: "To do", toColumn: "Done", at: expect.any(String) },
      { event: "move_undone", fromColumn: "Done", toColumn: "To do", at: expect.any(String) },
    ]);
  });

  it("puts a card reordered before its move back where the reorder left it", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do");
    const a = await createCard(member.db, todo.id, "A");
    await createCard(member.db, todo.id, "B");
    const c = await createCard(member.db, todo.id, "C");
    await moveCard(member.db, c.id, { columnId: todo.id, beforeCardId: a.id });

    const { moveId } = await moveCard(member.db, c.id, { columnId: column(board, "Doing").id });
    expect(moveId).not.toBeNull();
    await undoLastMove(member.db, c.id, moveId ?? undefined);

    expect(await boardTitles(member.db, board)).toMatchObject({ "To do": ["C", "A", "B"], Doing: [] });
    expect((await listCardHistory(member.db, c.id)).map((h) => h.event)).toEqual([
      "created",
      "moved",
      "move_undone",
    ]);
  });
});

describe("undo refuses rather than overwrite", () => {
  it("when the card has moved again since, by anyone", async () => {
    const { admin, member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const { moveId } = await moveCard(member.db, card.id, { columnId: column(board, "Doing").id });
    await moveCard(admin.db, card.id, { columnId: column(board, "Waiting").id });

    expect(await refusal(undoLastMove(member.db, card.id, moveId ?? undefined))).toBe(
      "This card has moved since, so that move can't be undone.",
    );
    expect((await boardTitles(member.db, board)).Waiting).toEqual(["Book the hall"]);
  });

  it("when the card has been reordered in its new column since", async () => {
    const { member, board } = await boardWithTeam();
    const doing = column(board, "Doing");
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const other = await createCard(member.db, doing.id, "Print flyers");
    const { moveId } = await moveCard(member.db, card.id, { columnId: doing.id });
    await moveCard(member.db, card.id, { columnId: doing.id, beforeCardId: other.id });

    expect(await refusal(undoLastMove(member.db, card.id, moveId ?? undefined))).toBe(
      "This card has moved since, so that move can't be undone.",
    );
    expect((await boardTitles(member.db, board)).Doing).toEqual(["Book the hall", "Print flyers"]);
  });

  it("when the move was already undone", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const { moveId } = await moveCard(member.db, card.id, { columnId: column(board, "Doing").id });
    await undoLastMove(member.db, card.id, moveId ?? undefined);

    expect(await refusal(undoLastMove(member.db, card.id, moveId ?? undefined))).toBe(
      "This card has moved since, so that move can't be undone.",
    );
    expect(await refusal(undoLastMove(member.db, card.id))).toBe(
      "This card has moved since, so that move can't be undone.",
    );
    expect((await boardTitles(member.db, board))["To do"]).toEqual(["Book the hall"]);
  });

  it("when the column it came from has been removed", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "Waiting").id, "Hear back from the caterer");
    await moveCard(member.db, card.id, { columnId: column(board, "Doing").id });
    // Column removal belongs to the column editor, which doesn't exist yet.
    const { error } = await seedDb().from("board_columns").delete().eq("id", column(board, "Waiting").id);
    if (error) throw error;

    expect(await refusal(undoLastMove(member.db, card.id))).toBe(
      'The column "Waiting" it came from has been removed.',
    );
    expect((await boardTitles(member.db, board)).Doing).toEqual(["Hear back from the caterer"]);
  });

  it("when the card has never been moved", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");

    expect(await refusal(undoLastMove(member.db, card.id))).toBe(
      "This card hasn't been moved, so there's nowhere to put it back.",
    );
  });

  it("for people who can't open the board", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const { moveId } = await moveCard(member.db, card.id, { columnId: column(board, "Doing").id });

    for (const person of [otherMember, stranger]) {
      expect(await refusal(undoLastMove(person.db, card.id, moveId ?? undefined))).toBe(
        "That card doesn't exist.",
      );
    }
    expect((await boardTitles(member.db, board)).Doing).toEqual(["Book the hall"]);
  });
});

describe("undo when the old place has been taken", () => {
  it("puts the card back just below the card that took its place", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do");
    await createCard(member.db, todo.id, "A");
    const x = await createCard(member.db, todo.id, "X");
    const b = await createCard(member.db, todo.id, "B");
    const y = await createCard(member.db, column(board, "Doing").id, "Y");

    const { moveId } = await moveCard(member.db, x.id, { columnId: column(board, "Done").id });
    await moveCard(member.db, y.id, { columnId: todo.id, beforeCardId: b.id });
    await undoLastMove(member.db, x.id, moveId ?? undefined);

    expect((await boardTitles(member.db, board))["To do"]).toEqual(["A", "Y", "X", "B"]);
    // The column's order still has room everywhere: a card can land above each of them.
    const z = await createCard(member.db, column(board, "Doing").id, "Z");
    await moveCard(member.db, z.id, { columnId: todo.id, beforeCardId: x.id });
    expect((await boardTitles(member.db, board))["To do"]).toEqual(["A", "Y", "Z", "X", "B"]);
  });
});
