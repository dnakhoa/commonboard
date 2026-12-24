import type { CSSProperties } from "react";
import { BOARD_COLOUR_CLASSES, type BoardColour } from "@/lib/boards/colours";

/**
 * A board's cloth: its pastel with the old Japanese weave that goes with it (scripts/weaves.mjs),
 * so boards differ by pattern as well as by tint. It fills the box it is put in, and wants room: a
 * mark on top of it sits on a plain square of its own. Under a pointer on
 * something marked `group/cloth`, the weave drifts a little, like cloth being straightened.
 */
export function BoardCloth({ colour }: { colour: BoardColour }) {
  const { fill, mark } = BOARD_COLOUR_CLASSES[colour];
  return (
    <span aria-hidden="true" className={`absolute inset-0 overflow-hidden rounded-[inherit] ${fill}`}>
      <span className={`weave absolute inset-0 ${mark}`} style={{ "--weave": `url(/art/weaves/${colour}.svg)` } as CSSProperties} />
    </span>
  );
}
