"use client";

import { GatePage } from "@/components/gate-page";
import { LoadFailed } from "@/components/load-failed";

// The whole workspace failed to load, sidebar and all, or a page outside it did.
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <GatePage>
      <LoadFailed what="CommonBoard" unchanged="Nothing you’ve saved is lost." retry={retry} />
    </GatePage>
  );
}
