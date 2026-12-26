import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSignInFlow, safeNextPath } from "@/lib/auth/next-path";
import type { Database } from "@/lib/supabase/database.types";
import { supabaseEnv } from "@/lib/supabase/env";

// Runs before every page request: refreshes the Supabase session cookie (Server Components
// can't write cookies), shows anyone signed out the landing page at the home address and sends
// them to the sign-in page from anywhere else. This is an optimistic check only; the database's
// row-level security is what actually guards data.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = supabaseEnv();

  const db = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Validates the session (and refreshes it when due) before anything else runs.
  const { data } = await db.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  // Signed out, the home address shows the landing page (a static page at /welcome), and the
  // landing page itself is open to everyone.
  if (!signedIn && pathname === "/") {
    const welcome = request.nextUrl.clone();
    welcome.pathname = "/welcome";
    return rewriteKeepingCookies(welcome, response);
  }

  if (!signedIn && !isSignInFlow(pathname) && pathname !== "/welcome") {
    const signIn = request.nextUrl.clone();
    signIn.pathname = "/sign-in";
    signIn.search = `?next=${encodeURIComponent(pathname + search)}`;
    return redirectKeepingCookies(signIn, response);
  }

  if (signedIn && pathname === "/sign-in") {
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    return redirectKeepingCookies(new URL(next, request.url), response);
  }

  return response;
}

function rewriteKeepingCookies(to: URL, from: NextResponse) {
  const rewrite = NextResponse.rewrite(to);
  for (const cookie of from.cookies.getAll()) rewrite.cookies.set(cookie);
  return rewrite;
}

function redirectKeepingCookies(to: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(to);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export const config = {
  // Agents bring a token of their own, not a session cookie: their server and the documents that
  // describe it answer for themselves (src/app/api/mcp, src/app/.well-known).
  matcher: ["/((?!_next/static|_next/image|api/mcp|\\.well-known/|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|apple-icon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
