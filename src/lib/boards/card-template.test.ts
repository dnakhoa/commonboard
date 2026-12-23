import { expect, it } from "vitest";
import { templateLine } from "./card-template";
import type { BoardField } from "./fields";

const fields: BoardField[] = [
  { id: "floor", name: "Floor", type: "choice", options: [{ id: "two", name: "Level 2", colour: "sky" }] },
  { id: "cost", name: "Cost", type: "number", options: [] },
];
const board = { labels: [{ id: "s", name: "Suppliers", colour: "mint" as const }], fields, people: [] };
const blank = { checklist: [], labelIds: [], fields: {}, notes: "" };

it("says what a template's cards start with", () => {
  const full = { checklist: ["a", "b"], labelIds: ["s"], fields: { floor: "two", cost: 4000 }, notes: "Who to ring." };
  expect(templateLine(full, board)).toBe("2 steps · Suppliers · Level 2 · Cost 4,000 · notes");
  expect(templateLine({ ...blank, checklist: ["a"] }, board)).toBe("1 step");
});

it("says so when there is only a title", () => {
  expect(templateLine({ ...blank, notes: "  " }, board)).toBe("Just a title");
});
