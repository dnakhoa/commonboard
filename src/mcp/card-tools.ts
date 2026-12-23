// The tools that make and change cards. Each answers with the card as it now stands, so the agent
// reports what happened and not what it asked for. Nothing here deletes a card: archiving can be
// undone, and so can a move.

import { z } from "zod";
import { AFTER_DAYS } from "@/lib/cards/repeats";
import { isRefusal } from "@/lib/supabase/refusal";
import {
  addCardLink,
  addChecklistItem,
  archiveCard,
  createCard,
  finishCard,
  moveCard,
  removeCardLink,
  removeChecklistItem,
  renameCard,
  restoreCard,
  setCardAssignee,
  setCardDue,
  setCardNotes,
  setCardRepeat,
  setCardStart,
  setChecklistItemDone,
  undoLastMove,
} from "@/server/cards";
import { listFields } from "@/server/fields";
import { addCardLabel, removeCardLabel } from "@/server/labels";
import { pickForMyDay } from "@/server/my-day";
import { listBoardPeople } from "@/server/sharing";
import { createCardFromTemplate, listCardTemplates } from "@/server/templates";
import { type AgentContext, type CardRow, matchColumn, refuse } from "./context";
import { setFieldByName } from "./fields";
import { matchPerson } from "./people";
import { BOARD, CARD, DAY, describeCard } from "./read-tools";
import { tool } from "./tool";

const TITLE = z.string().min(1).max(200);
const NOTES = z.string().max(20_000);
const NOTES_READ_AS =
  "Light Markdown: # headings, - lists, - [ ] to-dos, **bold**, `code`, > quotes and [links](https://…). No tables, pictures or HTML.";
const ITEM = z.string().min(1).max(200);
const LABEL = z.string().min(1).max(80);
const PERSON = z.string().min(1).max(320);
const FIELD_VALUES = z.record(
  z.string().min(1).max(40),
  z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]),
);

/** The board's columns, for finding one by name. */
async function columnsOf(context: AgentContext, card: CardRow) {
  return (await context.openBoard(card.board.code)).columns;
}

/** A card that can be worked on: an archived one has to come back first. */
async function openCard(context: AgentContext, ref: string): Promise<CardRow> {
  const card = await context.findCard(ref);
  if (card.archived) throw refuse(`"${card.title}" is archived. Restore it first with archive_card.`);
  return card;
}

/**
 * Runs `steps` in order on a card that now exists. A step the database refuses becomes a note and
 * the rest still run, because undoing half of them would surprise the person more.
 */
async function each(steps: { what: string; run: () => Promise<unknown> }[]): Promise<string[]> {
  const notes: string[] = [];
  for (const { what, run } of steps) {
    try {
      await run();
    } catch (error) {
      if (!isRefusal(error)) throw error;
      notes.push(`${what}: ${error.message}`);
    }
  }
  return notes;
}

/** Gives a card to the person on its board that `who` names, or to nobody. */
async function assign(context: AgentContext, card: { id: string; boardId: string }, who: string | null): Promise<void> {
  const person = who === null ? null : matchPerson((await listBoardPeople(context.db, card.boardId)).people, who);
  await setCardAssignee(context.db, card.id, person?.id ?? null);
}

/** Makes a card from the board's template of this name. */
async function fromTemplate(context: AgentContext, boardId: string, name: string, made: { columnId: string; title: string }) {
  const templates = await listCardTemplates(context.db, boardId);
  const template = templates.find((each) => each.name.toLowerCase() === name.trim().toLowerCase());
  if (template) return createCardFromTemplate(context.db, template.id, made);
  throw refuse(
    templates.length === 0
      ? "The board has no card templates. Its owner makes them in CommonBoard."
      : `There's no template called "${name}". The templates are: ${templates.map((each) => each.name).join(", ")}.`,
  );
}

