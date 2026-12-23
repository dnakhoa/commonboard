// What a move to another board would do to a card, worked out before it happens, because that move
// has no undo. The database decides (move_card_to_board); this follows the same rules, so what the
// person reads first is what they get.

import type { BoardColour } from "@/lib/boards/colours";
import { type BoardField, type FieldValue, fieldValueText, numberText } from "@/lib/boards/fields";
import type { OnBoard } from "@/lib/people/on-board";
import type { BoardSummary, Column, Label } from "@/server/boards";
import type { Card } from "@/server/cards";

/** What a card is matched against on a board: its columns, labels, fields and people. */
export type BoardMakeup = {
  columns: Pick<Column, "id" | "name" | "type">[];
  labels: Label[];
  fields: BoardField[];
  people: OnBoard[];
};

/** A board a card can go to. */
export type MoveTargetBoard = BoardSummary & BoardMakeup;

export type MovePreview = {
  /** The column the card lands in, at its end; null on a board with no columns. */
  lands: { id: string; name: string } | null;
  /** False when the board has no column of the card's kind, so it goes to the first to-do one. */
  matched: boolean;
  /** What the other board has no place for. */
  stays: { kind: "label" | "field" | "person"; key: string; text: string; colour?: BoardColour }[];
  /** Who stops seeing the card, because they aren't on the other board. */
  losing: OnBoard[];
  /** Everyone else who will see it. */
  gaining: OnBoard[];
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function previewMove(
  card: Pick<Card, "columnId" | "labelIds" | "fields" | "assigneeId">,
  from: BoardMakeup,
  to: BoardMakeup,
): MovePreview {
  const was = from.columns.find((column) => column.id === card.columnId);
  const alike = to.columns.filter((column) => column.type === was?.type);
  const match = alike.find((column) => same(column.name, was?.name ?? "")) ?? alike[0];
  const lands = match ?? to.columns.find((column) => column.type === "todo") ?? to.columns[0];

  const stays: MovePreview["stays"] = [];
  for (const label of from.labels) {
    if (!card.labelIds.includes(label.id) || to.labels.some((there) => same(there.name, label.name))) continue;
    stays.push({ kind: "label", key: label.id, text: label.name, colour: label.colour });
  }
  for (const field of from.fields) {
    const value = card.fields[field.id];
    if (value === undefined || comesAlong(field, value, to)) continue;
    const text = fieldValueText(field, value, (id) => from.people.find((person) => person.id === id)?.name);
    const said = field.type === "number" ? numberText(Number(value)) : text;
    const words = said && field.type !== "checkbox" ? `${field.name}: ${said}` : field.name;
    stays.push({ kind: "field", key: field.id, text: words });
  }
  const assignee = from.people.find((person) => person.id === card.assigneeId);
  const isOn = (person: OnBoard, board: BoardMakeup) => board.people.some((other) => other.id === person.id);
  if (assignee && !isOn(assignee, to)) {
    stays.push({ kind: "person", key: assignee.id, text: `With ${assignee.isMe ? "you" : assignee.name}` });
  }

  return {
    lands: lands ? { id: lands.id, name: lands.name } : null,
    matched: match !== undefined,
    stays,
    losing: from.people.filter((person) => !person.isMe && !isOn(person, to)),
    gaining: to.people.filter((person) => !person.isMe),
  };
}

/** Whether a field's value has somewhere to go: a field of that name and type that can hold it. */
function comesAlong(field: BoardField, value: FieldValue, to: BoardMakeup): boolean {
  const there = to.fields.find((other) => other.type === field.type && same(other.name, field.name));
  if (!there) return false;
  if (field.type === "person") return to.people.some((person) => person.id === value);
  if (field.type !== "choice") return true;
  const choice = field.options.find((option) => option.id === value);
  return choice !== undefined && there.options.some((option) => same(option.name, choice.name));
}
