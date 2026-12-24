import { describe, expect, it } from "vitest";
import type { Db } from "@/lib/supabase/db";
import { signedOutDb } from "../../test/db/harness";
import { column, refusal, sharedBoard } from "../../test/db/team";
import { archiveCard, createCard, setCardAssignee } from "./cards";
import { addComment, deleteComment, editComment } from "./comments";
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsRead,
} from "./notifications";
import { removeFromBoard, setBoardRole } from "./sharing";

async function sharedCard() {
  const team = await sharedBoard();
  const card = await createCard(team.owner.db, column(team.board, "To do").id, "Book the hall");
  return { ...team, card };
}

const kinds = async (db: Db) => (await listNotifications(db)).map((each) => each.kind);

describe("being told", () => {
  it("that a card was given to you, with the card, the board and who did it", async () => {
    const { owner, editor, board, card } = await sharedCard();
    await setCardAssignee(owner.db, card.id, editor.id);

    expect(await listNotifications(editor.db)).toEqual([
      {
        id: expect.any(Number),
        kind: "assigned",
        actorName: owner.email,
        at: expect.any(String),
        readAt: null,
        card: { id: card.id, number: 1, title: "Book the hall", isArchived: false },
        board: { id: board.id, code: board.code, name: "Open day", icon: null, colour: board.colour },
        comment: null,
      },
    ]);
    expect(await countUnreadNotifications(editor.db)).toBe(1);
    expect(await kinds(owner.db)).toEqual([]);
  });

  it("takes back a card given by mistake while it's unread, and keeps it once read", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    await setCardAssignee(owner.db, card.id, editor.id);
    await setCardAssignee(owner.db, card.id, viewer.id);
    expect(await kinds(editor.db)).toEqual([]);
    expect(await kinds(viewer.db)).toEqual(["assigned"]);

    await markAllNotificationsRead(viewer.db);
    await setCardAssignee(owner.db, card.id, null);
    expect(await kinds(viewer.db)).toEqual(["assigned"]);
  });

  it("of a mention, a reply in your thread and a comment on your card, each comment once", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    await setCardAssignee(owner.db, card.id, editor.id);
    await markAllNotificationsRead(editor.db);

    const thread = await addComment(viewer.db, card.id, "Is there parking?");
    expect(await kinds(editor.db)).toEqual(["commented", "assigned"]);

    // The viewer started the thread; the editor has the card and is mentioned too.
    const reply = await addComment(owner.db, card.id, "Ask at the desk.", { replyTo: thread, mentions: [editor.id] });
    expect(await kinds(editor.db)).toEqual(["mentioned", "commented", "assigned"]);
    expect(await listNotifications(viewer.db)).toMatchObject([
      { kind: "replied", actorName: owner.email, comment: { id: reply, body: "Ask at the desk." } },
    ]);

    await setCardAssignee(owner.db, card.id, viewer.id);
    await addComment(owner.db, card.id, "Or at the gate.", { replyTo: thread });
    expect(await kinds(viewer.db)).toEqual(["replied", "assigned", "replied"]);
    expect(await kinds(owner.db)).toEqual([]);
  });

  it("never of what you did yourself", async () => {
    const { owner, card } = await sharedCard();
    await setCardAssignee(owner.db, card.id, owner.id);
    const thread = await addComment(owner.db, card.id, "Note to self", { mentions: [owner.id] });
    await addComment(owner.db, card.id, "And again", { replyTo: thread });
    expect(await listNotifications(owner.db)).toEqual([]);
    expect(await countUnreadNotifications(owner.db)).toBe(0);
  });

  it("of a mention an edit adds, and not twice of one it keeps", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    const comment = await addComment(owner.db, card.id, "Can you check?", { mentions: [editor.id] });
    await markAllNotificationsRead(editor.db);

    await editComment(owner.db, comment, "Can you both check?", [editor.id, viewer.id]);
    expect(await countUnreadNotifications(editor.db)).toBe(0);
    expect(await kinds(viewer.db)).toEqual(["mentioned"]);
  });

  it("no longer of a comment that was deleted", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    const alone = await addComment(owner.db, card.id, "Alone", { mentions: [editor.id] });
    const answered = await addComment(owner.db, card.id, "Answered", { mentions: [editor.id] });
    await addComment(viewer.db, card.id, "Yes", { replyTo: answered });
    expect(await kinds(editor.db)).toEqual(["mentioned", "mentioned"]);

    await deleteComment(owner.db, alone);
    await deleteComment(owner.db, answered);
    expect(await kinds(editor.db)).toEqual([]);
    expect(await kinds(owner.db)).toEqual(["replied"]);
  });

  it("nothing of a board you have come off", async () => {
    const { owner, editor, board, card } = await sharedCard();
    const thread = await addComment(editor.db, card.id, "I'll call them.");
    await addComment(owner.db, card.id, "Thanks", { replyTo: thread });
    expect(await countUnreadNotifications(editor.db)).toBe(1);

    await removeFromBoard(owner.db, board.id, editor.id);
    await addComment(owner.db, card.id, "Never mind", { replyTo: thread });
    expect(await listNotifications(editor.db)).toEqual([]);
    expect(await countUnreadNotifications(editor.db)).toBe(0);
  });

  it("still, once you can only view the board, and says when the card has been archived", async () => {
    const { owner, editor, board, card } = await sharedCard();
    await setBoardRole(owner.db, board.id, editor.id, "viewer");
    await setCardAssignee(owner.db, card.id, editor.id);
    await archiveCard(owner.db, card.id);
    expect(await listNotifications(editor.db)).toMatchObject([{ kind: "assigned", card: { isArchived: true } }]);
  });
});