export const addCard = tool({
  name: "add_card",
  title: "Add a card",
  description:
    "Adds one card to a board, with anything known about it. It goes to the foot of the board's first to-do column unless a column is named. Search first if the card may already exist.",
  input: z.object({
    board: BOARD,
    title: TITLE.describe('What to do, short and in the person\'s words: "Order potting mix".'),
    column: z.string().max(80).optional().describe("The column's name, or a type like doing."),
    notes: NOTES.optional().describe(NOTES_READ_AS),
    due: DAY.optional().describe('The last day it can be done, like "2026-12-24". "Before Sunday" is Saturday.'),
    starts: DAY.optional().describe("The day work on it starts."),
    checklist: z.array(ITEM).max(50).optional(),
    links: z.array(z.string().max(2000)).max(30).optional().describe("Web addresses or DOIs."),
    labels: z.array(LABEL).max(20).optional().describe("Label names. A name the board doesn't have yet is made."),
    assign_to: PERSON.optional().describe('Who does it: "me", or the name or email of someone on the board.'),
    fields: FIELD_VALUES.optional().describe("Custom fields by name. A choice or a person goes by name."),
    template: z.string().min(1).max(80).optional().describe("Start from the board's card template of this name. What else is given is added to it. When read_board gives the template a card_title, build the title on it."),
    plan_for: z.enum(["my_day", "this_evening"]).optional().describe("Also put it in today's plan."),
  }),
  async run(context, input) {
    const board = await context.openBoard(input.board);
    const column = input.column
      ? matchColumn(board.columns, input.column)
      : (board.columns.find((each) => each.type === "todo") ?? board.columns[0]);
    const { db } = context;
    const card = input.template
      ? await fromTemplate(context, board.id, input.template, { columnId: column.id, title: input.title })
      : await createCard(db, column.id, input.title);
    const made = { id: card.id, boardId: board.id };

    const { notes, due, starts, assign_to, plan_for } = input;
    const could_not = await each([
      ...(notes ? [{ what: "Notes", run: () => setCardNotes(db, card.id, notes) }] : []),
      ...(due ? [{ what: "Due day", run: () => setCardDue(db, card.id, due) }] : []),
      ...(starts ? [{ what: "Start day", run: () => setCardStart(db, card.id, starts) }] : []),
      ...(input.checklist ?? []).map((text) => ({
        what: `Checklist item "${text}"`,
        run: () => addChecklistItem(db, card.id, text),
      })),
      ...(input.links ?? []).map((url) => ({ what: `Link ${url}`, run: () => addCardLink(db, card.id, url) })),
      ...(input.labels ?? []).map((name) => ({
        what: `Label "${name}"`,
        run: () => addCardLabel(db, card.id, { name }),
      })),
      ...(assign_to ? [{ what: "Assigning", run: () => assign(context, made, assign_to) }] : []),
      ...Object.entries(input.fields ?? {}).map(([name, value]) => ({
        what: `Field "${name}"`,
        run: () => setFieldByName(db, made, board.fields, name, value),
      })),
      ...(plan_for
        ? [
            {
              what: plan_for === "my_day" ? "My Day" : "This evening",
              run: () => pickForMyDay(db, card.id, { part: plan_for === "my_day" ? "day" : "evening" }),
            },
          ]
        : []),
    ]);
    return { added: await describeCard(context, card.id), could_not };
  },
});

