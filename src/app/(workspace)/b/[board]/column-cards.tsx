"use client";

import { type ReactNode, useOptimistic, useRef, useState, useTransition } from "react";
import { type CardFace, emptyColumnText } from "@/lib/cards/card-face";
import { quickAddCardAction } from "./actions";
import { CardTile } from "./card-tile";

/** A card still being added: its title, and "Adding…" where the meta line goes. */
const ADDING_FACE: CardFace = { muted: false, meta: null };

type Adding = { key: number; title: string };

/**
 * A column's body: its cards (passed in as children by BoardColumns, which drags them) and its
 * quick add.
 * "Add a card" opens a title field at the foot. Enter adds the card and keeps the field open
 * for the next one; Esc closes it. On touch, Add and Close buttons stand in for the keys. Each
 * new card shows faded until the server confirms it; a refused title goes back into the field
 * with the reason.
 */
export function ColumnCards({
  columnId,
  columnName,
  empty,
  children,
}: {
  columnId: string;
  columnName: string;
  /** The column holds no cards. */
  empty: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [reason, setReason] = useState<string | null>(null);
  const [adding, addAdding] = useOptimistic<Adding[], Adding>([], (list, card) => [...list, card]);
  const [, startTransition] = useTransition();
  const nextKey = useRef(0);
  const inputId = `quick-add-${columnId}`;

  function add() {
    const title = draft.trim();
    if (!title) return;
    setDraft("");
    setReason(null);
    const key = nextKey.current++;
    startTransition(async () => {
      addAdding({ key, title });
      const result = await quickAddCardAction(columnId, title);
      if (result.reason) {
        setReason(result.reason);
        setDraft((current) => (current.trim() ? current : title));
        setOpen(true);
      }
    });
  }

  function close() {
    setOpen(false);
    setDraft("");
    setReason(null);
  }

  return (
    <>
      <div className="flex min-h-[240px] flex-1 flex-col gap-2 p-[10px]">
        {children}
        {empty && adding.length === 0 && (
          <p className="rounded-[10px] border border-dashed border-dash-line px-2 py-5 text-center text-[12px] leading-[18px] text-ink-muted">
            {emptyColumnText(columnName)}
          </p>
        )}
        {adding.map((card) => (
          <CardTile key={card.key} title={card.title} face={ADDING_FACE} pending />
        ))}
        {open && (
          <div className="flex flex-col gap-[6px] rounded-[10px] border border-accent bg-white px-[10px] py-2 shadow-[0_0_0_3px_var(--color-accent-glow)]">
            <label htmlFor={inputId} className="sr-only">
              New card title for {columnName}
            </label>
            <input
              id={inputId}
              autoFocus
              autoComplete="off"
              enterKeyHint="done"
              maxLength={200}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  add();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  close();
                }
              }}
              onBlur={() => {
                if (!draft.trim() && !reason) close();
              }}
              aria-invalid={reason ? true : undefined}
              aria-describedby={reason ? `${inputId}-reason` : `${inputId}-hint`}
              placeholder="What needs doing?"
              className="h-8 border-0 bg-transparent text-[14px] font-semibold text-ink outline-none placeholder:text-ink-muted focus-visible:shadow-none"
            />
            {reason && (
              <p
                id={`${inputId}-reason`}
                role="alert"
                className="text-[12px] leading-4 font-semibold text-danger"
              >
                {reason}
              </p>
            )}
            <span id={`${inputId}-hint`} className="text-[11px] text-ink-muted pointer-coarse:hidden">
              Enter to add · Esc to close
            </span>
            <div className="hidden gap-2 pointer-coarse:flex">
              <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={add}
                className="flex h-10 items-center rounded-lg bg-accent px-4 text-[13px] font-bold text-white"
              >
                Add
              </button>
              <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={close}
                className="flex h-10 items-center rounded-lg px-4 text-[13px] font-bold text-ink-soft hover:bg-ghost-hover"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mx-[6px] mb-[6px] flex h-10 items-center gap-2 rounded-lg px-[10px] text-left text-[13px] font-bold text-ink-soft hover:bg-ghost-hover"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add a card
        </button>
      )}
    </>
  );
}
