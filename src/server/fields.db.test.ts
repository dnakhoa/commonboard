import { describe, expect, it } from "vitest";
import type { BoardField, FieldType, NewFieldValue } from "@/lib/boards/fields";
import type { Db } from "@/lib/supabase/db";
import { psqlRows, signedOutDb } from "../../test/db/harness";
import { column, refusal, refusals, sharedBoard } from "../../test/db/team";
import { getBoard } from "./boards";
import { archiveCard, createCard, listCardHistory } from "./cards";
import {
  addField,
  addFieldOption,
  listFields,
  moveField,
  moveFieldOption,
  removeField,
  removeFieldOption,
  renameField,
  setCardField,
  updateFieldOption,
} from "./fields";
import { removeFromBoard } from "./sharing";
import { MAX_FIELDS } from "@/lib/boards/fields";

async function sharedCard() {
  const team = await sharedBoard();
  const card = await createCard(team.owner.db, column(team.board, "To do").id, "Book the hall");
  const field = (type: FieldType, name: string = type) => addField(team.owner.db, team.board.id, { name, type });
  return { ...team, card, field };
}

const fieldsOf = async (db: Db, code: string, cardId: string) =>
  (await getBoard(db, code))?.cards.find((card) => card.id === cardId)?.fields;

const names = (fields: BoardField[]) => fields.map((field) => field.name);

