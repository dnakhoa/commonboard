"use client";

import "./board-alive.css";
import {
  type MouseEvent as ReactMouseEvent,
  startTransition,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { Check } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CardTile, type RepeatLine } from "@/components/card-tile";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { useFocus } from "@/components/focus/focus-timer";
import { answered } from "@/lib/answered";
import { COLUMN_TYPES, columnTypeNote } from "@/lib/boards/column-types";
import { chosenLabels, labelParam, showsUnder } from "@/lib/boards/labels";
import { isDay, shortDay, todayIn } from "@/lib/calendar/calendar";
import { CARD_FINISHED_EVENT, type CardFinished } from "@/lib/cards/finished-event";
import { NEW_CARD_EVENT } from "@/lib/new-card-event";
import { rememberCard } from "@/lib/search/last-card";
import { cardFace } from "@/lib/cards/card-face";
import { cardsText, type MoveTarget, movedText, withCardsMoved } from "@/lib/cards/card-moves";
import { backText, repeatDots, repeatText } from "@/lib/cards/repeats";
import { onBoard } from "@/lib/people/on-board";
import type { Board, Column, Label } from "@/server/boards";
import type { Card } from "@/server/cards";
import { pickForMyDayAction, unpickFromMyDayAction } from "../../card-actions";
import {
  archiveCardsAction,
  dueCardsAction,
  labelCardsAction,
  moveCardsAction,
  restoreCardsAction,
  undoMovesAction,
} from "./actions";
import { BoardHeader } from "./board-header";
import { CraneLine, EmptyColumn, Petals, PETALS_MS } from "./board-life";
import { CardGlide } from "./card-glide";
import { CardHand } from "./card-hand";
import { CardPanel } from "./card-panel";
import { ColumnCards } from "./column-cards";
import { ColumnTabs } from "./column-tabs";
import { EditBoard } from "./edit-board";
import { SelectionBar } from "./selection-bar";
import { type BoardSharing, WelcomeStrip } from "./share-board";
import { Timeline } from "./timeline";
import { useCardDrag } from "./use-card-drag";
import { useCranes } from "./use-cranes";

/** How long the toast after a move stays up. */
const TOAST_MS = 10_000;

type Problem = { reason: string; target: MoveTarget };

/** A change to cards that shows at once, before the server has answered. */
type Change =
  | { kind: "move"; ids: string[]; target: MoveTarget }
  | { kind: "edit"; ids: string[]; edit: (card: Card) => Card }
  | { kind: "archive"; ids: string[] };

type View = { cards: Card[]; busy: string[] };

function withChange(view: View, change: Change): View {
  const busy = [...view.busy, ...change.ids];
  switch (change.kind) {
    case "move":
      return { cards: withCardsMoved(view.cards, change.ids, change.target) ?? view.cards, busy };
    case "edit":
      return { cards: view.cards.map((card) => (change.ids.includes(card.id) ? change.edit(card) : card)), busy };
    case "archive":
      return { cards: view.cards.filter((card) => !change.ids.includes(card.id)), busy };
  }
}

