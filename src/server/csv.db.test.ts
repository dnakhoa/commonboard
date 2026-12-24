import { describe, expect, it } from "vitest";
import type { ImportCard } from "@/lib/csv/board-csv";
import { rowsOfText } from "@/lib/csv/read-file";
import { cardsFromSheet, guessCardsPlan } from "@/lib/csv/sheet-cards";
import { readSheet } from "@/lib/csv/sheet-plan";
import type { Db } from "@/lib/supabase/db";
import { signedOutDb } from "../../test/db/harness";
import { column, refusal, sharedBoard } from "../../test/db/team";
import { getBoard } from "./boards";
import { archiveCard, createCard, getCardDetails, listCardHistory } from "./cards";
import { exportBoardCsv, getSheetTarget, importCards } from "./csv";
import { addField, listFields } from "./fields";
import { addLabel } from "./labels";
import { listNotifications } from "./notifications";

const titles = async (db: Db, code: string) => (await getBoard(db, code))?.cards.map((card) => card.title);

describe("bringing cards in", () => {
  it("makes each card with everything the file gave it, in order", async () => {
    const { owner, editor, board } = await sharedBoard();
    const urgent = await addLabel(owner.db, board.id, "Urgent");
    const size = await addField(owner.db, board.id, { name: "Size", type: "choice", options: [{ name: "Small" }] });
    const small = (await listFields(owner.db, board.id))[0].options[0].id;
    const doing = column(board, "Doing").id;

    const ids = await importCards(editor.db, board.id, [
      {
        title: " Book the hall ",
        notes: "Ask for the big one",
        columnId: doing,
        startOn: "2027-01-04",
        dueOn: "2027-01-08",
        assigneeId: owner.id,
        labels: ["urgent", "New one"],
        checklist: [
          { text: "Call them", done: true },
          { text: "Pay", done: false },
        ],
        fields: { [size]: small },
      },
      { title: "Second" },
      { title: "Third", labels: ["new ONE"] },
    ]);

    const now = await getBoard(owner.db, board.code);
    const made = now?.labels.find((label) => label.name === "New one")?.id as string;
    expect(now?.labels.map((label) => label.name)).toEqual(["Urgent", "New one"]);
    const cards = ids.map((id) => now?.cards.find((card) => card.id === id));
    expect(cards.map((card) => [card?.title, card?.number])).toEqual([
      ["Book the hall", 1],
      ["Second", 2],
      ["Third", 3],
    ]);
    expect(cards[0]).toMatchObject({
      columnId: doing,
      startOn: "2027-01-04",
      dueOn: "2027-01-08",
      assigneeId: owner.id,
      checklist: { done: 1, total: 2 },
      fields: { [size]: small },
    });
    expect(cards[0]?.labelIds.toSorted()).toEqual([urgent, made].toSorted());
    expect(cards[1]?.columnId).toBe(column(board, "To do").id);
    expect(cards[2]?.labelIds).toEqual([made]);
    expect((await getCardDetails(owner.db, ids[0]))?.notes).toBe("Ask for the big one");
    expect((await listCardHistory(owner.db, ids[0])).map((entry) => entry.event)).toEqual(["created"]);
    // One file could hold hundreds of cards for the same person.
    expect(await listNotifications(owner.db)).toEqual([]);
  });

  it("makes none when one is refused, and says which", async () => {
    const { owner, stranger, board } = await sharedBoard();
    const elsewhere = await sharedBoard();
    const wrong: [ImportCard, string][] = [
      [{ title: " " }, "Give the card a title."],
      [{ title: "x".repeat(201) }, "Keep a card's title to 200 characters."],
      [{ title: "A", columnId: column(elsewhere.board, "Doing").id }, "That column doesn't exist."],
      [{ title: "A", assigneeId: stranger.id }, "That person isn't on this board."],
      [{ title: "A", dueOn: "2026-02-30" }, '"2026-02-30" isn\'t a day like 2026-12-24.'],
      [{ title: "A", fields: { [crypto.randomUUID()]: "x" } }, "That field doesn't exist."],
      [{ title: "A", checklist: [{ text: "x".repeat(201), done: false }] }, "Keep a checklist item to 200 characters."],
    ];
    for (const [card, message] of wrong) {
      expect(await refusal(importCards(owner.db, board.id, [{ title: "Fine", labels: ["Made"] }, card]))).toBe(
        `Card 2: ${message}`,
      );
    }
    const now = await getBoard(owner.db, board.code);
    expect([now?.cards, now?.labels]).toEqual([[], []]);
    // Nor did it use up any numbers.
    expect((await createCard(owner.db, column(board, "To do").id, "By hand")).number).toBe(1);
  });

  it("takes 500 cards and no more", async () => {
    const { owner, board } = await sharedBoard();
    const many = (n: number): ImportCard[] => Array.from({ length: n }, (_, i) => ({ title: `Card ${i + 1}` }));
    expect(await refusal(importCards(owner.db, board.id, many(501)))).toBe("Bring in up to 500 cards at a time.");
    expect(await refusal(importCards(owner.db, board.id, []))).toBe("There are no cards to bring in.");
    expect(await importCards(owner.db, board.id, many(500))).toHaveLength(500);
    expect(await titles(owner.db, board.code)).toEqual(many(500).map((card) => card.title));
  });

  it("isn't for a viewer, a stranger or someone signed out", async () => {
    const { owner, viewer, stranger, board } = await sharedBoard();
    const cards = [{ title: "Mine" }];
    expect(await refusal(importCards(viewer.db, board.id, cards))).toBe(
      "You can view this board, so you can't add cards to it.",
    );
    expect(await refusal(importCards(stranger.db, board.id, cards))).toBe("That board doesn't exist.");
    expect(await refusal(importCards(signedOutDb(), board.id, cards))).toBeDefined();
    expect(await titles(owner.db, board.code)).toEqual([]);
  });
});

