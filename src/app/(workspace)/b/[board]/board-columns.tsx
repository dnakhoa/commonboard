"use client";

import {
  type PointerEvent as ReactPointerEvent,
  startTransition,
  useEffect,
  useEffectEvent,
  useMemo,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { CardTile } from "@/components/card-tile";
import { COLUMN_TYPES, columnTypeNote } from "@/lib/boards/column-types";
import { cardFace } from "@/lib/cards/card-face";
import {
  cardAbove,
  HOLD_TO_DRAG_MS,
  type MoveTarget,
  movedText,
  pressState,
  withCardMoved,
} from "@/lib/cards/card-moves";
import type { Column } from "@/server/boards";
import type { Card } from "@/server/cards";
import { moveCardAction, undoMoveAction } from "./actions";
import { ColumnCards } from "./column-cards";

/** How long the toast after a move stays up. */
const TOAST_MS = 10_000;

type Press = {
  card: Card;
  /** "mouse" drags at once; a finger or pen drags after a press-and-hold. */
  pointerType: string;
  startedAt: number;
  startX: number;
  startY: number;
  /** Where the pointer is now, for lifting the card when a hold is up. */
  x: number;
  y: number;
  /** Lifts the card when a finger has held it long enough. */
  holdTimer?: number;
  /** Where on the card it was grabbed, so the ghost stays under the pointer at that spot. */
  offsetX: number;
  offsetY: number;
  width: number;
  dragging: boolean;
};

type Ghost = { card: Card; x: number; y: number; width: number; over: MoveTarget | null };

type Problem = { reason: string; target: MoveTarget };

type View = { cards: Card[]; moving: string[] };

/**
 * The board's columns and cards. A card is dragged with the pointer (mouse or finger) to
 * another column or another place in its own. A mouse drags at once; a finger first holds the
 * card for a moment, so a swipe that starts on a card still scrolls. It moves at once, faded, and both columns keep
 * their counts until the server answers. A refused move puts the card back, the board is read
 * again, and the reason shows on the card with Retry. A move to another column that lands shows a
 * toast with Undo for about ten seconds (a reorder within a column shows none); Esc dismisses it.
 * Each card's ⋯ menu moves it to another column without a drag. On a phone one column shows at a
 * time, picked from tabs above it.
 */
export function BoardColumns({
  name,
  icon,
  columns,
  cards,
  timeZone,
}: {
  name: string;
  icon: string | null;
  columns: Column[];
  cards: Card[];
  timeZone: string;
}) {
  const base = useMemo<View>(() => ({ cards, moving: [] }), [cards]);
  const [view, showMove] = useOptimistic(base, (current: View, move: { cardId: string; target: MoveTarget }) => ({
    cards: withCardMoved(current.cards, move.cardId, move.target) ?? current.cards,
    moving: [...current.moving, move.cardId],
  }));
  const [problems, setProblems] = useState<Record<string, Problem>>({});
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [phoneColumnId, setPhoneColumnId] = useState(columns[0]?.id ?? "");
  const press = useRef<Press | null>(null);
  const toastId = useRef<string | number | null>(null);

  function dismissToast() {
    if (toastId.current !== null) toast.dismiss(toastId.current);
    toastId.current = null;
  }

  function move(card: Card, target: MoveTarget) {
    if (!withCardMoved(view.cards, card.id, target)) return;
    const columnName = columns.find((column) => column.id === target.columnId)?.name ?? "";
    setProblems((current) => withoutKey(current, card.id));
    dismissToast();
    startTransition(async () => {
      showMove({ cardId: card.id, target });
      const { moveId, reason } = await moveCardAction(card.id, target);
      startTransition(() => {
        if (reason) {
          setProblems((current) => ({ ...current, [card.id]: { reason, target } }));
        } else if (moveId !== null) {
          toastId.current = toast(movedText(card.title, columnName), {
            duration: TOAST_MS,
            action: { label: "Undo", onClick: () => undo(card.id, moveId) },
            onDismiss: () => (toastId.current = null),
            onAutoClose: () => (toastId.current = null),
          });
        }
      });
    });
  }

  function undo(cardId: string, moveId: number) {
    const id = toast.loading("Undoing…");
    toastId.current = id;
    startTransition(async () => {
      const result = await undoMoveAction(cardId, moveId);
      if (result.reason) toast.error(result.reason, { id, duration: TOAST_MS });
      else dismissToast();
    });
  }

  function startPress(event: ReactPointerEvent<HTMLElement>, card: Card) {
    if (event.button !== 0 || !event.isPrimary) return;
    if ((event.target as HTMLElement).closest("button, a, input, textarea, select")) return;
    const box = event.currentTarget.getBoundingClientRect();
    const held: Press = {
      card,
      pointerType: event.pointerType,
      startedAt: event.timeStamp,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      offsetX: event.clientX - box.left,
      offsetY: event.clientY - box.top,
      width: box.width,
      dragging: false,
    };
    endPress();
    press.current = held;
    if (held.pointerType !== "mouse") {
      held.holdTimer = window.setTimeout(() => {
        if (press.current !== held || held.dragging) return;
        held.dragging = true;
        followPointer(held);
      }, HOLD_TO_DRAG_MS);
    }
  }

  /** Forgets the press in progress, if any. */
  function endPress() {
    window.clearTimeout(press.current?.holdTimer);
    press.current = null;
  }

  /** Draws the dragged card under the pointer, and where it would land. */
  function followPointer(held: Press) {
    setGhost({
      card: held.card,
      x: held.x - held.offsetX,
      y: held.y - held.offsetY,
      width: held.width,
      over: dropTargetAt(held.x, held.y, held.card.id),
    });
  }

  const onPointerMove = useEffectEvent((event: PointerEvent) => {
    const held = press.current;
    if (!held) return;
    held.x = event.clientX;
    held.y = event.clientY;
    if (!held.dragging) {
      const travelled = Math.abs(held.x - held.startX) + Math.abs(held.y - held.startY);
      const state = pressState(held.pointerType, travelled, event.timeStamp - held.startedAt);
      if (state === "cancelled") return endPress(); // a swipe: the page scrolls
      if (state === "pressing") return;
      held.dragging = true;
    }
    event.preventDefault();
    followPointer(held);
  });

  // Once a finger is dragging a card, its moves drag the card rather than scroll the page.
  const onTouchMove = useEffectEvent((event: TouchEvent) => {
    if (press.current?.dragging && event.cancelable) event.preventDefault();
  });

  const onPointerUp = useEffectEvent((event: PointerEvent) => {
    const held = press.current;
    endPress();
    if (!held?.dragging) return;
    setGhost(null);
    const target = event.type === "pointerup" ? dropTargetAt(event.clientX, event.clientY, held.card.id) : null;
    if (target) move(held.card, target);
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (press.current?.dragging) {
      endPress();
      setGhost(null);
    } else if (toastId.current !== null) {
      dismissToast();
    }
  });

  useEffect(() => {
    const options = { passive: false } as const;
    window.addEventListener("pointermove", onPointerMove, options);
    window.addEventListener("touchmove", onTouchMove, options);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(press.current?.holdTimer);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const over = ghost?.over ?? null;
  const ghostColumn = ghost && columns.find((column) => column.id === ghost.card.columnId);
  // "New card" adds to the first column whose cards are still to be done.
  const firstOpenColumn = columns.find((column) => column.type === "todo") ?? columns[0];

  return (
    <>
      <header className="flex items-center gap-3 px-4 pt-5 md:px-8 md:pt-7">
        <h1 className="hidden min-w-0 flex-1 items-center gap-3 text-[26px] leading-8 font-bold tracking-[-0.02em] md:flex">
          {icon && <span aria-hidden="true">{icon}</span>}
          <span className="truncate">{name}</span>
        </h1>
        <h1 className="sr-only md:hidden">{name}</h1>
        {firstOpenColumn && (
          <button
            type="button"
            onClick={() => {
              setAddingIn(firstOpenColumn.id);
              setPhoneColumnId(firstOpenColumn.id);
            }}
            className="ml-auto hidden h-9 flex-none items-center gap-[6px] rounded-[10px] bg-accent px-[14px] text-[14px] font-semibold text-white hover:bg-accent-hover md:flex"
          >
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            New card
          </button>
        )}
      </header>

      {/* Phones: one column at a time, picked here. */}
      <div
        role="tablist"
        aria-label="Columns"
        className="no-scrollbar sticky top-14 z-20 flex gap-2 overflow-x-auto border-b border-sidebar-line bg-sidebar px-4 py-3 md:hidden"
      >
        {columns.map((column) => {
          const selected = column.id === phoneColumnId;
          const count = cards.filter((card) => card.columnId === column.id).length;
          return (
            <button
              key={column.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setPhoneColumnId(column.id)}
              className={`flex h-9 flex-none items-center gap-[6px] rounded-full border px-3 text-[14px] font-semibold ${selected ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink"}`}
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ background: COLUMN_TYPES[column.type].accent }}
              />
              {column.name}
              <span className="opacity-70 tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="no-scrollbar flex items-start gap-3 overflow-x-auto px-4 pt-4 pb-6 md:px-8 md:pt-5">
        {columns.map((column) => {
          const { accent, label } = COLUMN_TYPES[column.type];
          const note = columnTypeNote(column);
          // Counts come from the confirmed board, so they hold still while a move is in flight.
          const count = cards.filter((card) => card.columnId === column.id).length;
          const shown = view.cards.filter((card) => card.columnId === column.id);
          const isOver = over?.columnId === column.id;
          const elsewhere = columns
            .filter((other) => other.id !== column.id)
            .map((other) => ({ columnId: other.id, name: other.name, type: other.type }));

          return (
            <section
              key={column.id}
              aria-label={column.name}
              data-column-id={column.id}
              className={`flex min-w-0 flex-col gap-2 md:max-w-[320px] md:min-w-[220px] md:flex-[1_1_220px] ${column.id === phoneColumnId ? "flex-1" : "max-md:hidden"}`}
            >
              <div className="hidden h-8 items-center gap-2 px-[6px] md:flex">
                <span
                  aria-hidden="true"
                  title={note ?? label}
                  className="size-[10px] flex-none rounded-full"
                  style={{ background: accent }}
                />
                {note && <span className="sr-only">{note}</span>}
                <h2 className="truncate text-[14px] leading-5 font-bold">{column.name}</h2>
                <span
                  className="text-[13px] font-semibold text-ink-faint tabular-nums"
                  aria-label={cardCountLabel(count, column.limit)}
                >
                  {column.limit ? `${count} / ${column.limit}` : count}
                </span>
              </div>
              <ColumnCards
                columnId={column.id}
                columnName={column.name}
                open={addingIn === column.id}
                onOpenChange={(open) => setAddingIn(open ? column.id : null)}
                highlighted={isOver}
              >
                {shown.map((card) => {
                  const problem = problems[card.id];
                  return (
                    <div
                      key={card.id}
                      data-card-id={card.id}
                      onPointerDown={(event) => startPress(event, card)}
                      // A held finger lifts the card; it shouldn't also open the long-press menu.
                      onContextMenu={(event) => {
                        if (press.current) event.preventDefault();
                      }}
                      className={`relative cursor-grab select-none [-webkit-touch-callout:none] ${ghost?.card.id === card.id ? "opacity-40" : ""}`}
                    >
                      {isOver && over?.beforeCardId === card.id && <DropLine className="-top-[5px]" />}
                      <CardTile
                        title={card.title}
                        face={cardFace(card, column, timeZone)}
                        moving={view.moving.includes(card.id)}
                        problem={
                          problem && { reason: problem.reason, onRetry: () => move(card, problem.target) }
                        }
                        moveTo={{ choices: elsewhere, onMove: (columnId) => move(card, { columnId }) }}
                      />
                    </div>
                  );
                })}
                {isOver && !over?.beforeCardId && (
                  <div className="relative -mt-2 h-0">
                    <DropLine className="top-[3px]" />
                  </div>
                )}
              </ColumnCards>
            </section>
          );
        })}
      </div>

      {ghost && ghostColumn && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-50 motion-safe:rotate-2"
          style={{ width: ghost.width, translate: `${ghost.x}px ${ghost.y}px` }}
        >
          <div className="rounded-xl shadow-[0_10px_24px_rgba(16,24,40,0.18)] ring-1 ring-accent">
            <CardTile title={ghost.card.title} face={cardFace(ghost.card, ghostColumn, timeZone)} />
          </div>
        </div>
      )}
    </>
  );
}

/** Where a card dragged to (x, y) would land: the column under the pointer, above which card. */
function dropTargetAt(x: number, y: number, draggedId: string): MoveTarget | null {
  const column = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-column-id]");
  if (!column?.dataset.columnId) return null;
  const slots = Array.from(column.querySelectorAll<HTMLElement>("[data-card-id]"))
    .filter((el) => el.dataset.cardId !== draggedId)
    .map((el) => {
      const box = el.getBoundingClientRect();
      return { id: el.dataset.cardId!, top: box.top, height: box.height };
    });
  return { columnId: column.dataset.columnId, beforeCardId: cardAbove(slots, y) };
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const rest = { ...record };
  delete rest[key];
  return rest;
}

function DropLine({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-1 h-[2px] rounded-full bg-accent ${className}`}
    />
  );
}

function cardCountLabel(count: number, limit: number | null): string {
  const cards = `${count} ${count === 1 ? "card" : "cards"}`;
  return limit ? `${cards}, limit ${limit}` : cards;
}
