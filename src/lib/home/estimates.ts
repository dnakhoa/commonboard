/** Formats a planning estimate without turning it into a person metric. */
export function formatEstimate(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** Sums only the estimates that were actually provided. */
export function sumEstimates(cards: { estimateMinutes?: number | null }[]): number {
  return cards.reduce((total, card) => total + (card.estimateMinutes ?? 0), 0);
}
