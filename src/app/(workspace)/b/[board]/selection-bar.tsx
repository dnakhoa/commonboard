"use client";

import { Menu } from "@base-ui/react/menu";
import { Archive, ArrowRight, CalendarDays, Check, Tag, X } from "lucide-react";
import type { ReactNode } from "react";
import { MENU_ITEM, MENU_POPUP } from "@/components/ui/styles";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { dueChoices, shortDay } from "@/lib/calendar/calendar";
import type { Column, Label } from "@/server/boards";
import type { Card } from "@/server/cards";

const BUTTON =
  "flex h-10 items-center gap-2 rounded-[10px] px-3 text-[13px] font-semibold text-ink outline-none hover:bg-soft focus-visible:shadow-[0_0_0_3px_var(--color-accent-ring)] data-[popup-open]:bg-soft max-md:h-[52px] max-md:flex-1 max-md:flex-col max-md:justify-center max-md:gap-1 max-md:px-1 max-md:text-[11px]";
const ITEM = `${MENU_ITEM} pointer-coarse:h-11`;

/**
 * What can be done with the selected cards. It shows only while some are selected, and says how
 * many, because that is worth knowing before pressing Archive. It floats at the foot of the board;
 * on a phone it sits above the tab bar.
 */
export function SelectionBar({
  cards,
  columns,
  labels,
  today,
  onMove,
  onLabel,
  onDue,
  onArchive,
  onClear,
}: {
  cards: Card[];
  columns: Column[];
  labels: Label[];
  today: string;
  onMove: (columnId: string) => void;
  /** Puts the label on the cards, or takes it off when they all wear it. */
  onLabel: (label: Label, on: boolean) => void;
  onDue: (day: string | null) => void;
  onArchive: () => void;
  onClear: () => void;
}) {
  const count = cards.length === 1 ? "1 card" : `${cards.length} cards`;
  return (
    <div className="pointer-events-none sticky bottom-[88px] z-[45] mt-auto flex justify-center px-3 pb-3 md:bottom-0 md:px-8 md:pb-6">
      <div
        role="toolbar"
        aria-label="Selected cards"
        className="al-bar pointer-events-auto flex flex-wrap items-center rounded-2xl bg-panel p-[6px] shadow-[0_14px_40px_rgba(23,35,56,0.22),0_0_0_1px_var(--color-panel-line)] backdrop-blur-[30px] max-md:w-full md:gap-1"
      >
        <span role="status" className="flex-1 px-3 text-[13px] font-semibold whitespace-nowrap tabular-nums md:flex-none md:border-r md:border-line md:leading-6">
          {count}
          <span className="sr-only"> selected</span>
        </span>
        <button
          type="button"
          onClick={onClear}
          aria-label="Stop selecting"
          className="flex size-10 flex-none items-center justify-center rounded-[10px] text-ink-muted hover:bg-soft hover:text-ink max-md:size-11 md:order-last"
        >
          <X size={16} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <span aria-hidden="true" className="h-0 basis-full md:hidden" />
        <BarMenu icon={<ArrowRight size={16} aria-hidden="true" />} label="Move">
          {columns.map((column) => (
            <Menu.Item key={column.id} className={ITEM} onClick={() => onMove(column.id)}>
              <span
                aria-hidden="true"
                className="size-2 flex-none rounded-full"
                style={{ background: COLUMN_TYPES[column.type].accent }}
              />
              <span className="truncate">{column.name}</span>
            </Menu.Item>
          ))}
        </BarMenu>
        {labels.length > 0 && (
          <BarMenu icon={<Tag size={16} aria-hidden="true" />} label="Label">
            {labels.map((label) => {
              const all = cards.every((card) => card.labelIds.includes(label.id));
              return (
                <Menu.CheckboxItem
                  key={label.id}
                  checked={all}
                  closeOnClick
                  onCheckedChange={(on) => onLabel(label, on)}
                  className={ITEM}
                >
                  <span aria-hidden="true" className={`size-2 flex-none rounded-full ${BOARD_COLOUR_CLASSES[label.colour].mark}`} />
                  <span className="min-w-0 flex-1 truncate">{label.name}</span>
                  <Menu.CheckboxItemIndicator>
                    <Check size={14} strokeWidth={2.6} aria-hidden="true" />
                  </Menu.CheckboxItemIndicator>
                </Menu.CheckboxItem>
              );
            })}
          </BarMenu>
        )}
        <BarMenu icon={<CalendarDays size={16} aria-hidden="true" />} label="Due">
          {dueChoices(today).map(({ label, day }) => (
            <Menu.Item key={label} className={`${ITEM} justify-between`} onClick={() => onDue(day)}>
              <span>{label}</span>
              {day && <span className="text-[12px] text-ink-faint tabular-nums">{shortDay(day)}</span>}
            </Menu.Item>
          ))}
        </BarMenu>
        <button type="button" onClick={onArchive} className={BUTTON}>
          <Archive size={16} aria-hidden="true" />
          Archive
        </button>
      </div>
    </div>
  );
}

function BarMenu({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <Menu.Root>
      <Menu.Trigger className={BUTTON}>
        {icon}
        {label}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align="start" sideOffset={12} collisionPadding={8} className="z-50 outline-none">
          <Menu.Popup className={`${MENU_POPUP} max-h-[min(420px,60vh)] w-[216px] overflow-y-auto`}>{children}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
