// What a card's comments show while a change is on its way to the server.

import type { Comment, CommentThread } from "@/server/comments";

export type CommentChange =
  | { kind: "add"; comment: Comment; replyTo?: string }
  | { kind: "edit"; id: string; body: string }
  | { kind: "remove"; id: string }
  /** The thread `id` starts is resolved, or open again with null. */
  | { kind: "resolve"; id: string; resolved: CommentThread["resolved"] };

/** The threads as they will be once `change` has gone through. */
export function withCommentChanged(threads: CommentThread[], change: CommentChange): CommentThread[] {
  switch (change.kind) {
    case "add":
      if (!change.replyTo) {
        return [...threads, { ...change.comment, isDeleted: false, resolved: null, replies: [] }];
      }
      return threads.map((thread) =>
        thread.id === change.replyTo ? { ...thread, replies: [...thread.replies, change.comment] } : thread,
      );
    case "edit": {
      const edited = <T extends Comment>(comment: T): T =>
        comment.id === change.id ? { ...comment, body: change.body } : comment;
      return threads.map((thread) => ({ ...edited(thread), replies: thread.replies.map(edited) }));
    }
    case "resolve":
      return threads.map((thread) => (thread.id === change.id ? { ...thread, resolved: change.resolved } : thread));
    case "remove":
      return threads.flatMap((thread) => {
        const replies = thread.replies.filter((reply) => reply.id !== change.id);
        const isDeleted = thread.isDeleted || thread.id === change.id;
        // A removed comment keeps its place while it has replies, so they still make sense.
        if (isDeleted && replies.length === 0) return [];
        return [isDeleted ? { ...thread, isDeleted, author: null, body: "", mentions: [], replies } : { ...thread, replies }];
      });
  }
}
