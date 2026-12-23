"use client";

import { Menu } from "@base-ui/react/menu";
import { CalendarRange, Check, LayoutGrid, ListFilter, Plus, Settings2 } from "lucide-react";
import { MENU_ITEM, MENU_LABEL, MENU_POPUP } from "@/components/ui/styles";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import type { Board, Label } from "@/server/boards";
import type { Card } from "@/server/cards";
import { type BoardSharing, ShareButton } from "./share-board";

export type BoardMode = "board" | "timeline";

// The header's own width decides what fits, not the window's: the same window is wide or narrow
// with a panel open. The board's name always shows. Buttons give up their words for it, from the
// one people need least; a screen reader still hears them.
const WORDS_LAST = "@max-[700px]:sr-only";
const WORDS_MIDDLE = "@max-[900px]:sr-only";
const WORDS_FIRST = "@max-[1000px]:sr-only";
// A phone always shows the names of its two views.
const VIEW_WORDS = "md:@max-[820px]:sr-only";
// With labels the header has a filter too. A phone under 412 px then has no room for the view
// buttons' icons beside their words.
const NARROW_VIEW_BUTTON = "max-[411px]:px-2 max-[411px]:[&>svg]:hidden";

/** The board's name and what can be done with the whole of it. On a phone the top bar has the name. */
export function BoardHeader({
  board,
  sharing,
  mode,
  onMode,
  chosen,
  onLabels,
  onEdit,
  onNewCard,
}: {
  board: Pick<Board, "name" | "icon" | "colour" | "labels" | "cards">;
  sharing: BoardSharing;
  mode: BoardMode;
  onMode: (mode: BoardMode) => void;
  /** The labels the board is filtered by. */
  chosen: Label[];
  onLabels: (chosen: Label[]) => void;
  /** Left out for someone who can't change the board itself. */
  onEdit?: () => void;
  /** Left out where cards can't be added. */
  onNewCard?: () => void;
}) {
  const { name, icon, colour, labels, cards } = board;
  return (
    <div className="@container">
      <header className="flex items-center gap-2 px-4 pt-4 md:gap-[10px] md:px-8 md:pt-7">
        <span
          aria-hidden="true"
          className={`hidden size-14 flex-none items-center justify-center rounded-2xl text-[30px] leading-none md:flex ${BOARD_COLOUR_CLASSES[colour].fill}`}
        >
          {icon ?? <span className={`size-5 rounded-[6px] ${BOARD_COLOUR_CLASSES[colour].mark}`} />}
        </span>
        <h1
          title={name}
          className="hidden min-w-[140px] flex-1 truncate pl-1 font-display text-[28px] leading-[34px] font-semibold tracking-[-0.02em] md:block"
        >
          {name}
        </h1>
        <h1 className="sr-only md:hidden">{name}</h1>
        <div
          role="group"
          aria-label="View"
          className="flex flex-none gap-[2px] rounded-[13px] bg-surface/70 p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)]"
        >
          {(["board", "timeline"] as const).map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={mode === each}
              title={each === "board" ? "Board" : "Timeline"}
              onClick={() => onMode(each)}
              className={`flex h-11 items-center gap-[6px] rounded-[10px] px-3 text-[13px] font-semibold md:pointer-fine:h-[34px] ${labels.length > 0 ? NARROW_VIEW_BUTTON : ""} ${mode === each ? "bg-surface text-ink shadow-segment-on" : "text-ink-muted hover:text-ink"}`}
            >
              {each === "board" ? (
                <LayoutGrid size={15} strokeWidth={2} aria-hidden="true" />
              ) : (
                <CalendarRange size={15} strokeWidth={2} aria-hidden="true" />
              )}
              <span className={VIEW_WORDS}>{each === "board" ? "Board" : "Timeline"}</span>
            </button>
          ))}
        </div>
        {labels.length > 0 && <LabelFilter labels={labels} cards={cards} chosen={chosen} onChange={onLabels} />}
        <span className={`flex ${labels.length > 0 ? "" : "ml-auto md:ml-0"}`}>
          <ShareButton sharing={sharing} boardName={name} />
        </span>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            title="Edit board"
            className="flex h-11 flex-none items-center gap-2 rounded-[13px] bg-surface/70 px-3 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-surface md:pointer-fine:h-10"
          >
            <Settings2 size={16} aria-hidden="true" />
            <span className={`max-md:sr-only ${WORDS_FIRST}`}>Edit board</span>
          </button>
        )}
        {onNewCard && (
          <button
            type="button"
            onClick={onNewCard}
            className="hidden h-11 flex-none items-center gap-[6px] rounded-[13px] bg-accent px-[14px] text-[14px] font-semibold text-on-accent hover:bg-accent-hover md:flex md:pointer-fine:h-10"
          >
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            <span className={WORDS_LAST}>New card</span>
          </button>
        )}
      </header>
    </div>
  );
}