describe("a board as a file", () => {
  it("holds its cards column by column, and brings them into another board the same", async () => {
    const { owner, viewer, board } = await sharedBoard();
    const add = (boardId: string) => addField(owner.db, boardId, { name: "Budget", type: "number" });
    const budget = await add(board.id);
    const first: ImportCard = {
      title: "=1+1",
      notes: 'Say "hello",\nthen go',
      columnId: column(board, "Doing").id,
      dueOn: "2027-01-08",
      assigneeId: viewer.id,
      labels: ["Food, drink", "Urgent"],
      checklist: [
        { text: "Call them", done: true },
        { text: "Pay", done: false },
      ],
      fields: { [budget]: 12.5 },
    };
    const [, , gone] = await importCards(owner.db, board.id, [
      first,
      { title: "Second", columnId: column(board, "To do").id },
      { title: "Archived" },
    ]);
    await archiveCard(owner.db, gone);

    // Anyone who can open the board can take it with them.
    const file = (await exportBoardCsv(viewer.db, board.id)) as string;
    expect(file).toContain("'=1+1,Doing");
    const target = (await getSheetTarget(owner.db, board.code))!;
    const sheet = readSheet(rowsOfText(file))!;
    const plan = guessCardsPlan(sheet, target);
    expect(cardsFromSheet(sheet, plan, target)).toMatchObject({ cards: [], repeated: [2, 3] });
    const read = cardsFromSheet(sheet, { ...plan, keepRepeated: true }, target);
    expect(read.inNotes).toEqual([]);
    expect(read.cards.map((card) => card.title)).toEqual(["Second", "=1+1"]);
    expect({ ...read.cards[1], labels: read.cards[1].labels?.toSorted() }).toEqual(first);
  });

  it("takes cards in from anyone but a viewer", async () => {
    const { owner, editor, viewer, admin, board } = await sharedBoard();
    const canEdit = async (db: Db) => (await getSheetTarget(db, board.code))?.canEdit;
    expect(await canEdit(owner.db)).toBe(true);
    expect(await canEdit(editor.db)).toBe(true);
    expect(await canEdit(viewer.db)).toBe(false);
    expect(await canEdit(admin.db)).toBe(true); // who isn't on the list, and owns every board
  });

  it("is nothing to someone who can't open the board", async () => {
    const { stranger, board } = await sharedBoard();
    expect(await exportBoardCsv(stranger.db, board.id)).toBeNull();
    expect(await getSheetTarget(stranger.db, board.code)).toBeNull();
  });
});
