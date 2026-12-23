import { describe, expect, it } from "vitest";
import type { Db } from "@/lib/supabase/db";
import { seedDb, signedOutDb } from "../../test/db/harness";
import { refusal, refusals, sharedBoard } from "../../test/db/team";
import { listSavedViews, MAX_SAVED_VIEWS, removeView, saveView, updateView } from "./saved-views";
import { removeFromBoard, setBoardRole } from "./sharing";

const names = async (db: Db, boardId: string) => (await listSavedViews(db, boardId)).map((view) => view.name);

describe("saved views", () => {
  it("keep a person's own to themselves, and show shared ones to everyone on the board", async () => {
    const { owner, editor, viewer, stranger, board } = await sharedBoard();
    const mine = await saveView(owner.db, board.id, { name: " Mine ", query: "?view=list&label=urgent" });
    const ours = await saveView(editor.db, board.id, { name: "This week", query: "due=week", isShared: true });
    await saveView(viewer.db, board.id, { name: "Watching", query: "" });

    expect(await listSavedViews(owner.db, board.id)).toEqual([
      { id: mine, name: "Mine", query: "view=list&label=urgent", isShared: false, isMine: true },
      { id: ours, name: "This week", query: "due=week", isShared: true, isMine: false },
    ]);
    expect(await names(editor.db, board.id)).toEqual(["This week"]);
    expect(await names(viewer.db, board.id)).toEqual(["This week", "Watching"]);
    expect(await names(stranger.db, board.id)).toEqual([]);
    // Row-level security keeps a private view private, however it is read.
    expect((await editor.db.from("saved_views").select("name")).data).toEqual([{ name: "This week" }]);
  });

  it("are changed only by whoever saved them", async () => {
    const { owner, editor, board } = await sharedBoard();
    const view = await saveView(editor.db, board.id, { name: "Week", query: "due=week", isShared: true });
    await updateView(editor.db, view, { name: "Month", query: "due=month", isShared: true });
    const change = { name: "Mine now", query: "", isShared: false };
    expect(await refusal(updateView(owner.db, view, change))).toBe("Only the person who saved a view can change it.");
    expect(await names(owner.db, board.id)).toEqual(["Month"]);

    await updateView(editor.db, view, { name: "Month", query: "due=month", isShared: false });
    expect(await names(owner.db, board.id)).toEqual([]);
    expect(await refusal(updateView(owner.db, view, change))).toBe("That view doesn't exist.");
  });

  it("are removed by whoever saved them, a shared one by the board's owner too", async () => {
    const { owner, editor, viewer, board } = await sharedBoard();
    const shared = await saveView(editor.db, board.id, { name: "Shared", query: "", isShared: true });
    const owners = await saveView(owner.db, board.id, { name: "Owner's", query: "", isShared: true });
    const refused = "Only the person who saved a view, or the board's owner, can remove it.";
    expect(await refusal(removeView(viewer.db, shared))).toBe(refused);
    expect(await refusal(removeView(editor.db, owners))).toBe(refused);
    await removeView(owner.db, shared);
    expect(await names(editor.db, board.id)).toEqual(["Owner's"]);
  });

  it("can be saved by a viewer, but not shared", async () => {
    const { owner, editor, viewer, board } = await sharedBoard();
    const refused = "You can view this board, so the views you save are your own.";
    expect(await refusal(saveView(viewer.db, board.id, { name: "Ours", query: "", isShared: true }))).toBe(refused);
    const own = await saveView(viewer.db, board.id, { name: "Own", query: "" });
    expect(await refusal(updateView(viewer.db, own, { name: "Own", query: "", isShared: true }))).toBe(refused);

    // Someone who shared a view and can now only read still removes it, or takes it back.
    const once = await saveView(editor.db, board.id, { name: "Once", query: "", isShared: true });
    await setBoardRole(owner.db, board.id, editor.id, "viewer");
    await updateView(editor.db, once, { name: "Once", query: "", isShared: false });
    expect(await names(owner.db, board.id)).toEqual([]);
  });

  it("need a name nobody would mix up, and a query the address bar could hold", async () => {
    const { owner, editor, board } = await sharedBoard();
    const save = (name: string, query = "", isShared = false) =>
      saveView(owner.db, board.id, { name, query, isShared });
    expect(await refusal(save(" "))).toBe("Give the view a name.");
    expect(await refusal(save("x".repeat(61)))).toBe("Keep a view's name to 60 characters.");
    const badLink = "That view can't be saved: its link isn't one the board makes.";
    expect(await refusal(save("Bad", "a b"))).toBe(badLink);
    expect(await refusal(save("Bad", "a=1#b"))).toBe(badLink);
    expect(await refusal(save("Bad", "a".repeat(2001)))).toBe(badLink);

    await save("Week");
    expect(await refusal(save("WEEK"))).toBe('There\'s already a view called "WEEK".');
    // Someone else's private view takes no name from anyone; a shared one does, for sharing.
    await saveView(editor.db, board.id, { name: "Week", query: "", isShared: true });
    await saveView(editor.db, board.id, { name: "Later", query: "", isShared: true });
    expect(await refusal(save("Later", "", true))).toBe('There\'s already a view called "Later".');
    await save("Later");
  });

  it("stop at 50 a person on one board", async () => {
    const { owner, editor, board } = await sharedBoard();
    // Seeded: fifty calls would only test the same path fifty times.
    const { error } = await seedDb()
      .from("saved_views")
      .insert(Array.from({ length: MAX_SAVED_VIEWS }, (_, n) => ({ board_id: board.id, person_id: owner.id, name: `${n}` })));
    if (error) throw error;
    expect(await refusal(saveView(owner.db, board.id, { name: "One more", query: "" }))).toBe(
      "You can save up to 50 views on a board.",
    );
    await saveView(editor.db, board.id, { name: "One more", query: "" });
  });

  it("aren't for a stranger, someone signed out, or someone who has left the board", async () => {
    const { owner, editor, stranger, board } = await sharedBoard();
    const view = await saveView(editor.db, board.id, { name: "Mine", query: "" });
    const shared = await saveView(owner.db, board.id, { name: "Ours", query: "", isShared: true });
    const one = { name: "Mine", query: "", isShared: false };
    await removeFromBoard(owner.db, board.id, editor.id);
    // The editor is a member of the workspace, but this board is no longer open to them.
    for (const [db, id] of [
      [editor.db, view],
      [stranger.db, shared],
    ] as const) {
      expect(await refusal(saveView(db, board.id, one))).toBe("That board doesn't exist.");
      expect(await refusal(updateView(db, id, one))).toBe("That view doesn't exist.");
      expect(await refusal(removeView(db, id))).toBe("That view doesn't exist.");
      expect(await listSavedViews(db, board.id)).toEqual([]);
    }
    const out = signedOutDb();
    const attempts = [saveView(out, board.id, one), updateView(out, shared, one), removeView(out, shared)];
    for (const message of await refusals(attempts)) expect(message).toBeDefined();
    expect(await names(owner.db, board.id)).toEqual(["Ours"]);
  });
});
