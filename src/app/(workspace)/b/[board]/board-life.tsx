import type { CSSProperties } from "react";
import { PixelIcon, type PixelIconName } from "@/components/pixel-art/pixel-icon";
import { FIELD } from "@/components/drawer";
import type { ColumnType } from "@/lib/boards/column-types";

/** How long the petals are on the page. */
export const PETALS_MS = 1_900;

/** Where each petal starts across the card (%), how far it drifts and rises (px), and when it goes (s). */
const PETALS = [
  { left: 18, x: -46, y: -58, wait: 0 },
  { left: 34, x: -18, y: -84, wait: 0.08 },
  { left: 50, x: 12, y: -66, wait: 0.02 },
  { left: 62, x: 38, y: -92, wait: 0.14 },
  { left: 78, x: 64, y: -54, wait: 0.06 },
  { left: 8, x: -34, y: -30, wait: 0.2 },
  { left: 92, x: 52, y: -26, wait: 0.18 },
];

/** Seven petals over whatever they are put in, for a card that was just finished. */
export function Petals() {
  return (
    <span className="al-petals" aria-hidden="true">
      {PETALS.map(({ left, x, y, wait }) => (
        <i
          key={left}
          style={{ left: `${left}%`, animationDelay: `${wait}s`, "--x": `${x}px`, "--y": `${y}px` } as CSSProperties}
        >
          <PixelIcon name="petal" scale={2} />
        </i>
      ))}
    </span>
  );
}

/** On a card an app changed while the board was open: the crane that brought it, what it did, and Undo for a move. */
export function CraneLine({ text, onUndo }: { text: string; onUndo?: () => void }) {
  return (
    <div className="relative z-10 -mb-[2px] flex min-h-8 items-center gap-2 text-[12px] leading-4 text-ink-muted">
      <span className="al-crane" aria-hidden="true">
        <PixelIcon name="crane" scale={2} />
        <PixelIcon name="crane-low" scale={2} />
      </span>
      <span role="status" className="al-by min-w-0 flex-1">
        {text}
      </span>
      {onUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="al-by -mr-2 flex h-8 flex-none items-center rounded-lg px-2 font-semibold text-ink hover:bg-soft pointer-coarse:h-11 pointer-coarse:px-3"
        >
          Undo
        </button>
      )}
    </div>
  );
}

/** What an empty column shows: one picture for each kind of column, and a short line. */
export const EMPTY_COLUMN: Record<ColumnType, { icon: PixelIconName; line: string }> = {
  todo: { icon: "pot", line: "Nothing to do yet." },
  doing: { icon: "watering-can", line: "Nothing on the go." },
  waiting: { icon: "tea", line: "Not waiting on anyone." },
  done: { icon: "blossom", line: "Finished cards land here." },
  set_aside: { icon: "box", line: "Nothing set aside." },
};

/** Above a board whose view leaves no card: what there is none of, and a way back to them all. */
export function NothingMatches({ line, isGood, onEvery }: { line: string; isGood: boolean; onEvery: () => void }) {
  return (
    <div
      role="status"
      className="arrive-soft mx-4 mt-3 flex items-center gap-3 rounded-[14px] bg-soft py-2 pr-2 pl-[14px] text-[14px] text-ink-soft md:mx-8 md:mt-6"
    >
      <PixelIcon name={isGood ? "tea" : "box"} scale={2} />
      <span className="min-w-0 flex-1">{line}</span>
      <button type="button" onClick={onEvery} className={`${FIELD.ghost} flex-none`}>
        Show every card
      </button>
    </div>
  );
}

export function EmptyColumn({ type, filtered }: { type: ColumnType; filtered: boolean }) {
  const { icon, line } = EMPTY_COLUMN[type];
  return (
    <div className="al-empty flex flex-col items-center gap-2 px-2 pt-[18px] pb-[10px] text-center">
      <PixelIcon name={icon} scale={2} />
      <p className="m-0 text-[13px] leading-[18px] text-ink-muted">{filtered ? "No cards here match." : line}</p>
    </div>
  );
}
