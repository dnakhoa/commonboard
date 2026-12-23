"use client";

import { Plus } from "lucide-react";
import { type ReactNode, useOptimistic, useRef, useState, useTransition } from "react";
import { CardTile } from "@/components/card-tile";
import { answered } from "@/lib/answered";
import type { CardFace } from "@/lib/cards/card-face";
import { isEnter } from "@/lib/keys";
import { quickAddCardAction } from "./actions";

/** A card still being added: its title, and "Adding…" where the meta line goes. */
const ADDING_FACE: CardFace = { muted: false, meta: null };

type Adding = { key: number; title: string };

/**
 * A column's body: its cards (passed in as children by BoardColumns, which drags them) and its
 * quick add. "Add a card" opens a title field at the foot; so does the board's New card button,
 * which is why the field's open state belongs to the board. Enter adds the card and keeps the
 * field open for the next one; Esc closes it. On touch, Add and Close buttons stand in for the
 * keys. Each new card shows faded until the server confirms it; a refused title goes back into
 * the field with the reason. The drag measures the list and opens a gap at its end by the two data
 * attributes here.
 */
export function ColumnCards({
  columnId,
  columnName,
  open,
  onOpenChange,
  readOnly = false,
  empty,
  children,
}: {
  columnId: string;
  columnName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Someone who can only view the board gets no Add a card row. */
  readOnly?: boolean;
  /** Shown while the column has no cards. */
  empty?: ReactNode;
  /** The cards, each with `data-card-id`. */
  children: ReactNode;
}) {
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
      const result = await answered(quickAddCardAction(columnId, title));
      if (result.reason) {
        setReason(result.reason);
        setDraft((current) => (current.trim() ? current : title));
        onOpenChange(true);
      }
    });
  }

  function close() {
    onOpenChange(false);
    setDraft("");
    setReason(null);
  }

  return (
    <div data-lane-cards className="flex flex-col gap-[10px]">
      {children}
      <div data-lane-end aria-hidden="true" className="al-end" />
      {adding.length === 0 && empty}
      {adding.map((card) => (
        <CardTile key={card.key} variant="board" title={card.title} face={ADDING_FACE} pending />
      ))}
      {open ? (
        <div className="flex flex-col gap-[6px] rounded-tile border border-accent bg-surface px-[14px] py-3 shadow-[0_0_0_3px_var(--color-accent-glow)]">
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
              if (isEnter(event)) {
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
            className="-my-[6px] h-11 border-0 bg-transparent text-[16px] font-semibold text-ink outline-none placeholder:text-ink-faint focus-visible:shadow-none md:text-[15px]"
          />
          {reason && (
            <p id={`${inputId}-reason`} role="alert" className="text-[12px] leading-4 font-medium text-danger">
              {reason}
            </p>
          )}
          <span id={`${inputId}-hint`} className="text-[12px] text-ink-faint pointer-coarse:hidden">
            Enter to add · Esc to close
          </span>
          <div className="hidden gap-2 pointer-coarse:flex">
            <button
              type="button"
              onPointerDown={(event) => event.preventDefault()}
              onClick={add}
              className="flex h-10 items-center rounded-lg bg-accent px-4 text-[14px] font-medium text-on-accent"
            >
              Add
            </button>
            <button
              type="button"
              onPointerDown={(event) => event.preventDefault()}
              onClick={close}
              className="flex h-10 items-center rounded-lg px-4 text-[14px] font-medium text-ink-soft hover:bg-ghost-hover"
            >
              Close
            </button>
          </div>
        </div>
      ) : readOnly ? null : (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="flex h-12 items-center gap-2 rounded-tile px-[14px] text-left text-[14px] font-semibold text-ink-muted shadow-[inset_0_0_0_2px_var(--color-line)] hover:bg-surface/60 hover:text-ink"
        >
          <Plus size={16} aria-hidden="true" />
          Add a card
        </button>
      )}
    </div>
  );
}