export const updateCard = tool({
  name: "update_card",
  title: "Change a card",
  description:
    "Changes a card's title, notes, dates, repeat, labels, custom fields or who is doing it. Only what is given changes; null clears a date, the repeat, a field or the person. Notes are replaced whole, so read the card first and keep what should stay, or use add_to_notes.",
  input: z.object({
    card: CARD,
    title: TITLE.optional(),
    notes: NOTES.optional().describe(`Replaces all the notes. ${NOTES_READ_AS}`),
    add_to_notes: NOTES.optional().describe("Added on a new line under the notes already there."),
    due: DAY.nullable().optional(),
    starts: DAY.nullable().optional(),
    repeats: z
      .union([
        z.enum(["daily", "weekdays", "weekly"]),
        z.object({ days_after_done: z.number().int().min(AFTER_DAYS.min).max(AFTER_DAYS.max) }),
      ])
      .nullable()
      .optional()
      .describe("How the card comes back once it is done. Its due day moves on each time: weekly with a Friday due day is every Friday."),
    add_labels: z.array(LABEL).max(20).optional(),
    remove_labels: z.array(LABEL).max(20).optional(),
    assign_to: PERSON.nullable().optional().describe('Who does it: "me", or the name or email of someone on the board, who is told.'),
    fields: FIELD_VALUES.optional().describe("Custom fields to set, by name. A choice or a person goes by name."),
  }),
  async run(context, input) {
    const { db } = context;
    const card = await openCard(context, input.card);
    if (input.notes !== undefined && input.add_to_notes !== undefined) {
      throw refuse("Give notes to replace them, or add_to_notes to add to them, not both.");
    }
    const { title, notes, add_to_notes, due, starts, repeats, assign_to } = input;
    const here = { id: card.id, boardId: card.board.id };
    const boardFields = input.fields ? await listFields(db, card.board.id) : [];

    const could_not = await each([
      ...(title !== undefined ? [{ what: "Title", run: () => renameCard(db, card.id, title) }] : []),
      ...(notes !== undefined ? [{ what: "Notes", run: () => setCardNotes(db, card.id, notes) }] : []),
      ...(add_to_notes ? [{ what: "Notes", run: () => addToNotes(context, card.id, add_to_notes) }] : []),
      ...(due !== undefined ? [{ what: "Due day", run: () => setCardDue(db, card.id, due) }] : []),
      ...(starts !== undefined ? [{ what: "Start day", run: () => setCardStart(db, card.id, starts) }] : []),
      ...(repeats !== undefined
        ? [
            {
              what: "Repeat",
              run: () =>
                repeats !== null && typeof repeats === "object"
                  ? setCardRepeat(db, card.id, "after", repeats.days_after_done)
                  : setCardRepeat(db, card.id, repeats),
            },
          ]
        : []),
      ...(input.add_labels ?? []).map((name) => ({
        what: `Label "${name}"`,
        run: () => addCardLabel(db, card.id, { name }),
      })),
      ...(input.remove_labels ?? []).map((name) => ({
        what: `Label "${name}"`,
        run: () => takeOffLabel(context, card, name),
      })),
      ...(assign_to !== undefined ? [{ what: "Assigning", run: () => assign(context, here, assign_to) }] : []),
      ...Object.entries(input.fields ?? {}).map(([name, value]) => ({
        what: `Field "${name}"`,
        run: () => setFieldByName(db, here, boardFields, name, value),
      })),
    ]);
    return { now: await describeCard(context, card.id), could_not };
  },
});

async function addToNotes(context: AgentContext, cardId: string, more: string): Promise<void> {
  const { data, error } = await context.db.from("cards").select("description").eq("id", cardId).single();
  if (error) throw error;
  await setCardNotes(context.db, cardId, data.description ? `${data.description}\n${more}` : more);
}

async function takeOffLabel(context: AgentContext, card: CardRow, name: string): Promise<void> {
  const { labels } = await context.openBoard(card.board.code);
  const label = labels.find((each) => each.name.toLowerCase() === name.trim().toLowerCase());
  if (!label) throw refuse("The board has no label by that name.");
  await removeCardLabel(context.db, card.id, label.id);
}

export const moveCardTool = tool({
  name: "move_card",
  title: "Move a card",
  description:
    "Moves a card to another column on its board, to the foot of it, or right above another card. A card's status is its column, so this is how one is started, parked or reopened. To finish one, finish_card finds the done column for you.",
  input: z.object({
    card: CARD,
    to_column: z.string().min(1).max(80).describe("The column's name, or a type like doing."),
    above: CARD.optional().describe("Put it right above this card, which is in that column."),
  }),
  async run(context, { card: ref, to_column, above }) {
    const card = await openCard(context, ref);
    const column = matchColumn(await columnsOf(context, card), to_column);
    const next = above ? await openCard(context, above) : null;
    if (next && next.columnId !== column.id) throw refuse(`"${next.title}" isn't in ${column.name}.`);
    const { moveId } = await moveCard(context.db, card.id, { columnId: column.id, beforeCardId: next?.id });
    return { now: await describeCard(context, card.id), undo_with: moveId };
  },
});

export const finishCardTool = tool({
  name: "finish_card",
  title: "Finish or reopen a card",
  description: "Moves a card to its board's done column, or with done false back to its first to-do column.",
  input: z.object({ card: CARD, done: z.boolean().optional().describe("True unless said.") }),
  async run(context, { card: ref, done = true }) {
    const card = await openCard(context, ref);
    const { moveId } = await finishCard(context.db, card.id, done);
    return { now: await describeCard(context, card.id), undo_with: moveId };
  },
});

