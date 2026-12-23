import { describe, expect, it } from "vitest";
import { MAX_TEMPLATES } from "@/lib/boards/card-template";
import type { Db } from "@/lib/supabase/db";
import { signedOutDb } from "../../test/db/harness";
import { column, refusal, refusals, sharedBoard } from "../../test/db/team";
import { getBoard } from "./boards";
import {
  addCardLink,
  addChecklistItem,
  archiveCard,
  createCard,
  duplicateCard,
  getCardDetails,
  setCardAssignee,
  setCardDue,
  setCardNotes,
  setCardRepeat,
  setCardStart,
  setChecklistItemDone,
} from "./cards";
import { addComment, listCardComments } from "./comments";
import { addField, listFields, removeField, removeFieldOption, setCardField } from "./fields";
import { addCardLabel, addLabel, removeLabel } from "./labels";
import { listNotifications } from "./notifications";
import { removeFromBoard } from "./sharing";
import {
  addCardTemplate,
  createCardFromTemplate,
  listCardTemplates,
  type NewCardTemplate,
  removeCardTemplate,
  updateCardTemplate,
} from "./templates";

/** A shared board with a label, a choice field and a person field, and a template using them all. */
async function boardWithTemplate() {
  const team = await sharedBoard();
  const { owner, editor, board } = team;
  const label = await addLabel(owner.db, board.id, "Urgent");
  const size = await addField(owner.db, board.id, { name: "Size", type: "choice", options: [{ name: "Small" }] });
  const helper = await addField(owner.db, board.id, { name: "Helper", type: "person" });
  const small = (await listFields(owner.db, board.id))[0].options[0].id;
  const holds = {
    name: "Event",
    title: "Plan an event",
    notes: "Who is it for?",
    checklist: ["Book the hall", "Invite people"],
    labelIds: [label],
    fields: { [size]: small, [helper]: editor.id },
  } satisfies NewCardTemplate;
  const template = await addCardTemplate(owner.db, board.id, holds);
  return { ...team, label, size, small, helper, holds, template };
}

const titles = async (db: Db, code: string) => (await getBoard(db, code))?.cards.map((card) => card.title);

