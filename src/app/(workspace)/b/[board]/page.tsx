import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { boardCodeFromSlug, boardPath, cardPath } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { todayIn } from "@/lib/calendar/calendar";
import { getBoard } from "@/server/boards";
import { findCard } from "@/server/cards";
import { listMyDay } from "@/server/my-day";
import { listCardsWithLetters } from "@/server/notifications";
import { listSavedViews } from "@/server/saved-views";
import { listBoardInvites, listBoardPeople } from "@/server/sharing";
import { listCardTemplates } from "@/server/templates";
import { BoardColumns } from "./board-columns";
import type { MissingCard } from "./card-not-here";
import type { BoardSharing } from "./share-board";

/** The board a link is for, read once for the page and its title. */
const readBoard = cache(async (slug: string) => {
  const code = boardCodeFromSlug(slug);
  return code ? getBoard(await createRequestDb(), code) : null;
});

export async function generateMetadata({ params }: PageProps<"/b/[board]">): Promise<Metadata> {
  const board = await readBoard((await params).board);
  return { title: `${board?.name ?? "Board not found"} · CommonBoard` };
}

// One board, found by the code at the end of its link. A board that doesn't exist and one the
// person can't open give the same not-found page. A link whose name part is out of date (the
// board was renamed) moves to the current one.
export default async function BoardPage({ params, searchParams }: PageProps<"/b/[board]">) {
  const { board: slug } = await params;
  const board = await readBoard(slug);
  if (!board) notFound();
  // An archived board waits on the Boards page, where it can be brought back.
  if (board.archivedAt) redirect("/boards");

  const path = boardPath(board);
  const query = await searchParams;
  if (path !== `/b/${slug}`) redirect(withQuery(path, query));

  // A link to a card that has moved to another board follows it there. One that is archived, or
  // gone, says so above the board.
  const db = await createRequestDb();
  const asked = typeof query.card === "string" ? query.card : null;
  let missing: MissingCard | null = null;
  if (asked && !board.cards.some((card) => card.id === asked)) {
    const found = await findCard(db, asked);
    if (found && found.board.id !== board.id) redirect(cardPath(found.board, asked));
    missing = { id: asked, archived: found?.isArchived ? found.title : null };
  }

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
      missing={missing}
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
