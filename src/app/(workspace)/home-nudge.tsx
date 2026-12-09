"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { FluentEmoji } from "@/components/fluent-emoji";
import { useWorkspaceTimeZone } from "@/components/sky-shell";
import { todayIn } from "@/lib/calendar/calendar";
import { type NudgeAt, nudgeShows, nudgeTitle } from "@/lib/home/nudge";

/** Where "Not tonight" is remembered: the day it was said, in this browser. */
const NOT_TONIGHT_KEY = "commonboard:nudge-not-tonight";

// The nudge follows the clock: checked twice a minute, when the page comes back into view, and
// when "Not tonight" is said here or in another tab.
function subscribe(listener: () => void) {
  const timer = window.setInterval(listener, 30_000);
  const onVisible = () => {
    if (document.visibilityState === "visible") listener();
  };
  window.addEventListener("focus", listener);
  window.addEventListener("storage", listener);
  window.addEventListener(NOT_TONIGHT_KEY, listener);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", listener);
    window.removeEventListener("storage", listener);
    window.removeEventListener(NOT_TONIGHT_KEY, listener);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * The nudge to close the day, on Home's sky: from the person's nudge time, one quiet line with
 * Close the day and Not tonight. Not tonight hides it until tomorrow, in this browser. While it
 * doesn't show, `children` (the plain Close the day button, from five) stands in its place.
 * Home's head isn't drawn once the day is closed, so the day here is always still open.
 */
export function HomeNudge({ nudgeAt, children }: { nudgeAt: NudgeAt; children?: React.ReactNode }) {
  const timeZone = useWorkspaceTimeZone();
  // The line's first words ("It's 9:30 pm") while the nudge shows, or "" while it doesn't.
  const title = useSyncExternalStore(
    subscribe,
    () => {
      const now = new Date();
      const notTonight = window.localStorage.getItem(NOT_TONIGHT_KEY) === todayIn(now, timeZone);
      return nudgeShows(now, timeZone, nudgeAt, false, notTonight) ? nudgeTitle(now, timeZone) : "";
    },
    () => "",
  );
  if (!title) return children;

  function notTonight() {
    window.localStorage.setItem(NOT_TONIGHT_KEY, todayIn(new Date(), timeZone));
    window.dispatchEvent(new Event(NOT_TONIGHT_KEY));
  }

  return (
    <div className="flex items-center gap-[14px] rounded-[20px] border border-nudge-line bg-nudge py-[10px] pr-[10px] pl-4 text-on-sky backdrop-blur-[10px] max-md:-mx-[6px] max-md:basis-full md:ml-auto">
      <FluentEmoji name="teacup_without_handle" size={34} className="max-md:size-[30px]" />
      <div className="min-w-0 max-md:flex-1">
        <p className="m-0 text-[15px] leading-5 font-bold">{title}</p>
        <p className="m-0 text-[13px] leading-[18px] text-nudge-note">
          <span className="max-md:hidden">Your time to close the day.</span>
          <span className="md:hidden">Time to close the day.</span>
        </p>
      </div>
      <button
        type="button"
        onClick={notTonight}
        className="h-10 flex-none rounded-[13px] px-[14px] text-[13px] font-bold text-nudge-no outline-offset-2 hover:bg-sky-row-hover focus-visible:outline-2 focus-visible:outline-on-sky max-md:h-[38px] max-md:px-2"
      >
        Not tonight
      </button>
      <Link
        href="/close"
        aria-label="Close the day"
        className="flex h-10 flex-none items-center rounded-[13px] bg-white px-4 text-[13px] font-bold text-night outline-offset-2 focus-visible:outline-2 focus-visible:outline-on-sky max-md:h-[38px] max-md:px-3"
      >
        <span className="max-md:hidden">Close the day</span>
        <span className="md:hidden">Close</span>
      </Link>
    </div>
  );
}