/**
 * The board's columns and cards. A card is dragged with the pointer (use-card-drag.ts) to another
 * column or another place in its own; its ⋯ menu moves it without a drag. Shift-click, X or Select
 * in that menu picks several, which then move, or change, together. A change shows at once, faded,
 * and the columns keep their counts until the server answers. A refused move puts the card back,
 * and the reason shows on the card with Retry. A change that lands shows a toast with Undo for about
 * ten seconds (a reorder within a column shows none); Esc dismisses it. What an app such as Claude
 * changes while the board is open says so on the card. On a phone one column shows at a time,
 * picked from tabs above it.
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
  const [selection, setSelection] = useState<string[]>([]);
  // The cards just finished, for their ring and petals. On a phone they fall from the column's tab.
  const [finished, setFinished] = useState<{ ids: string[]; tab: string | null }>({ ids: [], tab: null });
  const [picks, showPick] = useOptimistic(
    myDay,
    (current: string[], change: { cardId: string; on: boolean }) =>
      change.on
        ? [...current, change.cardId]
        : current.filter((id) => id !== change.cardId),
  );
  const base = useMemo<View>(() => ({ cards, busy: [] }), [cards]);
  const [view, show] = useOptimistic(base, withChange);
  const cranes = useCranes(cards, view.cards);
  const [problems, setProblems] = useState<Record<string, Problem>>({});
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [pickedColumnId, setPhoneColumnId] = useState<string | null>(null);
  // The column a phone shows: the one picked, or the first once that one is removed.
  const phoneColumnId = (columns.find((column) => column.id === pickedColumnId) ?? columns[0])?.id;
  const lanes = useRef<HTMLDivElement>(null);
  const toastId = useRef<string | number | null>(null);
  // What the board shows: under a label filter, only the cards wearing a chosen label.
  const showing = view.cards.filter((card) => showsUnder(card.labelIds, chosen));
  const selected = showing.filter((card) => selection.includes(card.id));
  // The cards the last drop finishes. They are celebrated when they land.
  const arriving = useRef<string[]>([]);
  const { held, cardRef, ...drag } = useCardDrag({
    lanes,
    heldWith: (cardId) =>
      selection.includes(cardId) ? selected.map((card) => card.id) : [cardId],
    onDrop: (ids, target) => {
      arriving.current = finishedBy(ids, target);
      return move(ids, target, { celebrate: false });
    },
    onLanded: (_ids, target) => celebrate(arriving.current, target.columnId),
    onTab: setPhoneColumnId,
  });

  // Another column came into view under a card held on a phone.
  const onColumnShown = useEffectEvent(() => drag.remeasure());
  useLayoutEffect(() => onColumnShown(), [phoneColumnId]);

  function dismissToast() {
    if (toastId.current !== null) toast.dismiss(toastId.current);
    toastId.current = null;
  }

  /** Says what happened, with Undo beside it. */
  function sayWithUndo(text: string, back: () => Promise<{ reason: string | null }>) {
    toastId.current = toast(text, {
      duration: TOAST_MS,
      action: { label: "Undo", onClick: () => takeBack(back) },
      onDismiss: () => (toastId.current = null),
      onAutoClose: () => (toastId.current = null),
    });
  }

  function takeBack(back: () => Promise<{ reason: string | null }>) {
    const id = toast.loading("Undoing…");
    toastId.current = id;
    startTransition(async () => {
      const { reason } = await answered(back());
      if (reason) toast.error(reason, { id, duration: TOAST_MS });
      else dismissToast();
    });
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
    if (target) move([card.id], { columnId: target.id });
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

  /** Which of `ids` a move to `target` finishes. */
  function finishedBy(ids: string[], target: MoveTarget): string[] {
    if (columns.find((column) => column.id === target.columnId)?.type !== "done") return [];
    return view.cards.filter((card) => ids.includes(card.id) && card.columnId !== target.columnId).map((card) => card.id);
  }

  function celebrate(ids: string[], columnId: string) {
    if (ids.length === 0) return;
    const party = { ids, tab: isPhone() && columnId !== phoneColumnId ? columnId : null };
    setFinished(party);
    window.setTimeout(
      () => setFinished((current) => (current === party ? { ids: [], tab: null } : current)),
      PETALS_MS,
    );
  }

  /** Moves cards, with one Undo for them all. False when they are all where they would go. */
  function move(ids: string[], target: MoveTarget, { celebrate: now = true } = {}): boolean {
    if (!withCardsMoved(view.cards, ids, target)) return false;
    const columnName = columns.find((column) => column.id === target.columnId)?.name ?? "";
    if (now) celebrate(finishedBy(ids, target), target.columnId);
    setProblems((current) => without(current, ids));
    setSelection([]);
    cranes.leave(ids);
    if (ids.length === 1) rememberCard(ids[0]);
    dismissToast();
    startTransition(async () => {
      show({ kind: "move", ids, target });
      const { moved, refused, reason } = await answered(moveCardsAction(ids, target), { moved: [], refused: [] });
      startTransition(() => {
        const failed = refused.length > 0 || !reason ? refused : ids.map((cardId) => ({ cardId, reason }));
        if (failed.length > 0) {
          setProblems((current) => ({
            ...current,
            ...Object.fromEntries(failed.map((each) => [each.cardId, { reason: each.reason, target }])),
          }));
        }
        if (moved.length > 0) {
          const titles = moved.map(({ cardId }) => cards.find((card) => card.id === cardId)?.title ?? "");
          sayWithUndo(movedText(titles, columnName), () => undoMovesAction(moved));
        }
      });
    });
    return true;
  }

  /** Makes one change to cards other than a move, with one Undo for them all. */
  function changeCards(
    change: Change,
    text: string,
    act: () => Promise<{ reason: string | null }>,
    back: () => Promise<{ reason: string | null }>,
  ) {
    setSelection([]);
    dismissToast();
    startTransition(async () => {
      show(change);
      const { reason } = await answered(act());
      startTransition(() => {
        if (reason) toast.error(reason);
        else sayWithUndo(text, back);
      });
    });
  }

  /** Takes cards off the board. */
  function archive(gone: Card[]) {
    const ids = gone.map((card) => card.id);
    if (openCardId && ids.includes(openCardId)) setQuery({ card: null });
    changeCards(
      { kind: "archive", ids },
      `Archived ${cardsText(gone.map((card) => card.title))}`,
      () => archiveCardsAction(ids),
      () => restoreCardsAction(ids),
    );
  }

  function labelAll(label: Label, on: boolean) {
    const ids = selected.filter((card) => card.labelIds.includes(label.id) !== on).map((card) => card.id);
    const labelIds = (card: Card) => [...card.labelIds.filter((id) => id !== label.id), ...(on ? [label.id] : [])];
    const titles = selected.map((card) => card.title);
    changeCards(
      { kind: "edit", ids, edit: (card) => ({ ...card, labelIds: labelIds(card) }) },
      on ? `Put ${label.name} on ${cardsText(titles)}` : `Took ${label.name} off ${cardsText(titles)}`,
      () => labelCardsAction(ids, label.id, on),
      () => labelCardsAction(ids, label.id, !on),
    );
  }

  function dueAll(day: string | null) {
    const was = selected.map((card) => ({ cardId: card.id, day: card.dueOn }));
    const titles = selected.map((card) => card.title);
    changeCards(
      { kind: "edit", ids: was.map((each) => each.cardId), edit: (card) => ({ ...card, dueOn: day }) },
      day
        ? `${cardsText(titles)} ${titles.length === 1 ? "is" : "are"} due ${shortDay(day)}`
        : `Took the date off ${cardsText(titles)}`,
      () => dueCardsAction(was.map(({ cardId }) => ({ cardId, day }))),
      () => dueCardsAction(was),
    );
  }

  function toggleSelected(cardId: string) {
    setSelection((current) =>
      current.includes(cardId) ? current.filter((id) => id !== cardId) : [...current, cardId],
    );
  }

  /** A click on a card opens it. With Shift, ⌘ or Ctrl, or once some are selected, it selects. */
  function selectOnClick(event: ReactMouseEvent, card: Card) {
    if (!canEdit || !(event.target as Element).closest("[data-card-open]")) return;
    if (!event.shiftKey && !event.metaKey && !event.ctrlKey && selected.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    toggleSelected(card.id);
  }

  function open(card: Card) {
    setSelectedId(card.id);
    cranes.leave([card.id]);
    setQuery({ card: card.id });
  }

  function startNewCard() {
    if (!firstOpenColumn) return;
    setAddingIn(firstOpenColumn.id);
    setPhoneColumnId(firstOpenColumn.id);
  }

  function pick(cardId: string | null) {
    setSelectedId(cardId);
    if (cardId)
      document
        .querySelector(`[data-card-id="${cardId}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  /** Keys on a picked card: arrows pick, Enter opens, 1–9 move, D due, T My Day, F focus, X select. */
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
      drag.isBusy()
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
      open(picked);
    } else if (!canEdit) {
      if (key === "Escape") setSelectedId(null);
    } else if (/^[1-9]$/.test(key) && columns[Number(key) - 1]) {
      move([picked.id], { columnId: columns[Number(key) - 1].id });
    } else if (key === "x") {
      toggleSelected(picked.id);
    } else if (key === "d") {
      open(picked);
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

  const onFinished = useEffectEvent((event: Event) => {
    const { cardId, columnId } = (event as CustomEvent<CardFinished>).detail;
    celebrate([cardId], columnId);
  });

  const onNewCard = useEffectEvent(() => {
    if (canEdit && mode === "board") startNewCard();
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Escape lets go of the last thing first: the card in the hand, the selection, the toast.
    if (event.key === "Escape" && !event.defaultPrevented && !isTyping(event.target) && !isInPopup(event.target)) {
      if (drag.cancel()) return;
      if (selected.length > 0 && !openCardId && !editOpen) return setSelection([]);
    }
    onCardKey(event);
    if (event.key === "Escape" && !event.defaultPrevented && toastId.current !== null) dismissToast();
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    const newCard = () => onNewCard();
    const cardFinished = (event: Event) => onFinished(event);
    window.addEventListener(NEW_CARD_EVENT, newCard);
    window.addEventListener(CARD_FINISHED_EVENT, cardFinished);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(NEW_CARD_EVENT, newCard);
      window.removeEventListener(CARD_FINISHED_EVENT, cardFinished);
    };
  }, []);

  const labelsOf = (card: Card) =>
    labels.filter((label) => card.labelIds.includes(label.id));
  const openCard =
    (openCardId && view.cards.find((card) => card.id === openCardId)) || null;
  const focusingId =
    focus.timer && !focus.timer.finished && focus.timer.kind === "focus"
      ? focus.timer.card?.id
      : null;
  // "New card" adds to the first column whose cards are still to be done.
  const firstOpenColumn =
    columns.find((column) => column.type === "todo") ?? columns[0];

  /** The card under the pointer, as it looked in its lane. */
  function tileInHand(cardId: string) {
    const card = cards.find((each) => each.id === cardId);
    const column = card && columns.find((each) => each.id === card.columnId);
    if (!card || !column) return null;
    return (
      <CardTile
        variant="board"
        title={card.title}
        face={cardFace(card, column, timeZone)}
        checklist={card.checklist}
        labels={labelsOf(card)}
        repeat={repeatLine(card, column.type)}
        who={people.find((person) => person.id === card.assigneeId)}
      />
    );
  }

  return (
    // While a card or Edit board is open its panel floats over the window's right edge, so on a
    // wide screen the board makes room for it: the columns shrink beside the panel, never running
    // under it. Narrower screens show the panel as a sheet from the bottom instead.
    <div
      className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out motion-reduce:transition-none ${openCard || editOpen ? "lg:pr-[468px]" : ""}`}
    >
      <WelcomeStrip sharing={sharing} />
      <BoardHeader
        board={board}
        sharing={sharing}
        mode={mode}
        onMode={(next) => setQuery({ view: next === "board" ? null : next, from: null })}
        chosen={chosen}
        onLabels={(next) => setQuery({ label: labelParam(next) })}
        onEdit={canManage ? () => setEditOpen(true) : undefined}
        onNewCard={canEdit && firstOpenColumn && mode === "board" ? startNewCard : undefined}
      />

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
          <ColumnTabs
            columns={columns}
            cards={cards}
            shownId={phoneColumnId}
            onShow={setPhoneColumnId}
            petalsId={finished.tab}
          />

          <CardGlide lanes={lanes} isPaused={drag.isBusy}>
            {/* Positioned, so it also clips the headings' screen-reader notes, which are. */}
            <div
              ref={lanes}
              className="no-scrollbar relative flex items-start gap-4 overflow-x-auto px-4 pt-3 pb-6 md:px-8 md:pt-6"
            >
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
                    className={`flex min-w-0 flex-col md:max-w-[340px] md:min-w-[220px] md:flex-[1_1_240px] md:rounded-lane md:p-3 md:shadow-[inset_0_0_0_1px_var(--color-lane-line)] ${column.type === "set_aside" ? "md:bg-lane-set-aside" : "md:bg-lane"} ${column.id === phoneColumnId ? "flex-1" : "max-md:hidden"}`}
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
                      empty={shown.length === 0 && <EmptyColumn type={column.type} filtered={count > 0} />}
                    >
                      {shown.map((card) => {
                        const problem = problems[card.id];
                        const crane = cranes.on(card.id);
                        const isSelected = selection.includes(card.id);
                        const isFinished = finished.ids.includes(card.id);
                        return (
                          <div
                            key={card.id}
                            data-card-id={card.id}
                            onPointerDown={canEdit ? (event) => drag.start(event, card.id) : undefined}
                            onClickCapture={(event) => selectOnClick(event, card)}
                            // A held finger lifts the card; it shouldn't also open the long-press menu.
                            onContextMenu={(event) => {
                              if (drag.isPressed()) event.preventDefault();
                            }}
                            className="al-card"
                          >
                            <CardTile
                              variant="board"
                              title={card.title}
                              face={cardFace(card, column, timeZone)}
                              moving={view.busy.includes(card.id)}
                              selected={selectedId === card.id || isSelected}
                              focusing={focusingId === card.id}
                              burst={isFinished}
                              checklist={card.checklist}
                              labels={labelsOf(card)}
                              repeat={repeatLine(card, column.type)}
                              who={people.find((person) => person.id === card.assigneeId)}
                              letter={letters.includes(card.id)}
                              onCheck={
                                canEdit && card.repeats ? () => check(card) : undefined
                              }
                              onOpen={() => open(card)}
                              problem={
                                problem && {
                                  reason: problem.reason,
                                  onRetry: () => move([card.id], problem.target),
                                }
                              }
                              moveTo={
                                canEdit
                                  ? { choices: elsewhere, onMove: (columnId) => move([card.id], { columnId }) }
                                  : undefined
                              }
                              myDay={
                                canEdit
                                  ? { picked: picks.includes(card.id), onToggle: () => toggleMyDay(card) }
                                  : undefined
                              }
                              onFocus={canEdit ? () => startFocus(card) : undefined}
                              onArchive={canEdit ? () => archive([card]) : undefined}
                              onSelect={canEdit && !isSelected ? () => toggleSelected(card.id) : undefined}
                              foot={
                                crane && (
                                  <CraneLine
                                    text={crane.text}
                                    onUndo={
                                      canEdit && crane.moveId !== null
                                        ? () => {
                                            cranes.leave([card.id]);
                                            takeBack(() => undoMovesAction([{ cardId: card.id, moveId: crane.moveId! }]));
                                          }
                                        : undefined
                                    }
                                  />
                                )
                              }
                            />
                            {isSelected && (
                              <span className="al-tick">
                                <Check size={12} strokeWidth={3} aria-hidden="true" />
                                <span className="sr-only">Selected</span>
                              </span>
                            )}
                            {isFinished && <Petals />}
                          </div>
                        );
                      })}
                    </ColumnCards>
                  </section>
                );
              })}
            </div>
          </CardGlide>
        </>
      )}

      {canEdit && mode === "board" && selected.length > 0 && !held && (
        <SelectionBar
          cards={selected}
          columns={columns}
          labels={labels}
          today={today}
          onMove={(columnId) => move(selected.map((card) => card.id), { columnId })}
          onLabel={labelAll}
          onDue={dueAll}
          onArchive={() => archive(selected)}
          onClear={() => setSelection([])}
        />
      )}

      {held && (
        <CardHand ref={cardRef} held={held}>
          {tileInHand(held.id)}
        </CardHand>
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
        onMove={(columnId) => openCard && move([openCard.id], { columnId })}
        onFocus={() => openCard && startFocus(openCard)}
        onArchive={() => openCard && archive([openCard])}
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

function without<T>(record: Record<string, T>, keys: string[]): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
}

function cardCountLabel(count: number, limit: number | null): string {
  const cards = `${count} ${count === 1 ? "card" : "cards"}`;
  if (!limit) return cards;
  return count > limit ? `${cards}, over its limit of ${limit}` : `${cards}, limit ${limit}`;
}
