/**
 * The app's Supabase project. Only the publishable key: the app never holds a service key, so
 * every request runs as the signed-in person and row-level security decides.
 */
export function supabaseEnv(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set. " +
        "Copy .env.example to .env.local (values from `supabase status`).",
    );
  }
  return { url, publishableKey };
}
