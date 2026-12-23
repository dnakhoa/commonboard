"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useState } from "react";
import { toast } from "sonner";
import { BoardMark } from "@/components/board-mark";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import type { SomedayAsk, SomedayPicture } from "@/server/someday";
import {
  addEmptySomedayColumnAction,
  addSomedayColumnAction,
  removeEmptySomedayColumnAction,
  sendToSomedayAction,
  undoSomedayColumnAction,
} from "./someday-actions";

/** How long the toast after adding a Someday column stays up, with its Undo. */
const TOAST_MS = 10_000;
/** How many of the board's columns the miniature draws, nearest the new one. */
const MINI_COLUMNS = 4;

/** What the caller hears back once a card has gone to Someday, or the person kept it. */
export type SomedayHandlers = {
  /** The card is in its board's Someday column now (`askAboutSomeday`: the column is there for it). */
  onSent?: () => void;
  /** The person chose "Keep it" (or closed the question): nothing moved. */
  onKept?: () => void;
  /** The person pressed Undo on the toast after adding the column: it is gone again. */
  onUndone?: () => void;
};

/**
 * Sending cards to Someday from anywhere. `sendToSomeday(cardId)` moves the card to its board's
 * first set-aside column; when the board has none it opens the Someday question instead, which
 * adds a Someday column and moves the card there (with Undo), or keeps the card where it is.
 * `askAboutSomeday(ask)` opens the question for a card that will be sent later (Close the day,
 * from `somedayAskAction`): there "Add a Someday column" adds the empty column only, and its Undo
 * removes it. Render `question` once, anywhere in the caller's tree.
 */
export function useSendToSomeday() {
  const [asking, setAsking] = useState<{ ask: SomedayAsk; handlers: SomedayHandlers; later: boolean } | null>(null);
  const [pending, setPending] = useState(false);

  async function sendToSomeday(cardId: string, handlers: SomedayHandlers = {}) {
    setPending(true);
    const { reason, ask } = await answered(sendToSomedayAction(cardId), { ask: null });
    setPending(false);
    if (reason) {
      toast.error(reason);
    } else if (ask) {
      setAsking({ ask, handlers, later: false });
    } else {
      toast("Sent to Someday");
      handlers.onSent?.();
    }
  }

  function askAboutSomeday(ask: SomedayAsk, handlers: SomedayHandlers = {}) {
    setAsking({ ask, handlers, later: true });
  }

  async function add() {
    if (!asking) return;
    if (asking.later) return addEmpty();
    const { ask, handlers } = asking;
    setPending(true);
    const { reason, added } = await answered(addSomedayColumnAction(ask.card.id), { added: null });
    setPending(false);
    if (reason || !added) {
      toast.error(reason ?? "Couldn't add a Someday column. Try again.");
      return;
    }
    setAsking(null);
    handlers.onSent?.();
    toast(`Added a Someday column to ${ask.board.name}`, {
      duration: TOAST_MS,
      action: {
        label: "Undo",
        onClick: async () => {
          const undone = await answered(undoSomedayColumnAction(ask.card.id, added));
          if (undone.reason) toast.error(undone.reason);
        },
      },
    });
  }

  /** "Add a Someday column" for a card sent later: the empty column now, the card when it is sent. */
  async function addEmpty() {
    if (!asking) return;
    const { ask, handlers } = asking;
    setPending(true);
    const { reason, made } = await answered(addEmptySomedayColumnAction(ask.card.id), { made: null });
    setPending(false);
    if (reason || !made) {
      toast.error(reason ?? "Couldn't add a Someday column. Try again.");
      return;
    }
    setAsking(null);
    handlers.onSent?.();
    if (!made.added) return; // The board had one by now: nothing to undo.
    toast(`Added a Someday column to ${ask.board.name}`, {
      duration: TOAST_MS,
      action: {
        label: "Undo",
        onClick: async () => {
          const undone = await answered(removeEmptySomedayColumnAction(ask.card.id, made.columnId));
          if (undone.reason) toast.error(undone.reason);
          else handlers.onUndone?.();
        },
      },
    });
  }

  function keep() {
    const handlers = asking?.handlers;
    setAsking(null);
    handlers?.onKept?.();
  }

  const question = (
    <SomedayQuestion ask={asking?.ask ?? null} pending={pending} onAdd={add} onKeep={keep} />
  );
  return { sendToSomeday, askAboutSomeday, pending, question };
}

/**
 * The Someday question, open while `ask` is set: the card's board in miniature with a new
 * Someday column already holding the card, and two answers. Centred on wide screens, a sheet
 * from the bottom on phones. Esc, a tap outside or the grab bar mean "Keep it".
 */
