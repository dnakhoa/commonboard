import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { createRequestDb } from "@/lib/supabase/server";
import { confirmSignIn } from "@/server/sign-in";

// The emailed sign-in link lands here, with a token hash (our template) or a one-time code
// (Supabase's default email): verify it, set the session cookie, and go on to where the person
// was heading. A used or expired link goes back to the sign-in page.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const signedIn = await confirmSignIn(await createRequestDb(), params);

  redirect(signedIn ? safeNextPath(params.get("next")) : "/sign-in?error=link");
}
