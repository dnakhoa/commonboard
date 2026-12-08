// Database test harness: seeds people in local Supabase and gives each one a client signed in
// as them, so tests call the app's service functions exactly as that person would.
//
// The secret (service) key is used here only to seed: create people and set up rows no public
// call can create yet. Service functions under test always get a person's own client.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { inject } from "vitest";
import type { Db } from "@/lib/supabase/db";
import type { Database } from "@/lib/supabase/database.types";

export type Person = {
  id: string;
  email: string;
  /** A Supabase client signed in as this person. Pass it to service functions. */
  db: Db;
};

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

let seedClient: Db | undefined;

/** Service-key client for seeding only. Never pass it to a service function under test. */
export function seedDb(): Db {
  const { url, secretKey } = inject("supabase");
  seedClient ??= createClient<Database>(url, secretKey, clientOptions);
  return seedClient;
}

/** A client with no session: someone who has not signed in. */
export function signedOutDb(): Db {
  const { url, publishableKey } = inject("supabase");
  return createClient<Database>(url, publishableKey, clientOptions);
}

/**
 * Creates a new person with a unique email and signs them in the way the app does: a magic
 * link's token hash verified by the client. `label` only makes the email readable in failures.
 */
export async function seedPerson(label = "person"): Promise<Person> {
  const email = uniqueEmail(label);
  const seed = seedDb();

  const created = await seed.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) throw created.error;

  const link = await seed.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw link.error;

  const db = signedOutDb();
  const verified = await db.auth.verifyOtp({
    type: "magiclink",
    token_hash: link.data.properties.hashed_token,
  });
  if (verified.error) throw verified.error;

  return { id: created.data.user.id, email, db };
}

/**
 * Puts a person in a workspace with a role. Seeding only, until invites exist: then tests
 * should add people through the invite service instead.
 */
export async function seedWorkspaceMember(
  workspaceId: string,
  person: Person,
  role: Database["public"]["Enums"]["workspace_role"],
): Promise<void> {
  const { error } = await seedDb()
    .from("workspace_members")
    .insert({ workspace_id: workspaceId, user_id: person.id, role });
  if (error) throw error;
}

/** An email address no other test uses. `label` only makes it readable in failures. */
export function uniqueEmail(label = "person"): string {
  return `${label}-${randomUUID().slice(0, 8)}@example.test`;
}

/**
 * The link in the newest email sent to `email`, read from the local mail catcher. Waits a few
 * seconds for the email to arrive.
 */
export async function latestEmailLink(email: string): Promise<string> {
  const { mailUrl } = inject("supabase");
  const query = encodeURIComponent(`to:"${email}"`);

  for (let attempt = 0; attempt < 30; attempt++) {
    const search = await fetch(`${mailUrl}/api/v1/search?query=${query}&limit=1`);
    const { messages } = (await search.json()) as { messages: { ID: string }[] };
    if (messages.length > 0) {
      const message = await fetch(`${mailUrl}/api/v1/message/${messages[0].ID}`);
      const { HTML } = (await message.json()) as { HTML: string };
      const href = HTML.match(/href="([^"]+)"/)?.[1];
      if (!href) throw new Error(`The email to ${email} has no link.`);
      return href.replaceAll("&amp;", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`No email reached ${email} in the local mail catcher.`);
}
