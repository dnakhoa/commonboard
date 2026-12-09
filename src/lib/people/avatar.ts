// A person's round face on a shared board: one capital letter on a colour picked from their id,
// so the same person wears the same colour everywhere. White text reads on each (WCAG AA).

const COLOURS = ["#3c5163", "#a24f47", "#3b745a", "#6b549b", "#8f5b1f", "#33698f"];

export function avatarColour(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLOURS[hash % COLOURS.length];
}

/** The first letter of a name or email, as a capital; "?" when there is none. */
export function initialOf(label: string): string {
  return label.match(/\p{L}/u)?.[0]?.toUpperCase() ?? "?";
}
