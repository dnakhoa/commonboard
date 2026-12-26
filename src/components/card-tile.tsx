"use client";

import { Menu } from "@base-ui/react/menu";
import Link from "next/link";
import { BoardMark } from "@/components/board-mark";
import { DoneRipple } from "@/components/done-ripple";
import { Face } from "@/components/face";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { MENU_ITEM, MENU_LABEL, MENU_POPUP } from "@/components/ui/styles";
import { BOARD_COLOUR_CLASSES, type BoardColour } from "@/lib/boards/colours";
import { COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import type { FieldFact } from "@/lib/boards/fields";
import type { CardFace } from "@/lib/cards/card-face";
import type { RepeatDot } from "@/lib/cards/repeats";
import type { OnBoard } from "@/lib/people/on-board";
import type { SnoozeChoice } from "@/server/snooze";

export type MoveChoice = { columnId: string; name: string; type: ColumnType };

/** A day the card's ⋯ menu can make it due: "Tomorrow", "Thu 10 Dec"; `day` null takes it off. */
export type DueChoice = { label: string; hint: string; day: string | null };

/** A repeating card's line: "Every day", or "Back tomorrow" once it's done, and its last two weeks. */
export type RepeatLine = { label: string; dots: RepeatDot[] | null };

/**
 * The one card design, used wherever a card appears. Given `moveTo`, a ⋯ button opens a menu
 * that moves the card to another column, so moving never needs a drag; given `dueTo`, the same
 * menu gives the card another due day; given `myDay` and `onFocus`, it adds the card to My Day
 * and starts a focus on it. The button shows on hover, on keyboard focus, and always on touch
 * screens. Given `onOpen` or `href`, the title opens the card. `compact` is for narrow columns, such as a
 * calendar's days. `variant="board"` is the board's v2 tile: a white tile that lifts off its
 * lane, a bolder title, its details as pills, a ring when picked, and faded once it is done.
 */
export function CardTile({
  title,
  face,
  pending = false,
  moving = false,
  compact = false,
  variant,
  selected = false,
  focusing = false,
  burst = false,
  problem,
  where,
  checklist,
  repeat,
  onCheck,
  onOpen,
  href,
  moveTo,
  dueTo,
  snoozeTo,
  myDay,
  onFocus,
  onOtherBoard,
  onDuplicate,
  onArchive,
  onSelect,
  foot,
  labels,
  facts,
  who,
  letter = false,
  sun,
  lift = false,
}: {
  title: string;
  face: CardFace;
  /** Shown faded until the server confirms the card. */
  pending?: boolean;
  /** Shown faded until the server confirms the card's move. */
  moving?: boolean;
  compact?: boolean;
  /** "board": the v2 tile the board's columns show. */
  variant?: "board";
  /** Picked with the keyboard. */
  selected?: boolean;
  /** The focus timer is running on this card. */
  focusing?: boolean;
  /** Just done: soft rings spread from its check. */
  burst?: boolean;
  /** Why the card's last move was refused, with a way to try it again. */
  problem?: { reason: string; onRetry: () => void };
  /**
   * The board and column it sits in, for views that show cards from many boards. Given the
   * board's colour, it shows as a chip in the board's pastel.
   */
  where?: { icon: string | null; label: string; colour?: BoardColour };
  /** The card's checklist, counted. */
  checklist?: { done: number; total: number } | null;
  repeat?: RepeatLine | null;
  /** Given, a round check before the title marks the card done (or not done) in one tap. */
  onCheck?: () => void;
  onOpen?: () => void;
  /** Where the card opens, for views that aren't its board: the title is then a link there. */
  href?: string;
  moveTo?: { choices: MoveChoice[]; onMove: (columnId: string) => void };
  dueTo?: { choices: DueChoice[]; onPick: (day: string | null) => void };
  snoozeTo?: {
    choices: readonly { id: SnoozeChoice; label: string }[];
    onPick: (choice: SnoozeChoice) => void;
  };
  myDay?: { picked: boolean; onToggle: () => void };
  onFocus?: () => void;
  /** Given, Move to ends with "Another board…". */
  onOtherBoard?: () => void;
  /** Given, the menu makes a copy of the card. */
  onDuplicate?: () => void;
  /** Given, the menu ends with Archive, which takes the card off its board. */
  onArchive?: () => void;
  /** Given, the menu starts with Select, for changing several cards together. */
  onSelect?: () => void;
  /** A line at the card's foot, such as what an app just did to it. */
  foot?: React.ReactNode;
  /** The board labels the card wears, shown after its due date. */
  labels?: { id: string; name: string; colour: BoardColour }[];
  /** What the board's custom fields say about the card, in a few words each. */
  facts?: FieldFact[];
  /** Who has the card: their face, at the end of its details. */
  who?: OnBoard;
  /** A letter about the card is waiting for the person looking. */
  letter?: boolean;
  /** A ☀ button in the corner that puts the card on My Day or takes it off; `full` when it holds three. */
  sun?: { picked: boolean; full: boolean; onToggle: () => void };
  /** Lifts a little under the pointer (Home's cards). */
  lift?: boolean;
}) {
  // On the board a finished card sinks back into its lane: no shadow, and the lane shows through.
  // Its words keep their full strength, so it is quiet and still easy to read.
  const done = face.meta?.kind === "finished";
  const metaLine = pending ? "Adding…" : face.meta && !done ? face.meta.label : null;
  const moves = moveTo && moveTo.choices.length > 0 ? moveTo : null;
  const dues = dueTo && dueTo.choices.length > 0 ? dueTo : null;
  const hasMenu = Boolean(moves || dues || snoozeTo || myDay || onFocus || onOtherBoard || onDuplicate || onArchive || onSelect);
  const hasCorner = hasMenu || Boolean(sun);
  const showDoneMark = done && !onCheck;
  const showDoneLabel = done && !(repeat && onCheck);
  const board = variant === "board";
  // A long title stops after a few lines. The clamp sits on the text, not the heading: the title
  // is a button there, which a heading's clamp sees as one box and never cuts.
  const clamp = compact && !board ? "line-clamp-4" : "line-clamp-6";
  // On the board each detail is a pill; elsewhere they share one quiet line.
  const pill = board ? "h-[26px] rounded-full px-[10px] font-medium whitespace-nowrap" : "";
  // What opens the card covers the whole tile, under its buttons.
  const cover = `block w-full text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:shadow-none focus-visible:after:shadow-[0_0_0_3px_var(--color-accent-ring)] ${board ? "after:rounded-tile" : "after:rounded-xl"}`;

  return (
    <article
      aria-busy={pending || moving || undefined}
      className={`group relative flex flex-col transition-[border-color,box-shadow,opacity,background-color] duration-150 motion-reduce:transition-none ${lift ? "zen-lift" : ""} ${
        board
          ? `rounded-tile gap-[10px] p-[14px] ${problem ? "shadow-[0_0_0_2px_var(--color-danger)]" : selected ? "shadow-tile-picked" : focusing ? "shadow-[0_0_0_2px_var(--color-accent),var(--shadow-tile)]" : done ? "hover:shadow-tile" : "shadow-tile hover:shadow-tile-hover"} ${done ? "bg-surface/55 hover:bg-surface" : "bg-surface"} ${pending || moving ? "opacity-60" : ""}`
          : `rounded-xl border bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-card-line-hover hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)] ${compact ? "gap-[6px] px-3 py-[10px]" : "gap-2 px-[14px] py-3"} ${problem ? "border-danger" : selected ? "border-accent shadow-[0_0_0_3px_var(--color-accent-ring)]" : focusing ? "border-accent" : "border-card-line"} ${pending || moving ? "opacity-60" : ""}`
      }`}
    >
      <div className="flex items-start gap-2">
        {onCheck && (
          <button
            type="button"
            onClick={onCheck}
            aria-label={done ? `Not done yet: ${title}` : `Done: ${title}`}
            aria-pressed={done}
            data-print="keep"
            className="group/check relative z-10 -my-[10px] -mr-[6px] -ml-[10px] flex size-11 flex-none items-center justify-center rounded-xl"
          >
            <span
              className={`relative flex size-6 items-center justify-center rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none ${done ? "border-done-fill bg-done-fill text-surface" : "border-field-line bg-surface text-transparent group-hover/check:border-done-fill group-hover/check:text-done-fill"} ${burst ? "done-settle" : ""}`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              {burst && <DoneRipple />}
            </span>
          </button>
        )}
        {showDoneMark && (
          <span className={`relative mt-px flex flex-none ${burst ? "done-settle" : ""}`}>
            <svg width={compact ? 16 : 18} height={compact ? 16 : 18} viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="10" className="fill-done-fill" />
              <path d="M7.5 12.5l3 3 6-6.5" fill="none" className="stroke-surface" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {burst && <DoneRipple />}
          </span>
        )}
        <h3
          className={`min-w-0 flex-1 tracking-[-0.005em] [overflow-wrap:anywhere] ${board ? "text-[15px] leading-[21px] font-medium" : compact ? "text-[13px] leading-[18px] font-medium" : "text-[14px] leading-5 font-medium"} ${hasCorner ? "pointer-coarse:pr-9" : ""} ${sun ? "pr-7" : ""} ${face.muted ? "text-ink-soft" : "text-ink"}`}
        >
          {href ? (
            // Not draggable itself, so dragging it drags the tile it is in.
            <Link href={href} draggable={false} className={cover}>
              <span className={clamp}>{title}</span>
            </Link>
          ) : onOpen ? (
            <button type="button" data-card-open onClick={onOpen} className={cover}>
              <span className={clamp}>{title}</span>
            </button>
          ) : (
            <span className={clamp}>{title}</span>
          )}
        </h3>
      </div>

      {(showDoneLabel || metaLine || where || focusing || checklist || repeat || who || letter || (labels?.length ?? 0) > 0 || (facts?.length ?? 0) > 0) && (
        <div
          className={`flex flex-wrap items-center text-[12px] leading-4 font-medium text-ink-muted ${board ? "gap-[6px]" : "gap-x-[10px] gap-y-1"}`}
        >
          {focusing && (
            <span className={`inline-flex items-center gap-1 text-accent-ink ${pill} ${board ? "bg-accent-soft" : ""}`}>
              <TimerIcon />
              Focusing
            </span>
          )}
          {showDoneLabel && (
            <span className={`tabular-nums ${pill} ${board ? "inline-flex items-center bg-done-chip text-done-chip-ink" : "text-done"}`}>
              {face.meta!.label}
            </span>
          )}
          {metaLine && (
            <span
              className={`tabular-nums ${face.meta?.kind === "overdue" ? "text-danger" : ""} ${pill} ${board ? `inline-flex items-center ${face.meta?.kind === "overdue" ? "bg-danger-soft" : "bg-soft text-ink-soft"}` : ""}`}
            >
              {face.meta?.kind === "due" && <span className="sr-only">Due </span>}
              {metaLine}
            </span>
          )}
          {labels?.map((label) => (
            <span
              key={label.id}
              className={`inline-flex max-w-full items-center ${board ? "h-[26px] rounded-full px-[10px] font-medium" : "h-5 rounded-full px-2"} ${BOARD_COLOUR_CLASSES[label.colour].fill} ${BOARD_COLOUR_CLASSES[label.colour].ink}`}
            >
              <span className="sr-only">Label: </span>
              <span className="truncate">{label.name}</span>
            </span>
          ))}
          {facts?.map((fact) => (
            <span
              key={fact.id}
              title={fact.hidden ? `${fact.hidden}: ${fact.text}` : fact.text}
              className={`inline-flex max-w-full items-center gap-[6px] tabular-nums ${pill} ${board ? "bg-soft text-ink-soft" : ""}`}
            >
              {fact.colour && (
                <span aria-hidden="true" className={`size-2 flex-none rounded-full ${BOARD_COLOUR_CLASSES[fact.colour].mark}`} />
              )}
              {fact.hidden && <span className="sr-only">{fact.hidden}: </span>}
              <span className="truncate">{fact.text}</span>
            </span>
          ))}
          {checklist && (
            <span className={`inline-flex items-center gap-1 tabular-nums ${pill} ${board ? "bg-soft text-ink-soft" : ""}`}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="4" width="16" height="16" rx="4" />
                <path d="M8.5 12l2.5 2.5 4.5-5" />
              </svg>
              <span className="sr-only">Checklist: </span>
              {checklist.done} of {checklist.total}
            </span>
          )}
          {repeat && (
            <span className={`inline-flex items-center gap-1 ${pill} ${board ? "bg-soft text-ink-soft" : ""}`}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17 2l3 3-3 3" />
                <path d="M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3" />
                <path d="M20 13v2a4 4 0 01-4 4H4" />
              </svg>
              {repeat.label}
            </span>
          )}
          {where && (
            <span
              className={`inline-flex min-w-0 items-center gap-1 ${where.colour ? `h-6 rounded-full px-2 ${BOARD_COLOUR_CLASSES[where.colour].fill} ${BOARD_COLOUR_CLASSES[where.colour].ink}` : ""}`}
            >
              {where.icon && <BoardMark icon={where.icon} />}
              <span className="truncate">{where.label}</span>
            </span>
          )}
          {(who || letter) && (
            // On a phone the corner belongs to the ⋯ button, so the face follows the rest.
            <span className="flex h-[26px] flex-none items-center gap-2 md:ml-auto">
              {letter && <PixelIcon name="letter-mini" scale={2} label="A letter for you is about this card" />}
              {who && (
                <span title={who.isMe ? "You have this" : `${who.name} has this`} className="flex">
                  <span className="sr-only">{who.isMe ? "You have this" : `${who.name} has this`}</span>
                  <Face id={who.id} label={who.name} size={22} />
                </span>
              )}
            </span>
          )}
        </div>
      )}

      {repeat?.dots && <RepeatDots dots={repeat.dots} />}

      {foot}

      {problem && (
        <div className="relative z-10 flex items-center gap-2 border-t border-line pt-2">
          <p role="alert" className="min-w-0 flex-1 text-[12px] leading-4 font-medium text-danger">
            {problem.reason}
          </p>
          <button
            type="button"
            onClick={problem.onRetry}
            className="flex h-8 flex-none items-center rounded-lg border border-line px-3 text-[12px] font-semibold text-ink hover:bg-ghost-hover"
          >
            Retry
          </button>
        </div>
      )}

      {sun && (
        <button
          type="button"
          onClick={sun.onToggle}
          aria-pressed={sun.picked}
          aria-disabled={sun.full && !sun.picked}
          aria-label={sun.picked ? `Take “${title}” off My Day` : sun.full ? "My Day holds three" : `Add “${title}” to My Day`}
          title={sun.picked ? "On My Day" : sun.full ? "My Day holds three" : "Add to My Day"}
          className={`absolute top-[6px] right-[6px] z-10 flex size-7 items-center justify-center rounded-lg border border-line-soft bg-surface opacity-70 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none pointer-coarse:top-1 pointer-coarse:right-1 pointer-coarse:size-11 pointer-coarse:opacity-100 ${sun.picked ? "text-sun opacity-100" : sun.full ? "cursor-not-allowed text-ink-faint opacity-40" : "text-ink-muted opacity-70 hover:bg-soft"}`}
        >
          <SunIcon />
        </button>
      )}

      {hasMenu && !sun && (
        <Menu.Root>
          <Menu.Trigger
            aria-label={`Actions for ${title}`}
            className="absolute top-[6px] right-[6px] z-10 flex size-7 items-center justify-center rounded-lg border border-line-soft bg-surface text-ink-muted opacity-70 shadow-[0_1px_2px_rgba(16,24,40,0.06)] transition-opacity duration-150 group-hover:opacity-100 hover:bg-soft focus-visible:opacity-100 focus-visible:shadow-[0_0_0_3px_var(--color-accent-ring)] data-[popup-open]:opacity-100 motion-reduce:transition-none pointer-coarse:top-1 pointer-coarse:right-1 pointer-coarse:size-11 pointer-coarse:opacity-100"
          >
            <PixelIcon name="dots" scale={1} />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner side="bottom" align="end" sideOffset={6} collisionPadding={8} className="z-50 outline-none">
              <Menu.Popup className={`${MENU_POPUP} w-[224px]`}>
                {onSelect && (
                  <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={onSelect}>
                    <PixelIcon name="checkbox-checked" scale={1} />
                    <span className="flex-1 truncate">Select</span>
                    <Key>X</Key>
                  </Menu.Item>
                )}
                {(myDay || onFocus) && (
                  <Menu.Group>
                    {myDay && (
                      <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={myDay.onToggle}>
                        <SunIcon />
                        <span className="flex-1 truncate">{myDay.picked ? "Take off My Day" : "Add to My Day"}</span>
                        <Key>T</Key>
                      </Menu.Item>
                    )}
                    {onFocus && (
                      <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={onFocus}>
                        <TimerIcon size={15} />
                        <span className="flex-1 truncate">Start a 25-min focus</span>
                        <Key>F</Key>
                      </Menu.Item>
                    )}
                  </Menu.Group>
                )}
                {(moves || onOtherBoard) && (
                  <Menu.Group>
                    <Menu.GroupLabel className={MENU_LABEL}>Move to</Menu.GroupLabel>
                    {moves?.choices.map((choice) => (
                      <Menu.Item
                        key={choice.columnId}
                        className={`${MENU_ITEM} pointer-coarse:h-11`}
                        onClick={() => moves.onMove(choice.columnId)}
                      >
                        <span
                          aria-hidden="true"
                          className="size-2 flex-none rounded-full"
                          style={{ background: COLUMN_TYPES[choice.type].accent }}
                        />
                        <span className="truncate">{choice.name}</span>
                      </Menu.Item>
                    ))}
                    {onOtherBoard && (
                      <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={onOtherBoard}>
                        <PixelIcon name="paper-plane" scale={1} className="-mx-[3.5px]" />
                        <span className="truncate">Another board…</span>
                      </Menu.Item>
                    )}
                  </Menu.Group>
                )}
                {dues && (
                  <Menu.Group>
                    <Menu.GroupLabel className={MENU_LABEL}>Due date</Menu.GroupLabel>
                    {dues.choices.map((choice) => (
                      <Menu.Item
                        key={choice.label}
                        className={`${MENU_ITEM} justify-between pointer-coarse:h-11`}
                        onClick={() => dues.onPick(choice.day)}
                      >
                        <span className="truncate">{choice.label}</span>
                        {choice.hint && <span className="text-[12px] text-ink-faint tabular-nums">{choice.hint}</span>}
                      </Menu.Item>
                    ))}
                  </Menu.Group>
                )}
                {snoozeTo && (
                  <Menu.Group>
                    <Menu.GroupLabel className={MENU_LABEL}>Snooze</Menu.GroupLabel>
                    {snoozeTo.choices.map((choice) => (
                      <Menu.Item
                        key={choice.id}
                        className={`${MENU_ITEM} pointer-coarse:h-11`}
                        onClick={() => snoozeTo.onPick(choice.id)}
                      >
                        <span className="truncate">{choice.label}</span>
                      </Menu.Item>
                    ))}
                  </Menu.Group>
                )}
                {(onDuplicate || onArchive) && (myDay || onFocus || moves || onOtherBoard || dues || snoozeTo) && (
                  <Menu.Separator className="mx-[6px] my-[6px] h-px bg-line" />
                )}
                {onDuplicate && (
                  <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={onDuplicate}>
                    <PixelIcon name="copy" scale={1} />
                    <span className="flex-1 truncate">Duplicate</span>
                  </Menu.Item>
                )}
                {onArchive && (
                  <Menu.Item className={`${MENU_ITEM} pointer-coarse:h-11`} onClick={onArchive}>
                    <PixelIcon name="archive" scale={1} />
                    <span className="flex-1 truncate">Archive</span>
                  </Menu.Item>
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}
    </article>
  );
}

/** Fourteen dots, oldest first: filled when done, a ring when missed, a dash when not due. */
export function RepeatDots({ dots, gap = 4 }: { dots: RepeatDot[]; gap?: number }) {
  return (
    <div
      className="flex items-center"
      style={{ gap }}
      role="img"
      aria-label={`The last two weeks: ${dots.map((dot) => dot.label).join(", ")}`}
    >
      {dots.map((dot) => (
        <i
          key={dot.day}
          title={dot.label}
          className={`block flex-none rounded-full ${
            dot.kind === "done"
              ? "size-[9px] bg-done-fill"
              : dot.kind === "miss"
                ? "size-[9px] border-[1.5px] border-field-line"
                : dot.kind === "now"
                  ? "size-[9px] border-[1.5px] border-dashed border-done-fill"
                  : "h-[2px] w-[9px] bg-line"
          }`}
        />
      ))}
    </div>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border border-line px-[5px] font-sans text-[11px] leading-[18px] font-medium text-ink-faint max-md:hidden">
      {children}
    </kbd>
  );
}

export function SunIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="flex-none">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function TimerIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="flex-none">
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2M9 2h6" />
    </svg>
  );
}
