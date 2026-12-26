import type { Metadata } from "next";
import Link from "next/link";
import { todayIn } from "@/lib/calendar/calendar";
import { createRequestDb } from "@/lib/supabase/server";
import { listArchivedBoards, listMyBoards } from "@/server/boards";
import { countInboxCards } from "@/server/inbox";
import { listMyWork } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";
import { ArchivedBoards } from "./archived-boards";
import { BoardCloths } from "./board-cloths";

export const metadata: Metadata = { title: "Boards · CommonBoard" };

// Every board in the person's workspace, each with how its cards stand, and under them the
// archived ones, to bring back.
export default async function BoardsPage() {
  const db = await createRequestDb();
  const workspace = await ensureMyWorkspace(db);
  const [boards, work, archived, inboxCount] = await Promise.all([
    listMyBoards(db),
    listMyWork(db, workspace.id),
    listArchivedBoards(db),
    countInboxCards(db),
  ]);

  const today = todayIn(new Date(), workspace.timeZone);

  return (
    <div className="flex w-full max-w-[1080px] flex-col gap-5 px-4 pt-5 pb-10 md:px-12 md:pt-10">
      <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[28px] md:leading-[34px]">Boards</h1>
      <Link
        href="/inbox"
        className="flex h-11 items-center gap-2 self-start rounded-[10px] border border-line bg-surface px-3 text-[14px] font-semibold text-ink hover:bg-soft"
      >
        Inbox
        {inboxCount > 0 && <span className="rounded-full bg-accent-soft px-2 text-[12px] text-accent-ink">{inboxCount}</span>}
      </Link>
      <BoardCloths boards={boards} work={work} today={today} />
      <ArchivedBoards boards={archived} timeZone={workspace.timeZone} today={today} />
    </div>
  );
}
