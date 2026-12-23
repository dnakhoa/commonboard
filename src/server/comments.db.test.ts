import { describe, expect, it } from "vitest";
import { signedOutDb } from "../../test/db/harness";
import { column, refusal, sharedBoard } from "../../test/db/team";
import { archiveCard, createCard, listCardHistory } from "./cards";
import { addComment, deleteComment, editComment, listCardComments, setThreadResolved } from "./comments";
import { removeFromBoard } from "./sharing";

async function sharedCard() {
  const team = await sharedBoard();
  const card = await createCard(team.owner.db, column(team.board, "To do").id, "Book the hall");
  return { ...team, card };
}

describe("commenting on a card", () => {
  it("keeps comments and replies by thread, oldest first, with who wrote them", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    await editor.db.auth.updateUser({ data: { display_name: "Minh" } });

    const first = await addComment(owner.db, card.id, "  Which day suits?\n");
    const second = await addComment(viewer.db, card.id, "The big room is taken in May.");
    const reply = await addComment(editor.db, card.id, "Friday.", { replyTo: first });
    const deeper = await addComment(owner.db, card.id, "Friday it is.", { replyTo: reply });

    const threads = await listCardComments(editor.db, card.id);
    expect(threads.map((thread) => thread.id)).toEqual([first, second]);
    expect(threads[0]).toMatchObject({
      body: "Which day suits?",
      author: { id: owner.id, name: owner.email },
      isMine: false,
      editedAt: null,
      isDeleted: false,
      resolved: null,
      mentions: [],
    });
    // A reply to a reply joins the same thread.
    expect(threads[0].replies.map((each) => each.id)).toEqual([reply, deeper]);
    expect(threads[0].replies[0]).toMatchObject({ body: "Friday.", author: { id: editor.id, name: "Minh" }, isMine: true });
    expect(threads[1].replies).toEqual([]);
    // Comments aren't written to the card's history, as with links and files.
    expect((await listCardHistory(owner.db, card.id)).map((entry) => entry.event)).toEqual(["created"]);
  });

  it("refuses blank and overlong text, and a reply on another card", async () => {
    const { owner, board, card } = await sharedCard();
    const other = await createCard(owner.db, column(board, "To do").id, "Print the flyers");
    const elsewhere = await addComment(owner.db, other.id, "Blue or green?");

    expect(await refusal(addComment(owner.db, card.id, " \n\t "))).toBe("Write the comment first.");
    expect(await refusal(addComment(owner.db, card.id, "x".repeat(5001)))).toBe(
      "A comment can be up to 5,000 characters.",
    );
    expect(await refusal(addComment(owner.db, card.id, "Green", { replyTo: elsewhere }))).toBe(
      "That comment is on another card.",
    );
    await addComment(owner.db, card.id, "x".repeat(5000));
    expect(await listCardComments(owner.db, card.id)).toHaveLength(1);
  });

  it("keeps out strangers and people who aren't signed in", async () => {
    const { owner, stranger, card } = await sharedCard();
    const comment = await addComment(owner.db, card.id, "Between us.");

    expect(await listCardComments(stranger.db, card.id)).toEqual([]);
    expect((await stranger.db.from("card_comments").select("id")).data).toEqual([]);
    expect(await refusal(addComment(stranger.db, card.id, "Hello"))).toBe("That card doesn't exist.");
    expect(await refusal(addComment(stranger.db, card.id, "Hello", { replyTo: comment }))).toBe("That card doesn't exist.");
    expect(await refusal(editComment(stranger.db, comment, "Mine now"))).toBe("That comment doesn't exist.");
    expect(await refusal(deleteComment(stranger.db, comment))).toBe("That comment doesn't exist.");
    expect(await refusal(setThreadResolved(stranger.db, comment, true))).toBe("That comment doesn't exist.");

    const nobody = signedOutDb();
    expect(await refusal(listCardComments(nobody, card.id))).toBeDefined();
    expect(await refusal(addComment(nobody, card.id, "Hello"))).toBeDefined();
    expect(await refusal(editComment(nobody, comment, "Hello"))).toBeDefined();
    expect(await refusal(deleteComment(nobody, comment))).toBeDefined();
    expect(await refusal(setThreadResolved(nobody, comment, true))).toBeDefined();
    expect(await listCardComments(owner.db, card.id)).toMatchObject([{ body: "Between us.", resolved: null }]);
  });

  it("takes no changes on an archived card, and still reads", async () => {
    const { owner, card } = await sharedCard();
    const comment = await addComment(owner.db, card.id, "Which day suits?");
    await archiveCard(owner.db, card.id);

    expect(await refusal(addComment(owner.db, card.id, "Friday"))).toBe("That card doesn't exist.");
    expect(await refusal(editComment(owner.db, comment, "Friday?"))).toBe("That comment doesn't exist.");
    expect(await listCardComments(owner.db, card.id)).toHaveLength(1);
  });

  it("can't be written around the functions", async () => {
    const { owner, board, card } = await sharedCard();
    const { error } = await owner.db
      .from("card_comments")
      .insert({ card_id: card.id, board_id: board.id, author_id: owner.id, body: "Straight in" });
    expect(error?.code).toBe("42501");
  });
});

