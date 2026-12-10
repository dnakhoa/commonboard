import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cardFace } from "@/lib/cards/card-face";
import { type Person, seedDb, seedPerson, signedOutDb } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { type Board, createBoard, getBoard } from "./boards";
import { createCard, listCardHistory } from "./cards";
import { ensureMyWorkspace } from "./workspaces";

describe("quick-adding a card", () => {
  it("puts the card at the foot of the column it was typed into", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do");

    const card = await createCard(member.db, todo.id, "Book the hall");

    const after = await getBoard(member.db, board.code);
    expect(after?.cards).toEqual([card]);
    expect(card).toMatchObject({
      columnId: todo.id,
      number: 1,
      title: "Book the hall",
      state: "open",
      finishedAt: null,
      dueOn: null,
      assigneeId: null,
    });
  });

  it("reads a card's due date and assignee with the board", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    // Seeded: no public call sets these yet.
    const { error } = await seedDb()
      .from("cards")
      .update({ due_on: "2026-12-10", assignee_id: member.id })
      .eq("id", card.id);
    if (error) throw error;

    const after = await getBoard(member.db, board.code);
    expect(after?.cards[0]).toMatchObject({ dueOn: "2026-12-10", assigneeId: member.id });
  });

  it("shows the day a card was finished in its workspace's time zone", async () => {
    const mai = await seedPerson("admin", { timeZone: "Pacific/Auckland" });
    const workspace = await ensureMyWorkspace(mai.db);
    const created = await createBoard(mai.db, workspace.id, "Open day");
    const board = (await getBoard(mai.db, created.code)) as Board;
    const card = await createCard(mai.db, column(board, "Done").id, "Book the hall");
    // Seeded: finished late in the evening, UTC, which is the next morning in Auckland.
    const { error } = await seedDb()
      .from("cards")
      .update({ finished_at: "2026-12-02T23:30:00Z" })
      .eq("id", card.id);
    if (error) throw error;

    const after = (await getBoard(mai.db, board.code)) as Board;
    expect(after.timeZone).toBe("Pacific/Auckland");
    expect(cardFace(after.cards[0], column(after, "Done"), after.timeZone).meta?.label).toBe(
      "Done 3 Dec",
    );
  });

  it("numbers cards per board and keeps each column in the order cards were added", async () => {
    const { member, workspace, board } = await boardWithTeam();
    const todo = column(board, "To do");
    const doing = column(board, "Doing");
    const titles = Array.from({ length: 40 }, (_, i) => `Task ${i + 1}`);

    for (const title of titles.slice(0, 20)) await createCard(member.db, todo.id, title);
    await createCard(member.db, doing.id, "Print flyers");
    for (const title of titles.slice(20)) await createCard(member.db, todo.id, title);

    const after = (await getBoard(member.db, board.code)) as Board;
    const inTodo = after.cards.filter((card) => card.columnId === todo.id);
    expect(inTodo.map((card) => card.title)).toEqual(titles);
    expect(inTodo.map((card) => card.number)).toEqual([
      ...Array.from({ length: 20 }, (_, i) => i + 1),
      ...Array.from({ length: 20 }, (_, i) => i + 22),
    ]);
    expect(after.cards.find((card) => card.columnId === doing.id)?.number).toBe(21);

    const otherBoard = await createBoard(member.db, workspace.id, "Newsletter");
    const otherTodo = column((await getBoard(member.db, otherBoard.code)) as Board, "To do");
    expect((await createCard(member.db, otherTodo.id, "Pick a theme")).number).toBe(1);
  });

  it("trims the title and refuses a blank or overlong one, leaving the board unchanged", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do");

    expect(await refusal(createCard(member.db, todo.id, "   "))).toBe("Give the card a title.");
    expect(await refusal(createCard(member.db, todo.id, "x".repeat(201)))).toBe(
      "Keep the card's title to 200 characters.",
    );
    expect((await getBoard(member.db, board.code))?.cards).toEqual([]);

    const card = await createCard(member.db, todo.id, "  Order chairs ");
    expect(card).toMatchObject({ title: "Order chairs", number: 1 });
  });
});

