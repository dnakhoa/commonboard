// The apps that may work as the signed-in person, such as Claude: one that asks, on the consent
// page, and the ones allowed already, on the You page. Supabase Auth keeps them; what an allowed
// app may do is decided by the database (app limits), not here.

import { appName, returnPlace } from "@/lib/auth/asking-app";
import type { Db } from "@/lib/supabase/db";

export type AskingApp = {
  id: string;
  name: string;
  /** Where the person goes afterwards, in words: "claude.ai". */
  place: string;
};

export type Asking =
  | { state: "asking"; app: AskingApp }
  /** The person allowed this app before, so there is nothing to ask. */
  | { state: "allowed"; goTo: string }
  /** The request ran out, was used already, or never was. */
  | { state: "gone" };

/** The app behind the request `authorizationId`, which Supabase made when the app asked. */
export async function readAskingApp(db: Db, authorizationId: string): Promise<Asking> {
  if (!authorizationId) return { state: "gone" };
  const { data, error } = await db.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error) {
    if (isTheirs(error)) return { state: "gone" };
    throw error;
  }
  if ("redirect_url" in data) {
    return returnPlace(data.redirect_url) ? { state: "allowed", goTo: data.redirect_url } : { state: "gone" };
  }
  const place = returnPlace(data.redirect_uri);
  if (!place) return { state: "gone" };
  return { state: "asking", app: { id: data.authorization_id, name: appName(data.client.name), place } };
}

/**
 * Lets the app in, or turns it away. Either way the answer is where to go next, which tells the
 * app; null when the request has run out meanwhile.
 */
export async function answerApp(db: Db, authorizationId: string, allow: boolean): Promise<string | null> {
  const { oauth } = db.auth;
  const { data, error } = allow
    ? await oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
    : await oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
  if (error) {
    if (isTheirs(error)) return null;
    throw error;
  }
  return returnPlace(data.redirect_url) ? data.redirect_url : null;
}

export type Agent = { id: string; name: string; allowedAt: string };

/** The apps the person allowed, latest first; null on a site where agents can't sign in. */
export async function listAgents(db: Db): Promise<Agent[] | null> {
  const { data, error } = await db.auth.oauth.listGrants();
  if (error) {
    if (error.status === 404) return null;
    throw error;
  }
  return data
    .map((grant) => ({ id: grant.client.id, name: appName(grant.client.name), allowedAt: grant.granted_at }))
    .toSorted((a, b) => b.allowedAt.localeCompare(a.allowedAt));
}

/** Ends what the person allowed an app. Its next request here is refused. */
export async function disconnectAgent(db: Db, clientId: string): Promise<void> {
  const { error } = await db.auth.oauth.revokeGrant({ clientId });
  if (error && error.status !== 404) throw error; // gone already is what was asked for
}

/** Whether a refusal is about the request itself, and not a fault on the site. */
function isTheirs(error: { status?: number }): boolean {
  return error.status !== undefined && error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429;
}
