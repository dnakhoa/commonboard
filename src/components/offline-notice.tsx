"use client";

import { useOffline } from "next/offline";
import { useEffect } from "react";
import { toast } from "sonner";

/** A dropped connection shorter than this isn't worth mentioning. */
const SETTLE_MS = 1500;

/**
 * Says so while the connection is down. What someone changes meanwhile waits, and is saved when it
 * is back (`experimental.useOffline` in next.config.ts).
 */
export function OfflineNotice() {
  const offline = useOffline();
  useEffect(() => {
    if (!offline) return;
    let id: string | number | undefined;
    const timer = window.setTimeout(() => {
      id = toast("You're offline. Changes save once you're back.", { duration: Infinity });
    }, SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
      if (id !== undefined) toast.dismiss(id);
    };
  }, [offline]);
  return null;
}
