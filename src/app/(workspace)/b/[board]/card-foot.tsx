"use client";

import { Archive, Check, Copy, LayoutTemplate, Send } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { FIELD } from "@/components/drawer";
import { answered } from "@/lib/answered";
import type { MoveTargetBoard } from "@/lib/cards/move-preview";
import { isEnter } from "@/lib/keys";
import type { Card } from "@/server/cards";
import { MoveBoardDialog, type MoveFrom } from "./move-board-dialog";
import { templateFromCardAction } from "./travel-actions";

/** The end of the open card: what can be done with the whole of it. */
export function CardFoot({
  card,
  from,
  canManage,
  onDuplicate,
  onMoveBoard,
  onArchive,
}: {
  card: Card;
  from: MoveFrom;
  /** The person owns the board, so may keep templates. */
  canManage: boolean;
  onDuplicate: () => void;
  onMoveBoard: (card: Card, board: MoveTargetBoard) => void;
  onArchive: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [kept, setKept] = useState<string | null>(null);
  const button = `${FIELD.ghost} whitespace-nowrap`;

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4 print:hidden">
      <div className="-mx-[10px] flex flex-wrap gap-x-1">
        <button type="button" onClick={onDuplicate} className={button}>
          <Copy size={16} aria-hidden="true" />
          Duplicate
        </button>
        <button type="button" onClick={() => setMoving(true)} className={button}>
          <Send size={16} aria-hidden="true" />
          Move to another board
        </button>
        {canManage && (
          <button
            type="button"
            aria-expanded={keeping}
            onClick={() => {
              setKeeping(!keeping);
              setKept(null);
            }}
            className={button}
          >
            <LayoutTemplate size={16} aria-hidden="true" />
            Save as a card template
          </button>
        )}
        <button type="button" onClick={onArchive} className={button}>
          <Archive size={16} aria-hidden="true" />
          Archive card
        </button>
      </div>
      {keeping && (
        <KeepAsTemplate
          boardId={from.id}
          card={card}
          onClose={() => setKeeping(false)}
          onKept={(name) => {
            setKeeping(false);
            setKept(name);
          }}
        />
      )}
      <p role="status" className={kept ? "arrive-soft m-0 flex items-start gap-2 text-[13px] leading-5 font-medium" : "sr-only"}>
        {kept && (
          <>
            <Check size={15} strokeWidth={2.4} aria-hidden="true" className="mt-[2px] flex-none" />
            Saved as “{kept}”. Find it under From a template when you add a card.
          </>
        )}
      </p>
      <MoveBoardDialog card={moving ? card : null} from={from} onMove={onMoveBoard} onClose={() => setMoving(false)} />
    </div>
  );
}

function KeepAsTemplate({
  boardId,
  card,
  onClose,
  onKept,
}: {
  boardId: string;
  card: Card;
  onClose: () => void;
  onKept: (name: string) => void;
}) {
  const id = useId();
  const [name, setName] = useState(card.title.slice(0, 80));
  const [title, setTitle] = useState(card.title);
  const [reason, setReason] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function keep() {
    startTransition(async () => {
      const result = await answered(templateFromCardAction(boardId, card.id, name, title));
      startTransition(() => {
        if (result.reason) setReason(result.reason);
        else onKept(name.trim());
      });
    });
  }

  return (
    <div
      role="group"
      aria-label="Save as a card template"
      onKeyDown={(event) => {
        // Esc leaves the form, and the card stays open.
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
      className="arrive-soft flex flex-col gap-4 rounded-xl p-3 shadow-[inset_0_0_0_2px_var(--color-line)]"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-name`} className={FIELD.label}>
          What to call the template
        </label>
        <input
          id={`${id}-name`}
          autoFocus
          autoComplete="off"
          maxLength={80}
          value={name}
          aria-invalid={reason ? true : undefined}
          aria-describedby={reason ? `${id}-reason` : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setName(event.target.value);
            setReason(null);
          }}
          onKeyDown={(event) => isEnter(event) && keep()}
          className={FIELD.input}
        />
        {reason && (
          <p id={`${id}-reason`} role="alert" className="m-0 text-[13px] leading-5 font-medium text-danger">
            {reason}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-title`} className={FIELD.label}>
          Title its cards start with
        </label>
        <input
          id={`${id}-title`}
          autoComplete="off"
          maxLength={200}
          placeholder="Typed each time"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => isEnter(event) && keep()}
          className={FIELD.input}
        />
      </div>
      <p className={`m-0 ${FIELD.hint}`}>
        It takes the notes, checklist, labels and fields. Dates, links, files and comments stay with this card.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={keep}
          className="flex h-11 items-center rounded-[12px] bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
        >
          Save template
        </button>
        <button type="button" onClick={onClose} className={`${FIELD.ghost} md:h-11`}>
          Cancel
        </button>
      </div>
    </div>
  );
}
