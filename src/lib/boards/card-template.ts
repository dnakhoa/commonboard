import type { OnBoard } from "@/lib/people/on-board";
import type { Label } from "@/server/boards";
import type { CardTemplate } from "@/server/templates";
import { type BoardField, fieldFacts } from "./fields";

/** The most card templates a board keeps (the database refuses more). */
export const MAX_TEMPLATES = 30;

/** What cards made from a template start with, in one line: "3 steps · Suppliers · Level 2 · notes". */
export function templateLine(
  template: Pick<CardTemplate, "checklist" | "labelIds" | "fields" | "notes">,
  board: { labels: Label[]; fields: BoardField[]; people: OnBoard[] },
): string {
  const { length: steps } = template.checklist;
  const facts = fieldFacts(
    board.fields,
    template.fields,
    (id) => board.people.find((person) => person.id === id)?.name,
  );
  const parts = [
    ...(steps > 0 ? [steps === 1 ? "1 step" : `${steps} steps`] : []),
    ...board.labels.filter((label) => template.labelIds.includes(label.id)).map((label) => label.name),
    ...facts.map((fact) => fact.text),
    ...(template.notes.trim() ? ["notes"] : []),
  ];
  return parts.join(" · ") || "Just a title";
}
