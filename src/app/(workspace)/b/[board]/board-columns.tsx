"use client";

import "./board-alive.css";
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  startTransition,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CardTile, type MoveChoice, type RepeatLine } from "@/components/card-tile";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { useFocus } from "@/components/focus/focus-provider";
import { answered, NO_ANSWER } from "@/lib/answered";
import { boardPath, cardPath } from "@/lib/boards/board-link";
import {
  type CardGroup,
  chosenGrouping,
  chosenOnly,
  chosenSorting,
  compareCards,
  EVERY_CARD,
  groupIdOf,
  groupsOf,
  isOneOf,
  noneText,
  type Only,
  sortCards,
  withGroupId,
} from "@/lib/boards/board-view";
import { templateLine } from "@/lib/boards/card-template";
import { COLUMN_TYPES, columnTypeNote } from "@/lib/boards/column-types";
import { fieldFacts } from "@/lib/boards/fields";
import { chosenLabels, showsUnder } from "@/lib/boards/labels";
import { isDay, shortDay, todayIn } from "@/lib/calendar/calendar";
import { CARD_FINISHED_EVENT, type CardFinished } from "@/lib/cards/finished-event";
import { NEW_CARD_EVENT } from "@/lib/new-card-event";
import { rememberCard } from "@/lib/search/last-card";
import { cardFace } from "@/lib/cards/card-face";
import { cardsGoing, cardsText, type MoveTarget, movedText, movesOnShow, withCardsMoved } from "@/lib/cards/card-moves";
import type { MoveTargetBoard } from "@/lib/cards/move-preview";
import { backText, repeatDots, repeatText } from "@/lib/cards/repeats";
import { onBoard } from "@/lib/people/on-board";
import { type CardDays, daysText } from "@/lib/timeline/timeline";
import { TOAST_MS } from "@/lib/undo-last";
import type { Board, Column, Label } from "@/server/boards";
import type { Card } from "@/server/cards";
import type { SavedView } from "@/server/saved-views";
import type { CardTemplate } from "@/server/templates";
import { pickForMyDayAction, setCardDaysAction, snoozeCardAction, undoSnoozeAction, unpickFromMyDayAction } from "../../card-actions";
import { SNOOZE_CHOICES, type SnoozeChoice } from "@/server/snooze";
import {
  archiveCardsAction,
  dueCardsAction,
  groupCardsAction,
  labelCardsAction,
  moveCardsAction,
  restoreCardsAction,
  undoMovesAction,
} from "./actions";
import { addList } from "./bring-in/add-list";
import { BoardHeader } from "./board-header";
import { CraneLine, EmptyColumn, NothingMatches, Petals, PETALS_MS } from "./board-life";
import { CardGlide } from "@/components/drag/card-glide";
import { CardHand } from "@/components/drag/card-hand";
import { CardNotHere, type MissingCard } from "./card-not-here";
import { CardPanel, dueFieldId } from "./card-panel";
import { ColumnCards } from "./column-cards";
import { ColumnTabs } from "./column-tabs";
import { LaneGroup } from "./lane-group";
import { EditBoard } from "./edit-board";
import { MoveBoardDialog, type MoveFrom } from "./move-board-dialog";
import { SelectionBar } from "./selection-bar";
import { SheetDrop } from "./sheet-drop";
import { type BoardSharing, WelcomeStrip } from "./share-board";
import type { BoardTemplates } from "./template-pick";
import { Timeline } from "./timeline";
import { duplicateCardAction, moveToBoardAction } from "./travel-actions";
import { useCardDrag } from "./use-card-drag";
import { useCranes } from "./use-cranes";
import { WhileAway } from "./while-away";

type Problem = { reason: string; target: MoveTarget };

/** A change to cards that shows at once, before the server has answered. */
type Change =
  | { kind: "move"; ids: string[]; target: MoveTarget }
  | { kind: "edit"; ids: string[]; edit: (card: Card) => Card }
  /** Off this board: archived, or on its way to another. */
  | { kind: "leave"; ids: string[] };

type View = { cards: Card[]; busy: string[] };