export function SomedayQuestion({
  ask,
  pending,
  onAdd,
  onKeep,
}: {
  ask: SomedayPicture | null;
  pending: boolean;
  onAdd: () => void;
  onKeep: () => void;
}) {
  // Holds the last question while the dialog animates closed.
  const [shown, setShown] = useState(ask);
  if (ask && ask !== shown) setShown(ask);
  const view = ask ?? shown;

  return (
    <Dialog.Root open={ask !== null} onOpenChange={(open) => !open && !pending && onKeep()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-ask-scrim backdrop-blur-[3px] transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto rounded-t-window bg-surface px-[18px] pt-[10px] pb-[calc(34px+env(safe-area-inset-bottom))] text-ink shadow-ask outline-none transition-[opacity,translate] duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 max-md:data-[ending-style]:translate-y-full max-md:data-[starting-style]:translate-y-full motion-reduce:transition-none md:inset-auto md:top-1/2 md:left-1/2 md:w-[520px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-window md:p-6">
          <Dialog.Close
            aria-label="Keep it where it is"
            disabled={pending}
            className="mx-auto -mt-[6px] mb-1 flex h-11 w-20 rounded-xl items-center justify-center md:hidden"
          >
            <span aria-hidden="true" className="h-[5px] w-10 rounded-full bg-field-line" />
          </Dialog.Close>
          {view && <Question ask={view} pending={pending} onAdd={onAdd} onKeep={onKeep} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Question({
  ask,
  pending,
  onAdd,
  onKeep,
}: {
  ask: SomedayPicture;
  pending: boolean;
  onAdd: () => void;
  onKeep: () => void;
}) {
  const colours = BOARD_COLOUR_CLASSES[ask.board.colour];
  const columns = ask.columns.slice(-MINI_COLUMNS);
  const picture = `${ask.board.name}: ${ask.columns.map((column) => column.name).join(", ")}, and a new Someday column holding “${ask.card.title}”.`;

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl bg-linear-160 from-mini-from to-mini-to p-4">
        <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-ink-soft">
          <span
            aria-hidden="true"
            className={`flex size-6 flex-none items-center justify-center rounded-[8px] ${ask.board.icon ? colours.fill : colours.mark}`}
          >
            {ask.board.icon && <BoardMark icon={ask.board.icon} />}
          </span>
          <span className="truncate">{ask.board.name}</span>
        </div>
        <div role="img" aria-label={picture} className="flex gap-[5px] md:gap-2">
          {columns.map((column, i) => (
            <div key={`${column.name}-${i}`} className="min-h-[92px] min-w-0 flex-1 rounded-[14px] bg-mini-column p-1.5 md:p-2">
              <div className="mb-2 flex items-center gap-[5px] overflow-hidden text-[11px] font-semibold whitespace-nowrap text-ink-muted">
                <span className="size-[7px] flex-none rounded-full" style={{ background: COLUMN_TYPES[column.type].accent }} />
                {column.name}
              </div>
              <div className="mb-[5px] h-[14px] rounded-[5px] bg-mini-bar" />
              <div className="mb-[5px] h-[14px] w-[70%] rounded-[5px] bg-mini-bar" />
            </div>
          ))}
          <div className="relative min-h-[92px] min-w-0 flex-[1.75] rounded-[14px] bg-mini-new p-1.5 shadow-[0_0_0_2px_var(--color-mini-new-ring),var(--shadow-mini-new)] md:p-2">
            <div className="mb-2 flex items-center gap-[5px] overflow-hidden text-[11px] font-semibold whitespace-nowrap text-mini-new-ink">
              <PixelIcon name="box" scale={1} />
              Someday
            </div>
            <div className="truncate rounded-[9px] bg-mini-new-card px-2 py-[7px] text-[11px] font-semibold text-mini-new-ink">
              {ask.card.title}
            </div>
          </div>
        </div>
      </div>

      <Dialog.Title className="mt-5 mb-2 font-display text-[24px] leading-[30px] font-semibold tracking-[-0.02em]">
        Give {ask.board.name} a Someday column?
      </Dialog.Title>
      <Dialog.Description className="m-0 text-[14px] leading-[21px] text-ink-muted">
        Someday cards stay on their board, in a column of their own, out of the way. This board
        doesn’t have one yet.
      </Dialog.Description>

      <div className="mt-[22px] flex gap-[10px]">
        <button
          type="button"
          onClick={onKeep}
          disabled={pending}
          className="h-[50px] min-w-0 flex-1 truncate rounded-2xl bg-ask-keep px-3 text-[14px] font-semibold text-ink focus-visible:shadow-[0_0_0_3px_var(--color-accent-ring)] focus-visible:outline-none disabled:opacity-60"
        >
          {ask.columnName ? `Keep it in ${ask.columnName}` : "Keep it"}
        </button>
        <button
          type="button"
          onClick={onAdd}
          disabled={pending}
          className="flex h-[50px] min-w-0 flex-[1.3] items-center justify-center gap-2 rounded-2xl bg-linear-135 from-ask-yes-from to-ask-yes-to px-3 text-[14px] font-semibold text-ask-yes-ink shadow-ask-yes focus-visible:shadow-[0_0_0_3px_var(--color-accent-ring)] focus-visible:outline-none disabled:opacity-60"
        >
          <PixelIcon name="box" scale={2} className="-my-1" />
          <span className="truncate">{pending ? "Adding…" : "Add a Someday column"}</span>
        </button>
      </div>
    </>
  );
}
