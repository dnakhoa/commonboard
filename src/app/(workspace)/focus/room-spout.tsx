import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { KNOCK_AT, loopSecond, STREAM_SECONDS } from "@/lib/focus/garden-sounds";

/**
 * The bamboo spout while the stream is heard, its pipe coming in from the edge of the screen. It tips on the knock: the sound and
 * the drawing both take their place in the loop from the clock, so neither waits for the other.
 */
export function RoomSpout() {
  return (
    <span
      ref={(spout) => {
        spout?.style.setProperty("--fr-knock", `${KNOCK_AT - loopSecond(STREAM_SECONDS) - STREAM_SECONDS}s`);
      }}
      className="fr-spout arrive-soft"
    >
      <PixelIcon name="spout-up" scale={3} className="spout-up absolute inset-0 size-full" />
      <PixelIcon name="spout-mid" scale={3} className="spout-mid absolute inset-0 size-full" />
      <PixelIcon name="spout-down" scale={3} className="spout-down absolute inset-0 size-full" />
    </span>
  );
}
