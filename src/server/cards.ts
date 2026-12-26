// Card service: add cards and read them. A thin layer over the database, which numbers and
// orders cards, stamps their finished time and refuses what the person may not do.

import { type CardState, cardState, type ColumnType } from "@/lib/boards/column-types";
import type { FieldValues } from "@/lib/boards/fields";
import type { LatestChange } from "@/lib/cards/board-changes";
import type { MoveTarget } from "@/lib/cards/card-moves";
import { joinNotes } from "@/lib/cards/join-notes";
import type { Database } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/db";
import { isUuid } from "@/lib/uuid";
import { type CardFile, listCardFiles } from "./card-files";
import { everyRow } from "./every-row";

export type Card = {
  id: string;
  /** Short per-board number: 1, 2, 3, ... in the order cards were made. */
  number: number;
  columnId: string;
  title: string;
  /** Follows the type of the card's column. */
  state: CardState;
  /** When the card entered a done column; null while it isn't in one. */
  finishedAt: string | null;
  /** The day the card is due ("2026-12-10"), or null when it has no due date. */
  dueOn: string | null;
  /** Optional planning estimate in minutes; null when it hasn't been given. */
  estimateMinutes: number | null;
  /** Who is doing the card, or null when nobody is. */
  assigneeId: string | null;
  /** The day work on the card starts, or null. With the due day it places the card on a timeline. */
  startOn: string | null;
  /** How often the card comes back after it's done, or null when it doesn't. */
  repeats: CardRepeat | null;
  /** For a card that repeats "after" it's done: how many days after. Null for any other. */
  repeatDays: number | null;
  /** The day a done repeating card comes back, or null while it isn't waiting to. */
  comesBackOn: string | null;
  /** The card's checklist, counted; null when it has none. */
  checklist: { done: number; total: number } | null;
  /** The ids of the board labels the card wears, in no order. */
  labelIds: string[];
  /** The card's custom field values by field id. A field with no value isn't there. */
  fields: FieldValues;
  /** When the card was made. */
  createdAt: string;
  /**
   * For a repeating card read with its board: the recent days it was done, in the board's time
   * zone. For an "after" card, its last few, however long ago, latest first.
   */
  doneDays: string[];
};

export type CardRepeat = Database["public"]["Enums"]["card_repeat"];

/** What to read for a card; its column's type gives its state. */
export const CARD_FIELDS =
  "id, number, column_id, title, finished_at, due_on, estimate_minutes, assignee_id, start_on, repeats, repeat_days, comes_back_on, created_at, board_columns!cards_column_id_board_id_fkey(type), card_checklist_items(done), card_labels(label_id), card_field_values(field_id, text_value, number_value, date_value, option_id, person_id)";

type CardRow = {
  id: string;
  number: number;
  column_id: string;
  title: string;
  finished_at: string | null;
  due_on: string | null;
  estimate_minutes: number | null;
  assignee_id: string | null;
  start_on: string | null;
  repeats: CardRepeat | null;
  repeat_days: number | null;
  comes_back_on: string | null;
  created_at: string;
  board_columns: { type: ColumnType };
  card_checklist_items: { done: boolean }[];
  card_labels: { label_id: string }[];
  card_field_values: FieldValueRow[];
};

/** A value sits in the column for its field's type; a ticked checkbox is a row with none of these. */
type FieldValueRow = {
  field_id: string;
  text_value: string | null;
  number_value: number | null;
  date_value: string | null;
  option_id: string | null;
  person_id: string | null;
};

export function toCard(row: CardRow): Card {
  return {
    id: row.id,
    number: row.number,
    columnId: row.column_id,
    title: row.title,
    state: cardState(row.board_columns.type),
    finishedAt: row.finished_at,
    dueOn: row.due_on,
    estimateMinutes: row.estimate_minutes,
    assigneeId: row.assignee_id,
    startOn: row.start_on,
    repeats: row.repeats,
    repeatDays: row.repeat_days,
    comesBackOn: row.comes_back_on,
    checklist: countChecklist(row.card_checklist_items),
    labelIds: row.card_labels.map((label) => label.label_id),
    fields: Object.fromEntries(row.card_field_values.map((value) => [value.field_id, fieldValue(value)])),
    createdAt: row.created_at,
    doneDays: [],
  };
}

function fieldValue(row: FieldValueRow): FieldValues[string] {
  return row.text_value ?? row.number_value ?? row.date_value ?? row.option_id ?? row.person_id ?? true;
}

