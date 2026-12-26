import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Db } from "@/lib/supabase/db";
import { createRequestDb } from "@/lib/supabase/server";
import { listMyBoards } from "@/server/boards";
import { lookUpDoi } from "@/server/doi";
import { ensureMyWorkspace } from "@/server/workspaces";
import { ShareForm, type ShareBoard } from "./share-form";
import { ShareSkeleton } from "./share-skeleton";
import { AddButtonPlaceholder, ShareSheet } from "./sheet";
import { readShared, type Shared, shorten } from "./shared";

export const metadata: Metadata = { title: "Add to CommonBoard" };

// Where the phone's share sheet lands once CommonBoard is installed: what another app shared
// (`?title=…&text=…&url=…`) becomes a card on a board the person picks. A shared DOI is looked up
// first, so the card starts with a citation for its title.
export default function SharePage({ searchParams }: PageProps<"/share">) {
  return (
    <Suspense fallback={<ShareSkeleton />}>
      <Share searchParams={searchParams} />
    </Suspense>
  );
}

async function Share({ searchParams }: Pick<PageProps<"/share">, "searchParams">) {
  const shared = readShared(await searchParams);
  return (
    <Suspense fallback={<ShareSkeleton lookingUp={shared.doi !== null} />}>
      <ShareWithBoards shared={shared} />
    </Suspense>
  );
}

async function ShareWithBoards({ shared }: { shared: Shared }) {
  const db = await createRequestDb();
  await ensureMyWorkspace(db);
  const [boards, found] = await Promise.all([
    listBoardsToAddTo(db),
    shared.doi ? lookUpDoi(shared.doi) : null,
  ]);

  if (boards.length === 0) {
    return (
      <ShareSheet add={<AddButtonPlaceholder />}>
        <p className="text-[15px] leading-[22px] text-ink-soft">
          You don&apos;t have a board to add this to yet. Make one, then share it again.
        </p>
        <Link
          href="/boards/new"
          className="flex h-11 items-center justify-center rounded-[10px] bg-accent px-4 text-[15px] font-medium text-on-accent hover:bg-accent-hover"
        >
          Make a board
        </Link>
      </ShareSheet>
    );
  }

  return (
    <ShareForm
      boards={boards}
      title={found ? shorten(found.title) : shared.title}
      link={shared.link}
      linkTitle={found ? found.title : shared.linkTitle}
      doi={shared.doi ? { found: found !== null } : null}
    />
  );
}

/**
 * The boards the person can add a card to, oldest first, each with its columns left to right and
 * the column a new card goes to by default: its leftmost to-do column, else its leftmost.
 */
async function listBoardsToAddTo(db: Db): Promise<ShareBoard[]> {
  const [boards, columns] = await Promise.all([
    listMyBoards(db),
    db
      .from("board_columns")
      .select("id, name, type, position, board_id"),
  ]);
  if (columns.error) throw columns.error;

  const byBoard = Map.groupBy(
    columns.data.toSorted((a, b) => compare(a.position, b.position)),
    (column) => column.board_id,
  );
  const inbox: ShareBoard = {
    id: "inbox",
    name: "Inbox",
    icon: null,
    columns: [{ id: "inbox", name: "Inbox" }],
    startColumnId: "inbox",
  };
  return [
    inbox,
    ...boards.flatMap((board) => {
      const its = byBoard.get(board.id) ?? [];
      if (its.length === 0) return [];
      const start = its.find((column) => column.type === "todo") ?? its[0];
      return [
        {
          id: board.id,
          name: board.name,
          icon: board.icon,
          columns: its.map(({ id, name }) => ({ id, name })),
          startColumnId: start.id,
        },
      ];
    }),
  ];
}

/** Byte-wise, the order the database's order keys are written to sort in. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
