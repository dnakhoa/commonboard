import { describe, expect, it } from "vitest";
import { backdateLatestHistory } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { type Board, createBoard, getBoard } from "./boards";
import { todayIn } from "@/lib/calendar/calendar";
import { createCard, moveCard } from "./cards";
import { listMyDay, pickForMyDay } from "./my-day";
import {
  addEmptySomedayColumn,
  addSomedayColumn,
  bringToToday,
  listSomeday,
  removeEmptySomedayColumn,
  sendToSomeday,
  undoBringToToday,
  undoSomedayColumn,
} from "./someday";

/** The titles in `name`, top to bottom, read again as `db` sees the board. */
async function titlesIn(db: Parameters<typeof getBoard>[0], board: Board, name: string) {
  const now = (await getBoard(db, board.code)) as Board;
  const id = column(now, name).id;
  return now.cards.filter((card) => card.columnId === id).map((card) => card.title);
}

describe("Sending a card to Someday", () => {
  it("moves it to the foot of the board's first set-aside column", async () => {
    const { member, board } = await boardWithTeam();
    const parked = await createCard(member.db, column(board, "Not doing").id, "Learn the cello");
    const card = await createCard(member.db, column(board, "To do").id, "Repot the monstera");

    const sent = await sendToSomeday(member.db, card.id);

    expect(sent).toEqual({ columnNeeded: false, columnId: column(board, "Not doing").id, moveId: expect.any(Number) });
    expect(await titlesIn(member.db, board, "Not doing")).toEqual([parked.title, card.title]);
    expect(await titlesIn(member.db, board, "To do")).toEqual([]);
  });

  it("moves nothing and says a column is needed when the board has no set-aside column", async () => {
    const { member, board } = await boardWithoutSomeday();
    const card = await createCard(member.db, column(board, "To do").id, "Call mum");

    expect(await sendToSomeday(member.db, card.id)).toEqual({ columnNeeded: true });
    expect(await titlesIn(member.db, board, "To do")).toEqual([card.title]);
  });
});

describe("Adding a Someday column", () => {
  it("adds a set-aside column named Someday at the board's right end, holding the card", async () => {
    const { member, board } = await boardWithoutSomeday();
    const card = await createCard(member.db, column(board, "To do").id, "Call mum");

    await addSomedayColumn(member.db, card.id);

    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.columns.map((c) => [c.name, c.type])).toEqual([
      ["To do", "todo"],
      ["Doing", "doing"],
      ["Done", "done"],
      ["Someday", "set_aside"],
    ]);
    expect(await titlesIn(member.db, board, "Someday")).toEqual([card.title]);
  });

  it("is undone by moving the card back and removing the empty column", async () => {
    const { member, board } = await boardWithoutSomeday();
    const card = await createCard(member.db, column(board, "To do").id, "Call mum");

    const added = await addSomedayColumn(member.db, card.id);
    await undoSomedayColumn(member.db, card.id, added);

    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.columns.map((c) => c.name)).toEqual(["To do", "Doing", "Done"]);
    expect(await titlesIn(member.db, board, "To do")).toEqual([card.title]);
  });
});

describe("Home's Someday shelf", () => {
  it("lists set-aside cards on every board the person can open, newest arrival first, six at most", async () => {
    const { member, otherMember, stranger, workspace, board } = await boardWithTeam();
    const made = await createBoard(member.db, workspace.id, "Personal to-dos", {
      columns: [
        { name: "To do", type: "todo" },
        { name: "Someday", type: "set_aside" },
      ],
    });
    const personal = (await getBoard(member.db, made.code)) as Board;
    const parkedOn = [column(board, "Not doing").id, column(personal, "Someday").id];

    const titles = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
    for (const [i, title] of titles.entries()) {
      const card = await createCard(member.db, parkedOn[i % 2], title);
      backdateLatestHistory(card.id, new Date(Date.UTC(2026, 11, 1 + i)));
    }
    const late = await createCard(member.db, column(personal, "To do").id, "Moved in today");
    backdateLatestHistory(late.id, new Date(Date.UTC(2026, 10, 1)));
    await sendToSomeday(member.db, late.id);
    await createCard(member.db, column(board, "To do").id, "Not parked");

    const shelf = await listSomeday(member.db, workspace.id);
    expect(shelf.cards.map((card) => [card.title, card.board.name])).toEqual([
      ["Moved in today", "Personal to-dos"],
      ["Eight", "Personal to-dos"],
      ["Seven", "Open day"],
      ["Six", "Personal to-dos"],
      ["Five", "Open day"],
      ["Four", "Personal to-dos"],
    ]);
    expect(shelf.more).toBe(3);

    // Only boards the person can open.
    expect(await listSomeday(otherMember.db, workspace.id)).toEqual({ cards: [], more: 0 });
    expect(await listSomeday(stranger.db, workspace.id)).toEqual({ cards: [], more: 0 });
  });
});

