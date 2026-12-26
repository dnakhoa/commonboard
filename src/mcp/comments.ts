// What people say to each other on cards, as an agent reads it.

import { historyWhen } from "@/lib/cards/history-text";
import type { Comment, CommentThread } from "@/server/comments";
import { listNotifications, type NotificationKind } from "@/server/notifications";
import { type AgentContext, cardRef } from "./context";

/** How many threads to show: the newest, which is what a conversation is about. */
const THREADS_SHOWN = 20;

/** A card's comments, oldest first, with how many older threads were left out. */
export function describeComments(threads: CommentThread[], timeZone: string) {
  const one = (comment: Comment) => ({
    id: comment.id,
    by: comment.isMine ? "you" : (comment.author?.name ?? "someone who has left"),
    when: historyWhen(comment.createdAt, timeZone),
    said: comment.body,
  });
  return {
    comments: threads.slice(-THREADS_SHOWN).map((thread) => ({
      ...(thread.isDeleted ? { deleted: true } : one(thread)),
      resolved: thread.resolved !== null || undefined,
      replies: thread.replies.map(one),
    })),
    earlier_threads: Math.max(0, threads.length - THREADS_SHOWN) || undefined,
  };
}

const HAPPENED: Record<NotificationKind, string> = {
  assigned: "gave you this card",
  mentioned: "mentioned you",
  replied: "replied to you",
  commented: "commented on your card",
  due: "is due today",
  overdue: "is overdue",
  plan: "was left unfinished",
};

/** What others did that the person hasn't read yet, newest first. Reading it here leaves it unread. */
export async function unreadForMe(context: AgentContext) {
  const [{ timeZone }, notes] = await Promise.all([context.workspace(), listNotifications(context.db)]);
  return notes
    .filter((note) => note.readAt === null && !note.card.isArchived)
    .map((note) => ({
      card: cardRef(note.board.code, note.card.number),
      title: note.card.title,
      board: note.board.name,
      what: `${note.actorName ?? (note.kind === "due" || note.kind === "overdue" || note.kind === "plan" ? "Reminder" : "Someone who has left")} ${HAPPENED[note.kind]}`,
      said: note.comment?.body,
      when: historyWhen(note.at, timeZone),
    }));
}
