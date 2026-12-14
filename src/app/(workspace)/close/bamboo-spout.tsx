import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/**
 * The bamboo spout (shishi-odoshi) at the head of Close the day, in the crescent moon's old place
 * (prototype approved 15 Dec 2026). Water drips into it from the pipe; while the day closes it tips
 * once, knocks on the stone and rights itself. It is three drawings of one spout stacked, and CSS
 * shows one at a time (globals.css, "The bamboo spout"): the sheet's form carries data-closing
 * while the day closes, so the page needs no script to start it. Under reduced motion it stays
 * still. 40 × 28 art pixels: 3px on the sky, 2px on a phone.
 */
export function BambooSpout({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`bamboo-spout relative block h-14 w-20 flex-none md:h-[84px] md:w-[120px] ${className}`}>
      <span className="relative block h-14 w-20 md:h-[84px] md:w-[120px]">
        <PixelIcon name="spout-up" scale={3} className="spout-up absolute inset-0 size-full" />
        <PixelIcon name="spout-mid" scale={3} className="spout-mid absolute inset-0 size-full" />
        <PixelIcon name="spout-down" scale={3} className="spout-down absolute inset-0 size-full" />
        <span className="spout-drip" />
        <span className="spout-ring" />
      </span>
    </span>
  );
}
