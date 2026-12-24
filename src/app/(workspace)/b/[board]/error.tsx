"use client";

import { PageFailed } from "@/components/load-failed";

// A board that failed to load. It never shows the empty board.
export default function BoardError({ retry }: { error: unknown; retry: () => void }) {
  return <PageFailed what="this board" unchanged="Your board hasn’t changed." retry={retry} />;
}
