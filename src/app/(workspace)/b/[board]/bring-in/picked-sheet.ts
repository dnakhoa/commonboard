"use client";

import { useSyncExternalStore } from "react";
import type { Sheet } from "@/lib/csv/sheet-plan";

// The spreadsheet picked for a board, on its way to its cards. It is kept outside the page because it
// can be dropped or pasted on the board itself, and because a page someone has left stays mounted, out
// of sight, and would come back with the file it had before.

export type PickedSheet = { id: number; boardId: string; sheet: Sheet; fileName: string | null };

let picked: PickedSheet | null = null;
let picks = 0;
const listeners = new Set<() => void>();

function set(next: PickedSheet | null) {
  picked = next;
  for (const listener of listeners) listener();
}

export function pickSheet(boardId: string, sheet: Sheet, fileName: string | null) {
  set({ id: ++picks, boardId, sheet, fileName });
}

export function putSheetAway() {
  set(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The spreadsheet picked for this board, if one is. */
export function usePickedSheet(boardId: string): PickedSheet | null {
  const now = useSyncExternalStore(
    subscribe,
    () => picked,
    () => null,
  );
  return now?.boardId === boardId ? now : null;
}
