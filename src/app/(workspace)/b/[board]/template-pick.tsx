"use client";

import { Menu } from "@base-ui/react/menu";
import { ChevronDown, LayoutTemplate, Settings2, X } from "lucide-react";
import type { RefObject } from "react";
import { MENU_ITEM, MENU_POPUP } from "@/components/ui/styles";
import type { CardTemplate } from "@/server/templates";

/** What new cards on the board can start from. */
export type BoardTemplates = {
  all: CardTemplate[];
  /** What a template's cards start with, in one line. */
  line: (template: CardTemplate) => string;
  /** Opens the templates to change them. Only the board's owner may. */
  onChange?: () => void;
};

/**
 * The foot of a new card: a list of the board's templates, then the one picked, which × puts back.
 * Nothing at all on a board with none.
 */
export function TemplatePick({
  templates,
  picked,
  onPick,
  field,
  onPicking,
}: {
  templates: BoardTemplates;
  picked: CardTemplate | null;
  onPick: (template: CardTemplate | null) => void;
  /** The new card's title, which has the focus again after the list closes. */
  field: RefObject<HTMLInputElement | null>;
  /** The list is about to open, or has closed. */
  onPicking: (picking: boolean) => void;
}) {
  if (picked) {
    return (
      <div className="arrive-soft -mx-[6px] mt-1 flex items-center gap-2 rounded-[10px] bg-accent-soft pl-[10px] text-accent-ink">
        <LayoutTemplate size={15} aria-hidden="true" className="flex-none" />
        <span className="min-w-0 flex-1 py-[6px]">
          <span className="block truncate text-[13px] leading-[18px] font-semibold">{picked.name}</span>
          <span className="block truncate text-[12px] leading-4">{templates.line(picked)}</span>
        </span>
        <button
          type="button"
          aria-label={`Don’t use ${picked.name}`}
          onClick={() => {
            onPick(null);
            field.current?.focus();
          }}
          className="flex size-11 flex-none items-center justify-center rounded-[10px] hover:bg-surface/60 md:pointer-fine:size-9"
        >
          <X size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    );
  }
  if (templates.all.length === 0) return null;
  return (
    <Menu.Root onOpenChange={onPicking}>
      <Menu.Trigger
        onPointerDown={() => onPicking(true)}
        className="-mx-[6px] mt-1 flex h-11 items-center gap-2 self-start rounded-[10px] px-[10px] text-[13px] font-medium text-ink-soft hover:bg-ghost-hover data-[popup-open]:bg-ghost-hover md:pointer-fine:h-8"
      >
        <LayoutTemplate size={15} aria-hidden="true" />
        From a template
        <ChevronDown size={13} strokeWidth={2.2} aria-hidden="true" className="text-ink-muted" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={8} className="z-50 outline-none">
          <Menu.Popup finalFocus={field} className={`${MENU_POPUP} max-h-[min(420px,var(--available-height))] w-[280px] overflow-y-auto`}>
            {templates.all.map((template) => (
              <Menu.Item key={template.id} onClick={() => onPick(template)} className={`${MENU_ITEM} h-auto min-h-12 py-[6px]`}>
                <LayoutTemplate size={15} aria-hidden="true" className="flex-none text-ink-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] leading-5 font-medium">{template.name}</span>
                  <span className="block truncate text-[12px] leading-4 text-ink-muted">{templates.line(template)}</span>
                </span>
              </Menu.Item>
            ))}
            {templates.onChange && (
              <>
                <Menu.Separator className="mx-[6px] my-[6px] h-px bg-line" />
                <Menu.Item onClick={templates.onChange} className={`${MENU_ITEM} pointer-coarse:h-11`}>
                  <Settings2 size={15} aria-hidden="true" />
                  Change the templates
                </Menu.Item>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
