import { describe, expect, it } from "vitest";
import { psqlRows, signedOutDb } from "../../test/db/harness";
import { column, refusal, sharedBoard } from "../../test/db/team";
import { archiveBoard, type Board, createBoard, getBoard, type StartingColumn } from "./boards";
import {
  addCardLink,
  addChecklistItem,
  archiveCard,
  createCard,
  findCard,
  finishCard,
  getCardDetails,
  listCardHistory,
  moveCard,
  moveCardToBoard,
  setCardAssignee,
  setCardDue,
  setCardNotes,
  setCardRepeat,
  undoLastMove,
} from "./cards";
import { addComment, listCardComments } from "./comments";
import { addField, listFields, setCardField } from "./fields";
import { addCardLabel, addLabel } from "./labels";
import { pickForMyDay } from "./my-day";
import { countUnreadNotifications, listNotifications } from "./notifications";
import { shareBoard } from "./sharing";

const LAUNCH: StartingColumn[] = [
  { name: "Ideas", type: "todo" },
  { name: "Later", type: "waiting" },
  { name: "Making", type: "doing" },
  { name: "Doing", type: "doing" },
];

/** A shared board with a card, and a second board of the owner's that nobody else is on. */
async function twoBoards(columns: StartingColumn[] = LAUNCH) {
  const team = await sharedBoard();
  const { owner, workspace, board } = team;
  const made = await createBoard(owner.db, workspace.id, "Launch", { columns });
  const launch = (await getBoard(owner.db, made.code)) as Board;
  const card = await createCard(owner.db, column(board, "Doing").id, "Book the hall");
  return { ...team, launch, card };
}

describe("finding the card a link asks for", () => {
  it("says which board it is on now, and whether it is archived", async () => {
    const { owner, board, launch, card } = await twoBoards();
    const found = { title: "Book the hall", isArchived: false, board: { id: board.id, name: board.name, code: board.code } };
    expect(await findCard(owner.db, card.id)).toEqual(found);

    await moveCardToBoard(owner.db, card.id, launch.id);
    const moved = { ...found, board: { id: launch.id, name: "Launch", code: launch.code } };
    expect(await findCard(owner.db, card.id)).toEqual(moved);

    await archiveCard(owner.db, card.id);
    expect(await findCard(owner.db, card.id)).toEqual({ ...moved, isArchived: true });
  });

  it("finds nothing for someone who isn't on its board, or for a link that names no card", async () => {
    const { owner, editor, launch, card } = await twoBoards();
    await moveCardToBoard(owner.db, card.id, launch.id);
    expect(await findCard(editor.db, card.id)).toBeNull();
    expect(await findCard(owner.db, crypto.randomUUID())).toBeNull();
    expect(await findCard(owner.db, "not-a-card")).toBeNull();
  });
});

