// An app that asks to work as someone, as the consent page shows it. Its name and the address it
// goes back to come from the app itself and nobody has checked them, so both are read with care.

/** The longest name shown. A longer one could push what matters off the card. */
const LONGEST_NAME = 40;

/**
 * The app's name for a sentence: one line, no invisible characters that could hide or reorder
 * words, and not too long. An app that gave none is "An app".
 */
export function appName(given: string | null | undefined): string {
  const name = (given ?? "")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/\p{Cf}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!name) return "An app";
  const letters = [...name];
  return letters.length > LONGEST_NAME ? `${letters.slice(0, LONGEST_NAME - 1).join("").trimEnd()}…` : name;
}

/** Schemes that run or show something in the page instead of leaving it. */
const NEVER = new Set(["javascript:", "data:", "vbscript:", "blob:", "file:", "about:", "view-source:"]);

/**
 * Where an app is, in words, from the address it goes back to: "claude.ai", or "the app on this
 * computer" for an address here or an app's own scheme. Null for an address nobody should be sent
 * to: one that runs in the page, or a site without encryption.
 */
export function returnPlace(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.protocol === "https:") return isHere(url.hostname) ? HERE : url.host;
  if (url.protocol === "http:") return isHere(url.hostname) ? HERE : null;
  return NEVER.has(url.protocol) ? null : HERE;
}

const HERE = "the app on this computer";

function isHere(host: string): boolean {
  return host === "localhost" || host === "[::1]" || /^127\.\d+\.\d+\.\d+$/.test(host);
}
