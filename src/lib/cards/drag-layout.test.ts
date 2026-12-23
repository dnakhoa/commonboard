import { describe, expect, it } from "vitest";
import { edgeScroll, gapAt, homeOf, type Lane, landingAt, leanAt, MOST_LEAN } from "./drag-layout";

// Two lanes side by side. Cards are 60 high with 10 between: a at 100, b at 170, c at 240.
const lanes: Lane[] = [
  {
    columnId: "todo",
    left: 0,
    right: 200,
    top: 100,
    cards: ["a", "b", "c"].map((id, i) => ({ id, top: 100 + i * 70, height: 60 })),
  },
  { columnId: "done", left: 220, right: 420, top: 100, cards: [] },
];

describe("where a held card lands", () => {
  it("is above the first card whose middle is lower than its own", () => {
    expect(landingAt(lanes, ["x"], 100, 90)).toEqual({ columnId: "todo", beforeCardId: "a" });
    expect(landingAt(lanes, ["x"], 100, 190)).toEqual({ columnId: "todo", beforeCardId: "b" });
    expect(landingAt(lanes, ["x"], 100, 400)).toEqual({ columnId: "todo", beforeCardId: null });
  });

  it("counts the cards in the hand as gone", () => {
    // With a lifted, b stands at 100 and c at 170.
    expect(landingAt(lanes, ["a"], 100, 125)).toEqual({ columnId: "todo", beforeCardId: "b" });
    expect(landingAt(lanes, ["a"], 100, 150)).toEqual({ columnId: "todo", beforeCardId: "c" });
    expect(landingAt(lanes, ["a", "b", "c"], 100, 500)).toEqual({ columnId: "todo", beforeCardId: null });
  });

  it("is in the nearest lane, and nowhere when none is near", () => {
    expect(landingAt(lanes, ["a"], 215, 120)?.columnId).toBe("done");
    expect(landingAt(lanes, ["a"], 480, 120)?.columnId).toBe("done");
    expect(landingAt(lanes, ["a"], 700, 120)).toBeNull();
    expect(landingAt([], ["a"], 0, 0)).toBeNull();
  });
});

describe("the gap", () => {
  it("stands where the card will, once the held ones are gone", () => {
    expect(gapAt(lanes, ["a"], { columnId: "todo", beforeCardId: "c" })).toEqual({ x: 0, y: 170 });
    expect(gapAt(lanes, ["a"], { columnId: "todo" })).toEqual({ x: 0, y: 240 });
    expect(gapAt(lanes, ["a"], { columnId: "done" })).toEqual({ x: 220, y: 100 });
    expect(gapAt(lanes, ["a"], { columnId: "gone" })).toBeNull();
  });

  it("starts where the card was", () => {
    const home = homeOf(lanes, ["b"], "b");
    expect(home).toEqual({ columnId: "todo", beforeCardId: "c" });
    expect(gapAt(lanes, ["b"], home!)).toEqual({ x: 0, y: 170 });
    expect(homeOf(lanes, ["b", "c"], "b")).toEqual({ columnId: "todo", beforeCardId: null });
    expect(homeOf(lanes, ["z"], "z")).toBeNull();
  });
});

describe("the lean", () => {
  it("goes with the move and stops at five degrees", () => {
    expect(leanAt(0)).toBe(0);
    expect(leanAt(320)).toBe(2);
    expect(leanAt(9000)).toBe(MOST_LEAN);
    expect(leanAt(-9000)).toBe(-MOST_LEAN);
  });
});

describe("scrolling near an edge", () => {
  it("is still in the middle and faster nearer the edge", () => {
    expect(edgeScroll(500, 0, 1000)).toBe(0);
    expect(edgeScroll(990, 0, 1000)).toBeGreaterThan(edgeScroll(940, 0, 1000));
    expect(edgeScroll(940, 0, 1000)).toBeGreaterThan(0);
    expect(edgeScroll(10, 0, 1000)).toBeLessThan(0);
    // Past the edge it goes no faster than at it.
    expect(edgeScroll(-400, 0, 1000)).toBe(edgeScroll(0, 0, 1000));
  });

  it("leaves a middle even in a small view", () => {
    expect(edgeScroll(50, 0, 100)).toBe(0);
    expect(edgeScroll(0, 0, 0)).toBe(0);
  });
});

describe("a column in groups", () => {
  // Two groups in one column: "g" with cards a and b, then "l2" with card c.
  const box = (id: string, top: number) => ({ id, top, height: 60 });
  const groups: Lane[] = [
    { columnId: "todo", group: "g", from: 90, left: 0, right: 200, top: 110, cards: [box("a", 110), box("b", 180)] },
    { columnId: "todo", group: "l2", from: 260, left: 0, right: 200, top: 280, cards: [box("c", 280)] },
  ];

  it("takes a card under the last heading above it", () => {
    expect(landingAt(groups, ["x"], 100, 20)).toEqual({ columnId: "todo", group: "g", beforeCardId: "a" });
    expect(landingAt(groups, ["x"], 100, 250)).toEqual({ columnId: "todo", group: "g", beforeCardId: null });
    expect(landingAt(groups, ["x"], 100, 270)).toEqual({ columnId: "todo", group: "l2", beforeCardId: "c" });
    expect(landingAt(groups, ["x"], 100, 400)).toEqual({ columnId: "todo", group: "l2", beforeCardId: null });
  });

  it("counts the lower group as higher up once a card above it is in the hand", () => {
    expect(landingAt(groups, ["a"], 100, 200)).toEqual({ columnId: "todo", group: "l2", beforeCardId: "c" });
    expect(gapAt(groups, ["a"], { columnId: "todo", group: "l2", beforeCardId: "c" })).toEqual({ x: 0, y: 210 });
    expect(homeOf(groups, ["b"], "b")).toEqual({ columnId: "todo", group: "g", beforeCardId: null });
  });
});
