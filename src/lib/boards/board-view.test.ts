import { describe, expect, it } from "vitest";
import {
  chosenGrouping,
  chosenSorting,
  groupIdOf,
  groupsOf,
  groupChoices,
  sortCards,
  sortChoices,
  sortParam,
  viewChanges,
  viewQuery,
  withGroupId,
} from "./board-view";
import type { BoardField, FieldValues } from "./fields";

const field = (id: string, name: string, type: BoardField["type"], options: BoardField["options"] = []) => ({ id, name, type, options });
const floor = field("f1", "Floor", "choice", [
  { id: "g", name: "Ground", colour: "lime" },
  { id: "l2", name: "Level 2", colour: "peach" },
]);
const cost = field("f2", "Cost", "number");
const signs = field("f3", "Who signs", "person");
const fields = [floor, cost, signs, field("f4", "Notes", "text")];
const people = [
  { id: "mara", name: "Mara" },
  { id: "tom", name: "Tom" },
];
const card = (id: string, fields: FieldValues = {}, rest: { assigneeId?: string; dueOn?: string } = {}) => ({
  id,
  fields,
  assigneeId: rest.assigneeId ?? null,
  dueOn: rest.dueOn ?? null,
});

describe("what a board can be grouped and sorted by", () => {
  it("is who has the card and the due date, then the fields that fit", () => {
    expect(groupChoices(fields).map((each) => each.key)).toEqual(["who", "floor", "who-signs"]);
    expect(sortChoices(fields).map((each) => each.key)).toEqual(["due", "cost"]);
  });

  it("names a field by its id when its name is taken, blank or means something already", () => {
    const odd = [field("a", "Who", "choice"), field("b", "Floor", "choice"), field("c", "floor!", "choice"), field("d", "?", "choice")];
    expect(groupChoices(odd).map((each) => each.key)).toEqual(["who", "a", "floor", "c", "d"]);
  });

  it("comes from the link and goes back to it", () => {
    expect(chosenGrouping("floor", fields)?.field).toBe(floor);
    expect(chosenGrouping("gone", fields)).toBeNull();
    expect(chosenGrouping(null, fields)).toBeNull();
    expect(chosenSorting("cost", fields)).toMatchObject({ field: cost, down: false });
    const down = chosenSorting("-cost", fields)!;
    expect(down).toMatchObject({ field: cost, down: true });
    expect(sortParam(down)).toBe("-cost");
    expect(chosenSorting("-", fields)).toBeNull();
    expect(chosenSorting(null, fields)).toBeNull();
  });
});

describe("groups", () => {
  it("are the choices in their order, then the cards with none", () => {
    const by = chosenGrouping("floor", fields)!;
    expect(groupsOf(by, people, []).map((group) => group.name)).toEqual(["Ground", "Level 2", "No floor"]);
    expect(groupIdOf(card("a", { f1: "l2" }), by)).toBe("l2");
    expect(groupIdOf(card("a"), by)).toBe("");
  });

  it("are the people, with someone who left while they still have a card", () => {
    const by = chosenGrouping("who", fields)!;
    const cards = [card("a", {}, { assigneeId: "gone" }), card("b", {}, { assigneeId: "tom" })];
    expect(groupsOf(by, people, cards).map((group) => group.id)).toEqual(["mara", "tom", "gone", ""]);
  });

  it("change what the card has", () => {
    const by = chosenGrouping("floor", fields)!;
    const one = card("a", { f1: "g", f2: 4 });
    expect(withGroupId(one, by, "l2").fields).toEqual({ f1: "l2", f2: 4 });
    expect(withGroupId(one, by, "").fields).toEqual({ f2: 4 });
    expect(withGroupId(one, chosenGrouping("who", fields)!, "tom").assigneeId).toBe("tom");
  });
});

describe("sorting", () => {
  const cards = [card("none"), card("ten", { f2: 10 }), card("two", { f2: 2 }), card("ten too", { f2: 10 })];
  const ids = (param: string | null) => sortCards(cards, chosenSorting(param, fields)).map((each) => each.id);

  it("goes by number, not by spelling, and leaves the empty ones last both ways", () => {
    expect(ids("cost")).toEqual(["two", "ten", "ten too", "none"]);
    expect(ids("-cost")).toEqual(["ten", "ten too", "two", "none"]);
    expect(ids(null)).toEqual(["none", "ten", "two", "ten too"]);
  });

  it("goes by day", () => {
    const days = [card("b", {}, { dueOn: "2026-12-30" }), card("c"), card("a", {}, { dueOn: "2026-12-04" })];
    expect(sortCards(days, chosenSorting("due", [])).map((each) => each.id)).toEqual(["a", "b", "c"]);
  });
});

describe("a saved view", () => {
  it("keeps only what makes the view, in one order", () => {
    expect(viewQuery(new URLSearchParams("sort=-cost&card=x&group=floor&from=2026-12-01"))).toBe("group=floor&sort=-cost");
    expect(viewQuery(new URLSearchParams("card=x"))).toBe("");
  });

  it("clears what it doesn't say", () => {
    expect(viewChanges("group=floor")).toEqual({ view: null, label: null, group: "floor", sort: null });
  });
});
