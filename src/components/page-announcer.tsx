"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** How long a move waits for a new title. Two boards of the same name have the same one. */
const WAIT_MS = 1500;

/**
 * Tells a screen reader which page it is on after a move inside the app. Next.js has its own
 * announcer, but that looks once, as the move begins: the new page's title is still on its way
 * then, so it reads out the heading of the page being left, which stays in the document, hidden.
 */
export function PageAnnouncer() {
  const pathname = usePathname();
  const [said, setSaid] = useState("");
  // The title last known. None before the first page, which a screen reader reads out itself.
  const known = useRef<string | null>(null);

  useEffect(() => {
    if (known.current === null) {
      known.current = document.title;
      return;
    }
    document.querySelector("next-route-announcer")?.setAttribute("aria-hidden", "true");

    const say = () => {
      stop();
      known.current = document.title;
      setSaid(document.title);
    };
    const sayIfNew = () => {
      if (document.title && document.title !== known.current) say();
    };
    const titles = new MutationObserver(sayIfNew);
    const waited = window.setTimeout(say, WAIT_MS);
    const stop = () => {
      titles.disconnect();
      window.clearTimeout(waited);
    };
    titles.observe(document.head, { childList: true, subtree: true, characterData: true });
    sayIfNew();
    return stop;
  }, [pathname]);

  return (
    <p aria-live="polite" className="sr-only">
      {said}
    </p>
  );
}