function withChange(view: View, change: Change): View {
  const busy = [...view.busy, ...change.ids];
  switch (change.kind) {
    case "move":
      return { cards: withCardsMoved(view.cards, change.ids, change.target) ?? view.cards, busy };
    case "edit":
      return { cards: view.cards.map((card) => (change.ids.includes(card.id) ? change.edit(card) : card)), busy };
    case "leave":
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
 *
 * The View button filters, groups and sorts what shows. In groups, a card dropped under another
 * heading takes what that heading says; sorted, a dropped card goes where the sorting puts it.
 */
export function BoardColumns({
  board,
  today,
  myDay,
  sharing,
  letters,
  views,
  templates,
  missing,
}: {
  board: Board;
  today: string;
  myDay: string[];
  sharing: BoardSharing;
  /** The cards with a letter waiting for the person. */
  letters: string[];
  /** The views of this board the person can choose by name. */
  views: SavedView[];
  /** What a new card here can start from. */
  templates: CardTemplate[];
  /** The card the link asks for, when the board doesn't show it. */
  missing: MissingCard | null;
}) {
  const { name, icon, colour, columns, cards, timeZone, labels, fields } = board;
  // The owner changes the board itself; an editor its cards; a viewer only reads.
  const canEdit = sharing.myRole !== "viewer";
  const canManage = sharing.myRole === "owner";
  const query = useSearchParams();
  const router = useRouter();
  const people = useMemo(() => sharing.people.map(onBoard), [sharing.people]);
  const openCardId = query.get("card");
  const chosen = chosenLabels(query.get("label"), labels);
  const only = chosenOnly(query);
  const grouping = chosenGrouping(query.get("group"), fields);
  const sorting = chosenSorting(query.get("sort"), fields);
  const mode = query.get("view") === "timeline" ? "timeline" : "board";
  const fromParam = query.get("from");
  const timelineFrom = fromParam && isDay(fromParam) ? fromParam : null;
  const focus = useFocus();
  const [editOpen, setEditOpen] = useState(false);
  const [editFirst, setEditFirst] = useState<"templates" | null>(null);
  // The card whose menu asked for another board, and the copy that was just made.
  const [leaving, setLeaving] = useState<Card | null>(null);
  const [copyId, setCopyId] = useState<string | null>(null);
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
  // What the board shows: only the cards wearing a chosen label, the person's own, or the late ones.
  const isNarrowed = chosen.length > 0 || only.mine || only.due !== null;
  const me = people.find((person) => person.isMe)?.id ?? null;
  const isAmong = (these: Only, card: Card) =>
    isOneOf(these, card, columns.find((column) => column.id === card.columnId)?.type ?? "todo", { me, today });
  const matching = view.cards.filter((card) => showsUnder(card.labelIds, chosen) && isAmong(only, card));
  const showing = sortCards(matching, sorting);
  const countOf = (these: Only) => view.cards.filter((card) => isAmong(these, card)).length;
  const groups = grouping && groupsOf(grouping, people, view.cards);
  const selected = showing.filter((card) => selection.includes(card.id));
  // The cards the last drop finishes. They are celebrated when they land.
  const arriving = useRef<string[]>([]);
  const { held, cardRef, ...drag } = useCardDrag({
    lanes,
    heldWith: (cardId) =>
      selection.includes(cardId) ? selected.map((card) => card.id) : [cardId],
    settle: sortedPlace,
    onDrop: (ids, target) => {
      arriving.current = finishedBy(ids, target);
      return move(ids, target, { celebrate: false });
    },
    onLanded: (_ids, target) => celebrate(arriving.current, target.columnId),
    onTab: setPhoneColumnId,
  });

  // The lanes changed under a held card: on a phone another column came into view, and in groups the
  // empty ones show while there is a card to put in them.
  const onLanesChanged = useEffectEvent(() => drag.remeasure());
  const isHolding = held !== null;
  useLayoutEffect(() => onLanesChanged(), [phoneColumnId, isHolding]);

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

  function snooze(card: Card, choice: SnoozeChoice) {
    startTransition(async () => {
      const { reason, previous } = await answered(snoozeCardAction(card.id, choice), { previous: null });
      if (reason || !previous) {
        toast.error(reason ?? "Couldn't snooze the card. Try again.");
        return;
      }
      const label = SNOOZE_CHOICES.find((each) => each.id === choice)?.label ?? choice;
      toast(`Snoozed “${card.title}” to ${label}`, {
        duration: TOAST_MS,
        action: {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const undone = await answered(undoSnoozeAction(card.id, previous));
              if (undone.reason) toast.error(undone.reason);
            }),
        },
      });
    });
  }

  function startFocus(card: Card) {
    focus.start({ id: card.id, title: card.title, href: cardPath(board, card.id) });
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
    const made = todayIn(new Date(card.createdAt), timeZone);
    return {
      label:
        done && card.comesBackOn
          ? backText(card.comesBackOn, today)
          : repeatText(card.repeats, card.repeatDays, card.dueOn),
      // An "after" card has no days it is due on, so no dots.
      dots:
        card.repeats === "after"
          ? null
          : repeatDots(card.repeats, card.doneDays, today, { made, due: card.dueOn }, done),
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

  /** The cards showing in a column, from the top: group by group on a board in groups. */
  function cardsIn(columnId: string): Card[] {
    const here = showing.filter((card) => card.columnId === columnId);
    return grouping && groups
      ? groups.flatMap((group) => here.filter((card) => groupIdOf(card, grouping) === group.id))
      : here;
  }

  /** On a sorted board, the place in `target`'s column and group that the sorting gives the card. */
  function sortedPlace(ids: string[], target: MoveTarget): MoveTarget {
    const card = view.cards.find((each) => each.id === ids[0]);
    if (!sorting || !card) return target;
    const next = cardsIn(target.columnId).find(
      (each) =>
        !ids.includes(each.id) &&
        (target.group === undefined || !grouping || groupIdOf(each, grouping) === target.group) &&
        compareCards(card, each, sorting) < 0,
    );
    return { ...target, beforeCardId: next?.id ?? null };
  }

  /** Moves cards, with one Undo for them all. False when they are all where they would go. */
  function move(ids: string[], target: MoveTarget, { celebrate: now = true } = {}): boolean {
    const { columnId, group } = target;
    const has = (cardId: string) => view.cards.find((card) => card.id === cardId);
    // On a sorted board the order isn't the person's to change, so only a new column moves a card.
    const going = cardsGoing(view.cards, ids, sorting ? { columnId } : target);
    const place = sorting ? { columnId } : { columnId, beforeCardId: target.beforeCardId };
    const there = cardsIn(columnId).filter((card) => !grouping || group === undefined || groupIdOf(card, grouping) === group);
    const moves = movesOnShow(view.cards, new Set(there.map((card) => card.id)), going, place);
    const regrouped =
      grouping && group !== undefined
        ? ids.flatMap((cardId) => {
            const card = has(cardId);
            return card && groupIdOf(card, grouping) !== group ? [{ cardId, group: groupIdOf(card, grouping) }] : [];
          })
        : [];
    if (!moves && regrouped.length === 0) return false;
    const columnName = columns.find((column) => column.id === columnId)?.name ?? "";
    const groupName = regrouped.length > 0 && groups?.find((each) => each.id === group)?.name;
    if (now) celebrate(finishedBy(ids, target), target.columnId);
    setProblems((current) => without(current, ids));
    setSelection([]);
    cranes.leave(ids);
    if (ids.length === 1) rememberCard(ids[0]);
    dismissToast();
    startTransition(async () => {
      if (moves) show({ kind: "move", ids: going, target: place });
      if (regrouped.length > 0 && grouping) {
        const edit = (card: Card) => withGroupId(card, grouping, group!);
        show({ kind: "edit", ids: regrouped.map((each) => each.cardId), edit });
      }
      const fieldId = grouping?.field?.id ?? null;
      const { moved, refused, reason } = moves
        ? await answered(moveCardsAction(going, place), { moved: [], refused: [] })
        : { moved: [], refused: [], reason: null };
      const put =
        regrouped.length > 0
          ? await answered(groupCardsAction(fieldId, regrouped.map(({ cardId }) => ({ cardId, group: group! }))))
          : { reason: null };
      startTransition(() => {
        if (put.reason) toast.error(put.reason);
        const failed = refused.length > 0 || !reason ? refused : going.map((cardId) => ({ cardId, reason }));
        if (failed.length > 0) {
          setProblems((current) => ({
            ...current,
            ...Object.fromEntries(failed.map((each) => [each.cardId, { reason: each.reason, target }])),
          }));
        }
        const isPut = regrouped.length > 0 && !put.reason;
        const changed = new Set([...moved, ...(isPut ? regrouped : [])].map((each) => each.cardId));
        if (changed.size === 0) return;
        const titles = Array.from(changed, (cardId) => cards.find((card) => card.id === cardId)?.title ?? "");
        const where = [moved.length > 0 && columnName, isPut && groupName].filter(Boolean).join(", ");
        sayWithUndo(movedText(titles, where), async () => {
          const back = moved.length > 0 ? await undoMovesAction(moved) : { reason: null };
          const was = isPut ? await groupCardsAction(fieldId, regrouped) : { reason: null };
          return { reason: back.reason ?? was.reason };
        });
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
      { kind: "leave", ids },
      `Archived ${cardsText(gone.map((card) => card.title))}`,
      () => archiveCardsAction(ids),
      () => restoreCardsAction(ids),
    );
  }

  /** Makes a copy of a card, just below it. Undo archives the copy. */
  function duplicate(card: Card) {
    dismissToast();
    startTransition(async () => {
      const { reason, copyId: made } = await answered(duplicateCardAction(card.id), { copyId: null });
      startTransition(() => {
        if (!made) return void toast.error(reason ?? NO_ANSWER);
        setCopyId(made);
        sayWithUndo(`Copied ${cardsText([card.title])}, just below it`, () => archiveCardsAction([made]));
      });
    });
  }

  /** Sends a card to another board. There is no Undo, so the toast offers to go and see it. */
  function moveToBoard(card: Card, to: MoveTargetBoard) {
    setLeaving(null);
    setSelection([]);
    dismissToast();
    if (openCardId === card.id) setQuery({ card: null });
    startTransition(async () => {
      show({ kind: "leave", ids: [card.id] });
      const { reason, moved } = await answered(moveToBoardAction(card.id, to.id), { moved: null });
      startTransition(() => {
        if (!moved) return void toast.error(reason ?? NO_ANSWER);
        toast(`Moved to ${to.name}, in ${moved.columnName}`, {
          duration: TOAST_MS,
          action: { label: "Open it", onClick: () => router.push(cardPath(to, card.id)) },
        });
      });
    });
  }

  function editBoard(first: "templates" | null) {
    setEditFirst(first);
    setEditOpen(true);
  }

  const moveFrom: MoveFrom = { id: board.id, columns, labels, fields, people };
  const cardTemplates: BoardTemplates = {
    all: templates,
    line: (template) => templateLine(template, moveFrom),
    onChange: canManage ? () => editBoard("templates") : undefined,
  };

  /** Adds a pasted list, and answers with the reason if it was refused. */
  async function pasteList(columnId: string, titles: string[]): Promise<string | null> {
    const { cardIds, reason } = await addList(board.id, columnId, titles);
    if (reason) return reason;
    dismissToast();
    sayWithUndo(`Added ${cardsText(titles)}${isNarrowed ? ", which this view hides" : ""}`, () => archiveCardsAction(cardIds));
    return null;
  }

  /** A board showing only some cards doesn't show a new one, unless its template gave it the label. */
  function sayHidden(title: string, template: CardTemplate | null) {
    if (template && showsUnder(template.labelIds, chosen) && !only.mine && !only.due) return;
    toast(`Added ${cardsText([title])}, which this view hides`, {
      duration: TOAST_MS,
      action: { label: "Show every card", onClick: () => setQuery(EVERY_CARD) },
    });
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

  /** Moves a card along the timeline, or one of its ends. */
  function setDays(card: Card, days: CardDays) {
    const was = { startOn: card.startOn, dueOn: card.dueOn };
    changeCards(
      { kind: "edit", ids: [card.id], edit: (each) => ({ ...each, ...days }) },
      `${daysText(days)}: ${card.title}`,
      () => setCardDaysAction(card.id, days),
      () => setCardDaysAction(card.id, was),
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
    const grid = shownColumns.map((column) => cardsIn(column.id));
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
        const field = document.getElementById(dueFieldId(picked.id)) as HTMLInputElement | null;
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
  const personName = (id: string) => people.find((person) => person.id === id)?.name;
  // The heading already says what the cards under it have for the field they are grouped by.
  const factsOf = (card: Card) => fieldFacts(fields, card.fields, personName, grouping?.field?.id);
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
        face={cardFace(card, column, timeZone, today)}
        checklist={card.checklist}
        labels={labelsOf(card)}
        facts={factsOf(card)}
        repeat={repeatLine(card, column.type)}
        who={people.find((person) => person.id === card.assigneeId)}
      />
    );
  }

  /** A card in its column, with everything that can be done to it there. */
  function tileInLane(card: Card, column: Column, elsewhere: MoveChoice[]) {
    const problem = problems[card.id];
    const crane = cranes.on(card.id);
    const isSelected = selection.includes(card.id);
    const isFinished = finished.ids.includes(card.id);
    return (
      <div
        key={card.id}
        data-card-id={card.id}
        data-copied={copyId === card.id || undefined}
        // Once out, it is a card like any other: it shouldn't slide out again in the next column.
        onAnimationEnd={copyId === card.id ? () => setCopyId(null) : undefined}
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
          face={cardFace(card, column, timeZone, today)}
          moving={view.busy.includes(card.id)}
          selected={selectedId === card.id || isSelected}
          focusing={focusingId === card.id}
          burst={isFinished}
          checklist={card.checklist}
          labels={labelsOf(card)}
          facts={factsOf(card)}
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
          snoozeTo={canEdit ? { choices: SNOOZE_CHOICES, onPick: (choice) => snooze(card, choice) } : undefined}
          myDay={
            canEdit
              ? { picked: picks.includes(card.id), onToggle: () => toggleMyDay(card) }
              : undefined
          }
          onFocus={canEdit ? () => startFocus(card) : undefined}
          onOtherBoard={canEdit ? () => setLeaving(card) : undefined}
          onDuplicate={canEdit ? () => duplicate(card) : undefined}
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
            <PixelIcon name="check" scale={1} />
            <span className="sr-only">Selected</span>
          </span>
        )}
        {isFinished && <Petals />}
      </div>
    );
  }

  return (
    // While a card or Edit board is open its panel floats over the window's right edge, so on a
    // wide screen the board makes room for it: the columns shrink beside the panel, never running
    // under it. Narrower screens show the panel as a sheet from the bottom instead.
    <div
      className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out motion-reduce:transition-none print:pr-0 ${openCard || editOpen ? "lg:pr-[468px]" : ""}`}
    >
      <WelcomeStrip sharing={sharing} />
      {people.length > 1 && <WhileAway boardId={board.id} read={board} people={people} onOpen={(cardId) => setQuery({ card: cardId })} />}
      {missing && missing.id === openCardId && !openCard && (
        <CardNotHere missing={missing} canEdit={canEdit} onClose={() => setQuery({ card: null })} />
      )}
      <BoardHeader
        board={board}
        sharing={sharing}
        mode={mode}
        onMode={(next) => setQuery({ view: next === "board" ? null : next, from: null })}
        look={{
          labels: chosen,
          only,
          counts: {
            mine: people.length > 1 ? countOf({ mine: true, due: null }) : null,
            late: countOf({ mine: false, due: "late" }),
            week: countOf({ mine: false, due: "week" }),
          },
          grouping,
          sorting,
        }}
        views={views}
        onLook={setQuery}
        onEdit={canManage ? () => editBoard(null) : undefined}
        onNewCard={canEdit && firstOpenColumn && mode === "board" ? startNewCard : undefined}
      />

      {isNarrowed && matching.length === 0 && (
        <NothingMatches
          line={noneText(only, chosen.length > 0)}
          isGood={only.due !== null && chosen.length === 0}
          onEvery={() => setQuery(EVERY_CARD)}
        />
      )}
      {mode === "timeline" ? (
        <Timeline
          columns={columns}
          cards={matching}
          busy={view.busy}
          today={today}
          from={timelineFrom}
          canEdit={canEdit}
          onFrom={(day) => setQuery({ from: day })}
          onOpen={(cardId) => setQuery({ card: cardId })}
          onDays={setDays}
        />
      ) : (
        <SheetDrop boardId={board.id} boardName={name} path={boardPath(board)} canEdit={canEdit}>
          <ColumnTabs
            columns={columns}
            cards={cards}
            shownId={phoneColumnId}
            onShow={setPhoneColumnId}
            petalsId={finished.tab}
          />

          <CardGlide root={lanes} isPaused={drag.isBusy}>
            {/* Positioned, so it also clips the headings' screen-reader notes, which are. */}
            <div
              ref={lanes}
              data-print="lanes"
              className="no-scrollbar relative flex items-start gap-4 overflow-x-auto px-4 pt-3 pb-6 md:px-8 md:pt-6"
            >
              {columns.map((column) => {
                const { accent, label } = COLUMN_TYPES[column.type];
                const note = columnTypeNote(column);
                // Counts come from the confirmed board, so they hold still while a move is in flight.
                const count = cards.filter(
                  (card) => card.columnId === column.id,
                ).length;
                const shown = cardsIn(column.id);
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
                    className={`flex min-w-0 flex-col md:max-w-[340px] md:min-w-[220px] md:flex-[1_1_240px] md:rounded-lane md:p-3 md:shadow-[inset_0_0_0_1px_var(--color-lane-line)] ${column.type === "set_aside" ? "md:bg-lane-set-aside" : "md:bg-lane"} ${column.id === phoneColumnId ? "flex-1" : "max-md:hidden print:flex"}`}
                  >
                    {/* On a phone the tabs show the names, and this one is only heard. */}
                    <div className="flex items-center gap-2 px-[6px] pt-1 pb-3 max-md:not-print:sr-only">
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
                      templates={cardTemplates}
                      onAdded={isNarrowed ? sayHidden : undefined}
                      onList={(titles) => pasteList(column.id, titles)}
                      empty={shown.length === 0 && !(groups && held) && <EmptyColumn type={column.type} filtered={count > 0} />}
                    >
                      {grouping && groups
                        ? groups.map((group) => (
                            <GroupOfCards
                              key={group.id}
                              group={group}
                              cards={shown.filter((card) => groupIdOf(card, grouping) === group.id)}
                              isHolding={isHolding}
                            >
                              {(card) => tileInLane(card, column, elsewhere)}
                            </GroupOfCards>
                          ))
                        : shown.map((card) => tileInLane(card, column, elsewhere))}
                    </ColumnCards>
                  </section>
                );
              })}
            </div>
          </CardGlide>
        </SheetDrop>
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
        <CardHand ref={cardRef} width={held.width} count={held.ids.length}>
          {tileInHand(held.id)}
        </CardHand>
      )}

      <CardPanel
        card={openCard}
        columns={columns}
        board={{ id: board.id, name, icon, colour }}
        timeZone={timeZone}
        myDay={{
          picked: Boolean(openCard && picks.includes(openCard.id)),
          onToggle: () => openCard && toggleMyDay(openCard),
        }}
        onMove={(columnId) => openCard && move([openCard.id], { columnId })}
        onFace={(face) => openCard && show({ kind: "edit", ids: [openCard.id], edit: (card) => ({ ...card, ...face }) })}
        onFocus={() => openCard && startFocus(openCard)}
        onSnooze={(choice) => openCard && snooze(openCard, choice)}
        onDuplicate={() => openCard && duplicate(openCard)}
        onMoveBoard={moveToBoard}
        onArchive={() => openCard && archive([openCard])}
        labels={labels}
        fields={fields}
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
        fields={fields}
        cards={cards}
        templates={templates}
        people={people}
        first={editFirst}
        timeZone={timeZone}
        today={today}
      />

      <MoveBoardDialog card={leaving} from={moveFrom} onMove={moveToBoard} onClose={() => setLeaving(null)} />
    </div>
  );
}

/** One heading's cards. A heading with none shows only while there is a card in the hand to put there. */
function GroupOfCards({
  group,
  cards,
  isHolding,
  children,
}: {
  group: CardGroup;
  cards: Card[];
  isHolding: boolean;
  children: (card: Card) => ReactNode;
}) {
  if (cards.length === 0 && !isHolding) return null;
  return (
    <LaneGroup group={group} count={cards.length}>
      {cards.map(children)}
    </LaneGroup>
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
