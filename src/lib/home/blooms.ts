// The garden's bloom bed: one bloom for each My Day card finished this week, so the garden keeps
// growing across the week rather than starting over each morning.

/** The bed's spots on Home's garden stage. */
export const BLOOM_SPOTS = 12;

/**
 * How many blooms stand in the bed, given this week's finishes (null while a card is still open),
 * up to the bed's spots.
 */
export function weekBlooms(finishedAts: readonly (string | null)[], max = BLOOM_SPOTS): number {
  return Math.min(max, finishedAts.filter((at) => at !== null).length);
}
