// Where the command-line agent keeps its sign-in: one file, readable only by the person who owns
// it. Several agents can run at once and share it, so it is read afresh each time and replaced
// whole, never edited in place.

import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type SavedSession = {
  /** The site signed in to, e.g. "https://commonboard.example". */
  site: string;
  supabaseUrl: string;
  publishableKey: string;
  /** What Supabase's client keeps for the session, by its own keys. */
  auth: Record<string, string>;
};

/** The file's path: COMMONBOARD_SESSION when set, else the person's config folder. */
export function sessionPath(env: Record<string, string | undefined> = process.env): string {
  if (env.COMMONBOARD_SESSION) return env.COMMONBOARD_SESSION;
  return join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "commonboard", "session.json");
}

/** The saved session, or null when there is none. Throws when the file is there but unreadable. */
export function readSession(path: string): SavedSession | null {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  const saved = JSON.parse(text) as Partial<SavedSession>;
  if (!saved.site || !saved.supabaseUrl || !saved.publishableKey) {
    throw new Error(`${path} isn't a CommonBoard sign-in. Delete it and sign in again.`);
  }
  return { site: saved.site, supabaseUrl: saved.supabaseUrl, publishableKey: saved.publishableKey, auth: saved.auth ?? {} };
}

export function writeSession(path: string, session: SavedSession): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  // Written beside the file and moved over it, so another agent never reads half of it.
  const draft = `${path}.${process.pid}.tmp`;
  writeFileSync(draft, `${JSON.stringify(session, null, 2)}\n`, { mode: 0o600 });
  chmodSync(draft, 0o600);
  renameSync(draft, path);
}

export function deleteSession(path: string): void {
  rmSync(path, { force: true });
}

/** The storage Supabase's client keeps its session in, backed by the file at `path`. */
export function sessionStorageIn(path: string, base: Omit<SavedSession, "auth">) {
  const read = () => readSession(path) ?? { ...base, auth: {} };
  return {
    getItem: (key: string): string | null => read().auth[key] ?? null,
    setItem: (key: string, value: string): void => {
      const session = read();
      writeSession(path, { ...session, auth: { ...session.auth, [key]: value } });
    },
    removeItem: (key: string): void => {
      const session = readSession(path);
      if (!session || !(key in session.auth)) return;
      const auth = Object.fromEntries(Object.entries(session.auth).filter(([name]) => name !== key));
      writeSession(path, { ...session, auth });
    },
  };
}
