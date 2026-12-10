// A board's label filter lives in its link (?label=charging,must-cite), so a filtered board can
// be shared and comes back on reload. Each label is named there by its slug.

type Named = { id: string; name: string };

/** "Must cite!" → "must-cite": lower case, runs of anything but letters and digits as one dash. */
export function labelSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

/** The board's labels the link's `label` value picks, in the board's order. Unknown slugs drop out. */
export function chosenLabels<T extends Named>(param: string | null, labels: readonly T[]): T[] {
  if (!param) return [];
  const slugs = new Set(param.split(",").map((slug) => slug.trim()).filter(Boolean));
  return labels.filter((label) => slugs.has(labelSlug(label.name)));
}

/** The link's `label` value for `chosen`, or null for no filter. */
export function labelParam(chosen: readonly Named[]): string | null {
  return chosen.length ? chosen.map((label) => labelSlug(label.name)).join(",") : null;
}

/** Whether a card wearing `labelIds` shows under the filter: any chosen label will do; no filter shows all. */
export function showsUnder(labelIds: readonly string[], chosen: readonly Named[]): boolean {
  return chosen.length === 0 || chosen.some((label) => labelIds.includes(label.id));
}