describe("card templates", () => {
  it("are read by everyone on the board, by name", async () => {
    const { owner, viewer, board, holds, template } = await boardWithTemplate();
    const plain = await addCardTemplate(owner.db, board.id, { name: " Bug " });
    expect(await listCardTemplates(viewer.db, board.id)).toEqual([
      { id: plain, name: "Bug", title: "", notes: "", checklist: [], labelIds: [], fields: {} },
      { id: template, ...holds },
    ]);
  });

  it("are changed whole, and removed", async () => {
    const { owner, board, template } = await boardWithTemplate();
    await updateCardTemplate(owner.db, template, { name: "event", checklist: [" One ", "", "Two"] });
    expect(await listCardTemplates(owner.db, board.id)).toEqual([
      { id: template, name: "event", title: "", notes: "", checklist: ["One", "Two"], labelIds: [], fields: {} },
    ]);
    await removeCardTemplate(owner.db, template);
    expect(await listCardTemplates(owner.db, board.id)).toEqual([]);
  });

  it("lose what leaves the board: a label, an option, a field and a person", async () => {
    const { owner, editor, board, label, small, size, helper, template } = await boardWithTemplate();
    const holds = async () => (await listCardTemplates(owner.db, board.id)).find((one) => one.id === template);

    await removeLabel(owner.db, label);
    await removeFieldOption(owner.db, small);
    expect(await holds()).toMatchObject({ labelIds: [], fields: { [helper]: editor.id } });
    await removeFromBoard(owner.db, board.id, editor.id);
    expect((await holds())?.fields).toEqual({});

    await updateCardTemplate(owner.db, template, { name: "Event", fields: { [helper]: owner.id } });
    await removeField(owner.db, helper);
    await removeField(owner.db, size);
    expect((await holds())?.fields).toEqual({});
  });

  it("refuse a name that is blank or taken, what isn't the board's, and a 31st", async () => {
    const { owner, board, size, template } = await boardWithTemplate();
    const elsewhere = await boardWithTemplate();
    const add = (one: NewCardTemplate) => addCardTemplate(owner.db, board.id, one);
    expect(await refusal(add({ name: " " }))).toBe("Give the template a name.");
    expect(await refusal(add({ name: "EVENT" }))).toBe('There\'s already a template called "EVENT".');
    expect(await refusal(add({ name: "A", labelIds: [elsewhere.label] }))).toBe("That label doesn't exist.");
    expect(await refusal(add({ name: "A", fields: { [elsewhere.size]: elsewhere.small } }))).toBe(
      "That field doesn't exist.",
    );
    expect(await refusal(add({ name: "A", fields: { [size]: "Small" } }))).toBe('"Size" doesn\'t have that option.');
    await updateCardTemplate(owner.db, template, { name: "EVENT" });

    for (let n = 2; n <= MAX_TEMPLATES; n++) await add({ name: `Template ${n}` });
    expect(await refusal(add({ name: "One more" }))).toBe("A board can have up to 30 templates.");
  });

  it("are the owner's to change: not an editor's, a viewer's, a stranger's or anyone's signed out", async () => {
    const { owner, editor, viewer, stranger, board, holds, template } = await boardWithTemplate();
    const changes = (db: Db) => refusals([
      addCardTemplate(db, board.id, { name: "Mine" }),
      updateCardTemplate(db, template, { name: "Mine" }),
      removeCardTemplate(db, template),
    ]);
    for (const person of [editor, viewer]) {
      expect(new Set(await changes(person.db))).toEqual(new Set(["Only the board's owner can change its templates."]));
    }
    for (const message of await changes(stranger.db)) expect(message).toMatch(/doesn't exist\.$/);
    for (const message of await changes(signedOutDb())) expect(message).toBeDefined();
    expect(await listCardTemplates(owner.db, board.id)).toEqual([{ id: template, ...holds }]);
    expect(await listCardTemplates(stranger.db, board.id)).toEqual([]);
  });
});

describe("a card from a template", () => {
  it("starts with everything the template holds, in the first to-do column", async () => {
    const { owner, editor, board, holds, template } = await boardWithTemplate();
    await createCard(owner.db, column(board, "To do").id, "Already here");

    const card = await createCardFromTemplate(editor.db, template);
    expect(card).toMatchObject({
      columnId: column(board, "To do").id,
      number: 2,
      title: "Plan an event",
      labelIds: holds.labelIds,
      fields: holds.fields,
      checklist: { done: 0, total: 2 },
    });
    const details = await getCardDetails(owner.db, card.id);
    expect(details?.notes).toBe("Who is it for?");
    expect(details?.checklist.map((item) => item.text)).toEqual(holds.checklist);
    // What a card starts with is not a change to it.
    expect(details?.history.map((entry) => entry.event)).toEqual(["created"]);
    expect(await titles(owner.db, board.code)).toEqual(["Already here", "Plan an event"]);
  });

  it("goes to the column asked for, under its own title", async () => {
    const { owner, board, template } = await boardWithTemplate();
    const doing = column(board, "Doing").id;
    const card = await createCardFromTemplate(owner.db, template, { columnId: doing, title: " Spring fair " });
    expect(card).toMatchObject({ columnId: doing, title: "Spring fair" });

    const blank = await addCardTemplate(owner.db, board.id, { name: "Blank" });
    expect(await refusal(createCardFromTemplate(owner.db, blank))).toBe("Give the card a title.");
    const elsewhere = await sharedBoard();
    expect(
      await refusal(createCardFromTemplate(owner.db, template, { columnId: column(elsewhere.board, "Doing").id })),
    ).toBe("That column doesn't exist.");
  });

  it("isn't a viewer's, a stranger's or anyone's signed out to make", async () => {
    const { owner, viewer, stranger, board, template } = await boardWithTemplate();
    for (const db of [viewer.db, stranger.db]) {
      expect(await refusal(createCardFromTemplate(db, template))).toBe("That template doesn't exist.");
    }
    expect(await refusal(createCardFromTemplate(signedOutDb(), template))).toBeDefined();
    expect(await titles(owner.db, board.code)).toEqual([]);
  });
});

describe("duplicating a card", () => {
  it("makes a second card just below, and leaves behind what happened to the first", async () => {
    const { owner, editor, board, label, size, small } = await boardWithTemplate();
    const todo = column(board, "To do").id;
    const card = await createCard(owner.db, todo, "Book the hall");
    await createCard(owner.db, todo, "After it");
    await setCardNotes(owner.db, card.id, "Ask for the big one");
    const item = await addChecklistItem(owner.db, card.id, "Call them");
    await addChecklistItem(owner.db, card.id, "Pay");
    await setChecklistItemDone(owner.db, item, true);
    await addCardLink(owner.db, card.id, "https://example.com/hall", "The hall");
    await addCardLabel(owner.db, card.id, { id: label });
    await setCardField(owner.db, card.id, size, small);
    await setCardStart(owner.db, card.id, "2027-01-04");
    await setCardDue(owner.db, card.id, "2027-01-08");
    await setCardRepeat(owner.db, card.id, "weekly");
    await setCardAssignee(owner.db, card.id, editor.id);
    await addComment(owner.db, card.id, "Any news?");

    const copy = await duplicateCard(owner.db, card.id);
    expect(copy).toMatchObject({
      number: 3,
      title: "Book the hall",
      columnId: todo,
      assigneeId: editor.id,
      startOn: "2027-01-04",
      dueOn: "2027-01-08",
      repeats: null,
      labelIds: [label],
      fields: { [size]: small },
      checklist: { done: 1, total: 2 },
    });
    expect(await titles(owner.db, board.code)).toEqual(["Book the hall", "Book the hall", "After it"]);
    const details = await getCardDetails(owner.db, copy.id);
    expect(details).toMatchObject({
      notes: "Ask for the big one",
      checklist: [
        { text: "Call them", done: true },
        { text: "Pay", done: false },
      ],
      links: [{ url: "https://example.com/hall", title: "The hall" }],
      files: [],
    });
    expect(details?.history.map((entry) => entry.event)).toEqual(["created"]);
    expect(await listCardComments(owner.db, copy.id)).toEqual([]);
    // The person on it now has two cards, and hears about the second as about the first.
    const told = (await listNotifications(editor.db)).filter((one) => one.kind === "assigned");
    expect(told.map((one) => one.card.id)).toEqual([copy.id, card.id]);
  });

  it("isn't a viewer's, a stranger's or anyone's signed out to do, nor for an archived card", async () => {
    const { owner, viewer, stranger, board } = await sharedBoard();
    const card = await createCard(owner.db, column(board, "To do").id, "Book the hall");
    for (const db of [viewer.db, stranger.db]) {
      expect(await refusal(duplicateCard(db, card.id))).toBe("That card doesn't exist.");
    }
    expect(await refusal(duplicateCard(signedOutDb(), card.id))).toBeDefined();
    expect(await titles(owner.db, board.code)).toEqual(["Book the hall"]);
    await archiveCard(owner.db, card.id);
    expect(await refusal(duplicateCard(owner.db, card.id))).toBe("That card doesn't exist.");
  });
});
