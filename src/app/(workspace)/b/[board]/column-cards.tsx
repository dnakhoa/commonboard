"use client";

import { type ClipboardEvent, type ReactNode, useOptimistic, useRef, useState, useTransition } from "react";
import { CardTile } from "@/components/card-tile";
import { answered } from "@/lib/answered";
import type { CardFace } from "@/lib/cards/card-face";
import { listLines } from "@/lib/cards/note-format";
import { isEnter } from "@/lib/keys";
import type { CardTemplate } from "@/server/templates";
import { quickAddCardAction } from "./actions";
import { type BoardTemplates, TemplatePick } from "./template-pick";
import { addFromTemplateAction } from "./travel-actions";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/** A card still being added: its title, and "Adding…" where the meta line goes. */
const ADDING_FACE: CardFace = { muted: false, meta: null };

type Adding = { key: number; title: string };

/**
 * A column's body: its cards (passed in as children by BoardColumns, which drags them) and its
 * quick add. "Add a card" opens a title field at the foot; so does the board's New card button,
 * which is why the field's open state belongs to the board. Enter adds the card and keeps the
 * field open for the next one; Esc closes it. On touch, Add and Close buttons stand in for the
 * keys. Each new card shows faded until the server confirms it; a refused title goes back into
 * the field with the reason. A list pasted into the empty field makes a card of each line. On a
 * board with templates the card can start from one of them. The
 * drag measures the list and opens a gap at its end by the two data attributes here.
 */
export function ColumnCards({
  columnId,
  columnName,
  open,
  onOpenChange,
  readOnly = false,
  templates,
  onAdded,
  onList,
  empty,
  children,
}: {
  columnId: string;
  columnName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Someone who can only view the board gets no Add a card row. */
  readOnly?: boolean;
  /** What a new card can start from. */
  templates: BoardTemplates;
  /** A card went on: its title, and the template it came from. */
  onAdded?: (title: string, template: CardTemplate | null) => void;
  /** Adds a card for each title, all or none. Answers with the reason if they were refused. */
  onList: (titles: string[]) => Promise<string | null>;
  /** Shown while the column has no cards. */
  empty?: ReactNode;
  /** The cards, each with `data-card-id`. */
  children: ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const [reason, setReason] = useState<string | null>(null);
  const [template, setTemplate] = useState<CardTemplate | null>(null);
  const [adding, addAdding] = useOptimistic<Adding[], Adding>([], (list, card) => [...list, card]);
  const [, startTransition] = useTransition();
  const nextKey = useRef(0);
  const inputId = `quick-add-${columnId}`;
  const input = useRef<HTMLInputElement>(null);
  // While the list of templates is open the focus is there, and the new card isn't being left.
  const isPicking = useRef(false);

  function add() {
    const title = draft.trim() || template?.title;
    if (!title) {
      if (template) setReason("Give the card a title.");
      return;
    }
    setDraft("");
    setReason(null);
    setTemplate(null);
    const key = nextKey.current++;
    startTransition(async () => {
      addAdding({ key, title });
      const result = await answered(
        template ? addFromTemplateAction(template.id, columnId, title) : quickAddCardAction(columnId, title),
      );
      if (result.reason) {
        setReason(result.reason);
        setDraft((current) => (current.trim() ? current : title));
        setTemplate((current) => current ?? template);
        onOpenChange(true);
      } else onAdded?.(title, template);
    });
  }

  function onPaste(event: ClipboardEvent) {
    const lines = listLines(event.clipboardData.getData("text"));
    // Beside words already there, or in a card from a template, it is the rest of one title.
    if (lines.length < 2 || draft.trim() || template) return;
    event.preventDefault();
    setReason(null);
    startTransition(async () => {
      for (const title of lines) addAdding({ key: nextKey.current++, title });
      const refused = await onList(lines);
      if (!refused) return;
      setReason(refused);
      onOpenChange(true);
    });
  }

  function close() {
    onOpenChange(false);
    setDraft("");
    setReason(null);
    setTemplate(null);
  }

  /** Starts the card from a template, or from nothing again. A title the person typed stays. */
  function pick(next: CardTemplate | null) {
    if (!draft.trim() || draft === template?.title) setDraft(next?.title ?? "");
    setTemplate(next);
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
        <div
          onBlur={(event) => {
            if (isPicking.current || event.currentTarget.contains(event.relatedTarget)) return;
            if (!draft.trim() && !reason && !template) close();
          }}
          className="flex flex-col gap-[6px] rounded-tile border border-accent bg-surface px-[14px] py-3 shadow-[0_0_0_3px_var(--color-accent-glow)]"
        >
          <label htmlFor={inputId} className="sr-only">
            New card title for {columnName}
          </label>
          <input
            ref={input}
            id={inputId}
            autoFocus
            autoComplete="off"
            enterKeyHint="done"
            maxLength={200}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onPaste={onPaste}
            onKeyDown={(event) => {
              if (isEnter(event)) {
                event.preventDefault();
                add();
              } else if (event.key === "Escape") {
                event.preventDefault();
                close();
              }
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
          <TemplatePick
            templates={templates}
            picked={template}
            onPick={pick}
            field={input}
            onPicking={(picking) => (isPicking.current = picking)}
          />
        </div>
      ) : readOnly ? null : (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="flex h-12 items-center gap-2 rounded-tile px-[14px] text-left text-[14px] font-semibold text-ink-muted shadow-[inset_0_0_0_2px_var(--color-line)] hover:bg-surface/60 hover:text-ink"
        >
          <PixelIcon name="plus" scale={1} />
          Add a card
        </button>
      )}
    </div>
  );
}
