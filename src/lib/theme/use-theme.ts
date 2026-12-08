import { useSyncExternalStore } from "react";
import { applyTheme, readTheme, THEME_KEY, type ThemeChoice } from "./theme";

export const THEME_LABELS: [ThemeChoice, string][] = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"],
];

function subscribeTheme(listener: () => void) {
  const onStorage = (event: StorageEvent) => event.key === THEME_KEY && listener();
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_KEY, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_KEY, listener);
  };
}

/** The theme this browser shows: light, dark or the device's. */
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as const);
  return [
    theme,
    (choice) => {
      applyTheme(choice);
      window.dispatchEvent(new Event(THEME_KEY));
    },
  ];
}