/**
 * The Filter button: shows only the cards wearing any of the ticked labels. The choice lives in
 * the board's link. On a phone it's just the icon.
 */
function LabelFilter({
  labels,
  cards,
  chosen,
  onChange,
}: {
  labels: Label[];
  cards: Card[];
  chosen: Label[];
  onChange: (chosen: Label[]) => void;
}) {
  const active = chosen.length > 0;
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={active ? `Filter: ${chosen.map((label) => label.name).join(", ")}` : "Filter by label"}
        title="Filter by label"
        className={`ml-auto flex h-11 min-w-11 flex-none items-center justify-center gap-2 rounded-[13px] px-3 text-[13px] font-semibold shadow-[inset_0_0_0_1px_var(--color-line)] md:ml-0 md:pointer-fine:h-10 md:pointer-fine:min-w-10 ${active ? "bg-accent-soft text-accent-ink" : "bg-surface/70 text-ink hover:bg-surface"}`}
      >
        <ListFilter size={16} aria-hidden="true" />
        <span className={`max-md:sr-only ${WORDS_MIDDLE}`}>Filter</span>
        {active && (
          <span className="rounded-full bg-accent px-[6px] text-[11px] leading-4 text-on-accent tabular-nums">
            {chosen.length}
          </span>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={6} collisionPadding={8} className="z-50 outline-none">
          <Menu.Popup className={`${MENU_POPUP} w-[248px]`}>
            <Menu.Group>
              <Menu.GroupLabel className={MENU_LABEL}>Show cards labelled</Menu.GroupLabel>
              {labels.map((label) => {
                const on = chosen.some((each) => each.id === label.id);
                const count = cards.filter((card) => card.labelIds.includes(label.id)).length;
                return (
                  <Menu.CheckboxItem
                    key={label.id}
                    checked={on}
                    closeOnClick={false}
                    onCheckedChange={(checked) =>
                      onChange(labels.filter((each) => (each.id === label.id ? checked : chosen.includes(each))))
                    }
                    className={`${MENU_ITEM} pointer-coarse:h-11`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-4 flex-none items-center justify-center rounded-[5px] border ${on ? "border-accent bg-accent text-on-accent" : "border-field-line bg-surface"}`}
                    >
                      <Menu.CheckboxItemIndicator>
                        <Check size={12} strokeWidth={3} />
                      </Menu.CheckboxItemIndicator>
                    </span>
                    <span
                      className={`min-w-0 truncate rounded-full px-2 text-[13px] leading-6 font-medium ${BOARD_COLOUR_CLASSES[label.colour].fill} ${BOARD_COLOUR_CLASSES[label.colour].ink}`}
                    >
                      {label.name}
                    </span>
                    <span className="ml-auto text-[12px] text-ink-faint tabular-nums">{count}</span>
                  </Menu.CheckboxItem>
                );
              })}
            </Menu.Group>
            {active && (
              <>
                <Menu.Separator className="mx-[6px] my-[6px] h-px bg-line" />
                <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={() => onChange([])}>
                  Show all cards
                </Menu.Item>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
