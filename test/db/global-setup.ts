import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";
import { localSupabaseFromStatus, type LocalSupabase } from "./local-supabase";

declare module "vitest" {
  export interface ProvidedContext {
    supabase: LocalSupabase;
  }
}

// Finds the local Supabase stack once per run and hands its URL and keys to every test file.
// The only source is `supabase status` for this repo's stack: no environment variables and no
// .env files, so a hosted project's keys can never reach the tests. Non-local URLs throw.
export default function setup(project: TestProject) {
  project.provide("supabase", localSupabaseFromStatus(readSupabaseStatus()));
}

function readSupabaseStatus(): Record<string, string> {
  let out: string;
  try {
    out = execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error(
      "Local Supabase is not running. Start it with `supabase start` (and `supabase db reset` " +
        "to apply this branch's migrations), then run the database tests again.",
    );
  }
  return JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
}
