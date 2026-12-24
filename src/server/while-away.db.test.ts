import { describe, expect, it } from "vitest";
import { backdateLatestHistory } from "../../test/db/harness";
import { column, sharedBoard } from "../../test/db/team";
import { createCard, logFocus, moveCard, renameCard, setCardRepeat } from "./cards";
import { addComment } from "./comments";
import { listWhileAway } from "./while-away";

const HOUR = 3_600_000;

describe("while someone was away", () => {
  it("tells what others did to each card since, the latest first, and nothing of their own", async () => {
    const { owner, editor, stranger, board } = await sharedBoard();
    const todo = column(board, "To do").id;
    const mine = await createCard(editor.db, todo, "Mine");
    const moved = await createCard(editor.db, todo, "Moved");
    const back = await createCard(editor.db, todo, "There and back");
    const since = new Date(Date.now() - HOUR);
    for (const card of [mine, moved, back]) backdateLatestHistory(card.id, new Date(since.getTime() - HOUR));

    await renameCard(editor.db, mine.id, "Still mine");
    await logFocus(owner.db, mine.id, 25);
    await moveCard(owner.db, moved.id, { columnId: column(board, "Doing").id });
    await moveCard(owner.db, back.id, { columnId: column(board, "Doing").id });
    await moveCard(owner.db, back.id, { columnId: todo });
    await addComment(owner.db, mine.id, "Nice");
    await addComment(editor.db, moved.id, "Thanks");

    const news = await listWhileAway(editor.db, board.id, since, editor.id);
    expect(news.map((card) => [card.title, card.entries.map((entry) => entry.toColumn), card.commenters])).toEqual([
      ["Still mine", [], [owner.id]],
      ["Moved", ["Doing"], []],
    ]);
    expect(await listWhileAway(stranger.db, board.id, since, stranger.id)).toEqual([]);
  });

  it("leaves out a repeating card that came back, and not one that is brought back from Done", async () => {
    const { owner, editor, board } = await sharedBoard();
    const since = new Date(Date.now() - HOUR);
    const [todo, done] = [column(board, "To do").id, column(board, "Done").id];
    const daily = await createCard(editor.db, todo, "Water the plants");
    const once = await createCard(editor.db, todo, "Order the van");
    await setCardRepeat(editor.db, daily.id, "daily");
    for (const card of [daily, once]) {
      await moveCard(editor.db, card.id, { columnId: done });
      await moveCard(owner.db, card.id, { columnId: todo });
    }
    const news = await listWhileAway(editor.db, board.id, since, editor.id);
    expect(news.map((card) => card.title)).toEqual(["Order the van"]);
  });

  it("goes back two weeks at most", async () => {
    const { owner, editor, board } = await sharedBoard();
    const old = await createCard(owner.db, column(board, "To do").id, "Old news");
    backdateLatestHistory(old.id, new Date(Date.now() - 15 * 24 * HOUR));
    expect(await listWhileAway(editor.db, board.id, new Date(0), editor.id)).toEqual([]);
  });
});
