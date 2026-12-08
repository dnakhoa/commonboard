import type { Db } from "@/lib/supabase/db";
import {
  CARD_FILES_BUCKET,
  MAX_FILES_PER_CARD,
  TOO_MANY_FILES,
  opensInBrowser,
  tooBigReason,
} from "@/lib/cards/files";

export type CardFile = {
  id: string;
  name: string;
  sizeBytes: number;
  contentType: string;
  addedAt: string;
};

/** A refusal written for people, carrying the code the database gives its own. */
class Refusal extends Error {
  constructor(
    message: string,
    readonly code: "22023" | "P0002" = "22023",
  ) {
    super(message);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A card's files, oldest first. */
export async function listCardFiles(db: Db, cardId: string): Promise<CardFile[]> {
  const { data, error } = await db
    .from("card_files")
    .select("id, name, size_bytes, content_type, created_at")
    .eq("card_id", cardId)
    .order("created_at")
    .order("id");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    sizeBytes: row.size_bytes,
    contentType: row.content_type,
    addedAt: row.created_at,
  }));
}

/**
 * Where to send a file for `cardId`: a signed upload address, good for one file, and the path it
 * will be kept at. Refuses a file over the size limit, a card that already has its fill of files,
 * and a card the person can't change (storage's insert policy).
 */
export async function startCardFileUpload(
  db: Db,
  cardId: string,
  file: { name: string; size: number },
): Promise<{ path: string; url: string }> {
  const big = tooBigReason(file.name, file.size);
  if (big) throw new Refusal(big);
  if (!UUID.test(cardId)) throw new Refusal("That card doesn't exist.", "P0002");

  const { count, error: countError } = await db
    .from("card_files")
    .select("id", { count: "exact", head: true })
    .eq("card_id", cardId);
  if (countError) throw countError;
  if ((count ?? 0) >= MAX_FILES_PER_CARD) throw new Refusal(TOO_MANY_FILES);

  const path = `${cardId.toLowerCase()}/${crypto.randomUUID()}`;
  const { data, error } = await db.storage.from(CARD_FILES_BUCKET).createSignedUploadUrl(path);
  if (error) {
    if (isClientError(error)) throw new Refusal("That card doesn't exist.", "P0002");
    throw error;
  }
  return { path, url: data.signedUrl };
}

/**
 * Puts a file that has finished uploading to `path` on the card, as `name`; returns its id. When
 * the database refuses it, the uploaded bytes are deleted again.
 */
export async function addCardFile(db: Db, cardId: string, path: string, name: string): Promise<string> {
  const { data, error } = await db.rpc("add_card_file", { target_card: cardId, file_path: path, file_name: name });
  if (error) {
    await discardCardFileUpload(db, cardId, path).catch(() => {});
    throw error;
  }
  return data;
}

/** Deletes bytes uploaded for `cardId` that never went on the card (a cancelled upload). */
export async function discardCardFileUpload(db: Db, cardId: string, path: string): Promise<void> {
  if (!path.startsWith(`${cardId.toLowerCase()}/`)) return;
  const { data, error } = await db.from("card_files").select("id").eq("storage_path", path).maybeSingle();
  if (error) throw error;
  if (data) return;
  const removed = await db.storage.from(CARD_FILES_BUCKET).remove([path]);
  if (removed.error) throw removed.error;
}

/** Takes a file off its card and deletes its bytes. */
export async function removeCardFile(db: Db, fileId: string): Promise<void> {
  if (!UUID.test(fileId)) throw new Refusal("That file doesn't exist.", "P0002");
  const { data: path, error } = await db.rpc("remove_card_file", { target_file: fileId });
  if (error) throw error;
  const removed = await db.storage.from(CARD_FILES_BUCKET).remove([path]);
  // The file is already off the card; bytes left behind cost space, not correctness.
  if (removed.error) console.error("Couldn't delete a removed file's bytes", path, removed.error);
}

/**
 * A short-lived address for a file's bytes, or null when the file doesn't exist or the person
 * can't open its card. Pictures, PDFs and the like open in the browser; anything else downloads
 * under its own name.
 */
export async function cardFileUrl(db: Db, fileId: string): Promise<string | null> {
  if (!UUID.test(fileId)) return null;
  const { data: file, error } = await db
    .from("card_files")
    .select("name, content_type, storage_path")
    .eq("id", fileId)
    .maybeSingle();
  if (error) throw error;
  if (!file) return null;
  const { data, error: signError } = await db.storage
    .from(CARD_FILES_BUCKET)
    .createSignedUrl(file.storage_path, 60, opensInBrowser(file.content_type) ? undefined : { download: file.name });
  if (signError) throw signError;
  return data.signedUrl;
}

/** Storage's answer for a request it refused (a policy, a missing object), as opposed to a fault. */
function isClientError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("status" in error)) return false;
  const status = Number(error.status);
  return status >= 400 && status < 500;
}
