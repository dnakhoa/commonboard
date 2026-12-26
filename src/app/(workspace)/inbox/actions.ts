"use server";

import type { Capture } from "@/lib/home/capture";
import { captureInboxCard, deleteInboxCard, triageInboxCard } from "@/server/inbox";
import { runChange, type ChangeResult } from "../run-change";

export async function captureInboxCardAction(
  capture: Capture,
): Promise<ChangeResult & { inboxId: string | null }> {
  let inboxId: string | null = null;
  const result = await runChange("add the card to Inbox", async (db) => {
    inboxId = await captureInboxCard(db, capture);
  });
  return { ...result, inboxId };
}

export async function triageInboxCardAction(
  inboxId: string,
  columnId: string,
): Promise<ChangeResult & { cardId: string | null }> {
  let cardId: string | null = null;
  const result = await runChange("move the card to its board", async (db) => {
    cardId = await triageInboxCard(db, inboxId, columnId);
  });
  return { ...result, cardId };
}

export async function deleteInboxCardAction(inboxId: string): Promise<ChangeResult> {
  return runChange("delete the inbox card", (db) => deleteInboxCard(db, inboxId));
}
