import { describe, expect, it } from "vitest";
import { columnTypeNote } from "./column-types";

describe("the note under a column's name", () => {
  it("says the column's type when its name doesn't already say it", () => {
    expect(columnTypeNote({ name: "Not doing", type: "set_aside" })).toBe("Type: Set aside");
    expect(columnTypeNote({ name: "Waiting on client", type: "waiting" })).toBe("Type: Waiting");
  });

  it("is left out when the name is the type's own name", () => {
    expect(columnTypeNote({ name: "Doing", type: "doing" })).toBeNull();
    expect(columnTypeNote({ name: "to do", type: "todo" })).toBeNull();
  });
});
