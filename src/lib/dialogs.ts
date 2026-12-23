/**
 * Whether a dialog or panel is open on the page in view. The page someone just left stays in the
 * document, hidden by an inline display: none, along with any panel it had open.
 */
export function isDialogOpen(): boolean {
  return [...document.querySelectorAll('[role="dialog"]')].some((dialog) => !dialog.closest('[style*="display: none"]'));
}
