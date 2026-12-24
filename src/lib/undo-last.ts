/** How long a toast stays when it offers Undo, or says why a change was refused: time to read it and reach it. */
export const TOAST_MS = 10_000;

/**
 * Presses Undo on the newest toast that offers one, as ⌘Z does. Says whether there was any: once a
 * toast has gone, so has its Undo.
 */
export function undoLast(): boolean {
  // The newest toast comes first, and one on its way out stays in the document a moment longer.
  const buttons = document.querySelectorAll<HTMLElement>('[data-sonner-toast]:not([data-removed="true"]) [data-action]');
  const undo = Array.from(buttons).find((button) => button.textContent === "Undo");
  undo?.click();
  return undo !== undefined;
}