describe("editing and deleting comments", () => {
  it("lets only the writer edit, and says when", async () => {
    const { owner, viewer, card } = await sharedCard();
    const comment = await addComment(viewer.db, card.id, "The big rom is taken.");

    await editComment(viewer.db, comment, "The big rom is taken.");
    expect((await listCardComments(viewer.db, card.id))[0].editedAt).toBeNull();

    await editComment(viewer.db, comment, "The big room is taken.");
    expect((await listCardComments(viewer.db, card.id))[0]).toMatchObject({
      body: "The big room is taken.",
      editedAt: expect.any(String),
    });
    expect(await refusal(editComment(owner.db, comment, "It's free"))).toBe(
      "Only the person who wrote a comment can change it.",
    );
    expect(await refusal(editComment(viewer.db, comment, ""))).toBe("Write the comment first.");
  });

  it("lets the writer delete theirs and the owner delete any, and nobody else", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    const viewers = await addComment(viewer.db, card.id, "One");
    const editors = await addComment(editor.db, card.id, "Two");

    expect(await refusal(deleteComment(editor.db, viewers))).toBe(
      "Only the person who wrote a comment, or the board's owner, can delete it.",
    );
    await deleteComment(viewer.db, viewers);
    await deleteComment(owner.db, editors);
    expect(await listCardComments(owner.db, card.id)).toEqual([]);
  });

  it("keeps other people's replies when the comment they answer goes, until the last of them", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    const first = await addComment(viewer.db, card.id, "Which day?", { mentions: [editor.id] });
    const reply = await addComment(editor.db, card.id, "Friday.", { replyTo: first });

    await deleteComment(viewer.db, first);
    expect(await listCardComments(owner.db, card.id)).toMatchObject([
      { id: first, body: "", author: null, isDeleted: true, mentions: [], replies: [{ id: reply, body: "Friday." }] },
    ]);
    expect(await refusal(editComment(viewer.db, first, "Back again"))).toBe("That comment doesn't exist.");
    expect(await refusal(deleteComment(owner.db, first))).toBe("That comment doesn't exist.");

    await deleteComment(editor.db, reply);
    expect(await listCardComments(owner.db, card.id)).toEqual([]);
  });

  it("is over for someone who has left the board, whose words and name stay", async () => {
    const { owner, editor, board, card } = await sharedCard();
    const comment = await addComment(editor.db, card.id, "I called them.");
    await removeFromBoard(editor.db, board.id, editor.id);

    expect(await refusal(editComment(editor.db, comment, "Never mind"))).toBe("That comment doesn't exist.");
    expect(await listCardComments(owner.db, card.id)).toMatchObject([
      { body: "I called them.", author: { id: editor.id, name: editor.email } },
    ]);
  });
});

describe("resolving a thread", () => {
  it("is for the owner, editors and whoever started it, from any comment in it, and can be reopened", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    const owners = await addComment(owner.db, card.id, "Which day?");
    const reply = await addComment(viewer.db, card.id, "Friday.", { replyTo: owners });
    const viewers = await addComment(viewer.db, card.id, "Is there parking?");

    await setThreadResolved(editor.db, reply, true);
    expect((await listCardComments(owner.db, card.id))[0].resolved).toEqual({ at: expect.any(String), by: editor.email });
    expect(await refusal(setThreadResolved(viewer.db, owners, false))).toBe(
      "You can view this board, so you can resolve only the threads you started.",
    );
    await setThreadResolved(owner.db, owners, false);
    expect((await listCardComments(owner.db, card.id))[0].resolved).toBeNull();

    await setThreadResolved(viewer.db, viewers, true);
    expect((await listCardComments(owner.db, card.id))[1].resolved?.by).toBe(viewer.email);
  });

  it("isn't undone by a reply", async () => {
    const { owner, card } = await sharedCard();
    const thread = await addComment(owner.db, card.id, "Which day?");
    await setThreadResolved(owner.db, thread, true);
    await addComment(owner.db, card.id, "For the record, Friday.", { replyTo: thread });
    expect((await listCardComments(owner.db, card.id))[0].resolved).not.toBeNull();
  });
});

describe("mentions", () => {
  it("are kept as people, whatever the text says, and replaced by an edit that gives new ones", async () => {
    const { owner, editor, viewer, card } = await sharedCard();
    const comment = await addComment(owner.db, card.id, "Can you check?", { mentions: [editor.id, editor.id] });
    const mentions = async () => (await listCardComments(owner.db, card.id))[0].mentions;
    expect(await mentions()).toEqual([{ id: editor.id, name: editor.email }]);

    await editor.db.auth.updateUser({ data: { display_name: "Minh" } });
    await editComment(owner.db, comment, "Can you check, please?");
    expect(await mentions()).toEqual([{ id: editor.id, name: "Minh" }]);

    await editComment(owner.db, comment, "Can you check, please?", [viewer.id]);
    expect(await mentions()).toEqual([{ id: viewer.id, name: viewer.email }]);
    await editComment(owner.db, comment, "I checked.", []);
    expect(await mentions()).toEqual([]);
  });

  it("refuse someone who isn't on the board, and keep someone who has left since", async () => {
    const { owner, editor, stranger, board, card } = await sharedCard();
    expect(await refusal(addComment(owner.db, card.id, "Hello", { mentions: [stranger.id] }))).toBe(
      "That person isn't on this board.",
    );
    expect(await listCardComments(owner.db, card.id)).toEqual([]);

    const comment = await addComment(owner.db, card.id, "Thanks for this", { mentions: [editor.id] });
    await removeFromBoard(owner.db, board.id, editor.id);
    await editComment(owner.db, comment, "Thanks for all this", [editor.id]);
    expect((await listCardComments(owner.db, card.id))[0].mentions.map((person) => person.id)).toEqual([editor.id]);
  });
});
