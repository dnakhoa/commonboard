export type LocalSupabase = {
  url: string;
  publishableKey: string;
  secretKey: string;
  /** The local mail catcher (Mailpit), where sign-in emails land. */
  mailUrl: string;
  /** The database itself, for seeding what no API role may write (backdating card history). */
  dbUrl: string;
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * The database tests' Supabase, from the output of `supabase status -o json`. Throws unless
 * every URL points at this machine: the tests seed with the secret key and must never reach a
 * hosted project.
 */
export function localSupabaseFromStatus(status: Record<string, string | undefined>): LocalSupabase {
  const url = requireLocal("API_URL", status.API_URL);
  const mailUrl = requireLocal("MAILPIT_URL", status.MAILPIT_URL ?? status.INBUCKET_URL);
  const dbUrl = requireLocal("DB_URL", status.DB_URL);
  const { PUBLISHABLE_KEY: publishableKey, SECRET_KEY: secretKey } = status;
  if (!publishableKey || !secretKey) {
    throw new Error("`supabase status` gave no keys for the local stack.");
  }
  return { url, publishableKey, secretKey, mailUrl, dbUrl };
}

function requireLocal(name: string, value: string | undefined): string {
  let host: string | undefined;
  try {
    host = new URL(value ?? "").hostname;
  } catch {
    host = undefined;
  }
  if (!host || !LOCAL_HOSTS.has(host)) {
    throw new Error(
      `Refusing to run the database tests: ${name} (${value || "missing"}) is not a local ` +
        "Supabase. They run only against `supabase start` on localhost or 127.0.0.1.",
    );
  }
  return value!;
}
