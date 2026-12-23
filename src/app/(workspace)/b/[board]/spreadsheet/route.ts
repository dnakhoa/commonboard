import { NextResponse, type NextRequest } from "next/server";
import { boardCodeFromSlug } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { exportBoardCsv } from "@/server/csv";

// A board as a file that spreadsheets open, for anyone who can open the board. The proxy sends anyone
// signed out to sign in first.
export async function GET(_request: NextRequest, ctx: RouteContext<"/b/[board]/spreadsheet">) {
  const code = boardCodeFromSlug((await ctx.params).board);
  const db = await createRequestDb();
  const { data: board, error } = code
    ? await db.from("boards").select("id, name").eq("code", code).maybeSingle()
    : { data: null, error: null };
  if (error) throw error;
  const file = board && (await exportBoardCsv(db, board.id));
  if (!file) {
    return new NextResponse("That board doesn't exist, or you can't open it.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return new NextResponse(file, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": attachment(`${board.name}.csv`),
      "cache-control": "no-store",
    },
  });
}

/** Names a download: in plain letters for old browsers, and as it is written for the rest. */
function attachment(name: string): string {
  const plain = name.replace(/[^\x20-\x7e]|["\\/:*?<>|]/g, "-");
  const exact = encodeURIComponent(name.replace(/[\\/:*?"<>|]/g, "-")).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return `attachment; filename="${plain}"; filename*=UTF-8''${exact}`;
}
