import { describe, expect, it } from "vitest";
import {
  type Board,
  archiveBoard,
  createBoard,
  getBoard,
  listArchivedBoards,
  listMyBoards,
  restoreBoard,
  setColumnLimit,
} from "./boards";
import { archiveCard, createCard, listArchivedCards, listCardHistory, restoreCard } from "./cards";
import { addCardLabel, addLabel, removeCardLabel, removeLabel, updateLabel } from "./labels";
import { shareBoard } from "./sharing";
import { listMyWork } from "./work";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import type { Db } from "@/lib/supabase/db";

const read = async (db: Db, code: string) => (await getBoard(db, code)) as Board;

describe("archiving a card", () => {
  it("takes it off the board and Home, lists it as archived, and restores it to its place", async () => {
    const { member, workspace, board } = await boardWithTeam();
    const first = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const second = await createCard(member.db, column(board, "To do").id, "Print the flyers");

    await archiveCard(member.db, first.id);
    expect((await read(member.db, board.code)).cards.map((c) => c.title)).toEqual(["Print the flyers"]);
    expect((await listMyWork(member.db, workspace.id)).map((c) => c.title)).toEqual(["Print the flyers"]);
    expect(await listArchivedCards(member.db, board.id)).toMatchObject([
      { id: first.id, title: "Book the hall", columnName: "To do" },
    ]);

    await restoreCard(member.db, first.id);
    expect((await read(member.db, board.code)).cards.map((c) => c.id)).toEqual([first.id, second.id]);
    expect(await listArchivedCards(member.db, board.id)).toEqual([]);
    expect((await listCardHistory(member.db, first.id)).map((e) => e.event)).toEqual(
      expect.arrayContaining(["archived", "restored"]),
    );
  });

  it("refuses archiving twice and people who can't change the board", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");

    for (const person of [otherMember, stranger]) {
      expect(await refusal(archiveCard(person.db, card.id))).toBe("That card doesn't exist.");
    }
    await archiveCard(member.db, card.id);
    expect(await refusal(archiveCard(member.db, card.id))).toBe("That card doesn't exist.");
    for (const person of [otherMember, stranger]) {
      expect(await refusal(restoreCard(person.db, card.id))).toBe("That card doesn't exist.");
    }
  });
});

describe("archiving a board", () => {
  it("takes it out of the board list and Home, and brings it back whole", async () => {
    const { member, workspace, board } = await boardWithTeam();
    await createCard(member.db, column(board, "To do").id, "Book the hall");

    await archiveBoard(member.db, board.id);
    expect((await listMyBoards(member.db)).map((b) => b.id)).not.toContain(board.id);
    expect(await listMyWork(member.db, workspace.id)).toEqual([]);
    expect(await listArchivedBoards(member.db)).toMatchObject([{ id: board.id, name: "Open day" }]);
    expect((await read(member.db, board.code)).archivedAt).not.toBeNull();

    await restoreBoard(member.db, board.id);
    expect((await listMyBoards(member.db)).map((b) => b.id)).toContain(board.id);
    expect(await listArchivedBoards(member.db)).toEqual([]);
    expect((await listMyWork(member.db, workspace.id)).map((c) => c.title)).toEqual(["Book the hall"]);
  });

  it("refuses people who can't change the board", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();
    for (const person of [otherMember, stranger]) {
      expect(await refusal(archiveBoard(person.db, board.id))).toBe("That board doesn't exist.");
    }
    await archiveBoard(member.db, board.id);
    for (const person of [otherMember, stranger]) {
      expect(await refusal(restoreBoard(person.db, board.id))).toBe("That board doesn't exist.");
    }
  });
});

describe("a column's card limit", () => {
  it("is set, changed and taken off", async () => {
    const { member, board } = await boardWithTeam();
    const doing = column(board, "Doing").id;

    await setColumnLimit(member.db, doing, 3);
    expect(column(await read(member.db, board.code), "Doing").limit).toBe(3);
    await setColumnLimit(member.db, doing, null);
    expect(column(await read(member.db, board.code), "Doing").limit).toBeNull();
  });

  it("refuses a limit outside 1 to 999 and people who can't change the board", async () => {
    const { member, otherMember, stranger, board } = await boardWithTeam();
    const doing = column(board, "Doing").id;

    for (const limit of [0, -2, 1000]) {
      expect(await refusal(setColumnLimit(member.db, doing, limit))).toBe("A limit is a whole number from 1 to 999.");
    }
    for (const person of [otherMember, stranger]) {
      expect(await refusal(setColumnLimit(person.db, doing, 2))).toBeDefined();
    }
    expect(column(await read(member.db, board.code), "Doing").limit).toBeNull();
  });

  it("isn't enforced: a column takes cards past its limit", async () => {
    const { member, board } = await boardWithTeam();
    const doing = column(board, "Doing").id;
    await setColumnLimit(member.db, doing, 1);

    await createCard(member.db, doing, "One");
    await createCard(member.db, doing, "Two");
    expect((await read(member.db, board.code)).cards.filter((c) => c.columnId === doing)).toHaveLength(2);
  });
});