function countChecklist(items: { done: boolean }[]): Card["checklist"] {
  if (items.length === 0) return null;
  return { done: items.filter((item) => item.done).length, total: items.length };
}

/**
 * Adds a card titled `title` at the foot of `columnId`. Throws the database's refusal: a blank
 * or overlong title (code 22023, written for people), or a column the person can't change
 * (the same as one that doesn't exist).
 */
export async function createCard(db: Db, columnId: string, title: string): Promise<Card> {
  const { data: id, error } = await db.rpc("create_card", {
    target_column: columnId,
    card_title: title,
  });
  if (error) throw error;
  return readCard(db, id);
}

/** A card that was just made, as its board shows it. */
export async function readCard(db: Db, cardId: string): Promise<Card> {
  const { data, error } = await db.from("cards").select(CARD_FIELDS).eq("id", cardId).single();
  if (error) throw error;
  return toCard(data);
}

/** Where a card is, for a link that asks for it: null when it is out of reach, or there is none. */
export type FoundCard = { title: string; isArchived: boolean; board: { id: string; name: string; code: string } };

export async function findCard(db: Db, cardId: string): Promise<FoundCard | null> {
  if (!isUuid(cardId)) return null;
  const { data, error } = await db
    .from("cards")
    .select("title, archived_at, boards!inner(id, name, code)")
    .eq("id", cardId)
    .maybeSingle();
  if (error) throw error;
  return data && { title: data.title, isArchived: data.archived_at !== null, board: data.boards };
}

/**
 * Makes a second card like `cardId`, just below it in its column: the same title, notes, checklist
 * with its ticks, links, labels, days, assignee and custom fields. Comments, files, history and how
 * it repeats stay with the first. Throws a card out of reach or archived (P0002).
 */
export async function duplicateCard(db: Db, cardId: string): Promise<Card> {
  const { data: id, error } = await db.rpc("duplicate_card", { target_card: cardId });
  if (error) throw error;
  return readCard(db, id);
}

export type MovedToBoard = {
  boardCode: string;
  columnId: string;
  columnName: string;
  /** The card's number on its new board. */
  number: number;
  /**
   * False when the new board has no column of the card's type, so the card went to its first to-do
   * column (or its leftmost) instead.
   */
  columnMatched: boolean;
  /** What could not come along, to tell the person. All empty when everything did. */
  leftBehind: {
    /** The names of labels the new board doesn't have. */
    labels: string[];
    /** Custom fields the new board doesn't have by that name and type, or whose value it can't take. */
    fields: { name: string; value: string }[];
    /** The name of the assignee, who isn't on the new board, or null. */
    assignee: string | null;
  };
};

/**
 * Moves a card to another board the person can edit, to the foot of the column of the same type (by
 * the same name if there is one). It keeps its notes, checklist, links, files, comments, days and
 * history. Labels are matched by name, custom fields by name and type. Throws a card or board out of
 * reach (P0002), a board the person can only view or an archived one (55000), or the card's own
 * board (22023). A move between boards has no undo: move it back.
 */
export async function moveCardToBoard(db: Db, cardId: string, boardId: string): Promise<MovedToBoard> {
  const { data, error } = await db.rpc("move_card_to_board", { target_card: cardId, target_board: boardId }).single();
  if (error) throw error;
  return {
    boardCode: data.board_code,
    columnId: data.column_id,
    columnName: data.column_name,
    number: data.card_number,
    columnMatched: data.column_matched,
    leftBehind: {
      labels: data.left_labels,
      fields: data.left_fields as { name: string; value: string }[],
      assignee: data.left_assignee,
    },
  };
}

/**
 * Moves a card to another column, or to another place in its own, in one step. Returns the
 * id of the move, for `undoLastMove`: null for a reorder within the card's column (only a change
 * of column is a move, recorded and undoable) or a drop where the card already was.
 * Throws the database's refusal: a card or column out of reach (P0002), or a column on
 * another board (22023), both written for people.
 */
export async function moveCard(
  db: Db,
  cardId: string,
  target: MoveTarget,
): Promise<{ moveId: number | null }> {
  const { data, error } = await db.rpc("move_card", {
    target_card: cardId,
    target_column: target.columnId,
    before_card: target.beforeCardId ?? undefined,
  });
  if (error) throw error;
  return { moveId: data };
}

