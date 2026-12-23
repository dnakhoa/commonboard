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
import { Menu } from "@base-ui/react/menu";
import { Check, CalendarRange, LayoutGrid, ListFilter, Plus, Settings2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CardTile, type RepeatLine } from "@/components/card-tile";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { MENU_ITEM, MENU_LABEL, MENU_POPUP } from "@/components/ui/styles";
import { useFocus } from "@/components/focus/focus-timer";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { COLUMN_TYPES, columnTypeNote } from "@/lib/boards/column-types";
import { chosenLabels, labelParam, showsUnder } from "@/lib/boards/labels";
import { isDay, todayIn } from "@/lib/calendar/calendar";
import { NEW_CARD_EVENT } from "@/lib/new-card-event";
import { cardFace } from "@/lib/cards/card-face";
import { backText, repeatDots, repeatText } from "@/lib/cards/repeats";
import {
  cardAbove,
  HOLD_TO_DRAG_MS,
  type MoveTarget,
  movedText,
  pressState,
  withCardMoved,
} from "@/lib/cards/card-moves";
import { onBoard } from "@/lib/people/on-board";
import type { Board, Column, Label } from "@/server/boards";
import type { Card } from "@/server/cards";
import {
  archiveCardAction,
  pickForMyDayAction,
  restoreCardAction,
  unpickFromMyDayAction,
} from "../../card-actions";
import { moveCardAction, undoMoveAction } from "./actions";
import { CardPanel } from "./card-panel";
import { ColumnCards } from "./column-cards";
import { EditBoard } from "./edit-board";
import { type BoardSharing, ShareButton, WelcomeStrip } from "./share-board";
import { Timeline } from "./timeline";

