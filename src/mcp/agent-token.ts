// Who an agent's request is from. The hosted server takes the access token Supabase gives an app
// once the person has allowed it on the consent page; the token acts as that person, so
// everything behind it goes through the same row-level security as they do.

import { type AuthInfo, OAuthError, OAuthErrorCode } from "@modelcontextprotocol/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/db";
import { supabaseEnv } from "@/lib/supabase/env";

/** A Supabase client that sends `token` with every request, and keeps nothing. */
export function dbForToken(token: string): Db {
  const { url, publishableKey } = supabaseEnv();
  return createClient<Database>(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Checks an agent's token: genuine, unexpired, and given to an app the person allowed. A session
 * from the website carries no `client_id` and is refused, so nothing gets in here without having
 * been through the consent page. Supabase is asked each time whether the sign-in still stands: a
 * token is good for up to an hour by itself, and Disconnect has to mean now.
 */
export async function verifyAgentToken(token: string): Promise<AuthInfo> {
  const { auth } = dbForToken(token);
  const { data, error } = await auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims || claims.role !== "authenticated") {
    throw new OAuthError(OAuthErrorCode.InvalidToken, "This sign-in has ended. Connect CommonBoard again.");
  }
  const clientId: unknown = claims.client_id;
  if (typeof clientId !== "string" || clientId === "") {
    throw new OAuthError(OAuthErrorCode.InvalidToken, "Connect this app to CommonBoard first.");
  }
  const { error: ended } = await auth.getUser(token);
  if (ended) throw new OAuthError(OAuthErrorCode.InvalidToken, "This sign-in has ended. Connect CommonBoard again.");
  return { token, clientId, scopes: [], expiresAt: claims.exp };
}
