import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo-mark";
import { boardPath } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { listMyBoards } from "@/server/boards";
import { ensureMyWorkspace, type WorkspaceRole } from "@/server/workspaces";
import { signOutAction } from "./actions";
import { SidebarBoards } from "./sidebar-boards";

const ROLE_LABEL: Record<WorkspaceRole, string> = { admin: "Admin", member: "Member" };

/** The dark workspace sidebar. Reading it lands a first-time person in a new workspace. */
export async function Sidebar() {
  const db = await createRequestDb();
  const { data } = await db.auth.getClaims();
  const email = data?.claims.email;
  if (!email) redirect("/sign-in");

  const workspace = await ensureMyWorkspace(db);
  const boards = await listMyBoards(db, workspace.id);

  return (
    <SidebarFrame workspaceName={workspace.name}>
      <div className="flex flex-col gap-[2px]">
        <span className="px-[10px] pb-[6px] text-[11px] font-bold tracking-[0.06em] text-sidebar-muted uppercase">
          Boards
        </span>
        <SidebarBoards
          boards={boards.map((board) => ({ name: board.name, href: boardPath(board) }))}
        />
      </div>

      <div className="mt-auto flex items-center gap-[10px] rounded-[10px] bg-white/6 p-[10px]">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#E6EFFF] text-[12px] font-extrabold text-[#1D4ED8]"
        >
          {initials(email)}
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] font-bold text-white" title={email}>
            {email}
          </span>
          <span className="text-[12px] text-sidebar-muted">{ROLE_LABEL[workspace.myRole]}</span>
        </div>
      </div>
      <form action={signOutAction}>
        <button
          type="submit"
          className="flex h-10 w-full items-center gap-[10px] rounded-lg px-[10px] text-[13px] font-semibold text-sidebar-text hover:bg-white/8"
        >
          Sign out
        </button>
      </form>
    </SidebarFrame>
  );
}

/** Shown while the person's workspace loads. */
export function SidebarPlaceholder() {
  return <SidebarFrame workspaceName={" "} />;
}

function SidebarFrame({ workspaceName, children }: { workspaceName: string; children?: ReactNode }) {
  return (
    <nav
      aria-label="Workspace"
      className="flex w-[232px] shrink-0 flex-col gap-5 bg-sidebar px-3 py-4 text-sidebar-text"
    >
      <div className="flex items-center gap-[10px] px-2 py-1">
        <LogoMark />
        <div className="flex min-w-0 flex-col">
          <span className="text-[15px] font-extrabold tracking-[-0.01em] text-white">
            CommonBoard
          </span>
          <span className="truncate text-[12px] text-sidebar-muted">{workspaceName}</span>
        </div>
      </div>
      {children}
    </nav>
  );
}

function initials(email: string): string {
  const name = email.split("@")[0].replace(/[^a-zA-Z]/g, "");
  return (name.slice(0, 2) || "?").toUpperCase();
}
