// How a board is looked at: which cards show, how the cards in a column are grouped, and what they
// are sorted by. All of it lives in the board's link (?label=…&due=late&group=floor&sort=-cost), so a
// view can be shared, comes back on reload, and can be saved under a name.

import { addDays, mondayOf } from "@/lib/calendar/calendar";
import type { BoardColour } from "./colours";
import { cardState, type ColumnType } from "./column-types";
import { type BoardField, type FieldValues, withFieldValue } from "./fields";
import { labelSlug } from "./labels";

type Viewed = { assigneeId: string | null; dueOn: string | null; fields: FieldValues };

/**
 * What a view shows only, besides labels. "Mine" is whoever is looking, so a view that is shared or
 * kept shows each person their own. "week" is this week up to Sunday, and anything already late.
 */
export type Only = { mine: boolean; due: "late" | "week" | null };

export function chosenOnly(search: { get(key: string): string | null }): Only {
  const due = search.get("due");
  return { mine: search.get("who") === "me", due: due === "late" || due === "week" ? due : null };
}

/** What to change in a link so that it shows every card. */
export const EVERY_CARD = { label: null, who: null, due: null };

/** What a board says when a view leaves it with no card at all. `byLabel` when it shows only some labels too. */
export function noneText({ mine, due }: Only, byLabel: boolean): string {
  if (byLabel) return "No cards match this view.";
  if (!due) return "None of these cards are yours.";
  return `${mine ? "None of yours are" : "Nothing on this board is"} ${due === "late" ? "late" : "late or due this week"}.`;
}

/** Whether a card in a column of `type` is one of those. Only open cards are late, or due. */
export function isOneOf(
  { mine, due }: Only,
  card: Pick<Viewed, "assigneeId" | "dueOn">,
  type: ColumnType,
  { me, today }: { me: string | null; today: string },
): boolean {
  if (mine && (me === null || card.assigneeId !== me)) return false;
  if (!due) return true;
  const before = due === "late" ? today : addDays(mondayOf(today), 7);
  return cardState(type) === "open" && card.dueOn !== null && card.dueOn < before;
}

/** What cards can be grouped by: who has them (no `field`), or a choice or person field. */
export type Grouping = { key: string; name: string; field: BoardField | null };

/** What cards can be sorted by: the day they are due (no `field`), or a number or date field. */
export type SortChoice = { key: string; name: string; field: BoardField | null };
export type Sorting = SortChoice & { down: boolean };

/** One heading in a column. Its `id` is what its cards have: an option's or person's id, "" for none. */
export type CardGroup = { id: string; name: string; colour?: BoardColour; isPerson?: boolean };

const WHO = "who";
const DUE = "due";

/** A field's name in a link: its slug, or its id where that is blank, taken or already means something. */
function fieldKey(field: BoardField, fields: readonly BoardField[]): string {
  const slug = labelSlug(field.name);
  const first = fields.find((each) => labelSlug(each.name) === slug);
  return !slug || slug === WHO || slug === DUE || first?.id !== field.id ? field.id : slug;
}

const choicesOf = (fields: readonly BoardField[], types: BoardField["type"][]) =>
  fields.filter((field) => types.includes(field.type)).map((field) => ({ key: fieldKey(field, fields), name: field.name, field }));

export function groupChoices(fields: readonly BoardField[]): Grouping[] {
  return [{ key: WHO, name: "Who has it", field: null }, ...choicesOf(fields, ["choice", "person"])];
}

export function sortChoices(fields: readonly BoardField[]): SortChoice[] {
  return [{ key: DUE, name: "Due date", field: null }, ...choicesOf(fields, ["number", "date"])];
}

/** The grouping the link's `group` value names, or null when there is none by that name. */
export function chosenGrouping(param: string | null, fields: readonly BoardField[]): Grouping | null {
  return groupChoices(fields).find((choice) => choice.key === param) ?? null;
}

/** The sorting the link's `sort` value names: "cost" from the lowest, "-cost" from the highest. */
export function chosenSorting(param: string | null, fields: readonly BoardField[]): Sorting | null {
  const down = param?.startsWith("-") ?? false;
  const choice = sortChoices(fields).find(({ key }) => key === (down ? param!.slice(1) : param));
  return choice ? { ...choice, down } : null;
}

export function sortParam({ key, down }: Pick<Sorting, "key" | "down">): string {
  return down ? `-${key}` : key;
}

/** The id of the group a card is in: what it has for the field, or who has it. "" for nothing. */
export function groupIdOf(card: Viewed, { field }: Grouping): string {
  return field ? String(card.fields[field.id] ?? "") : (card.assigneeId ?? "");
}

/** The card as it would be in the group. */
export function withGroupId<T extends Viewed>(card: T, { field }: Grouping, groupId: string): T {
  return field
    ? { ...card, fields: withFieldValue(card.fields, field.id, groupId) }
    : { ...card, assigneeId: groupId || null };
}

/**
 * The headings, in order: the field's choices, or the board's people, then anyone who has left the
 * board but still has a card, then the cards with nothing set.
 */
export function groupsOf(
  grouping: Grouping,
  people: readonly { id: string; name: string }[],
  cards: readonly Viewed[],
): CardGroup[] {
  const { field } = grouping;
  if (field?.type === "choice") {
    return [...field.options, { id: "", name: `No ${field.name.charAt(0).toLowerCase()}${field.name.slice(1)}` }];
  }
  const here = people.map(({ id, name }) => ({ id, name, isPerson: true }));
  const left = new Set(cards.map((card) => groupIdOf(card, grouping)).filter((id) => id && !people.some((each) => each.id === id)));
  return [
    ...here,
    ...Array.from(left, (id) => ({ id, name: "Someone who has left", isPerson: true })),
    { id: "", name: "Nobody" },
  ];
}

function sortValue(card: Viewed, { field }: SortChoice): string | number | null {
  const value = field ? card.fields[field.id] : card.dueOn;
  return typeof value === "string" || typeof value === "number" ? value : null;
}

/** Under 0 when `a` comes first. A card with nothing to sort by comes last, whichever way it goes. */
export function compareCards(a: Viewed, b: Viewed, sorting: Sorting): number {
  const [x, y] = [sortValue(a, sorting), sortValue(b, sorting)];
  if (x === y) return 0;
  if (x === null) return 1;
  if (y === null) return -1;
  return (x < y ? -1 : 1) * (sorting.down ? -1 : 1);
}

/** The cards in the sorting's order; those that tie keep the board's. */
export function sortCards<T extends Viewed>(cards: T[], sorting: Sorting | null): T[] {
  return sorting ? cards.toSorted((a, b) => compareCards(a, b, sorting)) : cards;
}

/** The parts of a board's link that say how it is looked at. The open card and the like are not. */
const VIEW_KEYS = ["view", "label", "who", "due", "group", "sort"] as const;

/** A link's view as it is saved: only what makes the view, always in the same order. */
export function viewQuery(search: { get(key: string): string | null }): string {
  const kept = new URLSearchParams();
  for (const key of VIEW_KEYS) {
    const value = search.get(key);
    if (value) kept.set(key, value);
  }
  return kept.toString();
}

/** What to change in a link to show a saved view: each part it has, and null for each it doesn't. */
export function viewChanges(query: string): Record<string, string | null> {
  const saved = new URLSearchParams(query);
  return Object.fromEntries(VIEW_KEYS.map((key) => [key, saved.get(key)]));
}
