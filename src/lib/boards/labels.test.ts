import { describe, expect, it } from "vitest";
import { chosenLabels, labelParam, labelSlug, showsUnder } from "./labels";

const labels = [
  { id: "a", name: "Charging" },
  { id: "b", name: "Must cite!" },
  { id: "c", name: "Ở nhà" },
];

describe("label slugs", () => {
  it("lower-cases and joins words with one dash", () => {
    expect(labelSlug("Charging")).toBe("charging");
    expect(labelSlug("  Must   cite! ")).toBe("must-cite");
    expect(labelSlug("Ở nhà")).toBe("ở-nhà");
  });
});

describe("the label filter in a link", () => {
  it("picks the board's labels by slug, in the board's order, and drops unknown ones", () => {
    expect(chosenLabels("must-cite,charging,gone", labels).map((l) => l.id)).toEqual(["a", "b"]);
    expect(chosenLabels(null, labels)).toEqual([]);
    expect(chosenLabels("", labels)).toEqual([]);
  });

  it("writes the chosen labels back, or nothing for no filter", () => {
    expect(labelParam([labels[0], labels[1]])).toBe("charging,must-cite");
    expect(labelParam([])).toBeNull();
  });

  it("shows a card wearing any chosen label, and every card when none is chosen", () => {
    expect(showsUnder(["b"], [labels[0], labels[1]])).toBe(true);
    expect(showsUnder(["c"], [labels[0]])).toBe(false);
    expect(showsUnder([], [])).toBe(true);
  });
});