describe("moving a card to another board", () => {
  it("lands in the column of the same type and name, with a number of the new board", async () => {
    const { owner, board, launch, card } = await twoBoards();
    await createCard(owner.db, column(launch, "Doing").id, "Already here");

    expect(await moveCardToBoard(owner.db, card.id, launch.id)).toEqual({
      boardCode: launch.code,
      columnId: column(launch, "Doing").id,
      columnName: "Doing",
      number: 2,
      columnMatched: true,
      leftBehind: { labels: [], fields: [], assignee: null },
    });
    expect((await getBoard(owner.db, board.code))?.cards).toEqual([]);
    const there = await getBoard(owner.db, launch.code);
    expect(there?.cards.map((one) => [one.title, one.number, one.columnId])).toEqual([
      ["Already here", 1, column(launch, "Doing").id],
      ["Book the hall", 2, column(launch, "Doing").id],
    ]);
  });

  it("goes to the leftmost column of its type, or says when there is none", async () => {
    const { owner, board, launch } = await twoBoards();
    const waiting = await createCard(owner.db, column(board, "Waiting").id, "Waits");
    expect(await moveCardToBoard(owner.db, waiting.id, launch.id)).toMatchObject({
      columnName: "Later",
      columnMatched: true,
    });
    const done = await createCard(owner.db, column(board, "Done").id, "Finished");
    expect(await moveCardToBoard(owner.db, done.id, launch.id)).toMatchObject({
      columnName: "Ideas",
      columnMatched: false,
    });
    const card = (await getBoard(owner.db, launch.code))?.cards.find((one) => one.id === done.id);
    expect(card).toMatchObject({ state: "open", finishedAt: null });
  });

  it("keeps the day a finished card was finished", async () => {
    const { owner, board, launch } = await twoBoards([...LAUNCH, { name: "Shipped", type: "done" }]);
    const done = await createCard(owner.db, column(board, "Done").id, "Finished");
    psqlRows(`update public.cards set finished_at = '2026-12-01T00:00:00Z' where id = '${done.id}'`);
    await moveCardToBoard(owner.db, done.id, launch.id);
    const card = (await getBoard(owner.db, launch.code))?.cards.find((one) => one.id === done.id);
    expect(new Date(card?.finishedAt ?? "").toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("keeps notes, checklist, links, days, comments, files' records and history", async () => {
    const { owner, editor, launch, card } = await twoBoards();
    await setCardNotes(owner.db, card.id, "Ask for the big one");
    await addChecklistItem(owner.db, card.id, "Call them");
    await addCardLink(owner.db, card.id, "https://example.com/hall", "The hall");
    await setCardDue(owner.db, card.id, "2027-01-08");
    await addComment(editor.db, card.id, "Any news?");
    // Seeded: what matters here is the record, not the bytes, which are kept by card.
    psqlRows(`
      insert into public.card_files (card_id, board_id, name, size_bytes, content_type, storage_path)
      select id, board_id, 'plan.txt', 4, 'text/plain', id || '/' || gen_random_uuid()
      from public.cards where id = '${card.id}'`);

    await moveCardToBoard(owner.db, card.id, launch.id);
    expect(await getCardDetails(owner.db, card.id)).toMatchObject({
      notes: "Ask for the big one",
      checklist: [{ text: "Call them" }],
      links: [{ title: "The hall" }],
      files: [{ name: "plan.txt" }],
    });
    expect((await listCardComments(owner.db, card.id)).map((one) => one.body)).toEqual(["Any news?"]);
    expect((await getBoard(owner.db, launch.code))?.cards[0].dueOn).toBe("2027-01-08");
    // What was written on the old board moved with the card, so the people there no longer read it.
    expect(await listCardHistory(editor.db, card.id)).toEqual([]);
    expect(await listCardComments(editor.db, card.id)).toEqual([]);
    expect(psqlRows(`select distinct board_id from public.card_history where card_id = '${card.id}'`)).toEqual([launch.id]);
  });

  it("matches labels by name and fields by name and type, and reports what stayed behind", async () => {
    const { owner, editor, board, launch, card } = await twoBoards();
    await addCardLabel(owner.db, card.id, { name: "Urgent" });
    await addCardLabel(owner.db, card.id, { name: "Food" });
    const urgent = await addLabel(owner.db, launch.id, "URGENT");

    const from = async (name: string, type: "number" | "text" | "checkbox" | "person") =>
      addField(owner.db, board.id, { name, type });
    const choice = async (boardId: string, options: string[]) => {
      const id = await addField(owner.db, boardId, {
        name: "Size",
        type: "choice",
        options: options.map((name) => ({ name })),
      });
      const field = (await listFields(owner.db, boardId)).find((one) => one.id === id);
      return { id, option: (name: string) => field?.options.find((one) => one.name === name)?.id as string };
    };
    const size = await choice(board.id, ["Small", "Large"]);
    const sizeThere = await choice(launch.id, ["Large", "small"]);
    const budgetThere = await addField(owner.db, launch.id, { name: "budget", type: "number" });
    await addField(owner.db, launch.id, { name: "Room", type: "number" });
    const helperThere = await addField(owner.db, launch.id, { name: "Helper", type: "person" });
    await addField(owner.db, launch.id, { name: "Host", type: "person" });

    await setCardField(owner.db, card.id, size.id, size.option("Small"));
    await setCardField(owner.db, card.id, await from("Budget", "number"), 300);
    await setCardField(owner.db, card.id, await from("Room", "text"), "A1");
    await setCardField(owner.db, card.id, await from("Paid", "checkbox"), true);
    await setCardField(owner.db, card.id, await from("Helper", "person"), owner.id);
    await setCardField(owner.db, card.id, await from("Host", "person"), editor.id);
    await setCardAssignee(owner.db, card.id, editor.id);
    const before = (await listCardHistory(owner.db, card.id)).length;

    const { leftBehind } = await moveCardToBoard(owner.db, card.id, launch.id);
    expect(leftBehind).toEqual({
      labels: ["Food"],
      fields: [
        { name: "Room", value: "A1" },
        { name: "Paid", value: "yes" },
        { name: "Host", value: editor.email },
      ],
      assignee: editor.email,
    });
    expect((await getBoard(owner.db, launch.code))?.cards[0]).toMatchObject({
      labelIds: [urgent],
      assigneeId: null,
      fields: { [sizeThere.id]: sizeThere.option("small"), [budgetThere]: 300, [helperThere]: owner.id },
    });

    const history = (await listCardHistory(owner.db, card.id)).slice(before);
    expect(history.map(({ event, field, fieldName, oldValue, newValue }) => [event, field, fieldName, oldValue, newValue])).toEqual([
      ["moved_board", "board", null, board.name, "Launch"],
      ["field_changed", "assignee", null, editor.email, null],
      ["field_changed", "custom", "Room", "A1", null],
      ["field_changed", "custom", "Paid", "yes", null],
      ["field_changed", "custom", "Host", editor.email, null],
    ]);
    expect(history[0]).toMatchObject({ fromColumn: "Doing", toColumn: "Doing" });
    // Being on the card was news about a board the editor can't open.
    expect(await listNotifications(editor.db)).toEqual([]);
  });

  it("keeps a mention of someone who isn't on the new board, as when they leave", async () => {
    const { owner, editor, launch, card } = await twoBoards();
    await addComment(owner.db, card.id, "Can you check?", { mentions: [editor.id] });
    expect((await listNotifications(editor.db)).map((one) => one.kind)).toEqual(["mentioned"]);

    await moveCardToBoard(owner.db, card.id, launch.id);
    const [thread] = await listCardComments(owner.db, card.id);
    expect(thread.mentions.map((person) => person.id)).toEqual([editor.id]);
    // What it told them is about a card they can't open now.
    expect(await listNotifications(editor.db)).toEqual([]);
    expect(await countUnreadNotifications(editor.db)).toBe(0);
    // Put on the new board, they can read it again.
    await shareBoard(owner.db, launch.id, editor.email, "viewer");
    expect((await listNotifications(editor.db)).map((one) => [one.kind, one.board.name])).toEqual([["mentioned", "Launch"]]);
  });

  it("keeps an assignee who is on both boards", async () => {
    const { owner, editor, launch, card } = await twoBoards();
    await shareBoard(owner.db, launch.id, editor.email, "editor");
    await setCardAssignee(owner.db, card.id, editor.id);
    const { leftBehind } = await moveCardToBoard(editor.db, card.id, launch.id);
    expect(leftBehind.assignee).toBeNull();
    expect((await getBoard(owner.db, launch.code))?.cards[0].assigneeId).toBe(editor.id);
    // Still one notification, now naming the new board.
    expect((await listNotifications(editor.db)).map((one) => [one.kind, one.board.name])).toEqual([["assigned", "Launch"]]);
  });

  it("leaves nothing to undo, and a repeating card comes back on its new board", async () => {
    const { owner, board, launch } = await twoBoards([...LAUNCH, { name: "Shipped", type: "done" }]);
    const card = await createCard(owner.db, column(board, "To do").id, "Water the plants");
    await moveCard(owner.db, card.id, { columnId: column(board, "Doing").id, beforeCardId: null });
    await setCardRepeat(owner.db, card.id, "daily");
    await finishCard(owner.db, card.id, true);
    expect(await moveCardToBoard(owner.db, card.id, launch.id)).toMatchObject({ columnName: "Shipped" });
    expect(await refusal(undoLastMove(owner.db, card.id))).toBeDefined();

    psqlRows(`update public.cards set comes_back_on = current_date - 1 where id = '${card.id}'`);
    const there = (await getBoard(owner.db, launch.code))?.cards.find((one) => one.id === card.id);
    expect(there?.columnId).toBe(column(launch, "Ideas").id);
  });

  it("takes the card out of the day of anyone who can't open the new board", async () => {
    const { owner, editor, launch, card } = await twoBoards();
    await pickForMyDay(owner.db, card.id);
    await pickForMyDay(editor.db, card.id);
    await moveCardToBoard(owner.db, card.id, launch.id);
    expect(psqlRows(`select user_id from public.my_day_picks where card_id = '${card.id}'`)).toEqual([owner.id]);
  });

  it("needs a card and a board the person can edit", async () => {
    const { owner, editor, viewer, stranger, board, launch, card } = await twoBoards();
    expect(await refusal(moveCardToBoard(owner.db, card.id, board.id))).toBe("The card is already on that board.");
    expect(await refusal(moveCardToBoard(editor.db, card.id, launch.id))).toBe("That board doesn't exist.");
    for (const db of [viewer.db, stranger.db]) {
      expect(await refusal(moveCardToBoard(db, card.id, launch.id))).toBe("That card doesn't exist.");
    }
    expect(await refusal(moveCardToBoard(signedOutDb(), card.id, launch.id))).toBeDefined();
    await shareBoard(owner.db, launch.id, editor.email, "viewer");
    expect(await refusal(moveCardToBoard(editor.db, card.id, launch.id))).toBe(
      "You can view that board, so you can't move a card to it.",
    );

    await archiveBoard(owner.db, launch.id);
    expect(await refusal(moveCardToBoard(owner.db, card.id, launch.id))).toBe(
      "That board is archived. Restore it first.",
    );
    await archiveCard(owner.db, card.id);
    expect(await refusal(moveCardToBoard(owner.db, card.id, launch.id))).toBe("That card doesn't exist.");
    expect(psqlRows(`select board_id from public.cards where id = '${card.id}'`)).toEqual([board.id]);
  });
});
