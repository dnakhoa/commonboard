"use client";

import "./card-people.css";
import { ChevronDown } from "lucide-react";
import { startTransition, useEffect, useOptimistic, useState } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { Face } from "@/components/face";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { answered } from "@/lib/answered";
import { type CommentChange, withCommentChanged } from "@/lib/cards/comment-threads";
import { historyWhen } from "@/lib/cards/history-text";
import { commentParts, mentionedIn } from "@/lib/cards/mentions";
import type { OnBoard } from "@/lib/people/on-board";
import type { Card } from "@/server/cards";
import type { Comment, CommentThread } from "@/server/comments";
import {
  addCommentAction,
  cardCommentsAction,
  deleteCommentAction,
  editCommentAction,
  readLettersAboutAction,
  resolveThreadAction,
} from "../../card-actions";
import { CommentBox } from "./comment-box";

/** Which comment is being answered, changed or about to be removed. One at a time. */
type Doing = { kind: "reply" | "edit" | "remove"; id: string } | null;

/**
 * A card's comments, in threads one level deep. Everyone who can open the board may write, viewers
 * too; each person changes and removes their own, and the board's owner may remove any. A change
 * shows at once and is taken back, with the reason, if it is refused. What a letter was about is
 * marked as new, this once. A resolved thread folds into one line, to look back at or open again.
 */
