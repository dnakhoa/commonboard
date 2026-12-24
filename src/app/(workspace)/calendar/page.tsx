import type { Metadata } from "next";
import { Suspense } from "react";
import { readCalendarQuery, todayIn } from "@/lib/calendar/calendar";
import { createRequestDb } from "@/lib/supabase/server";
import { listMyBoards } from "@/server/boards";
import { listAddTargets, listMyWork } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";
import { PageLoading } from "../page-loading";
import { CalendarView } from "./calendar-view";

export const metadata: Metadata = { title: "Calendar · CommonBoard" };

// The calendar: every card with a due day, on its day, from every board or one. Which week or
// month and which board come from the link (`?view=month&date=2026-12-01&board=PHD`), so each view
// can be bookmarked and shared. Today is read where the workspace is.
export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}

async function Calendar({ searchParams }: Pick<PageProps<"/calendar">, "searchParams">) {
  const db = await createRequestDb();
  const workspace = await ensureMyWorkspace(db);
  const [boards, work, targets, query] = await Promise.all([
    listMyBoards(db),
    listMyWork(db, workspace.id),
    listAddTargets(db),
    searchParams,
  ]);
  const today = todayIn(new Date(), workspace.timeZone);
  const asked = readCalendarQuery(query, today);
  // A link to a board that's gone, or one the person can't open, shows every board.
  const board = boards.find((each) => each.code === asked.board) ?? null;

  return (
    <CalendarView
      query={{ ...asked, board: board?.code ?? null }}
      today={today}
      timeZone={workspace.timeZone}
      boards={boards}
      cards={board ? work.filter((card) => card.board.id === board.id) : work}
      targets={board ? targets.filter((target) => target.board.id === board.id) : targets}
    />
  );
}
