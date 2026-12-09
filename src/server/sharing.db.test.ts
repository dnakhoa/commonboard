import { describe, expect, it } from "vitest";
import { seedPerson, uniqueEmail } from "../../test/db/harness";
import { addColumn, createBoard, getBoard, listMyBoards, updateBoard } from "./boards";
import { createCard } from "./cards";
import {
  cancelInvite,
  dismissBoardWelcome,
  listBoardInvites,
  listBoardPeople,
  removeFromBoard,
  setBoardRole,
  shareBoard,
} from "./sharing";
import { listMyWork } from "./work";
import { ensureMyWorkspace } from "./workspaces";

/** Anh's board, and Sam, who has an account and a workspace of their own. */
async function boardAndFriend() {
  const anh = await seedPerson("anh");
  const sam = await seedPerson("sam");
  const workspace = await ensureMyWorkspace(anh.db);
  const samsWorkspace = await ensureMyWorkspace(sam.db);
  const board = await createBoard(anh.db, workspace.id, "Launch plan");
  const full = await getBoard(anh.db, board.code);
  return { anh, sam, workspace, samsWorkspace, board, todo: full!.columns[0].id };
}

function refusal(promise: Promise<unknown>) {
  return promise.then(
    () => undefined,
    (error: { message: string }) => error.message,
  );
}

describe("sharing a board with someone who has an account", () => {
  it("puts them on it at once, in their Boards list and their work, with a note saying who added them", async () => {
    const { anh, sam, samsWorkspace, board, todo } = await boardAndFriend();
    await createCard(anh.db, todo, "Write the brief");

    expect(await shareBoard(anh.db, board.id, sam.email.toUpperCase(), "editor")).toBe("added");

    expect(await listMyBoards(sam.db)).toEqual([board]);
    expect((await listMyWork(sam.db, samsWorkspace.id)).map((card) => card.title)).toEqual(["Write the brief"]);
    const { people, welcomes } = await listBoardPeople(sam.db, board.id);
    expect(people.map(({ email, role, isMe }) => ({ email, role, isMe }))).toEqual([
      { email: anh.email, role: "owner", isMe: false },
      { email: sam.email, role: "editor", isMe: true },
    ]);
    expect(welcomes).toEqual([{ boardId: board.id, addedBy: anh.email }]);

    await dismissBoardWelcome(sam.db, board.id);
    expect((await listBoardPeople(sam.db, board.id)).welcomes).toEqual([]);
  });

  it("answers 'already' when they're on it, and leaves the owner's own row alone", async () => {
    const { anh, sam, board } = await boardAndFriend();
    await shareBoard(anh.db, board.id, sam.email, "editor");

    expect(await shareBoard(anh.db, board.id, sam.email, "viewer")).toBe("already");
    expect(await shareBoard(anh.db, board.id, anh.email, "viewer")).toBe("already");
    expect((await listBoardPeople(anh.db, board.id)).people.map((p) => p.role)).toEqual(["owner", "editor"]);
  });
});

describe("sharing with an email that has no account yet", () => {
  it("keeps an invite until that email first signs in, then puts them on the board", async () => {
    const { anh, board } = await boardAndFriend();
    const email = uniqueEmail("maria");

    expect(await shareBoard(anh.db, board.id, ` ${email.toUpperCase()} `, "viewer")).toBe("invited");
    expect(await listBoardInvites(anh.db, board.id)).toMatchObject([{ email, role: "viewer" }]);

    const maria = await seedPerson("maria", { email });
    await ensureMyWorkspace(maria.db);

    expect(await listMyBoards(maria.db)).toEqual([board]);
    expect(await listBoardInvites(anh.db, board.id)).toEqual([]);
    const { people } = await listBoardPeople(anh.db, board.id);
    expect(people.find((p) => p.email === email)?.role).toBe("viewer");
  });

  it("can be cancelled before it's used", async () => {
    const { anh, board } = await boardAndFriend();
    const email = uniqueEmail("maria");
    await shareBoard(anh.db, board.id, email, "editor");

    await cancelInvite(anh.db, board.id, email);

    expect(await listBoardInvites(anh.db, board.id)).toEqual([]);
    const maria = await seedPerson("maria", { email });
    await ensureMyWorkspace(maria.db);
    expect(await listMyBoards(maria.db)).toEqual([]);
  });

  it("refuses an address that isn't one", async () => {
    const { anh, board } = await boardAndFriend();
    expect(await refusal(shareBoard(anh.db, board.id, "not an email", "editor"))).toBe("Enter a valid email address.");
  });
});

