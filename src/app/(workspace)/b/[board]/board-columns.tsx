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
import { Plus, Settings2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CardTile, type RepeatLine } from "@/components/card-tile";
import { useFocus } from "@/components/focus/focus-timer";
import { COLUMN_TYPES, columnTypeNote } from "@/lib/boards/column-types";
import { isDay, todayIn } from "@/lib/calendar/calendar";
import { NEW_CARD_EVENT } from "@/lib/new-card-event";
import { cardFace } from "@/lib/cards/card-face";
import { backText, REPEAT_LABELS, repeatDots } from "@/lib/cards/repeats";
import {
  cardAbove,
  HOLD_TO_DRAG_MS,
  type MoveTarget,
  movedText,
  pressState,
  withCardMoved,
} from "@/lib/cards/card-moves";
import type { Board, Column } from "@/server/boards";
import type { Card } from "@/server/cards";
import { pickForMyDayAction, unpickFromMyDayAction } from "../../card-actions";
import { moveCardAction, undoMoveAction } from "./actions";
import { CardPanel } from "./card-panel";
import { ColumnCards } from "./column-cards";
import { EditBoard } from "./edit-board";
import { Timeline } from "./timeline";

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

type Ghost = {
  card: Card;
  x: number;
  y: number;
  width: number;
  over: MoveTarget | null;
};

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
  board,
  today,
  myDay,
}: {
  board: Board;
  today: string;
  myDay: string[];
}) {
  const { name, icon, columns, cards, timeZone } = board;
  const query = useSearchParams();
  const openCardId = query.get("card");
  const mode = query.get("view") === "timeline" ? "timeline" : "board";
  const fromParam = query.get("from");
  const timelineFrom = fromParam && isDay(fromParam) ? fromParam : null;
  const focus = useFocus();
  const [editOpen, setEditOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [burstId, setBurstId] = useState<string | null>(null);
  const [picks, showPick] = useOptimistic(
    myDay,
    (current: string[], change: { cardId: string; on: boolean }) =>
      change.on
        ? [...current, change.cardId]
        : current.filter((id) => id !== change.cardId),
  );
  const base = useMemo<View>(() => ({ cards, moving: [] }), [cards]);
  const [view, showMove] = useOptimistic(
    base,
    (current: View, move: { cardId: string; target: MoveTarget }) => ({
      cards:
        withCardMoved(current.cards, move.cardId, move.target) ?? current.cards,
      moving: [...current.moving, move.cardId],
    }),
  );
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

  /** Changes the board's link without reading the board again: the open card, the view. */
  function setQuery(changes: Record<string, string | null>) {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const search = next.toString();
    window.history.pushState(
      null,
      "",
      search ? `?${search}` : window.location.pathname,
    );
  }

  function toggleMyDay(card: Card) {
    const on = !picks.includes(card.id);
    startTransition(async () => {
      showPick({ cardId: card.id, on });
      const { reason } = await (on
        ? pickForMyDayAction(card.id)
        : unpickFromMyDayAction(card.id));
      if (reason) toast.error(reason);
      else
        toast(
          on
            ? `Added to My Day: ${card.title}`
            : `Taken off My Day: ${card.title}`,
        );
    });
  }

  function startFocus(card: Card) {
    focus.start({ id: card.id, title: card.title });
  }

  /** A repeating card's round check: done goes to the first done column, and back again. */
  function check(card: Card) {
    const column = columns.find((each) => each.id === card.columnId);
    const target =
      column?.type === "done"
        ? (columns.find((each) => each.type === "todo") ?? columns[0])
        : columns.find((each) => each.type === "done");
    if (target) move(card, { columnId: target.id });
  }

  function repeatLine(
    card: Card,
    columnType: Column["type"],
  ): RepeatLine | null {
    if (!card.repeats) return null;
    const done = columnType === "done";
    const created = todayIn(new Date(card.createdAt), timeZone);
    return {
      label:
        done && card.comesBackOn
          ? backText(card.comesBackOn, today)
          : REPEAT_LABELS[card.repeats],
      dots: repeatDots(card.repeats, card.doneDays, today, created, done),
    };
  }

  function move(card: Card, target: MoveTarget) {
    if (!withCardMoved(view.cards, card.id, target)) return;
    const targetColumn = columns.find(
      (column) => column.id === target.columnId,
    );
    const columnName = targetColumn?.name ?? "";
    if (targetColumn?.type === "done" && card.columnId !== targetColumn.id) {
      setBurstId(card.id);
      window.setTimeout(
        () => setBurstId((current) => (current === card.id ? null : current)),
        900,
      );
    }
    setProblems((current) => withoutKey(current, card.id));
    dismissToast();
    startTransition(async () => {
      showMove({ cardId: card.id, target });
      const { moveId, reason } = await moveCardAction(card.id, target);
      startTransition(() => {
        if (reason) {
          setProblems((current) => ({
            ...current,
            [card.id]: { reason, target },
          }));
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
    if (
      (event.target as HTMLElement).closest(
        "button, a, input, textarea, select",
      )
    )
      return;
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
      const travelled =
        Math.abs(held.x - held.startX) + Math.abs(held.y - held.startY);
      const state = pressState(
        held.pointerType,
        travelled,
        event.timeStamp - held.startedAt,
      );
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
    const target =
      event.type === "pointerup"
        ? dropTargetAt(event.clientX, event.clientY, held.card.id)
        : null;
    if (target) move(held.card, target);
  });

  function pick(cardId: string | null) {
    setSelectedId(cardId);
    if (cardId)
      document
        .querySelector(`[data-card-id="${cardId}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  /** Keys on a picked card: arrows pick, Enter opens, 1–9 move, D due, T My Day, F focus. */
  const onCardKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    )
      return;
    if (
      isTyping(event.target) ||
      openCardId ||
      editOpen ||
      mode !== "board" ||
      ghost
    )
      return;
    const shownColumns = columns.filter(
      (column) => !isPhone() || column.id === phoneColumnId,
    );
    const grid = shownColumns.map((column) =>
      view.cards.filter((card) => card.columnId === column.id),
    );
    const at = locate(grid, selectedId);
    const picked = at && grid[at.col][at.row];
    const key = event.key;

    if (key.startsWith("Arrow")) {
      event.preventDefault();
      if (!at) return pick(grid.flat()[0]?.id ?? null);
      if (key === "ArrowUp")
        return pick(grid[at.col][Math.max(0, at.row - 1)].id);
      if (key === "ArrowDown")
        return pick(
          grid[at.col][Math.min(grid[at.col].length - 1, at.row + 1)].id,
        );
      const step = key === "ArrowLeft" ? -1 : 1;
      for (
        let col = at.col + step;
        col >= 0 && col < grid.length;
        col += step
      ) {
        if (grid[col].length)
          return pick(grid[col][Math.min(at.row, grid[col].length - 1)].id);
      }
      return;
    }
    if (!picked) return;
    if (key === "Enter") {
      event.preventDefault();
      setQuery({ card: picked.id });
    } else if (/^[1-9]$/.test(key) && columns[Number(key) - 1]) {
      move(picked, { columnId: columns[Number(key) - 1].id });
    } else if (key === "d") {
      setQuery({ card: picked.id });
      window.setTimeout(() => {
        const field = document.getElementById(
          "card-due",
        ) as HTMLInputElement | null;
        field?.focus();
        try {
          field?.showPicker();
        } catch {
          // Some browsers only open the picker from a click; the field has focus either way.
        }
      }, 250);
    } else if (key === "t") {
      toggleMyDay(picked);
    } else if (key === "f") {
      startFocus(picked);
    } else if (key === "Escape") {
      setSelectedId(null);
    }
  });


  const onNewCard = useEffectEvent(() => {
    if (mode !== "board" || !firstOpenColumn) return;
    setAddingIn(firstOpenColumn.id);
    setPhoneColumnId(firstOpenColumn.id);
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    onCardKey(event);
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
    const newCard = () => onNewCard();
    window.addEventListener(NEW_CARD_EVENT, newCard);
    return () => {
      window.removeEventListener(NEW_CARD_EVENT, newCard);
      window.clearTimeout(press.current?.holdTimer);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const over = ghost?.over ?? null;
  const openCard =
    (openCardId && view.cards.find((card) => card.id === openCardId)) || null;
  const focusingId =
    focus.timer && !focus.timer.finished && focus.timer.kind === "focus"
      ? focus.timer.card?.id
      : null;
  const ghostColumn =
    ghost && columns.find((column) => column.id === ghost.card.columnId);
  // "New card" adds to the first column whose cards are still to be done.
  const firstOpenColumn =
    columns.find((column) => column.type === "todo") ?? columns[0];

  return (
    <>
      <header className="flex items-center gap-3 px-4 pt-5 md:px-8 md:pt-7">
        <h1 className="hidden min-w-0 flex-1 items-center gap-3 text-[26px] leading-8 font-bold tracking-[-0.02em] md:flex">
          {icon && <span aria-hidden="true">{icon}</span>}
          <span className="truncate">{name}</span>
        </h1>
        <h1 className="sr-only md:hidden">{name}</h1>
        <div
          role="group"
          aria-label="View"
          className="flex h-11 flex-none rounded-[10px] bg-column p-[3px] md:h-9"
        >
          {(["board", "timeline"] as const).map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={mode === each}
              onClick={() =>
                setQuery({ view: each === "board" ? null : each, from: null })
              }
              className={`rounded-lg px-3 text-[13px] font-semibold ${mode === each ? "bg-surface text-ink shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "text-ink-muted hover:text-ink"}`}
            >
              {each === "board" ? "Board" : "Timeline"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setEditOpen(true)}
          className="ml-auto flex h-11 flex-none items-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold text-ink hover:bg-soft md:ml-0 md:h-9"
        >
          <Settings2 size={16} aria-hidden="true" />
          Edit board
        </button>
        {firstOpenColumn && mode === "board" && (
          <button
            type="button"
            onClick={() => {
              setAddingIn(firstOpenColumn.id);
              setPhoneColumnId(firstOpenColumn.id);
            }}
            className="hidden h-9 flex-none items-center gap-[6px] rounded-[10px] bg-accent px-[14px] text-[14px] font-semibold text-on-accent hover:bg-accent-hover md:flex"
          >
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            New card
          </button>
        )}
      </header>

      {mode === "timeline" ? (
        <Timeline
          columns={columns}
          cards={cards}
          today={today}
          from={timelineFrom}
          onFrom={(day) => setQuery({ from: day })}
          onOpen={(cardId) => setQuery({ card: cardId })}
        />
      ) : (
        <>
          {/* Phones: one column at a time, picked here. */}
          <div
            role="tablist"
            aria-label="Columns"
            className="no-scrollbar sticky top-14 z-20 flex gap-2 overflow-x-auto border-b border-sidebar-line bg-sidebar px-4 py-3 md:hidden"
          >
            {columns.map((column) => {
              const selected = column.id === phoneColumnId;
              const count = cards.filter(
                (card) => card.columnId === column.id,
              ).length;
              return (
                <button
                  key={column.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setPhoneColumnId(column.id)}
                  className={`flex h-9 flex-none items-center gap-[6px] rounded-full border px-3 text-[14px] font-semibold ${selected ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink"}`}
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
              const count = cards.filter(
                (card) => card.columnId === column.id,
              ).length;
              const shown = view.cards.filter(
                (card) => card.columnId === column.id,
              );
              const isOver = over?.columnId === column.id;
              const elsewhere = columns
                .filter((other) => other.id !== column.id)
                .map((other) => ({
                  columnId: other.id,
                  name: other.name,
                  type: other.type,
                }));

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
                    <h2 className="truncate text-[14px] leading-5 font-bold">
                      {column.name}
                    </h2>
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
                    onOpenChange={(open) =>
                      setAddingIn(open ? column.id : null)
                    }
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
                          {isOver && over?.beforeCardId === card.id && (
                            <DropLine className="-top-[5px]" />
                          )}
                          <CardTile
                            title={card.title}
                            face={cardFace(card, column, timeZone)}
                            moving={view.moving.includes(card.id)}
                            selected={selectedId === card.id}
                            focusing={focusingId === card.id}
                            burst={burstId === card.id}
                            checklist={card.checklist}
                            repeat={repeatLine(card, column.type)}
                            onCheck={
                              card.repeats ? () => check(card) : undefined
                            }
                            onOpen={() => {
                              setSelectedId(card.id);
                              setQuery({ card: card.id });
                            }}
                            problem={
                              problem && {
                                reason: problem.reason,
                                onRetry: () => move(card, problem.target),
                              }
                            }
                            moveTo={{
                              choices: elsewhere,
                              onMove: (columnId) => move(card, { columnId }),
                            }}
                            myDay={{
                              picked: picks.includes(card.id),
                              onToggle: () => toggleMyDay(card),
                            }}
                            onFocus={() => startFocus(card)}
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
        </>
      )}

      {ghost && ghostColumn && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-50 motion-safe:rotate-2"
          style={{ width: ghost.width, translate: `${ghost.x}px ${ghost.y}px` }}
        >
          <div className="rounded-xl shadow-[0_10px_24px_rgba(16,24,40,0.18)] ring-1 ring-accent">
            <CardTile
              title={ghost.card.title}
              face={cardFace(ghost.card, ghostColumn, timeZone)}
              checklist={ghost.card.checklist}
              repeat={repeatLine(ghost.card, ghostColumn.type)}
            />
          </div>
        </div>
      )}

      <CardPanel
        card={openCard}
        columns={columns}
        board={{ name, icon }}
        timeZone={timeZone}
        myDay={{
          picked: Boolean(openCard && picks.includes(openCard.id)),
          onToggle: () => openCard && toggleMyDay(openCard),
        }}
        onMove={(columnId) => openCard && move(openCard, { columnId })}
        onFocus={() => openCard && startFocus(openCard)}
        onClose={() => setQuery({ card: null })}
      />
      <EditBoard
        open={editOpen}
        onOpenChange={setEditOpen}
        board={{ id: board.id, name, icon, colour: board.colour }}
        columns={columns}
        cardCounts={Object.fromEntries(
          columns.map((column) => [
            column.id,
            cards.filter((card) => card.columnId === column.id).length,
          ]),
        )}
      />
    </>
  );
}


function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

function isPhone(): boolean {
  return window.matchMedia("(max-width: 767px)").matches;
}

/** Where the card `cardId` is in a grid of columns of cards. */
function locate(
  grid: Card[][],
  cardId: string | null,
): { col: number; row: number } | null {
  if (!cardId) return null;
  for (let col = 0; col < grid.length; col++) {
    const row = grid[col].findIndex((card) => card.id === cardId);
    if (row >= 0) return { col, row };
  }
  return null;
}

/** Where a card dragged to (x, y) would land: the column under the pointer, above which card. */
function dropTargetAt(
  x: number,
  y: number,
  draggedId: string,
): MoveTarget | null {
  const column = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-column-id]");
  if (!column?.dataset.columnId) return null;
  const slots = Array.from(
    column.querySelectorAll<HTMLElement>("[data-card-id]"),
  )
    .filter((el) => el.dataset.cardId !== draggedId)
    .map((el) => {
      const box = el.getBoundingClientRect();
      return { id: el.dataset.cardId!, top: box.top, height: box.height };
    });
  return {
    columnId: column.dataset.columnId,
    beforeCardId: cardAbove(slots, y),
  };
}

function withoutKey<T>(
  record: Record<string, T>,
  key: string,
): Record<string, T> {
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
