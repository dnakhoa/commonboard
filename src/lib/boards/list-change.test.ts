import { describe, expect, it } from "vitest";
import { type ListChange, withListChange } from "./list-change";

const list = [
  { id: "a", name: "To do" },
  { id: "b", name: "Doing" },
  { id: "c", name: "Done" },
];
const order = (change: ListChange<(typeof list)[number]>) => withListChange(list, change).map((each) => each.id).join("");

describe("withListChange", () => {
  it("sets some of one part and leaves the rest", () => {
    expect(withListChange(list, { id: "b", set: { name: "On the go" } })).toEqual([
      list[0],
      { id: "b", name: "On the go" },
      list[2],
    ]);
  });

  it("puts a part before another, or last", () => {
    expect(order({ id: "c", before: "a" })).toBe("cab");
    expect(order({ id: "a", before: "c" })).toBe("bac");
    expect(order({ id: "a", before: null })).toBe("bca");
  });

  it("puts a part last when the one it was to go before is gone", () => {
    expect(order({ id: "a", before: "x" })).toBe("bca");
  });

  it("takes a part away", () => {
    expect(order({ id: "b", gone: true })).toBe("ac");
  });

  it("changes nothing for a part that is gone already", () => {
    expect(order({ id: "x", gone: true })).toBe("abc");
    expect(order({ id: "x", before: "a" })).toBe("abc");
    expect(order({ id: "x", set: { name: "?" } })).toBe("abc");
  });
});
