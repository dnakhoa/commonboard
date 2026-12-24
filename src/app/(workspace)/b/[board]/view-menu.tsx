"use client";

import { Popover } from "@base-ui/react/popover";
import { ArrowDown, ArrowUp, Bookmark, Check, ListFilter, Pencil, Plus, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { startTransition, useOptimistic, useState } from "react";
import { toast } from "sonner";
import { MENU_LABEL } from "@/components/ui/styles";
import { answered } from "@/lib/answered";
import {
  EVERY_CARD,
  type Grouping,
  groupChoices,
  type Only,
  type Sorting,
  sortChoices,
  sortParam,
  viewChanges,
  viewQuery,
} from "@/lib/boards/board-view";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import type { BoardField } from "@/lib/boards/fields";
import { labelParam } from "@/lib/boards/labels";
import { isEnter } from "@/lib/keys";
import { TOAST_MS } from "@/lib/undo-last";
import type { Label } from "@/server/boards";
import type { Card } from "@/server/cards";
import type { SavedView } from "@/server/saved-views";
import { removeViewAction, saveViewAction, updateViewAction } from "./view-actions";

const ROW =
  "flex h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left text-[14px] text-ink outline-none hover:bg-soft focus-visible:bg-soft md:pointer-fine:h-9";
const CHIP =
  "inline-flex h-11 max-w-full items-center gap-[6px] rounded-full px-3 text-[13px] font-medium shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft md:pointer-fine:h-8";
const CHIP_ON = "bg-accent-soft text-accent-ink shadow-none hover:bg-accent-soft";
const NAME =
  "h-11 min-w-0 flex-1 rounded-lg border border-accent bg-surface px-2 text-[16px] text-ink shadow-[0_0_0_3px_var(--color-accent-ring)] outline-none md:text-[14px] md:pointer-fine:h-9";
const SMALL =
  "flex size-11 flex-none items-center justify-center rounded-lg text-ink-muted hover:bg-soft hover:text-ink md:pointer-fine:size-8";

/** What the board is showing now. */
export type Look = {
  labels: Label[];
  only: Only;
  /** How many cards each "Show only" would show. `mine` is null where nobody else is on the board. */
  counts: { mine: number | null; late: number; week: number };
  grouping: Grouping | null;
  sorting: Sorting | null;
};

const DUE_ONLY = [
  { due: "late", name: "Late" },
  { due: "week", name: "Late or due this week" },
] as const;

/** "only yours that are late" */
function onlyText({ mine, due }: Only): string | null {
  const when = due === "late" ? "late" : "late or due this week";
  if (mine) return due ? `only yours that are ${when}` : "only yours";
  return due && `only cards that are ${when}`;
}

/** How the board is being looked at, in words: "only yours, grouped by Floor". "" when it is as it is. */
export function lookText({ labels, only, grouping, sorting }: Look, isTimeline: boolean): string {
  return [
    onlyText(only),
    labels.length > 0 && `labelled ${labels.map((label) => label.name).join(", ")}`,
    !isTimeline && grouping && `grouped by ${grouping.name}`,
    !isTimeline && sorting && `sorted by ${sorting.name}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * The View button: which cards show, what the cards are grouped and sorted by, and the views kept
 * under a name. All of it lives in the board's link, so a view can be sent, and Back undoes a change.
 * A kept view is its maker's own. On a phone the button is just the icon.
 */
export function ViewMenu({
  boardId,
  labels,
  cards,
  fields,
  look,
  saved,
  isTimeline,
  onChange,
  className = "",
  wordsClassName = "",
}: {
  boardId: string;
  labels: Label[];
  cards: Card[];
  fields: BoardField[];
  look: Look;
  saved: SavedView[];
  /** The timeline has one row for each card, so there is nothing to group or sort. */
  isTimeline: boolean;
  /** Changes parts of the board's link; null takes a part out. */
  onChange: (changes: Record<string, string | null>) => void;
  className?: string;
  wordsClassName?: string;
}) {
  const query = viewQuery(useSearchParams());
  const [views, showViews] = useOptimistic(saved);
  const current = query ? views.find((view) => view.query === query) : undefined;
  const { labels: chosen, only, counts, grouping, sorting } = look;
  const count = chosen.length + Number(only.mine) + Number(only.due !== null) + (isTimeline ? 0 : Number(Boolean(grouping)) + Number(Boolean(sorting)));
  const says = lookText(look, isTimeline);

  function change(next: SavedView[], act: () => Promise<{ reason: string | null }>, after?: () => void) {
    startTransition(async () => {
      showViews(next);
      const { reason } = await answered(act());
      if (reason) toast.error(reason);
      else after?.();
    });
  }

  function keep(name: string) {
    change([...views, { id: "new", name, query, isShared: false, isMine: true }], () => saveViewAction(boardId, { name, query }));
  }

  function rename(view: SavedView, name: string) {
    change(
      views.map((each) => (each === view ? { ...view, name } : each)),
      () => updateViewAction(view.id, { ...view, name }),
    );
  }

  function remove(view: SavedView) {
    change(
      views.filter((each) => each !== view),
      () => removeViewAction(view.id),
      () =>
        toast(`Removed the view “${view.name}”`, {
          duration: TOAST_MS,
          action: view.isMine
            ? {
                label: "Undo",
                onClick: () =>
                  startTransition(async () => {
                    const { reason } = await answered(saveViewAction(boardId, view));
                    if (reason) toast.error(reason);
                  }),
              }
            : undefined,
        }),
    );
  }

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={says ? `View${current ? `, ${current.name}` : ""}: ${says}` : "View"}
        title={says ? sentence(says) : "Filter, group and sort"}
        className={`${className} ${count > 0 ? "bg-accent-soft text-accent-ink" : "bg-surface/70 text-ink hover:bg-surface"}`}
      >
        <ListFilter size={16} aria-hidden="true" className="flex-none" />
        <span className={`max-w-[120px] truncate ${wordsClassName}`}>{current?.name ?? "View"}</span>
        {count > 0 && !current && (
          <span className="rounded-full bg-accent px-[6px] text-[11px] leading-4 text-on-accent tabular-nums">{count}</span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup
            aria-label="View"
            className="flex max-h-[min(640px,var(--available-height))] w-[304px] max-w-[calc(100vw-16px)] flex-col gap-1 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-2 text-ink shadow-[0_12px_32px_rgba(16,24,40,0.16)] outline-none"
          >
            {(views.length > 0 || query) && (
              <Part label="Kept views">
                {views.map((view) => (
                  <ViewRow
                    key={view.id}
                    view={view}
                    on={view === current}
                    onShow={() => onChange(viewChanges(view === current ? "" : view.query))}
                    onRename={(name) => rename(view, name)}
                    onRemove={() => remove(view)}
                  />
                ))}
                {query && !current && <KeepView onKeep={keep} />}
              </Part>
            )}
            <Part label="Show only">
              <div className="flex flex-wrap gap-[6px] px-2 pb-1">
                {(counts.mine !== null || only.mine) && (
                  <OnlyChip name="Mine" count={counts.mine ?? 0} on={only.mine} onPick={(on) => onChange({ who: on ? "me" : null })} />
                )}
                {DUE_ONLY.map(({ due, name }) => (
                  <OnlyChip
                    key={due}
                    name={name}
                    count={counts[due]}
                    on={only.due === due}
                    onPick={(on) => onChange({ due: on ? due : null })}
                  />
                ))}
              </div>
            </Part>
            {labels.length > 0 && (
              <Part label="Show cards labelled">
                <div className="flex flex-wrap gap-[6px] px-2 pb-1">
                  {labels.map((label) => {
                    const on = chosen.some((each) => each.id === label.id);
                    const { fill, ink } = BOARD_COLOUR_CLASSES[label.colour];
                    return (
                      <button
                        key={label.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          onChange({
                            label: labelParam(labels.filter((each) => (each.id === label.id ? !on : chosen.includes(each)))),
                          })
                        }
                        className={`inline-flex h-11 max-w-full items-center gap-[6px] rounded-full px-3 text-[13px] font-medium md:pointer-fine:h-8 ${fill} ${ink} ${on ? "shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-accent)]" : ""}`}
                      >
                        {on && <Check size={13} strokeWidth={3} aria-hidden="true" className="flex-none" />}
                        <span className="truncate">{label.name}</span>
                        <span className="tabular-nums opacity-70">
                          {cards.filter((card) => card.labelIds.includes(label.id)).length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Part>
            )}
            {!isTimeline && (
              <>
                <Part label="Group by">
                  <div className="flex flex-wrap gap-[6px] px-2 pb-1">
                    {groupChoices(fields).map(({ key, name }) => {
                      const on = grouping?.key === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => onChange({ group: on ? null : key })}
                          className={`${CHIP} ${on ? CHIP_ON : ""}`}
                        >
                          <span className="truncate">{name}</span>
                          {on && <X size={13} strokeWidth={2.6} aria-hidden="true" className="flex-none" />}
                        </button>
                      );
                    })}
                  </div>
                </Part>
                <Part label="Sort by">
                  <div className="flex flex-wrap gap-[6px] px-2 pb-1">
                    {sortChoices(fields).map((choice) => (
                      <SortChip
                        key={choice.key}
                        name={choice.name}
                        isDay={choice.field?.type !== "number"}
                        down={sorting?.key === choice.key ? sorting.down : null}
                        onPick={(down) => onChange({ sort: down === null ? null : sortParam({ key: choice.key, down }) })}
                      />
                    ))}
                  </div>
                </Part>
              </>
            )}
            {count > 0 && (
              <button
                type="button"
                className={`${ROW} mt-1 border-t border-line text-ink-muted`}
                onClick={() => onChange({ ...EVERY_CARD, group: null, sort: null })}
              >
                Show the board as it is
              </button>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function Part({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col">
      <span aria-hidden="true" className={MENU_LABEL}>
        {label}
      </span>
      {children}
    </div>
  );
}

/** One kind of card to show only, with how many there are. */
function OnlyChip({ name, count, on, onPick }: { name: string; count: number; on: boolean; onPick: (on: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onPick(!on)} className={`${CHIP} ${on ? CHIP_ON : ""}`}>
      {on && <Check size={13} strokeWidth={3} aria-hidden="true" className="flex-none" />}
      <span className="truncate">{name}</span>
      <span className="tabular-nums opacity-70">{count}</span>
    </button>
  );
}

/** One way to sort: the first press sorts one way, the next the other, and a third stops. */
function SortChip({
  name,
  isDay,
  down,
  onPick,
}: {
  name: string;
  isDay: boolean;
  /** Which way the board is sorted by it; null when it isn't. */
  down: boolean | null;
  onPick: (down: boolean | null) => void;
}) {
  const on = down !== null;
  const [up, dn] = isDay ? ["soonest first", "latest first"] : ["lowest first", "highest first"];
  const Arrow = down ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onPick(down === null ? false : down ? null : true)}
      className={`${CHIP} ${on ? CHIP_ON : ""}`}
    >
      <span className="truncate">{name}</span>
      {on && (
        <>
          <Arrow size={13} strokeWidth={2.6} aria-hidden="true" className="flex-none" />
          <span className="flex-none text-[12px] font-normal">{down ? dn : up}</span>
        </>
      )}
    </button>
  );
}

function ViewRow({
  view,
  on,
  onShow,
  onRename,
  onRemove,
}: {
  view: SavedView;
  on: boolean;
  onShow: () => void;
  onRename: (name: string) => void;
  onRemove: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  if (renaming) {
    return (
      <NameField
        label={`New name for ${view.name}`}
        name={view.name}
        onDone={(name) => {
          setRenaming(false);
          if (name && name !== view.name) onRename(name);
        }}
      />
    );
  }
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-pressed={on} onClick={onShow} className={`${ROW} flex-1 ${on ? "font-semibold" : ""}`}>
        {on ? (
          <Check size={15} strokeWidth={2.6} aria-hidden="true" className="flex-none text-accent" />
        ) : (
          <Bookmark size={15} aria-hidden="true" className="flex-none text-ink-muted" />
        )}
        <span className="truncate">{view.name}</span>
        {view.isShared && <span className="ml-auto flex-none text-[12px] font-normal text-ink-muted">Everyone</span>}
      </button>
      {view.isMine && (
        <>
          <button type="button" aria-label={`Rename ${view.name}`} onClick={() => setRenaming(true)} className={SMALL}>
            <Pencil size={14} aria-hidden="true" />
          </button>
          <button type="button" aria-label={`Remove ${view.name}`} onClick={onRemove} className={SMALL}>
            <X size={15} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}

function KeepView({ onKeep }: { onKeep: (name: string) => void }) {
  const [naming, setNaming] = useState(false);
  return naming ? (
    <NameField
      label="A name for this view"
      name=""
      onDone={(name) => {
        setNaming(false);
        if (name) onKeep(name);
      }}
    />
  ) : (
    <button type="button" onClick={() => setNaming(true)} className={`${ROW} arrive-soft font-medium text-accent`}>
      <Plus size={15} strokeWidth={2.4} aria-hidden="true" className="flex-none" />
      Keep this view
    </button>
  );
}

/** Enter, or leaving the field, keeps the name; Esc doesn't. */
function NameField({ label, name, onDone }: { label: string; name: string; onDone: (name: string | null) => void }) {
  const [draft, setDraft] = useState(name);
  return (
    <div className="flex px-1 py-[2px]">
      <input
        autoFocus
        aria-label={label}
        placeholder="Name it"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={60}
        value={draft}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => onDone(draft.trim() || null)}
        onKeyDown={(event) => {
          if (isEnter(event)) event.currentTarget.blur();
          if (event.key === "Escape") {
            event.stopPropagation();
            onDone(null);
          }
        }}
        className={NAME}
      />
    </div>
  );
}
