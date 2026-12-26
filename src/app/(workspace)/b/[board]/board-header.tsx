"use client";

import { BoardMark } from "@/components/board-mark";
import { boardPath } from "@/lib/boards/board-link";
import { boardText } from "@/lib/boards/board-text";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { todayIn } from "@/lib/calendar/calendar";
import { onBoard, shortNames } from "@/lib/people/on-board";
import type { Board } from "@/server/boards";
import type { SavedView } from "@/server/saved-views";
import { type BoardSharing, ShareButton } from "./share-board";
import { type Look, lookText, sentence, ViewMenu } from "./view-menu";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { Menu } from "@base-ui/react/menu";
import { MENU_ITEM, MENU_POPUP } from "@/components/ui/styles";

export type BoardMode = "board" | "timeline";

// The header's own width decides what fits, not the window's: the same window is wide or narrow
// with a panel open. The board's name always shows. Buttons give up their words for it, from the
// one people need least; a screen reader still hears them. When that isn't enough, the buttons go to
// a row of their own, together.
const WORDS_LAST = "@max-[700px]:sr-only";
const WORDS_MIDDLE = "@max-[900px]:sr-only";
// A phone always shows the names of its two views.
const VIEW_WORDS = "md:@max-[820px]:sr-only";
// A phone under 412 px has no room for these two buttons' icons beside their words.
const NARROW_VIEW_BUTTON = "max-[411px]:px-2 max-[411px]:[&>svg]:hidden";

/** The board's name and what can be done with the whole of it. On a phone the top bar has the name. */
export function BoardHeader({
  board,
  sharing,
  mode,
  onMode,
  look,
  views,
  onLook,
  onEdit,
  onNewCard,
}: {
  board: Pick<Board, "code" | "id" | "name" | "icon" | "colour" | "timeZone" | "labels" | "fields" | "columns" | "cards">;
  sharing: BoardSharing;
  mode: BoardMode;
  onMode: (mode: BoardMode) => void;
  /** What shows of the board, and how it is grouped and sorted. */
  look: Look;
  /** The views the person can choose by name. */
  views: SavedView[];
  onLook: (changes: Record<string, string | null>) => void;
  /** Left out for someone who can't change the board itself. */
  onEdit?: () => void;
  /** Left out where cards can't be added. */
  onNewCard?: () => void;
}) {
  const { id, name, icon, colour, labels, fields, cards } = board;
  const asText = (link: string) => {
    const names = shortNames(sharing.people.map(onBoard));
    return boardText(board, todayIn(new Date(), board.timeZone), link, (personId) => names.get(personId) ?? null);
  };
  const says = lookText(look, mode === "timeline");
  return (
    <div className="@container">
      <header className="flex items-center gap-2 px-4 pt-4 md:min-h-[84px] md:flex-wrap md:gap-x-[10px] md:gap-y-3 md:px-8 md:pt-7 print:min-h-0 print:p-0">
        <span
          aria-hidden="true"
          className={`hidden size-14 flex-none items-center justify-center rounded-2xl md:flex lg:not-print:@max-[640px]:hidden print:flex ${BOARD_COLOUR_CLASSES[colour].fill}`}
        >
          {icon ? <BoardMark icon={icon} scale={2} /> : <span className={`size-5 rounded-[6px] ${BOARD_COLOUR_CLASSES[colour].mark}`} />}
        </span>
        <h1
          title={name}
          className="hidden min-w-[180px] flex-1 truncate pl-1 lg:min-w-[140px] lg:@max-[640px]:min-w-[90px] font-display text-[28px] leading-[34px] font-semibold tracking-[-0.02em] md:block print:block"
        >
          {name}
        </h1>
        <h1 className="sr-only md:hidden print:hidden">{name}</h1>
        <div className="flex min-w-0 items-center gap-2 max-md:w-full md:flex-wrap md:gap-[10px]">
          <div
            role="group"
            aria-label="View"
            className="flex flex-none gap-[2px] rounded-[13px] print:hidden bg-surface/70 p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)]"
          >
            {(["board", "timeline"] as const).map((each) => (
              <button
                key={each}
                type="button"
                aria-pressed={mode === each}
                title={each === "board" ? "Board" : "Timeline"}
                onClick={() => onMode(each)}
                className={`flex h-11 items-center gap-[6px] rounded-[10px] px-3 text-[13px] font-semibold md:pointer-fine:h-[34px] ${NARROW_VIEW_BUTTON} ${mode === each ? "bg-surface text-ink shadow-segment-on" : "text-ink-muted hover:text-ink"}`}
              >
                {each === "board" ? (
                  <PixelIcon name="boards" scale={1} />
                ) : (
                  <PixelIcon name="calendar" scale={1} />
                )}
                <span className={VIEW_WORDS}>{each === "board" ? "Board" : "Timeline"}</span>
              </button>
            ))}
          </div>
          <ViewMenu
            boardId={id}
            labels={labels}
            cards={cards}
            fields={fields}
            look={look}
            saved={views}
            isTimeline={mode === "timeline"}
            onChange={onLook}
            className="ml-auto flex h-11 min-w-11 flex-none items-center justify-center gap-2 rounded-[13px] px-3 text-[13px] font-semibold shadow-[inset_0_0_0_1px_var(--color-line)] md:ml-0 md:pointer-fine:h-10 md:pointer-fine:min-w-10"
            wordsClassName={`max-md:sr-only ${WORDS_MIDDLE}`}
          />
          <ShareButton sharing={sharing} boardName={name} path={boardPath(board)} asText={asText} />
          {onEdit && (
            <Menu.Root>
              <Menu.Trigger
                aria-label="More board actions"
                title="More board actions"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-[13px] bg-surface/70 text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-surface md:pointer-fine:h-10"
              >
                <PixelIcon name="dots" scale={1} />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50 outline-none">
                  <Menu.Popup className={`${MENU_POPUP} w-[200px]`}>
                    <Menu.Item className={MENU_ITEM} onClick={onEdit}>
                      <PixelIcon name="settings" scale={1} />
                      Edit board
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          )}
          {onNewCard && (
            <button
              type="button"
              onClick={onNewCard}
              className="hidden h-11 flex-none items-center gap-[6px] rounded-[13px] bg-accent px-[14px] text-[14px] font-semibold text-on-accent hover:bg-accent-hover md:flex md:pointer-fine:h-10"
            >
              <PixelIcon name="plus-light" scale={1} />
              <span className={WORDS_LAST}>New card</span>
            </button>
          )}
        </div>
      </header>
      {/* On paper there is no View button to say that some cards are left out. */}
      {says && <p className="m-0 hidden pt-2 text-[13px] text-ink-soft print:block">{sentence(says)}.</p>}
    </div>
  );
}
