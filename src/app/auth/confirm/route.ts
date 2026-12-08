import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { createRequestDb } from "@/lib/supabase/server";
import { confirmSignIn } from "@/server/sign-in";

// The emailed sign-in link lands here, with a token hash (our template) or a one-time code
// (Supabase's default email): verify it, set the session cookie, and hand over to the signed-in
// page, which lets the tab the person asked from carry on if it's still open. A used or expired
// link goes back to the sign-in page.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const signedIn = await confirmSignIn(await createRequestDb(), params);
  if (!signedIn) redirect("/sign-in?error=link");

  const next = safeNextPath(params.get("next"));
  redirect(next === "/" ? "/auth/signed-in" : `/auth/signed-in?next=${encodeURIComponent(next)}`);
}
