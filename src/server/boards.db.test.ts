import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { seedPerson, seedWorkspaceMember, type Person } from "../../test/db/harness";
import { createBoard, getBoard, listMyBoards } from "./boards";
import { ensureMyWorkspace } from "./workspaces";

/** An admin's workspace with a member in it, and a stranger who has a workspace of their own. */
async function team() {
  const admin = await seedPerson("admin");
  const member = await seedPerson("member");
  const stranger = await seedPerson("stranger");
  const workspace = await ensureMyWorkspace(admin.db);
  await seedWorkspaceMember(workspace.id, member, "member");
  await ensureMyWorkspace(stranger.db);
  return { admin, member, stranger, workspace };
}

function refusal(promise: Promise<unknown>) {
  return promise.then(
    () => undefined,
    (error: { message: string }) => error.message,
  );
}

describe("creating a board", () => {
  it("opens with To do, Doing, Waiting, Done and Not doing, in that order", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);

    const created = await createBoard(mai.db, workspace.id, "Spring campaign");
    const board = await getBoard(mai.db, created.code);

    expect(board).toMatchObject({ id: created.id, name: "Spring campaign" });
    expect(board?.columns.map(({ name, type, limit }) => ({ name, type, limit }))).toEqual([
      { name: "To do", type: "todo", limit: null },
      { name: "Doing", type: "doing", limit: null },
      { name: "Waiting", type: "waiting", limit: null },
      { name: "Done", type: "done", limit: null },
      { name: "Not doing", type: "set_aside", limit: null },
    ]);
  });

  it("lets a workspace member create one, and puts them on it", async () => {
    const { member, workspace } = await team();

    const created = await createBoard(member.db, workspace.id, "  Office move ");

    expect(created.name).toBe("Office move");
    expect(await getBoard(member.db, created.code)).toMatchObject({ id: created.id });
    expect(await listMyBoards(member.db, workspace.id)).toEqual([created]);
  });

  it("gives every board its own link code", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);

    const first = await createBoard(mai.db, workspace.id, "Hiring");
    const second = await createBoard(mai.db, workspace.id, "Hiring");

    expect(first.code).toMatch(/^[0-9a-f]{8}$/);
    expect(second.code).not.toBe(first.code);
  });

  it("refuses a blank or overlong name", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);

    expect(await refusal(createBoard(mai.db, workspace.id, "   "))).toBe("Give the board a name.");
    expect(await refusal(createBoard(mai.db, workspace.id, "x".repeat(81)))).toBe(
      "Keep the board's name to 80 characters.",
    );
  });

  it("refuses a stranger the same way as a workspace that doesn't exist", async () => {
    const { stranger, workspace } = await team();

    const outsider = await refusal(createBoard(stranger.db, workspace.id, "Sneaky"));
    const missing = await refusal(createBoard(stranger.db, randomUUID(), "Sneaky"));

    expect(outsider).toBe("That workspace doesn't exist.");
    expect(missing).toBe(outsider);
  });

  it("keeps an icon when one is given, and none otherwise", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);

    const reading = await createBoard(mai.db, workspace.id, "PhD Year 1", { icon: "📚" });
    const plain = await createBoard(mai.db, workspace.id, "Errands");

    expect(reading.icon).toBe("📚");
    expect(plain.icon).toBeNull();
    expect(await getBoard(mai.db, reading.code)).toMatchObject({ icon: "📚" });
  });

  it("gives each new board the next colour, in order, by how many boards the workspace has", async () => {
    const { admin, member, workspace } = await team();
    const names = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"];

    const colours = [];
    for (const [i, name] of names.entries()) {
      // Alternate makers: the count is the workspace's, not what the maker can see.
      const maker = i % 2 === 0 ? member : admin;
      colours.push((await createBoard(maker.db, workspace.id, name)).colour);
    }

    expect(colours).toEqual(["lavender", "mint", "peach", "lime", "sky", "rose", "lavender"]);
  });

  it("refuses an overlong icon", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);

    expect(await refusal(createBoard(mai.db, workspace.id, "Errands", { icon: "x".repeat(17) }))).toBe(
      "Pick a single emoji for the board's icon.",
    );
  });

  it("starts with the columns asked for, in that order", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);

    const created = await createBoard(mai.db, workspace.id, "Reading list", {
      columns: [
        { name: "To read", type: "todo" },
        { name: " Reading ", type: "doing" },
        { name: "Notes to write", type: "waiting" },
        { name: "Done", type: "done" },
      ],
    });
    const board = await getBoard(mai.db, created.code);

    expect(board?.columns.map(({ name, type }) => ({ name, type }))).toEqual([
      { name: "To read", type: "todo" },
      { name: "Reading", type: "doing" },
      { name: "Notes to write", type: "waiting" },
      { name: "Done", type: "done" },
    ]);
  });

  it("refuses starting columns that are empty, unnamed or of no known type", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);
    const make = (columns: { name: string; type: string }[]) =>
      refusal(createBoard(mai.db, workspace.id, "Bad", { columns: columns as never }));

    expect(await make([])).toBe("Give the board between 1 and 12 columns.");
    expect(await make([{ name: "  ", type: "todo" }])).toBe("Give every column a name of up to 40 characters.");
    expect(await make([{ name: "Later", type: "someday" }])).toBe("A column's type must be to do, doing, waiting, done or set aside.");
    expect(await listMyBoards(mai.db, workspace.id)).toEqual([]);
  });
});

