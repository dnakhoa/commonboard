"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const subscribe = (listener: () => void) => {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};

/**
 * Whether an element can be seen: it is on the screen, and the tab is the one showing. What moves
 * for the look of it rests while this is false, so it never costs battery for nobody. It is true
 * until the browser says otherwise, so the page paints as it will be.
 */
export function useShowing(element: React.RefObject<Element | null>): boolean {
  const [onScreen, setOnScreen] = useState(true);
  const tabShowing = useSyncExternalStore(
    subscribe,
    () => document.visibilityState === "visible",
    () => true,
  );

  useEffect(() => {
    if (!element.current) return;
    const watcher = new IntersectionObserver((entries) => {
      const latest = entries.at(-1);
      if (latest) setOnScreen(latest.isIntersecting);
    });
    watcher.observe(element.current);
    return () => watcher.disconnect();
  }, [element]);

  return onScreen && tabShowing;
}
