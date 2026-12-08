import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

export type LocalSupabase = {
  url: string;
  publishableKey: string;
  secretKey: string;
  /** The local mail catcher (Mailpit), where sign-in emails land. */
  mailUrl: string;
};

declare module "vitest" {
  export interface ProvidedContext {
    supabase: LocalSupabase;
  }
}

// Finds the local Supabase stack once per run and hands its URL and keys to every test file.
// Environment variables win (CI may set them); otherwise asks the Supabase CLI.
export default function setup(project: TestProject) {
  project.provide("supabase", readLocalSupabase());
}

function readLocalSupabase(): LocalSupabase {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_MAIL_URL } =
    process.env;
  if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && SUPABASE_SECRET_KEY && SUPABASE_MAIL_URL) {
    return {
      url: SUPABASE_URL,
      publishableKey: SUPABASE_PUBLISHABLE_KEY,
      secretKey: SUPABASE_SECRET_KEY,
      mailUrl: SUPABASE_MAIL_URL,
    };
  }

  let status: Record<string, string>;
  try {
    const out = execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    status = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  } catch {
    throw new Error(
      "Local Supabase is not running. Start it with `supabase start` (and `supabase db reset` " +
        "to apply this branch's migrations), then run the database tests again.",
    );
  }
  return {
    url: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY,
    secretKey: status.SECRET_KEY,
    mailUrl: status.MAILPIT_URL ?? status.INBUCKET_URL,
  };
}
