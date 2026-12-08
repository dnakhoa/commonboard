import { describe, expect, it } from "vitest";
import { seedPerson } from "../../test/db/harness";
import { column } from "../../test/db/team";
import { createBoard, getBoard } from "./boards";
import { createCard, moveCard } from "./cards";
import { listAddTargets, listMyWork } from "./work";
import { ensureMyWorkspace } from "./workspaces";

async function personWithTwoBoards() {
  const mai = await seedPerson("admin");
  const workspace = await ensureMyWorkspace(mai.db);
  const reading = await createBoard(mai.db, workspace.id, "Reading", { icon: "📚" });
  const errands = await createBoard(mai.db, workspace.id, "Errands");
  return {
    mai,
    workspace,
    reading: (await getBoard(mai.db, reading.code))!,
    errands: (await getBoard(mai.db, errands.code))!,
  };
}

describe("a person's work across boards", () => {
  it("lists every card on the workspace's boards with its board and column", async () => {
    const { mai, workspace, reading, errands } = await personWithTwoBoards();
    await createCard(mai.db, column(reading, "To do").id, "Read Bauer 2022");
    const doing = await createCard(mai.db, column(reading, "To do").id, "Read Tang 2019");
    await moveCard(mai.db, doing.id, { columnId: column(reading, "Doing").id });
    await createCard(mai.db, column(errands, "To do").id, "Renew passport");

    const work = await listMyWork(mai.db, workspace.id);

    expect(work.map((card) => [card.title, card.board.name, card.column.name, card.column.type])).toEqual([
      ["Read Bauer 2022", "Reading", "To do", "todo"],
      ["Read Tang 2019", "Reading", "Doing", "doing"],
      ["Renew passport", "Errands", "To do", "todo"],
    ]);
    expect(work[0].board).toMatchObject({ code: reading.code, icon: "📚", colour: "lavender" });
    expect(work[2].board.colour).toBe("mint");
  });

  it("leaves out other people's workspaces", async () => {
    const { mai, workspace, reading } = await personWithTwoBoards();
    await createCard(mai.db, column(reading, "To do").id, "Read Bauer 2022");
    const stranger = await seedPerson("stranger");
    const theirs = await ensureMyWorkspace(stranger.db);

    expect(await listMyWork(stranger.db, workspace.id)).toEqual([]);
    expect(await listMyWork(stranger.db, theirs.id)).toEqual([]);
  });

  it("offers each board's first to-do column as where a card from Home goes", async () => {
    const mai = await seedPerson("admin");
    const workspace = await ensureMyWorkspace(mai.db);
    const project = await createBoard(mai.db, workspace.id, "Thesis", {
      columns: [
        { name: "Ideas", type: "set_aside" },
        { name: "Next", type: "todo" },
        { name: "Done", type: "done" },
      ],
    });
    const plain = await createBoard(mai.db, workspace.id, "Someday", { columns: [{ name: "Maybe", type: "waiting" }] });

    const targets = await listAddTargets(mai.db, workspace.id);

    expect(targets.map((target) => [target.board.code, target.columnName, target.board.colour])).toEqual([
      [project.code, "Next", "lavender"],
      [plain.code, "Maybe", "mint"],
    ]);
    expect(await listAddTargets((await seedPerson("stranger")).db, workspace.id)).toEqual([]);
  });
});

