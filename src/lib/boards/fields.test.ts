import { describe, expect, it } from "vitest";
import { type BoardField, FIELD_TYPE_LABELS, FIELD_TYPES, type FieldType, fieldValueText } from "./fields";

const field = (type: FieldType, options: BoardField["options"] = []): BoardField => ({
  id: "field",
  name: "Field",
  type,
  options,
});
const nobody = () => undefined;

describe("custom fields", () => {
  it("names every type", () => {
    expect(FIELD_TYPES.map((type) => FIELD_TYPE_LABELS[type])).toEqual([
      "Text",
      "Number",
      "Date",
      "Choice",
      "Person",
      "Link",
      "Checkbox",
    ]);
  });

  it("reads a value the way a person would", () => {
    const size = field("choice", [{ id: "s", name: "Small", colour: "mint" }]);
    expect(fieldValueText(size, "s", nobody)).toBe("Small");
    expect(fieldValueText(field("person"), "mai", (id) => (id === "mai" ? "Mai" : undefined))).toBe("Mai");
    expect(fieldValueText(field("checkbox"), true, nobody)).toBe("Yes");
    expect(fieldValueText(field("number"), 2.5, nobody)).toBe("2.5");
    expect(fieldValueText(field("date"), "2026-12-24", nobody)).toBe("2026-12-24");
  });

  it("shows nothing for a field with no value, or a value that is gone", () => {
    expect(fieldValueText(field("text"), undefined, nobody)).toBeNull();
    expect(fieldValueText(field("choice"), "gone", nobody)).toBeNull();
    expect(fieldValueText(field("person"), "gone", nobody)).toBeNull();
  });
});
