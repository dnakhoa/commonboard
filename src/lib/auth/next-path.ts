const HOME = "/";
const BASE = "http://commonboard.invalid";

/**
 * Where to send someone after they sign in, from an untrusted `next` value. Only a path inside
 * this app is kept (so a crafted link can't bounce people to another site); anything else, and
 * the sign-in pages themselves, lands at home.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw?.startsWith("/")) return HOME;

  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return HOME;
  }
  if (url.origin !== BASE) return HOME;

  // Asked of the path as it will be used, not as it came: "/.//evil.example" has turned into
  // "//evil.example" by now, which a browser takes for another site.
  const path = url.pathname;
  if (path.startsWith("//") || isSignInFlow(path)) return HOME;
  return `${path}${url.search}`;
}

/** The sign-in page and the auth routes, which a signed-in person never needs to land on. */
export function isSignInFlow(path: string): boolean {
  return path === "/sign-in" || path.startsWith("/sign-in/") || path.startsWith("/auth/");
}
