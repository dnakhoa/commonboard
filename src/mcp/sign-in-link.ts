// What a person types back after the sign-in email: its 6-digit code, or its link pasted without
// opening it. A site whose email has only a link still works this way.

/** Reads the answer: a code, a link's one-time token, or null when it is neither. */
export function readSignInAnswer(answer: string): { code: string } | { tokenHash: string } | null {
  const text = answer.trim();
  const digits = text.replace(/[\s-]/g, "");
  if (/^\d{6}$/.test(digits)) return { code: digits };
  if (!URL.canParse(text)) return null;
  const { searchParams } = new URL(text);
  const tokenHash = searchParams.get("token_hash") ?? searchParams.get("token");
  return tokenHash ? { tokenHash } : null;
}

/** The site's origin from what was typed ("commonboard.example"), or null when it isn't one. */
export function readSite(typed: string): string | null {
  const text = typed.trim();
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (!text || !URL.canParse(withScheme)) return null;
  const url = new URL(withScheme);
  // Plain http would send the sign-in in the clear; only this computer may use it.
  if (url.protocol === "http:" && !isThisComputer(url.hostname)) return null;
  return url.origin;
}

export function isThisComputer(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}
