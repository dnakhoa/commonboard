import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CARD_FILES_BUCKET } from "@/lib/cards/files";
import type { Db } from "@/lib/supabase/db";
import { seedDb } from "../../test/db/harness";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { addCardFile, cardFileUrl, discardCardFileUpload, removeCardFile, startCardFileUpload } from "./card-files";
import { createCard, getCardDetails } from "./cards";

async function boardCard() {
  const team = await boardWithTeam();
  const card = await createCard(team.member.db, column(team.board, "To do").id, "Read Smith 2021");
  return { ...team, card };
}

/** Uploads `body` for the card the way the browser does: to the signed address, by PUT. */
async function upload(db: Db, cardId: string, name: string, body: string, type = "text/plain") {
  const { path, url } = await startCardFileUpload(db, cardId, { name, size: body.length });
  const sent = await fetch(url, {
    method: "PUT",
    body: new Blob([body], { type }),
    headers: { "content-type": type, "x-upsert": "false" },
  });
  expect(sent.ok).toBe(true);
  return path;
}

describe("files on a card", () => {
  it("keeps a file, opens it, and deletes its bytes when it is removed", async () => {
    const { member, card } = await boardCard();

    const path = await upload(member.db, card.id, "notes.txt", "Chapter 3 first.");
    const id = await addCardFile(member.db, card.id, path, "notes.txt");
    expect(await addCardFile(member.db, card.id, path, "notes.txt")).toBe(id);

    const details = await getCardDetails(member.db, card.id);
    expect(details?.files).toMatchObject([
      { id, name: "notes.txt", sizeBytes: 16, contentType: expect.stringMatching(/^text\/plain/) },
    ]);
    // Adding a file is not written to the card's history, as with links.
    expect(details?.history.map((entry) => entry.event)).toEqual(["created"]);

    const url = await cardFileUrl(member.db, id);
    expect(await (await fetch(url as string)).text()).toBe("Chapter 3 first.");

    await removeCardFile(member.db, id);
    expect((await getCardDetails(member.db, card.id))?.files).toEqual([]);
    expect((await seedDb().storage.from(CARD_FILES_BUCKET).list(card.id)).data).toEqual([]);
  });

  it("refuses a file over the limit, one that never arrived, and one uploaded for another card", async () => {
    const { member, board, card } = await boardCard();
    const other = await createCard(member.db, column(board, "To do").id, "Read Jones 2022");

    expect(await refusal(startCardFileUpload(member.db, card.id, { name: "data.zip", size: 212 * 1024 * 1024 }))).toBe(
      "data.zip is 212 MB. A file can be up to 25 MB.",
    );
    expect(await refusal(addCardFile(member.db, card.id, `${card.id}/${randomUUID()}`, "ghost.pdf"))).toBe(
      "That file didn't finish uploading. Try again.",
    );

    const path = await upload(member.db, card.id, "a.txt", "a");
    expect(await refusal(addCardFile(member.db, other.id, path, "a.txt"))).toBe("That file belongs to another card.");
    expect((await getCardDetails(member.db, other.id))?.files).toEqual([]);
  });

  it("keeps a card to 20 files", async () => {
    const { member, board, card } = await boardCard();
    const seeded = Array.from({ length: 20 }, (_, i) => ({
      card_id: card.id,
      board_id: board.id,
      name: `scan-${i}.pdf`,
      size_bytes: 1,
      storage_path: `${card.id}/${randomUUID()}`,
    }));
    const { error } = await seedDb().from("card_files").insert(seeded);
    expect(error).toBeNull();

    expect(await refusal(startCardFileUpload(member.db, card.id, { name: "one-more.pdf", size: 1 }))).toBe(
      "A card can have up to 20 files.",
    );
  });

  it("deletes the bytes of a cancelled upload, and leaves a file on the card alone", async () => {
    const { member, card } = await boardCard();
    const kept = await upload(member.db, card.id, "kept.txt", "kept");
    await addCardFile(member.db, card.id, kept, "kept.txt");
    const cancelled = await upload(member.db, card.id, "cancelled.txt", "cancelled");

    await discardCardFileUpload(member.db, card.id, cancelled);
    await discardCardFileUpload(member.db, card.id, kept);

    const stored = (await seedDb().storage.from(CARD_FILES_BUCKET).list(card.id)).data ?? [];
    expect(stored.map((object) => `${card.id}/${object.name}`)).toEqual([kept]);
  });

  it("keeps files from people who can't open or change the board", async () => {
    const { member, otherMember, stranger, card } = await boardCard();
    const path = await upload(member.db, card.id, "notes.txt", "Private notes");
    const id = await addCardFile(member.db, card.id, path, "notes.txt");

    for (const person of [otherMember, stranger]) {
      expect(await cardFileUrl(person.db, id)).toBeNull();
      expect(await refusal(startCardFileUpload(person.db, card.id, { name: "mine.txt", size: 4 }))).toBe(
        "That card doesn't exist.",
      );
      expect(await refusal(removeCardFile(person.db, id))).toBe("That file doesn't exist.");

      const bucket = person.db.storage.from(CARD_FILES_BUCKET);
      expect((await bucket.upload(`${card.id}/${randomUUID()}`, new Blob(["mine"]))).error).not.toBeNull();
      expect((await bucket.download(path)).error).not.toBeNull();
      await bucket.remove([path]);
    }

    const url = await cardFileUrl(member.db, id);
    expect(await (await fetch(url as string)).text()).toBe("Private notes");
  });
});
