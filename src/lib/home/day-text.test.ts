import { describe, expect, it } from "vitest";
import { dayText } from "./day-text";

describe("dayText", () => {
  it("lists what was finished, then what tomorrow starts with", () => {
    expect(dayText("2026-12-24", [{ title: "Book the movers" }, { title: "Pay the deposit" }], [{ title: "Order keycards" }])).toBe(
      ["Thu 24 Dec", "", "Done", "- Book the movers", "- Pay the deposit", "", "Tomorrow", "- Order keycards"].join("\n"),
    );
  });

  it("leaves out a part with nothing in it, and says nothing about an empty day", () => {
    expect(dayText("2026-12-24", [], [{ title: "Order keycards" }])).toBe("Thu 24 Dec\n\nTomorrow\n- Order keycards");
    expect(dayText("2026-12-24", [], [])).toBeNull();
  });
});
