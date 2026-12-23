import { notFound, redirect } from "next/navigation";
import { boardCodeFromSlug, boardPath } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { todayIn } from "@/lib/calendar/calendar";
import { getBoard } from "@/server/boards";
import { listMyDay } from "@/server/my-day";
import { listCardsWithLetters } from "@/server/notifications";
import { listSavedViews } from "@/server/saved-views";
import { listBoardInvites, listBoardPeople } from "@/server/sharing";
import { listCardTemplates } from "@/server/templates";
import { BoardColumns } from "./board-columns";
import type { BoardSharing } from "./share-board";

// One board, found by the code at the end of its link. A board that doesn't exist and one the
// person can't open give the same not-found page. A link whose name part is out of date (the
// board was renamed) moves to the current one.
export default async function BoardPage({ params, searchParams }: PageProps<"/b/[board]">) {
  const { board: slug } = await params;
  const code = boardCodeFromSlug(slug);
  if (!code) notFound();

  const db = await createRequestDb();
  const board = await getBoard(db, code);
  if (!board) notFound();
  // An archived board waits on the Boards page, where it can be brought back.
  if (board.archivedAt) redirect("/boards");

  const path = boardPath(board);
  if (path !== `/b/${slug}`) redirect(withQuery(path, await searchParams));

  const today = todayIn(new Date(), board.timeZone);
  const [myDay, { people, welcomes }, invites, letters, views, templates] = await Promise.all([
    listMyDay(db, today),
    listBoardPeople(db, board.id),
    listBoardInvites(db, board.id),
    listCardsWithLetters(db, board.id),
    listSavedViews(db, board.id),
    listCardTemplates(db, board.id),
  ]);
  const me = people.find((person) => person.isMe);
  // A workspace admin who isn't on the board's list owns it all the same.
  const sharing: BoardSharing = {
    boardId: board.id,
    people,
    invites,
    myRole: me?.role ?? "owner",
    addedBy: welcomes[0]?.addedBy ?? null,
  };
  return (
    <BoardColumns
      board={board}
      today={today}
      myDay={myDay}
      sharing={sharing}
      letters={letters}
      views={views}
      templates={templates}
    />
  );
}

function withQuery(path: string, query: Record<string, string | string[] | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const one of [value ?? []].flat()) search.append(key, one);
  }
  const rest = search.toString();
  return rest ? `${path}?${rest}` : path;
}