describe("labels", () => {
  it("are made in the next colour, renamed, recoloured and removed", async () => {
    const { member, board } = await boardWithTeam();

    const charging = await addLabel(member.db, board.id, "  Charging ");
    await addLabel(member.db, board.id, "Dispatch");
    expect((await read(member.db, board.code)).labels).toMatchObject([
      { id: charging, name: "Charging", colour: "lavender" },
      { name: "Dispatch", colour: "mint" },
    ]);

    await updateLabel(member.db, charging, "Charging stations", "sky");
    expect((await read(member.db, board.code)).labels[0]).toMatchObject({ name: "Charging stations", colour: "sky" });

    await removeLabel(member.db, charging);
    expect((await read(member.db, board.code)).labels.map((l) => l.name)).toEqual(["Dispatch"]);
  });

  it("refuse a blank, overlong or repeated name", async () => {
    const { member, board } = await boardWithTeam();
    await addLabel(member.db, board.id, "Charging");

    expect(await refusal(addLabel(member.db, board.id, " "))).toBe("Give the label a name.");
    expect(await refusal(addLabel(member.db, board.id, "x".repeat(41)))).toBe("Keep a label to 40 characters.");
    expect(await refusal(addLabel(member.db, board.id, "charging"))).toBe(
      "This board already has a label called charging.",
    );
  });

  it("go on and off cards, by id or by name, and a new name makes a label", async () => {
    const { member, board } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Read Tang et al.");
    const charging = await addLabel(member.db, board.id, "Charging");

    await addCardLabel(member.db, card.id, { id: charging });
    expect(await addCardLabel(member.db, card.id, { name: "charging" })).toBe(charging);
    const mustCite = await addCardLabel(member.db, card.id, { name: "Must cite" });

    let now = await read(member.db, board.code);
    expect(now.labels.map((l) => l.name)).toEqual(["Charging", "Must cite"]);
    expect(now.cards[0].labelIds.toSorted()).toEqual([charging, mustCite].toSorted());

    await removeCardLabel(member.db, card.id, charging);
    now = await read(member.db, board.code);
    expect(now.cards[0].labelIds).toEqual([mustCite]);
    expect(now.labels).toHaveLength(2);

    await removeLabel(member.db, mustCite);
    expect((await read(member.db, board.code)).cards[0].labelIds).toEqual([]);
  });

  it("refuse another board's label and people who can't change the board", async () => {
    const { member, otherMember, stranger, board, workspace } = await boardWithTeam();
    const card = await createCard(member.db, column(board, "To do").id, "Read Tang et al.");
    const label = await addLabel(member.db, board.id, "Charging");
    const other = await createBoard(member.db, workspace.id, "Other");
    const otherLabel = await addLabel(member.db, other.id, "Elsewhere");

    expect(await refusal(addCardLabel(member.db, card.id, { id: otherLabel }))).toBe("That label doesn't exist.");
    for (const person of [otherMember, stranger]) {
      expect(await refusal(addLabel(person.db, board.id, "Mine"))).toBe("That board doesn't exist.");
      expect(await refusal(updateLabel(person.db, label, "Mine", "rose"))).toBe("That label doesn't exist.");
      expect(await refusal(removeLabel(person.db, label))).toBe("That label doesn't exist.");
      expect(await refusal(addCardLabel(person.db, card.id, { id: label }))).toBe("That card doesn't exist.");
    }
    expect((await read(member.db, board.code)).labels.map((l) => l.name)).toEqual(["Charging"]);
  });
});

describe("a shared board's editor", () => {
  it("archives and labels cards, but leaves the board, its limits and its labels to the owner", async () => {
    const { member, otherMember, board } = await boardWithTeam();
    await shareBoard(member.db, board.id, otherMember.email, "editor");
    const card = await createCard(member.db, column(board, "To do").id, "Book the hall");
    const label = await addLabel(member.db, board.id, "Charging");

    await addCardLabel(otherMember.db, card.id, { id: label });
    await addCardLabel(otherMember.db, card.id, { name: "Venue" });
    await archiveCard(otherMember.db, card.id);
    await restoreCard(otherMember.db, card.id);
    expect((await read(member.db, board.code)).cards[0].labelIds).toHaveLength(2);

    expect(await refusal(archiveBoard(otherMember.db, board.id))).toBe("That board doesn't exist.");
    expect(await refusal(addLabel(otherMember.db, board.id, "Mine"))).toBe("That board doesn't exist.");
    expect(await refusal(updateLabel(otherMember.db, label, "Mine", "rose"))).toBe("That label doesn't exist.");
    expect(await refusal(removeLabel(otherMember.db, label))).toBe("That label doesn't exist.");
    expect(await refusal(setColumnLimit(otherMember.db, column(board, "Doing").id, 2))).toBeDefined();
  });
});
