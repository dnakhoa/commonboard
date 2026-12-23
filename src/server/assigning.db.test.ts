import { describe, expect, it } from "vitest";
import type { Db } from "@/lib/supabase/db";
import { psqlRows, seedDb, signedOutDb } from "../../test/db/harness";
import { column, refusal, sharedBoard } from "../../test/db/team";
import { getBoard } from "./boards";
import { archiveCard, createCard, listCardHistory, setCardAssignee } from "./cards";
import { removeFromBoard } from "./sharing";
import { listMyWork } from "./work";

async function sharedCard() {
  const team = await sharedBoard();
  const card = await createCard(team.owner.db, column(team.board, "To do").id, "Book the hall");
  return { ...team, card };
}

const assigneeOf = async (db: Db, code: string, cardId: string) =>
  (await getBoard(db, code))?.cards.find((card) => card.id === cardId)?.assigneeId;

describe("assigning a card", () => {
  it("gives it to one person on the board, then another, then nobody", async () => {
    const { owner, editor, viewer, workspace, board, card } = await sharedCard();

    await setCardAssignee(owner.db, card.id, editor.id);
    expect(await assigneeOf(owner.db, board.code, card.id)).toBe(editor.id);
    expect((await listMyWork(owner.db, workspace.id))[0].assigneeId).toBe(editor.id);

    await setCardAssignee(editor.db, card.id, viewer.id);
    expect(await assigneeOf(owner.db, board.code, card.id)).toBe(viewer.id);

    await setCardAssignee(editor.db, card.id, null);
    expect(await assigneeOf(owner.db, board.code, card.id)).toBeNull();
  });

  it("writes each change to the card's history by name, and nothing when nothing changed", async () => {
    const { owner, editor, card } = await sharedCard();
    await editor.db.auth.updateUser({ data: { display_name: "Minh" } });

    await setCardAssignee(owner.db, card.id, owner.id);
    await setCardAssignee(owner.db, card.id, owner.id);
    await setCardAssignee(owner.db, card.id, editor.id);
    await setCardAssignee(owner.db, card.id, null);

    const history = await listCardHistory(owner.db, card.id);
    expect(history.slice(1).map(({ event, field, oldValue, newValue }) => [event, field, oldValue, newValue])).toEqual([
      ["field_changed", "assignee", null, owner.email],
      ["field_changed", "assignee", owner.email, "Minh"],
      ["field_changed", "assignee", "Minh", null],
    ]);
  });

  it("refuses someone who isn't on the board, a workspace admin who isn't on it too", async () => {
    const { owner, admin, stranger, board, card } = await sharedCard();
    for (const person of [admin, stranger]) {
      expect(await refusal(setCardAssignee(owner.db, card.id, person.id))).toBe("That person isn't on this board.");
    }
    expect(await assigneeOf(owner.db, board.code, card.id)).toBeNull();
  });

  it("refuses a viewer, a stranger and someone signed out", async () => {
    const { owner, viewer, stranger, board, card } = await sharedCard();
    expect(await refusal(setCardAssignee(viewer.db, card.id, viewer.id))).toBe("That card doesn't exist.");
    expect(await refusal(setCardAssignee(stranger.db, card.id, stranger.id))).toBe("That card doesn't exist.");
    expect(await refusal(setCardAssignee(signedOutDb(), card.id, owner.id))).toBeDefined();
    expect(await assigneeOf(owner.db, board.code, card.id)).toBeNull();
  });

  it("refuses an archived card", async () => {
    const { owner, card } = await sharedCard();
    await archiveCard(owner.db, card.id);
    expect(await refusal(setCardAssignee(owner.db, card.id, owner.id))).toBe("That card doesn't exist.");
  });
});

describe("coming off a board", () => {
  it("unassigns the person's cards there, archived ones too, and leaves everyone else's", async () => {
    const { owner, editor, viewer, board, card } = await sharedCard();
    const archived = await createCard(owner.db, column(board, "To do").id, "Old idea");
    const kept = await createCard(owner.db, column(board, "To do").id, "Print the flyers");
    await setCardAssignee(owner.db, card.id, editor.id);
    await setCardAssignee(owner.db, archived.id, editor.id);
    await setCardAssignee(owner.db, kept.id, viewer.id);
    await archiveCard(owner.db, archived.id);

    await removeFromBoard(owner.db, board.id, editor.id);

    expect(await assigneeOf(owner.db, board.code, card.id)).toBeNull();
    expect(await assigneeOf(owner.db, board.code, kept.id)).toBe(viewer.id);
    expect(psqlRows(`select count(*) from public.cards where assignee_id = '${editor.id}'`)).toEqual(["0"]);
    expect((await listCardHistory(owner.db, card.id)).at(-1)).toMatchObject({
      field: "assignee",
      oldValue: editor.email,
      newValue: null,
    });
  });

  it("happens when they leave by themselves and when their account goes", async () => {
    const { owner, editor, viewer, board, card } = await sharedCard();
    const second = await createCard(owner.db, column(board, "To do").id, "Print the flyers");
    await setCardAssignee(owner.db, card.id, editor.id);
    await setCardAssignee(owner.db, second.id, viewer.id);

    await removeFromBoard(editor.db, board.id, editor.id);
    const { error } = await seedDb().auth.admin.deleteUser(viewer.id);
    expect(error).toBeNull();

    expect(await assigneeOf(owner.db, board.code, card.id)).toBeNull();
    expect(await assigneeOf(owner.db, board.code, second.id)).toBeNull();
  });

  it("doesn't stand in the way of a whole board going", async () => {
    const { owner, editor, board, card } = await sharedCard();
    await setCardAssignee(owner.db, card.id, editor.id);
    const { error } = await seedDb().from("boards").delete().eq("id", board.id);
    expect(error).toBeNull();
    expect(await getBoard(owner.db, board.code)).toBeNull();
  });
});
