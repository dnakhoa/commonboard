"use server";

// The views someone saves of a board: a name for what its link shows.

import { removeView, saveView, updateView } from "@/server/saved-views";
import { runChange } from "../../run-change";

export async function saveViewAction(boardId: string, view: { name: string; query: string; isShared?: boolean }) {
  return runChange("keep the view", (db) => saveView(db, boardId, view));
}

export async function updateViewAction(viewId: string, view: { name: string; query: string; isShared: boolean }) {
  return runChange("save the view", (db) => updateView(db, viewId, view));
}

export async function removeViewAction(viewId: string) {
  return runChange("remove the view", (db) => removeView(db, viewId));
}