/**
 * Sets the day a card is due ("2026-12-10"), or takes its due day off when `due` is null. The
 * card keeps the first day it was ever given. Throws the database's refusal: a card out of reach
 * or archived (P0002), written for people.
 */
export async function setCardDue(db: Db, cardId: string, due: string | null): Promise<void> {
  // The generated type has no null for an argument; the function takes one and clears the day.
  const { error } = await db.rpc("set_card_due", { target_card: cardId, due: due as string });
  if (error) throw error;
}

/** Sets a card's optional estimate in minutes, or clears it with null. */
export async function setCardEstimate(db: Db, cardId: string, minutes: number | null): Promise<void> {
  const { error } = await db.rpc("set_card_estimate", { target_card: cardId, minutes: minutes as number });
  if (error) throw error;
}

/**
 * Gives a card to `personId`, or to nobody when it's null. They must be on the card's board, as an
 * editor or a viewer; the owner and editors may assign. Throws someone who isn't on the board or a
 * card out of reach (P0002), written for people. The person is told, unless they did it themselves.
 */
export async function setCardAssignee(db: Db, cardId: string, personId: string | null): Promise<void> {
  // The generated type has no null for an argument; the function takes one and clears the person.
  const { error } = await db.rpc("set_card_assignee", { target_card: cardId, person: personId as string });
  if (error) throw error;
}

/**
 * Puts a card back where its last move took it from. Given `moveId`, undoes only that move.
 * Throws a refusal written for people (55000) when the card has moved since, its old column
 * has been removed, or it hasn't been moved.
 */
export async function undoLastMove(db: Db, cardId: string, moveId?: number): Promise<void> {
  const { error } = await db.rpc("undo_last_move", {
    target_card: cardId,
    expected_move: moveId,
  });
  if (error) throw error;
}

export type CardHistoryEntry = {
  event: Database["public"]["Enums"]["card_event"];
  /** The column the card left, as it was named then; null when it didn't come from one. */
  fromColumn: string | null;
  /** The column the card was made in or went to, as it was named then. */
  toColumn: string | null;
  /**
   * For a change of field or a focus: which field ("due_on", "start_on", "title", "assignee",
   * "minutes", "custom"). An assignee's values are the person's name as it was then, null for
   * nobody. For a move to another board: "board", with the boards' names.
   */
  field: string | null;
  /** For a custom field: its name as it was then. Its values are as a person reads them. */
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
  /** Who did it, or null once their account is gone. */
  actorId: string | null;
  /** The app that did it for them ("Claude Code"), in its own words; null when they did it here. */
  appName: string | null;
  at: string;
};

/**
 * What happened to a card, oldest first: the latest thousand things, on a card with more. Empty when
 * the person can't open its board.
 */
export async function listCardHistory(db: Db, cardId: string): Promise<CardHistoryEntry[]> {
  const { data, error } = await db
    .from("card_history")
    .select("event, from_column_name, to_column_name, field, field_name, old_value, new_value, actor_id, app_name, happened_at")
    .eq("card_id", cardId)
    .order("id", { ascending: false });
  if (error) throw error;
  return data.reverse().map((row) => ({
    event: row.event,
    fromColumn: row.from_column_name,
    toColumn: row.to_column_name,
    field: row.field,
    fieldName: row.field_name,
    oldValue: row.old_value,
    newValue: row.new_value,
    actorId: row.actor_id,
    appName: row.app_name,
    at: row.happened_at,
  }));
}

/**
 * The last thing that happened to each of `cardIds`, for telling what an app just did to a board
 * someone is looking at. A card out of reach is left out.
 */
export async function listLatestChanges(db: Db, cardIds: string[]): Promise<LatestChange[]> {
  if (cardIds.length === 0) return [];
  const { data, error } = await db
    .from("card_history")
    .select("id, card_id, event, app_name, happened_at")
    .in("card_id", cardIds)
    .order("id", { ascending: false })
    .limit(LATEST_ROWS);
  if (error) throw error;
  const latest = new Map<string, LatestChange>();
  for (const row of data) {
    if (latest.has(row.card_id)) continue;
    latest.set(row.card_id, {
      id: row.id,
      cardId: row.card_id,
      event: row.event,
      appName: row.app_name,
      at: row.happened_at,
    });
  }
  return [...latest.values()];
}

/** Enough recent rows to hold the last one of every card an app would change in one go. */
const LATEST_ROWS = 200;