describe("a card's state", () => {
  it("follows its column's type, and a card made in a done column is finished when made", async () => {
    const { member, board } = await boardWithTeam();
    const before = Date.now();

    const waiting = await createCard(member.db, column(board, "Waiting").id, "Hear back from the caterer");
    const done = await createCard(member.db, column(board, "Done").id, "Send the invites");
    const notDoing = await createCard(member.db, column(board, "Not doing").id, "Hire a magician");

    expect(waiting).toMatchObject({ state: "open", finishedAt: null });
    expect(notDoing).toMatchObject({ state: "set_aside", finishedAt: null });
    expect(done.state).toBe("done");
    const finished = Date.parse(done.finishedAt ?? "");
    expect(finished).toBeGreaterThanOrEqual(before - 5_000);
    expect(finished).toBeLessThanOrEqual(Date.now() + 5_000);
  });
});

describe("a card's history", () => {
  it("starts with a created row naming the column the card was made in", async () => {
    const { member, board } = await boardWithTeam();
    const doing = column(board, "Doing");

    const card = await createCard(member.db, doing.id, "Draft the programme");

    const history = await listCardHistory(member.db, card.id);
    expect(history).toMatchObject([
      { event: "created", fromColumn: null, toColumn: "Doing", at: expect.any(String) },
    ]);
  });
});

describe("who can add and see cards", () => {
  async function boardWithCard() {
    const people = await boardWithTeam();
    const todo = column(people.board, "To do");
    const card = await createCard(people.member.db, todo.id, "Book the hall");
    return { ...people, todo, card };
  }

  it("lets a workspace admin add cards to a board they aren't on", async () => {
    const { admin, board, todo } = await boardWithCard();

    const card = await createCard(admin.db, todo.id, "Check the budget");

    expect(card.number).toBe(2);
    expect((await getBoard(admin.db, board.code))?.cards.map((c) => c.title)).toEqual([
      "Book the hall",
      "Check the budget",
    ]);
  });

  it("refuses people who can't open the board the same way as a column that doesn't exist", async () => {
    const { otherMember, stranger, member, board, todo } = await boardWithCard();

    for (const person of [otherMember, stranger]) {
      expect(await refusal(createCard(person.db, todo.id, "Sneaky"))).toBe("That column doesn't exist.");
      expect(await refusal(createCard(person.db, randomUUID(), "Sneaky"))).toBe(
        "That column doesn't exist.",
      );
    }
    expect(await refusal(createCard(signedOutDb(), todo.id, "Sneaky"))).toBeDefined();
    expect((await getBoard(member.db, board.code))?.cards.map((c) => c.title)).toEqual([
      "Book the hall",
    ]);
  });

  it("keeps cards and their history out of reach of people who can't open the board", async () => {
    const { otherMember, stranger, member, card } = await boardWithCard();
    const cardsSeenBy = async (person: Person) => {
      const { data, error } = await person.db.from("cards").select("id").eq("id", card.id);
      if (error) throw error;
      return data.length;
    };

    expect(await cardsSeenBy(member)).toBe(1);
    for (const person of [otherMember, stranger]) {
      expect(await cardsSeenBy(person)).toBe(0);
      expect(await listCardHistory(person.db, card.id)).toEqual([]);
    }
  });

  it("refuses writes that skip the card service, and history written by anyone but the database", async () => {
    const { member, board, todo, card } = await boardWithCard();

    const added = await member.db.from("cards").insert({
      board_id: board.id,
      column_id: todo.id,
      position: "z",
      number: 99,
      title: "Sideways",
    });
    const renamed = await member.db.from("cards").update({ title: "Mine" }).eq("id", card.id);
    const forged = await member.db
      .from("card_history")
      .insert({ card_id: card.id, board_id: board.id, event: "created" });
    const forgedWithSecretKey = await seedDb()
      .from("card_history")
      .insert({ card_id: card.id, board_id: board.id, event: "created" });

    expect([added, renamed, forged, forgedWithSecretKey].map((r) => r.error?.code)).toEqual([
      "42501",
      "42501",
      "42501",
      "42501",
    ]);
    expect((await getBoard(member.db, board.code))?.cards.map((c) => c.title)).toEqual([
      "Book the hall",
    ]);
    expect(await listCardHistory(member.db, card.id)).toHaveLength(1);
  });
});
