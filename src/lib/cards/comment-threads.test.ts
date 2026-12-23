import { describe, expect, it } from "vitest";
import type { Comment, CommentThread } from "@/server/comments";
import { withCommentChanged } from "./comment-threads";

const tom = { id: "tom", name: "Tom Baxter" };

function comment(id: string, body = id): Comment {
  return { id, author: tom, isMine: true, body, mentions: [], createdAt: "2026-12-24T00:00:00Z", editedAt: null };
}

function thread(id: string, ...replies: string[]): CommentThread {
  return { ...comment(id), isDeleted: false, resolved: null, replies: replies.map((reply) => comment(reply)) };
}

const ids = (threads: CommentThread[]) => threads.map((each) => [each.id, ...each.replies.map((reply) => reply.id)]);

describe("a comment on its way", () => {
  it("starts a thread at the foot, or joins the one it answers", () => {
    const threads = [thread("a"), thread("b")];
    expect(ids(withCommentChanged(threads, { kind: "add", comment: comment("c") }))).toEqual([["a"], ["b"], ["c"]]);
    expect(ids(withCommentChanged(threads, { kind: "add", comment: comment("c"), replyTo: "a" }))).toEqual([
      ["a", "c"],
      ["b"],
    ]);
  });

  it("changes its own words only, in a thread or a reply", () => {
    const threads = [thread("a", "b")];
    expect(withCommentChanged(threads, { kind: "edit", id: "a", body: "new" })[0]).toMatchObject({
      body: "new",
      replies: [{ body: "b" }],
    });
    expect(withCommentChanged(threads, { kind: "edit", id: "b", body: "new" })[0]).toMatchObject({
      body: "a",
      replies: [{ body: "new" }],
    });
  });

  it("goes when it is removed, and keeps its place while it has replies", () => {
    expect(ids(withCommentChanged([thread("a"), thread("b")], { kind: "remove", id: "a" }))).toEqual([["b"]]);
    expect(ids(withCommentChanged([thread("a", "b", "c")], { kind: "remove", id: "b" }))).toEqual([["a", "c"]]);

    const [kept] = withCommentChanged([thread("a", "b")], { kind: "remove", id: "a" });
    expect(kept).toMatchObject({ isDeleted: true, body: "", author: null, replies: [{ id: "b" }] });
    // Its last reply takes the empty place with it.
    expect(withCommentChanged([kept!], { kind: "remove", id: "b" })).toEqual([]);
  });
});
