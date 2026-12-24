import { describe, expect, it } from "vitest";
import { type Board, getBoard } from "./boards";
import { boardWithTeam, column, refusal, sharedBoard } from "../../test/db/team";
import {
  addCardLink,
  addChecklistItem,
  createCard,
  getCardDetails,
  logFocus,
  removeCardLink,
  removeChecklistItem,
  renameCard,
  saveCardNotes,
  setCardNotes,
  setCardStart,
  setChecklistItemDone,
} from "./cards";

async function boardCard() {
  const team = await boardWithTeam();
  const card = await createCard(team.member.db, column(team.board, "To do").id, "Read Smith 2021");
  return { ...team, card };
}

describe("a card's details", () => {
  it("renames a card and writes the old and new title to its history", async () => {
    const { member, card } = await boardCard();

    await renameCard(member.db, card.id, "Read Smith et al. 2021");
    expect(await refusal(renameCard(member.db, card.id, "  "))).toBeDefined();

    const details = await getCardDetails(member.db, card.id);
    expect(details?.history.at(-1)).toMatchObject({
      event: "field_changed",
      field: "title",
      oldValue: "Read Smith 2021",
      newValue: "Read Smith et al. 2021",
    });
  });

  it("keeps what two people wrote in the notes at once", async () => {
    const { member, card } = await boardCard();
    const notes = async () => (await getCardDetails(member.db, card.id))?.notes;
    await setCardNotes(member.db, card.id, "Van at 9\n- [ ] Tape");
    const startedFrom = "Van at 9\n- [ ] Boxes";
    expect(await saveCardNotes(member.db, card.id, "Van at 9\n- [ ] Boxes\nCall first", startedFrom)).toEqual({ overlap: false });
    expect(await notes()).toBe("Van at 9\n- [ ] Tape\nCall first");
    expect(await saveCardNotes(member.db, card.id, "Van at 10\n- [ ] Boxes", startedFrom)).toMatchObject({ overlap: false });
    expect(await notes()).toBe("Van at 10\n- [ ] Tape\nCall first");
  });

  it("keeps both people's notes when they save at the same moment", async () => {
    const { owner, editor, board } = await sharedBoard();
    const card = await createCard(owner.db, column(board, "To do").id, "Book the movers");
    const before = "Van at 9\n- [ ] Boxes\n- [ ] Tape";
    await setCardNotes(owner.db, card.id, before);
    await Promise.all([
      saveCardNotes(owner.db, card.id, before.replace("9", "10"), before),
      saveCardNotes(editor.db, card.id, before.replace("[ ] Tape", "[x] Tape"), before),
    ]);
    expect((await getCardDetails(owner.db, card.id))?.notes).toBe("Van at 10\n- [ ] Boxes\n- [x] Tape");
  });

  it("keeps notes, a start day, a checklist and links", async () => {
    const { member, board, card } = await boardCard();

    await setCardNotes(member.db, card.id, "Chapter 3 first.");
    await setCardStart(member.db, card.id, "2026-12-14");
    const first = await addChecklistItem(member.db, card.id, "Skim");
    await addChecklistItem(member.db, card.id, "Take notes");
    await setChecklistItemDone(member.db, first, true);
    const link = await addCardLink(member.db, card.id, "https://doi.org/10.1000/xyz", "Smith et al. 2021: A paper");

    const details = await getCardDetails(member.db, card.id);
    expect(details).toMatchObject({
      notes: "Chapter 3 first.",
      checklist: [
        { text: "Skim", done: true },
        { text: "Take notes", done: false },
      ],
      links: [{ url: "https://doi.org/10.1000/xyz", title: "Smith et al. 2021: A paper" }],
    });
    const onBoard = ((await getBoard(member.db, board.code)) as Board).cards[0];
    expect(onBoard).toMatchObject({ startOn: "2026-12-14", checklist: { done: 1, total: 2 } });

    await removeChecklistItem(member.db, first);
    await removeCardLink(member.db, link);
    await setCardStart(member.db, card.id, null);
    expect(await getCardDetails(member.db, card.id)).toMatchObject({ checklist: [{ text: "Take notes" }], links: [] });
  });

  it("refuses a link that isn't a web link", async () => {
    const { member, card } = await boardCard();
    expect(await refusal(addCardLink(member.db, card.id, "javascript:alert(1)"))).toBe(
      "That doesn't look like a web link or a DOI.",
    );
  });

  it("logs focus time on the card's history, within reason", async () => {
    const { member, card } = await boardCard();

    await logFocus(member.db, card.id, 25);
    expect(await refusal(logFocus(member.db, card.id, 0))).toBeDefined();

    expect((await getCardDetails(member.db, card.id))?.history.at(-1)).toMatchObject({
      event: "focused",
      field: "minutes",
      newValue: "25",
    });
  });

  it("shows nothing and changes nothing for people who can't open or change the board", async () => {
    const { member, otherMember, stranger, card } = await boardCard();
    const item = await addChecklistItem(member.db, card.id, "Skim");

    for (const person of [otherMember, stranger]) {
      expect(await getCardDetails(person.db, card.id)).toBeNull();
      expect(await refusal(setCardNotes(person.db, card.id, "Mine"))).toBe("That card doesn't exist.");
      expect(await refusal(setChecklistItemDone(person.db, item, true))).toBeDefined();
      expect(await refusal(logFocus(person.db, card.id, 25))).toBeDefined();
    }
    expect((await getCardDetails(member.db, card.id))?.checklist[0].done).toBe(false);
  });
});
