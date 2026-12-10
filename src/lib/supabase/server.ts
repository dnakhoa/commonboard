import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import type { Db } from "./db";
import { supabaseEnv } from "./env";

/**
 * A Supabase client acting as the person whose session cookie came with this request. For
 * Server Components, Server Functions and Route Handlers; create one per request.
 */
export async function createRequestDb(): Promise<Db> {
  const cookieStore = await cookies();
  // The client reads the clock (session expiry); tell Next this is request-time work so it is
  // never captured in a prerender.
  await io();
  const { url, publishableKey } = supabaseEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components can't set cookies. The proxy refreshes the session on every
          // request, so a refresh missed here is written there.
        }
      },
    },
  });
}

/**
 * A Supabase client acting as nobody, with no cookies: for asking Supabase to email someone else
 * (an invite) without touching the session of the person who asked.
 */
export function createSignedOutDb(): Db {
  const { url, publishableKey } = supabaseEnv();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
