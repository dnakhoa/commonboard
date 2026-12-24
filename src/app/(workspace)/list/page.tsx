import type { Metadata } from "next";
import { Suspense } from "react";
import { todayIn } from "@/lib/calendar/calendar";
import { cardsToList, groupList, readListQuery } from "@/lib/list/list";
import { createRequestDb } from "@/lib/supabase/server";
import { listMyBoards } from "@/server/boards";
import { listMyWork } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";
import { PageLoading } from "../page-loading";
import { ListControls } from "./list-controls";
import { ListEmpty, ListGroups } from "./list-groups";

export const metadata: Metadata = { title: "List · CommonBoard" };

// The list: every card on the person's boards as rows, grouped by board, by column type or by
// when it's due. The grouping, the board and whether finished cards show come from the link
// (`?group=due&board=1a2b3c4d&finished=1`), so each list can be bookmarked and shared. Today is
// read where the workspace is.
export default function ListPage({ searchParams }: PageProps<"/list">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <List searchParams={searchParams} />
    </Suspense>
  );
}

async function List({ searchParams }: Pick<PageProps<"/list">, "searchParams">) {
  const db = await createRequestDb();
  const workspace = await ensureMyWorkspace(db);
  const [boards, work, asked] = await Promise.all([
    listMyBoards(db),
    listMyWork(db, workspace.id),
    searchParams.then(readListQuery),
  ]);
  const today = todayIn(new Date(), workspace.timeZone);
  // A link to a board that's gone, or one the person can't open, shows every board.
  const board = boards.find((each) => each.code === asked.board) ?? null;
  const query = { ...asked, board: board?.code ?? null };
  const { shown, hidden } = cardsToList(work, query);

  return (
    <div className="flex w-full max-w-[1080px] flex-col gap-5 px-4 pt-5 pb-10 md:px-12 md:pt-10 print:p-0">
      <header className="flex flex-col gap-[2px]">
        <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] lg:text-[28px] lg:leading-[34px]">List</h1>
        <p className="text-[14px] font-normal text-ink-muted">Every card on your boards, in one place</p>
      </header>
      <div className="print:hidden">
        <ListControls query={query} boards={boards} />
      </div>
      {shown.length === 0 ? (
        <ListEmpty query={query} boardName={board?.name ?? null} hidden={hidden} />
      ) : (
        <ListGroups groups={groupList(shown, query.group, today)} today={today} />
      )}
    </div>
  );
}
