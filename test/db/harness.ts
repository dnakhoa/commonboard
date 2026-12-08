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
  const email = `${label}-${randomUUID().slice(0, 8)}@example.test`;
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
