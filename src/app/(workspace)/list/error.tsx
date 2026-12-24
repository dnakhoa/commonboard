"use client";

import { PageFailed } from "@/components/load-failed";

// A list that failed to load. It never shows an empty list.
export default function ListError({ retry }: { error: unknown; retry: () => void }) {
  return <PageFailed what="your cards" unchanged="Your cards haven’t changed." retry={retry} />;
}
