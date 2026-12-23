import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { boardCodeFromSlug, boardPath } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { getSheetTarget } from "@/server/csv";
import { BringIn } from "./bring-in";

export const metadata: Metadata = { title: "Bring cards in · CommonBoard" };

// A spreadsheet's rows as cards on a board there already is, for anyone who can add cards to it.
export default async function BringInPage({ params }: PageProps<"/b/[board]/bring-in">) {
  const code = boardCodeFromSlug((await params).board);
  if (!code) notFound();
  const board = await getSheetTarget(await createRequestDb(), code);
  if (!board) notFound();
  if (board.isArchived) redirect("/boards");
  if (!board.canEdit) redirect(boardPath(board));
  return <BringIn board={{ ...board, path: boardPath(board) }} />;
}
