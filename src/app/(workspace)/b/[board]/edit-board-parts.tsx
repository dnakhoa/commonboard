"use client";

// Parts of Edit board: a column's Max field and its arrows, the board's labels (and the pill a
// label or a field's choice is edited in), its archived cards, and archiving the board itself.

import { Popover } from "@base-ui/react/popover";
import { Archive, ArrowLeft, ArrowRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { trimmed, useDraft } from "@/components/use-draft";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES, BOARD_COLOURS, type BoardColour } from "@/lib/boards/colours";
import type { ListChange } from "@/lib/boards/list-change";
import { dateIn } from "@/lib/calendar/calendar";
import { cardsText } from "@/lib/cards/card-moves";
import { isEnter } from "@/lib/keys";
import { TOAST_MS } from "@/lib/undo-last";
import type { Label } from "@/server/boards";
import type { ArchivedCard } from "@/server/cards";
import { restoreCardAction } from "../../card-actions";
import {
  addLabelAction,
  archiveBoardAction,
  archivedCardsAction,
  type EditResult,
  removeLabelAction,
  restoreBoardAction,
  updateLabelAction,
} from "./board-edit-actions";

/**
 * Makes a change to the board. `show` puts it on the page before it is saved (it goes back if the
 * change is refused); `after` runs once it is saved.
 */
export type Save = (change: () => Promise<EditResult>, then?: { show?: () => void; after?: () => void }) => void;

/** A limit as it would be saved: "" for none, a whole number from 1 to 999, or null for neither. */
function tidyLimit(typed: string): string | null {
  const clean = typed.trim();
  if (clean === "") return "";
  const value = Number(clean);
  return Number.isInteger(value) && value >= 1 && value <= 999 ? String(value) : null;
}

export function ReorderButton({
  disabled,
  label,
  onClick,
  children,
}: {
  disabled: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      className="flex h-11 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-ghost-hover hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-35 aria-disabled:hover:bg-transparent md:pointer-fine:h-[18px] md:pointer-fine:w-7"
    >
      {children}
    </button>
  );
}

/**
 * How many cards a column should hold. Empty is no limit. Saves when the field is left; anything
 * but a whole number from 1 to 999 goes back to the saved limit.
 */
export function LimitField({
  id,
  columnName,
  limit,
  onSave,
}: {
  id: string;
  columnName: string;
  limit: number | null;
  onSave: (limit: number | null) => void;
}) {
  const { draft, setDraft, commit } = useDraft(
    limit === null ? "" : String(limit),
    (text) => onSave(text === "" ? null : Number(text)),
    tidyLimit,
  );

  return (
    <span className="flex h-11 w-[84px] flex-none items-center gap-1 rounded-[12px] bg-surface pl-[10px] shadow-[inset_0_0_0_1px_var(--color-line)] focus-within:shadow-[inset_0_0_0_1px_var(--color-accent),0_0_0_3px_var(--color-accent-ring)] md:w-[72px] md:pointer-fine:h-9">
      <label htmlFor={id} className="text-[13px] font-medium text-ink-faint">
        Max
        <span className="sr-only"> cards in {columnName}</span>
      </label>
      <input
        id={id}
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder="–"
        value={draft}
        maxLength={3}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
        onBlur={() => {
          if (tidyLimit(draft) === null) toast.error("A limit is a whole number from 1 to 999.");
          commit();
        }}
        onKeyDown={(event) => isEnter(event) && event.currentTarget.blur()}
        className="h-full w-full min-w-0 bg-transparent pr-2 text-[16px] font-semibold text-ink tabular-nums outline-none placeholder:font-normal placeholder:text-ink-faint md:text-[13px]"
      />
    </span>
  );
}

/**
 * The board's labels: each opens a small editor for its name and colour, and to remove it. "Add a
 * label" makes one in the next colour.
 */
export function BoardLabels({
  boardId,
  labels,
  labelCounts,
  show,
  save,
}: {
  boardId: string;
  labels: Label[];
  /** How many cards wear each label, by label id. */
  labelCounts: Record<string, number>;
  show: (change: ListChange<Label>) => void;
  save: Save;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={FIELD.label} id="board-labels">
          Labels
        </span>
        <span className={FIELD.hint}>Cards wear them, and View can show just the cards that do.</span>
      </div>
      <div role="group" aria-labelledby="board-labels" className="flex flex-wrap items-center gap-2">
        {labels.map((label) => (
          <PillEditor
            key={label.id}
            pill={label}
            what="label"
            worn={labelCounts[label.id] ?? 0}
            onSave={(name, colour) =>
              save(() => updateLabelAction(label.id, name, colour), {
                show: () => show({ id: label.id, set: { name, colour } }),
              })
            }
            onRemove={() =>
              save(() => removeLabelAction(label.id), {
                show: () => show({ id: label.id, gone: true }),
                after: () => toast(`Removed the label “${label.name}”`),
              })
            }
          />
        ))}
        <AddPill what="label" onAdd={(name) => save(() => addLabelAction(boardId, name))} />
      </div>
    </div>
  );
}

