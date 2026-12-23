import { useSyncExternalStore } from "react";

const never = () => () => {};

/** The keys that open Search, as this computer's keyboard has them. */
export function useSearchKey(): "⌘K" | "Ctrl K" {
  return useSyncExternalStore(
    never,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"),
    () => "⌘K",
  );
}
