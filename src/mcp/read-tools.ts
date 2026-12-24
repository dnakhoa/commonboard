// The tools that only read: what today holds, the boards, a board, a card, and search.

import { z } from "zod";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { addDays, isOverdue, longDay } from "@/lib/calendar/calendar";
import { historyText, historyWhen } from "@/lib/cards/history-text";
import { repeatText } from "@/lib/cards/repeats";
import { todaySections } from "@/lib/home/today";
import { bringBackRepeatingCards, getCardDetails, readCard as readOneCard } from "@/server/cards";
import { listMyBoards } from "@/server/boards";
import { listCardComments } from "@/server/comments";
import { readDayClosing } from "@/server/day-closings";
import { listFields } from "@/server/fields";
import { findCards, type FoundCard } from "@/server/find-cards";
import { listLeftOpenPicks, listMyDayByPart } from "@/server/my-day";
import { type BoardPerson, listBoardPeople } from "@/server/sharing";
import { listCardTemplates } from "@/server/templates";
import { describeComments, unreadForMe } from "./comments";
import { type AgentContext, cardRef, matchColumn } from "./context";
import { describeFields, describeValues } from "./fields";
import { matchPerson, namesById } from "./people";
import { tool } from "./tool";

export const COLUMN_TYPE = z
  .enum(["todo", "doing", "waiting", "done", "set_aside"])
  .describe("What a column means, whatever it is called: todo, doing, waiting, done or set_aside (parked, Someday).");

export const DAY = z.iso.date().describe('A day, like "2026-12-24".');

export const CARD = z.string().min(1).max(80).describe('A card, like "3f2a9c1b#12". Every tool that lists cards gives this as "card".');

export const BOARD = z.string().min(1).max(300).describe("A board: its name, its 8-character code, or its link.");

/** Someone's name, or a stand-in for one that isn't there to read. */
const nameOf = (names: Map<string, string>, id: string | null) => id && (names.get(id) ?? "someone");

/** The people the cards could belong to, asked for only when a card is somebody's. */
async function peopleFor(context: AgentContext, cards: FoundCard[]): Promise<BoardPerson[]> {
  if (cards.every((card) => card.assigneeId === null)) return [];
  return (await listBoardPeople(context.db)).people;
}

/** A card in a list: enough to choose it and to say it to the person. */
function brief(card: FoundCard, today: string, names: Map<string, string>) {
  return {
    card: cardRef(card.board.code, card.number),
    title: card.title,
    board: card.board.name,
    column: card.column.name,
    column_type: card.column.type,
    due: card.dueOn,
    overdue: isOverdue(card, today) || undefined,
    starts: card.startOn,
    assigned_to: nameOf(names, card.assigneeId),
    repeats: card.repeats && repeatText(card.repeats, card.repeatDays, card.dueOn),
    checklist: card.checklist && `${card.checklist.done} of ${card.checklist.total} done`,
    labels: card.labels,
  };
}

