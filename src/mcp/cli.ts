// CommonBoard's agent on this computer. `login` signs a person in with the emailed code and keeps
// the session in a file; with no command it serves MCP over stdin and stdout for an agent such as
// Claude Code. Run it through scripts/agent.mjs. While serving, stdout carries the protocol and
// nothing else, so everything said to a person goes to stderr.

import { createInterface } from "node:readline/promises";
import type { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/db";
import { NOT_INVITED, confirmSignIn, sendSignInLink, signInWithCode, signOut } from "@/server/sign-in";
import { fetchAs } from "./app-name";
import { AgentContext } from "./context";
import { createAgentServer } from "./server";
import { deleteSession, readSession, type SavedSession, sessionPath, sessionStorageIn, writeSession } from "./session-file";
import { isThisComputer, readSignInAnswer, readSite } from "./sign-in-link";
import type { SiteCard } from "./site";

function say(text: string): void {
  process.stderr.write(`${text}\n`);
}

const HELP = `CommonBoard for AI agents

  login [--site <address>] [--email <you@example.com>]   Sign in with a code sent to your email
  logout                                                 Sign out and forget the session
  status                                                 Who is signed in, and where
  serve [--read-only]                                    Serve an agent (what an agent runs)

--read-only offers the agent only the tools that look, none that change anything.`;

/** A Supabase client whose session lives in the file at `path`, for the app `appName` names. */
function dbFrom(
  path: string,
  saved: Omit<SavedSession, "auth">,
  appName: () => string | undefined = () => undefined,
): Db {
  return createClient<Database>(saved.supabaseUrl, saved.publishableKey, {
    global: { fetch: fetchAs(appName) },
    auth: {
      storage: sessionStorageIn(path, saved),
      storageKey: "commonboard",
      persistSession: true,
      // Refreshed when a request needs it, so an idle agent leaves the session alone.
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function login(options: Map<string, string>): Promise<void> {
  const path = sessionPath();
  const ask = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const typedSite = options.get("site") ?? (await ask.question("Your CommonBoard's address: "));
    const site = readSite(typedSite);
    if (!site) throw new Error("That isn't a site's address. It looks like https://commonboard.example.");
    const card = await readSiteCard(site);
    const saved = { site, supabaseUrl: card.supabase_url, publishableKey: card.publishable_key };

    // A sign-in that isn't finished must not replace one that works: it is kept in memory first.
    const kept = new Map<string, string>();
    const db: Db = createClient<Database>(saved.supabaseUrl, saved.publishableKey, {
      auth: {
        storage: {
          getItem: (key) => kept.get(key) ?? null,
          setItem: (key, value) => void kept.set(key, value),
          removeItem: (key) => void kept.delete(key),
        },
        storageKey: "commonboard",
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const email = options.get("email") ?? (await ask.question("Your email: "));
    // Never makes an account: an agent joins someone who already uses the site.
    const sent = await sendSignInLink(db, email, { appOrigin: site, inviteOnly: true });
    if (!sent.ok) {
      throw new Error(
        sent.reason === NOT_INVITED
          ? `Nobody at ${site} has that email yet. Sign in there in a browser first, then run login again.`
          : sent.reason,
      );
    }
    say("We emailed you. Type the 6-digit code, or copy the email's link without opening it and paste it here.");

    const answer = readSignInAnswer(await ask.question("Code or link: "));
    if (!answer) throw new Error("That is neither a 6-digit code nor the email's link. Run login again.");
    if ("code" in answer) {
      const signedIn = await signInWithCode(db, email, answer.code);
      if (!signedIn.ok) throw new Error(signedIn.reason);
    } else if (!(await confirmSignIn(db, new URLSearchParams({ token_hash: answer.tokenHash })))) {
      throw new Error("That link has been used or has expired. Run login again for a new one.");
    }

    writeSession(path, { ...saved, auth: Object.fromEntries(kept) });
    say(`\nSigned in to ${site}. The session is kept in ${path}, readable only by you.`);
    say(`\nTo connect Claude Code:\n\n  claude mcp add --scope user commonboard -- node ${JSON.stringify(launcher())}\n`);
  } finally {
    ask.close();
  }
}

/** The launcher's path, for the command that connects an agent. */
function launcher(): string {
  return process.env.COMMONBOARD_LAUNCHER ?? process.argv[1];
}

/** Asks a site for its public settings, and checks them before trusting an email to them. */
async function readSiteCard(site: string): Promise<SiteCard> {
  let card: Partial<SiteCard>;
  try {
    const response = await fetch(new URL("/.well-known/commonboard.json", site), { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`it answered ${response.status}`);
    card = (await response.json()) as Partial<SiteCard>;
  } catch (error) {
    throw new Error(`Couldn't reach a CommonBoard at ${site}: ${error instanceof Error ? error.message : "no answer"}.`);
  }
  const { supabase_url, publishable_key } = card;
  const usable =
    typeof supabase_url === "string" &&
    typeof publishable_key === "string" &&
    URL.canParse(supabase_url) &&
    (new URL(supabase_url).protocol === "https:" || isThisComputer(new URL(supabase_url).hostname));
  if (!usable) throw new Error(`${site} isn't a CommonBoard, or is an older one without agent sign-in.`);
  return { name: "CommonBoard", supabase_url, publishable_key };
}

async function logout(): Promise<void> {
  const path = sessionPath();
  const saved = readSession(path);
  if (!saved) return say("Nobody is signed in.");
  try {
    await signOut(dbFrom(path, saved));
  } catch (error) {
    say(`The site couldn't be told (${error instanceof Error ? error.message : "no answer"}), but this computer has forgotten the session.`);
  }
  deleteSession(path);
  say("Signed out.");
}

async function status(): Promise<void> {
  const path = sessionPath();
  const saved = readSession(path);
  if (!saved) return say("Nobody is signed in. Run login.");
  const { data, error } = await dbFrom(path, saved).auth.getUser();
  if (error || !data.user) return say(`The sign-in to ${saved.site} has ended. Run login again.`);
  say(`Signed in to ${saved.site} as ${data.user.email}.`);
}

function serve(readOnly: boolean): void {
  const path = sessionPath();
  const saved = readSession(path);
  if (!saved) {
    say("Nobody is signed in to CommonBoard on this computer. Run login first.");
    process.exitCode = 1;
    return;
  }
  // The agent says what it is called as it connects, which is after this client is made.
  let server: McpServer | undefined;
  const db = dbFrom(path, saved, () => {
    const app = server?.server.getClientVersion();
    return app?.title ?? app?.name;
  });
  const signedIn = async () => {
    const { data, error } = await db.auth.getSession();
    // No answer from the site is not the same as being signed out.
    if (error?.name === "AuthRetryableFetchError") throw error;
    return data.session !== null;
  };
  const context = new AgentContext(db, saved.site, { signedIn });
  serveStdio(() => (server = createAgentServer(context, { readOnly })), {
    onerror: (error) => say(`commonboard: ${error.message}`),
  });
}

/** Reads "--site https://… --read-only" into names and values; a flag alone is "". */
function readOptions(args: string[]): Map<string, string> {
  const options = new Map<string, string>();
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("--")) throw new Error(`Unknown: ${args[i]}\n\n${HELP}`);
    const equals = args[i].indexOf("=");
    const name = equals === -1 ? args[i].slice(2) : args[i].slice(2, equals);
    const next = args[i + 1];
    if (equals !== -1) options.set(name, args[i].slice(equals + 1));
    else if (next !== undefined && !next.startsWith("--")) {
      options.set(name, next);
      i++;
    } else options.set(name, "");
  }
  return options;
}

export async function main(args: string[]): Promise<void> {
  const [first, ...rest] = args;
  const command = first && !first.startsWith("--") ? first : "serve";
  const options = readOptions(command === first ? rest : args);
  if (options.has("help")) return say(HELP);
  switch (command) {
    case "login":
      return login(options);
    case "logout":
      return logout();
    case "status":
      return status();
    case "serve":
      return serve(options.has("read-only"));
    default:
      say(HELP);
      if (command !== "help") process.exitCode = 1;
  }
}