describe("The sun on a Someday sticker", () => {
  it("moves the card to the board's first to-do column and puts it in today's My Day", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "Not doing").id, "Learn the cello");

    await bringToToday(member.db, card.id);

    expect(await titlesIn(member.db, board, "To do")).toEqual([card.title]);
    expect(await listMyDay(member.db, todayIn(new Date(), board.timeZone))).toEqual([card.id]);
  });

  it("moves it to the leftmost column when the board has no to-do column", async () => {
    const { member, workspace } = await boardWithTeam();
    const made = await createBoard(member.db, workspace.id, "Reading", {
      columns: [
        { name: "Reading", type: "doing" },
        { name: "Read", type: "done" },
        { name: "One day", type: "set_aside" },
      ],
    });
    const board = (await getBoard(member.db, made.code)) as Board;
    const card = await createCard(member.db, column(board, "One day").id, "Middlemarch");

    await bringToToday(member.db, card.id);

    expect(await titlesIn(member.db, board, "Reading")).toEqual([card.title]);
  });

  it("is undone: back in its place among the cards set aside, and off My Day", async () => {
    const { member, board } = await boardWithTeam();
    const aside = column(board, "Not doing").id;
    const card = await createCard(member.db, aside, "Learn the cello");
    await createCard(member.db, aside, "Bake bread");

    const { moveId } = await bringToToday(member.db, card.id);
    await undoBringToToday(member.db, card.id, moveId!);

    expect(await titlesIn(member.db, board, "Not doing")).toEqual(["Learn the cello", "Bake bread"]);
    expect(await listMyDay(member.db, todayIn(new Date(), board.timeZone))).toEqual([]);
  });

  it("isn't undone once the card has moved on, and it stays on My Day", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "Not doing").id, "Learn the cello");
    const { moveId } = await bringToToday(member.db, card.id);
    await moveCard(member.db, card.id, { columnId: column(board, "Doing").id });

    expect(await refusal(undoBringToToday(member.db, card.id, moveId!))).toBe(
      "This card has moved since, so that move can't be undone.",
    );
    expect(await titlesIn(member.db, board, "Doing")).toEqual([card.title]);
    expect(await listMyDay(member.db, todayIn(new Date(), board.timeZone))).toEqual([card.id]);
  });

  it("leaves the card where it is when My Day is full", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do").id;
    for (const title of ["A", "B", "C"]) await pickForMyDay(member.db, (await createCard(member.db, todo, title)).id);
    const card = await createCard(member.db, column(board, "Not doing").id, "Learn the cello");

    expect(await refusal(bringToToday(member.db, card.id))).toBe("My Day holds three. Take one off to add another.");
    expect(await titlesIn(member.db, board, "Not doing")).toEqual([card.title]);
  });

  it("changes nothing at all when the pick is refused: it picks and moves in one go", async () => {
    const { member, board } = await boardWithTeam();
    const today = todayIn(new Date(), board.timeZone);
    const todo = column(board, "To do").id;
    const picked: string[] = [];
    for (const title of ["A", "B", "C"]) {
      const made = await createCard(member.db, todo, title);
      await pickForMyDay(member.db, made.id);
      picked.push(made.id);
    }
    const card = await createCard(member.db, column(board, "Not doing").id, "Learn the cello");
    const before = (await getBoard(member.db, board.code)) as Board;

    expect(await refusal(bringToToday(member.db, card.id))).toBe("My Day holds three. Take one off to add another.");

    const after = (await getBoard(member.db, board.code)) as Board;
    expect(after.cards.map((c) => [c.id, c.columnId])).toEqual(
      before.cards.map((c) => [c.id, c.columnId]),
    );
    expect(await listMyDay(member.db, today)).toEqual(picked);
  });
});

describe("Someday and strangers", () => {
  it("refuses every change to a card the person can't open", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Call mum");
    const added = await addSomedayColumn(member.db, card.id);

    for (const outsider of [otherMember, stranger]) {
      expect(await refusal(sendToSomeday(outsider.db, card.id))).toBe("That card doesn't exist.");
      expect(await refusal(addSomedayColumn(outsider.db, card.id))).toBe("That card doesn't exist.");
      expect(await refusal(undoSomedayColumn(outsider.db, card.id, added))).toBe("That card doesn't exist.");
      expect(await refusal(bringToToday(outsider.db, card.id))).toBe("That card doesn't exist.");
      expect(await refusal(addEmptySomedayColumn(outsider.db, card.id))).toBe("That card doesn't exist.");
      expect(await refusal(removeEmptySomedayColumn(outsider.db, card.id, added.columnId))).toBe("That card doesn't exist.");
    }
    expect(await titlesIn(member.db, board, "Not doing")).toEqual([card.title]);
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
