"use client";

import { Menu } from "@base-ui/react/menu";
import { MoreHorizontal } from "lucide-react";
import { MENU_ITEM, MENU_LABEL, MENU_POPUP } from "@/components/ui/styles";
import { COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import type { CardFace } from "@/lib/cards/card-face";

export type MoveChoice = { columnId: string; name: string; type: ColumnType };

/** A day the card's ⋯ menu can make it due: "Tomorrow", "Thu 10 Dec"; `day` null takes it off. */
export type DueChoice = { label: string; hint: string; day: string | null };

/**
 * The one card design, used wherever a card appears. Given `moveTo`, a ⋯ button opens a menu
 * that moves the card to another column, so moving never needs a drag; given `dueTo`, the same
 * menu gives the card another due day. The button shows on hover, on keyboard focus, and always
 * on touch screens. `compact` is for narrow columns, such as a calendar's days.
 */
export function CardTile({
  title,
  face,
  pending = false,
  moving = false,
  compact = false,
  problem,
  where,
  moveTo,
  dueTo,
}: {
  title: string;
  face: CardFace;
  /** Shown faded until the server confirms the card. */
  pending?: boolean;
  /** Shown faded until the server confirms the card's move. */
  moving?: boolean;
  compact?: boolean;
  /** Why the card's last move was refused, with a way to try it again. */
  problem?: { reason: string; onRetry: () => void };
  /** The board and column it sits in, for views that show cards from many boards. */
  where?: { icon: string | null; label: string };
  moveTo?: { choices: MoveChoice[]; onMove: (columnId: string) => void };
  dueTo?: { choices: DueChoice[]; onPick: (day: string | null) => void };
}) {
  const done = face.meta?.kind === "finished";
  const metaLine = pending ? "Adding…" : face.meta && !done ? face.meta.label : null;
  const moves = moveTo && moveTo.choices.length > 0 ? moveTo : null;
  const dues = dueTo && dueTo.choices.length > 0 ? dueTo : null;
  const hasMenu = Boolean(moves || dues);

  return (
    <article
      aria-busy={pending || moving || undefined}
      className={`group relative flex flex-col rounded-xl border bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-[border-color,box-shadow] duration-150 hover:border-card-line-hover hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)] motion-reduce:transition-none ${compact ? "gap-[6px] px-3 py-[10px]" : "gap-2 px-[14px] py-3"} ${problem ? "border-danger" : "border-card-line"} ${pending || moving ? "opacity-60" : ""}`}
    >
      <div className="flex items-start gap-2">
        {done && (
          <svg
            width={compact ? 16 : 18}
            height={compact ? 16 : 18}
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="mt-px flex-none"
          >
            <circle cx="12" cy="12" r="10" fill="#22A06B" />
            <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <h3
          className={`min-w-0 flex-1 font-semibold tracking-[-0.005em] [overflow-wrap:anywhere] ${compact ? "line-clamp-4 text-[13px] leading-[18px]" : "line-clamp-6 text-[14px] leading-5"} ${hasMenu ? "pointer-coarse:pr-9" : ""} ${face.muted ? "text-ink-soft" : "text-ink"}`}
        >
          {title}
        </h3>
      </div>

      {(done || metaLine || where) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-4 font-semibold text-ink-muted">
          {done && <span className="text-done tabular-nums">{face.meta!.label}</span>}
          {metaLine && (
            <span className={`tabular-nums ${face.meta?.kind === "overdue" ? "text-danger" : ""}`}>
              {face.meta?.kind === "due" && <span className="sr-only">Due </span>}
              {metaLine}
            </span>
          )}
          {where && (
            <span className="inline-flex min-w-0 items-center gap-1">
              {where.icon && <span aria-hidden="true">{where.icon}</span>}
              <span className="truncate">{where.label}</span>
            </span>
          )}
        </div>
      )}

      {problem && (
        <div className="flex items-center gap-2 border-t border-line pt-2">
          <p role="alert" className="min-w-0 flex-1 text-[12px] leading-4 font-semibold text-danger">
            {problem.reason}
          </p>
          <button
            type="button"
            onClick={problem.onRetry}
            className="flex h-8 flex-none items-center rounded-lg border border-line px-3 text-[12px] font-bold text-ink hover:bg-ghost-hover"
          >
            Retry
          </button>
        </div>
      )}

      {hasMenu && (
        <Menu.Root>
          <Menu.Trigger
            aria-label={`Actions for ${title}`}
            className="absolute top-[6px] right-[6px] flex size-7 items-center justify-center rounded-lg border border-line-soft bg-surface text-ink-muted opacity-0 shadow-[0_1px_2px_rgba(16,24,40,0.06)] transition-opacity duration-150 group-hover:opacity-100 hover:bg-soft focus-visible:opacity-100 focus-visible:shadow-[0_0_0_3px_var(--color-accent-ring)] data-[popup-open]:opacity-100 motion-reduce:transition-none pointer-coarse:top-1 pointer-coarse:right-1 pointer-coarse:size-11 pointer-coarse:opacity-100"
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner side="bottom" align="end" sideOffset={6} collisionPadding={8} className="z-50 outline-none">
              <Menu.Popup className={`${MENU_POPUP} w-[208px]`}>
                {moves && (
                  <Menu.Group>
                    <Menu.GroupLabel className={MENU_LABEL}>Move to</Menu.GroupLabel>
                    {moves.choices.map((choice) => (
                      <Menu.Item
                        key={choice.columnId}
                        className={MENU_ITEM}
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
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}
    </article>
  );
}