/** "Add a label", or a choice: a button that turns into a field for its name. */
export function AddPill({ what, onAdd }: { what: string; onAdd: (name: string) => void }) {
  const [adding, setAdding] = useState(false);
  const { draft, setDraft, commit } = useDraft("", onAdd, trimmed);

  function add() {
    commit();
    setDraft("");
    setAdding(false);
  }

  return adding ? (
    <input
      autoFocus
      aria-label={`New ${what}’s name`}
      placeholder={`${what.charAt(0).toUpperCase()}${what.slice(1)} name`}
      value={draft}
      maxLength={40}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={add}
      onKeyDown={(event) => {
        if (isEnter(event)) event.currentTarget.blur();
        if (event.key === "Escape") {
          event.stopPropagation();
          setDraft("");
          setAdding(false);
        }
      }}
      className="h-11 w-[160px] rounded-full border border-accent bg-surface px-3 text-[16px] text-ink shadow-[0_0_0_3px_var(--color-accent-ring)] outline-none md:h-9 md:text-[13px]"
    />
  ) : (
    <button
      type="button"
      onClick={() => setAdding(true)}
      className="inline-flex h-11 items-center gap-[6px] rounded-full border border-dashed border-field-line px-3 text-[13px] font-medium text-ink-muted hover:bg-ghost-hover hover:text-ink md:h-9"
    >
      <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
      Add a {what}
    </button>
  );
}

/**
 * A label, or a field's choice: opens a small editor for its name and colour, to remove it, and to
 * move it when its order means something.
 */
