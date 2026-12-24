"use client";

import { PageFailed } from "@/components/load-failed";

// Any other page of the workspace that failed to load. The sidebar stays, to go somewhere else.
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return <PageFailed what="this page" unchanged="Nothing you’ve saved is lost." retry={retry} />;
}
