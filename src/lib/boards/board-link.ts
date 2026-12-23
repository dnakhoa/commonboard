// A board's readable link: /b/<name>-<code>. The code finds the board; the name part is only
// for people reading the link, so a link still works after the board is renamed.

const CODE = /^[0-9a-f]{8}$/;
const MAX_NAME_PART = 48;

/** The path that opens a board. */
export function boardPath(board: { name: string; code: string }): string {
  const name = nameSlug(board.name);
  return `/b/${name ? `${name}-${board.code}` : board.code}`;
}

/** The path that opens a card: its board, with the card's panel open. */
export function cardPath(board: { name: string; code: string }, cardId: string): string {
  return `${boardPath(board)}?card=${cardId}`;
}

/** The board code in a link's last segment, or null when the segment can't hold one. */
export function boardCodeFromSlug(slug: string): string | null {
  const code = slug.slice(slug.lastIndexOf("-") + 1);
  return CODE.test(code) ? code : null;
}

function nameSlug(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug.length <= MAX_NAME_PART) return slug;

  // Cut at a word boundary where there is one.
  const cut = slug.slice(0, MAX_NAME_PART + 1).lastIndexOf("-");
  return cut > 0 ? slug.slice(0, cut) : slug.slice(0, MAX_NAME_PART);
}
