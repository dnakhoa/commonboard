import { describe, expect, it } from "vitest";
import type { BoardField } from "@/lib/boards/fields";
import { type BoardMakeup, previewMove } from "./move-preview";

const me = { id: "mara", name: "Mara", isMe: true };
const tom = { id: "tom", name: "Tom Baxter", isMe: false };
const ines = { id: "ines", name: "Ines Duarte", isMe: false };

const field = (id: string, name: string, type: BoardField["type"], options: string[] = []): BoardField => ({
  id,
  name,
  type,
  options: options.map((option) => ({ id: `${id}-${option}`, name: option, colour: "mint" })),
});

const from: BoardMakeup = {
  columns: [
    { id: "todo", name: "To do", type: "todo" },
    { id: "waiting", name: "With finance", type: "waiting" },
  ],
  labels: [
    { id: "l1", name: "Urgent", colour: "peach" },
    { id: "l2", name: "Suppliers", colour: "mint" },
  ],
  fields: [
    field("floor", "Floor", "choice", ["Level 1", "Level 2"]),
    field("cost", "Cost", "number"),
    field("helper", "Helper", "person"),
    field("signed", "Signed off", "checkbox"),
  ],
  people: [me, tom, ines],
};
const card = { columnId: "waiting", labelIds: [], fields: {}, assigneeId: null };
const bare: BoardMakeup = { columns: [{ id: "a", name: "Ideas", type: "todo" }], labels: [], fields: [], people: [me] };

describe("previewMove", () => {
  it("lands in the column of the same kind, by the same name if there is one", () => {
    const to = {
      ...bare,
      columns: [
        { id: "x", name: "On hold", type: "waiting" as const },
        { id: "y", name: "with Finance", type: "waiting" as const },
      ],
    };
    expect(previewMove(card, from, to)).toMatchObject({ lands: { id: "y" }, matched: true });
    expect(previewMove(card, from, { ...to, columns: to.columns.slice(0, 1) })).toMatchObject({
      lands: { id: "x" },
      matched: true,
    });
  });

  it("lands in the first to-do column when there is none of its kind", () => {
    const to = { ...bare, columns: [{ id: "d", name: "Done", type: "done" as const }, ...bare.columns] };
    expect(previewMove(card, from, to)).toMatchObject({ lands: { id: "a", name: "Ideas" }, matched: false });
  });

  it("says what has no place there: labels, fields and who has it", () => {
    const full = {
      ...card,
      labelIds: ["l1", "l2"],
      fields: { floor: "floor-Level 2", cost: 4000, helper: "tom", signed: true as const },
      assigneeId: "tom",
    };
    expect(previewMove(full, from, bare).stays.map((each) => each.text)).toEqual([
      "Urgent",
      "Suppliers",
      "Floor: Level 2",
      "Cost: 4,000",
      "Helper: Tom Baxter",
      "Signed off",
      "With Tom Baxter",
    ]);
  });

  it("takes along what the other board has by name", () => {
    const to: BoardMakeup = {
      ...bare,
      labels: [{ id: "n1", name: "URGENT", colour: "sky" }],
      fields: [field("f", "floor", "choice", ["level 2"]), field("c", "Cost", "text"), field("h", "Helper", "person")],
      people: [me, tom],
    };
    const full = {
      ...card,
      labelIds: ["l1"],
      fields: { floor: "floor-Level 2", cost: 4000, helper: "ines" },
      assigneeId: "tom",
    };
    // A field of another type can't hold it, and Ines isn't on that board.
    expect(previewMove(full, from, to).stays.map((each) => each.text)).toEqual(["Cost: 4,000", "Helper: Ines Duarte"]);
  });

  it("says who stops seeing the card, and who will", () => {
    const preview = previewMove(card, from, { ...bare, people: [me, ines] });
    expect(preview.losing).toEqual([tom]);
    expect(preview.gaining).toEqual([ines]);
  });
});
