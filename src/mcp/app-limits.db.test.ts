// What an app someone allowed can do with its token when it goes around the agent tools and asks
// Supabase directly. (tools.db.test.ts runs every tool with such a token, so it shows what works.)

import { beforeEach, describe, expect, inject, it } from "vitest";
import { allowApp, allowedAppDb } from "../../test/db/allowed-app";
import { type Person, seedDb, seedPerson, signedOutDb, uniqueEmail } from "../../test/db/harness";
import type { Db } from "@/lib/supabase/db";
import { archiveBoard, createBoard, removeColumn } from "@/server/boards";
import { createCard } from "@/server/cards";
import { addComment, deleteComment, editComment } from "@/server/comments";
import { addField } from "@/server/fields";
import { addLabel } from "@/server/labels";
import { markAllNotificationsRead } from "@/server/notifications";
import { setNudgeTime } from "@/server/settings";
import { listBoardPeople, removeFromBoard, setBoardRole, shareBoard } from "@/server/sharing";
import { addCardTemplate } from "@/server/templates";
import { ensureMyWorkspace } from "@/server/workspaces";

const REFUSED = { code: "42501", message: "An app can't do that for you. Do it in CommonBoard." };

describe("an app with a person's token", () => {
  let person: Person;
  let app: Db;
  let board: string;
  let columns: string[];
  let card: string;

  beforeEach(async () => {
    person = await seedPerson("allower");
    const workspace = await ensureMyWorkspace(person.db);
    await createBoard(person.db, workspace.id, "Office move");
    const { data } = await person.db.from("boards").select("id, board_columns(id)").single();
    board = data!.id;
    columns = data!.board_columns.map((column) => column.id);
    card = (await createCard(person.db, columns[0], "Book the movers")).id;
    app = await allowedAppDb(person);
  });

  it("reads what the person can read, and changes a card", async () => {
    expect((await app.from("cards").select("title")).data).toEqual([{ title: "Book the movers" }]);
    const { error } = await app.rpc("rename_card", { target_card: card, card_title: "Book two movers" });
    expect(error).toBeNull();
  });

  it("sees who is on a board, but can't share it or change who is", async () => {
    const other = await seedPerson("other");
    await shareBoard(person.db, board, other.email, "viewer");
    await expect(shareBoard(app, board, "friend@example.test", "editor")).rejects.toMatchObject(REFUSED);
    expect((await listBoardPeople(app, board)).people).toHaveLength(2);
    await expect(setBoardRole(app, board, other.id, "editor")).rejects.toMatchObject(REFUSED);
    await expect(removeFromBoard(app, board, other.id)).rejects.toMatchObject(REFUSED);
  });

  it("can't archive a board, remove a column, add a label or change a setting", async () => {
    await expect(archiveBoard(app, board)).rejects.toMatchObject(REFUSED);
    await expect(removeColumn(app, columns[0], columns[1])).rejects.toMatchObject(REFUSED);
    await expect(addLabel(app, board, "Vendors")).rejects.toMatchObject(REFUSED);
    await expect(setNudgeTime(app, null)).rejects.toMatchObject(REFUSED);
  });

  it("can't take back what was said, settle the person's news, or set up fields and templates", async () => {
    const comment = await addComment(app, card, "Two quotes so far");
    await expect(editComment(app, comment, "Three quotes so far")).rejects.toMatchObject(REFUSED);
    await expect(deleteComment(app, comment)).rejects.toMatchObject(REFUSED);
    await expect(markAllNotificationsRead(app)).rejects.toMatchObject(REFUSED);
    await expect(addField(app, board, { name: "Budget", type: "number" })).rejects.toMatchObject(REFUSED);
    await expect(addCardTemplate(app, board, { name: "Quote" })).rejects.toMatchObject(REFUSED);
  });

  it("can't write to a table", async () => {
    const { error } = await app.from("cards").delete().eq("id", card);
    expect(error).toMatchObject(REFUSED);
  });

  it("can't add, open or remove a file", async () => {
    const path = `${card}/${crypto.randomUUID()}`;
    const file = new Blob(["Quote"], { type: "text/plain" });
    const mine = person.db.storage.from("card-files");
    const theirs = app.storage.from("card-files");

    expect((await theirs.upload(path, file)).error).not.toBeNull();
    expect((await mine.upload(path, file)).error).toBeNull();
    expect((await theirs.download(path)).error).not.toBeNull();
    await theirs.remove([path]);
    expect((await mine.download(path)).error).toBeNull();
  });

  // Supabase Auth takes the token as it takes the person's own, so the database does the refusing.
  it("can't move the account to another address, or give it a password", async () => {
    const { url, publishableKey } = inject("supabase");
    const token = await allowApp(person);
    const change = (body: object) =>
      fetch(`${url}/auth/v1/user`, {
        method: "PUT",
        headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

    expect((await change({ email: uniqueEmail("taken") })).ok).toBe(false);
    const { data } = await seedDb().auth.admin.getUserById(person.id);
    expect(data.user).toMatchObject({ email: person.email });
    expect(data.user?.new_email).toBeUndefined();

    const password = `Chosen-by-the-app-${crypto.randomUUID()}`;
    await change({ password });
    const signedIn = await signedOutDb().auth.signInWithPassword({ email: person.email, password });
    expect(signedIn.data.session).toBeNull();
  });
});
