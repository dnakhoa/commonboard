import { describe, expect, it } from "vitest";
import { type Board, addColumn, getBoard, moveColumn, removeColumn, updateBoard, updateColumn } from "./boards";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { createCard, moveCard } from "./cards";
import type { Db } from "@/lib/supabase/db";
import type { BoardColour } from "@/lib/boards/colours";

async function columnsOf(db: Db, code: string) {
  return ((await getBoard(db, code)) as Board).columns.map((c) => `${c.name}:${c.type}`);
}

describe("editing a board", () => {
  it("renames a board and changes or takes off its icon", async () => {
    const { member, board } = await boardWithTeam();

    await updateBoard(member.db, board.id, "  Thesis  ", "🎓");
    expect(await getBoard(member.db, board.code)).toMatchObject({ name: "Thesis", icon: "🎓" });

    await updateBoard(member.db, board.id, "Thesis", null);
    expect((await getBoard(member.db, board.code))?.icon).toBeNull();
  });

  it("refuses a blank name and people who can't change the board", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();

    expect(await refusal(updateBoard(member.db, board.id, " ", null))).toBe("Give the board a name.");
    for (const person of [otherMember, stranger]) {
      expect(await refusal(updateBoard(person.db, board.id, "Mine now", null))).toBeDefined();
    }
    expect((await getBoard(member.db, board.code))?.name).toBe("Open day");
  });
});

describe("a board's colour", () => {
  it("changes when asked and stays when not", async () => {
    const { member, board } = await boardWithTeam();
    expect(board.colour).toBe("lavender");

    await updateBoard(member.db, board.id, "Open day", null, "peach");
    expect((await getBoard(member.db, board.code))?.colour).toBe("peach");

    await updateBoard(member.db, board.id, "Open day 2", null);
    expect(await getBoard(member.db, board.code)).toMatchObject({ name: "Open day 2", colour: "peach" });
  });

  it("refuses a colour that isn't one of the six", async () => {
    const { member, board } = await boardWithTeam();

    expect(await refusal(updateBoard(member.db, board.id, "Open day", null, "teal" as BoardColour))).toBe(
      "Pick one of the six board colours.",
    );
    expect((await getBoard(member.db, board.code))?.colour).toBe("lavender");
  });

  it("refuses people who can't change the board", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();

    for (const person of [otherMember, stranger]) {
      expect(await refusal(updateBoard(person.db, board.id, "Open day", null, "rose"))).toBeDefined();
    }
    expect((await getBoard(member.db, board.code))?.colour).toBe("lavender");
  });
});

describe("editing a board's columns", () => {
  it("adds a column at the end or before another, and refuses a name already used", async () => {
    const { member, board } = await boardWithTeam();

    await addColumn(member.db, board.id, "Reading", "doing");
    await addColumn(member.db, board.id, "Ideas", "todo", column(board, "To do").id);

    expect(await columnsOf(member.db, board.code)).toEqual([
      "Ideas:todo",
      "To do:todo",
      "Doing:doing",
      "Waiting:waiting",
      "Done:done",
      "Not doing:set_aside",
      "Reading:doing",
    ]);
    expect(await refusal(addColumn(member.db, board.id, "reading", "todo"))).toBe(
      'There\'s already a column called "reading".',
    );
  });

  it("renames and retypes a column, stamping its cards finished when it becomes done", async () => {
    const { member, board } = await boardWithTeam();
    const waiting = column(board, "Waiting");
    const card = await createCard(member.db, waiting.id, "Hear back from the venue");

    await updateColumn(member.db, waiting.id, "Shipped", "done");
    let after = (await getBoard(member.db, board.code)) as Board;
    expect(after.cards.find((k) => k.id === card.id)).toMatchObject({ state: "done" });
    expect(after.cards.find((k) => k.id === card.id)?.finishedAt).not.toBeNull();

    await updateColumn(member.db, waiting.id, "Waiting", "waiting");
    after = (await getBoard(member.db, board.code)) as Board;
    expect(after.cards.find((k) => k.id === card.id)?.finishedAt).toBeNull();
  });

  it("moves a column left, right and to the end", async () => {
    const { member, board } = await boardWithTeam();

    await moveColumn(member.db, column(board, "Done").id, column(board, "To do").id);
    expect((await columnsOf(member.db, board.code))[0]).toBe("Done:done");

    await moveColumn(member.db, column(board, "Done").id);
    expect((await columnsOf(member.db, board.code)).at(-1)).toBe("Done:done");
  });

  it("removes an empty column at once, and asks where a column's cards go before removing it", async () => {
    const { member, board } = await boardWithTeam();
    const waiting = column(board, "Waiting");
    const todo = column(board, "To do");
    await createCard(member.db, todo.id, "Already here");
    const a = await createCard(member.db, waiting.id, "A");
    const b = await createCard(member.db, waiting.id, "B");

    await removeColumn(member.db, column(board, "Not doing").id);
    expect(await refusal(removeColumn(member.db, waiting.id))).toBe("Say where this column's cards should go first.");

    await removeColumn(member.db, waiting.id, todo.id);
    const after = (await getBoard(member.db, board.code)) as Board;
    expect(after.columns.map((c) => c.name)).toEqual(["To do", "Doing", "Done"]);
    expect(after.cards.filter((k) => k.columnId === todo.id).map((k) => k.title)).toEqual(["Already here", "A", "B"]);
    // Cards moved in from a removed column still move normally afterwards.
    await moveCard(member.db, a.id, { columnId: todo.id, beforeCardId: b.id });
  });

  it("keeps a board's last column", async () => {
    const { member, board } = await boardWithTeam();
    const [last, ...rest] = board.columns;
    for (const each of rest) await removeColumn(member.db, each.id);

    expect(await refusal(removeColumn(member.db, last.id))).toBe("A board needs at least one column.");
  });

  it("refuses column changes from people who can't change the board", async () => {
    const { otherMember, stranger, board } = await boardWithTeam();
    for (const person of [otherMember, stranger]) {
      expect(await refusal(addColumn(person.db, board.id, "Mine", "todo"))).toBeDefined();
      expect(await refusal(updateColumn(person.db, column(board, "Done").id, "Mine", "done"))).toBeDefined();
      expect(await refusal(removeColumn(person.db, column(board, "Not doing").id))).toBeDefined();
    }
  });
});
