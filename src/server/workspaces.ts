// Workspace service: what the app asks of workspaces. A thin layer over the database, whose
// row-level security decides what each person can see.

import type { Db } from "@/lib/supabase/db";
import type { Database } from "@/lib/supabase/database.types";

export type WorkspaceRole = Database["public"]["Enums"]["workspace_role"];

export type WorkspaceSummary = {
  id: string;
  name: string;
  /** The signed-in person's role in this workspace. */
  myRole: WorkspaceRole;
  /** The IANA time zone every day on the workspace's cards is read in, e.g. "Pacific/Auckland". */
  timeZone: string;
};

/**
 * The signed-in person's workspace. On their first sign-in (no workspace yet) one is created
 * with them as admin, in the time zone their browser gave when they signed up (UTC when it gave
 * none); after that the same one comes back.
 */
export async function ensureMyWorkspace(db: Db): Promise<WorkspaceSummary> {
  const { data: id, error } = await db.rpc("ensure_my_workspace");
  if (error) throw error;
  const workspace = await getWorkspace(db, id);
  if (!workspace) throw new Error("The workspace just ensured could not be read back.");
  return workspace;
}

/** Workspaces the signed-in person belongs to, oldest first. */
export async function listMyWorkspaces(db: Db): Promise<WorkspaceSummary[]> {
  const { data, error } = await db
    .from("my_workspaces")
    .select("id, name, my_role, time_zone")
    .order("created_at")
    .order("id");
  if (error) throw error;
  return data.map(toSummary);
}

/** One workspace, or null when it doesn't exist or the person doesn't belong to it. */
export async function getWorkspace(db: Db, id: string): Promise<WorkspaceSummary | null> {
  const { data, error } = await db
    .from("my_workspaces")
    .select("id, name, my_role, time_zone")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data && toSummary(data);
}

type WorkspaceRow = {
  id: string | null;
  name: string | null;
  my_role: WorkspaceRole | null;
  time_zone: string | null;
};

function toSummary(row: WorkspaceRow): WorkspaceSummary {
  // View columns are typed nullable; the view's join makes them always present.
  return { id: row.id!, name: row.name!, myRole: row.my_role!, timeZone: row.time_zone! };
}
