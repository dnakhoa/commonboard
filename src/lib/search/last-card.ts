// The card the person last opened or moved, so Search can offer what comes next for it, and "done"
// typed alone means that one. Kept only while the page is open.

let lastCardId: string | undefined;

export function rememberCard(cardId: string): void {
  lastCardId = cardId;
}

export function lastCard(): string | undefined {
  return lastCardId;
}