/** `cards` in the order of `ids`, skipping any that aren't there. */
function inOrder(ids: string[], cards: FoundCard[]): FoundCard[] {
  const byId = new Map(cards.map((card) => [card.id, card]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export const getToday = tool({
  name: "get_today",
  title: "What's on today",
  description:
    "What the person has planned and what needs them now, across all their boards: My Day (up to 3 cards), This evening (up to 2), cards left open from earlier days, overdue, due today, in progress, waiting, the next few to start, and what others did that the person has not read yet. Start here when asked what is on, what is next, or to plan the day.",
  input: z.object({}),
  reads: true,
  async run(context) {
    const [workspace, today] = await Promise.all([context.workspace(), context.today()]);
    await bringBackRepeatingCards(context.db, workspace.id);
    const [picks, left, closing] = await Promise.all([
      listMyDayByPart(context.db, today),
      listLeftOpenPicks(context.db, today),
      readDayClosing(context.db, today),
    ]);
    const leftIds = [...new Set(left.map((pick) => pick.cardId))];
    const [open, picked, unread] = await Promise.all([
      findCards(context.db, { columnTypes: ["todo", "doing", "waiting"], order: "board", limit: 500 }),
      findCards(context.db, { ids: [...new Set([...picks.day, ...picks.evening, ...leftIds])], limit: 100 }),
      unreadForMe(context),
    ]);
    const people = await peopleFor(context, [...open.cards, ...picked.cards]);
    const names = namesById(people);
    const list = (cards: FoundCard[]) => cards.map((card) => brief(card, today, names));
    // As on Home: what somebody else is doing or waiting on is theirs to follow.
    const sections = todaySections(open.cards, new Date(), people.find((person) => person.isMe)?.id);
    const planned = new Set([...picks.day, ...picks.evening]);

    return {
      today,
      day: longDay(today),
      time_zone: workspace.timeZone,
      day_closed: closing && { feeling: closing.feeling, line: closing.line },
      // A finished pick stays in the plan for the day: its column_type is done.
      my_day: list(inOrder(picks.day, picked.cards)),
      this_evening: list(inOrder(picks.evening, picked.cards)),
      left_open_from_earlier: list(
        inOrder(leftIds, picked.cards).filter(
          (card) => !planned.has(card.id) && card.column.type !== "done" && card.column.type !== "set_aside",
        ),
      ),
      overdue: list(open.cards.filter((card) => isOverdue(card, today))),
      due_today: list(open.cards.filter((card) => card.dueOn === today)),
      doing: list(sections.doing),
      waiting: list(sections.waiting),
      up_next: list(sections.upNext),
      more_to_do_than_shown: sections.toDoCount > sections.upNext.length || undefined,
      unread_from_others: unread,
    };
  },
});

export const listBoards = tool({
  name: "list_boards",
  title: "List boards",
  description: "Every board the person can open, with its code and link. Use the name or code with the other tools.",
  input: z.object({}),
  reads: true,
  async run(context) {
    const boards = await listMyBoards(context.db);
    return {
      boards: boards.map((board) => ({ board: board.name, code: board.code, link: context.boardUrl(board) })),
    };
  },
});

export const readBoard = tool({
  name: "read_board",
  title: "Read a board",
  description:
    "A board's columns, left to right, and the cards in each, top to bottom, with the people on it, its labels, custom fields and card templates. Done and set-aside cards are left out unless asked for. Narrow it to one column on a large board.",
  input: z.object({
    board: BOARD,
    column: z.string().max(80).optional().describe("Only this column: its name, or a type like doing."),
    include_finished: z.boolean().optional().describe("Also show the cards in done and set-aside columns."),
    limit_per_column: z.number().int().min(1).max(200).optional().describe("How many cards to show in each column. 50 unless said."),
  }),
  reads: true,
  async run(context, { board: ref, column: only, include_finished, limit_per_column = 50 }) {
    const [board, today] = await Promise.all([context.openBoard(ref), context.today()]);
    const columns = only ? [matchColumn(board.columns, only)] : board.columns;
    const labelNames = new Map(board.labels.map((label) => [label.id, label.name]));
    const [{ people }, templates] = await Promise.all([
      listBoardPeople(context.db, board.id),
      listCardTemplates(context.db, board.id),
    ]);
    const names = namesById(people);

    return {
      board: board.name,
      code: board.code,
      link: context.boardUrl(board),
      // Alone on a board there is nobody to give a card to, so nothing is said.
      people:
        people.length > 1
          ? people.map((person) => ({ name: person.name ?? person.email, role: person.role, you: person.isMe || undefined }))
          : [],
      labels: board.labels.map((label) => label.name),
      fields: describeFields(board.fields),
      templates: templates.map((template) => ({ template: template.name, card_title: template.title })),
      columns: columns.map((column) => {
        const cards = board.cards.filter((card) => card.columnId === column.id);
        const resting = column.type === "done" || column.type === "set_aside";
        const shown = resting && !include_finished && !only ? [] : cards.slice(0, limit_per_column);
        return {
          column: column.name,
          type: column.type,
          card_limit: column.limit,
          over_limit: (column.limit !== null && cards.length > column.limit) || undefined,
          cards_in_column: cards.length,
          cards: shown.map((card) => ({
            card: cardRef(board.code, card.number),
            title: card.title,
            due: card.dueOn,
            overdue: isOverdue({ dueOn: card.dueOn, column }, today) || undefined,
            starts: card.startOn,
            assigned_to: nameOf(names, card.assigneeId),
            repeats: card.repeats && repeatText(card.repeats, card.repeatDays, card.dueOn),
            checklist: card.checklist && `${card.checklist.done} of ${card.checklist.total} done`,
            labels: card.labelIds.flatMap((id) => labelNames.get(id) ?? []),
            fields: describeValues(board.fields, card.fields, names),
          })),
        };
      }),
    };
  },
});

export const searchCards = tool({
  name: "search_cards",
  title: "Search cards",
  description:
    "Finds cards across every board by words in the title or notes, column type, label, person or due day. Every condition given must match. Soonest due first. With no conditions it lists open cards.",
  input: z.object({
    text: z.string().max(200).optional().describe("Words in the card's title or notes, matched as one phrase."),
    board: BOARD.optional(),
    column_types: z.array(COLUMN_TYPE).max(5).optional().describe("Only cards in columns of these types. Open cards (todo, doing, waiting) unless said."),
    label: z.string().max(80).optional().describe("Only cards wearing this label."),
    assigned_to: z.string().max(320).optional().describe('Only cards this person is doing: "me", a name or an email.'),
    due_from: DAY.optional(),
    due_to: DAY.optional(),
    due_within_days: z.number().int().min(0).max(366).optional().describe("Due from today to this many days ahead."),
    limit: z.number().int().min(1).max(200).optional().describe("How many to return. 50 unless said."),
  }),
  reads: true,
  async run(context, input) {
    const today = await context.today();
    const board = input.board ? await context.findBoard(input.board) : undefined;
    await bringBackRepeatingCards(context.db, (await context.workspace()).id);
    const ahead = input.due_within_days;
    const doing = input.assigned_to
      ? matchPerson((await listBoardPeople(context.db, board?.id)).people, input.assigned_to)
      : undefined;
    const { cards, more } = await findCards(context.db, {
      text: input.text,
      boardId: board?.id,
      columnTypes: input.column_types?.length ? input.column_types : ["todo", "doing", "waiting"],
      label: input.label,
      assigneeId: doing?.id,
      dueFrom: input.due_from ?? (ahead === undefined ? undefined : today),
      dueTo: input.due_to ?? (ahead === undefined ? undefined : addDays(today, ahead)),
      limit: input.limit,
    });
    const names = namesById(await peopleFor(context, cards));
    return { found: cards.length, more_than_shown: more || undefined, cards: cards.map((card) => brief(card, today, names)) };
  },
});

export const readCard = tool({
  name: "read_card",
  title: "Read a card",
  description:
    "Everything on one card: notes, checklist, links, file names, dates, labels, custom fields, who is doing it, its comments and its history. Checklist items, links and comments carry the ids that update_checklist, update_links and comment_on_card take.",
  input: z.object({ card: CARD }),
  reads: true,
  async run(context, { card: ref }) {
    const row = await context.findCard(ref);
    return describeCard(context, row.id);
  },
});

/** One card in full, as read_card and the tools that change a card answer. */
export async function describeCard(context: AgentContext, cardId: string) {
  const { db } = context;
  const [{ timeZone }, today, found, details] = await Promise.all([
    context.workspace(),
    context.today(),
    findCards(db, { ids: [cardId] }),
    getCardDetails(db, cardId),
  ]);
  const card = found.cards[0];
  if (!card || !details) return { archived: true, note: "This card is archived. Restore it to work on it." };
  const [{ fields: values }, fields, { people }, threads] = await Promise.all([
    readOneCard(db, cardId),
    listFields(db, card.board.id),
    listBoardPeople(db, card.board.id),
    listCardComments(db, cardId),
  ]);
  const names = namesById(people);
  return {
    ...brief(card, today, names),
    column_means: COLUMN_TYPES[card.column.type].label,
    finished_at: card.finishedAt && historyWhen(card.finishedAt, timeZone),
    link: context.boardUrl(card.board),
    fields: describeValues(fields, values, names),
    notes: details.notes,
    checklist: details.checklist.map((item) => ({ id: item.id, text: item.text, done: item.done })),
    links: details.links.map((link) => ({ id: link.id, title: link.title, url: link.url })),
    files: details.files.map((file) => file.name),
    ...describeComments(threads, timeZone),
    history: details.history
      .slice(-20)
      .map((entry) => `${historyWhen(entry.at, timeZone)}: ${historyText(entry)}${entry.appName ? ` (by ${entry.appName})` : ""}`),
  };
}

export const READ_TOOLS = [getToday, listBoards, readBoard, searchCards, readCard];