export const undoMove = tool({
  name: "undo_move",
  title: "Undo a move",
  description:
    "Puts a card back where its last move took it from. Pass the undo_with a move answered with, so only that move is undone: it is refused if the card has moved since.",
  input: z.object({ card: CARD, undo_with: z.number().int().optional() }),
  async run(context, { card: ref, undo_with }) {
    const card = await openCard(context, ref);
    await undoLastMove(context.db, card.id, undo_with);
    return { now: await describeCard(context, card.id) };
  },
});

export const updateChecklist = tool({
  name: "update_checklist",
  title: "Change a checklist",
  description: "Adds, ticks, unticks or removes items on a card's checklist. Items are named by the ids read_card gives.",
  input: z.object({
    card: CARD,
    add: z.array(ITEM).max(50).optional(),
    tick: z.array(z.uuid()).max(50).optional(),
    untick: z.array(z.uuid()).max(50).optional(),
    remove: z.array(z.uuid()).max(50).optional(),
  }),
  async run(context, { card: ref, add = [], tick = [], untick = [], remove = [] }) {
    const { db } = context;
    const card = await openCard(context, ref);
    await onThisCard(context, "card_checklist_items", card, [...tick, ...untick, ...remove]);
    const could_not = await each([
      ...tick.map((id) => ({ what: "Tick", run: () => setChecklistItemDone(db, id, true) })),
      ...untick.map((id) => ({ what: "Untick", run: () => setChecklistItemDone(db, id, false) })),
      ...remove.map((id) => ({ what: "Remove", run: () => removeChecklistItem(db, id) })),
      ...add.map((text) => ({ what: `"${text}"`, run: () => addChecklistItem(db, card.id, text) })),
    ]);
    return { now: await describeCard(context, card.id), could_not };
  },
});

export const updateLinks = tool({
  name: "update_links",
  title: "Change a card's links",
  description: "Adds web links (or DOIs) to a card, or removes ones it has by the ids read_card gives.",
  input: z.object({
    card: CARD,
    add: z
      .array(z.object({ url: z.string().min(1).max(2000), title: z.string().max(200).optional() }))
      .max(30)
      .optional(),
    remove: z.array(z.uuid()).max(30).optional(),
  }),
  async run(context, { card: ref, add = [], remove = [] }) {
    const { db } = context;
    const card = await openCard(context, ref);
    await onThisCard(context, "card_links", card, remove);
    const could_not = await each([
      ...remove.map((id) => ({ what: "Remove", run: () => removeCardLink(db, id) })),
      ...add.map(({ url, title }) => ({ what: url, run: () => addCardLink(db, card.id, url, title) })),
    ]);
    return { now: await describeCard(context, card.id), could_not };
  },
});

/** Refuses ids that aren't on `card`, so a mixed-up id never changes another card. */
async function onThisCard(
  context: AgentContext,
  table: "card_checklist_items" | "card_links",
  card: CardRow,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const { data, error } = await context.db.from(table).select("id").eq("card_id", card.id).in("id", ids);
  if (error) throw error;
  const known = new Set(data.map((row) => row.id));
  const stray = ids.filter((id) => !known.has(id.toLowerCase()));
  if (stray.length > 0) throw refuse(`Not on this card: ${stray.join(", ")}. Read the card for its ids. Nothing was changed.`);
}

export const archiveCardTool = tool({
  name: "archive_card",
  title: "Archive or restore a card",
  description:
    "Takes a card off its board without deleting it, or with archived false puts it back where it was. Finished work belongs in the done column; archive what shouldn't be on the board at all, and only when the person asks.",
  input: z.object({ card: CARD, archived: z.boolean().optional().describe("True unless said.") }),
  repeatable: true,
  async run(context, { card: ref, archived = true }) {
    const card = await context.findCard(ref);
    if (archived) {
      await archiveCard(context.db, card.id);
      return { archived: card.title, card: card.ref, board: card.board.name };
    }
    await restoreCard(context.db, card.id);
    return { now: await describeCard(context, card.id) };
  },
});

export const CARD_TOOLS = [
  addCard,
  updateCard,
  moveCardTool,
  finishCardTool,
  undoMove,
  updateChecklist,
  updateLinks,
  archiveCardTool,
];