describe("a board's fields", () => {
  it("come with the board, in the order they were added, a choice with its options", async () => {
    const { owner, viewer, board } = await sharedBoard();
    const room = await addField(owner.db, board.id, { name: " Room ", type: "text" });
    const size = await addField(owner.db, board.id, {
      name: "Size",
      type: "choice",
      options: [{ name: "Small" }, { name: "Large", colour: "sky" }, { name: "Huge" }],
    });

    const fields = (await getBoard(viewer.db, board.code))?.fields;
    expect(fields).toEqual([
      { id: room, name: "Room", type: "text", options: [] },
      {
        id: size,
        name: "Size",
        type: "choice",
        options: [
          { id: expect.any(String), name: "Small", colour: "lavender" },
          { id: expect.any(String), name: "Large", colour: "sky" },
          { id: expect.any(String), name: "Huge", colour: "peach" },
        ],
      },
    ]);
    expect(await listFields(viewer.db, board.id)).toEqual(fields);
  });

  it("are renamed, reordered and removed", async () => {
    const { owner, board } = await sharedBoard();
    const [a, b, c] = [
      await addField(owner.db, board.id, { name: "A", type: "text" }),
      await addField(owner.db, board.id, { name: "B", type: "number" }),
      await addField(owner.db, board.id, { name: "C", type: "date" }),
    ];
    const now = async () => names(await listFields(owner.db, board.id));

    await moveField(owner.db, c, a);
    expect(await now()).toEqual(["C", "A", "B"]);
    await moveField(owner.db, c, null);
    expect(await now()).toEqual(["A", "B", "C"]);
    await moveField(owner.db, b, b);
    await renameField(owner.db, a, "a");
    await removeField(owner.db, b);
    expect(await now()).toEqual(["a", "C"]);
  });

  it("have options that are added, changed, reordered and removed", async () => {
    const { owner, board } = await sharedBoard();
    const size = await addField(owner.db, board.id, { name: "Size", type: "choice", options: [{ name: "Small" }] });
    const large = await addFieldOption(owner.db, size, { name: "Large" });
    const huge = await addFieldOption(owner.db, size, { name: "Huge", colour: "mint" });
    const options = async () => (await listFields(owner.db, board.id))[0].options;

    await moveFieldOption(owner.db, huge, large);
    await updateFieldOption(owner.db, large, { name: "Big", colour: "sky" });
    expect((await options()).map(({ name, colour }) => [name, colour])).toEqual([
      ["Small", "lavender"],
      ["Huge", "mint"],
      ["Big", "sky"],
    ]);
    await moveFieldOption(owner.db, huge, null);
    await removeFieldOption(owner.db, large);
    expect((await options()).map(({ name }) => name)).toEqual(["Small", "Huge"]);

    expect(await refusal(addFieldOption(owner.db, size, { name: "small" }))).toBe(
      'There\'s already an option called "small".',
    );
    const room = await addField(owner.db, board.id, { name: "Room", type: "text" });
    expect(await refusal(addFieldOption(owner.db, room, { name: "One" }))).toBe("Only a choice field has options.");
  });

  it("need a name of their own, and there are at most 20", async () => {
    const { owner, board } = await sharedBoard();
    const add = (name: string) => addField(owner.db, board.id, { name, type: "text" });
    expect(await refusal(add("  "))).toBe("Give the field a name.");
    expect(await refusal(add("x".repeat(41)))).toBe("Keep a field's name to 40 characters.");
    await add("Room");
    expect(await refusal(add("ROOM"))).toBe('There\'s already a field called "ROOM".');
    for (let n = 2; n <= MAX_FIELDS; n++) await add(`Field ${n}`);
    expect(await refusal(add("One more"))).toBe("A board can have up to 20 fields.");
  });

  it("are the owner's to change: not an editor's, a viewer's, a stranger's or anyone's signed out", async () => {
    const { owner, editor, viewer, stranger, board } = await sharedBoard();
    const size = await addField(owner.db, board.id, { name: "Size", type: "choice", options: [{ name: "Small" }] });
    const [{ options }] = await listFields(owner.db, board.id);
    const changes = (db: Db) => refusals([
      addField(db, board.id, { name: "Mine", type: "text" }),
      renameField(db, size, "Mine"),
      moveField(db, size, null),
      addFieldOption(db, size, { name: "Mine" }),
      updateFieldOption(db, options[0].id, { name: "Mine", colour: "sky" }),
      moveFieldOption(db, options[0].id, null),
      removeFieldOption(db, options[0].id),
      removeField(db, size),
    ]);
    for (const person of [editor, viewer]) {
      expect(new Set(await changes(person.db))).toEqual(new Set(["Only the board's owner can change its fields."]));
    }
    for (const message of await changes(stranger.db)) expect(message).toMatch(/doesn't exist\.$/);
    for (const message of await changes(signedOutDb())) expect(message).toBeDefined();

    expect(names(await listFields(owner.db, board.id))).toEqual(["Size"]);
    expect(await listFields(stranger.db, board.id)).toEqual([]);
  });
});

describe("a card's field values", () => {
  it("are kept by type, changed, and cleared by null, a blank or false", async () => {
    const { owner, editor, viewer, board, card, field } = await sharedCard();
    const size = await addField(owner.db, board.id, { name: "Size", type: "choice", options: [{ name: "Small" }] });
    const small = (await listFields(owner.db, board.id))[0].options[0].id;
    const values: [string, NewFieldValue][] = [
      [await field("text"), "Room 4"],
      [await field("number"), -12.5],
      [await field("date"), "2026-12-24"],
      [await field("person"), viewer.id],
      [await field("link"), "https://example.com/hall"],
      [await field("checkbox"), true],
      [size, small],
    ];
    for (const [id, value] of values) await setCardField(editor.db, card.id, id, value);
    expect(await fieldsOf(viewer.db, board.code, card.id)).toEqual(Object.fromEntries(values));

    const [[text], [number], [date], , , [checkbox]] = values;
    await setCardField(editor.db, card.id, text, "  Room 5 ");
    await setCardField(editor.db, card.id, number, null);
    await setCardField(editor.db, card.id, date, "");
    await setCardField(editor.db, card.id, checkbox, false);
    const now = await fieldsOf(viewer.db, board.code, card.id);
    expect(now).toEqual({ [text]: "Room 5", [values[3][0]]: viewer.id, [values[4][0]]: values[4][1], [size]: small });
  });

  it("refuse what doesn't fit the field's type", async () => {
    const { owner, stranger, card, field } = await sharedCard();
    const wrong: [FieldType, NewFieldValue, string][] = [
      ["text", "x".repeat(501), '"text" holds up to 500 characters.'],
      ["number", "lots", '"number" takes a number.'],
      ["number", 1e15, '"number" takes a number of up to 15 digits, with up to 6 after the point.'],
      ["date", "2026-02-30", '"date" takes a day like 2026-12-24.'],
      ["date", "tomorrow", '"date" takes a day like 2026-12-24.'],
      ["choice", "Small", '"choice" doesn\'t have that option.'],
      ["person", stranger.id, "That person isn't on this board."],
      ["link", "javascript:alert(1)", '"link" takes a web link.'],
      ["checkbox", "maybe", '"checkbox" is ticked or it isn\'t.'],
    ];
    const ids = new Map<FieldType, string>();
    for (const [type, value, message] of wrong) {
      const id = ids.get(type) ?? (await field(type));
      ids.set(type, id);
      expect(await refusal(setCardField(owner.db, card.id, id, value))).toBe(message);
    }
  });

  it("are checked by the table itself, whoever writes", async () => {
    const { owner, board, card, field } = await sharedCard();
    const number = await field("number");
    await setCardField(owner.db, card.id, number, 3);
    const write = (sql: string) => () => psqlRows(sql);
    const where = `where card_id = '${card.id}'`;
    expect(write(`update public.card_field_values set number_value = null, text_value = 'x' ${where}`)).toThrow();
    expect(write(`update public.card_field_values set type = 'text' ${where}`)).toThrow();
    expect(await fieldsOf(owner.db, board.code, card.id)).toEqual({ [number]: 3 });
  });

  it("write each change to the card's history as a person reads it", async () => {
    const { owner, card, field } = await sharedCard();
    const budget = await field("number", "Budget");
    const paid = await field("checkbox", "Paid");
    await setCardField(owner.db, card.id, budget, 300);
    await setCardField(owner.db, card.id, budget, 300);
    await renameField(owner.db, budget, "Cost");
    await setCardField(owner.db, card.id, budget, null);
    await setCardField(owner.db, card.id, paid, true);
    await setCardField(owner.db, card.id, paid, false);
    // Removing the field takes its values, which is no change to the card.
    await setCardField(owner.db, card.id, budget, 5);
    await removeField(owner.db, budget);

    const history = (await listCardHistory(owner.db, card.id)).slice(1);
    expect(history.every((entry) => entry.event === "field_changed" && entry.field === "custom")).toBe(true);
    expect(history.map(({ fieldName, oldValue, newValue }) => [fieldName, oldValue, newValue])).toEqual([
      ["Budget", null, "300"],
      ["Cost", "300", null],
      ["Paid", "no", "yes"],
      ["Paid", "yes", "no"],
      ["Cost", null, "5"],
    ]);
  });

  it("go when their option is removed or their person leaves the board", async () => {
    const { owner, editor, board, card, field } = await sharedCard();
    const helper = await field("person", "Helper");
    const size = await addField(owner.db, board.id, { name: "Size", type: "choice", options: [{ name: "Small" }] });
    const small = (await listFields(owner.db, board.id))[1].options[0].id;
    await setCardField(owner.db, card.id, helper, editor.id);
    await setCardField(owner.db, card.id, size, small);

    await removeFieldOption(owner.db, small);
    await removeFromBoard(owner.db, board.id, editor.id);
    expect(await fieldsOf(owner.db, board.code, card.id)).toEqual({});
    const history = await listCardHistory(owner.db, card.id);
    expect(history.slice(-2).map(({ fieldName, oldValue, newValue }) => [fieldName, oldValue, newValue])).toEqual([
      ["Size", "Small", null],
      ["Helper", editor.email, null],
    ]);
  });

  it("aren't a viewer's, a stranger's or anyone's signed out to set, nor on an archived card", async () => {
    const { owner, viewer, stranger, board, card, field } = await sharedCard();
    const text = await field("text");
    expect(await refusal(setCardField(viewer.db, card.id, text, "x"))).toBe("That card doesn't exist.");
    expect(await refusal(setCardField(stranger.db, card.id, text, "x"))).toBe("That card doesn't exist.");
    expect(await refusal(setCardField(signedOutDb(), card.id, text, "x"))).toBeDefined();
    const direct = await owner.db.from("card_field_values").delete().eq("card_id", card.id);
    expect(direct.error).not.toBeNull();
    expect(await fieldsOf(owner.db, board.code, card.id)).toEqual({});

    await archiveCard(owner.db, card.id);
    expect(await refusal(setCardField(owner.db, card.id, text, "x"))).toBe("That card doesn't exist.");
  });

  it("refuse a field of another board", async () => {
    const { owner, card } = await sharedCard();
    const other = await sharedBoard();
    const elsewhere = await addField(other.owner.db, other.board.id, { name: "Room", type: "text" });
    expect(await refusal(setCardField(owner.db, card.id, elsewhere, "x"))).toBe("That field doesn't exist.");
  });
});