/** Renames a card. Throws a blank or overlong title (22023) or a card out of reach (P0002). */
export async function renameCard(db: Db, cardId: string, title: string): Promise<void> {
  const { error } = await db.rpc("rename_card", { target_card: cardId, card_title: title });
  if (error) throw error;
}

const withoutSpacesAround = (text: string) => text.replace(/^ +| +$/g, "");

/**
 * Saves notes that were written from `startedFrom`. When someone else, or an app, has changed them
 * since, both changes are kept; `overlap` says they were to the same lines. Throws as `setCardNotes`
 * does.
 */
export async function saveCardNotes(
  db: Db,
  cardId: string,
  notes: string,
  startedFrom: string,
): Promise<{ overlap: boolean }> {
  // The database keeps notes without the spaces around them, so spaces alone are nobody's change.
  const [from, mine] = [startedFrom, notes].map(withoutSpacesAround);
  for (let tries = 0; tries < MOST_TRIES; tries++) {
    const { data, error } = await db.from("cards").select("description").eq("id", cardId).maybeSingle();
    if (error) throw error;
    const was = data?.description ?? from;
    const joined = joinNotes(from, mine, was);
    const saved = await db.rpc("replace_card_notes", { target_card: cardId, was, notes: joined.notes });
    if (saved.error) throw saved.error;
    if (saved.data) return { overlap: joined.overlap };
    // Someone else's were saved in between: join them as well.
  }
  throw new Error("The notes changed each time they were being saved.");
}

/** How often notes are joined again when someone else's are saved at the same moment. */
const MOST_TRIES = 5;

/** Replaces a card's notes. Throws overlong notes (22023) or a card out of reach (P0002). */
export async function setCardNotes(db: Db, cardId: string, notes: string): Promise<void> {
  const { error } = await db.rpc("set_card_notes", { target_card: cardId, notes });
  if (error) throw error;
}

/** Sets the day work on a card starts, or takes it off when `start` is null. */
export async function setCardStart(db: Db, cardId: string, start: string | null): Promise<void> {
  // The generated type has no null for an argument; the function takes one and clears the day.
  const { error } = await db.rpc("set_card_start", { target_card: cardId, start: start as string });
  if (error) throw error;
}

/**
 * Makes a card come back after it's done, by `rule`, or stops it when `rule` is null. "after"
 * needs `days` (1 to 365); the other rules ignore it. A card resting in Done re-plans its return.
 */
export async function setCardRepeat(
  db: Db,
  cardId: string,
  rule: CardRepeat | null,
  days?: number,
): Promise<void> {
  const { error } = await db.rpc("set_card_repeat", { target_card: cardId, rule: rule as CardRepeat, days });
  if (error) throw error;
}

/** Brings back the workspace's done repeating cards whose day has come; returns how many. */
export async function bringBackRepeatingCards(db: Db, workspaceId: string, boardId?: string): Promise<number> {
  const { data, error } = await db.rpc("bring_back_repeating_cards", {
    target_workspace: workspaceId,
    target_board: boardId,
  });
  if (error) throw error;
  return data;
}

export type ChecklistItem = { id: string; text: string; done: boolean };
export type CardLink = { id: string; url: string; title: string };

export type CardDetails = {
  notes: string;
  checklist: ChecklistItem[];
  links: CardLink[];
  files: CardFile[];
  history: CardHistoryEntry[];
};

/** What the card panel shows beyond the card's face. Null when the card is out of reach. */
export async function getCardDetails(db: Db, cardId: string): Promise<CardDetails | null> {
  const [card, items, links, files, history] = await Promise.all([
    db.from("cards").select("description").eq("id", cardId).maybeSingle(),
    db.from("card_checklist_items").select("id, text, done").eq("card_id", cardId).order("position"),
    db.from("card_links").select("id, url, title").eq("card_id", cardId).order("created_at").order("id"),
    listCardFiles(db, cardId),
    listCardHistory(db, cardId),
  ]);
  for (const result of [card, items, links]) if (result.error) throw result.error;
  if (!card.data) return null;
  return { notes: card.data.description, checklist: items.data ?? [], links: links.data ?? [], files, history };
}

/** Adds an item to the foot of a card's checklist; returns its id. */
export async function addChecklistItem(db: Db, cardId: string, text: string): Promise<string> {
  const { data, error } = await db.rpc("add_checklist_item", { target_card: cardId, item_text: text });
  if (error) throw error;
  return data;
}