describe("reading and settling notifications", () => {
  it("marks one read, then all, newest first with paging", async () => {
    const { owner, editor, card } = await sharedCard();
    for (const word of ["One", "Two", "Three"]) await addComment(owner.db, card.id, word, { mentions: [editor.id] });

    const all = await listNotifications(editor.db);
    expect(all.map((each) => each.comment?.body)).toEqual(["Three", "Two", "One"]);
    const [newest] = await listNotifications(editor.db, { limit: 1 });
    expect(newest.id).toBe(all[0].id);
    expect((await listNotifications(editor.db, { before: newest.id })).map((each) => each.id)).toEqual([all[1].id, all[2].id]);

    await markNotificationRead(editor.db, all[1].id);
    expect((await listNotifications(editor.db)).map((each) => each.readAt !== null)).toEqual([false, true, false]);
    expect(await countUnreadNotifications(editor.db)).toBe(2);

    // One that arrived after the list was read stays unread.
    await markNotificationsRead(editor.db, [all[1].id, all[2].id]);
    expect(await countUnreadNotifications(editor.db)).toBe(1);
    await markAllNotificationsRead(editor.db);
    expect(await countUnreadNotifications(editor.db)).toBe(0);
  });

  it("is each person's own", async () => {
    const { owner, editor, viewer, stranger, card } = await sharedCard();
    await setCardAssignee(owner.db, card.id, editor.id);
    const [theirs] = await listNotifications(editor.db);

    for (const person of [owner, viewer, stranger]) {
      expect(await listNotifications(person.db)).toEqual([]);
      expect((await person.db.from("notifications").select("id")).data).toEqual([]);
      expect(await refusal(markNotificationRead(person.db, theirs.id))).toBe("That notification doesn't exist.");
      await markAllNotificationsRead(person.db);
    }
    const nobody = signedOutDb();
    expect(await refusal(listNotifications(nobody))).toBeDefined();
    expect(await refusal(markNotificationRead(nobody, theirs.id))).toBeDefined();
    expect(await refusal(markAllNotificationsRead(nobody))).toBeDefined();
    expect(await countUnreadNotifications(editor.db)).toBe(1);
    expect((await editor.db.from("notifications").delete().eq("id", theirs.id)).error?.code).toBe("42501");
  });
});