// With labels the header has a filter too. A phone under 412 px then has no room for the view
// buttons' icons beside their words.
const NARROW_VIEW_BUTTON = "max-[411px]:px-2 max-[411px]:[&>svg]:hidden";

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
  sharing,
  letters,
}: {
  board: Board;
  today: string;
  myDay: string[];
  sharing: BoardSharing;
  /** The cards with a letter waiting for the person. */
  letters: string[];
}) {
  const { name, icon, colour, columns, cards, timeZone, labels } = board;
  // The owner changes the board itself; an editor its cards; a viewer only reads.
  const canEdit = sharing.myRole !== "viewer";
  const canManage = sharing.myRole === "owner";
  const query = useSearchParams();
  const people = useMemo(() => sharing.people.map(onBoard), [sharing.people]);
  const openCardId = query.get("card");
  const chosen = chosenLabels(query.get("label"), labels);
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
  // Cards archived here, hidden until the board is read again without them.
  const [archived, hideArchived] = useOptimistic(
    [] as string[],
    (current: string[], cardId: string) => [...current, cardId],
  );
  const [problems, setProblems] = useState<Record<string, Problem>>({});
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [pickedColumnId, setPhoneColumnId] = useState<string | null>(null);
  // The column a phone shows: the one picked, or the first once that one is removed.
  const phoneColumnId = (columns.find((column) => column.id === pickedColumnId) ?? columns[0])?.id;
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
      const { reason } = await answered(
        on ? pickForMyDayAction(card.id) : unpickFromMyDayAction(card.id),
      );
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
          : repeatText(card.repeats, card.repeatDays),
      // An "after" card has no days it is due on, so no dots.
      dots:
        card.repeats === "after"
          ? null
          : repeatDots(card.repeats, card.doneDays, today, created, done),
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
        1200,
      );
    }
    setProblems((current) => withoutKey(current, card.id));
    dismissToast();
    startTransition(async () => {
      showMove({ cardId: card.id, target });
      const { moveId, reason } = await answered(
        moveCardAction(card.id, target),
        { moveId: null },
      );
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

  /** Takes a card off the board at once, with Undo in the toast. */
  function archive(card: Card) {
    dismissToast();
    if (openCardId === card.id) setQuery({ card: null });
    startTransition(async () => {
      hideArchived(card.id);
      const { reason } = await answered(archiveCardAction(card.id));
      if (reason) {
        toast.error(reason);
        return;
      }
      toastId.current = toast(`Archived “${card.title}”`, {
        duration: TOAST_MS,
        action: { label: "Undo", onClick: () => restore(card.id) },
        onDismiss: () => (toastId.current = null),
        onAutoClose: () => (toastId.current = null),
      });
    });
  }

  function restore(cardId: string) {
    const id = toast.loading("Undoing…");
    toastId.current = id;
    startTransition(async () => {
      const result = await answered(restoreCardAction(cardId));
      if (result.reason) toast.error(result.reason, { id, duration: TOAST_MS });
      else dismissToast();
    });
  }

  function undo(cardId: string, moveId: number) {
    const id = toast.loading("Undoing…");
    toastId.current = id;
    startTransition(async () => {
      const result = await answered(undoMoveAction(cardId, moveId));
      if (result.reason) toast.error(result.reason, { id, duration: TOAST_MS });
      else dismissToast();
    });
  }

  function startPress(event: ReactPointerEvent<HTMLElement>, card: Card) {
    if (event.button !== 0 || !event.isPrimary) return;
    // A press on one of the card's controls (its check, its menu) is theirs. The button that
    // opens the card is not one of them: it covers the whole tile, so a press on it is a press
    // on the card, and only a click that follows no drag opens it.
    const control = (event.target as HTMLElement).closest(
      "button, a, input, textarea, select",
    );
    if (control && !control.matches("[data-card-open]")) return;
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
    swallowClick();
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

  // What the board shows: the cards not just archived, and under a label filter only those
  // wearing a chosen label.
  const showing = view.cards.filter(
    (card) => !archived.includes(card.id) && showsUnder(card.labelIds, chosen),
  );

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
      isInPopup(event.target) ||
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
      showing.filter((card) => card.columnId === column.id),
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
      if (isOtherControl(event.target)) return;
      event.preventDefault();
      setQuery({ card: picked.id });
    } else if (!canEdit) {
      if (key === "Escape") setSelectedId(null);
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
    if (!canEdit || mode !== "board" || !firstOpenColumn) return;
    setAddingIn(firstOpenColumn.id);
    setPhoneColumnId(firstOpenColumn.id);
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    onCardKey(event);
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (press.current?.dragging) {
      endPress();
      setGhost(null);
      // The pointer is still down: when it lets go, that isn't a click on a card either.
      window.addEventListener("pointerup", swallowClick, { once: true });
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
  const labelsOf = (card: Card) =>
    labels.filter((label) => card.labelIds.includes(label.id));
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
    // While a card or Edit board is open its panel floats over the window's right edge, so on a
    // wide screen the board makes room for it: the columns shrink beside the panel, never running
    // under it. Narrower screens show the panel as a sheet from the bottom instead.
    <div
      className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out motion-reduce:transition-none ${openCard || editOpen ? "lg:pr-[468px]" : ""}`}
    >
      <WelcomeStrip sharing={sharing} />
      <header className="flex items-center gap-2 px-4 pt-4 md:gap-[14px] md:px-8 md:pt-7">
        <span
          aria-hidden="true"
          className={`hidden size-14 flex-none items-center justify-center rounded-2xl text-[30px] leading-none md:flex ${BOARD_COLOUR_CLASSES[colour].fill}`}
        >
          {icon ?? <span className={`size-5 rounded-[6px] ${BOARD_COLOUR_CLASSES[colour].mark}`} />}
        </span>
        <h1 className="hidden min-w-0 flex-1 truncate font-display text-[28px] leading-[34px] font-semibold tracking-[-0.02em] md:block">
          {name}
        </h1>
        <h1 className="sr-only md:hidden">{name}</h1>
        <div
          role="group"
          aria-label="View"
          className="flex flex-none gap-[2px] rounded-[13px] bg-surface/70 p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)]"
        >
          {(["board", "timeline"] as const).map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={mode === each}
              onClick={() =>
                setQuery({ view: each === "board" ? null : each, from: null })
              }
              className={`flex h-11 items-center gap-[6px] rounded-[10px] px-3 text-[13px] font-semibold md:pointer-fine:h-[34px] ${labels.length > 0 ? NARROW_VIEW_BUTTON : ""} ${mode === each ? "bg-surface text-ink shadow-segment-on" : "text-ink-muted hover:text-ink"}`}
            >
              {each === "board" ? (
                <LayoutGrid size={15} strokeWidth={2} aria-hidden="true" />
              ) : (
                <CalendarRange size={15} strokeWidth={2} aria-hidden="true" />
              )}
              {each === "board" ? "Board" : "Timeline"}
            </button>
          ))}
        </div>
        {labels.length > 0 && (
          <LabelFilter
            labels={labels}
            cards={cards}
            chosen={chosen}
            onChange={(next) => setQuery({ label: labelParam(next) })}
          />
        )}
        <span className={`flex ${labels.length > 0 ? "" : "ml-auto md:ml-0"}`}>
          <ShareButton sharing={sharing} boardName={name} />
        </span>
        {canManage && (
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex h-11 flex-none items-center gap-2 rounded-[13px] bg-surface/70 px-3 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-surface md:pointer-fine:h-10"
          >
            <Settings2 size={16} aria-hidden="true" />
            <span className="max-md:sr-only">Edit board</span>
          </button>
        )}
        {canEdit && firstOpenColumn && mode === "board" && (
          <button
            type="button"
            onClick={() => {
              setAddingIn(firstOpenColumn.id);
              setPhoneColumnId(firstOpenColumn.id);
            }}
            className="hidden h-11 flex-none items-center gap-[6px] rounded-[13px] bg-accent px-[14px] text-[14px] font-semibold text-on-accent hover:bg-accent-hover md:flex md:pointer-fine:h-10"
          >
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            New card
          </button>
        )}
      </header>

      {mode === "timeline" ? (
        <Timeline
          columns={columns}
          cards={cards.filter((card) => showsUnder(card.labelIds, chosen))}
          today={today}
          from={timelineFrom}
          onFrom={(day) => setQuery({ from: day })}
          onOpen={(cardId) => setQuery({ card: cardId })}
        />
      ) : (
        <>
          {/* Phones: one column at a time, picked here. */}
          <div className="sticky top-14 z-20 px-4 pt-3 md:hidden">
            <div
              role="tablist"
              aria-label="Columns"
              className="no-scrollbar flex gap-[2px] overflow-x-auto rounded-[13px] bg-surface/85 p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)] backdrop-blur-md"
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
                    className={`flex h-11 flex-[1_0_auto] items-center justify-center gap-1 rounded-[10px] px-3 text-[13px] font-semibold whitespace-nowrap ${selected ? "bg-surface text-ink shadow-segment-on" : "text-ink-muted"}`}
                  >
                    {column.name}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Positioned, so it also clips the headings' screen-reader notes, which are. */}
          <div className="no-scrollbar relative flex items-start gap-4 overflow-x-auto px-4 pt-3 pb-6 md:px-8 md:pt-6">
            {columns.map((column) => {
              const { accent, label } = COLUMN_TYPES[column.type];
              const note = columnTypeNote(column);
              // Counts come from the confirmed board, so they hold still while a move is in flight.
              const count = cards.filter(
                (card) => card.columnId === column.id,
              ).length;
              const shown = showing.filter(
                (card) => card.columnId === column.id,
              );
              const overLimit = column.limit !== null && count > column.limit;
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
                  className={`flex min-w-0 flex-col md:max-w-[340px] md:min-w-[220px] md:flex-[1_1_240px] md:rounded-lane md:p-3 md:shadow-[inset_0_0_0_1px_var(--color-lane-line)] ${column.type === "set_aside" ? "md:bg-lane-set-aside" : "md:bg-lane"} ${isOver ? "rounded-lane ring-2 ring-accent max-md:ring-offset-4 max-md:ring-offset-transparent" : ""} ${column.id === phoneColumnId ? "flex-1" : "max-md:hidden"}`}
                >
                  <div className="hidden items-center gap-2 px-[6px] pt-1 pb-3 md:flex">
                    {column.type === "set_aside" ? (
                      <PixelIcon name="box" scale={1} />
                    ) : (
                      <span
                        aria-hidden="true"
                        title={note ?? label}
                        className="size-[10px] flex-none rounded-[4px]"
                        style={{ background: accent }}
                      />
                    )}
                    {note && <span className="sr-only">{note}</span>}
                    <h2 className="truncate font-sans text-[15px] leading-5 font-semibold">
                      {column.name}
                    </h2>
                    <span
                      className={`text-[12px] font-semibold tabular-nums ${overLimit ? "-my-px rounded-full bg-sun-soft px-[7px] py-px text-sun-ink" : "text-ink-faint"}`}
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
                    readOnly={!canEdit}
                  >
                    {shown.map((card) => {
                      const problem = problems[card.id];
                      return (
                        <div
                          key={card.id}
                          data-card-id={card.id}
                          onPointerDown={canEdit ? (event) => startPress(event, card) : undefined}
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
                            variant="board"
                            title={card.title}
                            face={cardFace(card, column, timeZone)}
                            moving={view.moving.includes(card.id)}
                            selected={selectedId === card.id}
                            focusing={focusingId === card.id}
                            burst={burstId === card.id}
                            checklist={card.checklist}
                            labels={labelsOf(card)}
                            repeat={repeatLine(card, column.type)}
                            who={people.find((person) => person.id === card.assigneeId)}
                            letter={letters.includes(card.id)}
                            onCheck={
                              canEdit && card.repeats ? () => check(card) : undefined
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
                            moveTo={
                              canEdit
                                ? { choices: elsewhere, onMove: (columnId) => move(card, { columnId }) }
                                : undefined
                            }
                            myDay={
                              canEdit
                                ? { picked: picks.includes(card.id), onToggle: () => toggleMyDay(card) }
                                : undefined
                            }
                            onFocus={canEdit ? () => startFocus(card) : undefined}
                            onArchive={canEdit ? () => archive(card) : undefined}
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
          <div className="rounded-tile shadow-[0_10px_24px_rgba(16,24,40,0.18)] ring-1 ring-accent">
            <CardTile
              variant="board"
              title={ghost.card.title}
              face={cardFace(ghost.card, ghostColumn, timeZone)}
              checklist={ghost.card.checklist}
              labels={labelsOf(ghost.card)}
              repeat={repeatLine(ghost.card, ghostColumn.type)}
              who={people.find((person) => person.id === ghost.card.assigneeId)}
            />
          </div>
        </div>
      )}

      <CardPanel
        card={openCard}
        columns={columns}
        board={{ name, icon, colour }}
        timeZone={timeZone}
        myDay={{
          picked: Boolean(openCard && picks.includes(openCard.id)),
          onToggle: () => openCard && toggleMyDay(openCard),
        }}
        onMove={(columnId) => openCard && move(openCard, { columnId })}
        onFocus={() => openCard && startFocus(openCard)}
        onArchive={() => openCard && archive(openCard)}
        labels={labels}
        people={people}
        hasLetter={Boolean(openCard && letters.includes(openCard.id))}
        canManage={canManage}
        onClose={() => setQuery({ card: null })}
        readOnly={!canEdit}
      />
      <EditBoard
        open={canManage && editOpen}
        onOpenChange={setEditOpen}
        board={{ id: board.id, name, icon, colour }}
        columns={columns}
        labels={labels}
        cardCounts={Object.fromEntries(
          columns.map((column) => [
            column.id,
            cards.filter((card) => card.columnId === column.id).length,
          ]),
        )}
        labelCounts={Object.fromEntries(
          labels.map((label) => [
            label.id,
            cards.filter((card) => card.labelIds.includes(label.id)).length,
          ]),
        )}
        timeZone={timeZone}
      />
    </div>
  );
}


function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

/** Whether a key was pressed in something open over the board: a menu, or a box such as Share. */
function isInPopup(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[role="menu"], [role="dialog"]') !== null;
}

/** Whether a key was pressed on a button or link of its own, not on a card or the bare page. */
function isOtherControl(target: EventTarget | null): boolean {
  const control = target instanceof Element && target.closest("button, a");
  return Boolean(control && !control.matches("[data-card-open]"));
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

/**
 * Drops the click a pointer makes as it lets go after a drag. Without this, a card dropped back
 * where the pointer first pressed it would open, as its open button covers the whole tile. The
 * click comes right after the pointer lifts, or not at all (a finger that moved makes none), so
 * this stops listening a moment later and the next real click gets through.
 */
function swallowClick() {
  const swallow = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.setTimeout(
    () => window.removeEventListener("click", swallow, { capture: true }),
    50,
  );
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
  if (!limit) return cards;
  return count > limit ? `${cards}, over its limit of ${limit}` : `${cards}, limit ${limit}`;
}

/**
 * The Filter button: shows only the cards wearing any of the ticked labels. The choice lives in
 * the board's link. On a phone it's just the icon.
 */
function LabelFilter({
  labels,
  cards,
  chosen,
  onChange,
}: {
  labels: Label[];
  cards: Card[];
  chosen: Label[];
  onChange: (chosen: Label[]) => void;
}) {
  const active = chosen.length > 0;
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={active ? `Filter: ${chosen.map((label) => label.name).join(", ")}` : "Filter by label"}
        className={`ml-auto flex h-11 min-w-11 flex-none items-center justify-center gap-2 rounded-[13px] px-3 text-[13px] font-semibold shadow-[inset_0_0_0_1px_var(--color-line)] md:pointer-fine:h-10 ${active ? "bg-accent-soft text-accent-ink" : "bg-surface/70 text-ink hover:bg-surface"}`}
      >
        <ListFilter size={16} aria-hidden="true" />
        <span className="hidden md:inline">Filter</span>
        {active && (
          <span className="rounded-full bg-accent px-[6px] text-[11px] leading-4 text-on-accent tabular-nums">
            {chosen.length}
          </span>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={6} collisionPadding={8} className="z-50 outline-none">
          <Menu.Popup className={`${MENU_POPUP} w-[248px]`}>
            <Menu.Group>
              <Menu.GroupLabel className={MENU_LABEL}>Show cards labelled</Menu.GroupLabel>
              {labels.map((label) => {
                const on = chosen.some((each) => each.id === label.id);
                const count = cards.filter((card) => card.labelIds.includes(label.id)).length;
                return (
                  <Menu.CheckboxItem
                    key={label.id}
                    checked={on}
                    closeOnClick={false}
                    onCheckedChange={(checked) =>
                      onChange(labels.filter((each) => (each.id === label.id ? checked : chosen.includes(each))))
                    }
                    className={`${MENU_ITEM} pointer-coarse:h-11`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-4 flex-none items-center justify-center rounded-[5px] border ${on ? "border-accent bg-accent text-on-accent" : "border-field-line bg-surface"}`}
                    >
                      <Menu.CheckboxItemIndicator>
                        <Check size={12} strokeWidth={3} />
                      </Menu.CheckboxItemIndicator>
                    </span>
                    <span
                      className={`min-w-0 truncate rounded-full px-2 text-[13px] leading-6 font-medium ${BOARD_COLOUR_CLASSES[label.colour].fill} ${BOARD_COLOUR_CLASSES[label.colour].ink}`}
                    >
                      {label.name}
                    </span>
                    <span className="ml-auto text-[12px] text-ink-faint tabular-nums">{count}</span>
                  </Menu.CheckboxItem>
                );
              })}
            </Menu.Group>
            {active && (
              <>
                <Menu.Separator className="mx-[6px] my-[6px] h-px bg-line" />
                <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={() => onChange([])}>
                  Show all cards
                </Menu.Item>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
