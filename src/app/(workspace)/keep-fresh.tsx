"use client";

import { startTransition, useEffect } from "react";
import { readAgainAction } from "./keep-fresh-action";

/** A page read more recently than this isn't read again. */
export const JUST_READ_MS = 5_000;
/** How often a page in view beside the window being used is read again. */
export const BESIDE_MS = 15_000;
/** How often a page being used is read again. Each change made on it reads it too. */
export const IN_USE_MS = 60_000;
/** With no sign of anyone for this long it stops, so a page left open doesn't ask all night. */
export const NOBODY_MS = 15 * 60_000;

/** What says someone is there: they come to the page, leave it, press or type. */
const SIGNS = ["focus", "blur", "pointerdown", "keydown"] as const;

/**
 * Keeps an open page up to date with what other people, other screens and agents change. The page
 * is read again when someone comes back to it, and now and then while it is in view: sooner when
 * it stands beside another window, such as the one an agent is working from.
 *
 * It reads through a server action because one that fails leaves the page as it was. A failed
 * `router.refresh()` loads the whole page again, and would take anything half typed with it.
 */
export function KeepFresh() {
  useEffect(() => {
    let reading = false;
    let readAt = Date.now();
    let lastSign = Date.now();

    function readAgain() {
      if (reading || document.visibilityState !== "visible") return;
      if (Date.now() - readAt < JUST_READ_MS) return;
      reading = true;
      startTransition(async () => {
        try {
          await readAgainAction();
        } catch {
          // Nobody asked for this read, so nobody is told it failed. The next one tries again.
        }
        reading = false;
        readAt = Date.now();
      });
    }

    const timer = window.setInterval(() => {
      if (Date.now() - lastSign >= NOBODY_MS) return;
      if (document.hasFocus() && Date.now() - readAt < IN_USE_MS) return;
      readAgain();
    }, BESIDE_MS);
    const onSign = () => {
      lastSign = Date.now();
    };
    for (const sign of SIGNS) window.addEventListener(sign, onSign);
    window.addEventListener("focus", readAgain);
    document.addEventListener("visibilitychange", readAgain);
    return () => {
      window.clearInterval(timer);
      for (const sign of SIGNS) window.removeEventListener(sign, onSign);
      window.removeEventListener("focus", readAgain);
      document.removeEventListener("visibilitychange", readAgain);
    };
  }, []);
  return null;
}