export function CardComments({
  card,
  people,
  isOwner,
  canEdit,
  hasLetter,
  timeZone,
}: {
  card: Card;
  people: OnBoard[];
  isOwner: boolean;
  /** Whether this person may resolve any thread. Someone who can only view resolves their own. */
  canEdit: boolean;
  /** A letter about this card is waiting; reading the card here puts it away. */
  hasLetter: boolean;
  timeZone: string;
}) {
  const [read, setRead] = useState<CommentThread[] | "failed" | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [doing, setDoing] = useState<Doing>(null);
  // The resolved threads being looked back at.
  const [unfolded, setUnfolded] = useState<string[]>([]);
  // The thread last resolved or opened here: its own button went, so the keyboard goes to the next.
  const [turned, setTurned] = useState<string | null>(null);
  const [threads, show] = useOptimistic(read, (current, change: CommentChange) =>
    Array.isArray(current) ? withCommentChanged(current, change) : current,
  );
  const me = people.find((person) => person.isMe);
  const others = people.filter((person) => !person.isMe);

  // `card` is a new object each time the board is read again, so comments from elsewhere come in too.
  useEffect(() => {
    let stale = false;
    cardCommentsAction(card.id).then(
      (found) => !stale && setRead(found),
      () => !stale && setRead((current) => current ?? "failed"),
    );
    return () => {
      stale = true;
    };
  }, [card]);

  useEffect(() => {
    if (!hasLetter) return;
    readLettersAboutAction(card.id).then(
      ({ commentIds }) => setFresh((current) => [...current, ...commentIds]),
      () => {},
    );
  }, [card.id, hasLetter]);

  async function readAgain() {
    const found = await cardCommentsAction(card.id).catch(() => null);
    startTransition(() => setRead((current) => found ?? current ?? "failed"));
  }

  /** Shows a change, sends it, and reads the comments again. True when it went through. */
  function send(change: CommentChange, action: () => Promise<{ reason: string | null }>): Promise<boolean> {
    return new Promise((resolve) => {
      startTransition(async () => {
        show(change);
        const { reason } = await answered(action());
        if (reason) toast.error(reason);
        await readAgain();
        resolve(!reason);
      });
    });
  }

  function add(body: string, replyTo?: string) {
    const comment: Comment = {
      id: `new-${crypto.randomUUID()}`,
      author: me ? { id: me.id, name: me.name } : null,
      isMine: true,
      body,
      mentions: people.filter((person) => mentionedIn(body, others).includes(person.id)),
      createdAt: "",
      editedAt: null,
    };
    if (replyTo) setDoing(null);
    return send({ kind: "add", comment, replyTo }, () =>
      addCommentAction(card.id, body, { replyTo, mentions: mentionedIn(body, others) }),
    );
  }

  function resolve({ id }: CommentThread, isResolved: boolean) {
    setDoing(null);
    setTurned(id);
    setUnfolded((current) => current.filter((each) => each !== id));
    const resolved = isResolved ? { at: new Date().toISOString(), by: me?.name ?? null } : null;
    void send({ kind: "resolve", id, resolved }, () => resolveThreadAction(id, isResolved));
  }

  const one = (comment: Comment, thread: CommentThread) => (
    <OneComment
      key={comment.id}
      comment={comment}
      isFresh={fresh.includes(comment.id)}
      canRemove={comment.isMine || isOwner}
      timeZone={timeZone}
      doing={doing?.id === comment.id ? doing.kind : null}
      onDoing={(kind) => setDoing(kind && { kind, id: comment.id })}
      canReply={comment === thread && !thread.resolved}
      onResolve={comment === thread && !thread.resolved && (canEdit || comment.isMine) ? () => resolve(thread, true) : undefined}
      focusResolve={turned === thread.id}
      onRemove={() => {
        setDoing(null);
        void send({ kind: "remove", id: comment.id }, () => deleteCommentAction(comment.id));
      }}
      editBox={
        <CommentBox
          label="Change your comment"
          draftKey={`edit-${comment.id}`}
          initial={comment.body}
          people={others}
          sendLabel="Save"
          focusFirst
          onCancel={() => setDoing(null)}
          onSend={(body) => {
            setDoing(null);
            return send({ kind: "edit", id: comment.id, body }, () =>
              editCommentAction(comment.id, body, mentionedIn(body, others)),
            );
          }}
        />
      }
    />
  );

  return (
    <section aria-label="Comments" data-print={threads?.length === 0 ? "none" : undefined} className="flex flex-col gap-3">
      <h3 className={`m-0 ${FIELD.label}`}>Comments</h3>
      {threads === null && <p className="m-0 text-[13px] text-ink-muted">Loading…</p>}
      {threads === "failed" && (
        <p className="m-0 flex flex-wrap items-center gap-x-3 text-[13px] text-ink-muted">
          Couldn&rsquo;t load the comments.
          <button type="button" onClick={() => void readAgain()} className={`${FIELD.ghost} -ml-[10px] font-semibold`}>
            Try again
          </button>
        </p>
      )}
      {Array.isArray(threads) &&
        threads.map((thread) => {
          const { id, resolved } = thread;
          // Folded away, news would be missed.
          const hasNews = [thread, ...thread.replies].some((comment) => fresh.includes(comment.id));
          const isOpen = !resolved || hasNews || unfolded.includes(id);
          return (
            <div key={id} className="flex flex-col gap-2">
              {resolved && (
                <ResolvedLine
                  thread={thread}
                  by={resolved.by && resolved.by === me?.name ? "you" : resolved.by}
                  isOpen={isOpen}
                  isNew={turned === id}
                  onToggle={() => setUnfolded(isOpen ? unfolded.filter((each) => each !== id) : [...unfolded, id])}
                  onReopen={canEdit || thread.isMine ? () => resolve(thread, false) : undefined}
                />
              )}
              {isOpen &&
                (thread.isDeleted ? (
                  <p className="m-0 pl-[34px] text-[13px] leading-5 text-ink-muted italic">This comment was removed.</p>
                ) : (
                  one(thread, thread)
                ))}
              {isOpen && (thread.replies.length > 0 || (doing?.kind === "reply" && doing.id === thread.id)) && (
                <div className="ml-[34px] flex flex-col gap-2">
                  {thread.replies.map((reply) => one(reply, thread))}
                  {doing?.kind === "reply" && doing.id === thread.id && (
                    <CommentBox
                      label={thread.author && !thread.isMine ? `Reply to ${thread.author.name}` : "Reply"}
                      draftKey={`reply-${thread.id}`}
                      people={others}
                      sendLabel="Reply"
                      focusFirst
                      onCancel={() => setDoing(null)}
                      onSend={(body) => add(body, thread.id)}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      {Array.isArray(threads) && (
        <CommentBox
          key={card.id}
          label={others.length > 0 ? "Write a comment. @ mentions someone." : "Write a comment"}
          draftKey={`card-${card.id}`}
          people={others}
          sendLabel="Comment"
          onSend={(body) => add(body)}
        />
      )}
    </section>
  );
}

/** A resolved thread, folded into one line: what it was about, and who resolved it. */
function ResolvedLine({
  thread,
  by,
  isOpen,
  isNew,
  onToggle,
  onReopen,
}: {
  thread: CommentThread;
  /** "you", a name, or null once their account is gone. */
  by: string | null;
  isOpen: boolean;
  /** Resolved just now, by this person. */
  isNew: boolean;
  onToggle: () => void;
  onReopen?: () => void;
}) {
  const { length: replies } = thread.replies;
  return (
    <div className="cp-arrive flex items-center gap-1 rounded-[12px] bg-panel-field pr-1">
      <button
        type="button"
        autoFocus={isNew}
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-[10px] rounded-[12px] py-[6px] pr-2 pl-[2px] text-left hover:bg-ghost-hover"
      >
        <Enso drawn={isNew} />
        <span className="flex min-w-0 flex-1 flex-col">
          {!isOpen && (
            <span className="truncate text-[13px] leading-[18px] text-ink-soft">
              {thread.isDeleted ? "A comment that was removed" : thread.body}
            </span>
          )}
          <span className="text-[12px] leading-4 text-ink-muted">
            {by ? `Resolved by ${by}` : "Resolved"}
            {!isOpen && replies > 0 && ` · ${replies === 1 ? "1 reply" : `${replies} replies`}`}
          </span>
        </span>
        <ChevronDown size={15} aria-hidden="true" className={`flex-none text-ink-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen && onReopen && (
        <button type="button" onClick={onReopen} className={`${LINK} flex-none px-2`}>
          Open again
        </button>
      )}
    </div>
  );
}

/** An ensō, the circle a brush draws in one breath. `drawn` draws it as it arrives. */
function Enso({ drawn }: { drawn: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 flex-none text-accent">
      <path
        d="M16.4 5.3A8 8 0 1 0 19.4 9"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        className={drawn ? "cp-enso" : undefined}
      />
    </svg>
  );
}

const LINK = "min-h-11 text-[13px] font-semibold text-ink-muted hover:text-ink md:pointer-fine:min-h-7";

function OneComment({
  comment,
  isFresh,
  canReply,
  canRemove,
  onResolve,
  focusResolve,
  timeZone,
  doing,
  onDoing,
  onRemove,
  editBox,
}: {
  comment: Comment;
  isFresh: boolean;
  canReply: boolean;
  canRemove: boolean;
  /** Resolves the thread this comment starts, where this person may. */
  onResolve?: () => void;
  focusResolve: boolean;
  timeZone: string;
  doing: NonNullable<Doing>["kind"] | null;
  onDoing: (kind: NonNullable<Doing>["kind"] | null) => void;
  onRemove: () => void;
  editBox: React.ReactNode;
}) {
  const sending = comment.createdAt === "";
  const name = comment.isMine ? "You" : (comment.author?.name ?? "Someone who has left");
  return (
    <article aria-label={`${name}, ${sending ? "just now" : historyWhen(comment.createdAt, timeZone)}`} className="cp-arrive flex items-start gap-[10px]">
      {comment.author ? (
        <Face id={comment.author.id} label={comment.author.name} size={24} />
      ) : (
        <span aria-hidden="true" className="size-6 flex-none rounded-full bg-field-line" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-6 flex-wrap items-center gap-x-2">
          <span className="text-[13px] font-semibold text-ink">{name}</span>
          <span className="text-[12px] text-ink-muted tabular-nums">
            {sending ? "Just now" : <time dateTime={comment.createdAt}>{historyWhen(comment.createdAt, timeZone)}</time>}
            {comment.editedAt && !sending && " · edited"}
          </span>
          {isFresh && <PixelIcon name="letter-mini" scale={2} label="New to you" className="cp-letter" />}
        </div>
        {doing === "edit" ? (
          <div className="pt-1">{editBox}</div>
        ) : (
          <>
            <p className={`m-0 text-[14px] leading-5 font-normal [overflow-wrap:anywhere] whitespace-pre-wrap text-ink ${sending ? "opacity-60" : ""}`}>
              {commentParts(comment.body, comment.mentions).map((part, i) =>
                part.kind === "mention" ? (
                  <span key={i} className="rounded-[6px] bg-accent-soft px-1 font-medium text-accent-ink">
                    {part.text}
                  </span>
                ) : part.kind === "link" ? (
                  <a key={i} href={part.text} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">
                    {part.text}
                  </a>
                ) : (
                  part.text
                ),
              )}
            </p>
            {!sending &&
              (doing === "remove" ? (
                <div role="group" aria-label="Remove this comment?" className="flex flex-wrap items-center gap-x-[14px]">
                  <span className="text-[13px] text-ink-soft">Remove this comment?</span>
                  <button type="button" autoFocus onClick={onRemove} className={`${LINK} text-danger hover:text-danger`}>
                    Remove
                  </button>
                  <button type="button" onClick={() => onDoing(null)} className={LINK}>
                    Keep
                  </button>
                </div>
              ) : (
                <div className="flex gap-[14px]">
                  {canReply && (
                    <button type="button" onClick={() => onDoing("reply")} className={LINK}>
                      Reply
                    </button>
                  )}
                  {onResolve && (
                    <button type="button" autoFocus={focusResolve} onClick={onResolve} className={LINK}>
                      Resolve
                    </button>
                  )}
                  {comment.isMine && (
                    <button type="button" onClick={() => onDoing("edit")} className={LINK}>
                      Edit
                    </button>
                  )}
                  {canRemove && (
                    <button type="button" onClick={() => onDoing("remove")} className={LINK}>
                      Remove
                    </button>
                  )}
                </div>
              ))}
          </>
        )}
      </div>
    </article>
  );
}
