// An app someone allowed to work as them, as an AI agent is. It gets in the whole way a real one
// does: it registers with Supabase Auth, the person allows it, and it swaps the code for a token.

import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { inject } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/db";
import type { Person } from "./harness";

const CALLBACK = "http://127.0.0.1:43210/callback";

/** A Supabase client holding an app's token for `person`: what an app has if it skips our server. */
export async function allowedAppDb(person: Person): Promise<Db> {
  const { url, publishableKey } = inject("supabase");
  const token = await allowApp(person);
  return createClient<Database>(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Registers an app with local Supabase Auth, has `person` allow it, and returns its access token. */
export async function allowApp(person: Person): Promise<string> {
  const { authorizationId, tokenFrom } = await askToBeLetIn();
  const details = await person.db.auth.oauth.getAuthorizationDetails(authorizationId);
  if (details.error) throw details.error;
  const allowed = await person.db.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true });
  if (allowed.error) throw allowed.error;
  return tokenFrom(allowed.data.redirect_url);
}

/**
 * Registers an app called `name` and asks to be let in, as far as the consent page: the request the
 * page is opened with, and how the app gets its token from the address it is sent back to.
 */
export async function askToBeLetIn(
  name = "Test agent",
): Promise<{ authorizationId: string; tokenFrom: (sentBackTo: string) => Promise<string> }> {
  const { url } = inject("supabase");
  // One of the addresses an agent tries, and one both a local and a hosted project answer at.
  const metadata = await answer<{
    registration_endpoint: string;
    authorization_endpoint: string;
    token_endpoint: string;
  }>(await fetch(`${url}/auth/v1/.well-known/openid-configuration`));

  const registered = await fetch(metadata.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: name,
      redirect_uris: [CALLBACK],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  const { client_id } = await answer<{ client_id: string }>(registered);

  const verifier = randomBytes(32).toString("base64url");
  const authorize = new URL(metadata.authorization_endpoint);
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id,
    redirect_uri: CALLBACK,
    state: "state",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  const sentTo = (await fetch(authorize, { redirect: "manual" })).headers.get("location");
  const authorizationId = sentTo && new URL(sentTo).searchParams.get("authorization_id");
  if (!authorizationId) throw new Error(`Authorizing went to ${sentTo}, not the consent page.`);

  return {
    authorizationId,
    async tokenFrom(sentBackTo) {
      const code = new URL(sentBackTo).searchParams.get("code") ?? "";
      const exchanged = await fetch(metadata.token_endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CALLBACK, client_id, code_verifier: verifier }),
      });
      return (await answer<{ access_token: string }>(exchanged)).access_token;
    },
  };
}

async function answer<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.url} answered ${response.status}: ${text}`);
  return JSON.parse(text) as T;
}
