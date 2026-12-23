import { redirect } from "next/navigation";
import { cache } from "react";
import { personFromClaims } from "@/lib/people/person";
import { createRequestDb } from "@/lib/supabase/server";
import { ensureMyWorkspace } from "@/server/workspaces";

/**
 * The signed-in person and their workspace, read once per request: the shell (for the sky) and
 * the sidebar share it. Someone signed out goes to sign in; a first-time person gets a workspace.
 */
export const readSignedIn = cache(async () => {
  const db = await createRequestDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims.email) redirect("/sign-in");
  const person = personFromClaims(data.claims);
  const workspace = await ensureMyWorkspace(db);
  return { db, me: data.claims.sub, person, workspace };
});
