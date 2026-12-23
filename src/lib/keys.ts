import type { KeyboardEvent } from "react";

/**
 * Whether a key press is Enter meaning "done". While an input method is still putting a word
 * together (Vietnamese, Chinese, Japanese and others), Enter only settles the word. Safari has
 * already ended the composition by then, and gives the key away by its code, 229.
 */
export function isEnter({ key, nativeEvent }: Pick<KeyboardEvent, "key" | "nativeEvent">): boolean {
  return key === "Enter" && !nativeEvent.isComposing && nativeEvent.keyCode !== 229;
}
