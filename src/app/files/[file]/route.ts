import { NextResponse, type NextRequest } from "next/server";
import { createRequestDb } from "@/lib/supabase/server";
import { cardFileUrl } from "@/server/card-files";

// Opens a file on a card. The card shows this address rather than the stored file's, so a link
// copied from a card works only for people who can open that card, and only while they can:
// each visit is sent on to an address for the bytes that lasts a minute. The proxy sends anyone
// signed out to sign in first.
export async function GET(_request: NextRequest, ctx: RouteContext<"/files/[file]">) {
  const { file } = await ctx.params;
  const url = await cardFileUrl(await createRequestDb(), file);
  if (!url) {
    return new NextResponse("That file doesn't exist, or you can't open it.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  const response = NextResponse.redirect(url, 302);
  response.headers.set("cache-control", "no-store");
  return response;
}
