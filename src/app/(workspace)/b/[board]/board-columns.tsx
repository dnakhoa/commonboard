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
import { CardTile } from "./card-tile";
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

type Toast =
  | { kind: "moved"; text: string; cardId: string; moveId: number }
  | { kind: "undoing"; text: string }
  | { kind: "refused"; text: string };

type View = { cards: Card[]; moving: string[] };

/**
 * The board's columns and cards. A card is dragged with the pointer (mouse or finger) to
 * another column or another place in its own. A mouse drags at once; a finger first holds the
 * card for a moment, so a swipe that starts on a card still scrolls. It moves at once, faded, and both columns keep
 * their counts until the server answers. A refused move puts the card back, the board is read
 * again, and the reason shows on the card with Retry. A move to another column that lands shows a
 * toast with Undo for about ten seconds (a reorder within a column shows none); Esc dismisses it.
 */
export function BoardColumns({
  columns,
  cards,
  timeZone,
}: {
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
  const [toast, setToast] = useState<Toast | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const press = useRef<Press | null>(null);

  function move(card: Card, target: MoveTarget) {
    if (!withCardMoved(view.cards, card.id, target)) return;
    const columnName = columns.find((column) => column.id === target.columnId)?.name ?? "";
    setProblems((current) => withoutKey(current, card.id));
    setToast(null);
    startTransition(async () => {
      showMove({ cardId: card.id, target });
      const { moveId, reason } = await moveCardAction(card.id, target);
      startTransition(() => {
        if (reason) {
          setProblems((current) => ({ ...current, [card.id]: { reason, target } }));
        } else if (moveId !== null) {
          setToast({
            kind: "moved",
            text: movedText(card.title, columnName),
            cardId: card.id,
            moveId,
          });
        }
      });
    });
  }

  function undo() {
    if (toast?.kind !== "moved") return;
    const { cardId, moveId } = toast;
    setToast({ kind: "undoing", text: "Undoing…" });
    startTransition(async () => {
      const result = await undoMoveAction(cardId, moveId);
      startTransition(() => setToast(result.reason ? { kind: "refused", text: result.reason } : null));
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
    } else if (toast) {
      setToast(null);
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

  useEffect(() => {
    if (!toast || toast.kind === "undoing") return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const over = ghost?.over ?? null;
  const ghostColumn = ghost && columns.find((column) => column.id === ghost.card.columnId);

  return (
    <>
      <div className="flex items-stretch gap-[14px] overflow-x-auto pb-3">
        {columns.map((column) => {
          const { accent } = COLUMN_TYPES[column.type];
          const note = columnTypeNote(column);
          // Counts come from the confirmed board, so they hold still while a move is in flight.
          const count = cards.filter((card) => card.columnId === column.id).length;
          const shown = view.cards.filter((card) => card.columnId === column.id);
          const isOver = over?.columnId === column.id;

          return (
            <section
              key={column.id}
              aria-label={column.name}
              data-column-id={column.id}
              className={`flex min-w-[220px] flex-[1_1_250px] flex-col rounded-xl border border-t-[3px] border-line bg-column ${isOver ? "outline-2 outline-accent" : ""}`}
              style={{ borderTopColor: accent }}
            >
              <div className="flex flex-col gap-1 border-b border-line py-3 pr-[10px] pl-[14px]">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 flex-none rounded-full"
                    style={{ background: accent }}
                  />
                  <h2 className="text-[13px] leading-5 font-bold">{column.name}</h2>
                  <span
                    className="inline-flex h-5 items-center rounded-[10px] bg-white px-2 text-[12px] font-bold text-ink-soft tabular-nums"
                    aria-label={cardCountLabel(count, column.limit)}
                  >
                    {column.limit ? `${count} / ${column.limit}` : count}
                  </span>
                </div>
                {note && <span className="text-[12px] leading-4 text-ink-muted">{note}</span>}
              </div>
              <ColumnCards columnId={column.id} columnName={column.name} empty={shown.length === 0}>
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
          <div className="rounded-[10px] shadow-[0_10px_24px_rgba(4,16,45,0.18)] ring-1 ring-accent">
            <CardTile title={ghost.card.title} face={cardFace(ghost.card, ghostColumn, timeZone)} />
          </div>
        </div>
      )}

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
        {toast && (
          <div className="pointer-events-auto flex max-w-[600px] min-w-0 items-center gap-3 rounded-xl bg-sidebar py-[6px] pr-[6px] pl-4 text-[13px] font-semibold text-white shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
            {toast.kind === "moved" && (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#8B95F5"
                strokeWidth="2.6"
                aria-hidden="true"
                className="flex-none"
              >
                <path d="M4 12l5 5L20 6" />
              </svg>
            )}
            <span className="min-w-0 truncate">{toast.text}</span>
            {toast.kind === "moved" && (
              <button
                type="button"
                onClick={undo}
                className="h-[34px] flex-none rounded-lg bg-white/12 px-3 text-[13px] font-extrabold text-white hover:bg-white/20"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss"
              className="flex size-[34px] flex-none items-center justify-center rounded-lg text-sidebar-text hover:bg-white/10"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        )}
      </div>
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
