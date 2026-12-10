// Database test harness: seeds people in local Supabase and gives each one a client signed in
// as them, so tests call the app's service functions exactly as that person would.
//
// The secret (service) key is used here only to seed: create people and set up rows no public
// call can create yet. Service functions under test always get a person's own client.

import { execFileSync } from "node:child_process";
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

/**
 * Moves a card's latest history row (its last move, say) to `at`. Card history is append-only to
 * every API role, the service key included, so this goes straight to the local database with psql.
 */
export function backdateLatestHistory(cardId: string, at: Date): void {
  const { dbUrl } = inject("supabase");
  execFileSync(
    "psql",
    [dbUrl, "--quiet", "--no-psqlrc", "-v", "ON_ERROR_STOP=1", "-v", `card=${cardId}`, "-v", `at=${at.toISOString()}`],
    {
      input:
        "update public.card_history set happened_at = :'at'::timestamptz " +
        "where id = (select max(id) from public.card_history where card_id = :'card'::uuid);",
      stdio: ["pipe", "ignore", "pipe"],
    },
  );
}

/** Runs `sql` as the database owner with psql and returns its rows, one string per row, `|` between fields. */
export function psqlRows(sql: string): string[] {
  const { dbUrl } = inject("supabase");
  const out = execFileSync("psql", [dbUrl, "--quiet", "--no-psqlrc", "--tuples-only", "--no-align", "-v", "ON_ERROR_STOP=1"], {
    input: sql,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  return out.split("\n").filter((line) => line !== "");
}

/** A client with no session: someone who has not signed in. */
export function signedOutDb(): Db {
  const { url, publishableKey } = inject("supabase");
  return createClient<Database>(url, publishableKey, clientOptions);
}

/**
 * A signed-out client that signs in the way the app's server client does: PKCE, keeping the
 * code verifier it makes when it asks for a link, as a browser keeps it in a cookie.
 */
export function pkceBrowserDb(): Db {
  const { url, publishableKey } = inject("supabase");
  return createClient<Database>(url, publishableKey, {
    auth: { ...clientOptions.auth, flowType: "pkce" },
  });
}

/**
 * Where a hosted project's default sign-in email lands: it links to Supabase's verify endpoint,
 * which redirects to the app with a one-time `code`. Takes the local email's link (the custom
 * template's `token_hash` link) and returns that landing URL. `type` is the email's kind: a
 * newcomer's first link confirms their sign-up ("signup"); later ones are "magiclink".
 */
export async function landingFromSupabaseVerify(
  localLink: string,
  type: "signup" | "magiclink",
): Promise<URL> {
  const { url } = inject("supabase");
  const link = new URL(localLink);
  const redirectTo = new URL(link);
  redirectTo.searchParams.delete("token_hash");
  redirectTo.searchParams.delete("type");

  const verify = new URL("/auth/v1/verify", url);
  verify.searchParams.set("token", link.searchParams.get("token_hash") ?? "");
  verify.searchParams.set("type", type);
  verify.searchParams.set("redirect_to", redirectTo.toString());

  const response = await fetch(verify, { redirect: "manual" });
  const location = response.headers.get("location");
  if (!location) throw new Error(`Supabase's verify endpoint gave ${response.status}, no redirect.`);
  return new URL(location);
}

/**
 * Creates a new person with a unique email and signs them in the way the app does: a magic
 * link's token hash verified by the client. `label` only makes the email readable in failures.
 * `timeZone` is the zone their browser gave when they signed up, as the sign-in form sends it.
 * `email` picks their address, for a person someone invited before they had an account.
 */
export async function seedPerson(
  label = "person",
  { timeZone, email = uniqueEmail(label) }: { timeZone?: string; email?: string } = {},
): Promise<Person> {
  const seed = seedDb();

  const created = await seed.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: timeZone ? { time_zone: timeZone } : undefined,
  });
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
 * seconds for the email to arrive; given `not`, waits for a newer email whose link differs.
 */
export async function latestEmailLink(email: string, { not }: { not?: string } = {}): Promise<string> {
  return latestEmail(email, "link", (html) => {
    const href = html.match(/href="([^"]+)"/)?.[1];
    const link = href?.replaceAll("&amp;", "&");
    return link && link !== not ? link : null;
  });
}

/** The 6-digit code in the newest email sent to `email`, read from the local mail catcher. */
export async function latestEmailCode(email: string): Promise<string> {
  return latestEmail(email, "code", (html) => html.match(/>\s*(\d{6})\s*</)?.[1] ?? null);
}

/** Reads the newest email to `email` with `read`, waiting a few seconds until it finds what it wants. */
async function latestEmail(email: string, what: string, read: (html: string) => string | null): Promise<string> {
  const { mailUrl } = inject("supabase");
  const query = encodeURIComponent(`to:"${email}"`);

  let arrived = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    const search = await fetch(`${mailUrl}/api/v1/search?query=${query}&limit=1`);
    const { messages } = (await search.json()) as { messages: { ID: string }[] };
    if (messages.length > 0) {
      arrived = true;
      const message = await fetch(`${mailUrl}/api/v1/message/${messages[0].ID}`);
      const { HTML } = (await message.json()) as { HTML: string };
      const found = read(HTML);
      if (found) return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(
    arrived ? `The email to ${email} has no ${what}.` : `No email reached ${email} in the local mail catcher.`,
  );
}