describe("who can open a board", () => {
  async function boardMadeByMember() {
    const people = await team();
    const board = await createBoard(people.member.db, people.workspace.id, "Client onboarding");
    const otherMember = await seedPerson("other-member");
    await seedWorkspaceMember(people.workspace.id, otherMember, "member");
    return { ...people, board, otherMember };
  }

  it("lets a workspace admin open every board in the workspace", async () => {
    const { admin, board, workspace } = await boardMadeByMember();

    expect(await getBoard(admin.db, board.code)).toMatchObject({ id: board.id });
    expect(await listMyBoards(admin.db, workspace.id)).toEqual([board]);
  });

  it("gives a member who isn't on the board and a stranger the same answer as a missing board", async () => {
    const { otherMember, stranger, board, workspace } = await boardMadeByMember();

    for (const person of [otherMember, stranger]) {
      expect(await getBoard(person.db, board.code)).toBeNull();
      expect(await getBoard(person.db, "zz000000")).toBeNull();
    }
    expect(await listMyBoards(otherMember.db, workspace.id)).toEqual([]);
    expect(await listMyBoards(stranger.db, workspace.id)).toEqual([]);
  });

  it("keeps the board's columns out of reach of people who can't open it", async () => {
    const { otherMember, stranger, member, board } = await boardMadeByMember();
    const columnsSeenBy = async (person: Person) => {
      const { data, error } = await person.db
        .from("board_columns")
        .select("id")
        .eq("board_id", board.id);
      if (error) throw error;
      return data.length;
    };

    expect(await columnsSeenBy(member)).toBe(5);
    expect(await columnsSeenBy(otherMember)).toBe(0);
    expect(await columnsSeenBy(stranger)).toBe(0);
  });

  it("refuses writes that skip the board service, even from someone on the board", async () => {
    const { member, board } = await boardMadeByMember();

    const renamed = await member.db.from("boards").update({ name: "Mine" }).eq("id", board.id);
    const added = await member.db
      .from("board_columns")
      .insert({ board_id: board.id, name: "Review", type: "doing", position: "a5" });
    const joined = await member.db
      .from("board_members")
      .insert({ board_id: board.id, user_id: member.id });

    expect([renamed.error?.code, added.error?.code, joined.error?.code]).toEqual([
      "42501",
      "42501",
      "42501",
    ]);
    expect(await getBoard(member.db, board.code)).toMatchObject({ name: "Client onboarding" });
  });

  it("lists a person's boards oldest first", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);
    const first = await createBoard(mai.db, workspace.id, "Spring campaign");
    const second = await createBoard(mai.db, workspace.id, "Office move");

    expect(await listMyBoards(mai.db, workspace.id)).toEqual([first, second]);
  });
});
