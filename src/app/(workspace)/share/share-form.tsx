"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { answered } from "@/lib/answered";
import { addSharedCardAction, type ShareResult } from "./actions";
import { FORM_ID, LinkPreview, linkBadge, readableAddress, ShareSheet, siteOf } from "./sheet";
import { MAX_TITLE } from "./shared";

export type ShareBoard = {
  id: string;
  name: string;
  icon: string | null;
  /** Left to right. */
  columns: { id: string; name: string }[];
  /** Where a card goes unless the person picks another column: the leftmost to-do column. */
  startColumnId: string;
};

const MAX_NOTE = 20000;

/**
 * The shared thing as a card to be: its title (filled in from the DOI when one was found), the
 * board and column it goes to, and an optional note. Add saves it and opens the card on its board.
 */
export function ShareForm({
  boards,
  title: startTitle,
  link,
  linkTitle,
  doi,
}: {
  boards: ShareBoard[];
  title: string;
  /** The web link or DOI link the card will keep, or null. */
  link: string | null;
  linkTitle: string;
  /** For a shared DOI, whether Crossref knew it; null when nothing shared was a DOI. */
  doi: { found: boolean } | null;
}) {
  const [title, setTitle] = useState(startTitle);
  const [note, setNote] = useState("");
  const [boardId, setBoardId] = useState(boards[0].id);
  const board = boards.find((each) => each.id === boardId) ?? boards[0];
  const [columnId, setColumnId] = useState(board.startColumnId);
  const [result, setResult] = useState<ShareResult>({ reason: null, cardHref: null });
  const [pending, startTransition] = useTransition();
  // Once the card is in, Add would only make a second one.
  const added = result.cardHref !== null;

  function pickBoard(id: string) {
    const next = boards.find((each) => each.id === id);
    if (!next) return;
    setBoardId(next.id);
    setColumnId(next.startColumnId);
  }

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || added) return;
    if (!title.trim()) {
      setResult({ reason: "Give the card a title.", cardHref: null });
      return;
    }
    startTransition(async () => {
      // On success the action opens the card, so only a refusal comes back.
      const adding = addSharedCardAction({ columnId, title, note, link: link ?? "", linkTitle });
      setResult(await answered(adding, { cardHref: null }));
    });
  }

  const boardLabel = (each: ShareBoard) => (each.icon ? `${each.icon} ${each.name}` : each.name);

  return (
    <ShareSheet
      add={
        <button
          type="submit"
          form={FORM_ID}
          disabled={pending || added}
          className="h-11 rounded-[10px] px-3 text-[15px] font-semibold text-accent-ink hover:bg-ghost-hover disabled:opacity-50"
        >
          {pending ? "Adding…" : "Add"}
        </button>
      }
    >
      <form id={FORM_ID} onSubmit={add} className="flex min-w-0 flex-col gap-5">
        {result.reason && (
          <div role="alert" className="flex flex-col gap-2 rounded-[10px] bg-danger-soft p-3">
            <p className="text-[13px] leading-[18px] font-medium text-danger">{result.reason}</p>
            {result.cardHref && (
              <Link
                href={result.cardHref}
                className="flex h-11 items-center self-start rounded-[10px] px-3 text-[14px] font-medium text-accent-ink hover:bg-ghost-hover"
              >
                Open the card
              </Link>
            )}
          </div>
        )}

        {link && (
          <div className="flex flex-col gap-2">
            <LinkPreview
              badge={linkBadge(link, doi !== null)}
              title={linkTitle || readableAddress(link)}
              address={linkTitle ? readableAddress(link) : siteOf(link)}
            />
            {doi?.found && <span className="text-[12px] font-medium text-done">✓ Title filled in from the DOI</span>}
            {doi && !doi.found && (
              <span className="text-[12px] leading-4 text-ink-muted">
                Couldn&apos;t find this DOI&apos;s details, so the title is what was shared.
              </span>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label htmlFor="share-title" className="text-[13px] font-semibold text-ink">
            Card title
          </label>
          <textarea
            id="share-title"
            // Opened by itself, from the app's icon, this is where a new card's name goes.
            autoFocus={!startTitle}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={MAX_TITLE}
            className="min-h-[100px] w-full resize-y rounded-[10px] border border-line bg-surface px-3 py-[10px] text-[16px] leading-[22px] font-medium text-ink"
          />
        </div>

        <div className="flex flex-col">
          <div className="flex min-h-12 items-center gap-3 border-b border-line-soft">
            <label htmlFor="share-board" className="w-[84px] flex-none text-[14px] font-medium text-ink-muted">
              Board
            </label>
            <div className="flex min-w-0 flex-1 justify-end">
              <select
                id="share-board"
                value={board.id}
                onChange={(event) => pickBoard(event.target.value)}
                className="h-11 max-w-full min-w-0 truncate rounded-[10px] bg-transparent px-1 text-right text-[16px] font-medium text-ink hover:bg-ghost-hover md:text-[15px]"
              >
                {boards.map((each) => (
                  <option key={each.id} value={each.id}>
                    {boardLabel(each)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex min-h-12 items-center gap-3 border-b border-line-soft">
            <label htmlFor="share-column" className="w-[84px] flex-none text-[14px] font-medium text-ink-muted">
              Column
            </label>
            <div className="flex min-w-0 flex-1 justify-end">
              <select
                id="share-column"
                value={columnId}
                onChange={(event) => setColumnId(event.target.value)}
                className="h-11 max-w-full min-w-0 truncate rounded-[10px] bg-transparent px-1 text-right text-[16px] font-medium text-ink hover:bg-ghost-hover md:text-[15px]"
              >
                {board.columns.map((column) => (
                  <option key={column.id} value={column.id}>
                    {column.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="share-note" className="text-[13px] font-semibold text-ink">
            Note
          </label>
          <textarea
            id="share-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={MAX_NOTE}
            placeholder="Why you saved it (optional)"
            className="min-h-[84px] w-full resize-y rounded-[10px] border border-line bg-surface px-3 py-[10px] text-[16px] leading-[22px] text-ink placeholder:text-ink-faint"
          />
        </div>
      </form>
    </ShareSheet>
  );
}