export function PillEditor({
  pill,
  what,
  worn,
  move,
  onSave,
  onRemove,
}: {
  pill: { id: string; name: string; colour: BoardColour };
  /** "label" or "choice". */
  what: string;
  /** How many cards have it. */
  worn: number;
  /** One place earlier or later; null where it is already first or last. */
  move?: { earlier: (() => void) | null; later: (() => void) | null };
  onSave: (name: string, colour: BoardColour) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(pill.name);
  // The name last sent, so closing the editor after Enter doesn't send it again.
  const sent = useRef(pill.name);
  const What = `${what.charAt(0).toUpperCase()}${what.slice(1)}`;
  const { fill, ink } = BOARD_COLOUR_CLASSES[pill.colour];

  /** Opens with the name as it is, not one that was refused. */
  function startOver() {
    setName(pill.name);
    sent.current = pill.name;
  }

  function rename() {
    const clean = name.trim();
    if (!clean) setName(sent.current);
    else if (clean !== sent.current) {
      sent.current = clean;
      onSave(clean, pill.colour);
    }
  }

  return (
    <Popover.Root onOpenChange={(open) => (open ? startOver() : rename())}>
      <Popover.Trigger
        aria-label={`Edit ${what} ${pill.name}`}
        data-pill={pill.id}
        className={`inline-flex h-11 max-w-full items-center rounded-full px-3 text-[13px] font-medium md:h-9 ${fill} ${ink}`}
      >
        <span className="truncate">{pill.name}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={12} className="z-50">
          <Popover.Popup
            aria-label={`${What} ${pill.name}`}
            className="flex w-[248px] flex-col gap-3 rounded-xl border border-line bg-surface p-3 text-ink shadow-[0_12px_32px_rgba(16,24,40,0.16)] outline-none"
          >
            <input
              aria-label={`${What} name`}
              value={name}
              maxLength={40}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => isEnter(event) && rename()}
              className="h-11 w-full rounded-lg border border-field-line bg-surface px-3 text-[16px] outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] md:h-9 md:text-[14px]"
            />
            <fieldset className="m-0 min-w-0 border-0 p-0">
              <legend className="sr-only">Colour</legend>
              <div className="flex flex-wrap gap-1">
                {BOARD_COLOURS.map((choice: BoardColour) => {
                  const swatch = BOARD_COLOUR_CLASSES[choice];
                  return (
                    <label key={choice} className="relative flex size-11 cursor-pointer items-center justify-center rounded-full md:size-9">
                      <input
                        type="radio"
                        name={`colour-${pill.id}`}
                        checked={pill.colour === choice}
                        onChange={() => onSave(pill.name, choice)}
                        aria-label={swatch.label}
                        className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-full"
                      />
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none flex size-8 items-center justify-center rounded-full ${swatch.fill} shadow-[inset_0_0_0_1px_var(--color-line)] peer-checked:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-ink)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent md:size-7`}
                      >
                        <span className={`size-[10px] rounded-full ${swatch.mark}`} />
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {move && (move.earlier || move.later) && (
              <div role="group" aria-label="Its place" className="grid grid-cols-2 gap-2">
                <MoveButton onClick={move.earlier}>
                  <ArrowLeft size={14} strokeWidth={2.4} aria-hidden="true" />
                  Earlier
                </MoveButton>
                <MoveButton onClick={move.later}>
                  Later
                  <ArrowRight size={14} strokeWidth={2.4} aria-hidden="true" />
                </MoveButton>
              </div>
            )}
            <button
              type="button"
              onClick={onRemove}
              className="flex h-11 items-center justify-start rounded-lg px-2 text-left text-[13px] font-medium text-danger hover:bg-danger-soft md:h-9"
            >
              {worn > 0 ? `Remove it from the board and ${worn} ${worn === 1 ? "card" : "cards"}` : "Remove from the board"}
            </button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Moves a pill one place. It stays put, greyed, at the end of the row, so the keyboard keeps its place. */
function MoveButton({ onClick, children }: { onClick: (() => void) | null; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-disabled={!onClick}
      onClick={() => onClick?.()}
      className="flex h-11 items-center justify-center gap-[6px] rounded-lg border border-line text-[13px] font-medium text-ink-soft hover:bg-ghost-hover hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent md:h-9"
    >
      {children}
    </button>
  );
}

/** The board's archived cards, each with Restore. Read whenever Edit board opens. */
export function ArchivedCards({
  boardId,
  open,
  timeZone,
  today,
}: {
  boardId: string;
  open: boolean;
  timeZone: string;
  today: string;
}) {
  const [cards, setCards] = useState<ArchivedCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    archivedCardsAction(boardId).then(
      (found) => {
        if (stale) return;
        setCards(found);
        setFailed(false);
      },
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [boardId, open, version]);

  function restore(card: ArchivedCard) {
    setCards((current) => current?.filter((each) => each.id !== card.id) ?? null);
    startTransition(async () => {
      const { reason } = await answered(restoreCardAction(card.id));
      if (reason) toast.error(reason);
      else toast(`Restored ${cardsText([card.title])} to ${card.columnName}`);
      setVersion((v) => v + 1);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={FIELD.label}>Archived cards</span>
        <span className={FIELD.hint}>Off the board, kept here.</span>
      </div>
      {failed ? (
        <div role="alert" className="flex items-center gap-2 text-[13px]">
          <span className="font-medium text-danger">Couldn&rsquo;t load the archived cards.</span>
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setVersion(version + 1);
            }}
            className={`${FIELD.ghost} font-semibold`}
          >
            Try again
          </button>
        </div>
      ) : cards === null ? (
        <p className={`m-0 ${FIELD.hint}`}>Loading…</p>
      ) : cards.length === 0 ? (
        <p className={`m-0 ${FIELD.hint}`}>None yet. A card&rsquo;s ⋯ menu archives it.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
          {cards.map((card) => (
            <li key={card.id} className="flex items-center gap-3 rounded-xl bg-panel-field py-2 pr-2 pl-3">
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-[14px] text-ink">{card.title}</p>
                <p className="m-0 text-[12px] leading-4 text-ink-faint">
                  Was in {card.columnName} · archived {dateIn(card.archivedAt, timeZone, today)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => restore(card)}
                aria-label={`Restore ${card.title}`}
                className="flex h-11 flex-none items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink hover:bg-ghost-hover md:pointer-fine:h-9"
              >
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Archive this board: it leaves the sidebar and Home for the Boards page, with Undo. */
export function ArchiveBoard({ board }: { board: { id: string; name: string } }) {
  const router = useRouter();

  function archive() {
    startTransition(async () => {
      const { reason } = await answered(archiveBoardAction(board.id));
      if (reason) {
        toast.error(reason);
        return;
      }
      router.push("/boards");
      toast(`Archived “${board.name}”`, {
        duration: TOAST_MS,
        action: {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const result = await answered(restoreBoardAction(board.id));
              if (result.reason) toast.error(result.reason);
            }),
        },
      });
    });
  }

  return (
    <div className="mt-1 flex flex-col items-start gap-2 border-t border-line pt-4">
      <button
        type="button"
        onClick={archive}
        className="inline-flex h-11 flex-none items-center gap-2 rounded-[10px] border border-line px-3 text-[13px] font-medium whitespace-nowrap text-ink-soft hover:bg-ghost-hover hover:text-ink md:pointer-fine:h-9"
      >
        <Archive size={15} aria-hidden="true" />
        Archive this board
      </button>
      <span className={FIELD.hint}>It leaves the sidebar. Boards keeps it, to bring back.</span>
    </div>
  );
}
