"use client";

import "./travel.css";
import { Dialog } from "@base-ui/react/dialog";
import { Eye } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useEffect, useState } from "react";
import { BoardMark } from "@/components/board-mark";
import { FIELD } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { type BoardMakeup, type MovePreview, type MoveTargetBoard, previewMove } from "@/lib/cards/move-preview";
import { andNames } from "@/lib/people/names";
import type { Card } from "@/server/cards";
import { moveTargetsAction } from "./travel-actions";

/** The board a card is on. */
export type MoveFrom = BoardMakeup & { id: string };

type OnMove = (card: Card, board: MoveTargetBoard) => void;

/**
 * Picks the board a card goes to. A move between boards has no Undo, so before the button it says
 * where the card lands, what the other board has no place for, and who will see the card or stop
 * seeing it. Open while there is a `card`. In the middle of a wide screen; a sheet on a phone.
 */
export function MoveBoardDialog({
  card,
  from,
  onMove,
  onClose,
}: {
  card: Card | null;
  from: MoveFrom;
  onMove: OnMove;
  onClose: () => void;
}) {
  // The last card stays on show while the dialog closes.
  const [shown, setShown] = useState(card);
  if (card && card !== shown) setShown(card);

  return (
    <Dialog.Root open={card !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        {/* Asked for by name: opened from the open card this is a dialog in a dialog, which gets none. */}
        <Dialog.Backdrop
          forceRender
          className="fixed inset-0 z-50 bg-ask-scrim backdrop-blur-[3px] transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none"
        />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-window bg-surface pt-[10px] text-ink shadow-ask outline-none transition-[opacity,translate] duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 max-md:data-[ending-style]:translate-y-full max-md:data-[starting-style]:translate-y-full motion-reduce:transition-none md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[520px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-window md:pt-6">
          <Dialog.Close aria-label="Close" className="mx-auto -mt-[6px] flex h-11 w-20 rounded-xl flex-none items-center justify-center md:hidden">
            <span aria-hidden="true" className="h-[5px] w-10 rounded-full bg-field-line" />
          </Dialog.Close>
          <header className="flex flex-none items-center gap-3 px-[18px] pb-4 md:px-6">
            <span className="tv-plane flex-none">
              <PixelIcon name="paper-plane" scale={2} />
            </span>
            <span className="min-w-0">
              <Dialog.Title className="m-0 font-display text-[22px] leading-7 font-semibold tracking-[-0.02em]">
                Move to another board
              </Dialog.Title>
              <Dialog.Description className="m-0 truncate text-[13px] leading-5 text-ink-muted">{shown?.title}</Dialog.Description>
            </span>
          </header>
          {shown && <Boards key={shown.id} card={shown} from={from} onMove={onMove} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Boards({ card, from, onMove }: { card: Card; from: MoveFrom; onMove: OnMove }) {
  const [boards, setBoards] = useState<MoveTargetBoard[] | "failed" | null>(null);
  const [tries, setTries] = useState(0);
  const [chosenId, setChosenId] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    moveTargetsAction(from.id).then(
      (found) => !stale && setBoards(found),
      () => !stale && setBoards("failed"),
    );
    return () => {
      stale = true;
    };
  }, [from.id, tries]);

  if (boards === null) {
    return (
      <p role="status" className="m-0 px-[18px] pb-8 text-[14px] text-ink-muted md:px-6">
        Finding your boards…
      </p>
    );
  }
  if (boards === "failed") {
    return (
      <div role="alert" className="flex items-center gap-3 px-[18px] pb-8 text-[14px] md:px-6">
        <span className="flex-1 font-medium text-danger">Couldn&rsquo;t find your boards.</span>
        <button
          type="button"
          onClick={() => {
            setBoards(null);
            setTries(tries + 1);
          }}
          className={`${FIELD.ghost} font-semibold`}
        >
          Try again
        </button>
      </div>
    );
  }
  if (boards.length === 0) {
    return (
      <p className="m-0 px-[18px] pb-8 text-[14px] leading-[21px] text-ink-soft md:px-6">
        There is no other board you can add cards to.{" "}
        <Link href="/boards/new" className="font-semibold text-accent-ink underline underline-offset-2">
          Make a board
        </Link>
      </p>
    );
  }

  const chosen = boards.find((board) => board.id === chosenId);
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-[18px] pb-4 md:px-6">
        <fieldset className="m-0 flex min-w-0 flex-col gap-[6px] border-0 p-0">
          <legend className="sr-only">The board it goes to</legend>
          {boards.map((board) => (
            <BoardChoice key={board.id} board={board} chosen={board.id === chosenId} onChoose={() => setChosenId(board.id)} />
          ))}
        </fieldset>
        {chosen && <Preview key={chosen.id} board={chosen} preview={previewMove(card, from, chosen)} />}
      </div>
      <div className="flex flex-none gap-2 border-t border-line px-[18px] pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] md:justify-end md:px-6 md:pb-5">
        <Dialog.Close className="flex h-12 items-center justify-center rounded-[14px] px-4 text-[14px] font-medium text-ink-soft hover:bg-ghost-hover max-md:flex-1 md:h-11">
          Cancel
        </Dialog.Close>
        <button
          type="button"
          disabled={!chosen}
          onClick={() => chosen && onMove(card, chosen)}
          className="flex h-12 min-w-0 items-center justify-center rounded-[14px] bg-accent px-5 text-[14px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50 max-md:flex-[2] md:h-11"
        >
          <span className="truncate">{chosen ? `Move to ${chosen.name}` : "Choose a board"}</span>
        </button>
      </div>
    </>
  );
}

function BoardChoice({ board, chosen, onChoose }: { board: MoveTargetBoard; chosen: boolean; onChoose: () => void }) {
  const { fill, mark } = BOARD_COLOUR_CLASSES[board.colour];
  const others = board.people.filter((person) => !person.isMe).map((person) => person.name);
  return (
    <label className="relative flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[14px] bg-panel-field px-3 py-2 hover:bg-ghost-hover has-checked:bg-surface has-checked:shadow-[inset_0_0_0_2px_var(--color-accent)] has-focus-visible:shadow-[inset_0_0_0_2px_var(--color-accent),0_0_0_3px_var(--color-accent-ring)]">
      <input
        type="radio"
        name="move-to-board"
        value={board.id}
        checked={chosen}
        onChange={onChoose}
        className="absolute inset-0 m-0 cursor-pointer appearance-none opacity-0"
      />
      <span aria-hidden="true" className={`flex size-8 flex-none items-center justify-center rounded-[10px] ${fill}`}>
        {board.icon ? <BoardMark icon={board.icon} /> : <span className={`size-3 rounded-full ${mark}`} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-5 font-semibold">{board.name}</span>
        <span className="block truncate text-[12px] leading-4 text-ink-muted">
          {others.length > 0 ? `You and ${andNames(others)}` : "Only you"}
        </span>
      </span>
    </label>
  );
}

/** What would happen on the chosen board, read out when another is chosen. */
function Preview({ board, preview }: { board: MoveTargetBoard; preview: MovePreview }) {
  const { lands, matched, stays, losing, gaining } = preview;
  return (
    <div role="status" className="arrive-soft flex flex-col gap-4 text-[13px] leading-5">
      <div>
        <BoardMap board={board} landsIn={lands?.id} />
        <p className="m-0 mt-2 font-medium">
          {lands ? `It goes to the end of ${lands.name}.` : "That board has no columns yet."}
          {lands && !matched && (
            <span className="font-normal text-ink-muted"> {board.name} has no column of the kind it is in now.</span>
          )}
        </p>
      </div>
      <p className="m-0 flex gap-[10px] rounded-[14px] bg-accent-soft px-3 py-[10px] text-accent-ink">
        <Eye size={18} aria-hidden="true" className="mt-px flex-none" />
        <span>
          {gaining.length > 0
            ? `Everyone on ${board.name} can read its comments and history: you, ${andNames(gaining.map((one) => one.name))}.`
            : `Only you are on ${board.name}. Anyone you add later can read its comments and history.`}
          {losing.length > 0 && (
            <b className="font-semibold">
              {" "}
              {andNames(losing.map((one) => one.name))} {losing.length === 1 ? "isn’t" : "aren’t"} on it, and will stop seeing the
              card.
            </b>
          )}
        </span>
      </p>
      {stays.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className={`m-0 ${FIELD.label}`}>Stays behind</h3>
          <ul className="m-0 flex list-none flex-wrap gap-[6px] p-0">
            {stays.map((one) => (
              <li
                key={one.key}
                className={`max-w-full truncate rounded-full px-[10px] py-[3px] text-[12px] font-medium ${one.colour ? `${BOARD_COLOUR_CLASSES[one.colour].fill} ${BOARD_COLOUR_CLASSES[one.colour].ink}` : "bg-soft text-ink-soft"}`}
              >
                {one.text}
              </li>
            ))}
          </ul>
          <p className="m-0 text-ink-muted">
            {board.name} has no place for {stays.length === 1 ? "this" : "these"}.
            {stays.some((one) => one.kind === "field") && " What the fields said is kept in the card’s history."}
          </p>
        </div>
      )}
      <p className="m-0 text-ink-muted">
        Its notes, checklist, links, files, comments, dates and history come too. There is no Undo: you can move the card back
        yourself{stays.length > 0 && ", but what stayed behind won’t come back with it"}.
      </p>
    </div>
  );
}

/** The other board, drawn small: its lanes in their colours, and the card gliding into its own. */
function BoardMap({ board, landsIn }: { board: MoveTargetBoard; landsIn: string | undefined }) {
  const at = board.columns.findIndex((column) => column.id === landsIn);
  return (
    <div aria-hidden="true" className="tv-map" style={{ "--tv-from": `${-90 - at * 70}px` } as CSSProperties}>
      {board.columns.map((column, index) => (
        <span key={column.id} className="tv-lane" data-lands={index === at || undefined}>
          <i style={{ background: COLUMN_TYPES[column.type].accent }} />
          {/* The look of a lane with cards in it, not how many there are. */}
          {Array.from({ length: index === at ? 1 : 1 + (index % 3) }, (_, n) => (
            <b key={n} />
          ))}
          {index === at && <span className="tv-card" />}
        </span>
      ))}
    </div>
  );
}
