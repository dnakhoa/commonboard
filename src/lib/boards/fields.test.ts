import { describe, expect, it } from "vitest";
import {
  type BoardField,
  FIELD_TYPE_LABELS,
  FIELD_TYPES,
  type FieldType,
  fieldFacts,
  fieldValueText,
  numberText,
  typedNumber,
  withFieldValue,
} from "./fields";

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

  it("clears a field with nothing, a blank or an unticked box, and leaves the others", () => {
    const values = { cost: 5, room: "2" };
    expect(withFieldValue(values, "cost", 6)).toEqual({ cost: 6, room: "2" });
    for (const nothing of [null, "", false] as const) expect(withFieldValue(values, "cost", nothing)).toEqual({ room: "2" });
    expect(withFieldValue(values, "cost", 0)).toEqual({ cost: 0, room: "2" });
    expect(values).toEqual({ cost: 5, room: "2" });
  });

  it("reads a typed number with or without its commas", () => {
    expect(typedNumber(" 4,150.50 ")).toBe(4150.5);
    expect(typedNumber("-3")).toBe(-3);
    expect(typedNumber("12,50")).toBe(12.5);
    expect(typedNumber("1,250")).toBe(1250);
    for (const typed of ["", "  ", "about 5", "1e999"]) expect(typedNumber(typed)).toBeNull();
    expect(numberText(4150.5)).toBe("4,150.5");
  });

  it("puts the first few on the front of a card, each in as few words as make sense", () => {
    const named = (id: string, type: FieldType, options: BoardField["options"] = []) => ({ ...field(type, options), id, name: id });
    const fields = [
      named("Floor", "choice", [{ id: "two", name: "Level 2", colour: "sky" }]),
      named("Cost", "number"),
      named("Signed off", "checkbox"),
      named("Visit", "date"),
      named("Helper", "person"),
    ];
    const words = (values: Parameters<typeof fieldFacts>[1], leaveOut?: string) =>
      fieldFacts(fields, values, (id) => (id === "tom" ? "Tom" : undefined), leaveOut).map((fact) => fact.text);
    const full = { Floor: "two", Cost: 2400, "Signed off": true, Visit: "2026-12-24", Helper: "tom" } as const;
    expect(words(full)).toEqual(["Level 2", "Cost 2,400", "Signed off"]);
    expect(words(full, "Floor")).toEqual(["Cost 2,400", "Signed off", "Visit Thu 24 Dec"]);
    expect(words({ Helper: "tom" })).toEqual(["Helper: Tom"]);
    expect(words({ Helper: "someone who left" })).toEqual([]);
  });
});
