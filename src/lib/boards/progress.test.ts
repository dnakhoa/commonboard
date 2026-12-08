import { describe, expect, it } from "vitest";
import { boardProgress } from "./progress";

const of = (...types: ("todo" | "doing" | "waiting" | "done" | "set_aside")[]) => types.map((type) => ({ type }));

describe("how a board's cards stand", () => {
  it("counts cards by what their column means, in the order work flows", () => {
    const progress = boardProgress(of("done", "todo", "doing", "todo"));

    expect(progress.summary).toBe("1 doing · 2 to do · 1 done");
    expect(progress.segments).toEqual([
      { type: "todo", share: 0.5 },
      { type: "doing", share: 0.25 },
      { type: "done", share: 0.25 },
    ]);
  });

  it("leaves set-aside cards out of the bar and the summary", () => {
    const progress = boardProgress(of("todo", "set_aside"));

    expect(progress.summary).toBe("1 to do");
    expect(progress.segments).toEqual([{ type: "todo", share: 1 }]);
  });

  it("says so when a board has no cards", () => {
    expect(boardProgress([])).toEqual({ summary: "No cards yet", segments: [] });
  });
});
