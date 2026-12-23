import type { PointerEvent as ReactPointerEvent } from "react";

/** How far the pointer goes before a press is a drag. */
const DRAG_PX = 4;

/**
 * Follows a press until it ends. Nothing is said until the pointer has gone far enough to be a
 * drag, so a plain click is still a click; after a drag, the click that follows it is dropped. Esc
 * takes the drag back.
 */
export function followPointer(
  press: ReactPointerEvent,
  {
    onMove,
    onDrop,
    onCancel,
  }: { onMove: (event: PointerEvent) => void; onDrop: (event: PointerEvent) => void; onCancel: () => void },
): void {
  if (press.button !== 0 || !press.isPrimary) return;
  let dragging = false;

  const move = (event: PointerEvent) => {
    if (event.pointerId !== press.pointerId) return;
    if (!dragging && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) < DRAG_PX) return;
    dragging = true;
    event.preventDefault();
    onMove(event);
  };
  const up = (event: PointerEvent) => {
    if (event.pointerId !== press.pointerId) return;
    stop();
    if (!dragging) return;
    swallowClick();
    onDrop(event);
  };
  const cancel = () => {
    stop();
    if (dragging) onCancel();
  };
  const cancelled = (event: PointerEvent) => event.pointerId === press.pointerId && cancel();
  const key = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !dragging) return;
    event.stopPropagation();
    cancel();
    // The pointer is still down: when it lets go, that isn't a click either.
    window.addEventListener("pointerup", swallowClick, { once: true });
  };
  const stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancelled);
    window.removeEventListener("keydown", key, { capture: true });
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancelled);
  window.addEventListener("keydown", key, { capture: true });
}

/**
 * Drops the click a pointer makes as it lets go after a drag, so what was dragged doesn't also
 * open. The click comes right after the pointer lifts, or not at all (a finger that moved makes
 * none), so this stops listening a moment later and the next real click gets through.
 */
export function swallowClick(): void {
  const swallow = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50);
}
