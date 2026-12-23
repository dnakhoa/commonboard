// Ready-made boards and people for database tests that start from "a team with a board".

import { type Board, createBoard, getBoard } from "../../src/server/boards";
import { shareBoard } from "../../src/server/sharing";
import { ensureMyWorkspace } from "../../src/server/workspaces";
import { seedPerson, seedWorkspaceMember } from "./harness";

/**
 * A board made by a workspace member, with the workspace admin (not on the board), the member,
 * a member of the same workspace who isn't on the board, and a stranger with their own workspace.
 */
export async function boardWithTeam() {
  const admin = await seedPerson("admin");
  const member = await seedPerson("member");
  const otherMember = await seedPerson("other-member");
  const stranger = await seedPerson("stranger");
  const workspace = await ensureMyWorkspace(admin.db);
  await seedWorkspaceMember(workspace.id, member, "member");
  await seedWorkspaceMember(workspace.id, otherMember, "member");
  await ensureMyWorkspace(stranger.db);
  const created = await createBoard(member.db, workspace.id, "Open day");
  const board = (await getBoard(member.db, created.code)) as Board;
  return { admin, member, otherMember, stranger, workspace, board };
}

/** That board with its maker as `owner`, an `editor` and a `viewer` on it, and everyone kept off it. */
export async function sharedBoard() {
  const { member: owner, otherMember: editor, admin, stranger, workspace, board } = await boardWithTeam();
  const viewer = await seedPerson("viewer");
  await ensureMyWorkspace(viewer.db);
  await shareBoard(owner.db, board.id, editor.email, "editor");
  await shareBoard(owner.db, board.id, viewer.email, "viewer");
  return { owner, editor, viewer, admin, stranger, workspace, board };
}

/** The refusal's message, or undefined when the call went through. */
export function refusal(promise: Promise<unknown>): Promise<string | undefined> {
  return promise.then(
    () => undefined,
    (error: { message: string }) => error.message,
  );
}

/** The refusals of calls made at the same time, in order. */
export function refusals(promises: Promise<unknown>[]): Promise<(string | undefined)[]> {
  return Promise.all(promises.map(refusal));
}

/** The board's column called `name`. */
export function column(board: Board, name: string) {
  const found = board.columns.find((c) => c.name === name);
  if (!found) throw new Error(`No column called ${name}`);
  return found;
}
