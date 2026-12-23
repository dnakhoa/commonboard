"use server";

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import { disconnectAgent } from "@/server/agents";

/** Ends what the person allowed an agent. */
export async function disconnectAgentAction(clientId: string): Promise<{ reason: string | null }> {
  try {
    await disconnectAgent(await createRequestDb(), String(clientId));
  } catch (error) {
    console.error("Disconnecting an agent failed", error);
    return { reason: "Couldn't disconnect it. Try again." };
  }
  refresh();
  return { reason: null };
}
