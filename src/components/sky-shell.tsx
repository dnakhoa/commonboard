"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { SkyLife } from "@/components/pixel-art/sky-life";
import { type Light, lightFor, type Sky, skyOf } from "@/lib/theme/sky";

const SkyContext = createContext<Sky>("morning");
const TimeZoneContext = createContext("UTC");

/** The skies, painted in this order so the night layer covers when dark mode forces it. */
const SKIES: Sky[] = ["morning", "dusk", "night"];

/** The sky showing now (morning, dusk or night), for a client component that changes with it. */
export function useSky(): Sky {
  return useContext(SkyContext);
}

/** The workspace's time zone ("Australia/Melbourne"), for a client component that needs its day. */
export function useWorkspaceTimeZone(): string {
  return useContext(TimeZoneContext);
}

/**
 * The sky behind the app. The server picks the first light, so the page paints with the right
 * one; after that the light is checked again whenever the page comes back into view (no timers).
 * It carries `data-sky`, which the sky tokens in globals.css follow (dark mode always shows night),
 * and `data-light`, the finer time the garden on Home's head keeps (dawn, day, dusk, night).
 */
export function SkyShell({
  light: served,
  timeZone,
  className,
  children,
}: {
  light: Light;
  timeZone: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [light, setLight] = useState(served);
  // A fresh render from the server brings its own light.
  const [lastServed, setLastServed] = useState(served);
  if (served !== lastServed) {
    setLastServed(served);
    setLight(served);
  }
  const sky = skyOf(light);

  useEffect(() => {
    const check = () => setLight(lightFor(new Date(), timeZone));
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [timeZone]);

  return (
    <SkyContext value={sky}>
      <TimeZoneContext value={timeZone}>
        <div data-sky={sky} data-light={light} className={className}>
          <SkyBackdrop />
          {children}
        </div>
      </TimeZoneContext>
    </SkyContext>
  );
}

/**
 * The sky itself, fixed behind everything: one layer per sky, and globals.css fades in the one the
 * nearest `data-sky` names (night, always, in the dark theme). Each layer also carries its own
 * quiet life (sky-life.tsx), which fades in with it. SkyShell draws it for the app; a page outside
 * the app (sign-in) puts it under its own `data-sky`.
 */
export function SkyBackdrop() {
  return (
    <div aria-hidden="true" className="sky-backdrop">
      {SKIES.map((layer) => (
        <div key={layer} className={`sky-layer sky-layer-${layer}`}>
          <SkyLife sky={layer} />
        </div>
      ))}
    </div>
  );
}
