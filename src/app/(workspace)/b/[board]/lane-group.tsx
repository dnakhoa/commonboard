import { Face } from "@/components/face";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import type { CardGroup } from "@/lib/boards/board-view";

/**
 * A heading in a column and the cards under it. The drag reads the group's id, measures the list
 * from the heading, and opens a gap at the group's end by the data attributes here.
 */
export function LaneGroup({ group, count, children }: { group: CardGroup; count: number; children: React.ReactNode }) {
  const { id, name, colour, isPerson } = group;
  return (
    <div role="group" aria-label={name} data-lane-group={id} className={`flex flex-col gap-[10px] ${count === 0 ? "opacity-60" : ""}`}>
      <h3 className="m-0 flex h-6 items-center gap-2 px-[6px] text-[13px] leading-5 font-semibold text-ink-soft">
        {isPerson ? (
          <Face id={id} label={name} size={20} />
        ) : (
          <span
            aria-hidden="true"
            className={`size-[9px] flex-none rounded-full ${colour ? BOARD_COLOUR_CLASSES[colour].mark : "shadow-[inset_0_0_0_2px_var(--color-field-line)]"}`}
          />
        )}
        <span className="truncate">{name}</span>
        <span aria-hidden="true" className="text-[12px] font-medium text-ink-faint tabular-nums">
          {count || ""}
        </span>
        <span aria-hidden="true" className="h-px min-w-3 flex-1 bg-line" />
      </h3>
      {children}
      <div data-lane-end aria-hidden="true" className="al-end" />
    </div>
  );
}
