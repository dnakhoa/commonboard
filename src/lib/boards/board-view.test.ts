import { describe, expect, it } from "vitest";
import {
  chosenGrouping,
  chosenOnly,
  chosenSorting,
  groupIdOf,
  groupsOf,
  groupChoices,
  isOneOf,
  noneText,
  sortCards,
  sortChoices,
  sortParam,
  viewChanges,
  viewQuery,
  withGroupId,
} from "./board-view";
import type { ColumnType } from "./column-types";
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

describe("showing only some cards", () => {
  const thursday = { me: "mara", today: "2026-12-24" };
  const shows = (link: string, type: ColumnType, at: { assigneeId?: string; dueOn?: string }, who = thursday) =>
    isOneOf(chosenOnly(new URLSearchParams(link)), { assigneeId: null, dueOn: null, ...at }, type, who);

  it("shows every card when the link asks for nothing it knows", () => {
    expect(shows("", "todo", {})).toBe(true);
    expect(shows("who=tom&due=someday", "todo", {})).toBe(true);
  });

  it("shows whoever is looking their own", () => {
    expect(shows("who=me", "done", { assigneeId: "mara" })).toBe(true);
    expect(shows("who=me", "todo", { assigneeId: "tom" })).toBe(false);
    expect(shows("who=me", "todo", {})).toBe(false);
  });

  it("counts a card late from the day after, while it is open", () => {
    expect(shows("due=late", "doing", { dueOn: "2026-12-23" })).toBe(true);
    expect(shows("due=late", "doing", { dueOn: "2026-12-24" })).toBe(false);
    expect(shows("due=late", "done", { dueOn: "2026-12-23" })).toBe(false);
    expect(shows("due=late", "set_aside", { dueOn: "2026-12-23" })).toBe(false);
    expect(shows("due=late", "todo", {})).toBe(false);
  });

  it("goes up to Sunday for this week, with what is already late", () => {
    expect(shows("due=week", "todo", { dueOn: "2026-12-27" })).toBe(true);
    expect(shows("due=week", "todo", { dueOn: "2026-12-28" })).toBe(false);
    expect(shows("due=week", "todo", { dueOn: "2026-11-02" })).toBe(true);
    expect(shows("due=week", "todo", { dueOn: "2026-12-27" }, { me: "mara", today: "2026-12-27" })).toBe(true);
  });

  it("says what there is none of", () => {
    const says = (link: string, byLabel = false) => noneText(chosenOnly(new URLSearchParams(link)), byLabel);
    expect(says("due=late")).toBe("Nothing on this board is late.");
    expect(says("due=week")).toBe("Nothing on this board is late or due this week.");
    expect(says("who=me")).toBe("None of these cards are yours.");
    expect(says("who=me&due=late")).toBe("None of yours are late.");
    expect(says("due=late", true)).toBe("No cards match this view.");
  });

  it("asks for both at once", () => {
    expect(shows("who=me&due=late", "todo", { assigneeId: "mara", dueOn: "2026-12-01" })).toBe(true);
    expect(shows("who=me&due=late", "todo", { assigneeId: "tom", dueOn: "2026-12-01" })).toBe(false);
  });
});

describe("a saved view", () => {
  it("keeps only what makes the view, in one order", () => {
    expect(viewQuery(new URLSearchParams("sort=-cost&card=x&group=floor&from=2026-12-01"))).toBe("group=floor&sort=-cost");
    expect(viewQuery(new URLSearchParams("card=x"))).toBe("");
  });

  it("clears what it doesn't say", () => {
    expect(viewChanges("group=floor")).toEqual({ view: null, label: null, who: null, due: null, group: "floor", sort: null });
  });
});
