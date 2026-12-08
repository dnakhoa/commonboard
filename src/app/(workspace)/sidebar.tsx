import { redirect } from "next/navigation";
import { boardPath } from "@/lib/boards/board-link";
import { cardState } from "@/lib/boards/column-types";
import { personFromClaims } from "@/lib/people/person";
import { createRequestDb } from "@/lib/supabase/server";
import { listMyBoards } from "@/server/boards";
import { listMyWork } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";
import { WorkspaceNav } from "./workspace-nav";

/** The workspace's navigation. Reading it lands a first-time person in a new workspace. */
export async function Sidebar() {
  const db = await createRequestDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims.email) redirect("/sign-in");
  const person = personFromClaims(data.claims);

  const workspace = await ensureMyWorkspace(db);
  const [boards, work] = await Promise.all([listMyBoards(db, workspace.id), listMyWork(db, workspace.id)]);

  return (
    <WorkspaceNav
      person={person}
      boards={boards.map((board) => ({
        name: board.name,
        href: boardPath(board),
        icon: board.icon,
        open: work.filter((card) => card.board.id === board.id && cardState(card.column.type) === "open").length,
      }))}
    />
  );
}

/** Shown while the person's workspace loads: the sidebar's frame, empty. */
export function SidebarPlaceholder() {
  return (
    <>
      <div className="hidden h-screen w-[248px] shrink-0 border-r border-sidebar-line bg-sidebar md:block" />
      <div className="h-14 border-b border-sidebar-line bg-sidebar md:hidden" />
    </>
  );
}
