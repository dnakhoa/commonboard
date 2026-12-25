"use client";

import { copyText } from "@/lib/copy-text";
import { ON_SKY_BUTTON } from "./open-the-day-again";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/** "Copy the day as text": what was finished and what waits for tomorrow, to paste in a message. */
export function CopyTheDay({ text }: { text: string }) {
  return (
    <button type="button" onClick={() => void copyText(text)} className={ON_SKY_BUTTON}>
      <PixelIcon name="copy" scale={1} />
      Copy the day as text
    </button>
  );
}