export async function setChecklistItemDone(db: Db, itemId: string, done: boolean): Promise<void> {
  const { error } = await db.rpc("set_checklist_item_done", { target_item: itemId, is_done: done });
  if (error) throw error;
}

export async function removeChecklistItem(db: Db, itemId: string): Promise<void> {
  const { error } = await db.rpc("remove_checklist_item", { target_item: itemId });
  if (error) throw error;
}

/** Adds a web link to a card; returns its id. Throws one that isn't a web link (22023). */
export async function addCardLink(db: Db, cardId: string, url: string, title = ""): Promise<string> {
  const { data, error } = await db.rpc("add_card_link", { target_card: cardId, link_url: url, link_title: title });
  if (error) throw error;
  return data;
}

export async function removeCardLink(db: Db, linkId: string): Promise<void> {
  const { error } = await db.rpc("remove_card_link", { target_link: linkId });
  if (error) throw error;
}

/**
 * Moves a card to the foot of its board's first done column, or when `done` is false, its first
 * to-do column (its first column when it has none). Throws a card out of reach (P0002) or a
 * board with no done column (22023).
 */
export async function finishCard(db: Db, cardId: string, done: boolean): Promise<{ moveId: number | null }> {
  const { data: card, error } = await db.from("cards").select("board_id").eq("id", cardId).maybeSingle();
  if (error) throw error;
  if (!card) throw { code: "P0002", message: "That card doesn't exist." };
  const { data: columns, error: columnsError } = await db
    .from("board_columns")
    .select("id, type")
    .eq("board_id", card.board_id)
    .order("position");
  if (columnsError) throw columnsError;
  const target = done
    ? columns.find((column) => column.type === "done")
    : (columns.find((column) => column.type === "todo") ?? columns[0]);
  if (!target) throw { code: "22023", message: "This card's board has no Done column." };
  return moveCard(db, cardId, { columnId: target.id });
}

/** Writes `minutes` of focus on a card to its history. */
export async function logFocus(db: Db, cardId: string, minutes: number): Promise<void> {
  const { error } = await db.rpc("log_focus", { target_card: cardId, focus_minutes: minutes });
  if (error) throw error;
}

/**
 * The days ("2026-12-09") in `timeZone` on which each of `cardIds` went into a done column,
 * since `since`. Read for repeating cards, to show which days they were done. Latest first, so a
 * long history loses its oldest days and not its newest.
 */
export async function listDoneDays(
  db: Db,
  cardIds: string[],
  doneColumnIds: string[],
  since: string,
  timeZone: string,
): Promise<Map<string, string[]>> {
  const days = new Map<string, string[]>();
  if (cardIds.length === 0 || doneColumnIds.length === 0) return days;
  const { data, error } = await db
    .from("card_history")
    .select("card_id, happened_at")
    .in("card_id", cardIds)
    .in("to_column_id", doneColumnIds)
    .in("event", ["created", "moved"])
    .gte("happened_at", since)
    .order("id", { ascending: false });
  if (error) throw error;
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  for (const row of data) {
    const day = format.format(new Date(row.happened_at));
    const list = days.get(row.card_id) ?? [];
    if (!list.includes(day)) list.push(day);
    days.set(row.card_id, list);
  }
  return days;
}

/** Takes a card off its board. It keeps its column and place, for a restore. */
export async function archiveCard(db: Db, cardId: string): Promise<void> {
  const { error } = await db.rpc("archive_card", { target_card: cardId });
  if (error) throw error;
}

/** Puts an archived card back where it was. A card that isn't archived stays as it is. */
export async function restoreCard(db: Db, cardId: string): Promise<void> {
  const { error } = await db.rpc("restore_card", { target_card: cardId });
  if (error) throw error;
}

export type ArchivedCard = { id: string; title: string; columnName: string; archivedAt: string };

/** The archived cards of `boardId`, the most recently archived first. */
export async function listArchivedCards(db: Db, boardId: string): Promise<ArchivedCard[]> {
  const rows = await everyRow((from, to) =>
    db
      .from("cards")
      .select("id, title, archived_at, board_columns!cards_column_id_board_id_fkey(name)")
      .eq("board_id", boardId)
      .not("archived_at", "is", null)
      .order("archived_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    columnName: row.board_columns.name,
    archivedAt: row.archived_at as string,
  }));
}