describe("what each person may do", () => {
  it("lets an editor change cards and share, but not the board's name or columns", async () => {
    const { anh, sam, board, todo } = await boardAndFriend();
    await shareBoard(anh.db, board.id, sam.email, "editor");

    await createCard(sam.db, todo, "Book the venue");
    expect(await shareBoard(sam.db, board.id, uniqueEmail("guest"), "viewer")).toBe("invited");
    expect(await refusal(updateBoard(sam.db, board.id, "Mine now", null))).toBe("Only the board's owner can rename it.");
    expect(await refusal(addColumn(sam.db, board.id, "Later", "todo"))).toBe(
      "Only the board's owner can change its columns.",
    );
  });

  it("lets a viewer open the board and change nothing", async () => {
    const { anh, sam, board, todo } = await boardAndFriend();
    await shareBoard(anh.db, board.id, sam.email, "viewer");

    expect(await getBoard(sam.db, board.code)).toMatchObject({ id: board.id });
    expect(await refusal(createCard(sam.db, todo, "Sneaky"))).toBeDefined();
    expect(await refusal(shareBoard(sam.db, board.id, uniqueEmail("x"), "editor"))).toBe(
      "You can view this board, so you can't share it.",
    );
  });

  it("lets the owner turn an editor into a viewer, and back", async () => {
    const { anh, sam, board, todo } = await boardAndFriend();
    await shareBoard(anh.db, board.id, sam.email, "editor");

    await setBoardRole(anh.db, board.id, sam.id, "viewer");
    expect(await refusal(createCard(sam.db, todo, "Nope"))).toBeDefined();
    await setBoardRole(anh.db, board.id, sam.id, "editor");
    await createCard(sam.db, todo, "Yes");

    expect(await refusal(setBoardRole(sam.db, board.id, anh.id, "viewer"))).toBe(
      "Only the board's owner can change what people can do.",
    );
  });

  it("lets the owner take someone off, lets anyone leave, and keeps the owner on", async () => {
    const { anh, sam, board } = await boardAndFriend();
    const kim = await seedPerson("kim");
    await shareBoard(anh.db, board.id, sam.email, "editor");
    await shareBoard(anh.db, board.id, kim.email, "editor");

    expect(await refusal(removeFromBoard(sam.db, board.id, kim.id))).toBe("Only the board's owner can take people off it.");
    await removeFromBoard(sam.db, board.id, sam.id);
    await removeFromBoard(anh.db, board.id, kim.id);

    expect(await listMyBoards(sam.db)).toEqual([]);
    expect(await getBoard(kim.db, board.code)).toBeNull();
    expect(await refusal(removeFromBoard(anh.db, board.id, anh.id))).toBe("The board's owner stays on it.");
  });

  it("keeps a stranger out of the board's people and invites", async () => {
    const { anh, board } = await boardAndFriend();
    const stranger = await seedPerson("stranger");
    await shareBoard(anh.db, board.id, uniqueEmail("maria"), "editor");

    expect((await listBoardPeople(stranger.db, board.id)).people).toEqual([]);
    expect(await listBoardInvites(stranger.db, board.id)).toEqual([]);
    expect(await refusal(shareBoard(stranger.db, board.id, stranger.email, "editor"))).toBe(
      "That board doesn't exist.",
    );
  });
});
