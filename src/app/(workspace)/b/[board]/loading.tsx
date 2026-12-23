import "./board-alive.css";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import { EMPTY_COLUMN } from "./board-life";

/** The lanes of a new board: their kind, how wide the name's bar is, and whether the first card is a tall one. */
const LANES: { type: ColumnType; name: number; tall: boolean }[] = [
  { type: "todo", name: 52, tall: false },
  { type: "doing", name: 46, tall: true },
  { type: "waiting", name: 60, tall: false },
  { type: "done", name: 42, tall: true },
  { type: "set_aside", name: 66, tall: false },
];

// Shown while a board loads: the shape of the board that is coming, with nothing in it that could
// be mistaken for an empty one. Each lane's picture fills in from the ground up.
export default function BoardLoading() {
  return (
    <div role="status" aria-label="Loading the board" className="flex flex-col gap-3 px-4 pt-4 md:gap-6 md:px-8 md:pt-7">
      <div className="hidden items-center gap-[14px] md:flex">
        <span className="size-14 rounded-2xl bg-lane" />
        <span className="h-9 w-56 rounded-xl bg-lane" />
      </div>
      <span className="ml-auto h-11 w-full rounded-[13px] bg-lane md:hidden" />
      <span className="h-[50px] w-full rounded-[13px] bg-lane md:hidden" />
      <div className="flex items-start gap-4 overflow-hidden md:-mr-8">
        {LANES.map(({ type, name, tall }, i) => (
          <div
            key={type}
            className={`min-w-0 flex-1 md:max-w-[340px] md:min-w-[220px] md:flex-[1_1_240px] md:rounded-lane md:bg-lane md:p-3 ${i > 0 ? "max-md:hidden" : ""}`}
          >
            <div className="hidden h-9 items-center gap-2 px-[6px] pb-3 md:flex">
              <span className="size-[10px] flex-none rounded-[4px]" style={{ background: COLUMN_TYPES[type].accent }} />
              <span className="h-[13px] rounded-[6px] bg-line" style={{ width: name }} />
            </div>
            <div className="flex flex-col gap-[10px]">
              <div className="rounded-tile bg-surface px-[14px] pt-[17px] pb-[14px] shadow-tile">
                <span className="block h-[13px] w-[86%] rounded-[6px] bg-line-soft" />
                {tall && <span className="mt-2 block h-[13px] w-[58%] rounded-[6px] bg-line-soft" />}
                <span className="mt-[13px] block h-[26px] w-[72px] rounded-full bg-line-soft" />
              </div>
              <div className="flex h-[75px] items-center justify-center">
                <span className="al-draw" style={{ animationDelay: `-${(i * 0.35).toFixed(2)}s` }}>
                  <PixelIcon name={EMPTY_COLUMN[type].icon} scale={2} />
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
