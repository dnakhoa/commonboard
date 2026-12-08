import { notFound, redirect } from "next/navigation";
import { boardCodeFromSlug, boardPath } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { getBoard } from "@/server/boards";
import { BoardView } from "./board-view";

// One board, found by the code at the end of its link. A board that doesn't exist and one the
// person can't open give the same not-found page. A link whose name part is out of date (the
// board was renamed) moves to the current one.
export default async function BoardPage({ params, searchParams }: PageProps<"/b/[board]">) {
  const { board: slug } = await params;
  const code = boardCodeFromSlug(slug);
  if (!code) notFound();

  const board = await getBoard(await createRequestDb(), code);
  if (!board) notFound();

  const path = boardPath(board);
  if (path !== `/b/${slug}`) redirect(withQuery(path, await searchParams));

  return <BoardView board={board} />;
}

function withQuery(path: string, query: Record<string, string | string[] | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const one of [value ?? []].flat()) search.append(key, one);
  }
  const rest = search.toString();
  return rest ? `${path}?${rest}` : path;
}
