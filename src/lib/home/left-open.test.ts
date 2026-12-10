import { describe, expect, it } from "vitest";
import { leftOpen, leftOpenHeading } from "./left-open";

const card = (id: string, type: "todo" | "doing" | "done" | "set_aside" = "todo", dueOn: string | null = null) => ({
  id,
  title: id,
  dueOn,
  board: { name: "PhD Year 1", colour: "lavender" as const },
  column: { type },
});

describe("Still open from an earlier day", () => {
  it("offers each open card once, under the latest day it was left on, with its board and due day", () => {
    const work = [card("Ahadi", "doing", "2026-12-12"), card("Tang", "doing"), card("Read notes")];
    const open = leftOpen(
      work,
      [
        { cardId: "Ahadi", day: "2026-12-09" },
        { cardId: "Tang", day: "2026-12-09" },
        { cardId: "Ahadi", day: "2026-12-07" },
        { cardId: "Read notes", day: "2026-12-07" },
      ],
      [],
    );

    expect(open.map((o) => [o.card.id, o.day, o.meta])).toEqual([
      ["Ahadi", "2026-12-09", "PhD Year 1 · due Sat 12 Dec"],
      ["Tang", "2026-12-09", "PhD Year 1"],
      ["Read notes", "2026-12-07", "PhD Year 1"],
    ]);
  });

  it("leaves out cards that are done, set aside, out of reach, or already in today's plan", () => {
    const work = [card("Done", "done"), card("Someday", "set_aside"), card("Picked again"), card("Open")];
    const open = leftOpen(
      work,
      ["Done", "Someday", "Gone", "Picked again", "Open"].map((cardId) => ({ cardId, day: "2026-12-09" })),
      ["Picked again"],
    );

    expect(open.map((o) => o.card.id)).toEqual(["Open"]);
  });

  it("names yesterday, a weekday, or last week's same weekday, and says since when", () => {
    const today = "2026-12-10"; // a Thursday
    expect(leftOpenHeading(["2026-12-09"], today)).toEqual({
      title: "Still open from yesterday",
      hint: "Picked on Wednesday and not done yet.",
    });
    expect(leftOpenHeading(["2026-12-07"], today)).toEqual({
      title: "Still open from Monday",
      hint: "Picked on Monday and not done yet.",
    });
    expect(leftOpenHeading(["2026-12-09", "2026-12-03", "2026-12-07"], today)).toEqual({
      title: "Still open from yesterday",
      hint: "Picked since last Thursday and not done yet.",
    });
  });
});
